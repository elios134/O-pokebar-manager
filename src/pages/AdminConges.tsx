import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import BadgeStatut from '../components/BadgeStatut'
import FenetreAjoutConge from '../components/conges/FenetreAjoutConge'
import OngletArretsAdmin from '../components/conges/OngletArretsAdmin'
import OngletCompteurs from '../components/conges/OngletCompteurs'
import Onglets from '../components/Onglets'
import Gabarit from '../components/Gabarit'
import { IconePlus } from '../components/Icones'
import { couleurDe, initiales } from '../lib/couleurs'
import { dateDuJour, formatPeriode, jourLocal, jourSuivant, nbJours } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { CHAMPS_CONGE, CHAMPS_PROFIL, type Conge, type Equipe, type Profil, type StatutConge } from '../lib/types'
import { signalerDemandesModifiees } from '../lib/useDemandesEnAttente'

type Onglet = 'en_attente' | 'traitees'

const SECTIONS = [
  { id: 'demandes', texte: 'Demandes' },
  { id: 'maladie', texte: 'Arrêts maladie' },
  { id: 'compteurs', texte: 'Compteurs' },
] as const
type Section = (typeof SECTIONS)[number]['id']

export default function AdminConges() {
  const [params, setParams] = useSearchParams()
  const section: Section = SECTIONS.find((x) => x.id === params.get('onglet'))?.id ?? 'demandes'
  const [onglet, setOnglet] = useState<Onglet>('en_attente')
  const [conges, setConges] = useState<Conge[] | null>(null)
  const [profils, setProfils] = useState<Profil[]>([])
  const [equipes, setEquipes] = useState<Equipe[]>([])
  const [horairesPendant, setHorairesPendant] = useState<Record<string, number>>({})
  const [ajout, setAjout] = useState(false)
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)

  async function afficher(
    c: { data: unknown; error: unknown },
    p: { data: unknown; error: unknown },
    e: { data: unknown },
  ) {
    if (c.error || p.error) return setMessage({ type: 'erreur', texte: 'Impossible de charger les demandes.' })
    const liste = c.data as Conge[]
    setConges(liste)
    setProfils(p.data as Profil[])
    setEquipes((e.data ?? []) as Equipe[])

    // Horaires déjà prévus pendant les congés en attente (pour aider à décider).
    const attente = liste.filter((x) => x.statut === 'en_attente')
    const comptes: Record<string, number> = {}
    await Promise.all(
      attente.map(async (x) => {
        const { count } = await supabase
          .from('shifts')
          .select('id', { count: 'exact', head: true })
          .eq('employe_id', x.employe_id)
          .lt('debut', dateDuJour(jourSuivant(x.fin)).toISOString())
          .gt('fin', dateDuJour(x.debut).toISOString())
        comptes[x.id] = count ?? 0
      }),
    )
    setHorairesPendant(comptes)
  }

  const charger = useCallback(
    () =>
      Promise.all([
        supabase.from('conges').select(CHAMPS_CONGE).order('debut'),
        supabase.from('profiles').select(CHAMPS_PROFIL).order('prenom'),
        supabase.from('equipes').select('id, nom').order('nom'),
      ]).then(([c, p, e]) => afficher(c, p, e)),
    [],
  )

  useEffect(() => {
    void charger()
  }, [charger])

  async function repondre(c: Conge, statut: StatutConge, reponse: string) {
    const { error } = await supabase
      .from('conges')
      .update({ statut, reponse: reponse.trim() || null })
      .eq('id', c.id)
    const p = profils.find((x) => x.id === c.employe_id)
    setMessage(
      error
        ? { type: 'erreur', texte: 'Réponse impossible. Réessayez.' }
        : { type: 'ok', texte: `Congé de ${p?.prenom ?? "l'employé"} ${statut === 'accepte' ? 'accepté' : 'refusé'}.` },
    )
    signalerDemandesModifiees('conges')
    void charger()
  }

  const index = useMemo(() => new Map(profils.map((p, i) => [p.id, i])), [profils])
  const visibles = (conges ?? []).filter((c) => (onglet === 'en_attente') === (c.statut === 'en_attente'))
  if (onglet === 'traitees') visibles.reverse()
  const nbAttente = (conges ?? []).filter((c) => c.statut === 'en_attente').length

  return (
    <Gabarit
      titre="Congés"
      actions={
        section === 'demandes' && (
          <button
            type="button"
            onClick={() => setAjout(true)}
            className="flex h-11 items-center gap-2 rounded-[14px] bg-marque px-4 text-sm font-semibold text-sur-marque hover:bg-marque-fonce"
          >
            <IconePlus />
            Ajouter un congé
          </button>
        )
      }
    >
      <Onglets
        onglets={SECTIONS}
        actif={section}
        onChoisir={(id) => setParams(id === 'demandes' ? {} : { onglet: id })}
      />
      {section === 'maladie' ? (
        <OngletArretsAdmin profils={profils} />
      ) : section === 'compteurs' ? (
        <OngletCompteurs profils={profils} onProfilsModifies={() => void charger()} />
      ) : (
        <>
          <div role="tablist" className="mb-4 flex w-fit gap-1 rounded-2xl bg-doux p-1">
            {(
              [
                ['en_attente', `En attente${nbAttente ? ` (${nbAttente})` : ''}`],
                ['traitees', 'Traitées'],
              ] as const
            ).map(([id, texte]) => (
              <button
                key={id}
                role="tab"
                aria-selected={onglet === id}
                onClick={() => setOnglet(id)}
                className={`h-10 rounded-xl px-4 text-sm ${
                  onglet === id ? 'bg-carte font-semibold text-encre' : 'font-medium text-gris'
                }`}
              >
                {texte}
              </button>
            ))}
          </div>

          {message && (
            <p
              role={message.type === 'erreur' ? 'alert' : 'status'}
              className={`mb-4 rounded-lg px-3 py-2 text-sm ${
                message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'
              }`}
            >
              {message.texte}
            </p>
          )}

          {conges === null ? (
            <p className="text-gris">Chargement…</p>
          ) : visibles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ligne-forte bg-carte p-8 text-center text-gris">
              {onglet === 'en_attente' ? 'Aucune demande en attente.' : 'Aucune demande traitée pour le moment.'}
            </div>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {visibles.map((c) => {
                const p = profils.find((x) => x.id === c.employe_id)
                const couleur = couleurDe(index.get(c.employe_id) ?? 0)
                const equipe = equipes.find((e) => e.id === p?.equipe_id)
                return (
                  <CarteConge
                    key={c.id}
                    conge={c}
                    nom={p ? `${p.prenom} ${p.nom}` : 'Employé'}
                    ini={p ? initiales(p.prenom, p.nom) : '?'}
                    couleur={couleur}
                    equipe={equipe?.nom}
                    horaires={horairesPendant[c.id] ?? 0}
                    onRepondre={repondre}
                  />
                )
              })}
            </ul>
          )}
        </>
      )}

      {ajout && (
        <FenetreAjoutConge
          employes={profils.filter((p) => p.actif)}
          onFermer={() => setAjout(false)}
          onAjoute={(texte) => {
            setAjout(false)
            setOnglet('traitees')
            setMessage({ type: 'ok', texte })
            void charger()
          }}
        />
      )}
    </Gabarit>
  )
}

const fmtJM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })

/** « 21 → 24 déc. », « 30 déc. → 2 janv. », « 21 déc. » */
function fleche(debut: string, fin: string) {
  const [d, f] = [dateDuJour(debut), dateDuJour(fin)]
  if (debut === fin) return fmtJM.format(d)
  if (d.getMonth() === f.getMonth()) return `${d.getDate()} → ${fmtJM.format(f)}`
  return `${fmtJM.format(d)} → ${fmtJM.format(f)}`
}

/** « aujourd'hui », « hier », « il y a 3 jours », « le 2 déc. » */
function depuis(quand: string) {
  const jours = Math.round(
    (dateDuJour(jourLocal(new Date())).getTime() - dateDuJour(jourLocal(new Date(quand))).getTime()) / 86_400_000,
  )
  if (jours <= 0) return "aujourd'hui"
  if (jours === 1) return 'hier'
  if (jours < 7) return `il y a ${jours} jours`
  return `le ${fmtJM.format(new Date(quand))}`
}

function CarteConge({
  conge: c,
  nom,
  ini,
  couleur,
  equipe,
  horaires,
  onRepondre,
}: {
  conge: Conge
  nom: string
  ini: string
  couleur: { fond: string; texte: string }
  equipe?: string
  horaires: number
  onRepondre: (c: Conge, statut: StatutConge, reponse: string) => Promise<void>
}) {
  const [reponse, setReponse] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const jours = nbJours(c.debut, c.fin)

  async function agir(statut: StatutConge) {
    setEnvoi(true)
    await onRepondre(c, statut, reponse)
    setEnvoi(false)
  }

  return (
    <li className="flex flex-col gap-3.5 rounded-3xl border border-ligne bg-carte p-5">
      <div className="flex items-center gap-3">
        <div
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
          style={{ background: couleur.fond, color: couleur.texte }}
        >
          {ini}
        </div>
        <div className="mr-auto min-w-0">
          <div className="truncate text-base font-bold">{nom}</div>
          <div className="text-xs text-gris">
            {[equipe && `Équipe ${equipe}`, `demandé ${depuis(c.cree_le)}`].filter(Boolean).join(' · ')}
          </div>
        </div>
        <BadgeStatut statut={c.statut} />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2.5" title={formatPeriode(c.debut, c.fin)}>
        <span className="titre text-[26px] leading-tight font-extrabold">{fleche(c.debut, c.fin)}</span>
        <span className="text-sm text-gris">
          {jours} jour{jours > 1 ? 's' : ''}
          {c.motif && ` · ${c.motif}`}
        </span>
      </div>

      {c.statut === 'en_attente' ? (
        <>
          {horaires > 0 ? (
            <p className="rounded-[14px] bg-attention-doux px-3 py-2.5 text-[13px] font-semibold text-attention-texte">
              {horaires} horaire{horaires > 1 ? 's' : ''} déjà prévu{horaires > 1 ? 's' : ''} pendant ce congé.
            </p>
          ) : (
            <p className="rounded-[14px] bg-ok-doux px-3 py-2.5 text-[13px] font-semibold text-ok-texte">
              Aucun horaire prévu pendant ce congé
            </p>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gris">
            Message pour l'employé (facultatif)
            <input
              type="text"
              maxLength={300}
              value={reponse}
              onChange={(e) => setReponse(e.target.value)}
              className="h-11 rounded-[14px] border border-ligne bg-fond! px-3 text-[15px] font-normal text-encre"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={envoi}
              onClick={() => void agir('refuse')}
              className="h-12 rounded-2xl border border-alerte-bord bg-carte font-bold text-alerte-texte hover:bg-alerte-doux disabled:opacity-60"
            >
              Refuser
            </button>
            <button
              type="button"
              disabled={envoi}
              onClick={() => void agir('accepte')}
              className="h-12 rounded-2xl bg-ok font-bold text-sur-marque hover:bg-ok-fonce disabled:opacity-60"
            >
              Accepter
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gris">
          {c.reponse && <span className="rounded-xl bg-doux px-3 py-1.5 text-encre">« {c.reponse} »</span>}
          <button
            type="button"
            disabled={envoi}
            onClick={() => void agir('en_attente')}
            className="ml-auto h-9 rounded-lg px-2 text-sm font-semibold text-marque-texte hover:bg-marque-doux"
          >
            Remettre en attente
          </button>
        </div>
      )}
    </li>
  )
}

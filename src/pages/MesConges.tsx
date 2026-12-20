import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import BadgeStatut from '../components/BadgeStatut'
import OngletMesArrets from '../components/conges/OngletMesArrets'
import Onglets from '../components/Onglets'
import Fenetre, { boutonPrincipal, boutonSecondaire, champ, etiquette } from '../components/Fenetre'
import Gabarit from '../components/Gabarit'
import { IconePlus } from '../components/Icones'
import { dateDuJour, jourLocal, nbJours, periodeCourte } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { CHAMPS_CONGE, type Conge, type StatutConge } from '../lib/types'

const fmtMoisCourt = new Intl.DateTimeFormat('fr-FR', { month: 'short' })
const COULEUR_STATUT: Record<StatutConge, string> = {
  en_attente: 'bg-attention-doux text-attention-texte',
  accepte: 'bg-ok-doux text-ok-texte',
  refuse: 'bg-alerte-doux text-alerte-texte',
}

const SECTIONS = [
  { id: 'conges', texte: 'Congés' },
  { id: 'maladie', texte: 'Arrêts maladie' },
] as const

export default function MesConges() {
  const { profil } = useAuth()
  const [params, setParams] = useSearchParams()
  const section = params.get('onglet') === 'maladie' ? 'maladie' : 'conges'
  const [conges, setConges] = useState<Conge[] | null>(null)
  const [demande, setDemande] = useState(false)
  const [message, setMessage] = useState<{
    type: 'ok' | 'erreur'
    texte: string
  } | null>(null)

  const charger = useCallback(
    () =>
      supabase
        .from('conges')
        .select(CHAMPS_CONGE)
        .eq('employe_id', profil!.id)
        .order('debut', { ascending: false })
        .then(({ data, error }) => {
          if (error)
            setMessage({
              type: 'erreur',
              texte: 'Impossible de charger vos demandes.',
            })
          else setConges(data as Conge[])
        }),
    [profil],
  )

  useEffect(() => {
    void charger()
  }, [charger])

  async function annuler(c: Conge) {
    if (!window.confirm('Annuler cette demande de congé ?')) return
    const { error } = await supabase.from('conges').delete().eq('id', c.id)
    setMessage(error ? { type: 'erreur', texte: 'Annulation impossible.' } : { type: 'ok', texte: 'Demande annulée.' })
    void charger()
  }

  return (
    <Gabarit titre="Congés">
      <Onglets
        onglets={SECTIONS}
        actif={section}
        onChoisir={(id) => setParams(id === 'conges' ? {} : { onglet: id })}
        large
      />
      {section === 'conges' && (
        <button
          type="button"
          onClick={() => setDemande(true)}
          className="mb-5 flex h-14 w-full items-center justify-center gap-2 rounded-[20px] bg-marque text-[15px] font-bold text-sur-marque hover:bg-marque-fonce sm:w-auto sm:px-6"
        >
          <IconePlus />
          Demander un congé
        </button>
      )}
      {section === 'maladie' ? (
        <OngletMesArrets employeId={profil!.id} />
      ) : (
        <>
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
          ) : conges.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ligne-forte bg-carte p-8 text-center text-gris">
              Vous n'avez encore fait aucune demande de congé.
            </div>
          ) : (
            <>
              <h2 className="mb-3 text-[17px] font-bold">Mes demandes</h2>
              <ul className="flex flex-col gap-2.5 sm:max-w-2xl">
                {conges.map((c) => (
                  <li key={c.id} className="rounded-[20px] border border-ligne bg-carte px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={`flex size-11 shrink-0 flex-col items-center justify-center rounded-[14px] text-[15px] leading-none font-extrabold ${COULEUR_STATUT[c.statut]}`}
                      >
                        {String(dateDuJour(c.debut).getDate()).padStart(2, '0')}
                        <span className="text-[10px] font-semibold">{fmtMoisCourt.format(dateDuJour(c.debut))}</span>
                      </span>
                      <div className="mr-auto min-w-0">
                        <div className="text-[15px] font-semibold first-letter:uppercase">
                          {periodeCourte(c.debut, c.fin)}
                        </div>
                        <div className="text-[13px] text-gris">
                          {nbJours(c.debut, c.fin)} jour
                          {nbJours(c.debut, c.fin) > 1 ? 's' : ''}
                          {c.motif && ` · ${c.motif}`}
                        </div>
                      </div>
                      <BadgeStatut statut={c.statut} />
                    </div>
                    {c.reponse && (
                      <div className="mt-2 rounded-xl bg-doux px-3 py-2 text-sm">
                        <span className="font-semibold">Réponse : </span>
                        {c.reponse}
                      </div>
                    )}
                    {c.statut === 'en_attente' && (
                      <button
                        type="button"
                        onClick={() => void annuler(c)}
                        className="mt-3 h-10 rounded-xl border border-ligne px-3 text-sm font-semibold hover:bg-doux"
                      >
                        Annuler la demande
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {demande && (
        <FenetreDemande
          employeId={profil!.id}
          onFermer={() => setDemande(false)}
          onEnvoyee={() => {
            setDemande(false)
            setMessage({
              type: 'ok',
              texte: 'Demande envoyée. Vous verrez ici la réponse de votre responsable.',
            })
            void charger()
          }}
        />
      )}
    </Gabarit>
  )
}

function FenetreDemande({
  employeId,
  onFermer,
  onEnvoyee,
}: {
  employeId: string
  onFermer: () => void
  onEnvoyee: () => void
}) {
  const [debut, setDebut] = useState(() => jourLocal(new Date()))
  const [fin, setFin] = useState(debut)
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const datesValides = Boolean(debut && fin && fin >= debut)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!datesValides) return
    setEnvoi(true)
    const { error } = await supabase.from('conges').insert({
      employe_id: employeId,
      debut,
      fin,
      motif: motif.trim() || null,
    })
    setEnvoi(false)
    if (error) return setErreur('Envoi impossible. Vérifiez les dates et réessayez.')
    onEnvoyee()
  }

  return (
    <Fenetre titre="Demander un congé" onFermer={onFermer}>
      <form onSubmit={envoyer} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className={etiquette}>
            Du
            <input
              type="date"
              required
              value={debut}
              onChange={(e) => {
                setDebut(e.target.value)
                if (fin < e.target.value) setFin(e.target.value)
              }}
              className={champ}
            />
          </label>
          <label className={etiquette}>
            Au (inclus)
            <input
              type="date"
              required
              min={debut}
              value={fin}
              onChange={(e) => setFin(e.target.value)}
              className={champ}
            />
          </label>
        </div>
        {datesValides ? (
          <p className="-mt-2 text-[13px] text-gris">
            {nbJours(debut, fin)} jour{nbJours(debut, fin) > 1 ? 's' : ''}
          </p>
        ) : (
          <p className="-mt-2 text-[13px] font-semibold text-alerte-texte">
            La date de fin doit être après la date de début.
          </p>
        )}
        <label className={etiquette}>
          Motif (facultatif)
          <input
            type="text"
            maxLength={300}
            placeholder="Ex. : vacances, rendez-vous…"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            className={champ}
          />
        </label>
        {erreur && (
          <p role="alert" className="rounded-lg bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
            {erreur}
          </p>
        )}
        <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onFermer} className={boutonSecondaire}>
            Annuler
          </button>
          <button type="submit" disabled={envoi || !datesValides} className={boutonPrincipal}>
            {envoi ? 'Envoi…' : 'Envoyer la demande'}
          </button>
        </div>
      </form>
    </Fenetre>
  )
}

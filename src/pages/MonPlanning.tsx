import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import CarteChecklists from '../components/checklists/CarteChecklists'
import FenetreAgenda from '../components/FenetreAgenda'
import FenetreEquipeDuJour from '../components/FenetreEquipeDuJour'
import FenetreJour from '../components/FenetreJour'
import Gabarit from '../components/Gabarit'
import { IconeSoleil } from '../components/Icones'
import VueMois from '../components/planning/VueMois'
import { BandeauNotifications } from '../components/pwa/Notifications'
import { useAuth } from '../auth/AuthContext'
import {
  debutSemaine,
  dureeHeures,
  formatHeures,
  formatJour,
  heureLocale,
  jourLocal,
  jourSuivant,
  periodeCourte,
  textePause,
} from '../lib/dates'
import { garder, relire, texteQuand } from '../lib/horsLigne'
import { arretEnConge, estArret, type ArretMaladie } from '../lib/rh'
import { supabase } from '../lib/supabase'
import { CHAMPS_CONGE, CHAMPS_HORAIRE, type Conge, type Horaire } from '../lib/types'

/** Planning gardé sur l'appareil pour l'afficher sans réseau. */
interface PlanningGarde {
  horaires: Horaire[]
  conges: Conge[]
}

const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const fmtDateCourte = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const fmtAujourdhui = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

const cleGarde = (id: string) => `planning:${id}`
const chevauche = (h: Horaire, de: Date, a: Date) => new Date(h.debut) < a && new Date(h.fin) > de
const congeDans = (c: Conge, jourDe: string, jourA: string) => c.debut <= jourA && c.fin >= jourDe
const plus = (d: Date, jours: number) => {
  const r = new Date(d)
  r.setDate(r.getDate() + jours)
  return r
}
/** « 9h », « 18h30 » */
const heureCourte = (iso: string) => heureLocale(new Date(iso)).replace(':00', 'h').replace(':', 'h').replace(/^0/, '')

/** Remplace dans la copie locale tout ce qui concerne la période lue par ce qui vient d'arriver. */
function mettreDeCote(id: string, horaires: Horaire[], conges: Conge[], de: Date, a: Date) {
  const avant = relire<PlanningGarde>(cleGarde(id))?.valeur ?? { horaires: [], conges: [] }
  const [jourDe, jourA] = [jourLocal(de), jourLocal(a)]
  garder(cleGarde(id), {
    horaires: [...avant.horaires.filter((h) => !chevauche(h, de, a)), ...horaires],
    conges: [...avant.conges.filter((c) => !congeDans(c, jourDe, jourA)), ...conges],
  })
}

/** Horaires, congés et arrêts de l'employé sur une période (copie de l'appareil si pas de réseau). */
async function lirePeriode(id: string, de: Date, a: Date): Promise<(PlanningGarde & { quand: number | null }) | null> {
  const depuisCopie = () => {
    const copie = relire<PlanningGarde>(cleGarde(id))
    if (!copie) return null
    return {
      quand: copie.quand,
      horaires: copie.valeur.horaires.filter((h) => chevauche(h, de, a)),
      conges: copie.valeur.conges.filter((c) => congeDans(c, jourLocal(de), jourLocal(a))),
    }
  }
  if (!navigator.onLine) return depuisCopie()
  const [horaires, conges, arrets] = await Promise.all([
    supabase
      .from('shifts')
      .select(CHAMPS_HORAIRE)
      .eq('employe_id', id)
      .lt('debut', a.toISOString())
      .gt('fin', de.toISOString())
      .order('debut'),
    supabase
      .from('conges')
      .select(CHAMPS_CONGE)
      .eq('employe_id', id)
      .neq('statut', 'refuse')
      .lte('debut', jourLocal(a))
      .gte('fin', jourLocal(de)),
    supabase
      .from('arrets_maladie')
      .select('id, employe_id, debut, fin, cree_le')
      .eq('employe_id', id)
      .lte('debut', jourLocal(a))
      .gte('fin', jourLocal(de)),
  ])
  if (horaires.error || conges.error) return depuisCopie()
  const tous = [
    ...((conges.data ?? []) as Conge[]),
    ...((arrets.data ?? []) as Pick<ArretMaladie, 'id' | 'employe_id' | 'debut' | 'fin' | 'cree_le'>[]).map(
      arretEnConge,
    ),
  ]
  mettreDeCote(id, horaires.data as Horaire[], tous, de, a)
  return { quand: null, horaires: horaires.data as Horaire[], conges: tous }
}

type Vue = 'semaine' | 'mois'
const CLE_VUE = 'opk:vuePlanning'
function lireVue(): Vue {
  try {
    return localStorage.getItem(CLE_VUE) === 'mois' ? 'mois' : 'semaine'
  } catch {
    return 'semaine'
  }
}

/** Choix « Semaine / Mois ». */
function ChoixVue({ vue, onChoisir, className = '' }: { vue: Vue; onChoisir: (v: Vue) => void; className?: string }) {
  return (
    <div role="group" aria-label="Affichage" className={`grid grid-cols-2 gap-1 rounded-2xl bg-doux p-1 ${className}`}>
      {(['semaine', 'mois'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={vue === v}
          onClick={() => onChoisir(v)}
          className={`h-10 rounded-xl px-4 text-sm ${vue === v ? 'bg-carte font-semibold text-encre shadow-sm' : 'font-medium text-gris'}`}
        >
          {v === 'semaine' ? 'Semaine' : 'Mois'}
        </button>
      ))}
    </div>
  )
}

/** « dans 2 h », « en cours », « demain »… pour le prochain service. */
function bientot(h: Horaire, maintenant: number) {
  const debut = new Date(h.debut).getTime()
  if (debut <= maintenant) return 'en cours'
  const heures = Math.round((debut - maintenant) / 3600000)
  const auj = jourLocal(new Date(maintenant))
  if (heures < 1) return "dans moins d'1 h"
  if (jourLocal(new Date(h.debut)) === auj) return `dans ${heures} h`
  if (jourLocal(new Date(h.debut)) === jourSuivant(auj)) return 'demain'
  return `dans ${Math.ceil(heures / 24)} j`
}

export default function MonPlanning() {
  const { profil } = useAuth()
  const [maintenant] = useState(() => Date.now())
  const aujourdhui = jourLocal(new Date(maintenant))
  const [lundi, setLundi] = useState(() => debutSemaine(new Date()))
  const [semaine, setSemaine] = useState<{ lundi: string; horaires: Horaire[]; conges: Conge[] } | null>(null)
  const [prochain, setProchain] = useState<Horaire | null | undefined>(undefined)
  const [conge, setConge] = useState<Conge | null | undefined>(undefined)
  const [erreur, setErreur] = useState<string | null>(null)
  // Date des données gardées quand on les affiche faute de réseau.
  const [garde, setGarde] = useState<number | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const [equipe, setEquipe] = useState(false)
  const [agenda, setAgenda] = useState(false)
  const [vue, setVue] = useState<Vue>(lireVue)
  const choisirVue = (v: Vue) => {
    setVue(v)
    try {
      localStorage.setItem(CLE_VUE, v)
    } catch {
      // Pas de stockage (navigation privée) : le choix vaut pour cette visite.
    }
  }
  const chargerMois = useCallback(
    (de: Date, a: Date) => (profil ? lirePeriode(profil.id, de, a) : Promise.resolve(null)),
    [profil],
  )

  // La semaine affichée.
  useEffect(() => {
    if (!profil) return
    let annule = false
    const fin = plus(lundi, 7)
    void lirePeriode(profil.id, lundi, fin).then((r) => {
      if (annule) return
      if (!r) return setErreur('Impossible de charger le planning. Réessayez.')
      setErreur(null)
      setGarde(r.quand)
      setSemaine({ lundi: jourLocal(lundi), horaires: r.horaires, conges: r.conges })
    })
    return () => {
      annule = true
    }
  }, [profil, lundi])

  // Prochain service, et les semaines à venir mises de côté pour les consulter sans réseau.
  useEffect(() => {
    if (!profil) return
    const de = plus(debutSemaine(new Date()), -7)
    void lirePeriode(profil.id, de, plus(de, 7 * 8)).then((r) => {
      if (!r) return setProchain(null)
      const now = Date.now()
      setProchain(
        [...r.horaires].sort((x, y) => x.debut.localeCompare(y.debut)).find((h) => new Date(h.fin).getTime() > now) ??
          null,
      )
    })
  }, [profil])

  // Prochain congé (en attente ou accepté).
  useEffect(() => {
    if (!profil || !navigator.onLine) return
    void supabase
      .from('conges')
      .select(CHAMPS_CONGE)
      .eq('employe_id', profil.id)
      .neq('statut', 'refuse')
      .gte('fin', jourLocal(new Date()))
      .order('debut')
      .limit(1)
      .then(({ data, error }) => setConge(error ? null : (((data ?? []) as Conge[])[0] ?? null)))
  }, [profil])

  const jours = Array.from({ length: 7 }, (_, i) => {
    const jour = jourLocal(plus(lundi, i))
    const horaires =
      semaine?.lundi === jourLocal(lundi) ? semaine.horaires.filter((h) => jourLocal(new Date(h.debut)) === jour) : []
    const conges =
      semaine?.lundi === jourLocal(lundi) ? semaine.conges.filter((c) => c.debut <= jour && c.fin >= jour) : []
    return { jour, horaires, conges }
  })
  const totalHeures = jours.reduce(
    (t, j) => t + j.horaires.reduce((s, h) => s + dureeHeures(new Date(h.debut), new Date(h.fin), h.pause_minutes), 0),
    0,
  )
  const nbServices = jours.reduce((t, j) => t + j.horaires.length, 0)
  const ecart = Math.round((lundi.getTime() - debutSemaine(new Date(maintenant)).getTime()) / (7 * 86400000))
  const titreSemaine =
    ecart === 0
      ? 'Cette semaine'
      : ecart === 1
        ? 'Semaine prochaine'
        : ecart === -1
          ? 'Semaine dernière'
          : `Semaine du ${fmtDateCourte.format(lundi)}`
  const ouvert = detail ? jours.find((j) => j.jour === detail) : null
  const carte = 'rounded-3xl border border-ligne bg-carte'

  return (
    <Gabarit
      titre={`Bonjour ${profil?.prenom ?? ''}`}
      surtitre={fmtAujourdhui.format(maintenant).replace(/^./, (c) => c.toUpperCase())}
      actions={<ChoixVue vue={vue} onChoisir={choisirVue} className="hidden md:grid" />}
    >
      {erreur && (
        <p role="alert" className="mb-3 rounded-xl bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
          {erreur}
        </p>
      )}
      {garde && (
        <p role="status" className="mb-3 rounded-xl bg-attention-doux px-3 py-2 text-sm text-attention-texte">
          Hors connexion : planning enregistré sur ce téléphone le {texteQuand(garde)}.
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="flex flex-col gap-3 lg:gap-4">
          {/* Prochain service */}
          <section
            aria-label="Prochain service"
            className="flex flex-col gap-3.5 rounded-[28px] bg-marque p-5 text-sur-marque"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wide uppercase opacity-85">Prochain service</span>
              {prochain && (
                <span className="ml-auto rounded-full bg-black/15 px-2.5 py-1 text-xs font-semibold">
                  {bientot(prochain, maintenant)}
                </span>
              )}
            </div>
            {prochain ? (
              <>
                <div className="flex items-baseline gap-2.5">
                  <span className="titre text-5xl leading-none font-extrabold tracking-tight">
                    {heureLocale(new Date(prochain.debut))}
                  </span>
                  <span className="text-lg opacity-85">→ {heureLocale(new Date(prochain.fin))}</span>
                </div>
                <div className="text-sm opacity-90 first-letter:uppercase">
                  {[
                    jourLocal(new Date(prochain.debut)) === aujourdhui
                      ? "Aujourd'hui"
                      : formatJour.format(new Date(prochain.debut)),
                    textePause(prochain),
                    prochain.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </>
            ) : (
              <div className="titre text-2xl font-bold">{prochain === null ? 'Aucun service prévu' : '…'}</div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEquipe(true)}
                className="h-11 rounded-[14px] bg-carte text-sm font-semibold text-encre hover:bg-doux"
              >
                Voir l'équipe
              </button>
              <button
                type="button"
                onClick={() => setAgenda(true)}
                className="h-11 rounded-[14px] bg-black/15 text-sm font-semibold hover:bg-black/25"
              >
                Ajouter à l'agenda
              </button>
            </div>
          </section>

          {/* Semaine */}
          {vue === 'semaine' && (
            <section aria-label={titreSemaine} className={`${carte} flex flex-col gap-3 p-4`}>
              <ChoixVue vue={vue} onChoisir={choisirVue} className="md:hidden" />
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Semaine précédente"
                  onClick={() => setLundi((l) => plus(l, -7))}
                  className="flex size-9 items-center justify-center rounded-xl text-gris hover:bg-doux"
                >
                  <svg
                    aria-hidden="true"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="m15 6-6 6 6 6" />
                  </svg>
                </button>
                <h2 className="text-[17px] font-bold">{titreSemaine}</h2>
                <button
                  type="button"
                  aria-label="Semaine suivante"
                  onClick={() => setLundi((l) => plus(l, 7))}
                  className="mr-auto flex size-9 items-center justify-center rounded-xl text-gris hover:bg-doux"
                >
                  <svg
                    aria-hidden="true"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
                <span className="text-[13px] text-gris">
                  {semaine ? `${formatHeures(totalHeures)} · ${nbServices} service${nbServices > 1 ? 's' : ''}` : '…'}
                </span>
              </div>
              <ul className="grid grid-cols-7 gap-1.5">
                {jours.map((j, i) => {
                  const auj = j.jour === aujourdhui
                  const premier = j.horaires[0]
                  const c = j.conges[0]
                  const heures = j.horaires.reduce(
                    (t, h) => t + dureeHeures(new Date(h.debut), new Date(h.fin), h.pause_minutes),
                    0,
                  )
                  const etiquette = premier
                    ? `${formatHeures(heures)} de travail, à partir de ${heureLocale(new Date(premier.debut))}`
                    : c
                      ? estArret(c)
                        ? 'arrêt maladie'
                        : c.statut === 'accepte'
                          ? 'congé'
                          : 'congé demandé'
                      : 'repos'
                  return (
                    <li key={j.jour}>
                      <button
                        type="button"
                        onClick={() => setDetail(j.jour)}
                        aria-label={`${formatJour.format(new Date(`${j.jour}T12:00`))} : ${etiquette}`}
                        className={`flex w-full flex-col items-center gap-1.5 text-[11px] ${auj ? 'font-bold text-encre' : 'text-gris'}`}
                      >
                        {LETTRES[i]}
                        <span
                          className={`flex h-[52px] w-full flex-col items-center justify-center rounded-xl text-xs font-bold ${
                            premier
                              ? auj
                                ? 'bg-marque text-sur-marque'
                                : 'bg-marque-doux text-marque-texte'
                              : c
                                ? 'bg-info-doux text-[10px] text-info-texte'
                                : 'bg-doux text-[10px] font-medium text-gris'
                          }`}
                        >
                          {premier ? (
                            <>
                              {heureCourte(premier.debut)}
                              <span className="text-[10px] font-medium">{formatHeures(heures)}</span>
                            </>
                          ) : c ? (
                            estArret(c) ? (
                              'maladie'
                            ) : (
                              'congé'
                            )
                          ) : (
                            'repos'
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {jours.some((j) => j.horaires.length) && (
                <ul
                  aria-label="Services de la semaine"
                  className="flex flex-col divide-y divide-ligne border-t border-ligne"
                >
                  {jours
                    .flatMap((j) => j.horaires)
                    .map((h) => (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() => setDetail(jourLocal(new Date(h.debut)))}
                          className="flex w-full items-center gap-3 py-2.5 text-left text-sm"
                        >
                          <span className="w-24 shrink-0 font-semibold first-letter:uppercase">
                            {new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' }).format(
                              new Date(h.debut),
                            )}
                          </span>
                          <span className="font-bold">
                            {heureLocale(new Date(h.debut))} – {heureLocale(new Date(h.fin))}
                          </span>
                          <span className="ml-auto truncate text-[13px] text-gris">{h.note ?? ''}</span>
                        </button>
                      </li>
                    ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {vue === 'mois' && (
          <div className="lg:col-span-2 lg:row-start-1">
            <VueMois
              aujourdhui={aujourdhui}
              charger={chargerMois}
              choix={<ChoixVue vue={vue} onChoisir={choisirVue} className="md:hidden" />}
            />
          </div>
        )}

        <div className="flex flex-col gap-3 lg:gap-4">
          <CarteChecklists />

          {/* Congé */}
          <Link to="/mes-conges" className={`${carte} flex items-center gap-3 px-4 py-3.5 hover:bg-doux`}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-attention-doux text-attention-texte">
              <IconeSoleil width={20} height={20} />
            </span>
            <span className="mr-auto min-w-0">
              <span className="block text-sm font-semibold">
                {conge ? `Congé ${periodeCourte(conge.debut, conge.fin)}` : 'Aucun congé prévu'}
              </span>
              <span className="block text-xs text-gris">
                {conge ? (conge.statut === 'accepte' ? 'Accepté' : 'En attente de réponse') : 'Demander un congé'}
              </span>
            </span>
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="text-gris-clair"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
          </Link>

          <BandeauNotifications />
        </div>
      </div>

      {ouvert && (
        <FenetreJour
          jour={ouvert.jour}
          horaires={ouvert.horaires}
          conges={ouvert.conges}
          onFermer={() => setDetail(null)}
        />
      )}
      {equipe && <FenetreEquipeDuJour onFermer={() => setEquipe(false)} />}
      {agenda && <FenetreAgenda onFermer={() => setAgenda(false)} />}
    </Gabarit>
  )
}

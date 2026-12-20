import { useCallback, useEffect, useRef, useState } from 'react'
import type FullCalendar from '@fullcalendar/react'
import type { EventSourceFuncArg, EventInput } from '@fullcalendar/core'
import Calendrier from '../components/Calendrier'
import CarteChecklists from '../components/checklists/CarteChecklists'
import FenetreEquipeDuJour from '../components/FenetreEquipeDuJour'
import FenetreJour from '../components/FenetreJour'
import Gabarit from '../components/Gabarit'
import { BandeauNotifications } from '../components/pwa/Notifications'
import { useAuth } from '../auth/AuthContext'
import { supabase } from '../lib/supabase'
import { CHAMPS_CONGE, CHAMPS_HORAIRE, type Conge, type Horaire } from '../lib/types'
import { couleurDe } from '../lib/couleurs'
import {
  debutSemaine,
  dureeHeures,
  formatHeures,
  formatJour,
  heureLocale,
  jourLocal,
  jourSuivant,
  textePause,
} from '../lib/dates'
import { garder, relire, texteQuand } from '../lib/horsLigne'
import { arretEnConge, estArret, type ArretMaladie } from '../lib/rh'

const COULEUR = couleurDe(0)

interface Resume {
  heures: number
  services: number
  prochain: Horaire | null
  /** Les 7 jours de la semaine en cours (lundi → dimanche) avec leurs services. */
  jours: { jour: string; horaires: Horaire[] }[]
  aujourdhui: string
}

const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** « dans 2 h », « en cours », « demain »… pour le prochain service. */
function bientot(h: Horaire) {
  const maintenant = Date.now()
  const debut = new Date(h.debut).getTime()
  if (debut <= maintenant) return 'en cours'
  const heures = Math.round((debut - maintenant) / 3600000)
  if (heures < 1) return "dans moins d'1 h"
  if (jourLocal(new Date(h.debut)) === jourLocal(new Date())) return `dans ${heures} h`
  if (jourLocal(new Date(h.debut)) === jourSuivant(jourLocal(new Date()))) return 'demain'
  return `dans ${Math.ceil(heures / 24)} j`
}

/** Planning gardé sur l'appareil pour l'afficher sans réseau. */
interface PlanningGarde {
  horaires: Horaire[]
  conges: Conge[]
}

const cleGarde = (id: string) => `planning:${id}`
const chevauche = (h: Horaire, de: Date, a: Date) => new Date(h.debut) < a && new Date(h.fin) > de
const congeDans = (c: Conge, jourDe: string, jourA: string) => c.debut <= jourA && c.fin >= jourDe

/** Remplace dans la copie locale tout ce qui concerne la période lue par ce qui vient d'arriver. */
function mettreDeCote(id: string, horaires: Horaire[], conges: Conge[], de: Date, a: Date) {
  const avant = relire<PlanningGarde>(cleGarde(id))?.valeur ?? { horaires: [], conges: [] }
  const [jourDe, jourA] = [jourLocal(de), jourLocal(a)]
  garder(cleGarde(id), {
    horaires: [...avant.horaires.filter((h) => !chevauche(h, de, a)), ...horaires],
    conges: [...avant.conges.filter((c) => !congeDans(c, jourDe, jourA)), ...conges],
  })
}

function evenements(horaires: Horaire[], conges: Conge[]): EventInput[] {
  const evenementsConges: EventInput[] = conges.map((c) => ({
    id: `conge-${c.id}`,
    title: estArret(c) ? 'Arrêt maladie' : c.statut === 'accepte' ? 'Congé' : 'Congé demandé (en attente)',
    start: c.debut,
    end: jourSuivant(c.fin),
    allDay: true,
    backgroundColor: c.statut === 'accepte' ? COULEUR.trait : 'var(--c-carte)',
    borderColor: COULEUR.trait,
    textColor: c.statut === 'accepte' ? '#FFFFFF' : COULEUR.texte,
    classNames: c.statut === 'accepte' ? ['conge'] : ['conge', 'conge-attente'],
    extendedProps: { conge: c },
  }))
  return [
    ...evenementsConges,
    ...horaires.map((h) => ({
      id: h.id,
      title: [h.note || 'Service', textePause(h)].filter(Boolean).join(' · '),
      start: h.debut,
      end: h.fin,
      backgroundColor: COULEUR.fond,
      borderColor: COULEUR.trait,
      textColor: COULEUR.texte,
      extendedProps: { horaire: h, pause: h.pause_debut ? { debut: h.pause_debut, fin: h.pause_fin } : null },
    })),
  ]
}

/** Arrêts maladie de l'employé sur une période (affichés comme des congés). */
const arrets = (id: string, de: string, a: string) =>
  supabase
    .from('arrets_maladie')
    .select('id, employe_id, debut, fin, cree_le')
    .eq('employe_id', id)
    .lte('debut', a)
    .gte('fin', de)
const arretsEnConges = (r: { data: unknown }) =>
  ((r.data ?? []) as Pick<ArretMaladie, 'id' | 'employe_id' | 'debut' | 'fin' | 'cree_le'>[]).map(arretEnConge)

function calculerResume(horaires: Horaire[]): Resume {
  const lundi = debutSemaine(new Date())
  const lundiSuivant = new Date(lundi)
  lundiSuivant.setDate(lundi.getDate() + 7)
  const semaine = horaires.filter((h) => new Date(h.debut) >= lundi && new Date(h.debut) < lundiSuivant)
  const maintenant = new Date()
  const jours = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(lundi)
    d.setDate(lundi.getDate() + i)
    const jour = jourLocal(d)
    return { jour, horaires: semaine.filter((h) => jourLocal(new Date(h.debut)) === jour) }
  })
  return {
    jours,
    aujourdhui: jourLocal(maintenant),
    heures: semaine.reduce((t, h) => t + dureeHeures(new Date(h.debut), new Date(h.fin), h.pause_minutes), 0),
    services: semaine.length,
    prochain:
      [...horaires].sort((x, y) => x.debut.localeCompare(y.debut)).find((h) => new Date(h.fin) > maintenant) ?? null,
  }
}

export default function MonPlanning() {
  const { profil } = useAuth()
  const [resume, setResume] = useState<Resume | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  // Date des données gardées quand on les affiche faute de réseau.
  const [garde, setGarde] = useState<number | null>(null)
  // Jour ouvert dans la fenêtre de détail (clic sur un jour ou un horaire).
  const [detail, setDetail] = useState<{ jour: string; horaires: Horaire[]; conges: Conge[] } | null>(null)

  /** Ouvre le détail d'un jour avec les horaires et congés déjà affichés dans le calendrier. */
  function ouvrirJour(jour: string) {
    const evenements = calendrier.current?.getApi().getEvents() ?? []
    setDetail({
      jour,
      horaires: evenements
        .map((e) => e.extendedProps.horaire as Horaire | undefined)
        .filter((h): h is Horaire => !!h && jourLocal(new Date(h.debut)) === jour)
        .sort((a, b) => a.debut.localeCompare(b.debut)),
      conges: evenements
        .map((e) => e.extendedProps.conge as Conge | undefined)
        .filter((c): c is Conge => !!c && c.debut <= jour && c.fin >= jour),
    })
  }
  const calendrier = useRef<FullCalendar>(null)
  const [equipe, setEquipe] = useState(false)

  const chargerEvenements = useCallback(
    async (info: EventSourceFuncArg): Promise<EventInput[]> => {
      // Pas de réseau : on montre ce qui a été gardé sur l'appareil.
      const depuisCopie = () => {
        const copie = relire<PlanningGarde>(cleGarde(profil!.id))
        if (!copie) {
          setErreur('Impossible de charger le planning. Réessayez.')
          return []
        }
        setErreur(null)
        setGarde(copie.quand)
        return evenements(
          copie.valeur.horaires.filter((h) => chevauche(h, info.start, info.end)),
          copie.valeur.conges.filter((c) => congeDans(c, jourLocal(info.start), jourLocal(info.end))),
        )
      }
      if (!navigator.onLine) return depuisCopie()
      const [horaires, conges, arretsLus] = await Promise.all([
        supabase
          .from('shifts')
          .select(CHAMPS_HORAIRE)
          .eq('employe_id', profil!.id)
          .lt('debut', info.endStr)
          .gt('fin', info.startStr)
          .order('debut'),
        supabase
          .from('conges')
          .select(CHAMPS_CONGE)
          .eq('employe_id', profil!.id)
          .neq('statut', 'refuse')
          .lte('debut', jourLocal(info.end))
          .gte('fin', jourLocal(info.start)),
        arrets(profil!.id, jourLocal(info.start), jourLocal(info.end)),
      ])
      if (horaires.error || conges.error) return depuisCopie()
      setErreur(null)
      setGarde(null)
      const tous = [...((conges.data ?? []) as Conge[]), ...arretsEnConges(arretsLus)]
      mettreDeCote(profil!.id, horaires.data as Horaire[], tous, info.start, info.end)
      return evenements(horaires.data as Horaire[], tous)
    },
    [profil],
  )

  // Résumé de la semaine, et les semaines à venir mises de côté pour les consulter sans réseau.
  useEffect(() => {
    if (!profil) return
    const copie = () => {
      const c = relire<PlanningGarde>(cleGarde(profil.id))
      if (c) setResume(calculerResume(c.valeur.horaires))
    }
    if (!navigator.onLine) return copie()
    const de = debutSemaine(new Date())
    de.setDate(de.getDate() - 7)
    const a = new Date(de)
    a.setDate(a.getDate() + 7 * 8)

    void Promise.all([
      supabase
        .from('shifts')
        .select(CHAMPS_HORAIRE)
        .eq('employe_id', profil.id)
        .lt('debut', a.toISOString())
        .gt('fin', de.toISOString())
        .order('debut'),
      supabase
        .from('conges')
        .select(CHAMPS_CONGE)
        .eq('employe_id', profil.id)
        .neq('statut', 'refuse')
        .lte('debut', jourLocal(a))
        .gte('fin', jourLocal(de)),
      arrets(profil.id, jourLocal(de), jourLocal(a)),
    ]).then(([horaires, conges, arretsLus]) => {
      if (horaires.error || conges.error) return copie()
      mettreDeCote(
        profil.id,
        horaires.data as Horaire[],
        [...((conges.data ?? []) as Conge[]), ...arretsEnConges(arretsLus)],
        de,
        a,
      )
      setResume(calculerResume(horaires.data as Horaire[]))
    })
  }, [profil])

  return (
    <Gabarit titre="Mon planning">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="order-2 min-w-0 flex-1 lg:order-1">
          {erreur && (
            <p role="alert" className="mb-3 rounded-lg bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
              {erreur}
            </p>
          )}
          <BandeauNotifications />
          {garde && (
            <p role="status" className="mb-3 rounded-lg bg-attention-doux px-3 py-2 text-sm text-attention-texte">
              Hors connexion : planning enregistré sur ce téléphone le {texteQuand(garde)}.
            </p>
          )}
          <Calendrier
            ref={calendrier}
            events={chargerEvenements}
            dateClick={(info) => info.view.type === 'dayGridMonth' && ouvrirJour(jourLocal(info.date))}
            eventClick={(info) => {
              info.jsEvent.preventDefault()
              const c = info.event.extendedProps.conge as Conge | undefined
              const h = info.event.extendedProps.horaire as Horaire | undefined
              if (h) ouvrirJour(jourLocal(new Date(h.debut)))
              else if (c) ouvrirJour(info.view.type === 'dayGridMonth' ? jourLocal(info.event.start!) : c.debut)
            }}
          />
        </div>

        <aside className="order-1 flex flex-col gap-3 lg:order-2 lg:w-80">
          <section
            aria-label="Prochain service"
            className="flex flex-col gap-3.5 rounded-[28px] bg-marque p-5 text-sur-marque"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold tracking-wide uppercase opacity-85">Prochain service</span>
              {resume?.prochain && (
                <span className="ml-auto rounded-full bg-black/15 px-2.5 py-1 text-xs font-semibold">
                  {bientot(resume.prochain)}
                </span>
              )}
            </div>
            {resume?.prochain ? (
              <>
                <div className="flex items-baseline gap-2.5">
                  <span className="titre text-5xl leading-none font-extrabold tracking-tight">
                    {heureLocale(new Date(resume.prochain.debut))}
                  </span>
                  <span className="text-lg opacity-85">→ {heureLocale(new Date(resume.prochain.fin))}</span>
                </div>
                <div className="text-sm opacity-90 first-letter:uppercase">
                  {[
                    formatJour.format(new Date(resume.prochain.debut)),
                    textePause(resume.prochain),
                    resume.prochain.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </>
            ) : (
              <div className="titre text-2xl font-bold">{resume ? 'Aucun service prévu' : '…'}</div>
            )}
            <button
              type="button"
              onClick={() => setEquipe(true)}
              className="h-11 rounded-xl bg-carte text-sm font-semibold text-encre hover:bg-doux"
            >
              Voir l'équipe du jour
            </button>
          </section>

          <section
            aria-label="Cette semaine"
            className="flex flex-col gap-3 rounded-3xl border border-ligne bg-carte p-4"
          >
            <div className="flex items-baseline gap-2">
              <h2 className="mr-auto text-[17px] font-bold">Cette semaine</h2>
              <span className="text-[13px] text-gris">
                {resume
                  ? `${formatHeures(resume.heures)} · ${resume.services} service${resume.services > 1 ? 's' : ''}`
                  : '…'}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {(resume?.jours ?? []).map((j, i) => {
                const auj = j.jour === resume?.aujourdhui
                const premier = j.horaires[0]
                const heures = j.horaires.reduce(
                  (t, h) => t + dureeHeures(new Date(h.debut), new Date(h.fin), h.pause_minutes),
                  0,
                )
                return (
                  <button
                    key={j.jour}
                    type="button"
                    onClick={() => ouvrirJour(j.jour)}
                    aria-label={`${formatJour.format(new Date(`${j.jour}T12:00`))} : ${
                      premier ? `${formatHeures(heures)} de travail` : 'repos'
                    }`}
                    className={`flex flex-col items-center gap-1.5 text-[11px] ${auj ? 'font-bold text-encre' : 'text-gris'}`}
                  >
                    {LETTRES[i]}
                    <span
                      className={`flex h-[52px] w-full flex-col items-center justify-center rounded-xl text-xs font-bold ${
                        auj && premier
                          ? 'bg-marque text-sur-marque'
                          : premier
                            ? 'bg-marque-doux text-marque-texte'
                            : 'bg-doux text-[10px] font-medium text-gris'
                      } ${auj ? 'ring-2 ring-marque ring-offset-2 ring-offset-carte' : ''}`}
                    >
                      {premier ? (
                        <>
                          {heureLocale(new Date(premier.debut)).replace(':00', 'h').replace(':', 'h').replace(/^0/, '')}
                          <span className="text-[10px] font-medium">{formatHeures(heures)}</span>
                        </>
                      ) : (
                        'repos'
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
          <CarteChecklists />
        </aside>
      </div>
      {detail && <FenetreJour {...detail} onFermer={() => setDetail(null)} />}
      {equipe && <FenetreEquipeDuJour onFermer={() => setEquipe(false)} />}
    </Gabarit>
  )
}

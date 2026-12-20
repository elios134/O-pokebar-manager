import { useEffect, useState, type ReactNode } from 'react'
import {
  dureeHeures,
  formatHeures,
  formatJour,
  heureLocale,
  jourLocal,
  numeroSemaine,
  periodeCourte,
  textePause,
} from '../../lib/dates'
import { estArret } from '../../lib/rh'
import type { Conge, Horaire } from '../../lib/types'

const plus = (d: Date, jours: number) => {
  const r = new Date(d)
  r.setDate(r.getDate() + jours)
  return r
}
const lundiDe = (d: Date) => plus(d, -((d.getDay() + 6) % 7))
const fmtMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' })
const fmtJourCourt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const majuscule = (t: string) => t.replace(/^./, (c) => c.toUpperCase())
/** « 9h », « 18h30 » */
const heureCourte = (iso: string) => heureLocale(new Date(iso)).replace(':00', 'h').replace(':', 'h').replace(/^0/, '')
const LETTRES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const NOMS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
// Congé : hachures vertes, comme dans la grille de l'admin.
const HACHURES = {
  backgroundImage: 'repeating-linear-gradient(135deg, var(--c-ok-doux) 0 6px, var(--c-carte) 6px 11px)',
}

interface Periode {
  horaires: Horaire[]
  conges: Conge[]
}

/**
 * Planning au mois : une case par jour (travail, congé, arrêt, repos), le détail du jour choisi,
 * et sur ordinateur le total semaine par semaine.
 */
export default function VueMois({
  aujourdhui,
  charger,
  choix,
}: {
  aujourdhui: string
  charger: (de: Date, a: Date) => Promise<Periode | null>
  /** Le choix « Semaine / Mois » affiché dans la carte (téléphone). */
  choix: ReactNode
}) {
  const [mois, setMois] = useState(() => {
    const d = new Date(`${aujourdhui}T00:00`)
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [donnees, setDonnees] = useState<{ cle: string; periode: Periode | null } | null>(null)
  const [choisi, setChoisi] = useState(aujourdhui)

  const debut = lundiDe(mois)
  const finMois = new Date(mois.getFullYear(), mois.getMonth() + 1, 0)
  const nbSemaines = Math.ceil((Math.round((finMois.getTime() - debut.getTime()) / 86_400_000) + 1) / 7)
  const cle = jourLocal(mois)

  useEffect(() => {
    let annule = false
    const de = lundiDe(mois)
    void charger(de, plus(de, 42)).then((periode) => {
      if (!annule) setDonnees({ cle: jourLocal(mois), periode })
    })
    return () => {
      annule = true
    }
  }, [mois, charger])

  const periode = donnees?.cle === cle ? donnees.periode : undefined
  const jours = Array.from({ length: nbSemaines * 7 }, (_, i) => {
    const date = plus(debut, i)
    const jour = jourLocal(date)
    const horaires = (periode?.horaires ?? []).filter((h) => jourLocal(new Date(h.debut)) === jour)
    const conge = (periode?.conges ?? []).find((c) => c.debut <= jour && c.fin >= jour)
    const heures = horaires.reduce((t, h) => t + dureeHeures(new Date(h.debut), new Date(h.fin), h.pause_minutes), 0)
    return { date, jour, horaires, conge, heures, dansMois: date.getMonth() === mois.getMonth() }
  })
  const duMois = jours.filter((j) => j.dansMois)
  const totalHeures = duMois.reduce((t, j) => t + j.heures, 0)
  const nbServices = duMois.reduce((t, j) => t + j.horaires.length, 0)
  const semaines = Array.from({ length: nbSemaines }, (_, s) => {
    const liste = jours.slice(s * 7, s * 7 + 7).filter((j) => j.dansMois)
    const n = liste.reduce((t, j) => t + j.horaires.length, 0)
    const h = liste.reduce((t, j) => t + j.heures, 0)
    const conges = liste.filter((j) => j.conge && !estArret(j.conge) && !j.horaires.length).length
    const morceaux = [
      n ? `${formatHeures(h)} · ${n} service${n > 1 ? 's' : ''}` : '',
      conges ? `${conges} j de congé` : '',
    ].filter(Boolean)
    return { numero: numeroSemaine(jours[s * 7].date), texte: morceaux.join(' · ') || 'repos' }
  })

  const sel = jours.find((j) => j.jour === choisi && j.dansMois) ?? null
  const ceMois =
    mois.getFullYear() === new Date(`${aujourdhui}T00:00`).getFullYear() &&
    mois.getMonth() === new Date(`${aujourdhui}T00:00`).getMonth()
  const allerA = (d: Date) => {
    setMois(d)
    setChoisi(jourLocal(d))
  }
  const fleche = (sens: -1 | 1) => (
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
      <path d={sens < 0 ? 'm15 6-6 6 6 6' : 'm9 6 6 6-6 6'} />
    </svg>
  )
  const boutonRond =
    'flex size-10 shrink-0 items-center justify-center rounded-xl text-encre hover:bg-doux lg:border lg:border-ligne lg:bg-carte'

  // Glisser le doigt à gauche ou à droite change de mois.
  const [depart, setDepart] = useState<number | null>(null)
  const total =
    periode === undefined ? '…' : `${formatHeures(totalHeures)} · ${nbServices} service${nbServices > 1 ? 's' : ''}`

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-4">
      <section
        aria-label="Planning du mois"
        className="flex flex-col gap-3 rounded-[28px] border border-ligne bg-carte p-4 lg:p-[18px]"
        onTouchStart={(e) => setDepart(e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (depart === null) return
          const ecart = e.changedTouches[0].clientX - depart
          setDepart(null)
          if (Math.abs(ecart) > 60) allerA(new Date(mois.getFullYear(), mois.getMonth() + (ecart < 0 ? 1 : -1), 1))
        }}
      >
        {choix}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Mois précédent"
            onClick={() => allerA(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))}
            className={`${boutonRond} lg:order-3`}
          >
            {fleche(-1)}
          </button>
          <div className="mx-auto text-center lg:order-1 lg:mr-auto lg:ml-0 lg:text-left">
            <h2 className="text-[19px] font-bold lg:inline lg:text-[22px]">{majuscule(fmtMois.format(mois))}</h2>
            <span className="block text-[13px] text-gris lg:ml-2 lg:inline lg:text-sm">
              <span className="hidden lg:inline">· </span>
              {total}
            </span>
          </div>
          {!ceMois && (
            <button
              type="button"
              onClick={() => allerA(new Date(`${aujourdhui}T00:00`))}
              className="hidden h-10 rounded-xl border border-ligne bg-carte px-3.5 text-sm font-semibold lg:order-2 lg:block"
            >
              Aujourd'hui
            </button>
          )}
          <button
            type="button"
            aria-label="Mois suivant"
            onClick={() => allerA(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))}
            className={`${boutonRond} lg:order-4`}
          >
            {fleche(1)}
          </button>
        </div>

        <div
          aria-hidden="true"
          className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-gris lg:gap-1.5 lg:px-2 lg:text-left lg:text-xs"
        >
          {LETTRES.map((l, i) => (
            <span key={i}>
              <span className="lg:hidden">{l}</span>
              <span className="hidden lg:inline">{NOMS[i]}</span>
            </span>
          ))}
        </div>
        <ul
          aria-label={`Jours de ${fmtMois.format(mois)}`}
          className="-mt-1.5 grid grid-cols-7 gap-1 lg:mt-0 lg:gap-1.5"
        >
          {jours.map((j) => {
            const premier = j.horaires[0]
            const arret = j.conge && estArret(j.conge)
            const etat = premier
              ? `travail de ${heureLocale(new Date(premier.debut))} à ${heureLocale(new Date(premier.fin))}`
              : j.conge
                ? arret
                  ? 'arrêt maladie'
                  : j.conge.statut === 'accepte'
                    ? 'congé'
                    : 'congé demandé'
                : 'repos'
            const auj = j.jour === aujourdhui
            const numero = (
              <span
                className={
                  auj
                    ? 'flex size-[22px] items-center justify-center rounded-full bg-marque text-xs font-bold text-sur-marque lg:size-[26px] lg:text-[13px]'
                    : 'text-[13px] leading-[22px] font-semibold text-encre lg:text-[15px] lg:leading-[26px]'
                }
              >
                {j.date.getDate()}
              </span>
            )
            if (!j.dansMois)
              return (
                <li
                  key={j.jour}
                  aria-hidden="true"
                  className="flex h-[52px] flex-col items-center py-[5px] opacity-40 lg:h-[100px] lg:items-start lg:p-2.5"
                >
                  {numero}
                </li>
              )
            const couleur = premier
              ? 'bg-marque-doux text-marque-texte'
              : j.conge
                ? arret
                  ? 'bg-attention-doux text-attention-texte'
                  : 'text-ok-texte'
                : 'border border-ligne text-gris'
            return (
              <li key={j.jour} className="flex">
                <button
                  type="button"
                  aria-label={`${formatJour.format(j.date)} : ${etat}`}
                  aria-pressed={j.jour === choisi}
                  onClick={() => setChoisi(j.jour)}
                  style={j.conge && !arret && !premier ? HACHURES : undefined}
                  className={`flex h-[52px] w-full flex-col items-center justify-between rounded-xl py-[5px] lg:h-[100px] lg:items-start lg:rounded-2xl lg:p-2.5 lg:text-left ${couleur} ${
                    j.jour === choisi ? 'ring-2 ring-encre' : ''
                  }`}
                >
                  {numero}
                  <span className="text-[10px] leading-none font-bold lg:text-xs lg:leading-tight">
                    {premier ? (
                      <>
                        <span className="lg:hidden">{heureCourte(premier.debut)}</span>
                        <span className="hidden lg:inline">
                          {heureLocale(new Date(premier.debut))} – {heureLocale(new Date(premier.fin))}
                        </span>
                      </>
                    ) : j.conge ? (
                      arret ? (
                        'arrêt'
                      ) : j.conge.statut === 'accepte' ? (
                        'congé'
                      ) : (
                        'demandé'
                      )
                    ) : (
                      <span className="hidden font-medium lg:inline">repos</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <div aria-hidden="true" className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[11px] text-gris lg:hidden">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-marque-doux" />
            Travail
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-ok-doux" />
            Congé
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-attention-doux" />
            Maladie
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] border border-ligne" />
            Repos
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-3 lg:gap-4">
        {sel && <DetailJour jour={sel} aujourdhui={aujourdhui} />}
        <section
          aria-label="Ce mois-ci"
          className="hidden flex-col gap-1 rounded-3xl border border-ligne bg-carte p-[18px] lg:flex"
        >
          <h2 className="mb-1.5 text-lg font-bold">Ce mois-ci</h2>
          <ul className="flex flex-col">
            {semaines.map((s) => (
              <li key={s.numero} className="flex items-center gap-2 border-t border-ligne py-2.5 text-sm">
                <span className="mr-auto font-semibold">Semaine {s.numero}</span>
                <span className="text-right text-gris">{periode === undefined ? '…' : s.texte}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function DetailJour({
  jour: j,
  aujourdhui,
}: {
  jour: { date: Date; jour: string; horaires: Horaire[]; conge?: Conge }
  aujourdhui: string
}) {
  const arret = j.conge && estArret(j.conge)
  const titre = majuscule(formatJour.format(j.date)) + (j.jour === aujourdhui ? " · aujourd'hui" : '')
  const tuile = j.horaires.length
    ? 'bg-marque-doux text-marque-texte'
    : j.conge
      ? arret
        ? 'bg-attention-doux text-attention-texte'
        : 'bg-ok-doux text-ok-texte'
      : 'bg-doux text-gris'
  return (
    <section
      aria-label="Détail du jour"
      className="flex items-center gap-3 rounded-3xl border border-ligne bg-carte px-4 py-3.5 lg:p-[18px]"
    >
      <span
        className={`flex size-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl lg:hidden ${tuile}`}
      >
        <span className="text-[11px] font-semibold uppercase">{fmtJourCourt.format(j.date)}</span>
        <span className="titre text-xl leading-none font-extrabold">{j.date.getDate()}</span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-gris">{titre}</div>
        {j.horaires.length ? (
          j.horaires.map((h) => (
            <div key={h.id}>
              <div className="titre text-[22px] font-extrabold lg:text-3xl lg:leading-tight">
                {heureLocale(new Date(h.debut))} → {heureLocale(new Date(h.fin))}
              </div>
              {(h.pause_debut || h.note) && (
                <div className="text-[13px] text-gris first-letter:uppercase lg:text-sm">
                  {[textePause(h), h.note].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          ))
        ) : (
          <>
            <div className="titre text-[22px] font-extrabold lg:text-3xl lg:leading-tight">
              {j.conge ? (arret ? 'Arrêt maladie' : 'Congé') : 'Repos'}
            </div>
            <div className="text-[13px] text-gris lg:text-sm">
              {j.conge
                ? `${arret ? 'Arrêt' : j.conge.statut === 'accepte' ? 'Congé accepté' : 'Congé demandé'} ${periodeCourte(j.conge.debut, j.conge.fin)}`
                : 'Pas de service ce jour-là'}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

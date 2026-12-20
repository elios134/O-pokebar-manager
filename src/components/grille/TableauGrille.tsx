import { Fragment, useState } from 'react'
import type { Couleur } from '../../lib/couleurs'
import { texteHeures } from '../../lib/creneaux'
import { dateDuJour, jourLocal } from '../../lib/dates'
import Cellule, { type ActionsCase, type CaseGrille } from './Cellule'

export interface LigneGrille {
  id: string
  nom: string
  initiales: string
  couleur: Couleur
  total: number
  contrat: number | null
  cases: CaseGrille[]
}

const fmtJourCourt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
const SEUIL_PAR_DEFAUT = 35
const depasse = (l: LigneGrille) => l.total > (l.contrat ?? SEUIL_PAR_DEFAUT)

/** Le tableau : une ligne par employé, une colonne par jour, comme un tableur. */
export default function TableauGrille({
  jours,
  groupes,
  pied,
  totalSemaine,
  actions,
  onEmploye,
}: {
  jours: string[]
  groupes: { nom: string; lignes: LigneGrille[] }[]
  pied: { presents: number; heures: number }[]
  totalSemaine: number
  actions: ActionsCase
  onEmploye: (id: string) => void
}) {
  const [aujourdhui] = useState(() => jourLocal(new Date()))
  let index = 0

  return (
    <div className="max-h-[68dvh] overflow-auto rounded-b-[28px] bg-carte px-2 pb-2 sm:px-3 sm:pb-3">
      <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            <th className="sticky top-0 left-0 z-20 w-[104px] bg-carte px-2 py-2 text-left text-[13px] font-semibold text-gris sm:w-[190px]">
              Employé
            </th>
            {jours.map((j) => {
              const d = dateDuJour(j)
              const weekend = d.getDay() === 0 || d.getDay() === 6
              return (
                <th
                  key={j}
                  scope="col"
                  className={`sticky top-0 z-10 min-w-[68px] bg-carte px-1 py-2 text-center text-[13px] font-semibold ${
                    weekend ? 'text-gris-clair' : 'text-gris'
                  }`}
                >
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 ${j === aujourdhui ? 'bg-marque text-sur-marque' : ''}`}
                  >
                    {fmtJourCourt
                      .format(d)
                      .replace('.', '')
                      .replace(/^./, (x) => x.toUpperCase())}{' '}
                    {d.getDate()}
                  </span>
                </th>
              )
            })}
            <th
              scope="col"
              className="sticky top-0 z-10 w-20 bg-carte px-2 text-center text-[13px] font-semibold text-gris"
            >
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {groupes.map((g) => (
            <Fragment key={g.nom}>
              <tr>
                <th
                  colSpan={jours.length + 2}
                  scope="colgroup"
                  className="px-2 pt-3 pb-1 text-left text-[11px] font-bold tracking-wide text-gris-clair uppercase"
                >
                  <span className="sticky left-2">{g.nom}</span>
                </th>
              </tr>
              {g.lignes.map((l) => {
                const ligne = index++
                return (
                  <tr key={l.id}>
                    <th scope="row" className="sticky left-0 z-[5] bg-carte px-2 py-1 text-left">
                      <span className="flex items-center gap-2.5">
                        <span
                          className="hidden size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold sm:flex"
                          style={{ background: l.couleur.fond, color: l.couleur.texte }}
                        >
                          {l.initiales}
                        </span>
                        <button
                          type="button"
                          onClick={() => onEmploye(l.id)}
                          title={`Voir le planning de ${l.nom} au mois`}
                          className="min-w-0 rounded-md text-left hover:text-marque-texte"
                        >
                          <span className="block truncate font-semibold">{l.nom}</span>
                          <span
                            className={`block text-xs font-bold sm:hidden ${depasse(l) ? 'text-marque-texte' : 'text-gris'}`}
                          >
                            {texteHeures(l.total)}
                          </span>
                        </button>
                      </span>
                    </th>
                    {l.cases.map((c, colonne) => (
                      <td key={c.cle} className="p-1">
                        <Cellule c={c} nom={l.nom} ligne={ligne} colonne={colonne} actions={actions} />
                      </td>
                    ))}
                    <td className="px-1 text-center">
                      <span
                        title={depasse(l) ? `Plus de ${l.contrat ?? SEUIL_PAR_DEFAUT} h cette semaine` : undefined}
                        className={`inline-block rounded-full px-2 py-1 text-[13px] font-bold whitespace-nowrap ${
                          depasse(l) ? 'bg-marque-doux text-marque-texte' : 'text-encre'
                        }`}
                      >
                        {texteHeures(l.total)}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th
              scope="row"
              className="sticky left-0 z-[5] border-t border-ligne bg-carte px-2 py-2 text-left text-xs font-semibold text-gris"
            >
              Présents · heures
            </th>
            {pied.map((p, i) => (
              <td key={i} className="border-t border-ligne bg-carte px-1 py-1.5 text-center text-xs">
                <span className="block font-bold text-encre">{p.presents} pers.</span>
                <span className="block text-gris">{texteHeures(p.heures)}</span>
              </td>
            ))}
            <td className="border-t border-ligne bg-carte px-1 text-center text-[13px] font-bold">
              {texteHeures(totalSemaine)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

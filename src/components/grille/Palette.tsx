import { COULEURS_MODELES, texteCreneaux, type ModeleHoraire } from '../../lib/creneaux'

export const GOMME = 'gomme'

/** Barre des horaires types : choisir un « pinceau », ou remplir les cases choisies. */
export default function Palette({
  modeles,
  pinceau,
  selection,
  onChoisir,
  onGerer,
  colle = false,
}: {
  modeles: ModeleHoraire[]
  pinceau: string | null
  selection: number
  onChoisir: (id: string) => void
  onGerer: () => void
  /** Collée au-dessus de la grille, dans la même carte. */
  colle?: boolean
}) {
  const pilule = (actif: boolean) =>
    `flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold whitespace-nowrap ${
      actif ? 'ring-2 ring-encre ring-offset-2 ring-offset-carte' : ''
    }`
  return (
    <section
      aria-label="Horaires types"
      className={`bg-carte px-4 pt-4 pb-2 ${colle ? 'rounded-t-[28px]' : 'rounded-[28px] border border-ligne pb-4'}`}
    >
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap">
        {modeles.map((m) => {
          const c = COULEURS_MODELES[m.couleur] ?? COULEURS_MODELES[0]
          const actif = pinceau === m.id
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChoisir(m.id)}
              aria-pressed={actif}
              aria-label={`${m.code} ${m.nom} ${texteCreneaux(m.creneaux)}`}
              className={pilule(actif)}
              style={{ background: c.fond, color: c.texte }}
            >
              <span className="font-bold">{m.code}</span> · {m.nom}{' '}
              <span className="font-medium opacity-80">{texteCreneaux(m.creneaux)}</span>
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => onChoisir(GOMME)}
          aria-pressed={pinceau === GOMME}
          aria-label={selection ? 'Vider' : 'Gomme'}
          className={`${pilule(pinceau === GOMME)} border border-dashed border-gris-clair text-gris`}
        >
          {selection ? 'Vider' : 'Gomme'}
        </button>
        <button
          type="button"
          onClick={onGerer}
          className="h-9 shrink-0 rounded-full px-3 text-[13px] font-semibold text-marque-texte hover:bg-marque-doux"
        >
          Gérer les horaires types
        </button>
      </div>
      <p className="mt-2 px-1 text-xs text-gris">
        {selection
          ? `Choisissez l'horaire des ${selection > 1 ? `${selection} cases choisies` : 'la case choisie'}.`
          : pinceau
            ? 'Pinceau actif : touchez les cases à remplir (ou glissez sur plusieurs cases avec la souris).'
            : 'Choisissez un pinceau puis touchez les cases, ou touchez d’abord les cases puis un horaire.'}
      </p>
    </section>
  )
}

/** Rangée d'onglets (le contenu de la page change selon l'onglet choisi). */
export default function Onglets<T extends string>({
  onglets,
  actif,
  onChoisir,
  large = false,
  pilules = false,
}: {
  onglets: readonly { id: T; texte: string; fait?: boolean }[]
  actif: T
  onChoisir: (id: T) => void
  /** Sur téléphone, les onglets se partagent toute la largeur. */
  large?: boolean
  /** Pastilles séparées (ex. les checklists) au lieu d'un bloc. */
  pilules?: boolean
}) {
  if (pilules) {
    return (
      <div role="tablist" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {onglets.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={actif === o.id}
            onClick={() => onChoisir(o.id)}
            className={`h-10 shrink-0 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap ${
              actif === o.id
                ? 'bg-marque text-sur-marque'
                : `border border-ligne bg-carte ${o.fait ? 'text-ok-texte' : 'text-encre'}`
            }`}
          >
            {o.texte}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div
      role="tablist"
      className={`mb-4 flex gap-1 overflow-x-auto rounded-2xl bg-doux p-1 ${large ? 'w-full sm:w-fit' : 'w-fit max-w-full'}`}
    >
      {onglets.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={actif === o.id}
          onClick={() => onChoisir(o.id)}
          className={`h-10 shrink-0 rounded-xl px-3 text-sm whitespace-nowrap sm:px-4 ${large ? 'flex-1 sm:flex-none' : ''} ${
            actif === o.id ? 'bg-carte font-semibold text-encre' : 'font-medium text-gris'
          }`}
        >
          {o.texte}
        </button>
      ))}
    </div>
  )
}

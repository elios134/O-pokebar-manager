import type { StatutConge } from '../lib/types'

const STYLES: Record<StatutConge, { texte: string; classe: string }> = {
  en_attente: { texte: 'En attente', classe: 'bg-attention-doux text-attention-texte' },
  accepte: { texte: 'Accepté', classe: 'bg-ok-doux text-ok-texte' },
  refuse: { texte: 'Refusé', classe: 'bg-alerte-doux text-alerte-texte' },
}

export default function BadgeStatut({ statut }: { statut: StatutConge }) {
  const s = STYLES[statut]
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${s.classe}`}>{s.texte}</span>
}

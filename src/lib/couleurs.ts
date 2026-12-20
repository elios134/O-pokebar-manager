// Une couleur par employé (fond, texte, trait), définie dans index.css pour le mode clair et le mode sombre.
const PALETTE = Array.from({ length: 8 }, (_, i) => ({
  fond: `var(--p${i}-fond)`,
  texte: `var(--p${i}-texte)`,
  trait: `var(--p${i}-trait)`,
}))

export type Couleur = (typeof PALETTE)[number]

export function couleurDe(index: number): Couleur {
  return PALETTE[index % PALETTE.length]
}

export function initiales(prenom: string, nom: string) {
  return `${prenom.charAt(0)}${nom.charAt(0)}`.toUpperCase() || '?'
}

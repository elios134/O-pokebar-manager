import type { KeyboardEvent } from 'react'
import {
  COULEURS_MODELES,
  heureCourte,
  texteCreneaux,
  texteDetaille,
  type Creneau,
  type ModeleHoraire,
} from '../../lib/creneaux'
import { dateDuJour } from '../../lib/dates'

/** Une case de la grille : un employé, un jour. */
export interface CaseGrille {
  cle: string
  jour: string
  creneaux: Creneau[]
  modele?: ModeleHoraire
  conge: boolean
  /** Jour d'arrêt maladie (verrouillé comme un congé). */
  maladie?: boolean
  modifiee: boolean
  congeDemande: boolean
  choisie: boolean
}

/** Ce que la page fait quand on touche une case. */
export interface ActionsCase {
  onClic: (c: CaseGrille) => void
  onAppui: (c: CaseGrille) => void
  onGlisser: (c: CaseGrille) => void
  onTouche: (c: CaseGrille, touche: string) => boolean
}

const fmtJourLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

function texte(c: CaseGrille) {
  if (c.conge) return { haut: c.maladie ? 'Maladie' : 'Congé', bas: '' }
  if (c.modele) return { haut: c.modele.code, bas: texteCreneaux(c.creneaux) }
  if (!c.creneaux.length) return { haut: 'repos', bas: '' }
  const [a, b] = c.creneaux
  return {
    haut: `${heureCourte(a.debut)}–${heureCourte(a.fin)}`,
    bas: b ? `${heureCourte(b.debut)}–${heureCourte(b.fin)}` : '',
  }
}

function style(c: CaseGrille) {
  if (c.choisie)
    return {
      background: 'var(--c-marque-doux)',
      color: 'var(--c-marque-texte)',
      borderColor: 'var(--c-marque)',
      boxShadow: '0 0 0 2px var(--c-marque)',
    }
  if (c.conge && c.maladie)
    return { background: 'var(--c-attention-doux)', color: 'var(--c-attention-texte)', borderColor: 'transparent' }
  if (c.conge) {
    return {
      background: 'repeating-linear-gradient(135deg, var(--c-doux) 0 6px, var(--c-carte) 6px 12px)',
      color: 'var(--c-gris)',
      borderColor: 'transparent',
    }
  }
  if (c.modele) {
    const m = COULEURS_MODELES[c.modele.couleur] ?? COULEURS_MODELES[0]
    return { background: m.fond, color: m.texte, borderColor: 'transparent' }
  }
  if (c.creneaux.length) return { background: 'var(--c-doux)', color: 'var(--c-encre)', borderColor: 'transparent' }
  return { background: 'var(--c-fond)', color: 'var(--c-gris)', borderColor: 'transparent' }
}

const DEPLACEMENTS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

/** Bouton d'une case, avec les touches du clavier (flèches, lettre d'un horaire type, Suppr). */
export default function Cellule({
  c,
  nom,
  ligne,
  colonne,
  actions,
  numero,
  inactive = false,
  hauteur = 'h-[54px]',
}: {
  c: CaseGrille
  nom: string
  ligne: number
  colonne: number
  actions: ActionsCase
  numero?: number
  inactive?: boolean
  hauteur?: string
}) {
  const t = texte(c)

  function clavier(e: KeyboardEvent<HTMLButtonElement>) {
    const d = DEPLACEMENTS[e.key]
    if (d) {
      e.preventDefault()
      e.currentTarget
        .closest('table')
        ?.querySelector<HTMLButtonElement>(`[data-l="${ligne + d[0]}"][data-c="${colonne + d[1]}"]`)
        ?.focus()
      return
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && actions.onTouche(c, e.key)) e.preventDefault()
  }

  const description = c.conge
    ? c.maladie
      ? 'en arrêt maladie'
      : 'en congé'
    : c.creneaux.length
      ? `${c.modele ? `${c.modele.nom}, ` : ''}${texteDetaille(c.creneaux)}`
      : 'vide'

  return (
    <button
      type="button"
      data-l={ligne}
      data-c={colonne}
      disabled={c.conge || inactive}
      aria-pressed={c.choisie}
      aria-label={`${nom}, ${fmtJourLong.format(dateDuJour(c.jour))} : ${description}${
        c.congeDemande ? ' (demande de congé en attente)' : ''
      }`}
      title={c.creneaux.length ? texteDetaille(c.creneaux) : undefined}
      onClick={() => actions.onClic(c)}
      onPointerDown={(e) => e.pointerType === 'mouse' && e.button === 0 && actions.onAppui(c)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && e.buttons === 1 && actions.onGlisser(c)}
      onKeyDown={clavier}
      className={`relative flex ${hauteur} w-full flex-col items-center justify-center gap-px rounded-xl border px-0.5 hover:brightness-95 leading-tight select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-encre disabled:cursor-not-allowed ${
        inactive ? 'opacity-35' : ''
      }`}
      style={style(c)}
    >
      {numero !== undefined && (
        <span className="absolute top-0.5 left-1.5 text-[10px] font-bold text-gris">{numero}</span>
      )}
      <span
        className={
          !c.creneaux.length && !c.conge
            ? 'text-[11px] font-medium'
            : `font-bold ${c.modele ? 'text-[14px]' : 'text-[12px]'}`
        }
      >
        {t.haut}
      </span>
      {t.bas && <span className="max-w-full truncate text-[10px] font-medium sm:text-[11px]">{t.bas}</span>}
      {c.congeDemande && (
        <span
          className="absolute right-1 bottom-1 size-2 rounded-full bg-attention"
          title="Demande de congé en attente"
        />
      )}
      {c.creneaux.some((x) => x.note) && (
        <svg
          aria-hidden="true"
          className="absolute bottom-1 left-1"
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      )}
      {c.modifiee && (
        <span className="absolute top-1 right-1 size-2 rounded-full bg-marque" title="Pas encore enregistré" />
      )}
    </button>
  )
}

import type { ReactNode, SVGProps } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { initiales } from '../lib/couleurs'
import { useEnLigne } from '../lib/horsLigne'
import { accesCuisine } from '../lib/types'
import { useAlertesCuisine } from '../lib/useAlertesCuisine'
import { useDemandesEnAttente } from '../lib/useDemandesEnAttente'
import { BoutonInstaller } from './pwa/Installation'
import Cloche from './Cloche'
import {
  IconeCalendrier,
  IconeCoche,
  IconeCompte,
  IconeEquipe,
  IconeEuro,
  IconeSortie,
  IconeSoleil,
  IconeToque,
} from './Icones'

interface Lien {
  vers: string
  texte: string
  icone: (p: SVGProps<SVGSVGElement>) => ReactNode
  badge?: number
  /** false : pas dans la barre du bas sur téléphone (trop de liens), seulement sur ordinateur. */
  mobile?: boolean
  /** Autres pages où le lien reste allumé. */
  aussi?: string[]
}

/** « Mon espace » de l'admin : ses propres horaires, congés et acomptes, en onglets. */
const ESPACE = [
  { vers: '/mon-planning', texte: 'Planning' },
  { vers: '/mes-conges', texte: 'Congés' },
  { vers: '/mes-acomptes', texte: 'Acomptes' },
]

function OngletsEspace() {
  return (
    <nav aria-label="Mon espace" className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-doux p-1 md:max-w-md">
      {ESPACE.map((o) => (
        <NavLink
          key={o.vers}
          to={o.vers}
          className={({ isActive }) =>
            `flex h-10 items-center justify-center rounded-xl text-sm ${isActive ? 'bg-carte font-semibold text-encre shadow-sm' : 'font-medium text-gris'}`
          }
        >
          {o.texte}
        </NavLink>
      ))}
    </nav>
  )
}

const lienHaut = ({ isActive }: { isActive: boolean }) =>
  `flex h-11 items-center gap-2.5 rounded-xl px-3 text-sm ${
    isActive ? 'bg-marque-doux font-bold text-marque-texte' : 'font-medium text-gris hover:bg-doux hover:text-encre'
  }`

const lienBas = ({ isActive }: { isActive: boolean }) =>
  `relative mx-0.5 flex h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] ${
    isActive ? 'bg-marque font-bold text-sur-marque' : 'font-semibold text-gris'
  }`

function Pastille({ n }: { n?: number }) {
  if (!n) return null
  return (
    <span
      className="min-w-[20px] rounded-full bg-rose px-1.5 text-center text-[11px] leading-5 font-bold text-white"
      aria-label={`${n} en attente`}
    >
      {n}
    </span>
  )
}

function Logo() {
  return (
    <span className="titre flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-marque text-base font-extrabold text-sur-marque">
      O'
    </span>
  )
}

export default function Gabarit({
  titre,
  surtitre,
  sousTitre,
  actions,
  children,
}: {
  titre: string
  /** Petite ligne au-dessus du titre (ex. la date du jour). */
  surtitre?: ReactNode
  /** Petite ligne sous le titre. */
  sousTitre?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  const { profil, deconnexion } = useAuth()
  const admin = profil?.role === 'admin'
  const enAttente = useDemandesEnAttente('conges', admin)
  const acomptesEnAttente = useDemandesEnAttente('acomptes', admin)
  const cuisine = accesCuisine(profil?.role)
  const alertesCuisine = useAlertesCuisine(cuisine, admin)
  const enLigne = useEnLigne()
  const { pathname } = useLocation()
  const dansEspace = admin && ESPACE.some((o) => o.vers === pathname)

  const liens: Lien[] = admin
    ? [
        { vers: '/admin/planning', texte: 'Planning', icone: IconeCalendrier },
        // Ses propres horaires, congés et acomptes (sur téléphone : depuis « Compte », la barre du bas est déjà pleine).
        {
          vers: '/mon-planning',
          texte: 'Mon espace',
          icone: IconeCompte,
          mobile: false,
          aussi: ['/mes-conges', '/mes-acomptes'],
        },
        { vers: '/admin/employes', texte: 'Employés', icone: IconeEquipe },
        { vers: '/admin/conges', texte: 'Congés', icone: IconeSoleil, badge: enAttente },
        { vers: '/admin/acomptes', texte: 'Acomptes', icone: IconeEuro, badge: acomptesEnAttente },
      ]
    : [
        { vers: '/mon-planning', texte: 'Planning', icone: IconeCalendrier },
        { vers: '/mes-conges', texte: 'Congés', icone: IconeSoleil },
        { vers: '/mes-acomptes', texte: 'Acomptes', icone: IconeEuro },
      ]
  if (cuisine) liens.push({ vers: '/cuisine', texte: 'Cuisine', icone: IconeToque, badge: alertesCuisine })
  // Checklists : pour tous. Sur téléphone, l'admin y accède depuis « Compte » (barre du bas déjà pleine).
  liens.splice(admin ? liens.length : 1, 0, { vers: '/taches', texte: 'Tâches', icone: IconeCoche, mobile: !admin })
  const liensBas = liens.filter((l) => l.mobile !== false)

  return (
    <div className="min-h-dvh pb-28 md:flex md:gap-4 md:p-4 md:pb-4">
      {/* Ordinateur : menu à gauche, dans une grande carte arrondie. */}
      <header className="sticky top-4 z-20 hidden h-[calc(100dvh-2rem)] w-60 shrink-0 flex-col rounded-[28px] border border-ligne bg-carte px-3.5 py-5 md:flex">
        <div className="flex items-center gap-2.5 px-2 pb-5">
          <Logo />
          <div>
            <div className="titre text-[17px] font-bold">O'pokebar</div>
            <div className="text-xs text-gris">{admin ? 'Espace admin' : 'Mon espace'}</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {liens.map((l) => (
            <NavLink
              key={l.vers}
              to={l.vers}
              className={({ isActive }) => lienHaut({ isActive: isActive || !!l.aussi?.includes(pathname) })}
            >
              <l.icone width={18} height={18} />
              <span className="mr-auto">{l.texte}</span>
              <Pastille n={l.badge} />
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <BoutonInstaller />
          <div className="flex items-center gap-1 rounded-[18px] bg-fond p-2">
            <NavLink
              to="/mon-compte"
              aria-label="Mon compte"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 hover:bg-doux"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-nuit text-[13px] font-bold text-white">
                {initiales(profil?.prenom ?? '', profil?.nom ?? '')}
              </span>
              <span className="min-w-0 text-[13px]">
                <span className="block truncate font-semibold">
                  {profil?.prenom} {profil?.nom}
                </span>
                <span className="block text-gris">{admin ? 'Admin' : 'Mon compte'}</span>
              </span>
            </NavLink>
            <button
              type="button"
              onClick={() => void deconnexion()}
              aria-label="Déconnexion"
              title="Déconnexion"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-gris hover:bg-doux hover:text-encre"
            >
              <IconeSortie />
            </button>
          </div>
        </div>
      </header>

      <div className="min-w-0 flex-1">
        {!enLigne && (
          <div
            role="status"
            className="border-b border-attention-bord bg-attention-doux px-4 py-2 text-center text-sm font-semibold text-attention-texte md:mb-4 md:rounded-2xl md:border"
          >
            Pas de connexion internet.{' '}
            {admin
              ? 'Les changements ne pourront pas être enregistrés.'
              : 'Vous voyez le planning enregistré sur ce téléphone.'}
          </div>
        )}

        <main className="mx-auto max-w-7xl px-4 pt-5 md:px-4 md:pt-2">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <span className="md:hidden">
              <Logo />
            </span>
            <div className="mr-auto min-w-0">
              {surtitre && <div className="text-[13px] text-gris md:text-sm">{surtitre}</div>}
              <h1 className="text-[24px] leading-tight font-bold md:text-[30px]">{titre}</h1>
              {sousTitre && <p className="mt-0.5 text-[13px] text-gris md:text-sm">{sousTitre}</p>}
            </div>
            {/* Téléphone : la cloche reste à côté du titre, les boutons passent en dessous. */}
            <span className="flex items-center gap-2 md:order-last">
              <span className="md:hidden">
                <BoutonInstaller />
              </span>
              {profil && <Cloche moi={profil.id} />}
            </span>
            {actions && <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">{actions}</div>}
          </div>
          {dansEspace && <OngletsEspace />}
          {children}
        </main>
      </div>

      {/* Téléphone : menu flottant en bas de l'écran. */}
      <nav
        aria-label="Menu"
        className="fixed inset-x-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-20 grid h-16 items-center rounded-3xl border border-ligne bg-carte px-1.5 shadow-[0_12px_32px_var(--c-ombre)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${liensBas.length + 1}, minmax(0, 1fr))` }}
      >
        {liensBas.map((l) => (
          <NavLink key={l.vers} to={l.vers} className={lienBas}>
            <span className="relative">
              <l.icone width={20} height={20} />
              {!!l.badge && (
                <span className="absolute -top-1.5 -right-3">
                  <Pastille n={l.badge} />
                </span>
              )}
            </span>
            {l.texte}
          </NavLink>
        ))}
        <NavLink to="/mon-compte" className={lienBas}>
          <IconeCompte width={20} height={20} />
          Compte
        </NavLink>
      </nav>
    </div>
  )
}

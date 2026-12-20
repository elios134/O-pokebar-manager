import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import OngletCommandes from '../components/cuisine/OngletCommandes'
import OngletDlc from '../components/cuisine/OngletDlc'
import OngletFournisseurs from '../components/cuisine/OngletFournisseurs'
import OngletLivraisons from '../components/cuisine/OngletLivraisons'
import OngletTemperatures from '../components/cuisine/OngletTemperatures'
import OngletVueEnsemble from '../components/cuisine/OngletVueEnsemble'
import Gabarit from '../components/Gabarit'
import Onglets from '../components/Onglets'
import type { Nom } from '../lib/cuisine'
import { jourLocal, jourSuivant } from '../lib/dates'
import { supabase } from '../lib/supabase'

const ONGLETS = [
  { id: 'ensemble', texte: 'Vue d’ensemble' },
  { id: 'dlc', texte: 'DLC' },
  { id: 'temperatures', texte: 'Températures' },
  { id: 'commandes', texte: 'À commander' },
  { id: 'livraisons', texte: 'Livraisons' },
  { id: 'fournisseurs', texte: 'Fournisseurs' },
] as const
type Onglet = (typeof ONGLETS)[number]['id']

/** Espace Cuisine (rôle cuisine et admin) : DLC, températures, commandes, livraisons, fournisseurs. */
export default function Cuisine() {
  const { profil } = useAuth()
  const admin = profil?.role === 'admin'
  const [params, setParams] = useSearchParams()
  // L'admin arrive sur la vue d'ensemble ; le cuisinier directement sur les DLC.
  const parDefaut: Onglet = admin ? 'ensemble' : 'dlc'
  const onglets = admin ? ONGLETS : ONGLETS.filter((o) => o.id !== 'ensemble')
  const onglet: Onglet = onglets.find((o) => o.id === params.get('onglet'))?.id ?? parDefaut
  const choisir = (id: Onglet) => setParams(id === parDefaut ? {} : { onglet: id })
  const [noms, setNoms] = useState<Nom[]>([])

  const [compte, setCompte] = useState({ dlc: 0, frigos: [] as string[] })

  // Compteurs des onglets : produits à utiliser vite, frigos pas encore relevés aujourd'hui.
  useEffect(() => {
    let annule = false
    const charger = () => {
      const aujourdhui = jourLocal(new Date())
      void Promise.all([
        supabase
          .from('dlc_produits')
          .select('id', { count: 'exact', head: true })
          .is('retire_le', null)
          .lte('dlc', jourSuivant(aujourdhui)),
        supabase.from('frigos').select('id, nom').order('ordre').order('nom'),
        supabase.from('releves_temperature').select('frigo_id').eq('jour', aujourdhui),
      ]).then(([d, f, r]) => {
        if (annule || f.error || r.error) return
        const releves = new Set((r.data ?? []).map((x) => x.frigo_id as string))
        setCompte({
          dlc: d.count ?? 0,
          frigos: (f.data ?? []).filter((x) => !releves.has(x.id as string)).map((x) => x.nom as string),
        })
      })
    }
    charger()
    window.addEventListener('cuisine-modifiee', charger)
    return () => {
      annule = true
      window.removeEventListener('cuisine-modifiee', charger)
    }
  }, [])

  // Noms de l'équipe, pour afficher qui a demandé un produit ou reçu une livraison.
  useEffect(() => {
    void supabase.rpc('noms_equipe').then(({ data }) => setNoms((data ?? []) as Nom[]))
  }, [])

  return (
    <Gabarit
      titre="Cuisine"
      actions={
        <Link
          to="/cuisine/registre"
          className="flex h-11 items-center rounded-2xl border border-ligne-forte bg-carte px-4 text-sm font-semibold text-encre hover:bg-fond"
        >
          Registre PDF
        </Link>
      }
    >
      <Onglets
        pilules
        onglets={onglets.map((o) => {
          const n = o.id === 'dlc' ? compte.dlc : o.id === 'temperatures' ? compte.frigos.length : 0
          return n ? { ...o, texte: `${o.texte} · ${n}` } : o
        })}
        actif={onglet}
        onChoisir={choisir}
      />
      {compte.frigos.length > 0 && onglet !== 'temperatures' && onglet !== 'ensemble' && (
        <section
          aria-label="Frigos à relever"
          className="mb-3 flex items-center gap-2.5 rounded-[20px] bg-attention-doux px-3.5 py-3 text-sm font-semibold text-attention-texte"
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0Z" />
          </svg>
          <span className="mr-auto">
            {compte.frigos.length === 1
              ? `${compte.frigos[0]} pas encore relevé`
              : `${compte.frigos.length} frigos pas encore relevés`}
          </span>
          <button type="button" onClick={() => choisir('temperatures')} className="underline">
            Relever
          </button>
        </section>
      )}
      {onglet === 'ensemble' && <OngletVueEnsemble noms={noms} onOnglet={choisir} />}
      {onglet === 'dlc' && <OngletDlc />}
      {onglet === 'temperatures' && <OngletTemperatures admin={admin} />}
      {onglet === 'commandes' && profil && <OngletCommandes admin={admin} moi={profil.id} profils={noms} />}
      {onglet === 'livraisons' && <OngletLivraisons admin={admin} noms={noms} />}
      {onglet === 'fournisseurs' && <OngletFournisseurs admin={admin} />}
    </Gabarit>
  )
}

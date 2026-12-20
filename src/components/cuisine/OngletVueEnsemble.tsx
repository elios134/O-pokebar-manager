import { useCallback, useEffect, useState } from 'react'
import { jourLocal } from '../../lib/dates'
import {
  CHAMPS_COMMANDE,
  CHAMPS_DLC,
  CHAMPS_FOURNISSEUR,
  CHAMPS_FRIGO,
  CHAMPS_RELEVE,
  enNombre,
  horsLimites,
  joursAvantDlc,
  texteTemperature,
  type Commande,
  type Fournisseur,
  type Frigo,
  type Nom,
  type ProduitDlc,
  type Releve,
} from '../../lib/cuisine'
import { supabase } from '../../lib/supabase'
import { signalerCuisineModifiee } from '../../lib/useAlertesCuisine'

const fmtJM = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const fmtHeure = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const pastille = 'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap'

/** Vue d'ensemble de la cuisine : frigos du jour, DLC proches, produits à commander. */
export default function OngletVueEnsemble({
  noms,
  onOnglet,
}: {
  noms: Nom[]
  onOnglet: (id: 'dlc' | 'temperatures' | 'commandes') => void
}) {
  const [aujourdhui] = useState(() => jourLocal(new Date()))
  const [donnees, setDonnees] = useState<{
    frigos: Frigo[]
    releves: Releve[]
    dlc: ProduitDlc[]
    commandes: Commande[]
    fournisseurs: Fournisseur[]
  } | null>(null)
  const [erreur, setErreur] = useState(false)

  const charger = useCallback(
    () =>
      Promise.all([
        supabase.from('frigos').select(CHAMPS_FRIGO).order('ordre').order('nom'),
        supabase.from('releves_temperature').select(CHAMPS_RELEVE).eq('jour', aujourdhui),
        supabase.from('dlc_produits').select(CHAMPS_DLC).is('retire_le', null).order('dlc').limit(6),
        supabase.from('commandes').select(CHAMPS_COMMANDE).eq('statut', 'a_commander').order('cree_le'),
        supabase.from('fournisseurs').select(CHAMPS_FOURNISSEUR).order('nom'),
      ]).then(([f, r, d, c, fo]) => {
        if (f.error || r.error || d.error || c.error) return setErreur(true)
        setDonnees({
          frigos: (f.data as Frigo[]).map((x) => enNombre(x, ['temp_min', 'temp_max'])),
          releves: (r.data as Releve[]).map((x) => enNombre(x, ['temperature'])),
          dlc: d.data as ProduitDlc[],
          commandes: c.data as Commande[],
          fournisseurs: (fo.data ?? []) as Fournisseur[],
        })
      }),
    [aujourdhui],
  )

  useEffect(() => {
    void charger()
  }, [charger])

  async function commande(c: Commande) {
    const { error } = await supabase.from('commandes').update({ statut: 'commande' }).eq('id', c.id)
    if (error) return setErreur(true)
    signalerCuisineModifiee()
    void charger()
  }

  if (erreur) return <p className="text-alerte-texte">Impossible de charger la cuisine.</p>
  if (!donnees) return <p className="text-gris">Chargement…</p>

  const prenom = (id: string | null) => noms.find((n) => n.id === id)?.prenom ?? 'quelqu’un'
  const parFournisseur = new Map<string, Commande[]>()
  for (const c of donnees.commandes) {
    const nom = donnees.fournisseurs.find((f) => f.id === c.fournisseur_id)?.nom ?? 'Sans fournisseur'
    parFournisseur.set(nom, [...(parFournisseur.get(nom) ?? []), c])
  }
  const carte = 'rounded-3xl border border-ligne bg-carte p-4'

  return (
    <div className="flex flex-col gap-4">
      {donnees.frigos.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(200px,100%),1fr))] gap-3">
          {donnees.frigos.map((f) => {
            const r = donnees.releves.find((x) => x.frigo_id === f.id)
            const ko = r && horsLimites(r.temperature, f)
            return (
              <button
                key={f.id}
                type="button"
                aria-label={`${f.nom} : ${r ? texteTemperature(r.temperature) : 'pas encore relevé'}`}
                onClick={() => onOnglet('temperatures')}
                className={`${carte} flex flex-col gap-1.5 text-left hover:bg-doux`}
              >
                <span className="flex w-full items-center gap-2">
                  <span className="mr-auto font-semibold">{f.nom}</span>
                  <span className="text-xs text-gris">
                    {f.temp_min} à {f.temp_max} °C
                  </span>
                </span>
                <span
                  className={`titre text-[34px] leading-tight font-extrabold ${ko ? 'text-alerte-texte' : r ? '' : 'text-gris-clair'}`}
                >
                  {r ? texteTemperature(r.temperature) : '— °C'}
                </span>
                <span
                  className={`${pastille} ${
                    !r
                      ? 'bg-attention-doux text-attention-texte'
                      : ko
                        ? 'bg-alerte-doux text-alerte-texte'
                        : 'bg-ok-doux text-ok-texte'
                  }`}
                >
                  {!r
                    ? 'Pas encore relevé'
                    : `${ko ? 'Hors limites' : 'OK'} · ${r.releve_par ? `${prenom(r.releve_par)} ` : ''}${fmtHeure.format(new Date(r.releve_le))}`}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-4">
        <section aria-label="DLC à surveiller" className={`${carte} flex flex-col`}>
          <div className="mb-1 flex items-center">
            <h2 className="mr-auto text-lg font-bold">DLC à surveiller</h2>
            <button type="button" onClick={() => onOnglet('dlc')} className="text-sm font-semibold text-marque-texte">
              Tout voir
            </button>
          </div>
          {donnees.dlc.length === 0 && <p className="py-3 text-sm text-gris">Aucun produit suivi.</p>}
          <ul className="divide-y divide-ligne">
            {donnees.dlc.map((p) => {
              const j = joursAvantDlc(p.dlc, aujourdhui)
              const ton =
                j <= 0
                  ? 'bg-alerte-doux text-alerte-texte'
                  : j === 1
                    ? 'bg-attention-doux text-attention-texte'
                    : 'bg-doux text-gris'
              return (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <span
                    aria-hidden="true"
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${ton}`}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <rect x="3" y="5" width="18" height="14" rx="3" />
                      <circle cx="9" cy="10" r="1.6" />
                      <path d="m21 16-5-5-9 8" />
                    </svg>
                  </span>
                  <span className="mr-auto min-w-0">
                    <span className="block truncate font-bold">{p.nom}</span>
                    <span className="text-xs text-gris">
                      DLC le {fmtJM.format(new Date(`${p.dlc}T12:00`))}
                      {p.ouvert_le && ` · ouvert le ${fmtJM.format(new Date(`${p.ouvert_le}T12:00`))}`}
                    </span>
                  </span>
                  <span className={`${pastille} ${ton}`}>
                    {j < 0 ? 'Dépassée' : j === 0 ? "Aujourd'hui" : j === 1 ? 'Demain' : `Dans ${j} j`}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section aria-label="À commander" className={`${carte} flex flex-col`}>
          <div className="mb-1 flex items-center">
            <h2 className="mr-auto text-lg font-bold">À commander</h2>
            <button
              type="button"
              onClick={() => onOnglet('commandes')}
              className="text-sm font-semibold text-marque-texte"
            >
              Tout voir
            </button>
          </div>
          {donnees.commandes.length === 0 && <p className="py-3 text-sm text-gris">Rien à commander.</p>}
          {[...parFournisseur].map(([fournisseur, liste]) => (
            <div key={fournisseur}>
              <div className="pt-2 text-xs font-bold tracking-wide text-gris uppercase">{fournisseur}</div>
              <ul className="divide-y divide-ligne">
                {liste.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <span className="mr-auto min-w-0">
                      <b>{c.produit}</b>
                      {c.quantite && ` · ${c.quantite}`}
                      <span className="block text-xs text-gris">demandé par {prenom(c.demande_par)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void commande(c)}
                      className="h-[38px] shrink-0 rounded-xl bg-ok px-3 text-[13px] font-bold text-sur-marque hover:bg-ok-fonce"
                    >
                      Commandé
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CHAMPS_DLC, joursAvantDlc, reduirePhoto, type ProduitDlc } from '../../lib/cuisine'
import { dateDuJour, jourLocal } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { signalerCuisineModifiee } from '../../lib/useAlertesCuisine'
import Fenetre, { boutonPrincipal, boutonSecondaire, champ, etiquette } from '../Fenetre'

const fmtDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
const date = (j: string) => fmtDate.format(dateDuJour(j))

function etiquetteDlc(jours: number) {
  if (jours < 0) return { texte: `Dépassée de ${-jours} j`, classe: 'bg-alerte-doux text-alerte-texte' }
  if (jours === 0) return { texte: "Aujourd'hui", classe: 'bg-alerte-doux text-alerte-texte' }
  if (jours === 1) return { texte: 'Demain', classe: 'bg-attention-doux text-attention-texte' }
  return { texte: `Dans ${jours} j`, classe: 'bg-doux text-gris' }
}

/** DLC : liste des produits ouverts / entamés, triés par date limite, avec photo de l'étiquette. */
export default function OngletDlc() {
  const [produits, setProduits] = useState<ProduitDlc[] | null>(null)
  const [photos, setPhotos] = useState<Record<string, string>>({})
  const [ajout, setAjout] = useState(false)
  const [agrandie, setAgrandie] = useState<{ url: string; nom: string } | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)
  const [aujourdhui] = useState(() => jourLocal(new Date()))

  const charger = useCallback(
    () =>
      supabase
        .from('dlc_produits')
        .select(CHAMPS_DLC)
        .is('retire_le', null)
        .order('dlc')
        .then(async ({ data, error }) => {
          if (error) return setMessage({ type: 'erreur', texte: 'Impossible de charger les produits.' })
          const liste = data as ProduitDlc[]
          setProduits(liste)
          // Liens temporaires vers les photos (le stockage est privé).
          const chemins = liste.map((p) => p.photo).filter((x): x is string => !!x)
          if (!chemins.length) return
          const { data: liens } = await supabase.storage.from('dlc').createSignedUrls(chemins, 3600)
          setPhotos(Object.fromEntries((liens ?? []).filter((l) => l.signedUrl).map((l) => [l.path, l.signedUrl])))
        }),
    [],
  )

  useEffect(() => {
    void charger()
  }, [charger])

  async function retirer(p: ProduitDlc) {
    const { error } = await supabase.from('dlc_produits').update({ retire_le: new Date().toISOString() }).eq('id', p.id)
    setMessage(
      error ? { type: 'erreur', texte: 'Action impossible.' } : { type: 'ok', texte: `${p.nom} retiré de la liste.` },
    )
    signalerCuisineModifiee()
    void charger()
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setAjout(true)}
        className="flex h-[54px] w-full items-center justify-center gap-2.5 rounded-[18px] bg-marque px-4 text-[15px] font-bold text-sur-marque hover:bg-marque-fonce md:w-fit md:px-6"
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
          strokeLinejoin="round"
        >
          <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
        Photographier une étiquette
      </button>

      {message && (
        <p
          role={message.type === 'erreur' ? 'alert' : 'status'}
          className={`rounded-2xl px-3 py-2 text-sm ${message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'}`}
        >
          {message.texte}
        </p>
      )}

      {produits === null ? (
        <p className="text-gris">Chargement…</p>
      ) : produits.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-ligne-forte bg-carte p-8 text-center text-gris">
          Aucun produit suivi pour le moment.
        </div>
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {produits.map((p) => {
            const e = etiquetteDlc(joursAvantDlc(p.dlc, aujourdhui))
            const photo = p.photo ? photos[p.photo] : undefined
            return (
              <li
                key={p.id}
                className="flex items-center gap-3 rounded-[20px] border border-ligne bg-carte px-3 py-2.5"
              >
                {photo ? (
                  <button
                    type="button"
                    onClick={() => setAgrandie({ url: photo, nom: p.nom })}
                    aria-label={`Voir la photo de l'étiquette : ${p.nom}`}
                    className="size-[52px] shrink-0 overflow-hidden rounded-[14px]"
                  >
                    <img src={photo} alt="" className="size-full object-cover" />
                  </button>
                ) : (
                  <span
                    aria-hidden="true"
                    className={`flex size-[52px] shrink-0 items-center justify-center rounded-[14px] ${e.classe}`}
                  >
                    <svg
                      width="22"
                      height="22"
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
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-bold">{p.nom}</div>
                  <div className="text-xs text-gris">
                    DLC {date(p.dlc)}
                    {p.ouvert_le && ` · ouvert le ${date(p.ouvert_le)}`}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${e.classe}`}>
                    {e.texte}
                  </span>
                  <button
                    type="button"
                    onClick={() => void retirer(p)}
                    className="rounded-lg px-1 text-xs font-semibold text-gris underline hover:text-encre"
                  >
                    Utilisé / jeté
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {ajout && (
        <FenetreProduit
          onFermer={() => setAjout(false)}
          onAjoute={(nom) => {
            setAjout(false)
            setMessage({ type: 'ok', texte: `${nom} ajouté.` })
            signalerCuisineModifiee()
            void charger()
          }}
        />
      )}
      {agrandie && (
        <Fenetre titre={agrandie.nom} onFermer={() => setAgrandie(null)} large>
          <img
            src={agrandie.url}
            alt={`Étiquette : ${agrandie.nom}`}
            className="max-h-[70dvh] w-full rounded-xl object-contain"
          />
        </Fenetre>
      )}
    </div>
  )
}

function FenetreProduit({ onFermer, onAjoute }: { onFermer: () => void; onAjoute: (nom: string) => void }) {
  const [nom, setNom] = useState('')
  const [ouvert, setOuvert] = useState(() => jourLocal(new Date()))
  const [dlc, setDlc] = useState('')
  const [fichier, setFichier] = useState<File | null>(null)
  const [apercu, setApercu] = useState<string | null>(null)

  function choisirPhoto(f: File | null) {
    if (apercu) URL.revokeObjectURL(apercu)
    setFichier(f)
    setApercu(f ? URL.createObjectURL(f) : null)
  }
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    if (!nom.trim() || !dlc) return
    setEnvoi(true)
    setErreur(null)
    let photo: string | null = null
    if (fichier) {
      try {
        const image = await reduirePhoto(fichier)
        const chemin = `${jourLocal(new Date())}/${crypto.randomUUID()}.jpg`
        const { error } = await supabase.storage.from('dlc').upload(chemin, image, { contentType: 'image/jpeg' })
        if (error) throw error
        photo = chemin
      } catch {
        setEnvoi(false)
        return setErreur("La photo n'a pas pu être envoyée. Réessayez, ou enregistrez sans photo.")
      }
    }
    const { error } = await supabase
      .from('dlc_produits')
      .insert({ nom: nom.trim(), ouvert_le: ouvert || null, dlc, photo })
    setEnvoi(false)
    if (error) return setErreur('Enregistrement impossible. Réessayez.')
    onAjoute(nom.trim())
  }

  return (
    <Fenetre titre="Ajouter un produit" onFermer={onFermer}>
      <form onSubmit={ajouter} className="flex flex-col gap-4">
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ligne-forte bg-fond p-4 text-sm font-semibold text-marque-texte">
          {apercu ? (
            <img src={apercu} alt="Photo de l'étiquette" className="max-h-48 rounded-lg object-contain" />
          ) : null}
          {apercu ? 'Changer la photo' : "Prendre en photo l'étiquette (facultatif)"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => choisirPhoto(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className={etiquette}>
          Produit
          <input
            required
            maxLength={80}
            placeholder="Ex. : crème fraîche"
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            className={champ}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiquette}>
            Ouvert le
            <input type="date" value={ouvert} onChange={(e) => setOuvert(e.target.value)} className={champ} />
          </label>
          <label className={etiquette}>
            DLC
            <input type="date" required value={dlc} onChange={(e) => setDlc(e.target.value)} className={champ} />
          </label>
        </div>
        {erreur && (
          <p role="alert" className="rounded-lg bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
            {erreur}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onFermer} className={boutonSecondaire}>
            Annuler
          </button>
          <button type="submit" disabled={envoi || !nom.trim() || !dlc} className={boutonPrincipal}>
            {envoi ? 'Enregistrement…' : 'Ajouter'}
          </button>
        </div>
      </form>
    </Fenetre>
  )
}

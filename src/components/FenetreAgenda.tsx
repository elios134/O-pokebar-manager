import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Fenetre from './Fenetre'

/** Lien d'abonnement : https://…/functions/v1/agenda?jeton=… */
const lienHttps = (jeton: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agenda?jeton=${jeton}`

/**
 * Ajouter son planning à l'agenda du téléphone : abonnement à un lien secret.
 * Le téléphone relit le lien tout seul, donc les changements du planning s'y reportent.
 */
export default function FenetreAgenda({ onFermer }: { onFermer: () => void }) {
  const [jeton, setJeton] = useState<string | null>(null)
  const [erreur, setErreur] = useState(false)
  const [copie, setCopie] = useState(false)
  const [change, setChange] = useState(false)

  function charger(nouveau: boolean) {
    void supabase.rpc('mon_lien_agenda', { p_nouveau: nouveau }).then(({ data, error }) => {
      if (error || typeof data !== 'string') return setErreur(true)
      setErreur(false)
      setJeton(data)
      if (nouveau) setChange(true)
    })
  }

  useEffect(() => {
    charger(false)
  }, [])

  const https = jeton ? lienHttps(jeton) : ''
  const webcal = https.replace(/^https?:/, 'webcal:')
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`
  const gros = 'flex h-14 items-center justify-center gap-2 rounded-[18px] px-4 text-[15px] font-bold'

  async function copier() {
    try {
      await navigator.clipboard.writeText(https)
      setCopie(true)
    } catch {
      setErreur(true)
    }
  }

  function changer() {
    if (
      window.confirm(
        "Changer de lien ? L'ancien lien arrêtera de marcher : il faudra ajouter à nouveau le planning dans l'agenda.",
      )
    )
      charger(true)
  }

  return (
    <Fenetre titre="Ajouter à mon agenda" sousTitre="Vos horaires dans l'agenda de votre téléphone" onFermer={onFermer}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-gris">
          Vos services s'affichent dans votre agenda habituel et se mettent à jour tout seuls quand le planning change
          (en quelques heures au plus).
        </p>
        {erreur && (
          <p role="alert" className="rounded-2xl bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
            Impossible pour le moment. Vérifiez votre connexion et réessayez.
          </p>
        )}
        {!jeton ? (
          !erreur && <p className="text-gris">Chargement…</p>
        ) : (
          <>
            <a href={webcal} className={`${gros} bg-marque text-sur-marque hover:bg-marque-fonce`}>
              iPhone ou iPad
            </a>
            <a
              href={google}
              target="_blank"
              rel="noreferrer"
              className={`${gros} border border-ligne-forte bg-carte text-encre hover:bg-doux`}
            >
              Android (Google Agenda)
            </a>
            <button
              type="button"
              onClick={() => void copier()}
              className="h-11 text-sm font-semibold text-marque-texte"
            >
              {copie ? 'Lien copié' : 'Copier le lien (autre agenda)'}
            </button>
            {change && (
              <p role="status" className="rounded-2xl bg-ok-doux px-3 py-2 text-sm text-ok-texte">
                Nouveau lien prêt. Ajoutez-le à nouveau à votre agenda.
              </p>
            )}
            <p className="border-t border-ligne pt-3 text-xs text-gris">
              Ce lien est personnel : ne le partagez pas. S'il a circulé,{' '}
              <button type="button" onClick={changer} className="font-semibold text-encre underline">
                changez-le
              </button>
              .
            </p>
          </>
        )}
      </div>
    </Fenetre>
  )
}

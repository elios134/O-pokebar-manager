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
  const [appareil, setAppareil] = useState<'iphone' | 'android'>(() =>
    /android/i.test(navigator.userAgent) ? 'android' : 'iphone',
  )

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
  // Google reçoit le lien https direct (avec webcal://, il passe par http:// puis une redirection).
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(https)}`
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
            <div role="tablist" aria-label="Téléphone" className="grid grid-cols-2 gap-1 rounded-2xl bg-doux p-1">
              {(
                [
                  ['iphone', 'iPhone / iPad'],
                  ['android', 'Android / Samsung'],
                ] as const
              ).map(([id, texte]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={appareil === id}
                  onClick={() => setAppareil(id)}
                  className={`h-10 rounded-xl text-sm ${appareil === id ? 'bg-carte font-semibold shadow-sm' : 'font-medium text-gris'}`}
                >
                  {texte}
                </button>
              ))}
            </div>

            {appareil === 'iphone' ? (
              <>
                <a href={webcal} className={`${gros} bg-marque text-sur-marque hover:bg-marque-fonce`}>
                  Ajouter à l'agenda de l'iPhone
                </a>
                <p className="text-xs text-gris">Puis appuyez sur « S'abonner » dans la fenêtre qui s'ouvre.</p>
              </>
            ) : (
              <>
                <section aria-label="Avec Google Agenda" className="flex flex-col gap-2 rounded-[20px] bg-fond p-3.5">
                  <h3 className="text-[15px] font-bold">1. Avec votre compte Google (gratuit)</h3>
                  <p className="text-xs text-gris">
                    Marche aussi avec l'appli Calendrier Samsung : ensuite, dans Calendrier, menu ☰ → Gérer les
                    calendriers → activez « O'pokebar » sous votre compte Google.
                  </p>
                  <a
                    href={google}
                    target="_blank"
                    rel="noreferrer"
                    className={`${gros} bg-marque text-sur-marque hover:bg-marque-fonce`}
                  >
                    Ajouter via Google Agenda
                  </a>
                  <p className="text-xs text-gris">
                    Si la page Google s'affiche mal sur le téléphone : copiez le lien ci-dessous et, sur un ordinateur,
                    ouvrez Google Agenda → Autres agendas « + » → À partir de l'URL.
                  </p>
                </section>
                <section aria-label="Avec ICSx⁵" className="flex flex-col gap-2 rounded-[20px] bg-fond p-3.5">
                  <h3 className="text-[15px] font-bold">2. Avec l'appli ICSx⁵</h3>
                  <p className="text-xs text-gris">
                    Tout se fait sur le téléphone, sans compte Google.{' '}
                    <a
                      href="https://play.google.com/store/apps/details?id=at.bitfire.icsdroid"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-encre underline"
                    >
                      Installez ICSx⁵
                    </a>
                    , puis :
                  </p>
                  <a href={webcal} className={`${gros} border border-ligne-forte bg-carte text-encre hover:bg-doux`}>
                    Ouvrir dans ICSx⁵
                  </a>
                </section>
                <a href={`${https}&telecharger=1`} className="text-center text-sm font-semibold text-marque-texte">
                  Ou télécharger le fichier (une seule fois, sans mise à jour)
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => void copier()}
              className="h-11 text-sm font-semibold text-marque-texte"
            >
              {copie ? 'Lien copié' : 'Copier le lien'}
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

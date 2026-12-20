import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Fenetre from './Fenetre'

/** Lien d'abonnement : https://…/functions/v1/agenda?jeton=… */
const lienHttps = (jeton: string) => `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agenda?jeton=${jeton}`

/**
 * Ajouter son planning à l'agenda du téléphone : abonnement à un lien secret.
 * Le téléphone relit le lien tout seul, donc les changements du planning s'y reportent.
 */
interface EtatGoogle {
  connecte: boolean
  email: string | null
  synchro_le: string | null
  erreur: string | null
}

const MESSAGES_RETOUR: Record<string, [boolean, string]> = {
  ok: [true, "C'est fait : vos horaires arrivent dans Google Agenda, dans l'agenda « O'pokebar »."],
  refuse: [false, "Il faut cocher l'accès à Google Agenda sur la page Google. Réessayez."],
  annule: [false, 'Connexion annulée.'],
  erreur: [false, 'La connexion à Google a échoué. Réessayez.'],
}

const fmtMaj = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export default function FenetreAgenda({ onFermer, retourGoogle }: { onFermer: () => void; retourGoogle?: string }) {
  const [jeton, setJeton] = useState<string | null>(null)
  const [erreur, setErreur] = useState(false)
  const [copie, setCopie] = useState(false)
  const [change, setChange] = useState(false)
  const [appareil, setAppareil] = useState<'iphone' | 'android'>(() =>
    retourGoogle || /android/i.test(navigator.userAgent) ? 'android' : 'iphone',
  )
  const [google, setGoogle] = useState<EtatGoogle | null | undefined>(undefined)
  const [occupe, setOccupe] = useState(false)
  const [messageGoogle, setMessageGoogle] = useState<[boolean, string] | null>(
    retourGoogle ? (MESSAGES_RETOUR[retourGoogle] ?? null) : null,
  )

  function lireGoogle() {
    void supabase.rpc('mon_google_agenda').then(({ data, error }) => {
      if (error) return setGoogle(null)
      setGoogle(((data as EtatGoogle[] | null) ?? [])[0] ?? null)
    })
  }

  async function actionGoogle(action: 'connecter' | 'actualiser' | 'deconnecter') {
    setOccupe(true)
    setMessageGoogle(null)
    const { data, error } = await supabase.functions.invoke('google-agenda', {
      body: { action, retour: window.location.origin + window.location.pathname },
    })
    if (action === 'connecter' && !error && data?.url) {
      window.location.assign(data.url)
      return
    }
    setOccupe(false)
    if (error) setMessageGoogle([false, 'Impossible pour le moment. Réessayez plus tard.'])
    else if (action === 'actualiser')
      setMessageGoogle(
        data?.ok ? [true, 'Agenda mis à jour.'] : [false, 'La mise à jour a échoué. Réessayez plus tard.'],
      )
    else if (action === 'deconnecter')
      setMessageGoogle([true, "Google Agenda déconnecté : l'agenda « O'pokebar » a été retiré."])
    lireGoogle()
  }

  function deconnecter() {
    if (window.confirm("Déconnecter Google Agenda ? L'agenda « O'pokebar » sera retiré de votre compte Google."))
      void actionGoogle('deconnecter')
  }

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
    lireGoogle()
  }, [])

  const https = jeton ? lienHttps(jeton) : ''
  const webcal = https.replace(/^https?:/, 'webcal:')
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
          Vos services s'affichent dans votre agenda habituel et se mettent à jour tout seuls quand le planning change.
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
            ) : (
              <>
                <section aria-label="Google Agenda" className="flex flex-col gap-2 rounded-[20px] bg-fond p-3.5">
                  <h3 className="text-[15px] font-bold">Avec votre compte Google (gratuit)</h3>
                  {messageGoogle && (
                    <p
                      role="status"
                      className={`rounded-2xl px-3 py-2 text-sm ${messageGoogle[0] ? 'bg-ok-doux text-ok-texte' : 'bg-alerte-doux text-alerte-texte'}`}
                    >
                      {messageGoogle[1]}
                    </p>
                  )}
                  {google === undefined ? (
                    <p className="text-sm text-gris">Chargement…</p>
                  ) : google?.connecte ? (
                    <>
                      <p className="text-sm">
                        Connecté{google.email ? ` : ${google.email}` : ''}
                        <br />
                        <span className="text-xs text-gris">
                          {google.erreur === 'deconnecte'
                            ? ''
                            : google.synchro_le
                              ? `Mis à jour le ${fmtMaj.format(new Date(google.synchro_le))}`
                              : 'Première mise à jour en cours…'}
                        </span>
                      </p>
                      {google.erreur === 'deconnecte' ? (
                        <>
                          <p role="alert" className="rounded-2xl bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
                            L'accès a été retiré dans Google. Reconnectez-vous pour continuer.
                          </p>
                          <button
                            type="button"
                            disabled={occupe}
                            onClick={() => void actionGoogle('connecter')}
                            className={`${gros} bg-marque text-sur-marque hover:bg-marque-fonce disabled:opacity-60`}
                          >
                            Reconnecter mon Google Agenda
                          </button>
                        </>
                      ) : (
                        <>
                          {google.erreur && (
                            <p className="text-xs text-alerte-texte">La dernière mise à jour a échoué. Réessayez.</p>
                          )}
                          <button
                            type="button"
                            disabled={occupe}
                            onClick={() => void actionGoogle('actualiser')}
                            className="h-11 rounded-2xl bg-carte text-sm font-semibold disabled:opacity-60"
                          >
                            {occupe ? 'Patientez…' : 'Mettre à jour maintenant'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={occupe}
                        onClick={deconnecter}
                        className="h-10 text-sm font-semibold text-alerte-texte disabled:opacity-60"
                      >
                        Déconnecter Google Agenda
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-gris">
                        Vos services s'ajoutent dans un agenda « O'pokebar » de votre compte Google et se mettent à jour
                        tout seuls. Si Google affiche « application non validée », touchez « Paramètres avancés » puis «
                        Accéder à O'pokebar ».
                      </p>
                      <button
                        type="button"
                        disabled={occupe}
                        onClick={() => void actionGoogle('connecter')}
                        className={`${gros} bg-marque text-sur-marque hover:bg-marque-fonce disabled:opacity-60`}
                      >
                        {occupe ? 'Patientez…' : 'Connecter mon Google Agenda'}
                      </button>
                    </>
                  )}
                  <p className="text-xs text-gris">
                    Calendrier Samsung : si votre compte Google est sur le téléphone, ouvrez Calendrier, menu ☰ → Gérer
                    les calendriers → activez « O'pokebar ».
                  </p>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </Fenetre>
  )
}

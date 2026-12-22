import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import ChampMotDePasse from '../components/ChampMotDePasse'
import { boutonPrincipal } from '../components/Fenetre'
import FormulaireEmail from '../components/FormulaireEmail'
import Gabarit from '../components/Gabarit'
import { CarteInstallation } from '../components/pwa/Installation'
import { CarteNotifications } from '../components/pwa/Notifications'
import FenetreAgenda from '../components/FenetreAgenda'
import { IconeCalendrier, IconeCoche, IconeDocument, IconeEuro, IconeSoleil } from '../components/Icones'
import { initiales } from '../lib/couleurs'
import { choisirTheme, lireTheme } from '../lib/theme'
import { supabase } from '../lib/supabase'
import { useRetourGoogle } from '../lib/retourGoogle'

export default function MonCompte() {
  const { profil, deconnexion } = useAuth()
  const [equipe, setEquipe] = useState<string | null>(null)
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const [motDePasse, setMotDePasse] = useState(false)
  const [theme, setTheme] = useState(lireTheme)
  const retourGoogle = useRetourGoogle()
  const [agenda, setAgenda] = useState(!!retourGoogle)

  useEffect(() => {
    if (!profil?.equipe_id) return
    void supabase
      .from('equipes')
      .select('nom')
      .eq('id', profil.equipe_id)
      .maybeSingle()
      .then(({ data }) => setEquipe(data?.nom ?? null))
  }, [profil?.equipe_id])

  // Documents pas encore ouverts.
  const [nouveaux, setNouveaux] = useState(0)
  useEffect(() => {
    if (!profil || !navigator.onLine) return
    void supabase
      .from('documents')
      .select('id', { count: 'exact', head: true })
      .eq('employe_id', profil.id)
      .is('vu_le', null)
      .then(({ count }) => setNouveaux(count ?? 0))
  }, [profil])

  const differents = confirmation !== '' && mdp !== confirmation

  async function changer(e: FormEvent) {
    e.preventDefault()
    if (mdp.length < 8 || differents) return
    setEnvoi(true)
    setMessage(null)
    const { error } = await supabase.auth.updateUser({ password: mdp })
    setEnvoi(false)
    if (error) {
      const meme = /different|same/i.test(error.message)
      setMessage({
        type: 'erreur',
        texte: meme ? "Le nouveau mot de passe doit être différent de l'ancien." : 'Changement impossible. Réessayez.',
      })
      return
    }
    setMdp('')
    setConfirmation('')
    setMessage({ type: 'ok', texte: 'Mot de passe changé. Utilisez-le à votre prochaine connexion.' })
  }

  const role = profil?.role === 'admin' ? 'Administrateur' : profil?.role === 'cuisine' ? 'Cuisine' : 'Employé'

  return (
    <Gabarit titre="Mon compte">
      <div className="mx-auto flex max-w-xl flex-col gap-3 lg:mx-0">
        <div className="flex flex-col items-center gap-2 pb-2 text-center">
          <span className="titre flex size-[72px] items-center justify-center rounded-full bg-marque-doux text-[26px] font-extrabold text-marque-texte">
            {initiales(profil?.prenom ?? '', profil?.nom ?? '')}
          </span>
          <div>
            <div className="titre text-2xl font-extrabold">
              {profil?.prenom} {profil?.nom}
            </div>
            <div className="text-sm text-gris">{[equipe && `Équipe ${equipe}`, role].filter(Boolean).join(' · ')}</div>
          </div>
        </div>

        <nav
          aria-label="Raccourcis"
          className="divide-y divide-ligne overflow-hidden rounded-3xl border border-ligne bg-carte"
        >
          {profil?.role === 'admin' &&
            (
              [
                [
                  '/mon-planning',
                  'Mon planning',
                  'Mes horaires de la semaine et du mois',
                  IconeCalendrier,
                  'bg-marque-doux text-marque-texte',
                ],
                [
                  '/mes-conges',
                  'Mes congés',
                  'Demander un congé pour moi',
                  IconeSoleil,
                  'bg-attention-doux text-attention-texte',
                ],
                [
                  '/mes-acomptes',
                  'Mes acomptes',
                  'Demander un acompte pour moi',
                  IconeEuro,
                  'bg-ok-doux text-ok-texte',
                ],
              ] as const
            ).map(([vers, texte, detail, Icone, couleur]) => (
              <Link
                key={vers}
                to={vers}
                className="flex min-h-14 items-center gap-3 px-4 py-2 text-[15px] font-semibold text-encre hover:bg-doux"
              >
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${couleur}`}>
                  <Icone width={18} height={18} />
                </span>
                <span className="mr-auto">
                  {texte}
                  <span className="block text-[13px] font-medium text-gris">{detail}</span>
                </span>
              </Link>
            ))}
          <Link
            to="/mes-documents"
            className="flex min-h-14 items-center gap-3 px-4 py-2 text-[15px] font-semibold text-encre hover:bg-doux"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-info-doux text-info-texte">
              <IconeDocument width={18} height={18} />
            </span>
            <span className="mr-auto">
              Mes documents
              <span className="block text-[13px] font-medium text-gris">Contrat, attestations…</span>
            </span>
            {nouveaux > 0 && (
              <span className="rounded-full bg-marque px-2 py-0.5 text-xs font-bold text-sur-marque">
                {nouveaux} nouveau{nouveaux > 1 ? 'x' : ''}
              </span>
            )}
          </Link>
          <Link
            to="/taches"
            className="flex min-h-14 items-center gap-3 px-4 py-2 text-[15px] font-semibold text-encre hover:bg-doux"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ok-doux text-ok-texte">
              <IconeCoche width={18} height={18} />
            </span>
            <span className="mr-auto">
              Checklists
              <span className="block text-[13px] font-medium text-gris">Ouverture, fermeture…</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setAgenda(true)}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-[15px] font-semibold text-encre hover:bg-doux"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-marque-doux text-marque-texte">
              <IconeCalendrier width={18} height={18} />
            </span>
            <span className="mr-auto">
              Ajouter à mon agenda
              <span className="block text-[13px] font-medium text-gris">Mes horaires dans mon téléphone</span>
            </span>
          </button>
        </nav>
        {agenda && <FenetreAgenda onFermer={() => setAgenda(false)} retourGoogle={retourGoogle} />}

        <section aria-label="Mes informations" className="rounded-3xl border border-ligne bg-carte p-4">
          <h2 className="sr-only">Mes informations</h2>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2.5 text-sm">
            <dt className="text-gris">Email</dt>
            <dd className="text-right font-semibold break-all">{profil?.email}</dd>
            {profil?.heures_contrat ? (
              <>
                <dt className="text-gris">Contrat</dt>
                <dd className="text-right font-semibold">{profil.heures_contrat} h par semaine</dd>
              </>
            ) : null}
            <dt className="text-gris">Thème</dt>
            <dd className="flex justify-end">
              <span role="group" aria-label="Thème" className="flex rounded-xl bg-doux p-[3px]">
                {(['clair', 'sombre', 'auto'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={theme === t}
                    onClick={() => {
                      choisirTheme(t)
                      setTheme(t)
                    }}
                    className={`h-8 rounded-[9px] px-2.5 text-xs capitalize ${
                      theme === t ? 'bg-carte font-bold text-encre' : 'font-semibold text-gris'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </span>
            </dd>
          </dl>
          {profil?.role === 'admin' ? (
            <div className="mt-4 border-t border-ligne pt-4">
              <FormulaireEmail
                id={profil.id}
                emailActuel={profil.email}
                onChange={(r) => {
                  setMessage(r)
                  // Recharge pour afficher le nouvel email partout.
                  if (r.type === 'ok') window.setTimeout(() => window.location.reload(), 1500)
                }}
              />
            </div>
          ) : (
            <p className="mt-3 text-xs text-gris">Une erreur ? Demandez à votre responsable de la corriger.</p>
          )}
        </section>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            aria-expanded={motDePasse}
            onClick={() => setMotDePasse((v) => !v)}
            className="h-12 rounded-2xl border border-ligne bg-carte text-sm font-semibold hover:bg-doux"
          >
            Mot de passe
          </button>
          <button
            type="button"
            onClick={() => void deconnexion()}
            className="h-12 rounded-2xl border border-ligne bg-carte text-sm font-semibold text-alerte-texte hover:bg-doux"
          >
            Se déconnecter
          </button>
        </div>

        {message && !motDePasse && (
          <p
            role={message.type === 'erreur' ? 'alert' : 'status'}
            className={`rounded-xl px-3 py-2 text-sm ${message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'}`}
          >
            {message.texte}
          </p>
        )}

        {motDePasse && (
          <form onSubmit={changer} className="flex flex-col gap-4 rounded-3xl border border-ligne bg-carte p-5">
            <h2 className="text-lg font-bold">Changer mon mot de passe</h2>
            <ChampMotDePasse
              libelle="Nouveau mot de passe"
              valeur={mdp}
              onChange={setMdp}
              autoComplete="new-password"
              minLength={8}
              aide="8 caractères minimum."
            />
            <ChampMotDePasse
              libelle="Confirmer le nouveau mot de passe"
              valeur={confirmation}
              onChange={setConfirmation}
              autoComplete="new-password"
              minLength={8}
            />
            {differents && (
              <p className="-mt-2 text-sm font-semibold text-alerte-texte">
                Les deux mots de passe ne sont pas identiques.
              </p>
            )}
            {message && (
              <p
                role={message.type === 'erreur' ? 'alert' : 'status'}
                className={`rounded-xl px-3 py-2 text-sm ${message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'}`}
              >
                {message.texte}
              </p>
            )}
            <button
              type="submit"
              disabled={envoi || mdp.length < 8 || mdp !== confirmation}
              className={boutonPrincipal}
            >
              {envoi ? 'Enregistrement…' : 'Changer le mot de passe'}
            </button>
          </form>
        )}

        <CarteNotifications />
        <CarteInstallation />
      </div>
    </Gabarit>
  )
}

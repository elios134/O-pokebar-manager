import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import ChampMotDePasse from '../components/ChampMotDePasse'
import { boutonPrincipal } from '../components/Fenetre'
import FormulaireEmail from '../components/FormulaireEmail'
import Gabarit from '../components/Gabarit'
import { CarteInstallation } from '../components/pwa/Installation'
import { CarteNotifications } from '../components/pwa/Notifications'
import { IconeSortie } from '../components/Icones'
import { supabase } from '../lib/supabase'

export default function MonCompte() {
  const { profil, deconnexion } = useAuth()
  const [equipe, setEquipe] = useState<string | null>(null)
  const [mdp, setMdp] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)
  const [envoi, setEnvoi] = useState(false)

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

  return (
    <Gabarit titre="Mon compte">
      <nav aria-label="Raccourcis" className="mb-4 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <Link to="/mes-documents" className="flex items-center gap-3 rounded-2xl border border-ligne bg-carte p-4 font-bold text-encre hover:bg-fond">
          <span className="mr-auto">
            Mes documents
            <span className="block text-[13px] font-medium text-gris">Contrat, attestations…</span>
          </span>
          {nouveaux > 0 && (
            <span className="rounded-full bg-marque px-2 py-0.5 text-xs font-extrabold text-sur-marque">
              {nouveaux} nouveau{nouveaux > 1 ? 'x' : ''}
            </span>
          )}
        </Link>
        <Link to="/taches" className="flex items-center gap-3 rounded-2xl border border-ligne bg-carte p-4 font-bold text-encre hover:bg-fond">
          <span className="mr-auto">
            Checklists
            <span className="block text-[13px] font-medium text-gris">Ouverture, fermeture…</span>
          </span>
        </Link>
      </nav>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className="rounded-2xl border border-ligne bg-carte p-5">
          <h2 className="mb-3 text-lg font-extrabold">Mes informations</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">
            <dt className="text-gris">Nom</dt>
            <dd className="font-semibold">
              {profil?.prenom} {profil?.nom}
            </dd>
            <dt className="text-gris">Email</dt>
            <dd className="font-semibold break-all">{profil?.email}</dd>
            <dt className="text-gris">Rôle</dt>
            <dd className="font-semibold">{profil?.role === 'admin' ? 'Administrateur' : profil?.role === 'cuisine' ? 'Cuisine' : 'Employé'}</dd>
            <dt className="text-gris">Équipe</dt>
            <dd className="font-semibold">{equipe ?? 'Aucune'}</dd>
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
          <button
            type="button"
            onClick={() => void deconnexion()}
            className="mt-5 flex h-11 items-center gap-2 rounded-xl border border-ligne-forte px-4 font-semibold hover:bg-fond"
          >
            <IconeSortie />
            Se déconnecter
          </button>
        </section>

        <form onSubmit={changer} className="flex flex-col gap-4 rounded-2xl border border-ligne bg-carte p-5">
          <h2 className="text-lg font-extrabold">Changer mon mot de passe</h2>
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
          {differents && <p className="-mt-2 text-sm font-semibold text-alerte-texte">Les deux mots de passe ne sont pas identiques.</p>}
          {message && (
            <p
              role={message.type === 'erreur' ? 'alert' : 'status'}
              className={`rounded-lg px-3 py-2 text-sm ${
                message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'
              }`}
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

        <CarteNotifications />
        <CarteInstallation />
      </div>
    </Gabarit>
  )
}

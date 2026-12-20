import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { couleurDe, initiales } from '../lib/couleurs'
import { dateDuJour, heureLocale, jourLocal, jourSuivant } from '../lib/dates'
import { useEnLigne } from '../lib/horsLigne'
import { supabase } from '../lib/supabase'
import Fenetre from './Fenetre'

interface Present {
  employe_id: string
  prenom: string
  nom: string
  debut: string
  fin: string
}

const fmtJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * Qui de mon équipe travaille aujourd'hui ou demain, avec les heures (jamais les autres équipes).
 * Visible seulement les jours où je travaille moi-même (la base applique la même règle).
 */
export default function FenetreEquipeDuJour({ onFermer }: { onFermer: () => void }) {
  const { profil } = useAuth()
  const enLigne = useEnLigne()
  const [aujourdhui] = useState(() => jourLocal(new Date()))
  const [jour, setJour] = useState(aujourdhui)
  const [equipe, setEquipe] = useState<string | null>(null)
  // presents = null : erreur ; « repos » : je ne travaille pas ce jour-là.
  const [resultat, setResultat] = useState<{ jour: string; presents: Present[] | null | 'repos' } | null>(null)
  const demain = jourSuivant(aujourdhui)

  useEffect(() => {
    if (!profil?.equipe_id) return
    void supabase
      .from('equipes')
      .select('nom')
      .eq('id', profil.equipe_id)
      .maybeSingle()
      .then(({ data }) => setEquipe(data?.nom ?? null))
  }, [profil?.equipe_id])

  useEffect(() => {
    if (!profil?.equipe_id || !enLigne) return
    let annule = false
    void (async () => {
      // Est-ce que je travaille ce jour-là ?
      const { count, error: e1 } = await supabase
        .from('shifts')
        .select('id', { count: 'exact', head: true })
        .eq('employe_id', profil.id)
        .gte('debut', dateDuJour(jour).toISOString())
        .lt('debut', dateDuJour(jourSuivant(jour)).toISOString())
      if (annule) return
      if (e1) return setResultat({ jour, presents: null })
      if (!count) return setResultat({ jour, presents: 'repos' })
      const { data, error } = await supabase.rpc('equipe_du_jour', { p_jour: jour })
      if (!annule) setResultat({ jour, presents: error ? null : (data as Present[]) })
    })()
    return () => {
      annule = true
    }
  }, [jour, profil?.id, profil?.equipe_id, enLigne])

  const presents = resultat?.jour === jour ? resultat.presents : undefined
  const titreJour = jour === aujourdhui ? "Aujourd'hui" : 'Demain'
  // Une couleur par personne, toujours la même dans la liste.
  const ordre = Array.isArray(presents) ? [...new Set(presents.map((p) => p.employe_id))] : []

  return (
    <Fenetre
      titre={equipe ? `Équipe ${equipe}` : 'Mon équipe'}
      sousTitre={fmtJour.format(dateDuJour(jour)).replace(/^./, (x) => x.toUpperCase())}
      onFermer={onFermer}
    >
      {!profil?.equipe_id ? (
        <p className="rounded-lg bg-fond px-3 py-3 text-sm text-gris">
          Vous n'êtes dans aucune équipe pour l'instant. Demandez à votre responsable de vous en attribuer une.
        </p>
      ) : (
        <>
          <div role="tablist" aria-label="Jour" className="mb-3.5 grid grid-cols-2 gap-1 rounded-2xl bg-doux p-1">
            {[
              { id: aujourdhui, texte: "Aujourd'hui" },
              { id: demain, texte: 'Demain' },
            ].map((o) => (
              <button
                key={o.id}
                type="button"
                role="tab"
                aria-selected={jour === o.id}
                onClick={() => setJour(o.id)}
                className={`h-10 rounded-xl text-sm ${jour === o.id ? 'bg-carte font-semibold shadow-sm' : 'font-medium text-gris'}`}
              >
                {o.texte}
              </button>
            ))}
          </div>

          {!enLigne ? (
            <p className="rounded-lg bg-attention-doux px-3 py-3 text-sm text-attention-texte">
              Pas de connexion internet : impossible de voir l'équipe pour le moment.
            </p>
          ) : presents === undefined ? (
            <p className="text-gris">Chargement…</p>
          ) : presents === 'repos' ? (
            <p className="rounded-2xl border border-dashed border-ligne-forte p-6 text-center text-gris">
              Vous ne travaillez pas {jour === aujourdhui ? "aujourd'hui" : 'demain'}. L'équipe n'est visible que les
              jours où vous travaillez.
            </p>
          ) : presents === null ? (
            <p role="alert" className="rounded-lg bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
              Impossible de charger l'équipe. Réessayez.
            </p>
          ) : presents.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-ligne-forte p-6 text-center text-gris">
              Personne de l'équipe ne travaille ce jour-là.
            </p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label={`Équipe du jour : ${titreJour}`}>
              {presents.map((p, i) => {
                const c = couleurDe(ordre.indexOf(p.employe_id))
                const moi = p.employe_id === profil.id
                return (
                  <li
                    key={`${p.employe_id}-${i}`}
                    className={`flex items-center gap-3 rounded-[18px] p-3 ${moi ? 'bg-marque-doux text-marque-texte' : 'bg-fond'}`}
                  >
                    <span
                      className="flex size-[42px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
                      style={moi ? { background: 'var(--c-carte)' } : { background: c.fond, color: c.texte }}
                    >
                      {initiales(p.prenom, p.nom)}
                    </span>
                    <span className="mr-auto min-w-0 truncate font-semibold">
                      {p.prenom} {p.nom}
                      {moi && <span className="font-medium"> (vous)</span>}
                    </span>
                    <span className="text-right">
                      <span className="titre block text-xl leading-tight font-extrabold">
                        {heureLocale(new Date(p.debut))}
                      </span>
                      <span className={`block text-xs font-medium ${moi ? '' : 'text-gris'}`}>
                        jusqu'à {heureLocale(new Date(p.fin))}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3.5 text-center text-xs text-gris">Visible seulement les jours où vous travaillez.</p>
        </>
      )}
    </Fenetre>
  )
}

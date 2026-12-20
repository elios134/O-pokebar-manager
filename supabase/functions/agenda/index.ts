// Fonction serveur publique : donne les horaires d'un employé au format agenda (.ics).
// Le téléphone s'y abonne avec le lien secret de l'employé (…/agenda?jeton=…).
// Pas de connexion : c'est le lien secret qui protège ; un faux lien ne donne rien.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { construireIcs, type Horaire } from './ics.ts'

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Méthode non autorisée.', { status: 405 })
  const params = new URL(req.url).searchParams
  const jeton = params.get('jeton')?.replace(/\.ics$/, '') ?? ''
  // « telecharger » : le téléphone enregistre le fichier (import unique) au lieu de l'afficher.
  const telecharger = params.has('telecharger')
  if (!/^[0-9a-f]{64}$/.test(jeton)) return new Response('Lien invalide.', { status: 404 })

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.rpc('agenda_horaires', { p_jeton: jeton })
  if (error) return new Response('Erreur.', { status: 500 })
  const horaires = (data ?? []) as Horaire[]
  // Lien changé ou compte désactivé : on le dit, pour que le téléphone arrête.
  if (!horaires.length) {
    const { data: existe } = await supabase.rpc('agenda_lien_valide', { p_jeton: jeton })
    if (!existe) return new Response('Lien invalide.', { status: 404 })
  }
  return new Response(req.method === 'HEAD' ? null : construireIcs(horaires), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `${telecharger ? 'attachment' : 'inline'}; filename="opokebar.ics"`,
      'Cache-Control': 'private, max-age=300',
    },
  })
})

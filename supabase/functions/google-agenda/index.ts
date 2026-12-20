// Google Agenda : l'employé connecte son compte Google, le serveur écrit ses horaires dans un agenda
// « O'pokebar » de ce compte et le tient à jour.
//  - POST { action: 'connecter', retour }  (employé connecté) → adresse de la page Google
//  - GET  ?code=…&state=…                  (retour de Google)  → enregistre, remplit l'agenda, renvoie vers l'app
//  - POST { action: 'actualiser' }          (employé connecté) → met à jour maintenant
//  - POST { action: 'deconnecter' }         (employé connecté) → retire l'agenda et l'accès
//  - POST { action: 'synchro' }             (la base, avec la clé partagée) → met à jour les agendas en attente
// Réglages à mettre dans les secrets des fonctions : GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  AgendaIntrouvable,
  adresseConnexion,
  agendaExiste,
  creerAgenda,
  echangerCode,
  jetonAcces,
  revoquer,
  supprimerAgenda,
  synchroniser,
  type Horaire,
} from './google.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// Adresses de l'app vers lesquelles on peut revenir après Google.
const ORIGINES = [
  'https://o-pokebar-manager-5ir7.vercel.app',
  'https://o-pokebar-manager-5ir7-git-beta-test-bribanick-andre.vercel.app',
  'http://localhost:5173',
  'http://localhost:5180',
]
const PAGES = ['/mon-planning', '/mon-compte']

const CLIENT_ID = Deno.env.get('GOOGLE_CLIENT_ID') ?? ''
const SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') ?? ''
const REDIRECTION = `${Deno.env.get('SUPABASE_URL')}/functions/v1/google-agenda`

interface Connexion {
  employe_id: string
  refresh_token: string
  agenda_id: string | null
  demande_le: string
  synchro_le: string | null
  erreur: string | null
}

function hexa(octets: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(octets)), (o) => o.toString(16).padStart(2, '0')).join('')
}

/** Met à jour l'agenda Google d'un employé. */
async function mettreAJour(admin: SupabaseClient, c: Connexion, accesDeja?: string) {
  const debut = new Date().toISOString()
  try {
    const acces = accesDeja ?? (await jetonAcces(CLIENT_ID, SECRET, c.refresh_token))
    if (!acces) {
      await admin.from('google_agenda').update({ erreur: 'deconnecte' }).eq('employe_id', c.employe_id)
      return
    }
    const de = new Date(Date.now() - 30 * 86400000)
    const a = new Date(Date.now() + 180 * 86400000)
    const { data: profil } = await admin.from('profiles').select('actif').eq('id', c.employe_id).maybeSingle()
    let horaires: Horaire[] = []
    if (profil?.actif) {
      const { data, error } = await admin
        .from('shifts')
        .select('id, debut, fin, note, pause_debut, pause_fin')
        .eq('employe_id', c.employe_id)
        .gte('debut', de.toISOString())
        .lt('debut', a.toISOString())
      if (error) throw new Error(error.message)
      horaires = data as Horaire[]
    }
    let agenda = c.agenda_id
    const nouvelAgenda = async () => {
      agenda = await creerAgenda(acces)
      await admin.from('google_agenda').update({ agenda_id: agenda }).eq('employe_id', c.employe_id)
    }
    if (!agenda) await nouvelAgenda()
    try {
      await synchroniser(acces, agenda!, horaires, de, a)
    } catch (e) {
      // L'employé a supprimé l'agenda dans Google : on le recrée.
      if (!(e instanceof AgendaIntrouvable)) throw e
      await nouvelAgenda()
      await synchroniser(acces, agenda!, horaires, de, a)
    }
    await admin.from('google_agenda').update({ synchro_le: debut, erreur: null }).eq('employe_id', c.employe_id)
  } catch (e) {
    console.error('Mise à jour Google Agenda ratée', c.employe_id, (e as Error).message)
    // On réessaiera au prochain changement, à la demande, ou pendant la nuit.
    await admin
      .from('google_agenda')
      .update({ synchro_le: debut, erreur: (e as Error).message.slice(0, 200) })
      .eq('employe_id', c.employe_id)
  }
}

/** Retour de la page Google. */
async function retourGoogle(admin: SupabaseClient, params: URLSearchParams) {
  const etat = params.get('state') ?? ''
  const { data: ligne } = await admin.from('google_agenda_etats').delete().eq('etat', etat).select().maybeSingle()
  if (!ligne || new Date(ligne.expire_le) < new Date())
    return new Response('Lien expiré. Recommencez depuis l’app.', { status: 400 })
  const vers = (resultat: string) =>
    new Response(null, { status: 302, headers: { Location: `${ligne.retour}?agenda-google=${resultat}` } })

  const code = params.get('code')
  if (!code) return vers('annule')
  try {
    const j = await echangerCode(CLIENT_ID, SECRET, REDIRECTION, code)
    // L'employé a décoché l'accès à l'agenda sur la page Google.
    if (!j.portee.includes('calendar.app.created')) {
      await revoquer(j.refresh)
      return vers('refuse')
    }
    const { data: avant } = await admin
      .from('google_agenda')
      .select('agenda_id')
      .eq('employe_id', ligne.employe_id)
      .maybeSingle()
    // Même compte Google qu'avant : on garde son agenda « O'pokebar ».
    const agenda =
      avant?.agenda_id && (await agendaExiste(j.acces, avant.agenda_id).catch(() => false)) ? avant.agenda_id : null
    const connexion = {
      employe_id: ligne.employe_id,
      refresh_token: j.refresh,
      agenda_id: agenda,
      email: j.email,
      demande_le: new Date().toISOString(),
      synchro_le: null,
      erreur: null,
    }
    const { error } = await admin.from('google_agenda').upsert(connexion)
    if (error) throw new Error(error.message)
    await mettreAJour(admin, connexion, j.acces)
    return vers('ok')
  } catch (e) {
    console.error('Connexion Google ratée', (e as Error).message)
    return vers('erreur')
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  if (!CLIENT_ID || !SECRET) return reponse({ erreur: 'Google Agenda n’est pas encore réglé.' }, 503)

  if (req.method === 'GET') return await retourGoogle(admin, new URL(req.url).searchParams)
  if (req.method !== 'POST') return reponse({ erreur: 'Méthode non autorisée.' }, 405)

  let corps: Record<string, unknown>
  try {
    corps = await req.json()
  } catch {
    return reponse({ erreur: 'Requête invalide.' }, 400)
  }

  // Appel de la base (chaque minute s'il y a du travail).
  if (corps.action === 'synchro') {
    const { data: cle } = await admin.rpc('cle_google_agenda')
    if (!cle || req.headers.get('x-cle-agenda') !== cle) return reponse({ erreur: 'Non autorisé.' }, 401)
    const { data } = await admin.from('google_agenda').select('*').or('erreur.is.null,erreur.neq.deconnecte')
    const aFaire = ((data ?? []) as Connexion[]).filter(
      (c) => !c.synchro_le || new Date(c.demande_le) > new Date(c.synchro_le),
    )
    for (const c of aFaire.slice(0, 20)) await mettreAJour(admin, c)
    return reponse({ faits: Math.min(aFaire.length, 20) })
  }

  // Les autres actions : l'employé connecté.
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: qui, error: errQui } = await admin.auth.getUser(jwt)
  if (errQui || !qui.user) return reponse({ erreur: 'Non connecté.' }, 401)
  const { data: profil } = await admin.from('profiles').select('actif').eq('id', qui.user.id).maybeSingle()
  if (!profil?.actif) return reponse({ erreur: 'Compte inactif.' }, 403)
  const moi = qui.user.id

  if (corps.action === 'connecter') {
    let retour: URL
    try {
      retour = new URL(String(corps.retour ?? ''))
    } catch {
      return reponse({ erreur: 'Adresse de retour invalide.' }, 400)
    }
    if (!ORIGINES.includes(retour.origin)) return reponse({ erreur: 'Adresse de retour refusée.' }, 400)
    const page = PAGES.includes(retour.pathname) ? retour.pathname : '/mon-compte'
    const etat = hexa(32)
    const { error } = await admin
      .from('google_agenda_etats')
      .insert({ etat, employe_id: moi, retour: retour.origin + page })
    if (error) return reponse({ erreur: 'Impossible pour le moment.' }, 500)
    return reponse({ url: adresseConnexion(CLIENT_ID, REDIRECTION, etat) })
  }

  const { data: c } = await admin.from('google_agenda').select('*').eq('employe_id', moi).maybeSingle<Connexion>()
  if (!c) return reponse({ erreur: 'Google Agenda n’est pas connecté.' }, 404)

  if (corps.action === 'actualiser') {
    await mettreAJour(admin, c)
    const { data: apres } = await admin.from('google_agenda').select('erreur').eq('employe_id', moi).maybeSingle()
    return reponse({ ok: !apres?.erreur, erreur: apres?.erreur ?? null })
  }

  if (corps.action === 'deconnecter') {
    const acces = await jetonAcces(CLIENT_ID, SECRET, c.refresh_token).catch(() => null)
    if (acces && c.agenda_id) await supprimerAgenda(acces, c.agenda_id)
    await revoquer(c.refresh_token)
    await admin.from('google_agenda').delete().eq('employe_id', moi)
    return reponse({ ok: true })
  }

  return reponse({ erreur: 'Action inconnue.' }, 400)
})

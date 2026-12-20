// Échanges avec Google (connexion et Google Agenda). Pas de dépendance à Deno : testable avec Node.

export interface Horaire {
  id: string
  debut: string
  fin: string
  note: string | null
  pause_debut: string | null
  pause_fin: string | null
}

type Fetch = typeof fetch

export const PORTEE = 'openid email https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'
const NOM_AGENDA = "O'pokebar"
const TITRE = "Travail O'pokebar"

export class AgendaIntrouvable extends Error {}

/** Identifiant de l'événement Google = identifiant de l'horaire sans tirets (lettres a-f et chiffres : accepté par Google). */
export const idEvenement = (id: string) => id.replace(/-/g, '').toLowerCase()

const heureParis = (iso: string) =>
  new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })

export function evenement(h: Horaire) {
  const details: string[] = []
  if (h.pause_debut && h.pause_fin) details.push(`Pause ${heureParis(h.pause_debut)} – ${heureParis(h.pause_fin)}`)
  if (h.note) details.push(h.note)
  return {
    id: idEvenement(h.id),
    summary: TITRE,
    description: details.join('\n'),
    start: { dateTime: new Date(h.debut).toISOString(), timeZone: 'Europe/Paris' },
    end: { dateTime: new Date(h.fin).toISOString(), timeZone: 'Europe/Paris' },
    status: 'confirmed',
  }
}

interface EvenementGoogle {
  id: string
  summary?: string
  description?: string
  start?: { dateTime?: string }
  end?: { dateTime?: string }
}

const meme = (a: ReturnType<typeof evenement>, b: EvenementGoogle) =>
  (b.summary ?? '') === a.summary &&
  (b.description ?? '') === a.description &&
  Date.parse(b.start?.dateTime ?? '') === Date.parse(a.start.dateTime) &&
  Date.parse(b.end?.dateTime ?? '') === Date.parse(a.end.dateTime)

/** Adresse de la page Google où l'employé accepte. */
export function adresseConnexion(clientId: string, redirection: string, etat: string) {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirection,
    response_type: 'code',
    scope: PORTEE,
    access_type: 'offline',
    prompt: 'consent',
    state: etat,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`
}

/** Code reçu de Google → jetons. */
export async function echangerCode(
  clientId: string,
  secret: string,
  redirection: string,
  code: string,
  f: Fetch = fetch,
): Promise<{ refresh: string; acces: string; email: string | null; portee: string }> {
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      redirect_uri: redirection,
      code,
      grant_type: 'authorization_code',
    }),
  })
  const d = await r.json()
  if (!r.ok || !d.access_token || !d.refresh_token)
    throw new Error(`Échange du code refusé (${r.status}) ${d.error ?? ''}`)
  return { refresh: d.refresh_token, acces: d.access_token, email: emailDuJeton(d.id_token), portee: d.scope ?? '' }
}

/** Email lu dans le jeton d'identité (reçu directement de Google : pas besoin de vérifier la signature). */
export function emailDuJeton(idToken?: string): string | null {
  try {
    const morceau = idToken!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(morceau), (c) => c.charCodeAt(0))))
    return typeof json.email === 'string' ? json.email : null
  } catch {
    return null
  }
}

/** Jeton d'accès à partir du jeton longue durée. null : l'accès a été retiré côté Google. */
export async function jetonAcces(clientId: string, secret: string, refresh: string, f: Fetch = fetch) {
  const r = await f('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  })
  const d = await r.json().catch(() => ({}))
  if (r.status === 400 && d.error === 'invalid_grant') return null
  if (!r.ok || !d.access_token) throw new Error(`Jeton Google refusé (${r.status}) ${d.error ?? ''}`)
  return d.access_token as string
}

export async function revoquer(refresh: string, f: Fetch = fetch) {
  await f(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: 'POST' }).catch(
    () => {},
  )
}

async function appel(f: Fetch, jeton: string, methode: string, chemin: string, corps?: unknown) {
  return await f(`${API}${chemin}`, {
    method: methode,
    headers: { Authorization: `Bearer ${jeton}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  })
}

export async function creerAgenda(jeton: string, f: Fetch = fetch): Promise<string> {
  const r = await appel(f, jeton, 'POST', '/calendars', { summary: NOM_AGENDA, timeZone: 'Europe/Paris' })
  const d = await r.json()
  if (!r.ok || !d.id) throw new Error(`Création de l'agenda refusée (${r.status})`)
  return d.id
}

export async function supprimerAgenda(jeton: string, agendaId: string, f: Fetch = fetch) {
  await appel(f, jeton, 'DELETE', `/calendars/${encodeURIComponent(agendaId)}`).catch(() => {})
}

/** L'agenda existe-t-il encore (l'employé a pu le supprimer dans Google) ? */
export async function agendaExiste(jeton: string, agendaId: string, f: Fetch = fetch) {
  const r = await appel(f, jeton, 'GET', `/calendars/${encodeURIComponent(agendaId)}?fields=id`)
  if (r.status === 404 || r.status === 403) return false
  if (!r.ok) throw new Error(`Lecture de l'agenda refusée (${r.status})`)
  return true
}

/**
 * Met l'agenda Google d'accord avec les horaires entre « de » et « a » :
 * ajoute les nouveaux, corrige ceux qui ont changé, retire ceux qui n'existent plus.
 */
export async function synchroniser(
  jeton: string,
  agendaId: string,
  horaires: Horaire[],
  de: Date,
  a: Date,
  f: Fetch = fetch,
) {
  const base = `/calendars/${encodeURIComponent(agendaId)}/events`
  const existants = new Map<string, EvenementGoogle>()
  let page: string | undefined
  do {
    const p = new URLSearchParams({
      timeMin: de.toISOString(),
      timeMax: a.toISOString(),
      singleEvents: 'true',
      maxResults: '2500',
      fields: 'nextPageToken,items(id,summary,description,start,end)',
      ...(page ? { pageToken: page } : {}),
    })
    const r = await appel(f, jeton, 'GET', `${base}?${p}`)
    if (r.status === 404) throw new AgendaIntrouvable()
    if (!r.ok) throw new Error(`Lecture des événements refusée (${r.status})`)
    const d = await r.json()
    for (const e of d.items ?? []) existants.set(e.id, e)
    page = d.nextPageToken
  } while (page)

  const voulus = horaires.map(evenement)
  const travaux: (() => Promise<'cree' | 'modifie' | 'supprime'>)[] = []
  for (const e of voulus) {
    const deja = existants.get(e.id)
    existants.delete(e.id)
    if (deja && meme(e, deja)) continue
    travaux.push(async () => {
      if (!deja) {
        const r = await appel(f, jeton, 'POST', base, e)
        if (r.ok) return 'cree'
        // 409 : un ancien événement supprimé porte déjà cet identifiant → on le remet.
        if (r.status !== 409) throw new Error(`Ajout refusé (${r.status})`)
      }
      const r = await appel(f, jeton, 'PUT', `${base}/${e.id}`, e)
      if (!r.ok) throw new Error(`Modification refusée (${r.status})`)
      return 'modifie'
    })
  }
  for (const id of existants.keys()) {
    travaux.push(async () => {
      const r = await appel(f, jeton, 'DELETE', `${base}/${encodeURIComponent(id)}`)
      if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`Suppression refusée (${r.status})`)
      return 'supprime'
    })
  }

  // 4 à la fois, pour aller vite sans dépasser les limites de Google.
  const bilan = { cree: 0, modifie: 0, supprime: 0 }
  for (let i = 0; i < travaux.length; i += 4) {
    for (const r of await Promise.all(travaux.slice(i, i + 4).map((t) => t()))) bilan[r]++
  }
  return bilan
}

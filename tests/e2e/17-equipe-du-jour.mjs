import { chromium } from 'playwright'
import { creerBase, brancher } from './faux-supabase.mjs'
const B = process.env.ADRESSE ?? 'http://localhost:5180', CAP = process.argv[2] ?? 'tests/e2e/captures'
let ok = 0, ko = 0
const verif = (nom, cond) => { if (cond) ok++; else ko++; console.log(cond ? '✔' : '✘', nom) }
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
async function ouvrir(db, taille) {
  const ctx = await browser.newContext({ viewport: taille, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' })
  const page = await ctx.newPage(); await brancher(page, db)
  return { ctx, page }
}
async function connecter(page, email) {
  await page.goto(B + '/connexion')
  await page.getByLabel('Email').fill(email); await page.getByLabel('Mot de passe', { exact: true }).fill('secret')
  await page.getByRole('button', { name: 'Se connecter' }).click()
}
const TEL = { width: 390, height: 844 }
const a = (jours, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + jours); d.setHours(h, m, 0, 0); return d.toISOString() }

const db = creerBase()
// Équipe Salle (EQ1) : Léa et Karim. Équipe Cuisine (EQ2) : Chloé.
db.equipes.push({ id: 'EQ2', nom: 'Cuisine', cree_le: a(0, 0) })
db.profiles.find((p) => p.id === 'K').equipe_id = 'EQ1'
db.profiles.find((p) => p.id === 'C').equipe_id = 'EQ2'
const horaire = (id, emp, j, h1, h2) => ({ id, employe_id: emp, debut: a(j, h1), fin: a(j, h2), note: null, pause_minutes: 0, pause_debut: null, pause_fin: null, cree_le: a(0, 0) })
db.shifts = [] // seulement les horaires de ce test
db.shifts.push(horaire('t1', 'K', 0, 11, 15), horaire('t2', 'L', 0, 9, 17), horaire('t3', 'C', 0, 10, 14), horaire('t4', 'K', 1, 18, 23))

{
  const { ctx, page } = await ouvrir(db, TEL)
  await connecter(page, 'lea@x.fr'); await page.waitForURL('**/mon-planning')
  await page.getByRole('button', { name: "Voir l'équipe", exact: true }).click()
  const f = page.getByRole('dialog', { name: 'Équipe Salle' })
  const liste = f.getByRole('list', { name: "Équipe du jour : Aujourd'hui" })
  await liste.waitFor()
  const texte = await liste.innerText()
  verif('équipe du jour : Léa (vous) et Karim, par heure de début', /Léa Martin[\s\S]*09:00[\s\S]*Karim Benali[\s\S]*11:00/.test(texte) && texte.includes('(vous)'))
  verif('équipe du jour : Chloé (autre équipe) n’apparaît pas', !texte.includes('Chloé'))
  await page.screenshot({ path: `${CAP}/equipe-du-jour.png` })
  verif('seulement « Aujourd’hui » et « Demain »', (await f.getByRole('tab').count()) === 2 && (await f.getByRole('button', { name: /Jour (précédent|suivant)/ }).count()) === 0)
  await f.getByRole('tab', { name: 'Demain' }).click()
  verif('demain : Léa ne travaille pas, elle ne voit pas l’équipe', await f.getByText(/Vous ne travaillez pas demain/).waitFor({ timeout: 3000 }).then(() => true, () => false))
  verif('demain : Karim n’apparaît pas', (await f.getByText('Karim Benali').count()) === 0)
  await ctx.close()
}

{
  const { ctx, page } = await ouvrir(db, TEL)
  await connecter(page, 'chef@x.fr'); await page.waitForURL('**/mon-planning')
  await page.getByRole('button', { name: "Voir l'équipe", exact: true }).click()
  const liste = page.getByRole('dialog', { name: 'Équipe Cuisine' }).getByRole('list')
  await liste.waitFor()
  const texte = await liste.innerText()
  verif('Chloé ne voit que son équipe', texte.includes('Chloé') && !texte.includes('Léa') && !texte.includes('Karim'))
  await ctx.close()
}

{
  const { ctx, page } = await ouvrir(db, TEL)
  await connecter(page, 'karim@x.fr'); await page.waitForURL('**/mon-planning')
  await page.getByRole('button', { name: "Voir l'équipe", exact: true }).click()
  const f = page.getByRole('dialog', { name: 'Équipe Salle' })
  await f.getByRole('tab', { name: 'Demain' }).click()
  const liste = f.getByRole('list', { name: 'Équipe du jour : Demain' })
  verif('Karim voit demain (il y travaille) : lui seul, 18:00', await liste.waitFor({ timeout: 3000 }).then(() => true, () => false) && /Karim Benali[\s\S]*18:00/.test(await liste.innerText()))
  await ctx.close()
}

{
  db.profiles.find((p) => p.id === 'K').equipe_id = null
  const { ctx, page } = await ouvrir(db, TEL)
  await connecter(page, 'karim@x.fr'); await page.waitForURL('**/mon-planning')
  await page.getByRole('button', { name: "Voir l'équipe", exact: true }).click()
  verif('sans équipe : message pour demander une équipe', await page.getByText("Vous n'êtes dans aucune équipe").waitFor({ timeout: 3000 }).then(() => true, () => false))
  await ctx.close()
}

// ---------- Ajouter à l'agenda ----------
{
  const { ctx, page } = await ouvrir(db, TEL)
  await connecter(page, 'lea@x.fr'); await page.waitForURL('**/mon-planning')
  verif('accueil : plus de carte « Équipe du jour »', (await page.getByRole('button', { name: 'Équipe du jour', exact: true }).count()) === 0)
  await page.getByRole('button', { name: "Ajouter à l'agenda" }).click()
  const f = page.getByRole('dialog', { name: 'Ajouter à mon agenda' })
  const iphone = f.getByRole('link', { name: "Ajouter à l'agenda de l'iPhone" })
  await iphone.waitFor()
  const lien1 = await iphone.getAttribute('href')
  verif('agenda : lien d’abonnement webcal avec le jeton', /^webcal:\/\/faux-supabase\.test\/functions\/v1\/agenda\?jeton=[0-9a-f]{64}$/.test(lien1) && lien1.endsWith(db.agenda_liens.L))
  await f.getByRole('tab', { name: 'Android / Samsung' }).click()
  verif('agenda : plus de lien Google « cid » ni de fichier', (await f.getByRole('link', { name: /Google|télécharger/ }).count()) === 0)
  // Connexion Google Agenda : aller-retour par la page Google, puis la fenêtre se rouvre avec le résultat
  await f.getByRole('button', { name: 'Connecter mon Google Agenda' }).click()
  await page.waitForURL('**/mon-planning')
  const f2 = page.getByRole('dialog', { name: 'Ajouter à mon agenda' })
  await f2.getByText(/C'est fait : vos horaires arrivent dans Google Agenda/).waitFor()
  verif('google : retour vers la page d’où on vient', db.appelsGoogle.at(-1).retour.endsWith('/mon-planning'))
  verif('google : la fenêtre se rouvre avec « C’est fait »', true)
  verif('google : adresse nettoyée', !page.url().includes('agenda-google'))
  verif('google : compte affiché', (await f2.getByText('Connecté : lea@gmail.com').count()) === 1)
  await f2.getByRole('button', { name: 'Mettre à jour maintenant' }).click()
  verif('google : mise à jour à la demande', await f2.getByText('Agenda mis à jour.').waitFor({ timeout: 3000 }).then(() => true, () => false))
  await page.screenshot({ path: `${CAP}/mob-agenda-google.png` })
  page.once('dialog', (d) => d.accept())
  await f2.getByRole('button', { name: 'Déconnecter Google Agenda' }).click()
  await f2.getByText(/Google Agenda déconnecté/).waitFor()
  verif('google : déconnexion, le bouton revient', await f2.getByRole('button', { name: 'Connecter mon Google Agenda' }).waitFor({ timeout: 3000 }).then(() => true, () => false))
  await f.getByRole('tab', { name: 'iPhone / iPad' }).click()
  page.once('dialog', (d) => d.accept())
  await f.getByRole('button', { name: 'changez-le' }).click()
  await f.getByText('Nouveau lien prêt').waitFor()
  verif('agenda : changer de lien en donne un nouveau', (await iphone.getAttribute('href')) !== lien1)
  await page.keyboard.press('Escape')
  await page.goto(B + '/mon-compte')
  await page.getByRole('button', { name: /Ajouter à mon agenda/ }).click()
  verif('mon compte : bouton « Ajouter à mon agenda »', await page.getByRole('dialog', { name: 'Ajouter à mon agenda' }).getByRole('tab', { name: 'Android / Samsung' }).waitFor({ timeout: 3000 }).then(() => true, () => false))
  await ctx.close()
}

// ---------- L'admin voit son propre planning ----------
{
  const dbA = creerBase()
  dbA.shifts.push({ id: 'sa', pause_minutes: 0, pause_debut: null, pause_fin: null, employe_id: 'A', debut: dbA.shifts[0].debut.replace(/T.*/, 'T07:00:00.000Z'), fin: dbA.shifts[0].debut.replace(/T.*/, 'T15:00:00.000Z'), note: null, cree_le: dbA.shifts[0].cree_le })
  {
    const { ctx, page } = await ouvrir(dbA, { width: 1280, height: 900 })
    await connecter(page, 'admin@x.fr'); await page.waitForURL('**/admin/planning')
    await page.locator('header nav').getByRole('link', { name: 'Mon espace' }).click(); await page.waitForURL('**/mon-planning')
    const semaine = page.getByRole('region', { name: 'Cette semaine' })
    await semaine.getByRole('button', { name: /de travail/ }).first().waitFor()
    verif('admin (ordinateur) : lien « Mon espace » dans le menu', true)
    verif('admin : voit seulement ses horaires (1 service, pas ceux de Léa)', (await semaine.getByRole('button', { name: /de travail/ }).count()) === 1)
    const onglets = page.getByRole('navigation', { name: 'Mon espace' })
    verif('admin : onglets Planning / Congés / Acomptes', (await onglets.getByRole('link').allInnerTexts()).join(',') === 'Planning,Congés,Acomptes')
    await onglets.getByRole('link', { name: 'Congés' }).click(); await page.waitForURL('**/mes-conges')
    verif('admin : onglet Congés → ses congés', await page.getByRole('heading', { level: 1, name: 'Congés' }).waitFor({ timeout: 5000 }).then(() => true, () => false))
    const allume = async () => (await page.locator('header nav').getByRole('link', { name: 'Mon espace' }).getAttribute('class')).includes('bg-marque-doux')
    verif('admin : « Mon espace » reste allumé sur Congés', await allume())
    await onglets.getByRole('link', { name: 'Acomptes' }).click(); await page.waitForURL('**/mes-acomptes')
    verif('admin : onglet Acomptes → ses acomptes', await page.getByRole('heading', { level: 1, name: 'Acomptes' }).waitFor({ timeout: 5000 }).then(() => true, () => false) && (await allume()))
    verif('admin : plus de liens séparés dans le menu', (await page.locator('header nav').getByRole('link', { name: /Mon planning|Mes congés|Mes acomptes/ }).count()) === 0)
    await ctx.close()
  }
  {
    const { ctx, page } = await ouvrir(dbA, TEL)
    await connecter(page, 'admin@x.fr'); await page.waitForURL('**/admin/planning')
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Compte', exact: true }).click()
    await page.getByRole('navigation', { name: 'Raccourcis' }).getByRole('link', { name: /Mon espace/ }).click()
    verif('admin (téléphone) : « Mon espace » depuis Compte', await page.waitForURL('**/mon-planning').then(() => true, () => false))
    await ctx.close()
  }
  {
    const { ctx, page } = await ouvrir(dbA, TEL)
    await connecter(page, 'lea@x.fr'); await page.waitForURL('**/mon-planning')
    await page.goto(B + '/mon-compte')
    await page.getByRole('navigation', { name: 'Raccourcis' }).waitFor()
    verif('employé : pas de raccourci « Mon espace » ni d’onglets', (await page.getByRole('navigation', { name: 'Raccourcis' }).getByRole('link', { name: /Mon espace/ }).count()) === 0
      && (await page.goto(B + '/mes-conges').then(() => page.getByRole('navigation', { name: 'Mon espace' }).count())) === 0)
    await ctx.close()
  }
}

await browser.close()
console.log(`\n${ok} ok, ${ko} échec(s)`)
process.exitCode = ko ? 1 : 0

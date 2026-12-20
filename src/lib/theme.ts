// Thème de l'affichage, choisi dans « Mon compte » et gardé sur l'appareil.
// « auto » suit le réglage du téléphone ou de l'ordinateur.
export type Theme = 'clair' | 'sombre' | 'auto'

const CLE = 'opk:theme'

export function lireTheme(): Theme {
  try {
    const t = localStorage.getItem(CLE)
    return t === 'clair' || t === 'sombre' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

/** Applique le thème sur la page (attribut data-theme lu par index.css). */
export function appliquerTheme(t: Theme) {
  const racine = document.documentElement
  if (t === 'auto') racine.removeAttribute('data-theme')
  else racine.setAttribute('data-theme', t === 'sombre' ? 'dark' : 'light')
}

export function choisirTheme(t: Theme) {
  try {
    if (t === 'auto') localStorage.removeItem(CLE)
    else localStorage.setItem(CLE, t)
  } catch {
    /* stockage bloqué : le choix vaut pour cette visite seulement */
  }
  appliquerTheme(t)
}

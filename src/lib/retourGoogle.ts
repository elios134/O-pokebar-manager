import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/** Résultat du retour de la page Google (?agenda-google=ok…), lu une fois puis retiré de l'adresse. */
export function useRetourGoogle() {
  const [params, setParams] = useSearchParams()
  const [retour] = useState(() => params.get('agenda-google') ?? undefined)
  useEffect(() => {
    if (params.has('agenda-google'))
      setParams(
        (p) => {
          p.delete('agenda-google')
          return p
        },
        { replace: true },
      )
  }, [params, setParams])
  return retour
}

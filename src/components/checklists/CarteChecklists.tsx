import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { aFaireLe, CHAMPS_CHECKLIST, type Checklist } from '../../lib/checklists'
import { jourLocal } from '../../lib/dates'
import { supabase } from '../../lib/supabase'

/** Carte « Checklists du jour » sur le planning : avancement de chaque liste, lien vers la page. */
export default function CarteChecklists() {
  const [resume, setResume] = useState<{ nom: string; faites: number; total: number }[] | null>(() =>
    navigator.onLine ? null : [],
  )

  useEffect(() => {
    if (!navigator.onLine) return
    const aujourdhui = jourLocal(new Date())
    void Promise.all([
      supabase.from('checklists').select(CHAMPS_CHECKLIST).order('ordre').order('nom'),
      supabase.from('checklist_taches').select('id, checklist_id').eq('active', true),
      supabase.from('checklist_coches').select('tache_id').eq('jour', aujourdhui),
    ]).then(([l, t, c]) => {
      if (l.error || t.error || c.error) return
      const taches = t.data as { id: string; checklist_id: string }[]
      const cochees = new Set((c.data as { tache_id: string }[]).map((x) => x.tache_id))
      setResume(
        (l.data as Checklist[])
          .filter((x) => aFaireLe(x, aujourdhui))
          .map((x) => {
            const siennes = taches.filter((tc) => tc.checklist_id === x.id)
            return { nom: x.nom, total: siennes.length, faites: siennes.filter((tc) => cochees.has(tc.id)).length }
          })
          .filter((x) => x.total > 0),
      )
    })
  }, [])

  // La première liste pas encore finie (sinon la dernière) : nom, barre d'avancement, nombre de tâches.
  const liste = resume?.find((x) => x.faites < x.total) ?? resume?.[resume.length - 1]
  return (
    <Link
      to="/taches"
      aria-label={liste ? `Checklists du jour : ${liste.nom} ${liste.faites}/${liste.total}` : 'Checklists du jour'}
      className="flex flex-col gap-2.5 rounded-3xl border border-ligne bg-carte p-4 text-encre hover:bg-doux"
    >
      <span className="truncate text-[13px] text-gris">{liste ? liste.nom : 'Checklists'}</span>
      {liste && (
        <span className="block h-2 overflow-hidden rounded-full bg-doux">
          <span
            className="block h-full rounded-full bg-ok"
            style={{ width: `${Math.round((liste.faites / liste.total) * 100)}%` }}
          />
        </span>
      )}
      <span className="titre text-lg font-bold">
        {!resume ? '…' : liste ? `${liste.faites} / ${liste.total} tâches` : 'Rien aujourd’hui'}
      </span>
    </Link>
  )
}

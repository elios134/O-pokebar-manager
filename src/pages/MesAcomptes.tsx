import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import BadgeStatut from '../components/BadgeStatut'
import Gabarit from '../components/Gabarit'
import { euros, lireMontant } from '../lib/dates'
import { supabase } from '../lib/supabase'
import { CHAMPS_ACOMPTE, type Acompte } from '../lib/types'

const fmtDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Demandes d'acompte sur salaire de l'employé : nouvelle demande, suivi de la réponse, annulation. */
export default function MesAcomptes() {
  const { profil } = useAuth()
  const [acomptes, setAcomptes] = useState<Acompte[] | null>(null)
  const [message, setMessage] = useState<{ type: 'ok' | 'erreur'; texte: string } | null>(null)

  const charger = useCallback(
    () =>
      supabase
        .from('acomptes')
        .select(CHAMPS_ACOMPTE)
        .eq('employe_id', profil!.id)
        .order('cree_le', { ascending: false })
        .then(({ data, error }) => {
          if (error) setMessage({ type: 'erreur', texte: 'Impossible de charger vos demandes.' })
          else setAcomptes(data as Acompte[])
        }),
    [profil],
  )

  useEffect(() => {
    void charger()
  }, [charger])

  const enAttente = (acomptes ?? []).some((a) => a.statut === 'en_attente')

  async function annuler(a: Acompte) {
    if (!window.confirm("Annuler cette demande d'acompte ?")) return
    const { error } = await supabase.from('acomptes').delete().eq('id', a.id)
    setMessage(error ? { type: 'erreur', texte: 'Annulation impossible.' } : { type: 'ok', texte: 'Demande annulée.' })
    void charger()
  }

  return (
    <Gabarit titre="Acomptes" sousTitre="Une avance sur votre salaire du mois.">
      <div className="flex flex-col gap-4 sm:max-w-xl">
        {message && (
          <p
            role={message.type === 'erreur' ? 'alert' : 'status'}
            className={`rounded-xl px-3 py-2 text-sm ${message.type === 'erreur' ? 'bg-alerte-doux text-alerte-texte' : 'bg-ok-doux text-ok-texte'}`}
          >
            {message.texte}
          </p>
        )}
        {enAttente ? (
          <p className="rounded-3xl bg-attention-doux p-4 text-sm text-attention-texte">
            Une demande est en attente : vous pourrez en faire une autre après la réponse (ou en l'annulant).
          </p>
        ) : (
          <FormulaireDemande
            employeId={profil!.id}
            onEnvoyee={() => {
              setMessage({ type: 'ok', texte: 'Demande envoyée. Vous verrez ici la réponse de votre responsable.' })
              void charger()
            }}
          />
        )}

        <h2 className="mt-1 text-[17px] font-bold">Historique</h2>
        {acomptes === null ? (
          <p className="text-gris">Chargement…</p>
        ) : acomptes.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-ligne-forte bg-carte p-6 text-center text-gris">
            Vous n'avez encore fait aucune demande d'acompte.
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {acomptes.map((a) => (
              <li key={a.id} className="rounded-[20px] border border-ligne bg-carte px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="mr-auto min-w-0">
                    <div className="titre text-lg font-bold">{euros(a.montant)}</div>
                    <div className="text-[13px] text-gris">
                      Demandé le {fmtDate.format(new Date(a.cree_le))}
                      {a.motif && ` · ${a.motif}`}
                    </div>
                  </div>
                  <BadgeStatut statut={a.statut} />
                </div>
                {a.reponse && (
                  <div className="mt-2 rounded-xl bg-doux px-3 py-2 text-sm">
                    <span className="font-semibold">Réponse : </span>
                    {a.reponse}
                  </div>
                )}
                {a.statut === 'en_attente' && (
                  <button
                    type="button"
                    onClick={() => void annuler(a)}
                    className="mt-3 h-10 rounded-xl border border-ligne px-3 text-sm font-semibold hover:bg-doux"
                  >
                    Annuler la demande
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Gabarit>
  )
}

const MONTANTS = [50, 100, 150, 200]

/** Formulaire de demande, directement sur la page : gros montant, montants rapides, motif. */
function FormulaireDemande({ employeId, onEnvoyee }: { employeId: string; onEnvoyee: () => void }) {
  const [montant, setMontant] = useState('')
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  const valeur = lireMontant(montant)
  const valide = valeur > 0 && valeur <= 10000

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!valide) return
    setEnvoi(true)
    const { error } = await supabase
      .from('acomptes')
      .insert({ employe_id: employeId, montant: Math.round(valeur * 100) / 100, motif: motif.trim() || null })
    setEnvoi(false)
    if (error) {
      return setErreur(error.code === '23505' ? 'Une demande est déjà en attente.' : 'Envoi impossible. Réessayez.')
    }
    setMontant('')
    setMotif('')
    setErreur(null)
    onEnvoyee()
  }

  return (
    <form
      onSubmit={envoyer}
      aria-label="Demander un acompte"
      className="flex flex-col gap-3.5 rounded-3xl border border-ligne bg-carte p-[18px]"
    >
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gris">
        Montant (€)
        <span className="flex items-baseline gap-1.5 border-b-2 border-marque py-1.5">
          <input
            type="text"
            required
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
            className="titre w-full min-w-0 bg-transparent! text-[44px] leading-none font-extrabold text-encre outline-none placeholder:text-gris-clair"
          />
          <span className="titre text-[28px] font-bold text-encre">€</span>
        </span>
      </label>
      <div className="grid grid-cols-4 gap-2">
        {MONTANTS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={valeur === m}
            onClick={() => setMontant(String(m))}
            className={`h-11 rounded-[14px] bg-carte text-sm font-semibold ${valeur === m ? 'border-2 border-marque' : 'border border-ligne'}`}
          >
            {m} €
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-gris">
        Motif (facultatif)
        <input
          type="text"
          maxLength={300}
          placeholder="Ex. : facture imprévue"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          className="h-[46px] rounded-[14px] border border-ligne bg-fond! px-3.5 text-[15px] font-normal text-encre"
        />
      </label>
      <p className="-mt-1 text-[13px] text-gris">L'acompte sera déduit de votre prochain salaire.</p>
      {erreur && (
        <p role="alert" className="rounded-xl bg-alerte-doux px-3 py-2 text-sm text-alerte-texte">
          {erreur}
        </p>
      )}
      <button
        type="submit"
        disabled={envoi || !valide}
        className="h-[52px] rounded-2xl bg-marque text-[15px] font-bold text-sur-marque hover:bg-marque-fonce disabled:opacity-50"
      >
        {envoi ? 'Envoi…' : 'Envoyer la demande'}
      </button>
    </form>
  )
}

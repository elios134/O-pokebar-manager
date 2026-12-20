# Points à revoir

## Compteur de congés (constat du 29/10/2026, rien de corrigé pour l'instant)

Cas signalé : **Charlyne** à **−5 jours**.

- Son congé : du vendredi 6 au mercredi 11 novembre 2026 (saisi par l'admin, accepté).
- Sa semaine type : travaille du lundi au vendredi ; samedi et dimanche = repos.
- Son compteur part du 23/10/2026, **sans solde de départ** saisi.

Pourquoi −5 :
1. **Pas de solde de départ** (cause principale) : acquis = 0, donc 0 − 5 = −5. À corriger par l'admin :
   Congés → Compteurs → « Corriger » → jours = solde réel de l'employé, motif « Solde de départ »,
   et régler « Compteur depuis le » à la date de ce solde. À faire pour **chaque employé**.
2. **Le samedi de repos est compté** : l'app compte du lundi au samedi (règle des jours ouvrables), même si
   l'employé ne travaille jamais ce jour-là.
3. **Le 11 novembre (férié) est compté** : l'app ne connaît pas les jours fériés.

Pour ce congé : l'app retire 5 jours ; 4 selon la règle légale (lundi au samedi, sans le férié) ; 3 en ne
comptant que ses jours de travail.

Correction proposée (pas encore validée par le client) :
- ne compter que les jours de travail habituels (semaine type), jamais les jours fériés ;
- acquis proportionnel au rythme (5 semaines par an) : 2,5 j/mois pour 6 jours par semaine, 2,08 pour 5 jours…

Déjà fait : le compteur est caché aux employés dans l'app (29/10). Reste à le réserver à l'admin
aussi dans la base (fonction `soldes_conges` et table `conges_corrections`), et à couper la notification
« Solde de congés corrigé » envoyée à l'employé.

## Agenda du téléphone (beta, 20/12/2026)

Ce qui est en place : chaque employé a un lien secret (table `agenda_liens`, fonction serveur `agenda`)
qui donne ses horaires au format agenda (.ics). Bouton « Ajouter à l'agenda » sur l'accueil et dans « Mon compte ».

Problème rencontré :
- **iPhone** : l'abonnement par lien marche directement (`webcal://`). Pas encore testé sur un vrai iPhone.
- **Android / Samsung** : le Calendrier Samsung ne sait pas s'abonner à un lien ; il passe par le compte Google.
- **Google Agenda** : il dit « agenda ajouté », mais les journaux Supabase montrent qu'il **n'est jamais venu
  chercher le lien**, ni avec `webcal://` ni avec le lien `https://` direct. Cause pas trouvée
  (premier chargement très lent, ou lien refusé sans message).
- Sur téléphone, la page Google ne permet pas vraiment d'ajouter un agenda par lien (seulement depuis la
  version ordinateur de Google Agenda).
- ICSx⁵ (appli Android qui s'abonne au lien) : retirée à la demande du client.

Pistes si on y revient : vérifier plus tard si Google finit par charger le lien ; sinon, vraie appli
Android (écrit directement dans l'agenda du téléphone) ou synchronisation via l'API Google Agenda
(validation Google nécessaire). En attendant, il reste le fichier à importer une seule fois (sans mise à jour).

## Google Agenda (beta, 21/12/2026) — où on en est

Code fini et poussé sur `Beta-test` (bouton « Connecter mon Google Agenda », onglet Android / Samsung de « Ajouter à l'agenda »).
- Fonction serveur `google-agenda` déployée (verify_jwt off). Répond 503 tant que les secrets Google manquent.
- Coffre Supabase : `google_agenda_url` et `google_agenda_cle` créés.
- **À faire 1** : appliquer la migration `supabase/migrations/20261221100000_google_agenda.sql` sur la base (pas encore appliquée : question Supabase restée sans réponse).
- **À faire 2** (Google Cloud, en cours : étape « activer Google Calendar API ») :
  1. Projet « O'pokebar » → API et services → Bibliothèque → activer Google Calendar API.
  2. Écran de consentement OAuth : Externe, nom O'pokebar, accès `.../auth/calendar.app.created` (+ openid, email), puis **Publier l'application** (sinon reconnexion chaque semaine).
  3. Identifiants → ID client OAuth → Application Web → URI de redirection :
     `https://cdbdlfpckmwjkwcnhmao.supabase.co/functions/v1/google-agenda`
- **À faire 3** : Supabase → Edge Functions → Secrets : `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (jamais dans le chat).
- **Puis tester** sur la beta : connecter, vérifier l'agenda « O'pokebar » dans Google Agenda et Samsung, modifier un horaire (≈ 1 min), déconnecter.
- Autres questions en attente : supprimer le lien agenda d'essai `cdad26eb…` dans `agenda_liens` ?

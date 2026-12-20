-- Google Agenda : l'employé connecte son compte Google une fois ; le serveur écrit ensuite ses horaires
-- dans un agenda « O'pokebar » de son compte (créé par l'app). Marche aussi dans le calendrier Samsung
-- quand le compte Google est synchronisé sur le téléphone.

-- Une connexion par employé. Le jeton Google ne sort jamais de la base, sauf vers la fonction serveur.
create table if not exists public.google_agenda (
  employe_id    uuid primary key references public.profiles (id) on delete cascade,
  refresh_token text not null,
  agenda_id     text,
  email         text,
  demande_le    timestamptz not null default now(), -- dernier changement à reporter
  synchro_le    timestamptz,                        -- dernière mise à jour réussie (heure de début)
  erreur        text,                               -- 'deconnecte' : accès retiré côté Google
  cree_le       timestamptz not null default now()
);
alter table public.google_agenda enable row level security;
revoke all on public.google_agenda from anon, authenticated;

-- Connexions en cours (le temps de passer par la page Google).
create table if not exists public.google_agenda_etats (
  etat       text primary key,
  employe_id uuid not null references public.profiles (id) on delete cascade,
  retour     text not null,
  expire_le  timestamptz not null default now() + interval '15 minutes'
);
alter table public.google_agenda_etats enable row level security;
revoke all on public.google_agenda_etats from anon, authenticated;

-- Mon état de connexion (sans le jeton).
create or replace function public.mon_google_agenda()
returns table (connecte boolean, email text, synchro_le timestamptz, erreur text)
language sql stable security definer set search_path = public as $$
  select true, g.email, g.synchro_le, g.erreur from public.google_agenda g where g.employe_id = auth.uid();
$$;
revoke all on function public.mon_google_agenda() from public, anon;
grant execute on function public.mon_google_agenda() to authenticated;

-- Clé partagée entre la base et la fonction serveur (coffre : « google_agenda_cle »).
create or replace function public.cle_google_agenda()
returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'google_agenda_cle';
$$;
revoke all on function public.cle_google_agenda() from public, anon, authenticated;
grant execute on function public.cle_google_agenda() to service_role;

-- Un horaire change : on note qu'il faut mettre à jour l'agenda Google de l'employé.
create or replace function prive.google_agenda_marquer()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.google_agenda set demande_le = now()
  -- NEW est vide pour une suppression, OLD pour un ajout.
  where employe_id = new.employe_id or employe_id = old.employe_id;
  return null;
end;
$$;
revoke all on function prive.google_agenda_marquer() from public, anon, authenticated;

drop trigger if exists google_agenda_marquer on public.shifts;
create trigger google_agenda_marquer after insert or update or delete on public.shifts
  for each row execute function prive.google_agenda_marquer();

-- Chaque minute : s'il y a des agendas à mettre à jour, on réveille la fonction serveur.
-- Adresse et clé dans le coffre : « google_agenda_url », « google_agenda_cle ».
create or replace function prive.google_agenda_pousser()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_cle text;
begin
  if not exists (
    select 1 from public.google_agenda
    where erreur is distinct from 'deconnecte' and demande_le > coalesce(synchro_le, '-infinity')
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'google_agenda_url';
  select decrypted_secret into v_cle from vault.decrypted_secrets where name = 'google_agenda_cle';
  if v_url is not null and v_cle is not null then
    perform net.http_post(
      url := v_url,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cle-agenda', v_cle),
      body := jsonb_build_object('action', 'synchro'),
      timeout_milliseconds := 60000
    );
  end if;
end;
$$;
revoke all on function prive.google_agenda_pousser() from public, anon, authenticated;

-- Une fois par nuit : tout le monde est revérifié (compte désactivé, agenda modifié à la main…).
create or replace function prive.google_agenda_tout_revoir()
returns void language sql security definer set search_path = public as $$
  update public.google_agenda set demande_le = now() where erreur is distinct from 'deconnecte';
  delete from public.google_agenda_etats where expire_le < now();
$$;
revoke all on function prive.google_agenda_tout_revoir() from public, anon, authenticated;

do $$
begin
  perform cron.schedule('google-agenda-pousser', '* * * * *', 'select prive.google_agenda_pousser()');
  perform cron.schedule('google-agenda-nuit', '17 3 * * *', 'select prive.google_agenda_tout_revoir()');
exception when others then
  raise notice 'pg_cron indisponible ici : pas de mise à jour automatique de Google Agenda.';
end $$;

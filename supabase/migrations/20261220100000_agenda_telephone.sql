-- Abonnement agenda : chaque employé a un lien secret qui donne ses horaires au format agenda (.ics).
-- Le téléphone relit ce lien tout seul, donc les changements du planning s'y reportent.
create table if not exists public.agenda_liens (
  employe_id uuid primary key references public.profiles (id) on delete cascade,
  jeton      text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  cree_le    timestamptz not null default now()
);
-- Aucune lecture directe : on passe seulement par les fonctions ci-dessous.
alter table public.agenda_liens enable row level security;
revoke all on public.agenda_liens from anon, authenticated;

-- Mon lien (créé au premier appel). p_nouveau = true : l'ancien lien cesse de marcher.
create or replace function public.mon_lien_agenda(p_nouveau boolean default false)
returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  j text;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and actif) then
    raise exception 'Compte inactif' using errcode = '42501';
  end if;
  if p_nouveau then
    delete from public.agenda_liens where employe_id = auth.uid();
  end if;
  insert into public.agenda_liens (employe_id) values (auth.uid()) on conflict (employe_id) do nothing;
  select jeton into j from public.agenda_liens where employe_id = auth.uid();
  return j;
end;
$$;
revoke all on function public.mon_lien_agenda(boolean) from public, anon;
grant execute on function public.mon_lien_agenda(boolean) to authenticated;

-- Horaires liés à un lien secret (2 mois en arrière, 6 mois en avant). Vide si le lien est faux
-- ou si le compte est désactivé. Seule la fonction serveur « agenda » (clé secrète) peut l'appeler.
create or replace function public.agenda_horaires(p_jeton text)
returns table (id uuid, debut timestamptz, fin timestamptz, note text, pause_debut timestamptz,
               pause_fin timestamptz, cree_le timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.debut, s.fin, s.note, s.pause_debut, s.pause_fin, s.cree_le
  from public.agenda_liens l
  join public.profiles p on p.id = l.employe_id and p.actif
  join public.shifts s on s.employe_id = l.employe_id
  where length(p_jeton) = 64 and l.jeton = p_jeton
    and s.debut >= now() - interval '60 days' and s.debut < now() + interval '180 days'
  order by s.debut;
$$;
revoke all on function public.agenda_horaires(text) from public, anon, authenticated;
grant execute on function public.agenda_horaires(text) to service_role;

-- Le lien existe-t-il encore (et le compte est-il actif) ? Pour distinguer « aucun horaire » d'un lien coupé.
create or replace function public.agenda_lien_valide(p_jeton text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.agenda_liens l join public.profiles p on p.id = l.employe_id and p.actif
    where length(p_jeton) = 64 and l.jeton = p_jeton
  );
$$;
revoke all on function public.agenda_lien_valide(text) from public, anon, authenticated;
grant execute on function public.agenda_lien_valide(text) to service_role;

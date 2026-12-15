-- ============================================================================
-- STRENGERE TOEGANGSREGELS (vervangt de "Allow full access"-regels)
--
--   Team   : ziet en wijzigt alles.
--   Klant  : ziet alleen eigen klantfiche, projecten, externe taken, tickets,
--            contactpersonen en klantgerichte notities.
--            Mag tickets aanmaken/wijzigen en notities toevoegen.
--            Facturen, offertes en meetings blijven voor klanten gesloten
--            (het portaal leest die niet uit deze tabellen).
--   Overige: accounts zonder rol zien niets.
--
-- De rol staat in app_metadata. Die kan een gebruiker, anders dan
-- user_metadata, niet zelf aanpassen.
--
-- GEBRUIK (Supabase > SQL Editor)
--   1. Voer eerst enkel deze controle uit en kijk of elke rol klopt:
--
--        select email, email_confirmed_at is not null as bevestigd,
--               raw_user_meta_data->>'role' as rol,
--               raw_user_meta_data->>'client_id' as klant_id
--        from auth.users order by 3, 1;
--
--   2. Vul bij TEAMLEDEN hieronder elk teamadres in dat niet op
--      @studio-graaf.be eindigt.
--   3. Voer het hele bestand uit. Gaat er iets mis, dan verandert er niets.
--   4. Iedereen logt één keer uit en opnieuw in; tot dan ziet men geen gegevens.
--
-- TERUGDRAAIEN: de oude regels worden bewaard in private.rls_backup.
-- ============================================================================

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Rollen vastleggen
-- ---------------------------------------------------------------------------
do $$
declare
  -- TEAMLEDEN: adressen buiten @studio-graaf.be, bv. array['naam@voorbeeld.be']
  extra_team text[] := array[]::text[];
begin
  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"agency"}'::jsonb
   where email_confirmed_at is not null
     and coalesce(raw_user_meta_data->>'role', '') <> 'client'
     and (lower(email) like '%@studio-graaf.be'
          or lower(email) in (select lower(x) from unnest(extra_team) x));

  update auth.users u
     set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb)
         || jsonb_build_object('role', 'client', 'client_id', c.id)
    from public.clients c
   where u.raw_user_meta_data->>'role' = 'client'
     and c.id::text = u.raw_user_meta_data->>'client_id';

  if not exists (select 1 from auth.users where raw_app_meta_data->>'role' = 'agency') then
    raise exception 'Geen enkel teamlid gevonden. Vul extra_team in; er is niets gewijzigd.';
  end if;
end $$;

create or replace function private.is_team() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt()->'app_metadata'->>'role' = 'agency', false)
$$;

create or replace function private.my_client_id() returns uuid
language sql stable set search_path = '' as $$
  select case when auth.jwt()->'app_metadata'->>'role' = 'client'
              then nullif(auth.jwt()->'app_metadata'->>'client_id', '')::uuid end
$$;

revoke all on function private.is_team(), private.my_client_id() from public;
grant execute on function private.is_team(), private.my_client_id() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Oude regels bewaren en verwijderen, en het team volledige toegang geven
-- ---------------------------------------------------------------------------
create table if not exists private.rls_backup as
  select now() as bewaard_op, p.* from pg_policies p where p.schemaname = 'public';

do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'team_members', 'clients', 'client_contacts', 'projects', 'project_team',
    'tasks', 'tickets', 'invoices', 'meetings', 'quotes',
    'project_notes', 'project_activities'
  ] loop
    if to_regclass('public.' || t) is null then
      raise notice 'Tabel % bestaat niet, overgeslagen', t;
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format(
      'create policy "Team: alles" on public.%I for all to authenticated
         using ((select private.is_team())) with check ((select private.is_team()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Klanten: alleen eigen gegevens
-- ---------------------------------------------------------------------------
create policy "Klant: eigen fiche" on public.clients for select to authenticated
  using (id = (select private.my_client_id()));

create policy "Klant: eigen projecten" on public.projects for select to authenticated
  using (client_id = (select private.my_client_id()));

create policy "Klant: externe taken" on public.tasks for select to authenticated
  using (type = 'Extern' and project_id in (
    select id from public.projects where client_id = (select private.my_client_id())));

create policy "Klant: eigen projectteam" on public.project_team for select to authenticated
  using (project_id in (
    select id from public.projects where client_id = (select private.my_client_id())));

-- Naam, foto en functie van het team: nodig om te tonen wie een taak uitvoert.
create policy "Klant: teamleden zien" on public.team_members for select to authenticated
  using ((select private.my_client_id()) is not null);

create policy "Klant: eigen tickets zien" on public.tickets for select to authenticated
  using (client_id = (select private.my_client_id()));
create policy "Klant: ticket aanmaken" on public.tickets for insert to authenticated
  with check (client_id = (select private.my_client_id()));
create policy "Klant: eigen ticket wijzigen" on public.tickets for update to authenticated
  using (client_id = (select private.my_client_id()))
  with check (client_id = (select private.my_client_id()));

do $$
begin
  if to_regclass('public.client_contacts') is not null then
    create policy "Klant: eigen contactpersonen" on public.client_contacts for select to authenticated
      using (client_id::text = (select private.my_client_id())::text);
  end if;

  if to_regclass('public.project_notes') is not null then
    create policy "Klant: klantnotities zien" on public.project_notes for select to authenticated
      using (is_client_facing and project_id in (
        select id from public.projects where client_id = (select private.my_client_id())));
    create policy "Klant: notitie toevoegen" on public.project_notes for insert to authenticated
      with check (is_client_facing and project_id in (
        select id from public.projects where client_id = (select private.my_client_id())));
  end if;

  if to_regclass('public.project_activities') is not null then
    create policy "Klant: activiteit zien" on public.project_activities for select to authenticated
      using (project_id in (
        select id from public.projects where client_id = (select private.my_client_id())));
    create policy "Klant: activiteit toevoegen" on public.project_activities for insert to authenticated
      with check (project_id in (
        select id from public.projects where client_id = (select private.my_client_id())));
  end if;
end $$;

commit;

-- Controle: wie kreeg welke rol? Zonder rol = geen toegang.
select email, raw_app_meta_data->>'role' as rol, raw_app_meta_data->>'client_id' as klant_id
from auth.users order by 2 nulls first, 1;

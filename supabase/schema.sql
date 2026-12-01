-- =====================================================================
-- Zyklus – Datenbank für Synchronisation und Teilen
-- Im Supabase-Dashboard unter "SQL Editor" einfügen und auf "Run" klicken.
-- Das Skript kann gefahrlos mehrmals ausgeführt werden.
-- =====================================================================

-- ---------- Tabellen ----------

-- Ein Eintrag pro Person und Tag (Blutung, Symptome, Stimmung, Notiz)
create table if not exists public.entries (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  day        date        not null,
  flow       smallint    not null default 0 check (flow between 0 and 3),
  symptoms   text[]      not null default '{}',
  mood       text[]      not null default '{}',
  note       text        not null default '',
  deleted    boolean     not null default false,   -- gelöschte Tage bleiben als "gelöscht" markiert, damit andere Geräte es mitbekommen
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- Einstellungen (Zykluslänge usw.) pro Person
create table if not exists public.settings (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null default '{}',
  updated_at timestamptz not null default now()
);

-- Wer darf wessen Daten lesen? (z. B. dein Freund deine)
create table if not exists public.shares (
  owner_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  owner_email  text        not null,
  viewer_email text        not null check (viewer_email = lower(viewer_email)),
  created_at   timestamptz not null default now(),
  primary key (owner_id, viewer_email)
);

-- ---------- Zugriff nur für angemeldete Personen ----------

alter table public.entries  enable row level security;
alter table public.settings enable row level security;
alter table public.shares   enable row level security;

revoke all on public.entries, public.settings, public.shares from anon;
grant select, insert, update, delete on public.entries, public.settings, public.shares to authenticated;

-- Darf die angemeldete Person die Daten von target_owner sehen?
-- Ja, wenn es ihre eigenen sind oder target_owner sie mit ihrer E-Mail-Adresse geteilt hat.
create or replace function public.can_view(target_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_owner = auth.uid()
      or exists (
           select 1 from public.shares s
           where s.owner_id = target_owner
             and s.viewer_email = lower(auth.jwt() ->> 'email')
         );
$$;
revoke execute on function public.can_view(uuid) from public, anon;
grant execute on function public.can_view(uuid) to authenticated;

-- ---------- Regeln (Row Level Security) ----------

-- Einträge: lesen = eigene oder geteilte; schreiben = nur eigene
drop policy if exists entries_select on public.entries;
drop policy if exists entries_insert on public.entries;
drop policy if exists entries_update on public.entries;
drop policy if exists entries_delete on public.entries;
create policy entries_select on public.entries for select to authenticated using (public.can_view(user_id));
create policy entries_insert on public.entries for insert to authenticated with check (user_id = auth.uid());
create policy entries_update on public.entries for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy entries_delete on public.entries for delete to authenticated using (user_id = auth.uid());

-- Einstellungen: genauso
drop policy if exists settings_select on public.settings;
drop policy if exists settings_insert on public.settings;
drop policy if exists settings_update on public.settings;
drop policy if exists settings_delete on public.settings;
create policy settings_select on public.settings for select to authenticated using (public.can_view(user_id));
create policy settings_insert on public.settings for insert to authenticated with check (user_id = auth.uid());
create policy settings_update on public.settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy settings_delete on public.settings for delete to authenticated using (user_id = auth.uid());

-- Freigaben: die Besitzerin verwaltet sie, die eingeladene Person darf "ihre" Freigabe sehen
drop policy if exists shares_select on public.shares;
drop policy if exists shares_insert on public.shares;
drop policy if exists shares_delete on public.shares;
create policy shares_select on public.shares for select to authenticated
  using (owner_id = auth.uid() or viewer_email = lower(auth.jwt() ->> 'email'));
create policy shares_insert on public.shares for insert to authenticated
  with check (owner_id = auth.uid() and owner_email = lower(auth.jwt() ->> 'email'));
create policy shares_delete on public.shares for delete to authenticated
  using (owner_id = auth.uid());

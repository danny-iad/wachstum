-- Wachstum: Tabelle für den verschlüsselten Abgleich.
-- Einmal im Supabase-Dashboard unter «SQL Editor» ausführen.
-- Pro Konto genau eine Zeile. Sie enthält nur das verschlüsselte Paket, nie Klartext.

create table if not exists public.tresor (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  paket jsonb not null,
  version bigint not null default 1,
  aktualisiert timestamptz not null default now()
);

alter table public.tresor enable row level security;

-- Jedes Konto sieht und ändert nur seine eigene Zeile.
create policy "tresor lesen" on public.tresor for select to authenticated using ((select auth.uid()) = user_id);
create policy "tresor anlegen" on public.tresor for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "tresor aendern" on public.tresor for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "tresor loeschen" on public.tresor for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.tresor from anon;
grant select, insert, update, delete on public.tresor to authenticated;

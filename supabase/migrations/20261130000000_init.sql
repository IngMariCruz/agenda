-- Agenda: blocs de notas, separadores (secciones) y páginas.
-- Ejecuta este archivo en el SQL Editor de Supabase o con `npx supabase db push`.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.notebooks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 200),
  color       text not null default '#7719AA',
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Un "separador" es una sección dentro de un bloc de notas.
create table if not exists public.sections (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  notebook_id  uuid not null references public.notebooks (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 200),
  color        text not null default '#8AA8E4',
  position     double precision not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.pages (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section_id  uuid not null references public.sections (id) on delete cascade,
  title       text not null default '',
  -- { v, paper, blocks: [...texto/imagen...], strokes: [...trazos de tinta...] }
  content     jsonb not null default '{"v":1,"paper":"none","blocks":[],"strokes":[]}'::jsonb,
  plain_text  text not null default '',
  level       smallint not null default 0 check (level between 0 and 2),
  position    double precision not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists notebooks_user_idx on public.notebooks (user_id, position);
create index if not exists sections_notebook_idx on public.sections (notebook_id, position);
create index if not exists sections_user_idx on public.sections (user_id);
create index if not exists pages_section_idx on public.pages (section_id, position);
create index if not exists pages_user_idx on public.pages (user_id);

-- ---------------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists notebooks_touch on public.notebooks;
create trigger notebooks_touch before update on public.notebooks
  for each row execute function public.touch_updated_at();

drop trigger if exists sections_touch on public.sections;
create trigger sections_touch before update on public.sections
  for each row execute function public.touch_updated_at();

drop trigger if exists pages_touch on public.pages;
create trigger pages_touch before update on public.pages
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Seguridad por filas: cada usuario solo ve y modifica lo suyo
-- ---------------------------------------------------------------------------

alter table public.notebooks enable row level security;
alter table public.sections  enable row level security;
alter table public.pages     enable row level security;

drop policy if exists "notebooks_owner" on public.notebooks;
create policy "notebooks_owner" on public.notebooks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "sections_owner" on public.sections;
create policy "sections_owner" on public.sections
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.notebooks n
      where n.id = notebook_id and n.user_id = (select auth.uid())
    )
  );

drop policy if exists "pages_owner" on public.pages;
create policy "pages_owner" on public.pages
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.sections s
      where s.id = section_id and s.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Búsqueda en todas las páginas del usuario (respeta RLS)
-- ---------------------------------------------------------------------------

create or replace function public.search_pages(q text)
returns table (
  id uuid,
  section_id uuid,
  title text,
  snippet text,
  updated_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with term as (
    select '%' || replace(replace(replace(coalesce(q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  )
  select
    p.id,
    p.section_id,
    p.title,
    substr(
      p.plain_text,
      greatest(1, strpos(lower(p.plain_text), lower(q)) - 40),
      160
    ) as snippet,
    p.updated_at
  from public.pages p, term
  where char_length(trim(coalesce(q, ''))) > 0
    and (p.title ilike term.pattern or p.plain_text ilike term.pattern)
  order by p.updated_at desc
  limit 30;
$$;

grant execute on function public.search_pages(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Almacenamiento de imágenes de las páginas (bucket privado)
-- Ruta de cada archivo: <user_id>/<archivo>
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('page-assets', 'page-assets', false, 10485760,
        array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "page_assets_select" on storage.objects;
create policy "page_assets_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'page-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "page_assets_insert" on storage.objects;
create policy "page_assets_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'page-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "page_assets_update" on storage.objects;
create policy "page_assets_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'page-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "page_assets_delete" on storage.objects;
create policy "page_assets_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'page-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);

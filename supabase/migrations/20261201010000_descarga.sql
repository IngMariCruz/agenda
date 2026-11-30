-- Descarga inteligente: cada bloc sabe qué ecosistema es, y lo que se ordena
-- desde la Descarga queda registrado (sobre todo lo que falta por agendar).

-- 1. Clave estable del ecosistema (no depende del nombre que la persona le ponga).
alter table public.notebooks add column if not exists ecosystem text
  check (ecosystem is null or ecosystem ~ '^[a-z]{2,24}$');

create unique index if not exists notebooks_user_ecosystem_idx
  on public.notebooks (user_id, ecosystem) where ecosystem is not null;

-- Blocs creados antes de esta migración: se reconocen por su nombre.
with mapping(nombre, clave) as (
  values ('inicio', 'inicio'), ('planeador', 'planeador'), ('hábitos', 'habitos'), ('habitos', 'habitos'),
         ('hogar', 'hogar'), ('finanzas', 'finanzas'), ('rueda', 'rueda'), ('bienestar', 'bienestar'),
         ('recetas', 'recetas'), ('ciclo', 'ciclo'), ('descarga', 'descarga'), ('familia', 'familia'),
         ('académico', 'academico'), ('academico', 'academico'), ('eventos', 'eventos')
),
candidatos as (
  select distinct on (n.user_id, m.clave) n.id, m.clave
  from public.notebooks n
  join mapping m on lower(n.name) = m.nombre
  where n.ecosystem is null
    and not exists (select 1 from public.notebooks o where o.user_id = n.user_id and o.ecosystem = m.clave)
  order by n.user_id, m.clave, n.position
)
update public.notebooks n set ecosystem = c.clave from candidatos c where n.id = c.id;

-- 2. Elementos que la Descarga ubicó en otros blocs.
create table if not exists public.descarga_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ecosystem   text not null,
  kind        text not null,
  title       text not null check (char_length(title) between 1 and 500),
  detail      text not null default '',
  status      text not null default 'ubicado'
              check (status in ('ubicado', 'por_agendar', 'agendado', 'descartado')),
  due_at      timestamptz,
  page_id     uuid references public.pages (id) on delete set null,
  original    text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists descarga_items_user_status_idx
  on public.descarga_items (user_id, status, created_at desc);

drop trigger if exists descarga_items_touch on public.descarga_items;
create trigger descarga_items_touch before update on public.descarga_items
  for each row execute function public.touch_updated_at();

alter table public.descarga_items enable row level security;

drop policy if exists "descarga_items_owner" on public.descarga_items;
create policy "descarga_items_owner" on public.descarga_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

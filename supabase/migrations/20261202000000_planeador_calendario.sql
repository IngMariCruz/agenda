-- Planeador como calendario: eventos con fecha y hora que se ven en las vistas
-- Día, Semana y Mes. La Descarga crea eventos aquí en lugar de líneas en páginas.

create table if not exists public.events (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 300),
  notes             text not null default '',
  -- Día y horas locales de la persona (un planeador personal no necesita zonas horarias).
  date              date not null,
  start_time        time,               -- null = todo el día
  end_time          time,
  ecosystem         text,               -- de qué ecosistema viene (para el color)
  color             text,
  -- Elemento de la Descarga que lo originó (referencia suave: se crea antes que el registro).
  descarga_item_id  uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (end_time is null or start_time is not null)
);

create index if not exists events_user_date_idx on public.events (user_id, date);

drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

alter table public.events enable row level security;

drop policy if exists "events_owner" on public.events;
create policy "events_owner" on public.events
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Lo que la Descarga ya había ubicado con fecha pasa al calendario.
-- Las fechas se guardaron en UTC desde la hora local; las personas usuarias están en Colombia.
insert into public.events (user_id, title, date, start_time, end_time, ecosystem, descarga_item_id)
select
  d.user_id,
  -- «Agendar reunión…» → «Reunión…»
  upper(left(regexp_replace(d.title, '^[Aa]gendar\s+', ''), 1)) || substr(regexp_replace(d.title, '^[Aa]gendar\s+', ''), 2),
  (d.due_at at time zone 'America/Bogota')::date,
  nullif((d.due_at at time zone 'America/Bogota')::time, time '00:00'),
  case
    when (d.due_at at time zone 'America/Bogota')::time = time '00:00' then null
    else least((d.due_at at time zone 'America/Bogota')::time + interval '1 hour', time '23:59')
  end,
  d.ecosystem,
  d.id
from public.descarga_items d
where d.due_at is not null
  and d.status in ('ubicado', 'agendado')
  and not exists (select 1 from public.events e where e.descarga_item_id = d.id);

-- Los separadores «Semana» y «Mes» del Planeador pasan a ser notas; las vistas del
-- calendario ocupan esos nombres. Solo se renombran si el nombre nuevo está libre.
update public.sections s
set name = 'Enfoque de la semana'
from public.notebooks n
where s.notebook_id = n.id and n.ecosystem = 'planeador' and s.name = 'Semana'
  and not exists (select 1 from public.sections o where o.notebook_id = n.id and o.name = 'Enfoque de la semana');

update public.sections s
set name = 'Intención del mes'
from public.notebooks n
where s.notebook_id = n.id and n.ecosystem = 'planeador' and s.name = 'Mes'
  and not exists (select 1 from public.sections o where o.notebook_id = n.id and o.name = 'Intención del mes');

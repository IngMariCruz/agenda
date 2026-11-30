-- Cada bloc de notas (ecosistema) tiene un icono que se muestra en el panel lateral.
-- Los nombres corresponden a Material Community Icons (@expo/vector-icons).
alter table public.notebooks
  add column if not exists icon text not null default 'notebook-outline'
  check (char_length(icon) between 1 and 64);

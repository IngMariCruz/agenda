-- Separadores THEMIS: cada ecosistema trae los separadores de su módulo.
-- Agrega a los blocs existentes los que les falten (no toca los que ya existen).
-- Mantener en sincronía con src/state/ecosystems.ts.

with defaults(ecosystem, name, ord) as (
  values
    ('inicio', 'Bienvenida', 1),
    ('inicio', 'Hoy me propongo', 2),
    ('inicio', 'Mi día', 3),
    ('inicio', 'Mi semana', 4),
    ('planeador', 'Agenda', 1),
    ('planeador', 'Semana', 2),
    ('planeador', 'Mes', 3),
    ('planeador', 'Por agendar', 4),
    ('habitos', 'Reto de 30 días', 1),
    ('habitos', 'Registro semanal', 2),
    ('habitos', 'Metas', 3),
    ('hogar', 'Reparto de la carga', 1),
    ('hogar', 'Limpieza', 2),
    ('hogar', 'Inventario', 3),
    ('hogar', 'Contrato familiar', 4),
    ('finanzas', 'Presupuesto', 1),
    ('finanzas', 'Movimientos', 2),
    ('finanzas', 'Deudas', 3),
    ('finanzas', 'Ahorro', 4),
    ('finanzas', 'Inversiones', 5),
    ('finanzas', 'Junta mensual', 6),
    ('rueda', 'Evaluaciones', 1),
    ('rueda', 'Reflexión mensual', 2),
    ('rueda', 'Metas', 3),
    ('bienestar', 'Ánimo', 1),
    ('bienestar', 'Sueño', 2),
    ('bienestar', 'Fitness', 3),
    ('bienestar', 'Medidas y peso', 4),
    ('bienestar', 'Salud', 5),
    ('recetas', 'Desayunos', 1),
    ('recetas', 'Almuerzos', 2),
    ('recetas', 'Cenas', 3),
    ('recetas', 'Postres', 4),
    ('recetas', 'Bebidas', 5),
    ('recetas', 'Snacks', 6),
    ('recetas', 'Menú semanal', 7),
    ('ciclo', 'Registro', 1),
    ('ciclo', 'Ánimo y síntomas', 2),
    ('ciclo', 'Fases y predicciones', 3),
    ('descarga', 'Mis notas', 1),
    ('descarga', 'Diario', 2),
    ('familia', 'Información médica', 1),
    ('familia', 'Rutinas', 2),
    ('familia', 'Hitos', 3),
    ('familia', 'Red de apoyo', 4),
    ('academico', 'Investigaciones', 1),
    ('academico', 'Clases y tareas', 2),
    ('academico', 'Diario docente', 3),
    ('eventos', 'Mis eventos', 1),
    ('eventos', 'Checklists', 2),
    ('eventos', 'Invitados', 3)
),
targets as (
  select n.id as notebook_id, n.user_id, d.name, d.ord
  from public.notebooks n
  join defaults d on d.ecosystem = n.ecosystem
  where not exists (
    select 1 from public.sections s
    where s.notebook_id = n.id and lower(s.name) = lower(d.name)
  )
)
insert into public.sections (user_id, notebook_id, name, color, position)
select
  t.user_id,
  t.notebook_id,
  t.name,
  (array['#CFB2D6', '#F2BFDC', '#A9D9DE', '#F6C3A8', '#C9B3EC', '#8CC7CF', '#E3A5C6', '#F3A882', '#F6D58E', '#B9DDC3', '#BDD0F0', '#DDD3E2'])[1 + (t.ord - 1) % 12],
  coalesce((select max(s.position) from public.sections s where s.notebook_id = t.notebook_id), 0) + t.ord
from targets t;

import type { ImageSourcePropType } from 'react-native';

import type { IconName } from '../components/Icon';
import { accents } from '../theme';

export type EcosystemKey =
  | 'inicio'
  | 'planeador'
  | 'habitos'
  | 'hogar'
  | 'finanzas'
  | 'rueda'
  | 'bienestar'
  | 'recetas'
  | 'ciclo'
  | 'descarga'
  | 'familia'
  | 'academico'
  | 'eventos';

export interface Ecosystem {
  key: EcosystemKey;
  name: string;
  icon: IconName;
  /** Color de acento del módulo. */
  accent: string;
  /** Encabezado del módulo (estilo THEMIS). */
  header: { eyebrow: string; title: string; subtitle: string; gradient: [string, string, string]; image?: ImageSourcePropType };
  /** Para qué sirve; la Descarga lo usa para decidir a dónde va cada idea. */
  purpose: string;
  /**
   * Separadores con los que empieza el bloc (el primero es el predeterminado).
   * Mantener en sincronía con supabase/migrations/20261201020000_separadores_themis.sql
   * (y los nombres del Planeador con 20261202000000_planeador_calendario.sql).
   */
  separators: string[];
}

/** Ecosistemas de una persona: los blocs de notas con los que empieza cada cuenta. */
export const ECOSYSTEMS: Ecosystem[] = [
  {
    key: 'inicio',
    name: 'Inicio',
    icon: 'home-outline',
    accent: accents.violet,
    header: {
      eyebrow: 'Mi día',
      title: 'Tu día, en orden',
      subtitle: 'Lo que te propones hoy y lo que viene esta semana.',
      gradient: [accents.lila, accents.violet, accents.magenta],
      image: require('../../assets/modules/inicio.png'),
    },
    purpose: 'Vista general del día: lo que la persona se propone hoy, sus tareas del día y el enfoque de la semana. No recibe elementos de la Descarga.',
    separators: ['Bienvenida', 'Hoy me propongo', 'Mi día', 'Mi semana'],
  },
  {
    key: 'planeador',
    name: 'Planeador',
    icon: 'calendar-month-outline',
    accent: accents.violet,
    header: {
      eyebrow: 'Planeador personal',
      title: 'Tu agenda',
      subtitle: 'Un día a la vez, con calma.',
      gradient: [accents.violet, accents.violet, accents.lila],
      image: require('../../assets/modules/planeador.png'),
    },
    purpose:
      'Calendario y tiempo: citas, reuniones, llamadas y tareas con fecha u hora concreta (quedan como eventos en el calendario; el separador «Agenda» guarda notas de cada día), foco y planes de la semana («Enfoque de la semana»), intención y actividades del mes («Intención del mes») y reuniones que aún no tienen fecha («Por agendar»).',
    separators: ['Agenda', 'Enfoque de la semana', 'Intención del mes', 'Por agendar'],
  },
  {
    key: 'habitos',
    name: 'Hábitos',
    icon: 'repeat',
    accent: accents.teal,
    header: {
      eyebrow: 'Tracker de hábitos',
      title: 'Tus hábitos',
      subtitle: 'Pequeños pasos, grandes cambios.',
      gradient: [accents.teal, accents.teal, accents.sage],
      image: require('../../assets/modules/habitos.png'),
    },
    purpose: 'Hábitos que la persona quiere crear, mantener o dejar: retos de 30 días («Reto de 30 días»), seguimiento semanal («Registro semanal») y metas de hábitos («Metas»).',
    separators: ['Reto de 30 días', 'Registro semanal', 'Metas'],
  },
  {
    key: 'hogar',
    name: 'Hogar',
    icon: 'home-variant-outline',
    accent: accents.teal,
    header: {
      eyebrow: 'Centro de mando',
      title: 'Tu hogar',
      subtitle: 'Un equipo que se reparte la carga.',
      gradient: [accents.teal, accents.sage, accents.teal],
      image: require('../../assets/modules/hogar.png'),
    },
    purpose:
      'La casa: tareas y reparaciones y quién las hace («Reparto de la carga»), limpieza («Limpieza»), compras, mercado y cosas que faltan o hay en casa («Inventario») y acuerdos de convivencia («Contrato familiar»).',
    separators: ['Reparto de la carga', 'Limpieza', 'Inventario', 'Contrato familiar'],
  },
  {
    key: 'finanzas',
    name: 'Finanzas',
    icon: 'wallet-outline',
    accent: accents.orange,
    header: {
      eyebrow: 'Finanzas',
      title: 'Tu dinero',
      subtitle: 'Transparencia que da tranquilidad.',
      gradient: [accents.orange, '#DF6875', accents.magenta],
      image: require('../../assets/modules/finanzas.png'),
    },
    purpose:
      'Dinero: presupuesto y distribución del mes («Presupuesto»), pagos, gastos e ingresos por hacer o registrar («Movimientos»), lo que la persona debe o le deben («Deudas»), plan de ahorro («Ahorro»), inversiones («Inversiones») y la junta financiera mensual, decisiones de precios o del negocio («Junta mensual»).',
    separators: ['Presupuesto', 'Movimientos', 'Deudas', 'Ahorro', 'Inversiones', 'Junta mensual'],
  },
  {
    key: 'rueda',
    name: 'Rueda',
    icon: 'selection-ellipse',
    accent: accents.violet,
    header: {
      eyebrow: 'Rueda de la vida',
      title: 'Tu equilibrio',
      subtitle: '¿Cómo te sientes en cada área hoy?',
      gradient: [accents.lila, accents.violet, accents.magenta],
      image: require('../../assets/modules/rueda.png'),
    },
    purpose: 'Rueda de la vida: evaluación de las áreas de la vida («Evaluaciones»), reflexión del mes («Reflexión mensual») y metas de largo plazo para el área más baja («Metas»).',
    separators: ['Evaluaciones', 'Reflexión mensual', 'Metas'],
  },
  {
    key: 'bienestar',
    name: 'Bienestar',
    icon: 'heart-pulse',
    accent: accents.teal,
    header: {
      eyebrow: 'Bienestar',
      title: 'Cuídate primero',
      subtitle: 'Desde ahí puedes dar lo mejor a todos.',
      gradient: [accents.teal, accents.sage, accents.lila],
      image: require('../../assets/modules/bienestar.png'),
    },
    purpose:
      'Salud física y mental: estado de ánimo y emociones («Ánimo»), descanso («Sueño»), ejercicio («Fitness»), medidas y peso («Medidas y peso»), citas médicas sin fecha, medicamentos y agua («Salud»).',
    separators: ['Ánimo', 'Sueño', 'Fitness', 'Medidas y peso', 'Salud'],
  },
  {
    key: 'recetas',
    name: 'Recetas',
    icon: 'chef-hat',
    accent: accents.orange,
    header: {
      eyebrow: 'Recetas',
      title: 'Tu recetario',
      subtitle: 'Tus recetas favoritas, siempre a mano.',
      gradient: [accents.orange, accents.orange, accents.magenta],
    },
    purpose: 'Recetario: comidas y recetas que la persona quiere preparar o probar, por categoría, y el menú de la semana.',
    separators: ['Desayunos', 'Almuerzos', 'Cenas', 'Postres', 'Bebidas', 'Snacks', 'Menú semanal'],
  },
  {
    key: 'ciclo',
    name: 'Ciclo',
    icon: 'calendar-heart-outline',
    accent: accents.magenta,
    header: {
      eyebrow: 'Ciclo menstrual',
      title: 'Tu ciclo',
      subtitle: 'Escúchate. Cada fase tiene su ritmo.',
      gradient: [accents.magenta, accents.lila, accents.violet],
      image: require('../../assets/modules/ciclo.png'),
    },
    purpose: 'Ciclo menstrual: registro de la regla y fechas («Registro»), ánimo, flujo y síntomas («Ánimo y síntomas») y fases, predicciones y ajustes («Fases y predicciones»).',
    separators: ['Registro', 'Ánimo y síntomas', 'Fases y predicciones'],
  },
  {
    key: 'descarga',
    name: 'Descarga',
    icon: 'brain',
    accent: accents.violet,
    header: {
      eyebrow: 'Descarga mental',
      title: 'Vacía tu mente',
      subtitle: 'Lo que sale de la cabeza, deja de pesar.',
      gradient: [accents.lila, accents.violet, accents.magenta],
      image: require('../../assets/modules/descarga.png'),
    },
    purpose: 'Pensamientos, preocupaciones, gratitud y desahogos que no son una acción concreta ni encajan en otro ecosistema («Mis notas»).',
    separators: ['Mis notas', 'Diario'],
  },
  {
    key: 'familia',
    name: 'Familia',
    icon: 'account-group-outline',
    accent: accents.magenta,
    header: {
      eyebrow: 'Familia',
      title: 'Tu tribu',
      subtitle: 'Todo lo de los tuyos, en un solo lugar.',
      gradient: [accents.magenta, accents.orange, accents.sun],
      image: require('../../assets/modules/familia.png'),
    },
    purpose:
      'Familia: información médica de hijos, pareja o padres («Información médica»), rutinas de mañana y noche («Rutinas»), hitos del desarrollo y fechas importantes («Hitos») y contactos y personas de apoyo («Red de apoyo»).',
    separators: ['Información médica', 'Rutinas', 'Hitos', 'Red de apoyo'],
  },
  {
    key: 'academico',
    name: 'Académico',
    icon: 'school-outline',
    accent: accents.navy,
    header: {
      eyebrow: 'Investigación y docencia',
      title: 'Tu vida académica',
      subtitle: 'Tu trabajo, ordenado y a la vista.',
      gradient: [accents.navy, accents.violet, accents.navy],
      image: require('../../assets/modules/academico.png'),
    },
    purpose: 'Estudio y trabajo académico: investigaciones y su estado («Investigaciones»), clases, tareas y exámenes («Clases y tareas») y diario de docencia («Diario docente»).',
    separators: ['Investigaciones', 'Clases y tareas', 'Diario docente'],
  },
  {
    key: 'eventos',
    name: 'Eventos',
    icon: 'party-popper',
    accent: accents.orange,
    header: {
      eyebrow: 'Eventos',
      title: 'Organiza sin estrés',
      subtitle: 'Celebraciones, invitados y listas por categoría.',
      gradient: [accents.orange, accents.magenta, accents.lila],
      image: require('../../assets/modules/eventos.png'),
    },
    purpose: 'Celebraciones y eventos por organizar o asistir: los eventos y sus detalles («Mis eventos»), listas de cosas por hacer o comprar por categoría («Checklists») e invitados y confirmaciones («Invitados»).',
    separators: ['Mis eventos', 'Checklists', 'Invitados'],
  },
];

export const ecosystemByKey = (key: string | null | undefined) => ECOSYSTEMS.find((e) => e.key === key);

export const DEFAULT_NOTEBOOK_ICON: IconName = 'notebook-outline';

/** Iconos disponibles al cambiar el icono de un bloc. */
export const NOTEBOOK_ICONS: IconName[] = [
  ...ECOSYSTEMS.map((e) => e.icon),
  'notebook-outline',
  'briefcase-outline',
  'book-open-variant',
  'lightbulb-outline',
  'target',
  'dumbbell',
  'run',
  'food-apple-outline',
  'cart-outline',
  'airplane',
  'car-outline',
  'paw',
  'sprout-outline',
  'palette-outline',
  'music-note-outline',
  'gamepad-variant-outline',
  'hand-heart-outline',
  'meditation',
  'star-outline',
  'folder-outline',
];

export const ECOSYSTEM_COLOR = accents.violet;

/** Encabezado para blocs creados por la persona (sin ecosistema). */
export const CUSTOM_HEADER: Ecosystem['header'] = {
  eyebrow: 'Bloc de notas',
  title: '',
  subtitle: 'Tus separadores y páginas.',
  gradient: [accents.lila, accents.violet, accents.teal],
};

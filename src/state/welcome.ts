import type { Repo } from '../data/repo';
import type { Notebook, Page, PageContent, Section } from '../data/types';
import { htmlToText, nowIso, uid } from '../lib/util';
import { sectionPalette } from '../theme';
import { ECOSYSTEM_COLOR, ECOSYSTEMS } from './ecosystems';

const welcomeHtml = [
  `<h1>Bienvenida a tu espacio</h1>`,
  `<div>Cada bloc del menú es un <b>ecosistema</b> de tu vida, y cada uno trae sus <b>separadores</b>:</div>`,
  `<ul>`,
  `<li><b>Separadores</b>: las pestañas de cada bloc (por ejemplo, Finanzas › Presupuesto). Crea los tuyos con el botón <b>+</b>.</li>`,
  `<li><b>Páginas</b>: dentro de cada separador, con subpáginas.</li>`,
  `<li><b>Descarga</b>: escribe o dicta todo lo que tengas en la cabeza y la app lo lleva a cada ecosistema.</li>`,
  `</ul>`,
].join('');

const howToHtml = [
  `<h2>Tres formas de escribir</h2>`,
  `<div><span class="tag tag-todo" contenteditable="false" data-checked="false"></span> <b>Teclado</b>: haz clic en cualquier parte de la página y escribe.</div>`,
  `<div><span class="tag tag-todo" contenteditable="false" data-checked="false"></span> <b>Voz</b>: pulsa <b>Dictar</b> en la barra de la página y habla (Chrome o Edge).</div>`,
  `<div><span class="tag tag-todo" contenteditable="false" data-checked="false"></span> <b>Lápiz o dedo</b>: abre <b>Dibujar</b>, elige un bolígrafo y dibuja.</div>`,
  `<div><br></div>`,
  `<div>Con un lápiz de tableta puedes dibujar sin cambiar de herramienta.</div>`,
].join('');

const tipsHtml = [
  `<h2>Atajos útiles</h2>`,
  `<div>Ctrl+E: buscar en todas las notas</div>`,
  `<div>Ctrl+B / Ctrl+I / Ctrl+U: negrita, cursiva, subrayado</div>`,
  `<div>Ctrl+. : viñetas · Ctrl+/ : numeración</div>`,
  `<div>Alt+Mayús+D / T / F: insertar fecha, hora o ambas</div>`,
  `<div>Clic derecho sobre un bloc, separador o página para más opciones.</div>`,
].join('');

function makePage(sectionId: string, title: string, content: PageContent, position: number): Page {
  const now = nowIso();
  const plain = content.blocks.map((b) => (b.type === 'text' ? htmlToText(b.html) : '')).join('\n');
  return { id: uid(), section_id: sectionId, title, content, plain_text: plain, level: 0, position, created_at: now, updated_at: now };
}

/**
 * Crea los ecosistemas de la persona (un bloc por cada uno) con los separadores de
 * cada módulo, y una página de bienvenida en Inicio › Bienvenida.
 */
export async function seedWelcome(repo: Repo) {
  const now = nowIso();
  const notebooks: Notebook[] = ECOSYSTEMS.map((e, i) => ({
    id: uid(),
    name: e.name,
    icon: e.icon,
    ecosystem: e.key,
    color: ECOSYSTEM_COLOR,
    position: i + 1,
    created_at: now,
    updated_at: now,
  }));
  await Promise.all(notebooks.map((nb) => repo.insertNotebook(nb)));

  const sections: Section[] = ECOSYSTEMS.flatMap((e, i) =>
    e.separators.map((name, j) => ({
      id: uid(),
      notebook_id: notebooks[i].id,
      name,
      color: sectionPalette[j % sectionPalette.length].color,
      position: j + 1,
      created_at: now,
      updated_at: now,
    })),
  );
  await Promise.all(sections.map((s) => repo.insertSection(s)));

  const welcome = sections.find((s) => s.notebook_id === notebooks[0].id && s.name === 'Bienvenida');
  if (!welcome) return;
  await repo.insertPage(
    makePage(
      welcome.id,
      'Bienvenida',
      {
        v: 1,
        paper: 'none',
        strokes: [],
        blocks: [
          { id: uid(), type: 'text', x: 48, y: 150, w: 560, html: welcomeHtml },
          { id: uid(), type: 'text', x: 48, y: 400, w: 560, html: howToHtml },
          { id: uid(), type: 'text', x: 660, y: 150, w: 420, html: tipsHtml },
        ],
      },
      1,
    ),
  );
}

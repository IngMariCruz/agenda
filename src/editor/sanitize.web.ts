/** Limpia HTML pegado o guardado antes de ponerlo en un cuadro de texto. */

const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'SVG', 'MATH', 'TEMPLATE', 'BASE', 'TITLE', 'HEAD']);
const UNWRAP = new Set(['HTML', 'BODY', 'FONT', 'O:P', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'NAV', 'ASIDE']);
const KEEP_ATTRS = new Set(['href', 'style', 'class', 'data-checked', 'data-item', 'contenteditable', 'colspan', 'rowspan']);
const STYLE_PROPS = ['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'font-size', 'font-family', 'text-align', 'margin-left', 'padding-left'];

function cleanStyle(style: CSSStyleDeclaration): string {
  return STYLE_PROPS.map((p) => {
    const v = style.getPropertyValue(p);
    return v && !/url\(|expression/i.test(v) ? `${p}: ${v}` : '';
  })
    .filter(Boolean)
    .join('; ');
}

function walk(node: Element) {
  for (const child of Array.from(node.children)) {
    const tag = child.tagName.toUpperCase();
    if (DROP.has(tag)) {
      child.remove();
      continue;
    }
    if (tag === 'IMG') {
      // Las imágenes van como bloques de página, no dentro del texto.
      child.remove();
      continue;
    }
    for (const attr of Array.from(child.attributes)) {
      const name = attr.name.toLowerCase();
      if (!KEEP_ATTRS.has(name)) child.removeAttribute(attr.name);
      else if (name === 'href' && !/^(https?:|mailto:)/i.test(attr.value.trim())) child.removeAttribute(attr.name);
      else if (name === 'class' && !/^(tag( tag-(todo|star|question))?|rt-table)$/.test(attr.value)) child.removeAttribute(attr.name);
      else if (name === 'contenteditable' && !child.classList.contains('tag')) child.removeAttribute(attr.name);
    }
    if (child instanceof HTMLElement && child.hasAttribute('style')) {
      const s = cleanStyle(child.style);
      if (s) child.setAttribute('style', s);
      else child.removeAttribute('style');
    }
    walk(child);
    if (UNWRAP.has(tag)) child.replaceWith(...Array.from(child.childNodes));
  }
}

export function sanitizeHtml(html: string): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  // Elimina los comentarios condicionales de Office.
  const it = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT);
  const comments: Node[] = [];
  while (it.nextNode()) comments.push(it.currentNode);
  comments.forEach((c) => c.parentNode?.removeChild(c));
  walk(doc.body);
  return doc.body.innerHTML;
}

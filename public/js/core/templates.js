/** Loads HTML templates from /html and fills {{PLACEHOLDERS}}. */
const texts = new Map();
const documents = new Map();

export async function loadTemplate(file) {
  if (!texts.has(file)) {
    const response = await fetch(`html/${file}`);
    if (!response.ok) throw new Error(`Could not load template ${file}`);
    texts.set(file, await response.text());
  }
  return texts.get(file);
}

/** innerHTML of the <template id="..."> inside an HTML file. */
export async function loadFragment(file, id) {
  if (!documents.has(file)) {
    documents.set(file, new DOMParser().parseFromString(await loadTemplate(file), "text/html"));
  }
  return documents.get(file).querySelector(`#${id}`).innerHTML;
}

/** Replaces every {{KEY}} with values[KEY]; unknown keys are left untouched. */
export const fill = (template, values) =>
  template.replace(/\{\{(\w+)\}\}/g, (match, key) => (key in values ? values[key] : match));

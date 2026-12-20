// Looks up an element that the page is known to contain. Throws instead of
// returning null so a renamed id fails loudly rather than silently.
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

// "radiantTide" -> "radiant-tide", for element ids derived from state keys.
export function kebab(key: string): string {
  return key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

// Escapes user-entered text (item names) before it goes into innerHTML.
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

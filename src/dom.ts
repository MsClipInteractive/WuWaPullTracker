// Looks up an element that index.html is known to contain. Throws instead of
// returning null so a renamed id fails loudly at startup rather than silently.
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

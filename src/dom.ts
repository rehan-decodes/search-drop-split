export type Attrs = Record<string, string | number | boolean | ((e: never) => void)>;
/** Text is always added as text, never as HTML: a search query can hold anything. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, v] of Object.entries(attrs)) {
    if (typeof v === 'function') node.addEventListener(name, v as EventListener);
    else if (typeof v === 'boolean') node.toggleAttribute(name, v);
    // Set this way because the page's security policy blocks style attributes.
    else if (name === 'style') node.style.cssText = String(v);
    else node.setAttribute(name, String(v));
  }
  node.append(...kids);
  return node;
}
export const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
export const button = (text: string, look: string, click: () => void, more: Attrs = {}) => el('button', { type: 'button', class: look, click, ...more }, text);

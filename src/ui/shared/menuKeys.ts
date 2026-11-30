// src/ui/shared/menuKeys.ts
// ------------------------------------------------------------
// MENU KEYS (v0.13): arrows move between a menu's items
// ------------------------------------------------------------
// ArrowDown / ArrowUp move focus to the next / previous enabled item
// in `container` (wrapping), Home / End to the first / last. Items
// are its buttons with role menuitem or option (or every button when
// it has neither). Returns true when it handled the key, so the
// caller can preventDefault. Works for React and plain-DOM menus.
// ------------------------------------------------------------

type KeyLike = { key: string; preventDefault: () => void };

function itemsOf(container: HTMLElement): HTMLElement[] {
  const roled = container.querySelectorAll<HTMLElement>(
    'button[role="menuitem"], button[role="option"]',
  );
  const list = roled.length > 0 ? roled : container.querySelectorAll<HTMLElement>("button");
  return Array.from(list).filter((el) => !(el as HTMLButtonElement).disabled);
}

export function moveMenuFocus(event: KeyLike, container: HTMLElement): boolean {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return false;
  const items = itemsOf(container);
  if (items.length === 0) return false;
  const active = (container.getRootNode() as Document | ShadowRoot).activeElement;
  const index = items.indexOf(active as HTMLElement);
  let next: number;
  if (event.key === "Home") next = 0;
  else if (event.key === "End") next = items.length - 1;
  else if (event.key === "ArrowDown") next = index < 0 ? 0 : (index + 1) % items.length;
  else next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length;
  event.preventDefault();
  items[next].focus();
  return true;
}

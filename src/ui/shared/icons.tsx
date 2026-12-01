// src/ui/shared/icons.tsx
// ------------------------------------------------------------
// ICONS (v0.13)
// ------------------------------------------------------------
//
// One consistent line-icon set for the whole UI, replacing the emoji
// and text characters (📌 ← … ✕ ↑ ↓ ❝ ✎ ☰) used before v0.13.
// Hand-drawn 24×24 stroke paths in the style of Lucide (ISC
// licence), shipped inside the extension: no icon font, no network.
//
// - <Icon name="…" />           React panels
// - createIconElement("…")      plain-DOM UI (the orb menu)
// Icons are decorative (aria-hidden): every icon-only button carries
// its own aria-label.
// ------------------------------------------------------------

export const ICON_PATHS = {
  back: "M15 18l-6-6 6-6",
  chevronDown: "M6 9l6 6 6-6",
  chevronUp: "M6 15l6-6 6 6",
  chevronRight: "M9 6l6 6-6 6",
  close: "M18 6L6 18M6 6l12 12",
  check: "M5 12l5 5 9-10",
  plus: "M12 5v14M5 12h14",
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-3.6-3.6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  inbox: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z",
  window: "M4 5h16v14H4zM4 9h16",
  compare: "M4 5h4v14H4zM10 5h4v14h-4zM16 5h4v14h-4z",
  pin: "M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3z",
  pinOff: "M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3zM3 3l18 18",
  // A gear (8 teeth, centre hole), generated, not copied: the old
  // rays read as a sun, i.e. a theme icon (owner's review).
  settings:
    "M18.78 10.27L21.48 10.47L21.48 13.53L18.78 13.73L18.02 15.57L19.78 17.62L17.62 19.78L15.57 18.02L13.73 18.78L13.53 21.48L10.47 21.48L10.27 18.78L8.43 18.02L6.38 19.78L4.22 17.62L5.98 15.57L5.22 13.73L2.52 13.53L2.52 10.47L5.22 10.27L5.98 8.43L4.22 6.38L6.38 4.22L8.43 5.98L10.27 5.22L10.47 2.52L13.53 2.52L13.73 5.22L15.57 5.98L17.62 4.22L19.78 6.38L18.02 8.43zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
  move: "M5 12h14M13 6l6 6-6 6",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  bookmark: "M6 3h12v18l-6-4-6 4zM12 7v6M9 10h6",
  pack: "M4 7l8-4 8 4-8 4zM4 12l8 4 8-4M4 17l8 4 8-4",
  backup: "M4 7h16v4H4zM6 11v8h12v-8M10 15h4",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  pencil: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2",
  orb: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z",
  resize: "M20 14l-6 6M20 8l-12 12",
  // item types
  note: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
  snippet: "M17 6H3M21 12H8M21 18H8M3 12v6",
  task: "M4 4h16v16H4zM9 12l2 2 4-4",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  conversation: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z",
} as const;

export type IconName = keyof typeof ICON_PATHS;

// Dot-like icons read better with a heavier stroke.
const HEAVY: ReadonlySet<IconName> = new Set(["more", "grip"]);

function strokeWidth(name: IconName): string {
  return HEAVY.has(name) ? "3" : "1.75";
}

export function Icon({
  name,
  size = 16,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className ? `aiw-icon ${className}` : "aiw-icon"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth(name)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/** The same icon as a DOM element, for UI not rendered by React. */
export function createIconElement(name: IconName, size = 16): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "aiw-icon");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", strokeWidth(name));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", ICON_PATHS[name]);
  svg.append(path);
  return svg;
}

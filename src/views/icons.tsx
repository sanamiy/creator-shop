/** デザインで使われている線画アイコン */
const base = { fill: "none", stroke: "currentColor", "stroke-width": "1.8", "aria-hidden": "true" } as const;

export const IconInstagram = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);
export const IconTikTok = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <path d="M14 3.5v11a3.5 3.5 0 1 1-3.5-3.5" />
    <path d="M14 3.5c.5 2.6 2.4 4.4 5 4.6" />
  </svg>
);
export const IconYouTube = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
    <path d="M10.5 9.5v5l4-2.5z" fill="currentColor" />
  </svg>
);
export const IconCheck = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" role="img" aria-label="Connected">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const IconTag = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...base} stroke-width="1.7">
    <path d="M4 7h11l5 5-5 5H4z" />
    <circle cx="8.5" cy="12" r="1.3" />
  </svg>
);
export const IconChevronRight = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);
export const IconChevronLeft = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);
export const IconShare = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <path d="M12 15V4" />
    <path d="M7.5 8.5L12 4l4.5 4.5" />
    <path d="M5 13v6h14v-6" />
  </svg>
);
export const IconPlay = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" role="img" aria-label="Video">
    <path d="M7 4.5v15l12.5-7.5z" />
  </svg>
);
export const IconPencil = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);
export const IconGear = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...base}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

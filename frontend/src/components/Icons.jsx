// Line icons (24×24, currentColor). Kept in one place so pages stay readable.
const PATHS = {
  bomdod: 'M4 18h16M6.5 14a5.5 5.5 0 0111 0M12 4v3M5 8l1.8 1.8M19 8l-1.8 1.8M8 21h8',
  quyosh: 'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6L7 7m10 10l1.4 1.4M5.6 18.4L7 17m10-10l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z',
  peshin: 'M12 2v2.5m0 15V22M2 12h2.5m15 0H22M4.9 4.9l1.8 1.8m10.6 10.6l1.8 1.8M4.9 19.1l1.8-1.8m10.6-10.6l1.8-1.8M12 7a5 5 0 100 10 5 5 0 000-10z',
  asr: 'M3 17h18M7 13.5a5 5 0 0110 0M12 5v2.5M17.5 8l-1.6 1.6M6.5 8l1.6 1.6M7 21h10',
  shom: 'M3 17h18M7 17a5 5 0 0110 0M12 7v3m-6.5 1.5L7 13m11.5-1.5L17 13M9 4l3 3 3-3',
  xufton: 'M20 13.5A8 8 0 1110.5 4a6.5 6.5 0 009.5 9.5zM17 3l.7 1.6L19.3 5l-1.6.7L17 7.3l-.7-1.6L14.7 5l1.6-.4z',
  vitr: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
  check: 'M20 6L9 17l-5-5',
  close: 'M18 6L6 18M6 6l12 12',
  chevronDown: 'M6 9l6 6 6-6',
  pin: 'M12 21s-7-6.5-7-12a7 7 0 0114 0c0 5.5-7 12-7 12zM12 7a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  moon: 'M20 13.5A8 8 0 1110.5 4a6.5 6.5 0 009.5 9.5z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
};

export function Icon({ name, size = 22, stroke = 1.8, className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width={size} height={size} fill="none"
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

/** Eight-pointed star (Rub el Hizb) — decorative brand mark. */
export function StarMark({ size = 28, className }) {
  return (
    <svg className={className} viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
        <rect x="9" y="9" width="22" height="22" />
        <rect x="9" y="9" width="22" height="22" transform="rotate(45 20 20)" />
        <circle cx="20" cy="20" r="4.5" />
      </g>
    </svg>
  );
}

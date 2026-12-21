const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const PlusIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
export const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke} stroke="#34454C" strokeWidth={2} aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const CloseIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" {...stroke} strokeWidth={2} aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const BackIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
);
export const ChevronDown = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
);
export const StatsIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" /></svg>
);
/** Three spines: read, reading, to read. The app's mark. */
export const SpinesMark = ({ width = 24, accent = true }: { width?: number; accent?: boolean }) => (
  <svg width={width} height={Math.round(width * 1.08)} viewBox="0 0 26 28" aria-hidden="true">
    <rect x="1" y="5" width="6" height="22" rx="1" fill="currentColor" />
    <rect x="9.75" y="1.75" width="6.5" height="25.25" rx="1" fill={accent ? '#F48067' : 'none'} stroke="currentColor" strokeWidth="1.8" />
    <rect x="19" y="8.75" width="5.5" height="18.25" rx="1" fill={accent ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

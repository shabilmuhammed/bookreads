const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const PlusIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
export const SearchIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" {...stroke} strokeWidth={2} aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const PictureIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" {...stroke} strokeWidth={2.2} aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M4 14.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3.5" /></svg>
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
export const BooksIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="4" width="5" height="16.5" rx="1.4" /><rect x="9.4" y="7" width="4.6" height="13.5" rx="1.4" /><rect x="15.8" y="4.6" width="4.8" height="16.2" rx="1.4" transform="rotate(-9 18 13)" /></svg>
);
export const TreeIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 17l4-3.4M12 14 8.4 11" {...stroke} strokeWidth={2.4} /><path d="M12 2c4 0 5.2 2.6 5 4.4 2 .4 3.4 2 3.2 4-.2 2.4-2.4 3.6-4.6 3.200C14.6 12 13.4 11 12 11s-2.6 1-3.6 2.6c-2.200.4-4.4-.8-4.6-3.200-.2-2 1.200-3.6 3.200-4C6.800 4.6 8 2 12 2Z" fill="currentColor" /></svg>
);

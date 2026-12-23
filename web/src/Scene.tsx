import type { CSSProperties } from 'react';

const Cloud = ({ className, width }: { className: string; width: number }) => (
  <svg className={`cloud ${className}`} width={width} viewBox="0 0 200 80" aria-hidden="true">
    <path d="M30 78C12 78 2 68 2 56s10-21 23-21C27 17 42 6 60 6c15 0 27 7 33 19 6-6 14-9 23-9 18 0 32 12 34 28 3-1 6-2 10-2 21 0 38 8 38 20 0 10-9 16-22 16Z" fill="var(--cloud)" />
  </svg>
);

const STARS = [[43, 14], [49, 34], [57, 9], [66, 24], [73, 7], [79, 40], [85, 13], [91, 31], [96, 9], [38, 7], [46, 55], [97, 52]] as const;

/** The sky over the Reading branch: sun and clouds by day, moon and stars by night. */
export function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      <div className="stars">
        {STARS.map(([x, y], i) => <i key={x} style={{ left: `${x}%`, top: `${y}%`, '--i': i } as CSSProperties} />)}
      </div>
      <div className="orb"><i /><i /><i /></div>
      <Cloud className="c1" width={210} />
      <Cloud className="c2" width={140} />
      <svg className="hills" viewBox="0 0 1440 220" preserveAspectRatio="none">
        <path d="M0 96C170 20 330 24 520 92s360 76 560 6 270-66 360-30v152H0Z" fill="var(--hill-1)" />
        <path d="M0 168C200 96 420 118 640 164s420 34 580-14c90-27 160-24 220-6v76H0Z" fill="var(--hill-2)" />
      </svg>
    </div>
  );
}

const Leaf = ({ x, y, r, s = 1, c = 1 }: { x: number; y: number; r: number; s?: number; c?: 1 | 2 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path className="leaf" d="M0 0C6-20 24-30 46-26 42-6 24 6 0 0Z" fill={`var(--leaf-${c})`} style={{ '--i': x % 7 } as CSSProperties} />
  </g>
);

/** The branch the current book and the owl stand on. It reaches in from the right edge. */
export function Branch() {
  return (
    <svg className="branch" viewBox="0 0 760 120" preserveAspectRatio="xMaxYMin meet" aria-hidden="true">
      <Leaf x={64} y={26} r={-150} c={2} /><Leaf x={96} y={42} r={120} />
      <path d="M760 6C650 14 560 4 450 12S230 22 60 22c-14 0-16 14-2 16 130 14 250 14 330 16 30 1 40 22 70 34 20 8 32-6 18-16-14-9-22-14-20-20 100-4 200 6 304 22Z" fill="var(--bark)" />
      <path d="M700 30c-60-8-110-8-150-6M330 34c-50 2-90 1-130-1" fill="none" stroke="var(--bark-2)" strokeWidth="5" strokeLinecap="round" />
      <Leaf x={486} y={86} r={20} c={2} s={1.1} /><Leaf x={470} y={92} r={96} />
      <Leaf x={640} y={50} r={70} c={2} /><Leaf x={664} y={50} r={24} s={1.15} />
    </svg>
  );
}

/** A soft edge between two bands, in the colour of the one below. */
export const Edge = ({ to, flip }: { to: string; flip?: boolean }) => (
  <svg className="edge" viewBox="0 0 1440 56" preserveAspectRatio="none" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M0 30C160 2 340 0 540 22s380 30 560 8 260-22 340-6v34H0Z" fill={to} />
  </svg>
);

export const SunIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4.4" fill="currentColor" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </svg>
);
export const MoonIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7Z" /></svg>
);

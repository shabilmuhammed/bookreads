import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react';

export type Mood = 'awake' | 'drowsy' | 'asleep';

/**
 * The owl, drawn from separate parts so each can move: lids blink, pupils follow the
 * pointer (--px, --py on any parent), the head turns, and the wings open in flight.
 */
export function OwlArt({ mood = 'awake' }: { mood?: Mood }) {
  const id = useId();
  return (
    <svg className={`owl-art ${mood}`} viewBox="0 0 120 140" aria-hidden="true">
      <defs>
        <clipPath id={`${id}l`}><circle cx="41" cy="50" r="15.5" /></clipPath>
        <clipPath id={`${id}r`}><circle cx="79" cy="50" r="15.5" /></clipPath>
      </defs>
      <g className="o-spread">
        <path className="o-wingl" d="M30 70C14 54-10 50-30 56c-7 2-7 11 1 12-7 3-5 12 3 12-5 5-1 12 6 10-3 6 3 12 10 8 0 6 7 9 13 4 11-3 23-12 27-24Z" fill="var(--owl-wing)" />
        <path className="o-wingr" d="M90 70c16-16 40-20 60-14 7 2 7 11-1 12 7 3 5 12-3 12 5 5 1 12-6 10 3 6-3 12-10 8 0 6-7 9-13 4-11-3-23-12-27-24Z" fill="var(--owl-wing)" />
      </g>
      <path d="M48 122h24l-5 15c-2 4-12 4-14 0Z" fill="var(--owl-wing)" />
      <g className="o-feet" fill="none" stroke="var(--owl-beak)" strokeWidth="5" strokeLinecap="round">
        <path d="M43 126v7M50 127v7M36 126v5" />
        <path d="M77 126v7M70 127v7M84 126v5" />
      </g>
      <path d="M60 34c33 0 45 27 44 55-1 27-18 40-44 40S17 116 16 89c-1-28 11-55 44-55Z" fill="var(--owl)" />
      <path d="M60 72c19 0 28 13 28 28s-11 27-28 27-28-12-28-27 9-28 28-28Z" fill="var(--owl-belly)" />
      <g fill="none" stroke="var(--owl)" strokeWidth="3" strokeLinecap="round">
        <path d="M46 92q4 5 8 0M66 92q4 5 8 0M56 102q4 5 8 0M41 105q4 5 8 0M71 105q4 5 8 0M49 115q4 5 8 0M64 115q4 5 8 0" />
      </g>
      <g className="o-folded" fill="var(--owl-wing)">
        <path className="o-foldl" d="M22 70c-9 13-11 33-3 48 2 4 6 4 8 0 7-13 9-31 5-46-2-5-7-6-10-2Z" />
        <path className="o-foldr" d="M98 70c9 13 11 33 3 48-2 4-6 4-8 0-7-13-9-31-5-46 2-5 7-6 10-2Z" />
      </g>
      <g className="o-head">
        <path d="M15 10c9 9 18 11 27 8 11-4 25-4 36 0 8 3 17 1 25 3 4 14 5 31 0 43-9 13-25 18-43 18s-34-5-43-18c-9-14-7-37-2-54Z" fill="var(--owl)" />
        <path className="o-tuft" d="M84 19c7-7 20-8 28 0 4 5 5 13 2 19-7-1-13-5-16-10-4-1-9-4-14-9Z" fill="var(--owl-wing)" />
        <path d="M60 32c4-6 11-8 19-7 13 1 22 11 22 25S91 74 78 74c-7 0-13-3-18-8-5 5-11 8-18 8-13 0-23-10-23-24s9-24 22-25c8-1 15 1 19 7Z" fill="var(--owl-face)" />
        <circle cx="41" cy="50" r="15.5" fill="var(--owl-iris)" />
        <circle cx="79" cy="50" r="15.5" fill="var(--owl-iris)" />
        <g className="o-pupils">
          <circle cx="41" cy="50" r="10.5" fill="#241A4D" />
          <circle cx="79" cy="50" r="10.5" fill="#241A4D" />
          <circle cx="45" cy="45.5" r="3.6" fill="#fff" />
          <circle cx="83" cy="45.5" r="3.6" fill="#fff" />
        </g>
        <g clipPath={`url(#${id}l)`}><rect className="o-lid" x="24" y="33" width="34" height="34" fill="var(--owl-lid)" /></g>
        <g clipPath={`url(#${id}r)`}><rect className="o-lid" x="62" y="33" width="34" height="34" fill="var(--owl-lid)" /></g>
        {mood === 'asleep' && (
          <path d="M29 52q12 9 24 0M67 52q12 9 24 0" fill="none" stroke="#241A4D" strokeWidth="3" strokeLinecap="round" />
        )}
        <path d="M60 57c5 0 7 3 6 6-1 4-4 8-6 8s-5-4-6-8c-1-3 1-6 6-6Z" fill="var(--owl-beak)" />
        <ellipse cx="25" cy="67" rx="5.5" ry="3.4" fill="var(--owl-blush)" />
        <ellipse cx="95" cy="67" rx="5.5" ry="3.4" fill="var(--owl-blush)" />
      </g>
    </svg>
  );
}

/** Just the face, for the logo, toasts and loading. */
export function OwlFace({ size = 34 }: { size?: number }) {
  return (
    <svg className="owl-face" width={size} height={size * 0.7} viewBox="8 6 112 78" aria-hidden="true">
      <path d="M15 10c9 9 18 11 27 8 11-4 25-4 36 0 8 3 17 1 25 3 4 14 5 31 0 43-9 13-25 18-43 18s-34-5-43-18c-9-14-7-37-2-54Z" fill="var(--owl)" />
      <path d="M84 19c7-7 20-8 28 0 4 5 5 13 2 19-7-1-13-5-16-10-4-1-9-4-14-9Z" fill="var(--owl-wing)" />
      <path d="M60 32c4-6 11-8 19-7 13 1 22 11 22 25S91 74 78 74c-7 0-13-3-18-8-5 5-11 8-18 8-13 0-23-10-23-24s9-24 22-25c8-1 15 1 19 7Z" fill="var(--owl-face)" />
      <circle cx="41" cy="50" r="15.5" fill="var(--owl-iris)" />
      <circle cx="79" cy="50" r="15.5" fill="var(--owl-iris)" />
      <g className="o-pupils">
        <circle cx="41" cy="50" r="10.5" fill="#241A4D" /><circle cx="79" cy="50" r="10.5" fill="#241A4D" />
        <circle cx="45" cy="45.5" r="3.6" fill="#fff" /><circle cx="83" cy="45.5" r="3.6" fill="#fff" />
      </g>
      <path d="M60 57c5 0 7 3 6 6-1 4-4 8-6 8s-5-4-6-8c-1-3 1-6 6-6Z" fill="var(--owl-beak)" />
    </svg>
  );
}

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A spot the owl can sit on. Its feet land on the bottom edge of this box. */
export const Perch = ({ id, className = '' }: { id: string; className?: string }) => (
  <span className={`perch ${className}`} data-perch={id} aria-hidden="true" />
);

/**
 * One owl for the whole page. It sits on the perch nearest the middle of the window and
 * flies there in an arc when you scroll on. Pressing it makes it say something true about
 * the library. With reduced motion it simply appears on the next perch.
 */
export function Owl({ host, mood, lines, cheer }: {
  host: RefObject<HTMLElement | null>;
  mood: Mood;
  lines: Record<string, string[]>;
  /** Changes when a book lands somewhere, to make the owl hop. */
  cheer: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const at = useRef<{ id: string; x: number; y: number; w: number } | null>(null);
  const flight = useRef<Animation | null>(null);
  const [perch, setPerch] = useState<string | null>(null);
  const [flying, setFlying] = useState(false);
  const [facing, setFacing] = useState(1);
  const [said, setSaid] = useState<{ perch: string; n: number } | null>(null);
  const [hop, setHop] = useState(0);

  const settle = useCallback((animate: boolean) => {
    const root = host.current;
    const el = ref.current;
    if (!root || !el) return;
    const base = root.getBoundingClientRect();
    const middle = window.innerHeight * 0.46;
    let best: { id: string; r: DOMRect; d: number } | null = null;
    for (const p of root.querySelectorAll<HTMLElement>('[data-perch]')) {
      const r = p.getBoundingClientRect();
      if (r.width === 0) continue;
      // The perch it is on already gets a head start, so it does not flutter between two.
      const d = Math.abs(r.bottom - middle) - (p.dataset.perch === at.current?.id ? 90 : 0);
      if (!best || d < best.d) best = { id: p.dataset.perch!, r, d };
    }
    if (!best) return;
    const to = { id: best.id, x: best.r.left - base.left, y: best.r.bottom - base.top, w: best.r.width };
    let from = at.current;
    if (from && from.id === to.id && Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1 && Math.abs(from.w - to.w) < 1) return;
    // Turned mid-air: carry on from where it is, not from the shelf it was heading for.
    if (from && flight.current?.playState === 'running') {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      const w = m.a * 120;
      from = { id: '', x: m.e, y: m.f + w * (129 / 120), w };
    }
    at.current = to;
    const pose = (p: { x: number; y: number; w: number }) => `translate(${p.x}px, ${p.y - p.w * (129 / 120)}px) scale(${p.w / 120})`;
    el.style.transform = pose(to);
    el.style.visibility = 'visible';
    flight.current?.cancel();
    if (!from || from.id === to.id || !animate || calm()) {
      setPerch(to.id);
      setFlying(false);
      return;
    }
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const lift = Math.min(150, 50 + distance * 0.12);
    const frames = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      return {
        transform: pose({
          x: from.x + (to.x - from.x) * e + Math.sin(t * Math.PI) * (to.x >= from.x ? -30 : 30),
          y: from.y + (to.y - from.y) * e - Math.sin(t * Math.PI) * lift,
          w: from.w + (to.w - from.w) * e,
        }),
      };
    });
    setFacing(to.x >= from.x ? 1 : -1);
    setFlying(true);
    setPerch(null);
    const run = el.animate(frames, { duration: Math.min(1500, 700 + distance * 0.45), easing: 'linear' });
    flight.current = run;
    run.onfinish = () => {
      setFlying(false);
      setPerch(to.id);
    };
  }, [host]);

  // Follow scrolling, resizing, and content that loads in and pushes the perches around.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => settle(true), 140);
    };
    const first = requestAnimationFrame(() => settle(false));
    void document.fonts?.ready.then(() => settle(false));
    const sizes = new ResizeObserver(later);
    sizes.observe(root);
    const nodes = new MutationObserver(later);
    nodes.observe(root, { childList: true, subtree: true });
    window.addEventListener('scroll', later, { passive: true });
    return () => {
      cancelAnimationFrame(first);
      clearTimeout(timer);
      sizes.disconnect();
      nodes.disconnect();
      window.removeEventListener('scroll', later);
    };
  }, [host, settle]);

  // Eyes and head lean toward the pointer.
  useEffect(() => {
    let frame = 0;
    const look = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height * 0.36);
        const far = Math.hypot(dx, dy) || 1;
        const pull = Math.min(1, far / 160);
        el.style.setProperty('--px', `${((dx / far) * 4.5 * pull).toFixed(2)}px`);
        el.style.setProperty('--py', `${((dy / far) * 4.5 * pull).toFixed(2)}px`);
        el.style.setProperty('--tilt', `${((dx / far) * 7 * pull).toFixed(2)}deg`);
      });
    };
    window.addEventListener('pointermove', look, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', look);
    };
  }, []);

  useEffect(() => {
    if (cheer) setHop((n) => n + 1);
  }, [cheer]);

  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 5200);
    return () => clearTimeout(t);
  }, [said]);

  const here = perch ? (lines[perch] ?? []) : [];
  const speaking = said && said.perch === perch ? here[said.n % here.length] : perch === 'reading' ? here[0] : undefined;

  return (
    <div ref={ref} className={`owl${flying ? ' flying' : ''}`} style={{ visibility: 'hidden' }}>
      {speaking && !flying && (
        <p className={said ? 'bubble' : 'bubble idle'} role={said ? 'status' : undefined} key={speaking}>{speaking}</p>
      )}
      <button
        type="button"
        aria-label="Ask the owl"
        onClick={() => {
          setHop((n) => n + 1);
          if (perch) setSaid((s) => ({ perch, n: s && s.perch === perch ? s.n + 1 : perch === 'reading' ? 1 : 0 }));
        }}
      >
        <span className={hop ? 'hopper hop' : 'hopper'} key={hop} style={{ scale: `${flying ? facing : 1} 1` }}>
          <OwlArt mood={flying ? 'awake' : mood} />
        </span>
      </button>
    </div>
  );
}

// Now Reading: the book on the Reading shelf of Shabil Reads, with its cover and how long it has been open.
const API = "https://shabil-reads.vercel.app/api/library";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// The app's own Wada colours: the deep slate green of its Read band, cobalt green, grenadine pink.
const P = (light, dark) => ({ light, dark });
const S = system({ ground: P("#123A36", "#0E2A27"), well: P("#1E4C47", "#183D39"), ink: "#ECF7F2", gray: "#ECF7F2B8", muted: "#ECF7F2A0", accent: "#96D1AA" });
const { t, second, pair, round, well, accent } = S, root = { ...S.root, align: "leading", spacing: 0 };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" }, gap = (min = 0) => Spacer({ minLength: min });

// Covers come from the 2 hosts that the widget may reach: Google Books, and Shabil Reads for a cover the reader uploaded.
const coverOf = url => /^https:\/\/books\.google\.com\//.test(url ?? "") ? url
  : /^\/covers\/my\/[0-9a-f]{32}\.jpg$/.test(url ?? "") ? "https://shabil-reads.vercel.app" + url : null;
// A book as the widget keeps it.
const keep = b => ({ title: b.title, by: (b.authors ?? []).join(", "), cover: coverOf(b.coverUrl),
  pages: b.pageCount ?? null, started: b.startedAt ?? null, about: b.description ?? null,
  series: b.series ? (b.series.position ? "Book " + b.series.position + " of " + b.series.name : b.series.name) : null });
const booksOf = cards => (cards ?? []).flatMap(c => c.books ?? []);

// The jacket: the book's cover where there is one to load, else a plain jacket with an open book.
const jacket = (b, w, h) => b.cover
  ? Image(b.cover, { mode: "fill", width: w, height: h, cornerRadius: 4, media: true, label: "Cover of " + b.title })
  : ZStack({ width: w, height: h, background: well, cornerRadius: 4 }, Icon("book-open", { font: w > 60 ? 28 : 17, style: "duotone", color: "#ECF7F2", fill: "#F2826A", label: "No cover" }));
const dayLine = (b, ctx) => {
  const n = dayOf(ctx.now, ctx.timeZone) - dayOf(b.started, ctx.timeZone) + 1;
  return isNaN(n) ? "Reading" : n < 1 ? "Day 1" : "Day " + n;
};
const sinceLine = (b, ctx) => [b.started && !isNaN(dayOf(b.started)) ? "Since " + sayDay(dayOf(b.started), ctx.locale, { month: "short", day: "numeric" }) : null, b.pages ? count(b.pages, "page") : null].filter(Boolean).join(" · ");

widget = {
  layout: 2,
  initialState: { book: null, more: 0, next: null, loaded: false },
  refreshMinutes: 60,
  async load(ctx) {
    const r = await fetch(API);
    if (!r.ok) throw new Error("HTTP " + r.status + " for the library: " + (await r.text()).slice(0, 200));
    const lib = await r.json();
    if (!lib?.shelves) throw new Error("The library reply has no shelves");
    const reading = booksOf(lib.shelves.reading), next = booksOf(lib.shelves.to_read)[0];
    ctx.state.book = reading[0] ? keep(reading[0]) : null;
    ctx.state.more = Math.max(0, reading.length - 1);
    ctx.state.next = next ? next.title : null;
    ctx.state.loaded = true;
  },
  timeline({ now }) { return midnights(now); },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const b = ctx.state.book;
      return VStack({ spacing: 0 }, Icon("book-open", { font: 17, label: "Reading" }), Text(b ? dayLine(b, ctx).replace("Day ", "D") : "None", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const b = ctx.state.book;
      return VStack({ align: "leading", spacing: 0, ...LEFT },
        Text(b ? "Reading · " + dayLine(b, ctx) : "Reading", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(b ? b.title : "Nothing open", { font: 15, lineLimit: 1 }),
        Text(b ? b.by : ctx.state.next ? "Next: " + ctx.state.next : "Pick one in the app", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const b = ctx.state.book; return Text(b ? "Reading " + b.title : "No book open", { lineLimit: 1 }); },
  },
  render(ctx) {
    const f = ctx.family, s = ctx.state, b = s.book;
    const refresh = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" });
    const nextLine = s.next ? "Up next: " + s.next : null;

    // Nothing on the Reading shelf: an invitation, with the next book if there is one.
    if (!b) {
      const words = VStack({ align: "leading", spacing: 4, ...LEFT },
        t(s.loaded ? "Nothing open" : "Your book", f === "small" ? 17 : 20, "bold", { accentable: true }),
        second(nextLine ?? (s.loaded ? "Start one in the app" : "Loading your shelf"), f === "small" ? 13 : 15, { lineLimit: 2, ...LEFT }));
      const icon = Icon("book-open", { font: 34, style: "duotone", color: "#ECF7F2", fill: "#F2826A", label: "No book open" });
      if (f === "small") return VStack(root, icon, gap(), words);
      return VStack(root, HStack({ height: 32, ...LEFT }, second("Reading", 15, LEFT), refresh), gap(), HStack({ spacing: 16, ...LEFT }, icon, words), gap());
    }

    if (f === "small") return VStack(root,
      HStack({ align: "top", spacing: 12, ...LEFT }, jacket(b, 32, 48),
        VStack({ align: "leading", spacing: 2, ...LEFT }, second("Reading", 15), t(dayLine(b, ctx), 20, "bold", { color: accent, accentable: true }))),
      gap(6),
      t(b.title, 17, "bold", { lineLimit: 2, ...LEFT }),
      second(b.by, 15, { padding: { top: 6 }, ...LEFT }));

    if (f === "medium") return VStack(root,
      HStack({ align: "top", spacing: 16, ...FULL, frameAlign: "topLeading" },
        jacket(b, 76, 114),
        VStack({ align: "leading", spacing: 0, ...FULL, frameAlign: "topLeading" },
          HStack({ height: 32, spacing: 8, ...LEFT }, t(dayLine(b, ctx), 15, "semibold", { color: accent, ...LEFT }), refresh),
          t(b.title, 20, "bold", { lineLimit: 2, accentable: true, ...LEFT }),
          second(b.by, 15, { padding: { top: 8 }, ...LEFT }),
          gap(),
          second(sinceLine(b, ctx), 13, LEFT))));

    // Large and up: the jacket beside the day count, the title and the author; then the summary and what comes next.
    const wide = f === "extraWide";
    const head = HStack({ align: "top", spacing: 16, height: 126, ...LEFT },
      jacket(b, 84, 126),
      VStack({ align: "leading", spacing: 4, ...FULL, frameAlign: "topLeading" },
        HStack({ height: 32, spacing: 8, ...LEFT }, t(dayLine(b, ctx), 15, "semibold", { color: accent, ...LEFT }), wide ? null : refresh),
        t(b.title, wide ? 28 : 20, "bold", { lineLimit: wide ? 1 : 2, minScale: wide ? 0.7 : undefined, accentable: true, ...LEFT }),
        second(b.by, 15, { padding: { top: 4 }, ...LEFT }),
        gap(),
        second(sinceLine(b, ctx), 13, LEFT)));
    // A summary of a fixed height: 1.2 x 15 for each line, 3 between lines.
    const about = n => second(b.about ?? "No summary for this book", 15, { lineLimit: n, height: n * 18 + (n - 1) * 3, frameAlign: "topLeading", ...LEFT, ...(b.about ? {} : { color: S.muted }) });
    const after = pair(b.series ?? (s.more ? "Also open" : "Up next"), b.series ? nextLine : s.more ? count(s.more, "more book") + " on the Reading shelf" : s.next ?? "Nothing on To read", 15);

    if (f === "extraWide") return HStack(root, { align: "top", spacing: 32 },
      VStack({ align: "leading", spacing: 0, ...FULL, frameAlign: "topLeading" }, head, gap(16), after, gap()),
      VStack({ align: "leading", spacing: 0, ...FULL, frameAlign: "topLeading" }, HStack({ height: 32, ...LEFT }, second("About the book", 15, LEFT), refresh), gap(8), about(12)));
    if (f === "large") return VStack(root, head, gap(16), about(5), gap(16), after);
    return VStack(root, head, gap(16), about(12), gap(16), after);
  },
};

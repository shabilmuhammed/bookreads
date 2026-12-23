// Now Reading: the book on the Reading shelf of Shabil Reads. It stands on the owl's branch, as on the site, and the owl says the day.
const SITE = "https://shabil-reads.vercel.app";
const API = "https://shabil-reads.vercel.app/api/library";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const pin = (...kids) => ZStack({ align: "topLeading", ...FULL, frameAlign: "topLeading" }, kids);
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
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

// The site's colors: mint sky and violet ink by day, violet sky and pale ink by night.
const P = (light, dark) => ({ light, dark });
const SKY = P("#A6E8C8", "#1C1545"), INK = P("#2A1C5A", "#F1EBFF"), INK2 = P("#46397A", "#C8BEF0"), CLOUD = P("#FFFFFF", "#3A2D7C");
const SUN = P("#FFC629", "#FBE7A1"), BARK = P("#8C4A3A", "#8D5049"), LEAF = P("#0E8F68", "#2BA77F"), LIME = P("#D3E04F", "#8FBF4A");
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const second = (s, font = 15, o = {}) => t(s, font, "medium", { color: INK2, ...o });
const LEFT = { maxWidth: "infinity", frameAlign: "leading" }, TOP = { ...FULL, frameAlign: "topLeading" }, gap = (min = 0) => Spacer({ minLength: min });
const root = { fullBleed: true, padding: 0, containerBackground: { linear: [SKY, SKY] }, tint: INK, color: INK, design: "rounded", lineGap: 3 };

// The site's own owl, part by part, in a frame of 120 x 140.
const OWL = {
  body: [["M",0.5,0.243],["C",0.775,0.243,0.875,0.436,0.867,0.636],["C",0.858,0.829,0.717,0.921,0.5,0.921],["C",0.283,0.921,0.142,0.829,0.133,0.636],["C",0.125,0.436,0.225,0.243,0.5,0.243],["Z"]],
  belly: [["M",0.5,0.514],["C",0.658,0.514,0.733,0.607,0.733,0.714],["C",0.733,0.821,0.642,0.907,0.5,0.907],["C",0.358,0.907,0.267,0.821,0.267,0.714],["C",0.267,0.607,0.342,0.514,0.5,0.514],["Z"]],
  wings: [["M",0.183,0.5],["C",0.108,0.593,0.092,0.736,0.158,0.843],["C",0.175,0.871,0.208,0.871,0.225,0.843],["C",0.283,0.75,0.3,0.621,0.267,0.514],["C",0.25,0.479,0.208,0.471,0.183,0.5],["Z"],["M",0.817,0.5],["C",0.892,0.593,0.908,0.736,0.842,0.843],["C",0.825,0.871,0.792,0.871,0.775,0.843],["C",0.717,0.75,0.7,0.621,0.733,0.514],["C",0.75,0.479,0.792,0.471,0.817,0.5],["Z"]],
  head: [["M",0.125,0.071],["C",0.2,0.136,0.275,0.15,0.35,0.129],["C",0.442,0.1,0.558,0.1,0.65,0.129],["C",0.717,0.15,0.792,0.136,0.858,0.15],["C",0.892,0.25,0.9,0.371,0.858,0.457],["C",0.783,0.55,0.65,0.586,0.5,0.586],["C",0.35,0.586,0.217,0.55,0.142,0.457],["C",0.067,0.357,0.083,0.193,0.125,0.071],["Z"]],
  tuft: [["M",0.7,0.136],["C",0.758,0.086,0.867,0.079,0.933,0.136],["C",0.967,0.171,0.975,0.229,0.95,0.271],["C",0.892,0.264,0.842,0.236,0.817,0.2],["C",0.783,0.193,0.742,0.171,0.7,0.136],["Z"]],
  face: [["M",0.5,0.229],["C",0.533,0.186,0.592,0.171,0.658,0.179],["C",0.767,0.186,0.842,0.257,0.842,0.357],["C",0.842,0.457,0.758,0.529,0.65,0.529],["C",0.592,0.529,0.542,0.507,0.5,0.471],["C",0.458,0.507,0.408,0.529,0.35,0.529],["C",0.242,0.529,0.158,0.457,0.158,0.357],["C",0.158,0.257,0.233,0.186,0.342,0.179],["C",0.408,0.171,0.467,0.186,0.5,0.229],["Z"]],
  beak: [["M",0.5,0.407],["C",0.542,0.407,0.558,0.429,0.55,0.45],["C",0.542,0.479,0.517,0.507,0.5,0.507],["C",0.483,0.507,0.458,0.479,0.45,0.45],["C",0.442,0.429,0.458,0.407,0.5,0.407],["Z"]],
  feet: [["M",0.36,0.9],["L",0.36,0.945],["M",0.42,0.905],["L",0.42,0.95],["M",0.58,0.905],["L",0.58,0.95],["M",0.64,0.9],["L",0.64,0.945]],
  shut: [["M",0.242,0.371],["Q",0.342,0.5,0.442,0.371],["M",0.558,0.371],["Q",0.658,0.5,0.758,0.371]],
};
const round2 = (r, dx = 0, dy = 0) => [0.342, 0.658].flatMap(x => [["M", x + dx + r, 0.357 + dy], ["A", x + dx, 0.357 + dy, r, 0, 360], ["Z"]]);
const owl = (w, asleep) => {
  const h = w * 7 / 6, part = (d, fill, o) => draw(d, w, h, { fill, ...o }), hue = { accentable: true };
  return ZStack({ width: w, height: h, label: asleep ? "An owl asleep on a branch" : "An owl on a branch" },
    part(OWL.body, "#F2694B", hue), part(OWL.belly, "#FFE3A3"), part(OWL.wings, "#C9432F", hue), part(OWL.head, "#F2694B", hue), part(OWL.tuft, "#C9432F", hue), part(OWL.face, "#FFF1CC"),
    asleep ? draw(OWL.shut, w, h, { stroke: "#241A4D", lineWidth: w / 36, lineCap: "round", ...hue }) : [part(round2(0.129), "#FFC629"), part(round2(0.0875), "#241A4D", hue), part(round2(0.03, 0.033, -0.032), "#FFFFFF")],
    part(OWL.beak, "#FF9A1F", hue), draw(OWL.feet, w, h, { stroke: "#FF9A1F", lineWidth: w / 24, lineCap: "round" }));
};
const BARK_D = [["M",1,0.42],["C",0.855,0.5,0.737,0.4,0.592,0.48],["C",0.447,0.56,0.303,0.58,0.079,0.58],["C",0.061,0.58,0.058,0.72,0.076,0.74],["C",0.247,0.88,0.405,0.88,0.511,0.9],["C",0.684,0.84,0.842,0.7,1,0.8],["Z"]];
const LEAF_1 = [["M",0.084,0.62],["C",0.062,0.778,0.032,0.774,0.008,0.615],["C",0.027,0.446,0.058,0.431,0.084,0.62],["Z"]];
const LEAF_2 = [["M",0.921,0.48],["C",0.91,0.288,0.92,0.096,0.945,0],["C",0.958,0.164,0.95,0.372,0.921,0.48],["Z"]];
const flip = d => d.map(([c, ...n]) => [c, ...n.map((v, i) => (i % 2 ? v : 1 - v))]);

// Clean words: summaries from Open Library can hold Markdown and a stray "(source)".
const plain = s => s.replace(/^#{1,6}\s+/gm, "").replace(/(\*{1,2}|_{1,2})(\S(?:.*?\S)?)\1/g, "$2").replace(/\s*(?:\(source\)|\n\s*source)\s*$/i, "").replace(/\s+/g, " ").trim();
// As many whole sentences as fit, so that a long summary never stops in its middle.
const sentences = (s, room) => { let out = ""; for (const x of (s ?? "").split(/(?<=\w{3}[.!?]["”’)]*)\s+(?=["“A-Z0-9])/)) { if ((out + " " + x).length > room) break; out = (out + " " + x).trim(); } return out; };
// A book as the widget keeps it. Google covers come from Google, Open Library ones from the site's own copy.
const coverOf = u => /^https:\/\/books\.google\.com\//.test(u) ? u : (u.match(/covers\.openlibrary\.org\/b\/id\/(\d{1,12})/) ?? []).slice(1).map(id => SITE + "/covers/ol/" + id + ".jpg")[0] ?? null;
const keep = b => ({ title: b.title, by: (b.authors ?? []).join(", "), cover: coverOf(b.coverUrl ?? ""),
  pages: b.pageCount ?? null, started: b.startedAt ?? null, about: b.description ? plain(b.description).slice(0, 900) : null,
  series: b.series ? (b.series.position ? "Book " + b.series.position + " of " + b.series.name : b.series.name) : null });
const booksOf = cards => (cards ?? []).flatMap(c => c.books ?? []);

// The jacket: the real cover, else a violet jacket with an open book.
const jacket = (b, w, h) => b.cover
  ? Image(b.cover, { mode: "fill", width: w, height: h, cornerRadius: 4, media: true, label: "Cover of " + b.title })
  : ZStack({ width: w, height: h, background: P("#4B39A0", "#5B49B4"), cornerRadius: 4 }, Icon("book-open", { font: w > 60 ? 34 : 20, style: "duotone", color: "#FFF1CC", fill: "#F2694B", label: "No cover" }));
const dayLine = (b, ctx) => {
  const n = dayOf(ctx.now, ctx.timeZone) - dayOf(b.started, ctx.timeZone) + 1;
  return isNaN(n) ? "Reading" : n < 1 ? "Day 1" : "Day " + n;
};
const sinceOf = (b, ctx) => b.started && !isNaN(dayOf(b.started)) ? "Since " + sayDay(dayOf(b.started), ctx.locale, { month: "short", day: "numeric" }) : null;

// The branch with the book and the owl on it. floor is the y on which both stand; every number is a point from the top left.
const PLAN = {
  small: { floor: 75, branch: [10, 152, 32], book: [20, 38, 57], owl: [92, 38], bubble: [76, 12, 70, 24] },
  medium: { floor: 108, branch: [172, 170, 50], book: [190, 58, 87], owl: [262, 58], bubble: [256, 14, 70, 26], sun: [166, 18, 52] },
  large: { floor: 184, branch: [24, 318, 72], book: [56, 104, 156], owl: [186, 108], bubble: [176, 26, 100, 28], sun: [22, 22, 92] },
  extraLarge: { floor: 214, branch: [22, 320, 80], book: [52, 122, 183], owl: [198, 118], bubble: [180, 32, 100, 30], sun: [20, 26, 104] },
  extraWide: { floor: 188, branch: [0, 344, 72], book: [56, 106, 159], owl: [196, 112], bubble: [184, 18, 104, 28], sun: [24, 24, 92], flip: true },
  nap: { floor: 372, branch: [22, 320, 110], owl: [112, 210], sun: [20, 36, 160] },
};
// The owl's speech bubble, with its tail over the owl's head. In small the words stand alone.
const bubble = ([x, y, w, h], say, plain) => {
  const H = h + 7, r = 11, d = [["M",r,0],["L",w-r,0],["Q",w,0,w,r],["L",w,h-r],["Q",w,h,w-r,h],["L",w/2+7,h],["L",w/2-3,H],["L",w/2-5,h],["L",r,h],["Q",0,h,0,h-r],["L",0,r],["Q",0,0,r,0],["Z"]];
  return box(x, y, w, H, plain ? null : draw(d.map(([c, ...n]) => [c, ...n.map((v, i) => v / (i % 2 ? H : w))]), w, H, { fill: CLOUD }), t(say, 15, "bold", { width: w, height: h, frameAlign: "center", accentable: true }));
};
const scene = (ctx, b, asleep) => {
  const p = PLAN[!b && ctx.family === "extraLarge" ? "nap" : ctx.family], [bx, bw, bh] = p.branch, grow = p.flip ? 0 : ctx.width - { small: 162, medium: 342, large: 342, extraLarge: 342 }[ctx.family], top = p.floor - bh * 0.53, side = p.flip ? flip : d => d;
  const [ox, ow] = p.owl, limb = (d, fill) => draw(side(d), bw + grow, bh, { fill });
  return [
    p.sun ? box(p.sun[0], p.sun[1], p.sun[2], p.sun[2], Circle({ fill: SUN, width: p.sun[2], height: p.sun[2] })) : null,
    box(bx, top, bw + grow, bh, limb(LEAF_2, LEAF), limb(BARK_D, BARK), limb(LEAF_1, LIME)),
    b ? box(p.book[0], p.floor - p.book[2] + 2, p.book[1], p.book[2], jacket(b, p.book[1], p.book[2])) : null,
    box(ox, p.floor - ow * 1.095, ow, ow * 7 / 6, owl(ow, asleep)),
    b ? bubble(p.bubble, dayLine(b, ctx), ctx.family === "small") : null,
  ];
};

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
        Text(b ? "Reading · " + dayLine(b, ctx) : "Nothing open", { font: 15, weight: "semibold", lineLimit: 1 }),
        Text(b ? b.title : ctx.state.next ? "Next: " + ctx.state.next : "Pick one in the app", { font: 15, lineLimit: b && b.title.length < 17 ? 1 : 2 }),
        b && b.title.length < 17 ? Text(b.by, { font: 15, color: "secondary", lineLimit: 1 }) : null); },
    inline: ctx => { const b = ctx.state.book; return Text(!b ? "No book open" : b.title.length < 17 ? "Reading " + b.title : b.title, { lineLimit: 1 }); },
  },
  render(ctx) {
    const f = ctx.family, s = ctx.state, b = s.book, W = ctx.width, H = ctx.height, small = f === "small", medium = f === "medium", wide = f === "extraWide";
    const refresh = Button({ action: "refresh", offset: { x: W - 48, y: medium ? H - 44 : 16 } }, Icon("arrow-clockwise", { label: "Refresh", font: 17, color: INK2, width: 32, height: 32 }));
    const nextLine = s.next ? "Up next: " + s.next : s.more ? count(s.more, "more book") + " open" : null;
    const words = (x, y, w, h, ...kids) => box(x, y, w, h, VStack({ align: "leading", spacing: 0, ...TOP }, kids));
    const under = PLAN[!b && f === "extraLarge" ? "nap" : f].floor + (small ? 15 : f === "extraLarge" ? (b ? 32 : 48) : 28);

    // Nothing on the Reading shelf: the owl naps, and the words say what could come next.
    if (!b) {
      const say = [t(s.loaded ? "Nothing open" : "Your book", small ? 13 : medium ? 20 : 28, "bold", { accentable: true, ...LEFT }),
        second(nextLine ? (small ? nextLine.replace("Up next", "Next") : nextLine) : s.loaded ? "Start one in the app" : "Loading your shelf", small ? 13 : 15, { lineLimit: medium ? 3 : 2, lineGap: small ? 0 : 3, padding: { top: small ? 3 : 8 }, ...LEFT })];
      return ZStack(root, pin(scene(ctx, null, s.loaded), medium ? words(20, 20, 146, H - 40, gap(), say, gap()) : words(20, under, (wide ? 330 : W - 40), H - 20 - under, say), small ? null : refresh));
    }

    // A long title takes the author's line in small.
    const long = b.title.length > 27;
    if (small) return ZStack(root, pin(scene(ctx, b), words(20, under, W - 40, H - 20 - under,
      t(b.title, 13, "bold", { lineLimit: long ? 3 : 2, lineGap: 1, ...LEFT }), long ? null : [gap(), second(b.by, 13, { minScale: 0.8, ...LEFT })])));

    if (medium) return ZStack(root, pin(scene(ctx, b), words(20, 20, 146, H - 40,
      t(b.title, b.title.length > 42 ? 15 : b.title.length > 28 ? 17 : 20, "bold", { lineLimit: b.title.length > 42 ? 4 : 3, ...LEFT }), second(b.by, 15, { padding: { top: 6 }, minScale: 0.8, ...LEFT }), gap(),
      b.pages ? second(count(b.pages, "page"), 13, LEFT) : null), refresh));

    // Large and up: the title under the branch, then the summary and what comes next.
    const roomy = f !== "large", big = roomy || b.title.length < 20;
    const head = [t(b.title, big ? 28 : 20, "bold", { lineLimit: big && !roomy ? 1 : 2, ...LEFT }), second(b.by, 15, { padding: { top: 8 }, ...LEFT }),
      second([b.series, sinceOf(b, ctx), b.pages ? count(b.pages, "page") : null].filter(Boolean).join(" · "), 13, { padding: { top: 8 }, minScale: 0.8, ...LEFT })];
    const about = room => { for (const font of [15, 13]) { const n = Math.floor(room / (font * 1.2 + 3)), x = sentences(b.about, (n - 0.7) * 300 / (font * 0.56)); if (x) return t(x, font, "regular", { lineLimit: n, ...LEFT }); } return null; };
    const after = nextLine ? t(nextLine, 15, "semibold", LEFT) : null;

    if (wide) return ZStack(root, pin(scene(ctx, b), words(20, under, 330, H - 20 - under, head),
      words(W / 2 + 16, 20, W / 2 - 36, H - 40, HStack({ height: 24, ...LEFT }, second("About the book", 15, LEFT)), VStack({ align: "leading", padding: { top: 10 }, ...LEFT }, about(230) ?? t("No summary for this one", 15, "regular", LEFT)), gap(12), after), refresh));
    return ZStack(root, pin(scene(ctx, b), words(20, under, W - 40, H - 20 - under, head, gap(), f === "large" ? null : [about(b.title.length > 19 ? 126 : 160), gap()], after), refresh));
  },
};

/**
 * Skript pro aplikaci Scriptable (iPhone) – widget rozvrhu na plochu
 * a na zamčenou obrazovku. Student si ho zkopíruje v Nastavení; adresa
 * a osobní klíč se do skriptu doplní při vytvoření.
 */
const SCRIPT = String.raw`// WeilHub – rozvrh na plochu a zamčenou obrazovku (aplikace Scriptable)
// Vytvořeno ve WeilHubu (Nastavení → Widget pro iPhone). Skript obsahuje
// tvůj osobní klíč – nikomu ho neposílej.
const API = "__URL__/api/widget";
const OPEN = "__URL__/rozvrh";
const CANTEEN_OPEN = "__URL__/jidelna";
const KEY = "__KEY__";

// Barvy WeilHubu 2027 (tmavá #0F2020, mátová #6EE6C7); karty hodin mají barvy rozvrhu
const COL = {
  bg: "#ffffff", page: "#eef3f2", text: "#0f2020", muted: "#5a6a67", navy: "#0f2020",
  teal: "#0b7a66", tealSoft: "#ddf3ec", line: "#dbe4e1",
  cell: "#eef4fb", cellBorder: "#cdd9e8",
  red: "#db2d2d", green: "#4f9a12", purple: "#7c4ddc", orange: "#ff8a00", orangeSoft: "#ffe6cc", nowBg: "#fff7ee",
  S1: "#0b7d73", S1bg: "#e2f5f2", S2: "#4b3fd1", S2bg: "#ebe8ff"
};
// Tmavý vzhled telefonu: stejné barvy jako tmavý režim webu (iOS přepíná sám)
const DARK = {
  bg: "#1a1b1d", page: "#242628", text: "#eceeed", muted: "#9ea3a2", navy: "#f1f2f2",
  teal: "#6ee6c7", tealSoft: "#1f2a28", line: "#2a2c2e",
  cell: "#232527", cellBorder: "#393c3e",
  red: "#ef4b4b", green: "#6cbb2e", purple: "#b99dff", orange: "#ff9f2e", orangeSoft: "#4a3216", nowBg: "#4a3216",
  S1: "#62d6c8", S1bg: "#153f3b", S2: "#b4aaff", S2bg: "#2d2853"
};
const col = (k) => Color.dynamic(new Color(COL[k]), new Color(DARK[k] || COL[k]));
// Pevná barva pro obrázky (logo, čárkované rámečky) – v obou režimech stejná
const fixed = (k) => new Color(COL[k]);
const TAG = { changed: "S", roomchanged: "M", event: "A", cancelled: "O", new: "N" };

// ---------------------------------------------------------------- data
async function load() {
  const fm = FileManager.local();
  const cache = fm.joinPath(fm.documentsDirectory(), "weilhub-widget.json");
  try {
    const req = new Request(API);
    req.headers = { Authorization: "Bearer " + KEY };
    req.timeoutInterval = 20;
    const res = await req.loadJSON();
    if (!res || !res.ok) return { error: (res && res.error) || "Rozvrh se nepodařilo načíst." };
    fm.writeString(cache, JSON.stringify(res));
    return res;
  } catch (e) {
    if (fm.fileExists(cache)) {
      const res = JSON.parse(fm.readString(cache));
      res.offline = true;
      return res;
    }
    return { error: "Bez připojení k internetu." };
  }
}

const pad2 = (n) => (n < 10 ? "0" : "") + n;
const now = new Date();
const nowMin = now.getHours() * 60 + now.getMinutes();
const todayIso = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate());
const mins = (t) => {
  const p = t.split(":");
  return Number(p[0]) * 60 + Number(p[1]);
};

function stateOf(day) {
  const isToday = !!day && day.date === todayIso;
  const lessons = (day && day.lessons) || [];
  const current = isToday ? lessons.filter((l) => nowMin >= mins(l.start) && nowMin < mins(l.end)) : [];
  const upcoming = isToday ? lessons.filter((l) => mins(l.start) > nowMin) : lessons;
  return { isToday, lessons, current, upcoming };
}

const num = (l) => (l.lessonTo > l.lesson ? l.lesson + ".–" + l.lessonTo + "." : l.lesson + ".");
function title(l) {
  if (l.status === "cancelled") return (l.code ? l.code + " " : "") + "odpadá";
  if (l.status === "event") return l.code || "AKT";
  return l.code;
}
function sub(l) {
  if (l.status === "event") return l.name || l.detail || "";
  return l.detail || l.teacher || "";
}

// ------------------------------------------------------------ kreslení
function widgetSize(family) {
  const w = Device.screenSize().width;
  const t = w >= 428 ? [170, 364, 382] : w >= 414 ? [169, 360, 379] : w >= 390 ? [158, 338, 354] : w >= 375 ? [155, 329, 345] : [141, 292, 311];
  if (family === "small") return new Size(t[0], t[0]);
  if (family === "medium") return new Size(t[1], t[0]);
  return new Size(t[1], t[2]);
}

function roundRect(ctx, rect, r, fill, stroke, lw) {
  const p = new Path();
  p.addRoundedRect(rect, r, r);
  if (fill) {
    ctx.addPath(p);
    ctx.setFillColor(fill);
    ctx.fillPath();
  }
  if (stroke) {
    ctx.addPath(p);
    ctx.setStrokeColor(stroke);
    ctx.setLineWidth(lw);
    ctx.strokePath();
  }
}

// Šrafované (čárkované) ohraničení jako u odpadlé hodiny, akce a změny místnosti
function dashedRect(ctx, rect, r, color, lw) {
  ctx.setFillColor(color);
  const dash = 4, gap = 3;
  const x0 = rect.x, y0 = rect.y, x1 = rect.x + rect.width, y1 = rect.y + rect.height;
  for (let x = x0 + r; x < x1 - r; x += dash + gap) {
    const w = Math.min(dash, x1 - r - x);
    ctx.fillRect(new Rect(x, y0, w, lw));
    ctx.fillRect(new Rect(x, y1 - lw, w, lw));
  }
  for (let y = y0 + r; y < y1 - r; y += dash + gap) {
    const h = Math.min(dash, y1 - r - y);
    ctx.fillRect(new Rect(x0, y, lw, h));
    ctx.fillRect(new Rect(x1 - lw, y, lw, h));
  }
}

// Logo WeilHub 2027: kniha s přechodem do mátové na tmavé dlaždici (stejné ve světlém i tmavém režimu)
const LOGO = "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";
let logoCache = null;
function logoImage() {
  if (!logoCache) logoCache = Image.fromData(Data.fromBase64String(LOGO));
  return logoCache;
}

// Obrázek s čárkovaným rámečkem (průhledný uvnitř), pro změny a akce
function dashedImage(w, h, r, color) {
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  dashedRect(ctx, new Rect(0, 0, w, h), r, color, 2);
  return ctx.getImage();
}

function barImage(w, h, done) {
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  roundRect(ctx, new Rect(0, 0, w, h), h / 2, new Color("#ff8a00", 0.22), null, 0);
  if (done > 0) roundRect(ctx, new Rect(0, 0, Math.max(h, w * done), h), h / 2, fixed("orange"), null, 0);
  return ctx.getImage();
}

function addT(stack, str, font, color, lines) {
  const t = stack.addText(str || " ");
  t.font = font;
  t.textColor = color;
  t.lineLimit = lines || 1;
  t.minimumScaleFactor = 0.75;
  return t;
}

function pill(stack, str, fg, bg) {
  const s = stack.addStack();
  s.backgroundColor = bg;
  s.cornerRadius = 10;
  s.setPadding(3, 8, 3, 8);
  addT(s, str, Font.boldSystemFont(10.5), fg);
  return s;
}

function badge(stack, str, fg, bg) {
  const s = stack.addStack();
  s.backgroundColor = bg;
  s.cornerRadius = 3;
  s.setPadding(1, 4, 1, 4);
  addT(s, str, Font.boldSystemFont(8), fg);
}

function addRow(parent, l, W, h, isNow) {
  const r = parent.addStack();
  r.size = new Size(W, h);
  r.centerAlignContent();

  const nc = r.addStack();
  nc.size = new Size(34, h);
  nc.layoutVertically();
  nc.centerAlignContent();
  nc.addSpacer();
  addT(nc, num(l), Font.boldSystemFont(13), isNow ? col("orange") : col("text")).centerAlignText();
  addT(nc, l.start, Font.systemFont(10), isNow ? col("orange") : col("muted")).centerAlignText();
  nc.addSpacer();
  r.addSpacer(4);

  const cw = W - 38;
  const card = r.addStack();
  card.size = new Size(cw, h);
  card.cornerRadius = 11;
  card.layoutVertically();

  let border = null, dashed = false, tag = false;
  if (l.status === "changed") { border = "red"; tag = true; }
  if (l.status === "roomchanged") { border = "red"; dashed = true; tag = true; }
  if (l.status === "cancelled") { border = l.accent === "green" ? "green" : "red"; dashed = true; tag = true; }
  if (l.status === "event") { border = "green"; dashed = true; tag = true; }
  if (l.status === "new") { border = "green"; tag = true; }
  if (!border) {
    card.backgroundColor = col(isNow ? "nowBg" : "cell");
    card.borderColor = col(isNow ? "orange" : "cellBorder");
    card.borderWidth = isNow ? 2 : 1;
  } else if (dashed) {
    card.backgroundImage = dashedImage(cw, h, 11, fixed(border));
  } else {
    card.borderColor = col(border);
    card.borderWidth = 2;
  }

  const c = card.addStack();
  c.size = new Size(cw, isNow ? h - 5 : h);
  c.centerAlignContent();
  c.setPadding(0, tag ? 4 : 10, 0, 7);
  if (tag) {
    const t = c.addStack();
    t.size = new Size(14, 16);
    t.cornerRadius = 4;
    t.backgroundColor = col(border);
    t.centerAlignContent();
    addT(t, TAG[l.status], Font.boldSystemFont(10), Color.white());
    c.addSpacer(5);
  }
  if (l.status === "cancelled") {
    c.addSpacer();
    addT(c, title(l), Font.boldSystemFont(13), col(border));
    c.addSpacer();
  } else {
    const ts = c.addStack();
    ts.size = new Size(46, 0);
    addT(ts, title(l), Font.boldSystemFont(14), col("text"));
    ts.addSpacer();
    addT(c, sub(l), Font.systemFont(11), col("muted"));
    c.addSpacer(4);
    c.addSpacer();
    addT(c, l.room || "", Font.boldSystemFont(12), l.status === "roomchanged" ? col("red") : col("text"));
  }
  // Štítek S1 / S2 jen u studenta bez nastavené skupiny (vidí hodiny obou skupin)
  if (l.group !== "all" && showGroups) {
    c.addSpacer(5);
    badge(c, l.group, col(l.group), col(l.group + "bg"));
  }
  // Probíhající hodina: tenký oranžový pruh, kolik už uplynulo
  if (isNow) {
    const done = Math.max(0, Math.min(1, (nowMin - mins(l.start)) / Math.max(1, mins(l.end) - mins(l.start))));
    const b = card.addStack();
    b.setPadding(0, 10, 0, 10);
    b.addImage(barImage(cw - 20, 2.5, done)).imageSize = new Size(cw - 20, 2.5);
  }
}

// Velký a střední widget: hlavička s logem a hodiny dne. Skládá se ze
// „stacků“, takže se barvy samy přepínají se světlým a tmavým vzhledem.
function listWidget(w, data, family) {
  const day = data.day;
  const st = stateOf(day);
  const size = widgetSize(family);
  const p = 12, W = size.width - 2 * p;
  w.setPadding(p - 1, p, p, p);
  w.backgroundColor = col("bg");

  const head = w.addStack();
  head.size = new Size(W, 24);
  head.centerAlignContent();
  head.addImage(logoImage()).imageSize = new Size(22, 22);
  head.addSpacer(8);
  const titles = head.addStack();
  titles.layoutVertically();
  const rel = day.relative === "Dnes" || day.relative === "Zítra" ? day.relative : "";
  if (rel) addT(titles, rel.toUpperCase(), Font.boldSystemFont(9.5), col("teal"));
  addT(titles, day.label, Font.boldSystemFont(rel ? 14 : 15), col("navy"));
  head.addSpacer();
  pill(head, "týden " + day.cycleWeek, col("teal"), col("tealSoft"));
  if (data.offline) {
    head.addSpacer(4);
    pill(head, "offline", col("muted"), col("page"));
  }
  w.addSpacer(9);
  const avail = size.height - (p - 1) - p - 24 - 9;

  if (day.dayOverride) {
    const isEvent = day.dayOverride.kind === "event";
    const box = w.addStack();
    box.size = new Size(W, avail);
    box.cornerRadius = 12;
    box.layoutVertically();
    box.centerAlignContent();
    if (isEvent) box.backgroundImage = dashedImage(W, avail, 12, fixed("green"));
    else {
      box.borderColor = col("purple");
      box.borderWidth = 2;
    }
    box.addSpacer();
    addT(box, isEvent ? "Celodenní akce" : "Volno", Font.systemFont(12), col("muted")).centerAlignText();
    addT(box, day.dayOverride.title, Font.boldSystemFont(16), col("text"), 2).centerAlignText();
    box.addSpacer();
    return;
  }

  const rowH = family === "medium" ? 31 : 34, gap = 4;
  const fit = Math.max(1, Math.floor((avail + gap) / (rowH + gap)));
  let list = st.lessons;
  // Když se všechno nevejde (a vždy u středního widgetu), začít probíhající / další hodinou
  if (st.isToday && (family === "medium" || list.length > fit)) {
    const idx = list.findIndex((l) => mins(l.end) > nowMin);
    if (idx > 0) list = list.slice(idx);
  }
  let more = 0;
  if (list.length > fit) {
    more = list.length - (fit - 1);
    list = list.slice(0, fit - 1);
  }
  list.forEach((l, i) => {
    if (i) w.addSpacer(gap);
    addRow(w, l, W, rowH, st.current.indexOf(l) >= 0);
  });
  if (more) {
    w.addSpacer(4);
    const m = w.addStack();
    m.size = new Size(W, 16);
    m.centerAlignContent();
    addT(m, "+ " + more + " další", Font.systemFont(11), col("muted"));
  }
  w.addSpacer();
}

// ------------------------------------------------- zamčená obrazovka
function line(w, str, font, opacity) {
  const t = w.addText(str);
  t.font = font;
  t.textOpacity = opacity || 1;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  // Na zamčené obrazovce barvy určuje iOS, na ploše tmavý text na bílé
  if (family.indexOf("accessory") !== 0) t.textColor = col("text");
  return t;
}

function pickLessons(day, st) {
  const pick = st.current[0] || st.upcoming[0];
  const rest = st.current.length ? st.upcoming : st.upcoming.slice(1);
  return { pick, next: rest.find((l) => !pick || l.lesson !== pick.lesson) };
}

function lockRect(w, data) {
  const day = data.day;
  const st = stateOf(day);
  if (day.dayOverride) {
    line(w, day.relative + " · " + (day.dayOverride.kind === "event" ? "akce" : "volno"), Font.systemFont(11), 0.8);
    line(w, day.dayOverride.title, Font.boldSystemFont(15));
    return;
  }
  const { pick, next } = pickLessons(day, st);
  if (!pick) return line(w, "Dnes už žádná hodina", Font.systemFont(13));
  const when = st.current.length ? "Teď · " + num(pick) + " do " + pick.end : (st.isToday ? "Další · " : day.relative + " · ") + num(pick) + " v " + pick.start;
  line(w, when, Font.systemFont(11), 0.8);
  line(w, title(pick) + (pick.room ? " · " + pick.room : ""), Font.boldSystemFont(15));
  if (next) line(w, "Pak: " + num(next) + " " + title(next) + (next.room ? " " + next.room : ""), Font.systemFont(12), 0.9);
}

function lockInline(w, data) {
  const day = data.day;
  const st = stateOf(day);
  if (day.dayOverride) return line(w, day.relative + ": " + day.dayOverride.title, Font.systemFont(12));
  const { pick } = pickLessons(day, st);
  if (!pick) return line(w, "Dnes už žádná hodina", Font.systemFont(12));
  const tail = st.current.length ? " · do " + pick.end : " · " + pick.start;
  line(w, num(pick) + " " + title(pick) + (pick.room ? " " + pick.room : "") + tail, Font.systemFont(12));
}

function lockCircular(w, data) {
  const day = data.day;
  const st = stateOf(day);
  const { pick } = pickLessons(day, st);
  w.addAccessoryWidgetBackground = true;
  const a = line(w, pick ? num(pick) : "–", Font.boldSystemFont(16));
  a.centerAlignText();
  const b = line(w, pick ? (pick.status === "cancelled" ? "odp." : pick.code) : "", Font.systemFont(11));
  b.centerAlignText();
}

// ------------------------------------------------------- malý widget
// Probíhající nebo další hodina velkým písmem, učebna a odpočet, který
// iOS počítá sám (aktuální i mezi obnovami widgetu).
function smallWidget(w, data) {
  const day = data.day;
  const st = stateOf(day);
  w.setPadding(14, 14, 12, 14);
  w.backgroundColor = col("bg");

  const head = w.addStack();
  head.centerAlignContent();
  const logo = head.addImage(logoImage());
  logo.imageSize = new Size(20, 20);
  head.addSpacer(7);

  const label = (str, color) => {
    const t = head.addText(str.toUpperCase());
    t.font = Font.boldSystemFont(10.5);
    t.textColor = color || col("teal");
    t.lineLimit = 1;
    t.minimumScaleFactor = 0.7;
  };
  const add = (str, font, color, lines) => {
    const t = w.addText(str);
    t.font = font;
    t.textColor = color;
    t.lineLimit = lines || 1;
    t.minimumScaleFactor = 0.6;
    return t;
  };

  if (day.dayOverride) {
    const isEvent = day.dayOverride.kind === "event";
    label(day.relative + " · " + (isEvent ? "akce" : "volno"), isEvent ? col("green") : col("purple"));
    w.addSpacer();
    add(day.dayOverride.title, Font.boldSystemFont(18), col("navy"), 3);
    if (day.dayOverride.room) add(day.dayOverride.room, Font.semiboldSystemFont(13), col("teal"));
    return;
  }

  const { pick, next } = pickLessons(day, st);
  if (!pick) {
    label("Dnes");
    w.addSpacer();
    add("Dnes už žádná hodina", Font.boldSystemFont(16), col("navy"), 2);
    return;
  }
  const isNow = st.current.length > 0;
  label((isNow ? "Teď · " : st.isToday ? "Další · " : day.relative + " · ") + num(pick) + " hodina", isNow ? col("orange") : col("teal"));
  w.addSpacer(8);

  const cancelled = pick.status === "cancelled";
  add(cancelled ? pick.code || "Hodina" : title(pick), Font.heavySystemFont(30), cancelled ? col("red") : col("navy"));
  if (cancelled) add("odpadá", Font.boldSystemFont(14), col("red"));
  else {
    add(pick.room || " ", Font.boldSystemFont(15), pick.status === "roomchanged" ? col("red") : col("teal"));
    const s = sub(pick);
    if (s) add(s, Font.systemFont(12), col("muted"));
  }
  w.addSpacer();

  // Odpočet: do konce probíhající hodiny, nebo do začátku další
  const base = new Date(now.getTime());
  base.setHours(0, 0, 0, 0);
  const at = (t) => new Date(base.getTime() + mins(t) * 60000);
  if (isNow) {
    const done = Math.max(0, Math.min(1, (nowMin - mins(pick.start)) / Math.max(1, mins(pick.end) - mins(pick.start))));
    const img = w.addImage(barImage(130, 5, done));
    img.imageSize = new Size(130, 5);
    w.addSpacer(5);
  }
  const row = w.addStack();
  row.centerAlignContent();
  if (st.isToday) {
    const pre = row.addText(isNow ? "konec za " : "začíná za ");
    pre.font = Font.systemFont(12);
    pre.textColor = col("muted");
    const d = row.addDate(at(isNow ? pick.end : pick.start));
    d.applyTimerStyle();
    d.font = Font.boldSystemFont(12);
    d.textColor = isNow ? col("orange") : col("teal");
    d.lineLimit = 1;
  } else {
    const t = row.addText("začíná v " + pick.start);
    t.font = Font.systemFont(12);
    t.textColor = col("muted");
  }
  if (isNow && next) {
    w.addSpacer(2);
    add("Pak " + num(next) + " " + title(next) + (next.room ? " " + next.room : ""), Font.systemFont(11), col("muted"));
  }
}

// ------------------------------------------------------- jídelna
const DAYS = ["Neděle", "Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota"];
function canteenLabel(iso) {
  if (iso === todayIso) return "Dnes";
  const t = new Date(now.getTime() + 86400000);
  if (iso === t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(t.getDate())) return "Zítra";
  const p = iso.split("-").map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  return DAYS[d.getDay()] + " " + p[2] + ". " + p[1] + ".";
}

// Oběd ve školní jídelně: polévka a jídla na výběr (velký widget 2 dny)
function canteenWidget(w, data, family) {
  const days = (data.canteen || []).slice(0, family === "large" || family === "extraLarge" ? 2 : 1);
  const small = family === "small";
  w.setPadding(small ? 13 : 14, 14, 12, 14);
  w.backgroundColor = col("bg");

  const head = w.addStack();
  head.centerAlignContent();
  head.addImage(logoImage()).imageSize = new Size(20, 20);
  head.addSpacer(7);
  const title = head.addText(days.length ? "OBĚD · " + canteenLabel(days[0].date).toUpperCase() : "JÍDELNA");
  title.font = Font.boldSystemFont(10.5);
  title.textColor = col("orange");
  title.lineLimit = 1;
  w.addSpacer(small ? 6 : 8);

  if (!days.length) {
    addT(w, "Jídelníček zatím není zveřejněný.", Font.systemFont(13), col("muted"), 3);
    w.addSpacer();
    return;
  }

  days.forEach((day, di) => {
    if (di > 0) {
      w.addSpacer(10);
      const h = addT(w, canteenLabel(day.date).toUpperCase(), Font.boldSystemFont(10.5), col("orange"));
      h.lineLimit = 1;
      w.addSpacer(4);
    }
    day.dishes.forEach((d, i) => {
      if (i) w.addSpacer(small ? 4 : 6);
      const soup = d.kind === "soup";
      if (small) {
        // Malý widget: jen názvy, polévka šedě
        addT(w, d.name, soup ? Font.systemFont(11) : Font.semiboldSystemFont(12), soup ? col("muted") : col("text"), soup ? 1 : 2);
        return;
      }
      const row = w.addStack();
      row.topAlignContent();
      const lab = row.addStack();
      lab.size = new Size(58, 0);
      addT(lab, soup ? "Polévka" : d.label, Font.boldSystemFont(10.5), soup ? col("orange") : col("teal"));
      lab.addSpacer();
      row.addSpacer(6);
      addT(row, d.name, Font.semiboldSystemFont(13), col("text"), soup ? 1 : 2);
    });
  });
  w.addSpacer();
}

// ---------------------------------------------------------------- widget
// Obnova nejpozději po 15 minutách, na začátku a konci hodiny dřív (iOS může obnovu o chvíli odložit)
const REFRESH_MIN = 15;
function nextRefresh(day) {
  const st = stateOf(day);
  const marks = [];
  for (const l of st.lessons) {
    if (!st.isToday) break;
    if (mins(l.start) > nowMin) marks.push(mins(l.start));
    if (mins(l.end) > nowMin) marks.push(mins(l.end));
  }
  const next = Math.min(marks.length ? Math.min.apply(null, marks) : Infinity, nowMin + REFRESH_MIN);
  const d = new Date(now.getTime());
  d.setHours(0, 0, 0, 0);
  return new Date(Math.max(d.getTime() + next * 60000 + 30000, now.getTime() + 2 * 60000));
}

const data = await load();
// Kdo má nastavenou skupinu, vidí jen svoje hodiny – štítky S1 / S2 nejsou potřeba
const showGroups = !(data.day && data.day.group);
let family = config.widgetFamily;
// Widget jídelny: v nastavení widgetu (Parameter) napiš „jidelna“
let canteenMode = /j[ií]d/i.test(String(args.widgetParameter || ""));
if (!family) {
  // Náhled v aplikaci: zeptat se, jakou velikost ukázat
  const a = new Alert();
  a.title = "Náhled widgetu";
  ["Rozvrh – velký", "Rozvrh – střední", "Rozvrh – malý", "Jídelna – střední", "Jídelna – malý"].forEach((t) => a.addAction(t));
  const pick = Math.max(0, await a.presentSheet());
  family = ["large", "medium", "small", "medium", "small"][pick];
  canteenMode = pick >= 3;
}
const w = new ListWidget();
w.url = canteenMode ? CANTEEN_OPEN : OPEN;

if (canteenMode && !data.error && family.indexOf("accessory") !== 0) {
  canteenWidget(w, data, family);
} else if (data.error || !data.day) {
  w.setPadding(12, 12, 12, 12);
  w.backgroundColor = col("bg");
  const top = w.addStack();
  top.centerAlignContent();
  top.addImage(logoImage()).imageSize = new Size(20, 20);
  top.addSpacer(6);
  const name = top.addText("WeilHub");
  name.font = Font.boldSystemFont(14);
  name.textColor = col("navy");
  w.addSpacer(6);
  const msg = line(w, data.error || "V nejbližších dnech není výuka.", Font.systemFont(12));
  msg.textColor = col("muted");
  msg.lineLimit = 4;
  w.refreshAfterDate = new Date(now.getTime() + REFRESH_MIN * 60000);
} else if (family === "accessoryRectangular") {
  lockRect(w, data);
} else if (family === "accessoryInline") {
  lockInline(w, data);
} else if (family === "accessoryCircular") {
  lockCircular(w, data);
} else if (family === "small") {
  smallWidget(w, data);
} else {
  listWidget(w, data, family === "extraLarge" ? "large" : family);
}
if (canteenMode) w.refreshAfterDate = new Date(now.getTime() + 30 * 60000);
else if (data.day) w.refreshAfterDate = nextRefresh(data.day);

if (config.runsInWidget) Script.setWidget(w);
else if (family === "small") await w.presentSmall();
else if (family === "medium") await w.presentMedium();
else await w.presentLarge();
Script.complete();
`;

export function widgetScript(baseUrl: string, token: string): string {
  return SCRIPT.replaceAll("__URL__", baseUrl.replace(/\/$/, "")).replace("__KEY__", token);
}

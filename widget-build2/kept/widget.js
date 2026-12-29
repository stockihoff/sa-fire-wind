// Nearest fire: the closest active SA, VIC or NSW incident to where you are, how far and which way, whether the wind at the fire blows it toward you, and the nearest fire to Mildura.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const FEED = "https://cfs-feeds.geohub.sa.gov.au/FL/IMS_Read/SACFS_and_SAMFS_Incidents_and_Incident_Updates/FeatureServer/1/query?where=1%3D1&outFields=*&returnGeometry=false&f=json";
// VicEmergency and NSW RFS incidents near Mildura, copied every 10 minutes by the sa-fire-wind repo.
const REGION = "https://raw.githubusercontent.com/stockihoff/sa-fire-wind/region-data/region.json";
const MAP = "https://stockihoff.github.io/sa-fire-wind/";
const MILDURA = { lat: -34.185, lon: 142.163 };
const LINK_HOSTS = ["www.cfs.sa.gov.au", "data.eso.sa.gov.au", "emergency.vic.gov.au", "www.rfs.nsw.gov.au"];
const OVER = /safe|complete|finish/i;
const LEVELS = { "Emergency Warning": "#E0182D", "Watch and Act": "#FF8A00", "Advice": "#F2C200" };
const S = system({ ground: { light: "#FEC4BE", dark: "#431614" }, well: { light: "#FFABA3", dark: "#572220" }, ink: { light: "#371210", dark: "#FFEDEB" }, gray: { light: "#371210BF", dark: "#FFEDEBB8" }, accent: { light: "#8A0314", dark: "#FFB0A9" }, muted: { light: "#371210B8", dark: "#FFEDEB9E" } });
const TRACK = { light: "#3712102E", dark: "#FFEDEB2E" };
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const compass = d => DIRS[Math.round(((d % 360) + 360) % 360 / 45) % 8];
const rad = Math.PI / 180;
const dist = (a, b) => { const x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const bearing = (a, b) => { const y = Math.sin((b.lon - a.lon) * rad) * Math.cos(b.lat * rad), x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) - Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lon - a.lon) * rad); return (Math.atan2(y, x) / rad + 360) % 360; };
const nice = s => { s = String(s || "").replace(/^[\s,:]+|[\s,:]+$/g, ""); return s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()) : s; };
const km = n => (n < 1 ? "<1" : n >= 1000 ? (n / 1000).toFixed(1) + "K" : Math.round(n)) + " km";
const linkOf = (u, dflt) => { const m = /^https:\/\/([^/]+)\//.exec(u || ""); return m && LINK_HOSTS.includes(m[1]) ? u : dflt || "https://www.cfs.sa.gov.au/incidents"; };
const pointOf = g => { if (!g) return null; if (g.type === "Point") return g.coordinates; if (g.type === "GeometryCollection") return pointOf(g.geometries.find(x => x.type === "Point") || g.geometries[0]); let c = g.coordinates; while (Array.isArray(c?.[0])) c = c[0]; return c; };

// VIC: incidents, plus warnings that lend their level to an incident within 5 km (or stand alone). NSW: details sit in one description string.
function addRegion(g, out) {
  const warns = [];
  for (const f of g.vic?.features || []) {
    const p = f.properties || {}, c = pointOf(f.geometry); if (!c) continue;
    // A Victorian crew at a fire over the border: that state's own feed already has it.
    if (p.feedType === "incident" && /\((nsw|sa)\)/i.test(p.location || "")) continue;
    if (p.feedType === "incident") out["VIC" + p.id] = { id: "VIC" + p.id, when: Date.parse(p.updated) || 0, lat: c[1], lon: c[0], status: p.status || "", level: null, name: nice(String(p.location || "").split(",").pop()) || "Victoria", type: nice(p.category2 || "Incident"), web: "https://emergency.vic.gov.au/respond/" };
    else if (p.feedType === "warning" && LEVELS[p.category1] && p.statewide !== "Y") warns.push({ id: "VICW" + p.id, lat: c[1], lon: c[0], level: p.category1, name: nice(String(p.location || "").split(",")[0]) || "Victoria", type: nice(p.cap?.event || "Warning") });
  }
  for (const w of warns) {
    const near = Object.values(out).find(i => i.id.startsWith("VIC") && dist(i, w) < 5);
    if (near) near.level = near.level || w.level;
    else out[w.id] = { id: w.id, when: 0, lat: w.lat, lon: w.lon, status: "Warning", level: w.level, name: w.name, type: w.type, web: "https://emergency.vic.gov.au/respond/" };
  }
  for (const f of g.nsw?.features || []) {
    const p = f.properties || {}, c = pointOf(f.geometry), k = {}; if (!c) continue;
    String(p.description || "").split(/<br\s*\/?>/i).forEach(x => { const m = x.split(":"); if (m.length > 1) k[m[0].trim().toUpperCase()] = m.slice(1).join(":").trim(); });
    out["NSW" + p.guid] = { id: "NSW" + (p.guid || p.title), when: 0, lat: c[1], lon: c[0], status: k.STATUS || "", level: LEVELS[k["ALERT LEVEL"]] ? k["ALERT LEVEL"] : null,
      name: nice(String(p.title || "").split(",").pop()) || "NSW", type: nice(k.TYPE || "Incident"), web: linkOf(p.link, "https://www.rfs.nsw.gov.au/fire-information/fires-near-me") };
  }
}

// How the wind at the fire carries it, seen from you. Wind direction is where it comes from.
const drift = (st, i) => {
  const w = st.wind; if (!w || !i || w.spd == null) return null;
  const to = (w.dir + 180) % 360, back = (i.dir + 180) % 360, d = Math.abs(((to - back + 540) % 360) - 180);
  return { to, spd: Math.round(w.spd), from: compass(w.dir), rel: w.spd < 3 ? "calm" : d < 45 ? "toward" : d > 135 ? "away" : "across" };
};
const verdict = dr => !dr ? "Wind unknown" : dr.rel === "calm" ? "Wind calm" : dr.rel === "toward" ? "Wind toward you" : dr.rel === "away" ? "Wind away from you" : "Wind across, not at you";

widget = {
  layout: 2,
  initialState: { list: null, wind: null, at: 0, err: "", mil: null },
  refreshMinutes: 15,
  async load(ctx) {
    let here;
    try { here = await location.current({ maxAge: 600 }); } catch (e) { if (!ctx.state.list) throw e; ctx.state.list = null; ctx.state.wind = null; ctx.state.mil = null; ctx.state.err = "location"; return; }
    const [r, rg] = await Promise.all([fetch(FEED), fetch(REGION + "?t=" + Math.floor(ctx.now / 120e3)).catch(() => null)]);
    if (!r.ok) throw new Error("HTTP " + r.status + " for incidents: " + (await r.text()).slice(0, 200));
    const d = await r.json();
    if (!Array.isArray(d.features)) throw new Error("No incident list in the CFS feed");
    const me = { lat: here.latitude, lon: here.longitude }, byId = {};
    for (const f of d.features) {
      const a = f.attributes || {}, lat = +a.lat, lon = +a.long, when = a.updated || a.sent || 0;
      if (!lat || !lon || /metropolitan/i.test(a.authority || "") || (byId[a.ident] && byId[a.ident].when >= when)) continue;
      byId[a.ident] = { id: String(a.ident), when, lat, lon, status: a.inc_status || "", level: LEVELS[a.warn_level] ? a.warn_level : null,
        name: nice(a.inc_name) || nice(String(a.title || "").split(":").pop()) || "Incident", type: nice(a.event || a.sub_cat || "Incident"), web: linkOf(a.web) };
    }
    // VIC and NSW are a bonus: a missing or old copy leaves SA as it is.
    if (rg && rg.ok) { try { const g = await rg.json(); if (ctx.now - (g.at || 0) < 3 * 3600e3) addRegion(g, byId); } catch (e) {} }
    const act = Object.values(byId).filter(i => !OVER.test(i.status));
    const list = act.map(i => ({ ...i, km: dist(me, i), dir: bearing(me, i) })).sort((a, b) => a.km - b.km).slice(0, 40);
    const m = act.map(i => ({ ...i, km: dist(MILDURA, i), dir: bearing(MILDURA, i) })).sort((a, b) => a.km - b.km)[0];
    ctx.state.mil = m && m.km < 300 ? { ...m, id: "mil", mil: true } : { id: "mil", mil: true, none: true, name: "Mildura", web: MAP };
    ctx.state.list = list; ctx.state.at = ctx.now; ctx.state.err = ""; ctx.state.wind = null;
    if (!list[0]) return;
    const w = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + list[0].lat.toFixed(2) + "&longitude=" + list[0].lon.toFixed(2) + "&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&hourly=wind_speed_10m,wind_direction_10m&forecast_hours=7&timeformat=unixtime&wind_speed_unit=kmh");
    if (!w.ok) return;
    const j = await w.json(), c = j.current || {};
    ctx.state.wind = { spd: c.wind_speed_10m, dir: c.wind_direction_10m, gust: c.wind_gusts_10m, hours: (j.hourly?.time || []).map((t, k) => ({ at: t * 1000, spd: j.hourly.wind_speed_10m[k], dir: j.hourly.wind_direction_10m[k] })) };
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  extraWide: ctx => widget.render(ctx),

  render(ctx) {
    const { t, second, round, root } = S, st = ctx.state, f = ctx.family, list = st.list, n = list && list[0];
    const LEFT = { maxWidth: "infinity", frameAlign: "leading" }, tone = dr => dr && dr.rel === "toward" ? S.accent : S.ink;
    const again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "topTrailing" });
    // The motif: a compass around you, the fire on its ring at its bearing, an arrow where the wind carries it.
    const rose = (size, i, dr) => {
      const tiny = size < 50, r = size / 2, dot = tiny ? Math.round(size * 0.26) : Math.round(size * 0.14), rr = r - dot / 2 - (tiny ? 1 : 2), b = (i ? i.dir : 0) * rad;
      const fx = r + rr * Math.sin(b), fy = r - rr * Math.cos(b), L = size * 0.3, to = !tiny && dr && dr.rel !== "calm" ? dr.to * rad : null;
      const ex = to == null ? fx : fx + L * Math.sin(to), ey = to == null ? fy : fy - L * Math.cos(to), h = size * 0.08, ax = to == null ? 0 : to + Math.PI;
      const head = to == null ? [] : [["M", (ex + h * Math.sin(ax - 0.5)) / size, (ey - h * Math.cos(ax - 0.5)) / size], ["L", ex / size, ey / size], ["L", (ex + h * Math.sin(ax + 0.5)) / size, (ey - h * Math.cos(ax + 0.5)) / size]];
      return ZStack({ width: size, height: size, label: i ? "Fire on the compass" : "Compass, no fires" },
        Circle({ stroke: TRACK, lineWidth: 2, width: size - 2, height: size - 2 }),
        tiny ? null : Capsule({ fill: S.muted, width: 3, height: Math.round(size * 0.1), offset: { y: -r + size * 0.05 + 2 } }),
        Circle({ fill: S.ink, width: tiny ? 4 : 8, height: tiny ? 4 : 8 }),
        i && to != null ? draw([["M", fx / size, fy / size], ["L", ex / size, ey / size], ...head], size, size, { stroke: S.accent, lineWidth: 2.5, lineCap: "round", lineJoin: "round" }) : null,
        i ? Circle({ fill: i.level ? LEVELS[i.level] : S.accent, width: dot, height: dot, offset: { x: fx - r, y: fy - r } }) : null);
    };
    const levelTag = (i, font) => i.level ? t(i.level, font, "semibold", { color: i.level === "Emergency Warning" ? "#FFFFFF" : "#1A0A08", background: LEVELS[i.level], cornerRadius: 6, padding: { horizontal: 6 }, fixedSize: true }) : null;
    const where = i => km(i.km) + " " + compass(i.dir);
    // Only the nearest has its wind; the others say their state.
    const how = (i, short) => { if (i.mil) return i.none ? "No fires near" : i.level || i.status || "Active"; if (i !== n) return i.level || i.status || "Active"; const dr = drift(st, i); return short && dr ? ({ toward: "Wind toward you", away: "Wind away", across: "Wind across", calm: "Wind calm" })[dr.rel] : verdict(dr); };
    const count = list ? (list.length === 1 ? "1 active fire" : list.length + " active fires") : "";
    // Every list: the nearest fire, then Mildura's nearest fire, then the rest.
    const all = list && n ? [n, st.mil, ...list.slice(1)].filter(Boolean) : [];

    // No data yet, or no active incidents.
    if (!list || !n) {
      const word = !list ? (st.err === "location" ? "Location off" : "Looking for fires") : "No active fires", line = !list ? "Nearest fire" : "SA, VIC and NSW";
      if (f === "small") return VStack({ ...root, align: "leading", spacing: 4 }, rose(44, null, null), Spacer({ minLength: 0 }), second(line, 13, { lineLimit: 2 }), t(word, 17, "semibold", { lineLimit: 2 }));
      return HStack({ ...root, spacing: 16 }, rose(f === "medium" ? 96 : 120, null, null), VStack({ align: "leading", spacing: 4, ...LEFT }, second(line, 15), t(word, 20, "bold", { lineLimit: 2 })));
    }

    // Small: 1 fire a page, nearest first, Mildura second.
    if (f === "small") {
      const card = i => VStack({ align: "leading", spacing: 0, height: ctx.height - 40 - 32, maxWidth: "infinity" },
        HStack({ spacing: 8, ...LEFT }, rose(34, i.none ? null : i, i === n ? drift(st, i) : null), t(i.none ? "Clear" : km(i.km), 28, "bold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.5, contentTransition: "numericText", accentable: i === n, privacy: !i.mil })),
        second(i.mil ? (i.none ? "Mildura" : compass(i.dir) + " of Mildura · " + i.name) : compass(i.dir) + " · " + i.name, 13, { lineLimit: 2, margin: { top: 4 } }),
        Spacer({ minLength: 0 }),
        t(how(i, true), 13, "semibold", { color: tone(i === n && drift(st, i)) }));
      return List({ ...root, id: "near", spacing: 0 }, Header({ height: 32 }, t("Nearest", 15, "regular", { color: S.gray, maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 })), all.map(card));
    }

    // Rows: a small compass for each fire, its name and state, its distance. Mildura's row measures from Mildura.
    const row = (i, h) => Link(i.web || MAP, HStack({ spacing: 10, height: h, maxWidth: "infinity" },
      rose(32, i.none ? null : i, i === n ? drift(st, i) : null),
      VStack({ align: "leading", spacing: 4, ...LEFT }, t(i.mil ? "Mildura" : i.name, 13, "semibold"),
        HStack({ spacing: 6 }, second(i.mil ? (i.none ? "No fires within 300 km" : i.name + (i.level ? "" : " · " + (i.status || "Active"))) : i === n ? how(i, true) : i.status || "Active", 13, { fixedSize: true, color: i === n ? tone(drift(st, i)) : S.gray }), levelTag(i, 13))),
      VStack({ align: "trailing", spacing: 4 }, t(i.none ? "Clear" : km(i.km), 13, "semibold", { fixedSize: true, privacy: !i.mil }), second(i.none ? "" : compass(i.dir), 13))));
    const rowsOf = (room, header, k) => List({ id: "near", spacing: 0 }, header, all.map(i => row(i, Math.floor((room - 32) / k))));
    const head = (o = {}) => Header({ height: 32, ...o }, t(count, 15, "semibold", { maxWidth: "infinity", frameAlign: "leading", minScale: 0.8 }));
    const corner = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "trailing" });
    if (f === "medium") return ZStack({ ...root, align: "topTrailing" }, rowsOf(ctx.height - 40, head({ padding: { trailing: 32 } }), 2), corner);

    // Large and up: the nearest fire on top, then every active fire.
    const dr = drift(st, n);
    const top = size => HStack({ spacing: 16, align: "center", height: size, ...LEFT },
      Link(MAP, rose(size, n, dr)),
      VStack({ align: "leading", spacing: 2, ...LEFT },
        second("Nearest · " + n.name, 15),
        t(where(n), 28, "bold", { contentTransition: "numericText", accentable: true, privacy: true, minScale: 0.7 }),
        t(verdict(dr), 15, "semibold", { color: tone(dr), margin: { top: 6 } }),
        size >= 96 ? second(dr ? dr.spd + " km/h" + (st.wind.gust ? ", gusts " + Math.round(st.wind.gust) : "") : "No wind data", 15, { margin: { top: 8 } }) : null));
    // The wind at the fire for the next hours: where it carries it.
    const hours = (st.wind?.hours || []).filter(h => h.at > ctx.now - 3600e3).slice(0, 6);
    const clock = ms => new Intl.DateTimeFormat(ctx.units.hours === 12 ? ctx.locale : "en-GB", ctx.units.hours === 12 ? { hour: "numeric", hour12: true, timeZone: ctx.timeZone } : { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(new Date(ms)).replace(" ", "").toLowerCase();
    const strip = VStack({ align: "leading", spacing: 8, ...LEFT },
      t("Wind at the fire", 15, "semibold"),
      hours.length ? HStack({ spacing: 0, maxWidth: "infinity" }, hours.map((h, k) => [k ? Spacer({ minLength: 0 }) : null, VStack({ spacing: 4, width: 44 },
        second(k === 0 ? "Now" : clock(h.at), 13, { fixedSize: true }),
        Icon("arrow-up", { font: 17, weight: "bold", color: S.accent, rotation: (h.dir + 180) % 360, label: "Wind direction" }),
        t(Math.round(h.spd) + "", 13, "semibold", { monospacedDigit: true }))])) : second("No forecast yet", 13));

    if (f === "large") return VStack({ ...root, spacing: 12 }, HStack({ align: "top", ...LEFT }, top(80), again), rowsOf(ctx.height - 40 - 80 - 12, head(), 4));
    if (f === "extraLarge") return VStack({ ...root, spacing: 16 }, HStack({ align: "top", ...LEFT }, top(96), again), strip, rowsOf(ctx.height - 40 - 96 - 16 - 88 - 16, head(), 5));
    // iPad extra large: the nearest fire and its wind at the left, every fire at the right.
    const within = k => list.filter(i => i.km <= k).length, stat = (label, v) => VStack({ align: "leading", spacing: 2, ...LEFT }, second(label, 13), t(v + "", 15, "semibold"));
    const counts = HStack({ spacing: 12, ...LEFT }, stat("Within 50 km", within(50)), stat("Within 100 km", within(100)), stat("Warnings", list.filter(i => i.level).length));
    return HStack({ ...root, spacing: 32, align: "top" }, VStack({ spacing: 16, maxWidth: "infinity", maxHeight: "infinity" }, top(96), strip, Spacer({ minLength: 0 }), counts),
      ZStack({ align: "topTrailing", ...FULL }, rowsOf(ctx.height - 40, head({ padding: { trailing: 32 } }), 5), corner));
  },

  lockScreen: {
    circular: ctx => { const n = ctx.state.list?.[0]; return VStack({ spacing: 0 }, Icon("fire", { font: 17, style: "fill", label: "Nearest fire" }), Text(n ? km(ctx.state.list[0].km).replace(" ", "") : "None", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6, privacy: true })); },
    rectangular: ctx => { const n = ctx.state.list?.[0], dr = drift(ctx.state, n); return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
      Text("Nearest fire", { font: 15, weight: "semibold", lineLimit: 1 }),
      Text(n ? km(n.km) + " " + compass(n.dir) + " · " + n.name : ctx.state.list ? "No active fires" : "Looking", { font: 15, lineLimit: 1, privacy: true }),
      Text(n ? verdict(dr) : "SA, VIC and NSW", { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const n = ctx.state.list?.[0]; return Text(n ? "Fire " + km(n.km) + " " + compass(n.dir) : ctx.state.list ? "No active fires" : "Nearest fire"); },
  },
};

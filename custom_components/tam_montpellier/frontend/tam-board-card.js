/*
 * TaM Montpellier – departure board card.
 *
 * Shipped with the tam_montpellier integration, which declares it as a
 * dashboard resource by itself: nothing to install, no dependency. Pick a
 * stop in the visual editor; the card finds that stop's sensors by itself.
 */

const CARD_VERSION = "1.0.0b2";
const DOMAIN = "tam_montpellier";

// Texts of the card, in French or in English after the user's language.
const TEXTS = {
  fr: {
    noSensor: "Capteur introuvable",
    cutShort: "Terminus partiel",
    clockwise: "Sens horaire",
    anticlockwise: "Sens antihoraire",
    towards: "Direction",
    realtime: "Temps réel",
    estimated: "Estimé",
    scheduled: "Théorique",
    inService: (n) => `${n} rame${n > 1 ? "s" : ""} en service`,
    shortTram: "Rame courte",
    longTram: "Rame longue",
    planned: "prévue",
    number: "n°",
    noDeparture: "Pas de passage prévu",
    soon: "Proche",
    min: "min",
    chooseStop: "Choisissez un arrêt (device) ou un capteur (entity)",
    cannotShow: "Affichage impossible",
    stops: "Arrêts",
    name: "Nom affiché (facultatif)",
    direction: "Direction affichée (facultatif)",
    vehicleSize: "Longueur de rame",
    sizeAuto: "Automatique (lignes avec des rames courtes)",
    sizeAlways: "Toujours",
    sizeNever: "Jamais",
    cardName: "TaM – Afficheur de quai",
    cardDescription: "Prochains passages d'un arrêt (tram ou bus), aux couleurs de la ligne TaM.",
  },
  en: {
    noSensor: "Sensor not found",
    cutShort: "Short run",
    clockwise: "Clockwise",
    anticlockwise: "Anticlockwise",
    towards: "Towards",
    realtime: "Real time",
    estimated: "Estimated",
    scheduled: "Scheduled",
    inService: (n) => `${n} tram${n > 1 ? "s" : ""} in service`,
    shortTram: "Short tram",
    longTram: "Long tram",
    planned: "expected",
    number: "no.",
    noDeparture: "No departure scheduled",
    soon: "Due",
    min: "min",
    chooseStop: "Choose a stop (device) or a sensor (entity)",
    cannotShow: "Cannot display",
    stops: "Stops",
    name: "Displayed name (optional)",
    direction: "Displayed direction (optional)",
    vehicleSize: "Tram length",
    sizeAuto: "Automatic (lines with short trams)",
    sizeAlways: "Always",
    sizeNever: "Never",
    cardName: "TaM – Platform display",
    cardDescription: "Next departures of a stop (tram or bus), in the TaM line colours.",
  },
};

/** Texts in the language of Home Assistant, or of the page before it is known. */
function texts(hass) {
  const language = hass?.locale?.language || hass?.language
    || globalThis.document?.documentElement?.lang || globalThis.navigator?.language || "en";
  return String(language).toLowerCase().startsWith("fr") ? TEXTS.fr : TEXTS.en;
}

const STYLES = `
:host { display: block; }
ha-card { overflow: hidden; }
.board { cursor: pointer; }
.board + .board { border-top: 1px solid var(--divider-color); }
.tam { text-align: left; color: var(--primary-text-color); font-family: var(--ha-font-family-body, inherit); }
.band { position: relative; overflow: hidden; display: flex; align-items: center; gap: 12px; padding: 14px 16px; background: var(--line); color: var(--ink); }
.motif { position: absolute; right: -6px; top: 0; height: 100%; opacity: .22; pointer-events: none; }
.pill { flex: none; width: 40px; height: 40px; border-radius: 50%; background: var(--ink); color: var(--line); display: grid; place-items: center; font-size: 22px; font-weight: 800; }
.pill.long { font-size: 19px; letter-spacing: -.5px; }
.where { min-width: 0; position: relative; }
.stop { font-size: 19px; font-weight: 700; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dir { font-size: 13px; opacity: .9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.loop { display: block; height: 22px; width: auto; margin: 2px 0 -6px; }
.next { display: flex; align-items: center; gap: 16px; padding: 16px 16px 12px; container-type: inline-size; }
.count { flex: none; min-width: 92px; min-height: 52px; display: flex; align-items: baseline; gap: 4px; color: var(--accent); }
.count b { font-size: 52px; line-height: 1; font-weight: 800; font-variant-numeric: tabular-nums; }
.count span { font-size: 17px; font-weight: 700; }
.count.soon { align-items: center; font-size: 30px; font-weight: 800; animation: tam-blink 1.2s ease-in-out infinite; }
.info { min-width: 0; }
.dest { font-size: 18px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 4px; font-size: 12.5px; color: var(--secondary-text-color); }
.src { display: inline-flex; align-items: center; gap: 6px; }
.src.live i { width: 8px; height: 8px; border-radius: 50%; background: #2EAD4B; box-shadow: 0 0 0 0 rgba(46,173,75,.6); animation: tam-pulse 2s infinite; }
.src.sched, .src.est { padding: 1px 7px; border-radius: 99px; border: 1px solid var(--divider-color); }
.late { color: #D9480F; font-weight: 700; }
.fleet::before { content: "·"; margin-right: 8px; }
/* Too narrow to follow the source on the same line: a line of its own. */
@container (max-width: 399px) { .fleet { flex-basis: 100%; } .fleet::before { display: none; } }
.none { padding: 20px 16px; color: var(--secondary-text-color); font-size: 15px; }
.chips { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; padding: 0 16px 16px; }
.chip { border-radius: 10px; padding: 7px 10px; background: color-mix(in srgb, var(--line) 12%, transparent); border-left: 3px solid var(--line); min-width: 0; }
.chip b { display: block; font-size: 18px; font-weight: 800; font-variant-numeric: tabular-nums; }
.chip b small { font-size: 11px; font-weight: 700; margin-left: 2px; }
.chip span { display: block; font-size: 11.5px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chip.sched { border-left-style: dashed; }
.cut { color: var(--warning-color, #db8000); font-weight: 700; }
.meta .cut { margin-right: 8px; }
/* Tram length: grey, in italics when expected rather than confirmed. */
.size { color: var(--secondary-text-color); }
.size.planned { font-style: italic; }
.meta .size::before { content: "·"; margin-right: 8px; }
.chip span.size { font-size: 11px; letter-spacing: -.1px; text-overflow: clip; }
.alert { display: flex; gap: 10px; align-items: flex-start; margin: 0 12px 12px; padding: 10px 12px; border-radius: 10px; background: color-mix(in srgb, #E8590C 13%, var(--card-background-color, #fff)); color: var(--primary-text-color); font-size: 13px; line-height: 1.35; }
.alert ha-icon { --mdc-icon-size: 20px; color: #E8590C; flex: none; }
@keyframes tam-pulse { 0% { box-shadow: 0 0 0 0 rgba(46,173,75,.55); } 70% { box-shadow: 0 0 0 7px rgba(46,173,75,0); } 100% { box-shadow: 0 0 0 0 rgba(46,173,75,0); } }
@keyframes tam-blink { 50% { opacity: .45; } }
`;

/**
 * Role of one of the integration's entities: "minutes", "alert" or "fleet".
 *
 * Told by its translation key, which names do not change. Older Home
 * Assistant versions do not give it: the attributes tell the role then.
 */
function entityRole(hass, entry) {
  const key = entry.translation_key;
  if (key !== undefined) {
    return { minutes_to_next_departure: "minutes", alert_message: "alert", vehicles_in_service: "fleet" }[key];
  }
  const attributes = hass.states[entry.entity_id]?.attributes || {};
  if (Array.isArray(attributes.vehicles)) return "fleet";
  if ("departures" in attributes) return "minutes";
  if ("alert_count" in attributes) return "alert";
  return undefined;
}

/**
 * Sensors of a monitored stop, found through its device, and the sensors
 * counting the trams of each line, by line name.
 */
function stopEntities(hass, deviceId) {
  const result = { minutes: undefined, alert: undefined, fleet: {} };
  for (const entry of Object.values(hass.entities || {})) {
    if (entry.platform !== DOMAIN) continue;
    const state = hass.states[entry.entity_id];
    if (!state) continue;
    const role = entityRole(hass, entry);
    if (role === "fleet") {
      result.fleet[String(state.attributes.line)] = entry.entity_id;
      continue;
    }
    if (!deviceId || entry.device_id !== deviceId) continue;
    if (role === "minutes") result.minutes = entry.entity_id;
    else if (role === "alert") result.alert = entry.entity_id;
  }
  return result;
}

/** Devices of the monitored stops, the lines being devices too. */
function stopDevices(hass) {
  const ids = new Set(
    Object.values(hass.entities || {})
      .filter((entry) => entry.platform === DOMAIN && entry.device_id
        && hass.states[entry.entity_id] && entityRole(hass, entry) === "minutes")
      .map((entry) => entry.device_id),
  );
  return [...ids].map((id) => hass.devices?.[id]).filter(Boolean);
}

/**
 * Stop and direction of the minutes sensor.
 *
 * Given as attributes since version 1.0; before, read from the name of the
 * sensor, "Comédie → Mosson (Tram 1) Minutes avant le prochain passage",
 * which a renamed device changes.
 */
function stopTitle(attributes) {
  if (attributes.stop_name !== undefined) {
    return [attributes.stop_name, attributes.direction || ''];
  }
  const title = (attributes.friendly_name || '').split(/ \((?:Tram|Bus) /)[0];
  return title.includes(' → ') ? title.split(' → ') : [title, ''];
}

// ---------------------------------------------------------------------------
// Line motifs, drawn as a watermark in the band, after each line's livery:
// T1 swallows and T2 flowers (Garouste & Bonetti), T3 sea creatures and T4
// Louis XIV sun with acanthus (Christian Lacroix), T5 leafy vine ("Feuille de
// vie", Barthélémy Toguo). `ink` draws the shapes; `bg`, the band colour,
// cuts details out of them.

const fmt = (v) => v.toFixed(1);
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;

/** Curve whose curvature (degrees per unit) follows k(t), width w(t). */
function sweep(x, y, angle, len, k, w, n = 60) {
  const pts = [];
  let a = angle * DEG;
  const ds = len / n;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([x, y, a, w(t)]);
    a += k(t) * DEG * ds;
    x += Math.cos(a) * ds;
    y += Math.sin(a) * ds;
  }
  return pts;
}

/** Outline of a swept curve, with distinct widths on each side. */
function ribbon(pts, left = (t, w) => w / 2, right = left) {
  const n = pts.length - 1;
  const side = (s, fn) => pts.map(([x, y, a, w], i) => {
    const d = s * fn(i / n, w);
    return `${fmt(x - Math.sin(a) * d)} ${fmt(y + Math.cos(a) * d)}`;
  });
  return `M${side(1, left).join('L')}L${side(-1, right).reverse().join('L')}Z`;
}

const path = (pts) => `<path d="${ribbon(pts)}"/>`;

/** Centre line of part of a swept curve. */
function spine(pts, from, to) {
  const n = pts.length - 1;
  return `M${pts.slice(Math.round(from * n), Math.round(to * n) + 1).map(([x, y]) => `${fmt(x)} ${fmt(y)}`).join('L')}`;
}

const SWALLOW = 'M44 0C38-5 28-7 17-6C8-19-8-36-32-44C-20-28-11-15-6-6L-46-20L-17 0L-46 20L-6 6C-11 15-20 28-32 44C-8 36 8 19 17 6C28 7 38 5 44 0Z';
const FISH = 'M-20 0C-10-12 12-12 20 0C12 12-10 12-20 0ZM-20 0L-32-11L-28 0L-32 11ZM12-2.5a2.2 2.2 0 1 0 .1 0Z';

function starPath(outer, inner) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (-90 + 36 * i) * DEG, r = i % 2 ? inner : outer;
    d += `${i ? 'L' : 'M'}${fmt(r * Math.cos(a))} ${fmt(r * Math.sin(a))}`;
  }
  return `${d}Z`;
}

function swallows(ink) {
  const bird = (t) => `<path d="${SWALLOW}" transform="${t}"/>`;
  return `<g fill="${ink}">${bird('translate(40 34) rotate(-14) scale(.42)')}${bird('translate(96 20) scale(-.3 .3) rotate(-10)')}${bird('translate(120 58) rotate(-24) scale(.24)')}${bird('translate(76 62) scale(-.2 .2) rotate(-18)')}</g>`;
}

function flowers(ink, bg) {
  const petals = [0, 72, 144, 216, 288].map((r) => `<ellipse rx="12.5" ry="14" cy="-16" transform="rotate(${r})"/>`).join('');
  const flower = (t) => `<g transform="${t}">${petals}<circle r="9" fill="${bg}"/></g>`;
  return `<g fill="${ink}">${flower('translate(94 40) rotate(-8)')}${flower('translate(34 22) scale(.45) rotate(20)')}${flower('translate(52 62) scale(.3) rotate(40)')}</g>`;
}

function sea(ink) {
  return `<g fill="${ink}" fill-rule="evenodd"><path d="${FISH}" transform="translate(52 30) rotate(-10) scale(.85)"/><path d="${FISH}" transform="translate(96 60) scale(-.5 .5)"/><path d="${starPath(18, 7)}" stroke="${ink}" stroke-width="5" stroke-linejoin="round" transform="translate(124 26) rotate(12)"/><circle cx="76" cy="17" r="2.6"/><circle cx="83" cy="9" r="1.8"/></g>`;
}

function sun(ink, bg) {
  const out = [];
  const X = 75, Y = 39;
  // Acanthus leaf: smooth inside its curl, the outside cut into lobes.
  const leaf = (x, y, a, len, W, k, lobes = 3) => {
    const pts = sweep(x, y, a, len, k, () => 0, 80);
    const env = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t)), 0.7);
    const lobed = (t) => W * env(t) * (0.45 + 0.55 * Math.pow((t * lobes + 0.15) % 1, 1.6));
    const smooth = (t) => W * 0.32 * env(t) + 0.3;
    return `<path d="${k(0.5) > 0 ? ribbon(pts, lobed, smooth) : ribbon(pts, smooth, lobed)}"/>`;
  };
  // Rays, straight and flaming in turn, around the disc.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * Math.PI, b = a + Math.PI / 16, w = 0.16;
    const at = (r, t) => `${fmt(X + r * Math.cos(t))} ${fmt(Y + r * Math.sin(t))}`;
    out.push(`<path d="M${at(10, a - w)}L${at(19, a)}L${at(10, a + w)}Z"/>`);
    out.push(path(sweep(X + 9.5 * Math.cos(b), Y + 9.5 * Math.sin(b), b / DEG, 9, (t) => 28 * Math.sin(2 * Math.PI * t), (t) => lerp(2.2, 0.3, t), 24)));
  }
  out.push(`<circle cx="${X}" cy="${Y}" r="9"/><circle cx="${X}" cy="${Y}" r="6.4" fill="none" stroke="${bg}" stroke-width="0.9"/>`);
  // Beaded medallion, crown and pendant.
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * 2 * Math.PI;
    out.push(`<circle cx="${fmt(X + 23 * Math.cos(a))}" cy="${fmt(Y + 23 * Math.sin(a))}" r="${i % 2 ? 0.9 : 1.4}"/>`);
  }
  out.push(`<path d="M${X - 8} 13.5H${X + 8}L${X + 9.5} 6.5L${X + 4.5} 10L${X} 4.5L${X - 4.5} 10L${X - 9.5} 6.5Z"/>`,
    `<circle cx="${X}" cy="4" r="1.3"/><circle cx="${X - 9.5}" cy="6" r="1.1"/><circle cx="${X + 9.5}" cy="6" r="1.1"/>`,
    `<circle cx="${X}" cy="65.5" r="1.3"/><path d="M${X} 68C${X + 4} 72 ${X + 3} 76 ${X} 77.5C${X - 3} 76 ${X - 4} 72 ${X} 68Z"/>`);
  // Acanthus rinceau on each side, rising into a volute.
  const side = [];
  const main = sweep(92, 56, 12, 96, (t) => -(1.2 + 15 * Math.pow(t, 2.6)), (t) => 1 + 2.4 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1)), 0.6), 100);
  side.push(path(main));
  const [ax, ay, aa] = main[30];
  side.push(path(sweep(ax, ay, aa / DEG + 30, 36, (t) => 1 + 24 * Math.pow(t, 2.2), (t) => lerp(2, 0.9, t), 60)));
  side.push(leaf(ax, ay, aa / DEG - 70, 20, 7, (t) => 4 + 16 * t * t, 3.5));
  const [bx, by, ba] = main[64];
  side.push(leaf(bx, by, ba / DEG + 80, 15, 5.5, (t) => 4 + 16 * t * t));
  side.push(leaf(96, 26, -35, 22, 6.5, (t) => 3 + 14 * t * t, 3.5));
  out.push(side.join(''), `<g transform="translate(150 0) scale(-1 1)">${side.join('')}</g>`);
  return `<g fill="${ink}">${out.join('')}</g>`;
}

function vine(ink, bg) {
  const out = [];
  const N = 130;
  const vein = (pts, from, to) => `<path d="${spine(pts, from, to)}" stroke="${bg}" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
  const coil = (x, y, a, len, dir, w0) => path(sweep(x, y, a, len, (u) => dir * (0.5 + 34 * Math.pow(u, 2.2)), (u) => lerp(w0, 0.8, u), 80));
  // Stem waving across the band, ending in a tendril.
  const stem = sweep(-2, 60, -32, N, (t) => 1.1 * Math.sin(2 * Math.PI * (1.1 * t + 0.02)), (t) => lerp(2.6, 1.4, t), N);
  out.push(path(stem));
  const [ex, ey, ea] = stem[N];
  out.push(coil(ex, ey, ea / DEG, 44, -1, 1.4));
  // Leaves on alternate sides, some melting into a coiling tendril:
  // [position, side, petiole, length, width, tendril, curl].
  for (const [t, s, pet, len, W, tail, curl] of [
    [0.14, -1, 4, 20, 8, 0, 0], [0.3, 1, 3, 20, 8, 22, 34], [0.47, -1, 3, 27, 11, 36, 36],
    [0.64, 1, 3, 19, 8, 0, 0], [0.76, -1, 3, 20, 8, 24, 34], [0.88, 1, 3, 17, 7, 0, 0],
  ]) {
    const [x, y, a] = stem[Math.round(t * N)];
    const total = pet + len + tail, L0 = pet / total, L1 = (pet + len) / total, bend = s * 0.5;
    const leaf = sweep(x, y, a / DEG + s * 50, total,
      (u) => (u < L1 ? bend : bend - s * curl * Math.pow((u - L1) / (1 - L1), 2)),
      (u) => (u < L0 ? 1.6 : u < L1 ? 1.4 + W * Math.pow(Math.sin(Math.PI * (u - L0) / (L1 - L0)), 0.9) : lerp(1.4, 0.8, (u - L1) / (1 - L1))),
      Math.max(60, Math.round(total)));
    out.push(path(leaf), vein(leaf, L0 + 0.03, L1 - 0.03));
  }
  for (const [t, s, len] of [[0.22, -1, 26], [0.56, -1, 24], [0.71, 1, 24]]) {
    const [x, y, a] = stem[Math.round(t * N)];
    out.push(coil(x, y, a / DEG + s * 38, len, s, 1.2));
  }
  return `<g fill="${ink}">${out.join('')}</g>`;
}

const MOTIFS = { '1': swallows, '2': flowers, '3': sea, '4': sun, '5': vine };
const motifCache = new Map();

/** Watermark of a line, drawn in `ink` over its `bg` colour. */
function lineMotif(line, ink, bg) {
  line = line.replace(/[a-z]$/, ''); // "4a" and "4b" are the two ways of line 4.
  if (!MOTIFS[line]) return '';
  const key = `${line}|${ink}|${bg}`;
  if (!motifCache.has(key)) {
    motifCache.set(key, `<svg class="motif" viewBox="0 0 150 80" aria-hidden="true">${MOTIFS[line](ink, bg)}</svg>`);
  }
  return motifCache.get(key);
}

/**
 * Way round of a circular line, drawn like a line map: a track with an arrow
 * on each side and the terminus at the bottom left.
 */
function loopIcon(clockwise, ink, bg, t = TEXTS.fr) {
  const arrow = (x, y, angle) =>
    `<path d="M3.9 0L-2.85 3.9V-3.9Z" fill="${ink}" transform="translate(${x} ${y}) rotate(${angle})"/>`;
  const label = clockwise ? t.clockwise : t.anticlockwise;
  return `<svg class="loop" viewBox="0 0 40 24" role="img" aria-label="${label}"><title>${label}</title>
    <rect x="2" y="3" width="36" height="18" rx="9" fill="none" stroke="${ink}" stroke-width="2.4"/>
    ${arrow(21, 3, clockwise ? 0 : 180)}${arrow(19, 21, clockwise ? 180 : 0)}
    <circle cx="10" cy="21" r="2.6" fill="${bg}" stroke="${ink}" stroke-width="1.6"/></svg>`;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Line colours go into style and SVG attributes: only "#RRGGBB" is let through.
const hexColor = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c) ? c : fallback);

function render(entity, states, hass, variables, alertEntity, fleetEntity) {
  const t = texts(hass);
  const e = entity;
  if (!e) return `<div class="tam empty">${t.noSensor}</div>`;
  const a = e.attributes;
  const color = hexColor(a.line_color, '#005CA9');
  const ink = hexColor(a.line_text_color, '#FFFFFF');
  const line = String(a.line || '?');
  // Line colors used as text are adjusted to stay readable on the card:
  // light ones (T3 lime) darkened on light themes, dark ones (T1 blue, T4
  // brown, T5 green) lightened on dark themes.
  const rgb = (color.match(/[0-9a-f]{2}/gi) || ['00', '00', '00']).map((h) => parseInt(h, 16) / 255);
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const darkTheme = Boolean(hass.themes && hass.themes.darkMode);
  let accent = color;
  if (!darkTheme && luminance > 0.62) accent = `color-mix(in srgb, ${color} 62%, #000)`;
  if (darkTheme && luminance < 0.4) accent = `color-mix(in srgb, ${color} 55%, #fff)`;
  const [stopName, direction] = stopTitle(a);
  const stop = variables.stop_name || stopName;
  const towards = variables.direction || direction;
  const deps = Array.isArray(a.departures) ? a.departures : [];

  const motif = lineMotif(line, ink, color);
  // Circular lines show their way round instead of a destination.
  const way = typeof a.clockwise === 'boolean' && !variables.direction
    ? loopIcon(a.clockwise, ink, color, t)
    : `<div class="dir">${t.towards} ${esc(towards)}</div>`;

  const sources = {
    realtime: `<span class="src live"><i></i>${t.realtime}</span>`,
    estimated: `<span class="src est">${t.estimated}</span>`,
    scheduled: `<span class="src sched">${t.scheduled}</span>`,
  };
  const delay = (d) => (d.delay >= 2 ? `<span class="late">+${d.delay} min</span>` : '');
  const trams = fleetEntity ? Number(states[fleetEntity]?.state) : NaN;
  const fleet = trams > 0
    ? `<span class="fleet">${t.inService(trams)}</span>`
    : '';

  // Tram lengths are shown where short and long trams run ("auto"): on the
  // other lines all trams are long, saying so would only add noise.
  const sizeMode = variables.vehicle_size || 'auto';
  const shortOnLine = fleetEntity ? Number(states[fleetEntity]?.attributes?.short_vehicles) > 0 : false;
  const showSize = sizeMode === 'always'
    || (sizeMode === 'auto' && (shortOnLine || deps.some((d) => d.vehicle_size === 'short')));
  const size = (d, chip) => {
    if (!showSize || !['short', 'long'].includes(d.vehicle_size)) return '';
    const label = d.vehicle_size === 'short' ? t.shortTram : t.longTram;
    const planned = !d.vehicle_confirmed;
    const title = d.vehicle_model ? ` title="${esc(d.vehicle_model)} ${t.number} ${esc(d.vehicle)}"` : '';
    // No room for "prévue" in a chip: the italics tell it.
    return `<span class="size${planned ? ' planned' : ''}"${title}>${label}${planned && !chip ? ` ${t.planned}` : ''}</span>`;
  };

  let next;
  const first = deps[0];
  if (!first || e.state === 'unknown' || e.state === 'unavailable') {
    next = `<div class="none">${t.noDeparture}</div>`;
  } else {
    const minutes = Number(e.state);
    const count = minutes < 1
      ? `<div class="count soon">${t.soon}</div>`
      : `<div class="count"><b>${minutes}</b><span>${t.min}</span></div>`;
    next = `<div class="next">${count}<div class="info">
        <div class="dest">${esc(first.destination)}</div>
        <div class="meta">${first.cut_short ? `<span class="cut">${t.cutShort}</span>` : ''}${sources[first.source] || ''}${delay(first)}${size(first, false)}${fleet}</div>
      </div></div>`;
  }

  const chips = deps.slice(1, 5).map((d) => `<div class="chip${d.source === 'scheduled' ? ' sched' : ''}">
      <b>${d.minutes < 1 ? t.soon : `${d.minutes}<small>${t.min}</small>`}</b>
      <span${d.cut_short ? ` class="cut" title="${t.cutShort}"` : ''}>${d.cut_short ? '⚠\u2009' : ''}${esc(d.destination)}</span>${size(d, true)}</div>`).join('');

  const alertState = alertEntity ? states[alertEntity] : undefined;
  const alertCount = alertState ? Number(alertState.attributes.alert_count || 0) : 0;
  const alert = alertCount > 0
    ? `<div class="alert"><ha-icon icon="mdi:alert"></ha-icon><span>${esc(alertState.attributes.full_message || alertState.state)}</span></div>`
    : '';

  return `<div class="tam" style="--line:${color};--ink:${ink};--accent:${accent}">
    <div class="band">${motif}
      <div class="pill${line.length > 1 ? ' long' : ''}">${esc(line)}</div>
      <div class="where"><div class="stop">${esc(stop)}</div>${way}</div>
    </div>
    ${next}
    ${chips ? `<div class="chips">${chips}</div>` : ''}
    ${alert}
  </div>`;

}

/** Stop devices shown by a card: "devices", or the single "device" or "entity". */
function configDevices(config, hass) {
  if (Array.isArray(config.devices) && config.devices.length) return config.devices;
  return [config.device || hass.entities?.[config.entity]?.device_id];
}

/**
 * Entities of each stop shown by a card. The explicit "entity" and
 * "alert_entity" of a single-stop card take precedence over those found.
 */
function stopBlocks(hass, config) {
  const devices = configDevices(config, hass);
  const single = devices.length === 1;
  return devices.map((deviceId) => {
    const found = stopEntities(hass, deviceId);
    const minutes = (single && config.entity) || found.minutes;
    const alert = (single && config.alert_entity) || found.alert;
    const entity = minutes ? hass.states[minutes] : undefined;
    const fleet = entity ? found.fleet[String(entity.attributes.line)] : undefined;
    return { minutes, alert, fleet, entity };
  });
}

/** HTML of a card: one board per stop, the overrides only for a single one. */
function renderCard(blocks, hass, config) {
  const single = blocks.length === 1;
  const variables = {
    stop_name: single ? config.name : undefined,
    direction: single ? config.direction : undefined,
    vehicle_size: config.vehicle_size,
  };
  return blocks.map((block) => `<div class="board" data-entity="${esc(block.minutes || '')}">${
    render(block.entity, hass.states, hass, variables, block.alert, block.fleet)}</div>`).join("");
}

class TamBoardCard extends HTMLElement {
  setConfig(config) {
    if (!config.device && !config.entity && !(Array.isArray(config.devices) && config.devices.length)) {
      throw new Error(texts(this._hass).chooseStop);
    }
    this._config = config;
    this._signature = undefined;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    try {
      const blocks = stopBlocks(hass, this._config);
      const signature = [
        ...blocks.flatMap((block) => [
          block.entity?.last_updated,
          block.alert ? hass.states[block.alert]?.last_updated : undefined,
          block.fleet ? hass.states[block.fleet]?.state : undefined,
        ]),
        hass.themes?.darkMode,
      ].join("|");
      if (signature === this._signature) return;
      this._signature = signature;
      this._blocks = blocks.length;
      this._card().innerHTML = renderCard(blocks, hass, this._config);
    } catch (err) {
      // Thrown from here, Home Assistant would swap the card for "Erreur de
      // configuration" for good: show the error and retry at the next update.
      console.error("tam-board-card", err);
      this._signature = undefined;
      this._card().innerHTML = `<div class="none">${texts(hass).cannotShow} : ${esc(err?.message)}</div>`;
    }
  }

  /** The card's ha-card, created at the first render. */
  _card() {
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `<style>${STYLES}</style><ha-card></ha-card>`;
      // A click on a board opens the details of its stop.
      this.shadowRoot.querySelector("ha-card").addEventListener("click", (ev) => {
        const entityId = ev.target.closest?.(".board")?.dataset.entity;
        if (!entityId) return;
        this.dispatchEvent(new CustomEvent("hass-more-info", {
          bubbles: true, composed: true, detail: { entityId },
        }));
      });
    }
    return this.shadowRoot.querySelector("ha-card");
  }

  getCardSize() { return 4 * (this._blocks || 1); }

  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  static getConfigElement() { return document.createElement("tam-board-card-editor"); }

  static getStubConfig(hass) {
    const device = stopDevices(hass)[0];
    return device ? { device: device.id } : { device: "" };
  }
}

class TamBoardCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (schema) => {
        const t = texts(this._hass);
        return { devices: t.stops, name: t.name, direction: t.direction, vehicle_size: t.vehicleSize }[schema.name];
      };
      this._form.addEventListener("value-changed", (ev) => {
        this.dispatchEvent(new CustomEvent("config-changed", {
          bubbles: true, composed: true, detail: { config: editedConfig(this._config, ev.detail.value) },
        }));
      });
      this.appendChild(this._form);
    }
    const t = texts(this._hass);
    const devices = configDevices(this._config, this._hass).filter(Boolean);
    this._form.hass = this._hass;
    this._form.data = { vehicle_size: "auto", ...this._config, devices };
    this._form.schema = [
      // Stops have a disruption binary sensor, lines do not.
      { name: "devices", required: true, selector: { device: { multiple: true, integration: DOMAIN, entity: { domain: "binary_sensor" } } } },
      // The displayed name and direction only make sense for a single stop.
      ...(devices.length > 1 ? [] : [
        { name: "name", selector: { text: {} } },
        { name: "direction", selector: { text: {} } },
      ]),
      { name: "vehicle_size", selector: { select: { mode: "dropdown", options: [
        { value: "auto", label: t.sizeAuto },
        { value: "always", label: t.sizeAlways },
        { value: "never", label: t.sizeNever },
      ] } } },
    ];
  }
}

/**
 * Card configuration after an edit: a single stop is kept as "device", as
 * before several stops could be shown, so that older versions still read it.
 */
function editedConfig(config, value) {
  const edited = { ...config, ...value };
  const devices = (edited.devices || []).filter(Boolean);
  delete edited.devices;
  delete edited.device;
  if (devices.length > 1) {
    edited.devices = devices;
    delete edited.name;
    delete edited.direction;
    delete edited.entity;
    delete edited.alert_entity;
  } else {
    edited.device = devices[0] || "";
  }
  for (const key of ["name", "direction"]) if (!edited[key]) delete edited[key];
  if (edited.vehicle_size === "auto") delete edited.vehicle_size;
  return edited;
}

/**
 * Defines a custom element, again if Home Assistant has lost it.
 *
 * When dashboard resources are set in YAML, the integration loads this file
 * as an extra module, which may run before the frontend replaces
 * `customElements` with its scoped registry polyfill: Home Assistant then no
 * longer finds the element, and the card shows "Erreur de configuration"
 * until the page is reloaded (home-assistant/frontend#53890). The element is
 * defined again in the new registry once Home Assistant has defined its own,
 * which it does after the swap; error cards then rebuild by themselves.
 */
function define(name, ctor) {
  const registry = customElements;
  registry.define(name, ctor);
  const heal = () => {
    if (customElements.get(name)) return;
    try {
      customElements.define(name, ctor);
      console.info(`TAM-BOARD-CARD: ${name} defined again after the registry swap (home-assistant/frontend#53890)`);
    } catch (err) {
      console.warn(`TAM-BOARD-CARD: could not define ${name} again`, err);
    }
  };
  registry.whenDefined("home-assistant").then(heal);
  setTimeout(heal, 5000);
}

if (!customElements.get("tam-board-card")) {
  define("tam-board-card", TamBoardCard);
  define("tam-board-card-editor", TamBoardCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "tam-board-card",
    name: texts().cardName,
    description: texts().cardDescription,
    preview: true,
    documentationURL: "https://github.com/3615nulsi/ha-tam-montpellier",
  });
  console.info(`%c TAM-BOARD-CARD %c ${CARD_VERSION} `, "color:#fff;background:#005CA9;font-weight:700", "color:#005CA9");
}

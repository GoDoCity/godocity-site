/**
 * src/lib/newsletterLayout.js — validate the GoDoDaytona newsletter layout.
 *
 * Editors set the edition's section order, on/off switches and per-weekday
 * overrides in Sveltia ("Newsletter Layout", content/newsletter-layout/
 * daytona.json). src/pages/daytona/newsletter-sections.json.ts runs that file
 * through normalizeLayout() and publishes the result; the newsletter builder
 * (godoevents-site, scripts/build-newsletter.ts → src/lib/newsletter/
 * sections.ts) reads it each morning.
 *
 * Never throws. Anything missing or malformed falls back to a safe default
 * and is listed in `warnings`, so a slip in the CMS can't stop an edition or
 * empty it:
 *   - header always runs first and footer (unsubscribe link) last;
 *   - a layout with no section switched on → the default layout;
 *   - a weekday override that is off, empty or has nothing switched on is
 *     dropped (that day uses the main layout);
 *   - the weather (greeting + forecast) can't be switched off here.
 *
 * Plain JS (no build step) so tests/newsletter-layout.test.mjs runs on Node.
 */

/** Editor-movable sections, in the default top-to-bottom order. */
export const MOVABLE_SECTIONS = ["lead", "events", "sponsor", "around-town", "vibe-check", "trivia", "wrap"];

/** Sub-blocks an editor may switch off. Weather is deliberately not one of them. */
export const OPTION_KEYS = ["presentingSponsor", "picks", "whosPlaying", "poll", "pulse"];

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export const DEFAULT_LAYOUT = Object.freeze({
  sections: MOVABLE_SECTIONS.map((id) => ({ id, enabled: true })),
  options: Object.fromEntries(OPTION_KEYS.map((k) => [k, true])),
});

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** One list row → section id. Sveltia rows are { section, enabled }; { id } and bare strings are accepted too. */
const rowId = (row) => (typeof row === "string" ? row : isObj(row) ? row.section ?? row.id : undefined);

/**
 * A section list → [{id, enabled}] for every movable section: the editor's
 * order first, then any section they left out, switched off. Returns null
 * when the list is unusable (not a list, or nothing switched on).
 */
function parseSections(raw, where, warnings) {
  if (!Array.isArray(raw) || raw.length === 0) {
    warnings.push(`${where}: no sections listed`);
    return null;
  }
  const seen = new Set();
  const out = [];
  for (const row of raw) {
    const id = rowId(row);
    if (id === "header" || id === "footer") continue; // pinned; nothing to do
    if (!MOVABLE_SECTIONS.includes(id)) {
      warnings.push(`${where}: unknown section "${String(id)}" ignored`);
      continue;
    }
    if (seen.has(id)) {
      warnings.push(`${where}: "${id}" listed twice; the first one is used`);
      continue;
    }
    seen.add(id);
    out.push({ id, enabled: !(isObj(row) && row.enabled === false) });
  }
  if (!out.some((s) => s.enabled)) {
    warnings.push(`${where}: no section is switched on`);
    return null;
  }
  for (const id of MOVABLE_SECTIONS) if (!seen.has(id)) out.push({ id, enabled: false });
  return out;
}

/** Main options: booleans only; anything else keeps the default (on). */
function parseOptions(raw, warnings) {
  const out = { ...DEFAULT_LAYOUT.options };
  if (raw === undefined || raw === null) return out;
  if (!isObj(raw)) {
    warnings.push(`options: not an object; all on`);
    return out;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (k === "weather") {
      if (v === false) warnings.push(`options: the weather can't be switched off here; kept on`);
      continue;
    }
    if (!OPTION_KEYS.includes(k)) continue;
    if (typeof v === "boolean") out[k] = v;
    else warnings.push(`options: "${k}" must be on or off; kept on`);
  }
  return out;
}

/** A weekday's options: "default" (or blank) inherits, "on"/"off" (or a boolean) overrides. */
function parseDayOptions(raw, where, warnings) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!OPTION_KEYS.includes(k)) continue;
    if (v === "on" || v === true) out[k] = true;
    else if (v === "off" || v === false) out[k] = false;
    else if (v !== "default" && v !== "" && v != null) warnings.push(`${where}: "${k}" must be default, on or off; default used`);
  }
  return out;
}

/**
 * Sveltia's layout file → the feed the newsletter builder reads:
 * { sections: [{id, enabled}] with header first and footer last,
 *   options: { …, weather: true }, days: { thu: { sections?, options? } },
 *   warnings: string[] }.
 */
export function normalizeLayout(raw) {
  const warnings = [];
  const file = isObj(raw) ? raw : {};
  if (!isObj(raw)) warnings.push("layout file missing or unreadable; default layout");

  let middle = parseSections(file.sections, "sections", warnings);
  if (!middle) {
    warnings.push("sections: default order used");
    middle = DEFAULT_LAYOUT.sections.map((s) => ({ ...s }));
  }
  const options = parseOptions(file.options, warnings);

  const days = {};
  if (isObj(file.days)) {
    for (const [day, o] of Object.entries(file.days)) {
      if (!WEEKDAYS.includes(day)) {
        if (!day.startsWith("_")) warnings.push(`days: "${day}" is not a weekday; ignored`);
        continue;
      }
      if (!isObj(o) || o.custom !== true) continue; // "use a custom layout" is off
      const entry = {};
      const list = parseSections(o.sections, `days.${day}`, warnings);
      if (list) entry.sections = wrap(list);
      else warnings.push(`days.${day}: the main section order is used that day`);
      const opts = parseDayOptions(o.options, `days.${day}`, warnings);
      if (Object.keys(opts).length) entry.options = opts;
      if (Object.keys(entry).length) days[day] = entry;
    }
  }

  return { sections: wrap(middle), options: { ...options, weather: true }, days, warnings };
}

/** Header pinned first, footer last, both always on. */
const wrap = (middle) => [{ id: "header", enabled: true }, ...middle, { id: "footer", enabled: true }];

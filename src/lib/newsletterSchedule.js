/**
 * src/lib/newsletterSchedule.js — edition days in words, from the market's
 * `newsletterSchedule` in cityConfigs.js: { days: ["mon", …], sendTime: "6:15 AM" }.
 * Sending itself is driven by godoevents-site src/data/newsletter-schedule.json;
 * when the days change there, change cityConfigs.js too.
 */
const ORDER = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const NAMES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** ["mon","wed","thu","fri","sat"] → "Monday and Wednesday through Saturday" */
export function daysPhrase(days, joiner = "and") {
  const idx = [...new Set(days)].map((d) => ORDER.indexOf(d)).filter((i) => i > -1).sort((a, b) => a - b);
  if (idx.length === 7) return joiner === "or" ? "any day" : "day";
  const runs = [];
  for (const i of idx) {
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i;
    else runs.push([i, i]);
  }
  const parts = runs.flatMap(([a, b]) =>
    b - a >= 2 ? [`${NAMES[ORDER[a]]} through ${NAMES[ORDER[b]]}`] : a === b ? [NAMES[ORDER[a]]] : [NAMES[ORDER[a]], NAMES[ORDER[b]]]);
  if (parts.length < 2) return parts[0] ?? "";
  return parts.length === 2 ? parts.join(` ${joiner} `) : `${parts.slice(0, -1).join(", ")} ${joiner} ${parts.at(-1)}`;
}

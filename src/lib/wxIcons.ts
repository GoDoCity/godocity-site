/**
 * Weather icon set — the same minimalist line art as the GoDoDaytona
 * newsletter's "Daytona Beach Forecast" strip (godoevents-site
 * scripts/make-weather-icons.mjs, which renders these shapes to PNG for
 * email). Here they're inline SVG: crisp at any size, no image requests.
 *
 * Keep the geometry in sync with that script if either changes. Strokes use
 * the site's brand blue; the sun keeps its amber and clouds a white fill so
 * they mask whatever sits behind them on the tinted weather card.
 */

export type WxIconKey = "sun" | "moon" | "partly" | "partly-night" | "cloud" | "fog" | "rain" | "storm";

const STROKE = "#0077be"; // --brand-blue
const SUN = "#F59E0B";
const RAIN = "#38BDF8";
const BOLT = "#F59E0B";
const W = 4.5; // stroke width in the 64-unit viewBox

const r2 = (n: number) => Math.round(n * 100) / 100;

const sunDisc = (cx: number, cy: number, r: number) => {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const a1 = r + 5, a2 = r + 10;
    return `<line x1="${r2(cx + a1 * Math.cos(a))}" y1="${r2(cy + a1 * Math.sin(a))}" x2="${r2(cx + a2 * Math.cos(a))}" y2="${r2(cy + a2 * Math.sin(a))}"/>`;
  }).join("");
  return `<g stroke="${SUN}" stroke-width="${W}" stroke-linecap="round" fill="none"><circle cx="${cx}" cy="${cy}" r="${r}"/>${rays}</g>`;
};
const moon = (cx: number, cy: number, r: number) =>
  `<path d="M${r2(cx + r * 0.35)},${cy - r} A${r},${r} 0 1 0 ${cx + r},${r2(cy + r * 0.35)} A${r2(r * 0.8)},${r2(r * 0.8)} 0 0 1 ${r2(cx + r * 0.35)},${cy - r} Z" fill="none" stroke="${STROKE}" stroke-width="${W}" stroke-linejoin="round"/>`;
const cloud = (dx = 0, dy = 0) =>
  `<path transform="translate(${dx},${dy})" d="M18,46 H46 A10,10 0 0 0 46,26 A14,14 0 0 0 19,24 A11,11 0 0 0 18,46 Z" fill="#FFFFFF" stroke="${STROKE}" stroke-width="${W}" stroke-linejoin="round"/>`;

const BODIES: Record<WxIconKey, string> = {
  sun: sunDisc(32, 32, 11),
  moon: moon(30, 32, 16),
  partly: `${sunDisc(22, 22, 8)}${cloud(4, 6)}`,
  "partly-night": `<g transform="translate(-6,-8) scale(0.75)">${moon(30, 32, 16)}</g>${cloud(4, 6)}`,
  cloud: cloud(0, 0),
  fog: `${cloud(0, -6)}<g stroke="${STROKE}" stroke-width="${W}" stroke-linecap="round"><line x1="12" y1="50" x2="52" y2="50"/><line x1="18" y1="58" x2="46" y2="58"/></g>`,
  rain: `${cloud(0, -6)}<g stroke="${RAIN}" stroke-width="${W}" stroke-linecap="round"><line x1="22" y1="48" x2="19" y2="57"/><line x1="32" y1="48" x2="29" y2="57"/><line x1="42" y1="48" x2="39" y2="57"/></g>`,
  storm: `${cloud(0, -6)}<path d="M33,44 L26,54 H33 L29,62 L40,50 H33 L37,44 Z" fill="${BOLT}" stroke="${BOLT}" stroke-width="1.5" stroke-linejoin="round"/>`,
};

/** Inline SVG markup for one icon (decorative: aria-hidden, text alongside carries the meaning). */
export function wxIconSvg(key: WxIconKey, size: number, cls = ""): string {
  return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">${BODIES[key]}</svg>`;
}

/** Open-Meteo WMO weather_code → icon, with night versions after dark — same rule as the newsletter. */
const WMO_ICON: [number[], WxIconKey][] = [
  [[0], "sun"],
  [[1, 2], "partly"],
  [[3], "cloud"],
  [[45, 48], "fog"],
  [[51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82], "rain"],
  [[95, 96, 99], "storm"],
  [[71, 73, 75, 77, 85, 86], "cloud"], // snow: not in the set; never expected in Daytona
];

export function wxIconKey(code: number, isDay: boolean): WxIconKey {
  const icon = WMO_ICON.find(([codes]) => codes.includes(code))?.[1] ?? "partly";
  if (isDay) return icon;
  return icon === "sun" ? "moon" : icon === "partly" ? "partly-night" : icon;
}

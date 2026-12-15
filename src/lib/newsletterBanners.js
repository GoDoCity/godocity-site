/**
 * src/lib/newsletterBanners.js — newsletter banner designs per GoDoCity market.
 *
 * Editors upload and name banners in Sveltia ("Newsletter Banners",
 * content/newsletter-banners/*.json). Each one has a market, a role and
 * optional dates:
 *   default  — the market's everyday banner (the newest default wins);
 *   seasonal — runs from its start date through its end date, then the
 *              edition returns to the default on its own;
 *   pinned   — chosen by hand: runs from now (or its start date) until it is
 *              switched off or its end date passes; beats seasonal and default;
 *   off      — kept on file, never used.
 *
 * src/pages/[city]/newsletter-banners.json.ts publishes every usable banner
 * for a market through normalizeBanners(); the newsletter builder (godoevents-
 * site, src/lib/newsletter/banner.ts) picks the one for each edition date, so
 * expiry needs no rebuild here.
 *
 * Never throws. A banner that can't be used safely is left out of the feed
 * with a warning (no image, unreadable image, WebP, a GIF over the size cap,
 * an end date before its start, a seasonal banner without dates).
 *
 * Plain JS so tests/newsletter-banners.test.mjs runs on Node without a build.
 */

export const ROLES = ["default", "seasonal", "pinned", "off"];
/** Above this an animated GIF is a burden on phones and slow inboxes: warn. */
export const GIF_WARN_BYTES = 1_000_000;
/** Above this a banner is left out (the edition falls back to the next choice). */
export const MAX_BYTES = 3_000_000;
/** Narrower than the 640px column would be upscaled and blurry. */
export const MIN_WIDTH = 640;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => (typeof v === "string" ? v.trim() : "");
const day = (v) => str(v).slice(0, 10);

/**
 * Pixel size, type and animation of an image from its first bytes.
 * Returns null for anything that isn't a PNG, JPEG, GIF or WebP.
 * @param {Uint8Array} b
 */
export function imageInfo(b) {
  if (!b || b.length < 24) return null;
  const u16be = (i) => (b[i] << 8) | b[i + 1];
  const u16le = (i) => b[i] | (b[i + 1] << 8);
  const u32be = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  // PNG
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { type: "png", width: u32be(16), height: u32be(20), animated: false, frames: 1 };
  }
  // GIF: logical screen size, then count frames (image descriptors after a
  // graphic control extension) without decoding.
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    let frames = 0;
    for (let i = 13; i < b.length - 3; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 0x04) frames++;
    return { type: "gif", width: u16le(6), height: u16le(8), animated: frames > 1, frames: Math.max(frames, 1) };
  }
  // JPEG: walk markers to the first SOFn.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { type: "jpeg", width: u16be(i + 7), height: u16be(i + 5), animated: false, frames: 1 };
      }
      i += 2 + u16be(i + 2);
    }
    return null;
  }
  // WebP (RIFF....WEBP): recognised only to be refused — Outlook can't show it.
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return { type: "webp", width: 0, height: 0, animated: false, frames: 1 };
  return null;
}

/**
 * Sveltia banner files → the usable banners for `market`, with warnings.
 * @param {{ id: string, data: Record<string, unknown> }[]} files
 * @param {string} market
 * @param {{ origin: string, read: (publicPath: string) => Uint8Array | null }} io
 *   `read` returns the bytes of a file under public/ ("/images/x.png"), or null.
 */
export function normalizeBanners(files, market, io) {
  const warnings = [];
  const banners = [];
  for (const { id, data } of files) {
    const d = data && typeof data === "object" ? data : {};
    if ((str(d.market) || "daytona") !== market) continue;
    const name = str(d.title) || id;
    const warn = (msg) => warnings.push(`${name}: ${msg}`);

    const role = ROLES.includes(str(d.role)) ? str(d.role) : "default";
    if (role === "off") continue;

    const start = day(d.start);
    const end = day(d.end);
    if ((start && !DATE.test(start)) || (end && !DATE.test(end))) { warn("dates must be YYYY-MM-DD; left out"); continue; }
    if (start && end && end < start) { warn("ends before it starts; left out"); continue; }
    if (role === "seasonal" && !start && !end) { warn("a seasonal banner needs a start or end date; left out"); continue; }

    const img = image(d.image, "image", warn, io);
    if (!img) continue;
    let still = null;
    if (str(d.static_image)) {
      still = image(d.static_image, "still image", warn, io);
      if (still?.animated) { warn("the still image for Outlook is itself animated; ignored"); still = null; }
    }
    if (img.animated && !still) warn("animated GIF without a still image: Outlook desktop shows its first frame, so make that frame complete (logo and message)");

    const alt = str(d.alt);
    if (!alt) warn("no alt text; the brand name is used");

    banners.push({
      id,
      title: name,
      role,
      start: start || null,
      end: end || null,
      src: img.url,
      staticSrc: still?.url ?? null,
      width: img.width,
      height: img.height,
      type: img.type,
      animated: img.animated,
      bytes: img.bytes,
      alt: alt || null,
      href: /^https?:\/\//i.test(str(d.link)) ? str(d.link) : null,
    });
  }
  banners.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || (a.start ?? "").localeCompare(b.start ?? "") || a.id.localeCompare(b.id));
  return { banners, warnings };
}

/** One uploaded image → its public URL and facts, or null (with a warning) when unusable. */
function image(field, what, warn, io) {
  const path = str(field);
  if (!path) { warn(`no ${what}; left out`); return null; }
  if (/^https?:\/\//i.test(path)) { warn(`${what} must be uploaded to the CMS, not linked; left out`); return null; }
  const publicPath = path.startsWith("/") ? path : `/${path}`;
  const bytes = io.read(publicPath);
  if (!bytes) { warn(`${what} ${publicPath} not found; left out`); return null; }
  const info = imageInfo(bytes);
  if (!info) { warn(`${what} isn't a PNG, JPEG or GIF; left out`); return null; }
  if (info.type === "webp") { warn(`${what} is WebP, which Outlook can't show: upload a PNG, JPEG or GIF; left out`); return null; }
  if (bytes.length > MAX_BYTES) { warn(`${what} is ${(bytes.length / 1e6).toFixed(1)} MB (max ${MAX_BYTES / 1e6} MB); left out`); return null; }
  if (info.type === "gif" && bytes.length > GIF_WARN_BYTES) warn(`${what} is a ${(bytes.length / 1e6).toFixed(1)} MB GIF: aim for under 1 MB (fewer frames/colours)`);
  if (info.width && info.width < MIN_WIDTH) warn(`${what} is ${info.width}px wide; ${MIN_WIDTH}px or more (ideally 1280px) stays sharp`);
  if (info.height > info.width) warn(`${what} is taller than wide; banners read best wide and short (about 3:1)`);
  let url = `${io.origin}${publicPath}`;
  try { url = encodeURI(decodeURI(url)); } catch { url = encodeURI(url); }
  return { url, bytes: bytes.length, ...info };
}

// src/lib/review.js
//
// GoDo at the Movies (and any future editorial series): the shared schema
// pieces, display helpers and schema.org builder for article reviews.
//
// Everything here is market-independent. A market only appears through the
// post's `city` and src/lib/cityConfigs.js, never as a literal.
//
// Used by src/content/config.ts (validation), the review components in
// src/components/review/, the /movies/ pages and tests/review.test.mjs.

import { z } from "zod";

/* ── Series ─────────────────────────────────────────────────────────────── */

/** Editorial series an article can belong to. Add new series here and in
 *  src/data/series.json; the Sveltia "Series" select lists the same values. */
export const SERIES = {
  "godo-at-the-movies": { name: "GoDo at the Movies", shortName: "GoDoMovies", path: "movies" },
};
export const SERIES_IDS = Object.keys(SERIES);

/* ── Spoiler levels ─────────────────────────────────────────────────────── */

export const SPOILER_LEVELS = {
  "spoiler-free": { label: "Spoiler-free", tone: "safe", note: "No plot details beyond the trailer." },
  "mild":         { label: "Mild spoilers", tone: "caution", note: "Light plot details, no major reveals." },
  "spoilers":     { label: "Spoilers ahead", tone: "warning", note: "Discusses major plot points." },
};

export const MPA_RATINGS = ["G", "PG", "PG-13", "R", "NC-17", "Not rated"];

/** Where the hero image came from and whether we may use it. */
export const IMAGE_PERMISSIONS = {
  "owned":        "Our photo",
  "licensed":     "Licensed",
  "press-kit":    "Publicity / press kit",
  "permission":   "Used with permission",
  "cc":           "Creative Commons",
  "public-domain": "Public domain",
};

/* ── Zod helpers: Sveltia writes "" / null for empty optional fields ────── */

const blank = (v) => v === "" || v === null || v === undefined;
const optStr = () => z.preprocess((v) => (blank(v) ? undefined : typeof v === "string" ? v.trim() || undefined : v), z.string().optional());
const optNum = (min, max) => z.preprocess((v) => (blank(v) ? undefined : typeof v === "string" ? Number(v) : v), z.number().min(min).max(max).optional());
const optInt = (min, max) => z.preprocess((v) => (blank(v) ? undefined : typeof v === "string" ? Number(v) : v), z.number().int().min(min).max(max).optional());
const strList = () => z.preprocess(
  (v) => (blank(v) ? [] : Array.isArray(v) ? v : String(v).split(/\n|,/)),
  z.array(z.string()).transform((a) => a.map((s) => String(s ?? "").trim()).filter(Boolean)),
);
const optUrl = () => optStr().refine((v) => v === undefined || /^https?:\/\//i.test(v), { message: "must start with http:// or https://" });

/* ── Schemas ────────────────────────────────────────────────────────────── */

export const seriesSchema = z.preprocess((v) => (blank(v) || v === "none" ? undefined : v), z.enum(SERIES_IDS).optional());

export const rankingsSchema = z.preprocess(
  (v) => (blank(v) ? [] : v),
  z.array(z.object({
    rank:  z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().int().min(1).max(100)),
    title: z.string().min(1),
    year:  optInt(1888, 2100),
    text:  optStr(),
    score: optNum(0, 10),
    image: optStr(),
  })).max(25),
).superRefine((items, ctx) => {
  const seen = new Set();
  for (const [i, it] of items.entries()) {
    if (seen.has(it.rank)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "rank"], message: `rank ${it.rank} is used twice` });
    seen.add(it.rank);
  }
}).transform((items) => [...items].sort((a, b) => a.rank - b.rank));

export const imageCreditSchema = z.preprocess(
  (v) => (blank(v) ? undefined : v),
  z.object({
    credit:     optStr(),
    source:     optStr(),
    sourceUrl:  optUrl(),
    permission: z.preprocess((v) => (blank(v) ? undefined : v), z.enum(Object.keys(IMAGE_PERMISSIONS)).optional()),
  }).optional(),
).transform((c) => (c && (c.credit || c.source || c.sourceUrl || c.permission) ? c : undefined));

export const reviewSchema = z.preprocess(
  (v) => (blank(v) ? undefined : v),
  z.object({
    filmTitle:      optStr(),
    releaseYear:    optInt(1888, 2100),
    poster:         optStr(),
    directors:      strList(),
    cast:           strList(),
    runtimeMinutes: optInt(1, 1000),
    mpaRating:      z.preprocess((v) => (blank(v) ? undefined : v), z.enum(MPA_RATINGS).optional()),
    genres:         strList(),
    trailerUrl:     optUrl(),
    rating:         optNum(0, 10),
    verdict:        optStr().refine((v) => v === undefined || v.length <= 140, { message: "keep the verdict to 140 characters" }),
    verdictSummary: optStr(),
    spoilers:       z.preprocess((v) => (blank(v) ? "spoiler-free" : v), z.enum(Object.keys(SPOILER_LEVELS))),
    watchedAt:      optStr(),
    showtimes: z.preprocess((v) => (blank(v) ? [] : v), z.array(z.object({
      theater: z.string().min(1),
      url:     z.string().regex(/^https?:\/\//i, "must start with http:// or https://"),
      note:    optStr(),
    })).max(12)),
  }).optional(),
)
  // Sveltia can save an untouched "Movie review" group with only defaults in
  // it. No film title = no review.
  .transform((r) => (r && r.filmTitle ? r : undefined));

/**
 * Editorial independence: a reviewed article can never carry a sponsorship
 * tier. Call from the posts schema's superRefine.
 */
export function checkReviewIndependence(data, ctx) {
  const tier = typeof data?.sponsorTier === "string" ? data.sponsorTier.trim() : "";
  if (data?.review && tier && tier !== "None") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["sponsorTier"],
      message: `A review cannot have a sponsorship tier ("${tier}"). Set Sponsorship Tier to "None (editorial)".`,
    });
  }
}

/* ── Display helpers ────────────────────────────────────────────────────── */

/** 8.8 → "8.8", 9 → "9", 7.25 → "7.3" */
export function formatRating(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return "";
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Percentage width of the rating bar, clamped 0–100. */
export function ratingPercent(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n * 100) / 10));
}

export function seriesInfo(id) {
  return id && SERIES[id] ? { id, ...SERIES[id] } : null;
}

/** "Avengers: Doomsday (2026)" */
export function filmLabel(review) {
  if (!review?.filmTitle) return "";
  return review.releaseYear ? `${review.filmTitle} (${review.releaseYear})` : review.filmTitle;
}

/** "PG-13 · 2 hr 30 min · Action, Sci-Fi" */
export function filmFacts(review) {
  if (!review) return "";
  const parts = [];
  if (review.mpaRating) parts.push(review.mpaRating);
  if (review.runtimeMinutes) {
    const h = Math.floor(review.runtimeMinutes / 60), m = review.runtimeMinutes % 60;
    parts.push(h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`);
  }
  if (review.genres?.length) parts.push(review.genres.join(", "));
  return parts.join(" · ");
}

/* ── schema.org ─────────────────────────────────────────────────────────── */

const absolute = (origin, src) => {
  if (!src) return undefined;
  if (/^https?:\/\//i.test(src)) return src;
  return origin.replace(/\/$/, "") + "/" + String(src).replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/");
};

/**
 * schema.org Review of a Movie, as one JSON-LD object.
 * Empty optional values are dropped; reviewRating only when there is a score.
 *
 * @param {object} a
 * @param {object} a.review     parsed `review` data
 * @param {string} a.headline   article title
 * @param {string} a.url        absolute article URL
 * @param {string} a.origin     site origin for relative images
 * @param {string} a.author     byline name
 * @param {string} [a.authorUrl] absolute profile URL
 * @param {string} a.publisher  market brand ("GoDoDaytona")
 * @param {Date|string} [a.datePublished]
 * @param {string} [a.image]    hero image path
 * @param {string} [a.description]
 */
export function buildReviewJsonLd(a) {
  const r = a?.review;
  if (!r?.filmTitle) return null;
  const clean = (o) => {
    if (Array.isArray(o)) { const arr = o.map(clean).filter((v) => v !== undefined); return arr.length ? arr : undefined; }
    if (o && typeof o === "object") {
      const out = {};
      for (const [k, v] of Object.entries(o)) { const c = clean(v); if (c !== undefined) out[k] = c; }
      return Object.keys(out).length ? out : undefined;
    }
    return o === "" || o === null ? undefined : o;
  };
  const date = a.datePublished ? new Date(a.datePublished) : null;
  const movie = {
    "@type": "Movie",
    name: r.filmTitle,
    dateCreated: r.releaseYear ? String(r.releaseYear) : undefined,
    image: absolute(a.origin, r.poster || a.image),
    director: r.directors.map((name) => ({ "@type": "Person", name })),
    actor: r.cast.map((name) => ({ "@type": "Person", name })),
    genre: r.genres,
    contentRating: r.mpaRating && r.mpaRating !== "Not rated" ? `MPA ${r.mpaRating}` : undefined,
    duration: r.runtimeMinutes ? `PT${r.runtimeMinutes}M` : undefined,
    trailer: r.trailerUrl ? { "@type": "VideoObject", name: `${r.filmTitle} trailer`, url: r.trailerUrl } : undefined,
  };
  const ld = {
    "@context": "https://schema.org",
    "@type": "Review",
    name: a.headline,
    headline: a.headline,
    description: a.description,
    url: a.url,
    itemReviewed: movie,
    reviewRating: typeof r.rating === "number"
      ? { "@type": "Rating", ratingValue: Math.round(r.rating * 10) / 10, bestRating: 10, worstRating: 0 }
      : undefined,
    reviewBody: r.verdictSummary,
    author: { "@type": "Person", name: a.author, url: a.authorUrl },
    publisher: { "@type": "Organization", name: a.publisher },
    datePublished: date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : undefined,
    image: absolute(a.origin, a.image),
  };
  return clean(ld);
}

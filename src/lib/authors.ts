// src/lib/authors.ts
//
// "Staff" is a house byline for unsigned pieces, selectable in every Sveltia
// Author dropdown and allowed by authorEnum (src/content/config.ts). It has no
// journalist profile, so bylines render it as plain text instead of linking to
// a /journalists/staff/ page that doesn't exist.
//
// journalistLinker() generalises that: a byline links to a journalist profile
// only when one exists in the Journalists collection, so names without a
// profile (Staff, or a writer not yet added) never link to a 404.

import { getCollection } from "astro:content";

export const STAFF_AUTHOR = "Staff";

/** True for the house "Staff" byline (case/space-insensitive). */
export function isStaffAuthor(name: unknown): boolean {
  return String(name ?? "").trim().toLowerCase() === "staff";
}

/** Same slug rule the journalist pages use ("Kit A. Marlow" → "kit-a-marlow"). */
export function authorSlug(name: string): string {
  return String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

/**
 * Returns name → profile URL (base + slug + "/"), or null when the name is
 * Staff or has no entry in src/content/journalists.
 */
export async function journalistLinker(base = "/daytona/journalists"): Promise<(name: unknown) => string | null> {
  const slugs = new Set((await getCollection("journalists")).map((j) => j.slug));
  return (name) => {
    if (typeof name !== "string" || !name.trim() || isStaffAuthor(name)) return null;
    const slug = authorSlug(name.trim());
    return slugs.has(slug) ? `${base}/${slug}/` : null;
  };
}

// src/lib/authors.ts
//
// "Staff" is a house byline for unsigned pieces, selectable in every Sveltia
// Author dropdown and allowed by authorEnum (src/content/config.ts). It has no
// journalist profile, so bylines render it as plain text instead of linking to
// a /journalists/staff/ page that doesn't exist.

export const STAFF_AUTHOR = "Staff";

/** True for the house "Staff" byline (case/space-insensitive). */
export function isStaffAuthor(name: unknown): boolean {
  return String(name ?? "").trim().toLowerCase() === "staff";
}

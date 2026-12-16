/**
 * src/lib/publishedPosts.ts
 *
 * Every page, feed and listing reads posts through here, never
 * getCollection("posts") directly, so scheduled (future-dated) articles stay
 * off the site until their Publish Date. See src/lib/embargo.js.
 */
import { getCollection } from "astro:content";
import { isPublished } from "./embargo.js";

export async function getPublishedPosts() {
  const now = new Date();
  return getCollection("posts", (post) => isPublished(post, now));
}

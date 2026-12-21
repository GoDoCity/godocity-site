// src/content/config.ts
import { defineCollection, z } from "astro:content";
import { seriesSchema, reviewSchema, rankingsSchema, imageCreditSchema, checkReviewIndependence } from "../lib/review.js";

// The "Official Roster" - Add new names here as they join the team!
const authorEnum = z.enum([
  "Charles King",
  "Charles D. King",
  "Jax Sterling",
  "Blair Archer",
  "Miles Vance",
  "Julian Wells",
  "Sloane Miles",
  "Dr. JK Miller",
  "Kit Prescott",
  "Kit A. Marlow",
  "Reese Montgomery",
  "Deb Davis",
  "Logan King",
  "Sean Mallon",
  // Unsigned/house pieces. Bylines show "Staff" as plain text (no profile
  // link) — see src/lib/authors.ts.
  "Staff"
]);

const posts = defineCollection({
  type: "content",
  schema: z.object({
    title:       z.string(),
    description: z.string().optional(),
    pubDate:     z.coerce.date().optional(),
    author:      authorEnum.optional().default("Charles King"),
    heroImage:   z.string().optional().transform(v => v === "" ? undefined : v),
    thumbnail:   z.string().optional().transform(v => v === "" ? undefined : v),
    tags:        z.array(z.string()).optional(),
    category:    z.string().optional(),
    subtopic:    z.string().optional(),
    sponsorTier: z.enum(["None", "Featured", "Spotlight", "Partner Highlight", "Local Guide"]).optional(),
    city:        z.string().optional(),
    featured:    z.boolean().optional(),
    // Newsletter only: last edition date this article may lead (see godoevents-site lead.ts). The website ignores it.
    relevantUntil: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.date().optional()),
    showTableOfContents: z.boolean().default(true),
    map_locations: z.array(z.object({
      label:   z.string(),
      address: z.string().optional(),
      lat:     z.number().optional(),
      lng:     z.number().optional(),
    })).optional(),
    // Editorial series (GoDo at the Movies…), the optional movie review group,
    // reusable ranking cards and the hero image's credit/permission. Schemas
    // live in src/lib/review.js so tests can run them outside Astro.
    series:     seriesSchema,
    review:     reviewSchema,
    rankingsHeading: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().optional()),
    rankings:   rankingsSchema,
    heroCredit: imageCreditSchema,
  }).superRefine(checkReviewIndependence),
});

const guides = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    topic: z.enum(['COAST', 'DRIVE', 'SURF', 'LOCAL']),
    featured: z.boolean().default(false),
    showToC: z.boolean().default(true),
    image: z.string().optional(),
    description: z.string(),
    date: z.date().or(z.string()).transform((val) => new Date(val)),
    author: authorEnum.optional().default("Jax Sterling"),
    subtopic: z.string().optional(),
  }),
});

const cityGuides = defineCollection({
  type: "content",
  schema: z.object({
    city:      z.string(),
    title:     z.string(),
    intro:     z.string().optional(),
    category:  z.string().optional().default("City Guide"),
    author:    authorEnum.optional().default("Charles King"),
    role:      z.string().optional().default("Newsletter Editor"),
    pubDate:   z.coerce.date().optional(),
    heroImage: z.string().optional(),
    section:   z.string().optional(),
    description: z.string().optional(),
    items: z.array(z.object({
      rank:   z.number().int().min(1).max(20),
      tag:    z.string().optional(),
      title:  z.string(),
      body:   z.string(),
      img:    z.string().optional().default(""),
      imgAlt: z.string().optional().default(""),
      href:   z.string().optional().default(""),
    })).min(1).max(20).optional(),
    map_locations: z.array(z.object({
      label:   z.string(),
      address: z.string().optional(),
      lat:     z.number().optional(),
      lng:     z.number().optional(),
    })).optional(),
    moreGuides: z.array(z.object({
      emoji: z.string(),
      label: z.string(),
      sub:   z.string(),
      href:  z.string(),
    })).optional(),
    votingEnabled:  z.boolean().optional().default(false),
    votingStatus:   z.enum(["closed", "open", "tallying", "published"]).optional().default("closed"),
    votingDeadline: z.coerce.date().optional(),
    localSponsor: z.object({
      brand:   z.string().optional().default(""),
      tagline: z.string().optional().default(""),
      body:    z.string().optional().default(""),
      logo:    z.string().optional(),
      img:     z.string().optional(),
      imgAlt:  z.string().optional().default(""),
      ctaText: z.string().optional().default("Learn more"),
      ctaHref: z.string().optional().default(""),
    }).optional(),
  }),
});

const globalSponsors = defineCollection({
  type: "content",
  schema: z.object({
    active:  z.boolean().default(true),
    brand:   z.string().optional().default(""),
    tagline: z.string().optional().default(""),
    body:    z.string().optional().default(""),
    logo:    z.string().optional(),
    img:     z.string().optional(),
    imgAlt:  z.string().optional().default(""),
    ctaText: z.string().optional().default("Learn more"),
    ctaHref: z.string().optional().default(""),
    pubDate: z.coerce.date().optional(),
  }),
});

const events = defineCollection({
  type: "content",
  schema: z.object({
    title:       z.string(),
    eventDate:   z.coerce.date(),
    endDate:     z.coerce.date().optional(),
    location:    z.string(),
    address:     z.string().optional(),
    city:        z.string().optional(),
    category:    z.string().optional(),
    description: z.string().optional(),
    url:         z.string().optional(),
    image:       z.string().optional(),
    featured:      z.boolean().optional().default(false),
    sponsored:     z.boolean().optional().default(false),
    isSponsored:   z.boolean().optional().default(false), // Sveltia "Sponsored Ad Slot" toggle → gold SPONSORED badge on GoDo Picks
    isHighImpact:  z.boolean().optional().default(false),
    lat:         z.number().optional(),
    lng:         z.number().optional(),
  }),
});

const diy = defineCollection({
  type: "content",
  schema: z.object({
    title:    z.string(),
    intro:    z.string(), // Cleaned: No word count or paragraph enforcement
    // Optional — Body & Mind (and similar) guides may have no materials list.
    // Empty/absent normalises to [], which the template uses to hide the block.
    materials: z.union([
      z.string(),
      z.array(z.string()),
    ]).optional().default([]).transform((v) => Array.isArray(v) ? v : v.split("\n").map((s) => s.trim()).filter(Boolean)),
    // Kept raw (string or array) — DiyPill parses it. Splitting on "\n" here
    // dropped the blank lines that separate a "Step N: Title" from its body,
    // which is what made titles and text render as separate numbered steps.
    // Optional — an empty value parses to zero steps and the block is hidden.
    steps: z.union([
      z.string(),
      z.array(z.string()),
    ]).optional().default(""),
    community_note: z.string().optional(),
    topic:          z.enum(["Clean", "Paint", "body-mind", "Maintain", "Decorate", "Craft", "Recipe"]).optional(),
    cities:         z.array(z.string()).optional().default([]),
    pubDate:        z.coerce.date().optional(),
    author:         authorEnum.optional().default("Julian Wells"),
    heroImage:      z.string().optional().transform((v) => v === "" ? undefined : v),
    category:       z.string().optional().default("DIY"),
  }),
});

/* "The Find" — curated product roundups (Amazon affiliate + local sponsor picks) */
const theFind = defineCollection({
  type: "content",
  schema: z.object({
    title:      z.string(),
    pubDate:    z.coerce.date().optional(),
    coverImage: z.string().optional().transform(v => v === "" ? undefined : v),
    intro:      z.string().optional(),
    // Scope controls which city feeds this roundup appears on.
    //   "network" → renders on EVERY city's /the-find/ feed (no re-authoring).
    //   "city"    → renders only on the cityTag city's feed.
    scope:      z.enum(["network", "city"]).optional().default("network"),
    cityTag:    z.string().optional().default("daytona"), // only used when scope === "city"
    city:       z.string().optional().default("daytona"), // legacy / fallback
    products: z.array(z.object({
      name:        z.string(),
      price:       z.string().optional().default(""),
      image:       z.string().optional().transform(v => v === "" ? undefined : v),
      description: z.string().optional().default(""),
      url:         z.string().optional().default(""),
      itemType:    z.enum(["amazon", "local"]).optional().default("amazon"),
    })).optional().default([]),
  }),
});

const topics = defineCollection({
  type: "content",
  schema: z.object({
    label: z.string(),
    slug:  z.string(),
    img:   z.string().optional().transform(v => v === "" ? undefined : v),
    city:  z.string().default("daytona"),
    order: z.number().optional().default(0),
  }),
});

const journalists = defineCollection({
  type: "content",
  schema: z.object({
    name:     z.string(),
    photo:    z.string().optional().transform(v => v === "" ? undefined : v),
    featured: z.boolean().optional().default(false),
    role:     z.string().optional().default("Journalist"),
  }),
});

const ads = defineCollection({
  type: "content",
  schema: z.object({
    title:   z.string(),
    type:      z.enum(["sidebar", "in-feed", "banner", "featured-event", "guides-strip"]),
    image:     z.string().optional().transform(v => v === "" ? undefined : v),
    link:      z.string(),
    active:    z.boolean().default(true),
    city:      z.enum(["all", "daytona", "orlando", "tampa"]).optional().default("all"),
    altText:   z.string().optional(),
    tagline:   z.string().optional(),
    eventDate: z.union([z.coerce.date(), z.string()]).optional().nullable(),
  }),
});

export const collections = { posts, guides, cityGuides, globalSponsors, events, diy, "the-find": theFind, topics, journalists, ads };

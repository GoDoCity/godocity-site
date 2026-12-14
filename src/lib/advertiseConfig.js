/**
 * src/lib/advertiseConfig.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Per-market advertising content: audience statistics and the Founding
 * Partner program. Keyed by city slug (same keys as CITY_CONFIGS).
 *
 * HOW TO UPDATE
 * ─────────────
 * • Stats: edit `audienceStats.items`. `kind` sets the label shown under the
 *   number: "measured" (real, reported data), "goal" (a target) or "planned"
 *   (a planned schedule). Never add a number that isn't one of those.
 * • Product pages (/daytona/advertise/products/*, /products/godo-local-pack)
 *   read `reach` and the stats by `id` — never hard-code audience numbers
 *   in a page; add or change them here.
 * • Availability: when a partnership is signed, raise that tier's `claimed`.
 *   The page shows `slots - claimed` remaining and marks the tier "Waitlist"
 *   at zero. The program total is the sum of the tiers' `slots`.
 * • New market: copy the `daytona` block under the new slug and adjust.
 *   A market without an entry (or with `foundingPartners.enabled: false`)
 *   simply doesn't render the section.
 */

export const AD_PROGRAMS = {
  daytona: {
    brandName: "GoDoDaytona",
    regionName: "Greater Daytona Beach",
    /** Where this market's advertising inquiries are emailed (env ADVERTISE_INQUIRY_TO[_<MARKET>] overrides). */
    salesEmail: "sales@godocity.com",

    audienceStats: {
      eyebrow: "Our Audience",
      heading: "Local Audience. Real Engagement.",
      items: [
        { id: "openRate",    value: "48%",     label: "Average newsletter open rate",       kind: "measured", featured: true },
        { id: "clickRate",   value: "11.5%",   label: "Average newsletter click rate",      kind: "measured" },
        { id: "readersGoal", value: "10,000+", label: "Monthly readership goal",            kind: "goal" },
        { id: "socialGoal",  value: "2,500+",  label: "90-day social media growth target",  kind: "goal" },
        { id: "editions",    value: "5x",      label: "Planned weekly newsletter editions", kind: "planned" },
      ],
    },

    /**
     * "Reach" spec shown on each product page, by channel. Use `stat: "<id>"`
     * to show an audienceStats value, or a plain `value` with no audience
     * figure. Keep these free of unverified numbers.
     */
    reach: {
      newsletter: { stat: "openRate", label: "Avg. Open Rate" },
      web:        { value: "Site-wide", label: "Local Readers" },
      social:     { value: "IG + Facebook", label: "Local Followers" },
      events:     { value: "Events Hub", label: "Discovery Audience" },
      runOfSite:  { value: "3 Positions", label: "Run-of-Site" },
    },

    foundingPartners: {
      enabled: true,
      eyebrow: "Become a GoDoDaytona Founding Partner",
      headline: "Great Communities Deserve Great Local Media.",
      description:
        "We're building something new for Greater Daytona Beach — an independent, locally focused publication connecting residents with the people, places, businesses and experiences that make our community special. We're inviting a select group of local businesses to be part of our story from the very beginning.",
      /** Months of continuous participation the introductory rate is locked for. */
      rateLockMonths: 12,
      ctaLabel: "Become a Founding Partner",
      tiers: [
        {
          id: "community",
          name: "Community Partner",
          price: 99,
          slots: 8,
          claimed: 0,
          benefits: [
            "Founding Partner recognition and digital badge",
            "Business directory listing",
            "Monthly newsletter mention",
            "12-month introductory rate protection",
          ],
        },
        {
          id: "featured",
          name: "Featured Partner",
          price: 249,
          slots: 7,
          claimed: 0,
          highlight: true,
          badge: "Best Value",
          includes: "Community Partner",
          benefits: [
            "Weekly newsletter placement",
            "Featured business profile",
            "Monthly social media promotion",
          ],
        },
        {
          id: "premier",
          name: "Premier Partner",
          price: 499,
          slots: 5,
          claimed: 0,
          includes: "Featured Partner",
          benefits: [
            "Premium website advertising placement",
            "Monthly sponsored article",
            "Optional category exclusivity, subject to agreement",
            "Priority sponsorship opportunities",
          ],
        },
      ],
      terms: [
        "Monthly payments — no annual commitment required.",
        "Introductory pricing is guaranteed for 12 months of continuous participation.",
        "Founding Partner recognition is permanent; paid promotional benefits require an active subscription.",
      ],
    },
  },
};

export const STAT_KIND_LABELS = { measured: "Measured", goal: "Goal", planned: "Planned" };

/**
 * Ad program for a market, with derived values: `stat(id)`, resolved `reach`
 * ({ value, label } per channel) and Founding Partner availability.
 * Null when the market has no program.
 */
export function getAdProgram(slug) {
  const raw = AD_PROGRAMS[slug];
  if (!raw) return null;

  const statsById = Object.fromEntries((raw.audienceStats?.items ?? []).map((s) => [s.id, s]));
  const stat = (id) => {
    if (!statsById[id]) throw new Error(`advertiseConfig: unknown stat "${id}" for ${slug}`);
    return statsById[id];
  };
  const reach = Object.fromEntries(
    Object.entries(raw.reach ?? {}).map(([k, r]) => [k, { value: r.stat ? stat(r.stat).value : r.value, label: r.label }]),
  );
  const program = { ...raw, stat, reach };

  const fp = raw.foundingPartners;
  if (!fp?.enabled) return { ...program, foundingPartners: null };

  const tiers = fp.tiers.map((t) => ({
    ...t,
    remaining: Math.max(0, t.slots - (t.claimed || 0)),
  }));
  const totalSlots = tiers.reduce((n, t) => n + t.slots, 0);
  const totalRemaining = tiers.reduce((n, t) => n + t.remaining, 0);
  return { ...program, foundingPartners: { ...fp, tiers, totalSlots, totalRemaining } };
}

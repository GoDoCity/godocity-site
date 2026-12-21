// GoDo at the Movies: schema, display helpers and schema.org builder.
// Run: node --test tests/review.test.mjs (part of npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  reviewSchema, rankingsSchema, imageCreditSchema, seriesSchema, checkReviewIndependence,
  formatRating, ratingPercent, filmFacts, filmLabel, buildReviewJsonLd,
} from "../src/lib/review.js";

const post = z.object({
  sponsorTier: z.string().optional(),
  series: seriesSchema,
  review: reviewSchema,
  rankings: rankingsSchema,
  heroCredit: imageCreditSchema,
}).superRefine(checkReviewIndependence);

const doomsday = {
  filmTitle: "Avengers: Doomsday", releaseYear: 2026, rating: 8.8,
  verdict: "Not perfect, but phenomenal.", spoilers: "spoiler-free",
  watchedAt: "Epic Theatres of Palm Coast",
  showtimes: [{ theater: "Epic Theatres", url: "https://www.epictheatres.com/movies/269068-avengers-doomsday/" }],
};

test("Sean's Avengers: Doomsday review validates", () => {
  const r = post.parse({ sponsorTier: "None", series: "godo-at-the-movies", review: doomsday });
  assert.equal(r.review.rating, 8.8);
  assert.equal(r.series, "godo-at-the-movies");
  assert.deepEqual(r.review.directors, []);
  assert.deepEqual(r.rankings, []);
});

test("a review with only a film title is valid and defaults to spoiler-free", () => {
  const r = post.parse({ review: { filmTitle: "Some Film" } });
  assert.equal(r.review.spoilers, "spoiler-free");
  assert.equal(r.review.rating, undefined);
});

test("Sveltia blanks ('' / null) are treated as empty", () => {
  const r = post.parse({
    series: "", heroCredit: { credit: "", source: "", sourceUrl: "", permission: "" },
    review: { filmTitle: "X", releaseYear: "", rating: null, verdict: "", spoilers: "", directors: null, showtimes: null, trailerUrl: "" },
    rankings: null,
  });
  assert.equal(r.series, undefined);
  assert.equal(r.heroCredit, undefined);
  assert.equal(r.review.rating, undefined);
  assert.deepEqual(r.review.showtimes, []);
});

test("an untouched review group (no film title) means no review", () => {
  assert.equal(post.parse({ review: { spoilers: "spoiler-free", directors: [] } }).review, undefined);
});

test("score must be 0–10", () => {
  assert.throws(() => post.parse({ review: { filmTitle: "X", rating: 11 } }));
  assert.throws(() => post.parse({ review: { filmTitle: "X", rating: -1 } }));
  assert.equal(post.parse({ review: { filmTitle: "X", rating: 0 } }).review.rating, 0);
});

test("a review can never carry a sponsorship tier", () => {
  const res = post.safeParse({ sponsorTier: "Featured", review: doomsday });
  assert.equal(res.success, false);
  assert.match(res.error.issues[0].message, /cannot have a sponsorship tier/);
  assert.equal(post.safeParse({ sponsorTier: "Featured" }).success, true, "non-reviews may still be sponsored");
});

test("rankings sort by rank and refuse a repeated rank", () => {
  const r = post.parse({ rankings: [{ rank: 2, title: "B" }, { rank: 1, title: "A", year: 2018 }] });
  assert.deepEqual(r.rankings.map((x) => x.title), ["A", "B"]);
  assert.throws(() => post.parse({ rankings: [{ rank: 1, title: "A" }, { rank: 1, title: "B" }] }), /used twice/);
});

test("unknown series and non-http links are rejected", () => {
  assert.throws(() => post.parse({ series: "godo-at-the-opera" }));
  assert.throws(() => post.parse({ review: { filmTitle: "X", showtimes: [{ theater: "T", url: "www.x.com" }] } }));
});

test("display helpers", () => {
  assert.equal(formatRating(8.8), "8.8");
  assert.equal(formatRating(9), "9");
  assert.equal(formatRating(7.25), "7.3");
  assert.equal(ratingPercent(8.8), 88);
  assert.equal(ratingPercent(12), 100);
  assert.equal(filmLabel({ filmTitle: "Dune", releaseYear: 2021 }), "Dune (2021)");
  assert.equal(filmFacts({ mpaRating: "PG-13", runtimeMinutes: 150, genres: ["Action", "Sci-Fi"] }), "PG-13 · 2 hr 30 min · Action, Sci-Fi");
});

test("schema.org Review/Movie for the Doomsday review", () => {
  const review = post.parse({ review: doomsday }).review;
  const ld = buildReviewJsonLd({
    review, headline: "Avengers: Doomsday — Marvel Goes Dark, and It Delivers",
    url: "https://godocity.com/daytona/posts/avengers/", origin: "https://godocity.com",
    author: "Sean Mallon", authorUrl: "https://godocity.com/daytona/journalists/sean-mallon/",
    publisher: "GoDoDaytona", datePublished: new Date("2026-12-18"), image: "/images/doomsday-2.jpg",
  });
  assert.equal(ld["@type"], "Review");
  assert.equal(ld.itemReviewed["@type"], "Movie");
  assert.equal(ld.itemReviewed.name, "Avengers: Doomsday");
  assert.equal(ld.itemReviewed.dateCreated, "2026");
  assert.deepEqual(ld.reviewRating, { "@type": "Rating", ratingValue: 8.8, bestRating: 10, worstRating: 0 });
  assert.equal(ld.author.name, "Sean Mallon");
  assert.equal(ld.publisher.name, "GoDoDaytona");
  assert.equal(ld.datePublished, "2026-12-18");
  assert.equal(ld.image, "https://godocity.com/images/doomsday-2.jpg");
  assert.equal("director" in ld.itemReviewed, false, "empty lists are dropped");
});

test("schema.org: no score → no reviewRating; non-Daytona publisher; no film → null", () => {
  const review = post.parse({ review: { filmTitle: "Quiet Film" } }).review;
  const ld = buildReviewJsonLd({ review, headline: "H", url: "https://godocity.com/asheville/h/", origin: "https://godocity.com", author: "A", publisher: "GoDoAsheville" });
  assert.equal(ld.reviewRating, undefined);
  assert.equal(ld.publisher.name, "GoDoAsheville");
  assert.equal(buildReviewJsonLd({ review: undefined }), null);
});

# GoDo journalist manual

The how-to for everyone who writes, edits or publishes for GoDo, in every
market (GoDoDaytona today; each new GoDoCity market uses the same CMS and the
same rules). It is a **living document**: when a CMS feature or an editorial
rule changes, this file changes in the same pull request.

**Where it lives:** `docs/journalist-manual.md` in the godocity-site repository.
**How to update it:** edit the section that changed, add a line to the
[Change log](#change-log), and keep the language journalist-facing: what to
click in Sveltia, not how the code works.

## Contents

1. [The GoDo editorial workflow at a glance](#1-the-godo-editorial-workflow-at-a-glance)
2. [Signing in to Sveltia CMS](#2-signing-in-to-sveltia-cms) *(to be written)*
3. [Writing an article](#3-writing-an-article) *(to be written)*
4. [Photos inside an article (Body)](#4-photos-inside-an-article-body), including [permission and relevance](#permission-and-relevance-every-photo-every-placement) and [file photos in the newsletter](#file-photos-in-the-newsletter)
5. [Guides, DIY guides and The Find](#5-guides-diy-guides-and-the-find) *(to be written)*
6. [Events](#6-events) *(to be written)*
7. [Newsroom leads and curated links](#7-newsroom-leads-and-curated-links) *(to be written)*
8. [Newsletter blocks](#8-newsletter-blocks) *(to be written)*
9. [Authors and journalist profiles](#9-authors-and-journalist-profiles) *(to be written)*
10. [Advertising creatives](#10-advertising-creatives)
11. [Publishing, corrections and takedowns](#11-publishing-corrections-and-takedowns) *(to be written)*
12. [Working across markets](#12-working-across-markets) *(to be written)*

[Change log](#change-log)

## 1. The GoDo editorial workflow at a glance

Lead → draft → edit → publish → newsletter. Story leads arrive in **Newsroom**
(scored automatically each day) and **Curated Links**; a journalist writes the
piece in **Daytona - News** or **Guides**; saving in Sveltia publishes it to the
site within a few minutes; the best of the day is picked up for the newsletter,
with newsletter-only items written in **Newsletter Blocks**. Each step gets its
own section below as it is written up.

## 2. Signing in to Sveltia CMS

*To be written.*

## 3. Writing an article

*To be written: title, summary, topic and subtopic, author, hero image and
thumbnail, body formatting, spot lines for listicles, links.*

## 4. Photos inside an article (Body)

Photos you add to the **Body** — with the image button in the Body toolbar, or
pasted as a `<figure>` — appear at the width of the text column, with rounded
corners and an optional credit underneath. You choose how each photo is
**framed**.

### The three display options

| Option | What readers see | Use it for |
| --- | --- | --- |
| **Fill** (default) | Every photo in the same 16:10 frame, cropped from the centre to fill it. Clean and uniform. | Ordinary photos: food, venues, people, scenery. |
| **Fit** | The same 16:10 frame, but the **whole** photo shows. Leftover space is a soft grey band. | Promos, flyers, posters and logos with words near the edges, which Fill would cut off. |
| **Original** | The photo's own shape, with nothing cropped. It is never enlarged past its real size; very tall photos are capped at 80% of the screen height. | Wide banners, tall posters, screenshots, maps, anything whose shape matters. |

If you're not sure: **Fill** for photos, **Fit** or **Original** for anything
with text on it.

### Set it for the whole article

1. Open the article in Sveltia (**Daytona - News** or **Guides**).
2. Find **Inline Photo Display**, next to the image fields.
3. Pick **Fill**, **Fit** or **Original**, then **Save**.

Every photo in the Body uses that option. Leaving the field empty is the same
as **Fill**. Articles written before this option existed stay on Fill, so they
look exactly as they did.

### Set it for one photo

One photo can differ from the rest of the article.

**Photo added with the Body image button:** add `{fit}`, `{original}` or
`{fill}` at the very end of its **alt text** (the image description).

```markdown
![Eat, Rock & Be Merry holiday dinner at Hard Rock {original}](/images/hard-rock-christmas-2026.webp)
```

The `{…}` tag is removed before the page is published: readers and screen
readers only hear "Eat, Rock & Be Merry holiday dinner at Hard Rock".

**Photo pasted as HTML** (`<figure><img …>`): add `data-display="fit"` (or
`original`, `fill`) to the `<img>`.

```html
<figure><img src="/images/hard-rock-christmas-2026.webp" alt="" data-display="original"><figcaption>Courtesy Hard Rock</figcaption></figure>
```

A photo's own setting always wins over the article's setting.

### Captions and photo credits

These work the same in all three options. The caption always lines up exactly
under the photo.

- **Title:** `![Alt text](/images/photo.jpg "Photo by Jane Doe")`
- **Italic line** directly under the image: `*Photo courtesy of Jane Doe*`
- **Pasted HTML:** `<figcaption>Courtesy Hard Rock</figcaption>` inside the
  `<figure>`

### Photo tips

- Upload photos at least **1,200 px wide**. Fill and Fit stretch smaller
  photos to the column width, so they can look soft; Original never stretches.
- Promos and flyers from businesses often have text right at the edge. Check
  the preview; if words are cut off, switch that photo to **Fit** or
  **Original**.
- Write real alt text (what the photo shows) for every photo. Add the `{fit}`
  or `{original}` tag after it, never instead of it.

### Example: "Christmas Dinner Without the Dishes"

The Hard Rock promo is a wide 2:1 banner with "EAT, ROCK & BE Merry!" running
to its left edge. On **Fill**, the 16:10 frame cut off the "E" of "EAT". It
now uses **Original** (`data-display="original"`), so the whole banner shows
at its real size. The other photos in the article stay on Fill.

### Permission and relevance (every photo, every placement)

These rules apply to every photo GoDo publishes, in every market: in an
article, on a page, in a newsletter block and in the automated newsletter.

1. **Permission first.** Publish a photo only when we have documented
   permission to use it. Record five things: who holds the rights (the
   photographer or organization), the basis (staff photo, licensed, written
   permission), who confirmed it, the date, and where the evidence is kept
   (the email, contract or file). "It was on their website" or "they posted
   it on Facebook" is not permission. Another outlet's photo is never ours
   to reuse, even with a credit line.
2. **Relevant, not merely available.** A photo must show what the story is
   about: the people, place or event in it. A good-looking local photo
   that is about something else misleads readers. Do not use a concert
   crowd on a flooding story or a beach sunset on a crime story.
3. **No stock photos on hard news.** Weather emergencies, crashes, crimes,
   fires and other public-safety stories run only with a photo of the
   actual scene or subject, never a file photo.
4. **No photo is fine.** A story without a photograph is always acceptable,
   and it is better than one with the wrong photograph. Leave the image
   field empty.

### File photos in the newsletter

When the newsletter's lead story has no photo we may use, the builder can
show a **File photo** (captioned "File photo") from GoDo's own photo bank,
`public/images/newsletter-fallbacks/photos.json` in the godoevents-site
repository. It follows the rules above automatically:

- A bank photo is used **only if its permission record is complete**
  (holder, basis, confirmed by, date, record). An entry without one is
  skipped. To pull a photo without deleting it, set `"enabled": false`.
- Each bank photo lists the story **topics** it fits and the **subjects**
  a story must mention (for example "Bandshell"). The builder uses it only
  when the lead matches both.
- Weather and public-safety leads **never** get a file photo.
- If no bank photo fits, the lead runs **without a photo**.

To add a photo to the bank, send the editor the photo (at least 1,200 px
wide), its alt text, the topics and subjects it fits, and its permission
record. The run log says why each bank photo was or wasn't used
("not eligible: no documented publication permission").

**Current status (21 Dec 2026):** the only bank photo, a sunset concert
crowd at the Daytona Beach Bandshell, is **disabled** until its publication
permission is documented. Until then the newsletter uses no file photos.

## 5. Guides, DIY guides and The Find

*To be written. The DIY guide **Cities** field must not be left empty, or the
guide is hidden on every feed.*

## 6. Events

*To be written.*

## 7. Newsroom leads and curated links

*To be written.*

## 8. Newsletter blocks

*To be written.*

## 9. Authors and journalist profiles

"Staff" is a valid author and is shown as plain text; any other author links
to their journalist profile if one exists.

### Choosing the author of an article

In the article editor, open **Author** and pick the writer's name. The list is
the same in every market. The name you pick is the byline, and it links to the
writer's profile page (for example `/journalists/charles-king/`).

**Film & Entertainment: Sean Mallon.** For a GoDo at the Movies review, set
**Author** to **Sean Mallon**. His byline links to his contributor profile at
`/journalists/sean-mallon/`, which works for articles in any market,
GoDoAsheville included.

Sean has no GitHub or CMS account. He sends his review to an editor, who
enters it in Sveltia with **Author** set to Sean Mallon and publishes it after
the usual edit. (A secure contributor submission and approval form is on the
roadmap.)

### Profiles

Profiles live in **Journalists**. Each one has a Name, Photo, **Role / Title**
(shown as the badge above the name on the profile page, such as "Newsletter
Editor" or "Film & Entertainment Contributor") and a Bio. **Featured on
Homepage** adds the person to the Editorial Team sidebar.

The Name in a profile must match the name in the Author list exactly. A new
writer needs both: a developer adds the name to the Author list (and to the
site's author roster), and an editor creates the profile in **Journalists**.
Contributors never need repository access to be credited.

### Movie reviews: Culture → Cinema

Film reviews and movie coverage go under **Category: Culture** and
**Subtopic: Cinema**. The article's breadcrumb then links to that market's
Cinema page (for example `/daytona/culture/cinema/`), which lists every Cinema
article in the market. The Cinema page appears once the first Cinema article
is published there.

### GoDo at the Movies (planned)

GoDo at the Movies is GoDo's network-wide movie review series. Until its
dedicated features ship, write a review as a normal article:

- Author: the reviewer; Category **Culture**; Subtopic **Cinema**.
- Add the tags `GoDo at the Movies` and `Movie Reviews`.
- Put the score in the text (for example "8.8/10") and say "spoiler-free" at
  the top if it is.
- Reviews are editorial. Leave **Sponsorship Tier** at *None (editorial)*.
  Theaters and studios never pay for a review or its score.

The planned version adds Sveltia fields for the score, rating card, ranking
cards, spoiler labels, film details, showtime links and a series page, so no
one has to write HTML. This section will be rewritten when those fields ship.

## 10. Advertising creatives

Ads are managed in **Advertisements**. Every placement shows the advertiser's
creative **whole**: nothing is cropped, stretched or zoomed on hover. A creative
that isn't the slot's shape sits inside the slot on a light tint, so the
closer it is to the recommended size, the bigger it looks.

| Placement (Ad Type) | Where it appears | Recommended creative |
| --- | --- | --- |
| Sidebar Ad | Article and guide sidebars; up to 3 rotate | 600×400 px (3:2) |
| In-Feed Ad | Every 4th card in the home and topic feeds | 800×600 px (4:3) |
| Banner | Full-width strip; the tagline runs underneath | 1200×300 px (4:1); never shown taller than 250 px |
| Guides Hub Strip | "Featured Sponsors" on the Guides page | 800×600 px (4:3) |
| Guide / article sponsor card | Sponsor box at the end of a guide or article | Guides 600×800 px (3:4); articles 800×500 px (16:10) |

Keep important text and logos away from the very edge, and check the live
page after saving.

## 11. Publishing, corrections and takedowns

*To be written.*

## 12. Working across markets

*To be written. Photo display options, ad rules and author rules in this
manual apply to every market.*

## Change log

- **2026-12-16:** Manual started. Added section 4 (inline photo display:
  Fill / Fit / Original) and section 10 (advertising creatives shown whole in
  every placement).
- **2026-12-18:** Section 9: choosing an author, profile roles, the
  Film & Entertainment contributor, the Culture → Cinema subtopic and planned
  GoDo at the Movies reviews.
- **2026-12-21:** Section 4: permission and relevance rules for every
  photo; file photos in the newsletter (permission record required, must fit
  the story, never on hard news, no photo when none fits). Bandshell file
  photo disabled until its permission is documented.

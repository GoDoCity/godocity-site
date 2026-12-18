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
4. [Photos inside an article (Body)](#4-photos-inside-an-article-body)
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

### GoDo at the Movies: writing a movie review

GoDo at the Movies is GoDo's network-wide movie review series. It works the
same in every market. Everything is a Sveltia field: no HTML.

1. Write the article as usual: **Author** = the reviewer, **Category**
   Culture, **Subtopic** Cinema, **Sponsorship Tier** *None (editorial)*.
2. **Series:** choose *GoDo at the Movies*. The article gets the series badge
   under the headline and appears on the market's Movies page
   (`/<market>/movies/`, e.g. `/daytona/movies/`) and on the network page
   `/movies/`.
3. Open **Movie review (GoDo at the Movies)** and fill in what you have. Only
   **Film title** is needed; the rest is optional:
   - **Score out of 10** (e.g. 8.8): a score chip appears near the headline
     and the verdict card shows the score with a progress bar. Leave empty for
     no score.
   - **Verdict (one line)**, at most 140 characters, and **Verdict summary**
     (two or three sentences) fill the final verdict card at the end.
   - **Spoilers:** Spoiler-free (green badge, the default), Mild spoilers
     (amber) or Spoilers ahead (red).
   - **Release year, Poster, Director(s), Starring, Runtime, MPA rating,
     Genres, Trailer link, Seen at:** the movie box above the article text.
   - **Where to see it:** one row per theater, with a link to *the theater's
     own page* for the film. Plain links only: no affiliate codes, and
     theaters never pay to be listed.
4. **Rankings (numbered cards)** + **Rankings heading**: optional numbered
   cards after the article (e.g. "My Avengers Rankings"). They work on any
   article, not only reviews. The reviewed film's own card is highlighted.
5. **Hero Image Credit:** who made the hero image, where it came from and the
   usage permission (Our photo, Licensed, Publicity / press kit, Used with
   permission, Creative Commons, Public domain). It shows under the hero. Use
   only images we have the right to use.

Don't repeat the score, verdict or ranking list in the Body: the cards show
them.

**Independence.** A review can't be sponsored. If a review has a Sponsorship
Tier other than *None*, the site refuses to build it and says why. Reviews
never show a "Presented by" sponsor card. Studios, distributors and theaters
never pay for a review, its score or its placement.

**Series page copy.** The Movies page intro, tagline, header image and
independence note are in **Series pages → GoDo at the Movies**.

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
- **2026-12-18 (GoDo at the Movies):** Section 9 rewritten for the review
  fields: Series, Movie review, Rankings, Hero Image Credit, Series pages.

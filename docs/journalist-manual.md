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
7. [Newsroom leads and curated links](#7-newsroom-leads-and-curated-links)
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

> Parts of this section describe GoDo News Radar, which goes live with
> godoevents-site's News Radar pull requests. Until then, the queue works as
> before; the rules on copying, paywalls and blurbs apply already.

### Where stories come from

Each morning, before the 5:30 AM newsletter build, the newsroom reads local
news feeds and city press releases, writes a short summary of each new item
and puts it in the **newsroom queue** (`/newsroom/queue` on the events site).
The best items are scored again as **Newsroom** leads in Sveltia. The
newsletter only uses stories whose status is **Draft** or **Approved**. It
never uses **Flagged** or **Rejected** ones.

### Statuses in the queue

| Status | What it means | What you do |
| --- | --- | --- |
| Draft | Written automatically; eligible for the newsletter | Read it; **Approve**, **Flag** or **Reject** |
| Approved | An editor has checked it | Nothing more |
| Flagged | Held for a person: see the red reason chip | Read the reason, then Approve it or leave it held |
| Rejected | Not for us (out of area, crime blotter, too thin, …) | Nothing; set it back to Draft only to undo a mistake |

Common reasons on a **Flagged** item:

- **link only: publisher allows headline and link only.** The publisher does
  not permit AI summaries of its copy. If the story matters, write your own
  short blurb from the facts and link to the original. Never paste the
  publisher's text.
- **follow up: same … already sent …** The story repeats something a recent
  edition already ran (within 7 days), with nothing confirmed and new. Approve
  it only if it adds a real development (an arrest, a death, a reopening, an
  official confirmation, a cause, a cost) and say what is new in the headline.
  "May", "possibly", "reportedly" or "no arrests yet" is not a development.
- **budget held: monthly AI budget reached** (or "AI spend ledger
  unavailable"). The story was not summarized because the market's AI budget
  for the month is used up, or the system could not confirm what had been
  spent. Nothing is lost: the headline and link are kept for you. Write it up
  by hand if it is worth it, and tell the editor if you see many of these.
- **Too little text to summarize.** Some feeds give only a headline. Check the
  original and write it up by hand if it is worth it.

### Copying, paywalls and sources

- Use the publisher's **headline, a short excerpt and a link**. Never copy
  their article text.
- Don't work around a paywall or a sign-in wall. If the only source is
  paywalled, look for a free primary source first: the city or county press
  release, the sheriff's office, the National Weather Service, the school
  district, the court record. Link to that.
- Prefer the **primary source** (the agency that made the decision or issued
  the alert) over a station's write-up of it.
- New sources are added only after the publisher's permission for headline,
  excerpt, link and AI use is recorded. To suggest one, send the editor the
  site and its RSS link. Don't add it yourself.

### Curated links (feedless sources such as the News-Journal)

Some important outlets have no feed we may use. For those, a journalist adds a
**Curated Link** in Sveltia:

1. **Curated Links → New Curated Link.**
2. **Title:** your headline, in your own words.
3. **Original Source Name:** the outlet you are crediting.
4. **Outbound Link URL:** the full link to the original story.
5. **Custom Blurb / Summary:** 30–45 words, written by you. Don't paste the
   source's text. Long blurbs that wrap onto several lines are fine.
6. **Category:** Community, Business or Government. **City:** the market.
7. **Status:** leave it on **Draft** while you work; set **Ready for Queue**
   when it should go in. The next morning's newsroom run adds it to the queue
   as **Approved**.

A curated link counts as a source story like any other: the newsletter will
not repeat it in a later edition.

**Coming with GoDo News Desk (not live yet): duplicate checks and the
follow-up override.** Curated links will get the same duplicate checks as
everything else. If your link repeats a story already in the queue, or one
sent in the last 7 days, it goes in as **Flagged** instead of Approved.

When the repeat is intentional (a real follow-up), open it in the **queue**,
where you are signed in, and press **Approve as follow-up**. Write what is
new in at least 8 words, e.g. "Council voted on the plan after our 16 Dec
story". The system records your sign-in, the time and your reason. You don't
type your name. An override never gets around a publisher's restrictions or
an embargo, and the same link entered twice is refused: edit the first one
instead.

### News Desk leads from email (coming; not live yet)

Good leads arrive by email from the CVB, chambers of commerce, individual
hotels and resorts, cities and the county, colleges and schools, and
cultural organisations. (The local Hotel/Motel Association is no longer
operating, so hotel news comes from each property directly.) GoDo News Desk will bring them into the queue. **Nothing
connects to anyone's inbox:** you read the email and enter the lead by hand.

**Remember that this site's repository is public.** Anything saved in
Sveltia is visible to anyone at once, and stays visible in its history even
if you delete it. So:

- **Sveltia (News Desk Leads)** is only for leads that are already public
  and not embargoed. It holds only the market, category, headline, your
  30–45 word blurb, the sender (picked from the list) and the public link.
- **The queue's "Add News Desk lead" form** (signed in) is for everything
  else, and it is the only place for:
  - the email subject and the date you received it;
  - an embargo;
  - anything you were told privately.
  Those details stay in a private table that only editors can see. They
  never appear on the site, in the newsletter or in any public file.
- Never paste an email, a contact's name, email address or phone number,
  or a subscriber link into either.

Steps:

1. **Find the public page:** the press release, event page or web version
   of the newsletter on the sender's own site. No public page means no lead.
   Don't use "view in browser" or unsubscribe links: they carry your
   personal subscriber code.
2. **Check it says what you will say.** Prefer the primary source (the
   city's own release over a chamber newsletter quoting it).
3. **Enter it** in Sveltia or the queue form, as above, and tick **I verified
   this on the public page**.
4. **It arrives in the queue as Flagged**, reason "awaiting editorial
   approval". An editor must approve every email lead. No exceptions, and
   the PM reviews this after four weeks.
5. **Duplicates:** the reason chip says if the lead matches something in
   the queue, on the events feed or sent recently. Approve it only as a
   follow-up, as above.

**Approve can be refused, on purpose.** The system will not let anyone
approve a story when:
- the publisher doesn't allow its headline or link;
- it would show publisher text that is not allowed;
- the sender's permission has expired;
- the embargo hasn't lifted;
- its photo isn't cleared;
- it is an un-explained duplicate.

The Approve button shows why. For an embargoed lead, use **Approve for
after the embargo**: it runs only once the embargo lifts. The same checks run
again when the newsletter is built and the site is published, so a
permission that expired after you approved a story still stops it.

**Editing a story that is already approved.** The same checks run on every
save. If your edit would break a rule, it is refused and the story stays as
it was. Examples:
- pasting publisher text into a link-only story;
- swapping in a photo that isn't cleared;
- pointing the link somewhere not allowed;
- moving the embargo later;
- moving the story to another market.
Every accepted edit records who made it and when. If a partner withdraws
permission after a story was approved, the story goes back to **Flagged**
with the reason, if it hasn't been sent yet.

**Hotels and resorts are businesses.** Their news (an opening, a
renovation, an event the public can attend) goes through the same approval
as everyone's. Rates, promotions and packages with no news value are
advertising: reject them or pass them to sales, never run them as news.

**Senders and permission.** Dale handles every relationship with partners
and every permission. Outreach to partners is run separately, outside the
newsroom systems. The CVB was contacted on 17 Dec 2026, and others will
follow gradually. Don't contact a partner about reusing their material
yourself; send Dale the organisation's name, its website and the newsletter
you receive. A lead from a sender without documented permission stays
flagged and cannot be approved until Dale records the permission.

### Photos and ready-to-use content from partners (coming; not live yet)

Some partners, starting with the CVB, offer photography and ready-to-use
text. **Never upload partner photos to Sveltia** (they would become public
in the repository) and never take them from a partner's website or social
media. They are registered in the queue as **Media Assets**, each with:

- **Credit line** (required), exactly as the partner asks, e.g. "Photo:
  Daytona Beach Area CVB". It prints wherever the photo is used.
- **Channels:** site, newsletter, social. It is used only where ticked.
- **Cropping:** if cropping isn't allowed, the photo is only resized.
- **Redistribution:** if not allowed, it stays out of feeds and exports.
- **Expiry:** after that date it is removed from our site and image
  server and is no longer used in new pages or editions.
- **Hosting:** the original is kept privately. A published copy is served
  by us only if the partner allows copies; otherwise it loads from the
  partner's own link.

Ready-to-use text runs word for word only when the partner allows it, always
with its attribution, and only after an editor approves it.

**What we can't take back.** When a photo expires or a partner withdraws
it, we stop serving it and stop using it, within a day. We **cannot** recall
copies already outside our control, so never promise a partner that we can:
- newsletters already delivered (email services keep their own copies of
  images);
- images readers saved or screenshotted;
- copies search engines or social previews made earlier.

## 8. Newsletter blocks

*To be written.*

## 9. Authors and journalist profiles

*To be written. "Staff" is a valid author and is shown as plain text; any
other author links to their journalist profile if one exists.*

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

*To be written in full.* Photo display options, ad rules and author rules in
this manual apply to every market.

**Coverage areas.** Each market's newsroom has three coverage areas:

- **Primary:** the core readership area. Always local.
- **Secondary:** the rest of the home county or metro. Local.
- **Regional:** neighbouring areas. Used selectively: only when the story also
  touches the primary or secondary area, or affects readers there (a shared
  highway, a storm or evacuation, a beach or water issue, a shared hospital
  or college).

For GoDoDaytona, primary is Greater Daytona Beach (Daytona Beach, Daytona
Beach Shores, Ormond Beach, Port Orange, Holly Hill, South Daytona, Ponce
Inlet), secondary is the rest of Volusia County, and regional is Flagler
County. A Palm Coast council item is not a GoDoDaytona story; an I-95
closure near Palm Coast is.

## Change log

- **2026-12-16:** Manual started. Added section 4 (inline photo display:
  Fill / Fit / Original) and section 10 (advertising creatives shown whole in
  every placement).
- **2026-12-17:** Section 7 written (newsroom queue statuses; held follow-ups,
  link-only and budget-held items; copying and paywall rules; curated links).
  Section 12: primary, secondary and regional coverage areas. Goes live with
  GoDo News Radar (godoevents-site).
- **2026-12-17 (later):** Section 7: drafted procedures for News Desk email
  leads, partner photos and ready-to-use content, and the follow-up override
  (signed-in override in the queue; private details only in the queue form,
  because this repository is public; approval refusals). Each is marked
  "coming; not live yet" until it is built.
- **2026-12-17 (round 3):** Section 7: editing approved stories is checked too;
  hotels and resorts directly (the Hotel/Motel Association is no longer
  operating); outreach run separately, CVB contacted 17 Dec; what can and
  cannot be recalled when a partner photo expires.

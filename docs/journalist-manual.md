# GoDo journalist manual

How-to notes for writing in Sveltia CMS (`/admin/`). Applies to every GoDoCity
market.

## Photos inside an article (Body)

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

## Advertising creatives (for reference)

Sidebar ads are shown **whole** inside a 3:2 frame (600×400 px recommended).
A creative of another shape is never cropped; it sits inside the frame on a
light tint. The same applies to the Guides page ad strip (4:3 frame).

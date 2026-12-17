// Editorial inline images for CMS article bodies (news posts, guides, DIY…).
//
// Sveltia's Body toolbar inserts plain Markdown images: ![Alt](/images/x.jpg).
// Markdown wraps each one in a <p>, which gives the photo paragraph spacing and
// no caption slot. This plugin rewrites every paragraph that holds nothing but
// one image into
//
//   <figure class="md-figure">
//     <img class="md-img" loading="lazy" decoding="async" …>
//     <figcaption class="md-caption">…</figcaption>   (only when there is one)
//   </figure>
//
// The caption comes from, in order:
//   1. an italic line directly under the image (no blank line between)
//   2. the image title:          ![Alt](/images/x.jpg "Photo by Jane Doe")
//   3. an italic paragraph right after the image (blank line between):
//        ![Alt](/images/x.jpg)
//        *Photo courtesy of Jane Doe*
//
// Hand-written HTML figures — <figure><img …><figcaption>…</figcaption></figure>,
// which editors paste into the Body — get the same classes, so they size and
// caption exactly like Markdown images.
//
// Every other image in the body (inside lists, mixed with text) still gets
// loading="lazy" + decoding="async". Images with an inline style attribute
// are hand-tuned HTML and are never wrapped. Styling lives in
// src/styles/global.css ("Inline article images").
//
// Display mode — how each figure's photo is framed (global.css):
//   fill      16:10 frame, cropped to fill it (object-fit: cover). Default.
//   fit       same 16:10 frame, whole photo shown, letterboxed (contain).
//   original  the photo's own proportions, never upscaled, never cropped.
// The article sets it with the Sveltia "Inline Photo Display" field
// (frontmatter imageDisplay); one photo overrides it with a tag at the end of
// its alt text — ![Hard Rock holiday menu {fit}](/images/x.jpg) — or, in
// pasted HTML, data-display="fit" on the <img> or <figure>. The tag is
// removed from the alt text. Fill adds no class, so pages without the field
// render exactly as before; fit/original add md-figure--fit / --original.
//
// Raw HTML in Markdown is a single opaque "raw" node until rehype-raw parses
// it, and Astro only runs rehype-raw AFTER user plugins. The default export
// therefore parses it first; without that, pasted <img> tags were never seen
// and rendered at their natural pixel size (a 2040px logo in a 945px column).
import rehypeRaw from "rehype-raw";
import { visit, SKIP } from "unist-util-visit";

const CAPTION_MAX = 240; // a longer italic paragraph is prose, not a credit

const DISPLAY_MODES = new Set(["fill", "fit", "original"]);
const ALT_TAG = /\s*\{\s*(fill|fit|original)\s*\}\s*$/i;

/** "Fit", " original " → "fit" / "original"; anything else → null. */
function displayMode(v) {
  const m = String(v ?? "").trim().toLowerCase();
  return DISPLAY_MODES.has(m) ? m : null;
}

/**
 * This photo's mode: its own alt-text tag or data-display, else the article's.
 * Strips the alt tag and the data attribute so neither reaches the page.
 */
function photoMode(img, figure, articleMode) {
  let mode = null;
  const alt = img.properties.alt;
  if (typeof alt === "string" && ALT_TAG.test(alt)) {
    mode = displayMode(alt.match(ALT_TAG)[1]);
    img.properties.alt = alt.replace(ALT_TAG, "");
  }
  for (const el of [img, figure]) {
    if (!el) continue;
    const own = displayMode(el.properties.dataDisplay);
    delete el.properties.dataDisplay;
    if (!mode && own) mode = own;
  }
  return mode ?? articleMode;
}

function applyMode(figure, mode) {
  if (mode && mode !== "fill") addClass(figure, `md-figure--${mode}`);
}

const isWhitespace = (n) => n.type === "text" && !n.value.trim();
const isEl = (n, tag) => n && n.type === "element" && n.tagName === tag;

function addClass(node, cls) {
  const cur = node.properties.className;
  const list = Array.isArray(cur) ? cur : cur ? String(cur).split(/\s+/) : [];
  if (!list.includes(cls)) list.push(cls);
  node.properties.className = list;
}

function textLength(node) {
  if (node.type === "text") return node.value.length;
  return (node.children || []).reduce((s, c) => s + textLength(c), 0);
}

/** A paragraph that is exactly one <em> (whitespace aside), short enough to be a credit. */
function captionFromParagraph(p) {
  if (!isEl(p, "p")) return null;
  const kids = p.children.filter((c) => !isWhitespace(c));
  if (kids.length !== 1 || !isEl(kids[0], "em")) return null;
  if (textLength(kids[0]) > CAPTION_MAX) return null;
  return kids[0].children;
}

/** Use in astro.config: markdown.rehypePlugins = rehypeEditorialImages (raw HTML parsed first). */
export default [rehypeRaw, editorialImages, spotLines];

// ── Listicle spot lines ──────────────────────────────────────────────────
// Roundups and guides introduce each place with one line:
//   [AB Pho & Deli](https://…), 312 S. Peninsula Dr. | Vietnamese
//   **Bee Fly Café**, 114 Live Oak St. | Café
// A paragraph counts as a spot line only when it is exactly: one <a> or
// <strong> name, then plain text holding a " | " category separator, short
// (≤ SPOT_META_MAX chars). Body copy never has that shape, so it is left
// alone. Output: <p class="spot-line"><a class="spot-name">…</a><span
// class="spot-meta">, 312 S. Peninsula Dr. | Vietnamese</span></p>, styled
// in global.css ("Listicle spot lines").
const SPOT_META_MAX = 140;

function spotLines() {
  return (tree) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "p") return;
      const kids = node.children.slice();
      while (kids.length && isWhitespace(kids[0])) kids.shift();
      const [name, ...rest] = kids;
      if (!isEl(name, "a") && !isEl(name, "strong")) return;
      if (!rest.length || !rest.every((c) => c.type === "text")) return;
      const meta = rest.map((c) => c.value).join("");
      if (!/\S\s*\|\s*\S/.test(meta) || meta.length > SPOT_META_MAX || /\n/.test(meta.trim())) return;
      if (!/^\s*[,|–—-]/.test(meta)) return; // must continue the name: ", address | …" or " | category"
      addClass(node, "spot-line");
      addClass(name, "spot-name");
      node.children = [
        name,
        { type: "element", tagName: "span", properties: { className: ["spot-meta"] }, children: [{ type: "text", value: meta }] },
      ];
      return SKIP;
    });
  };
}

function editorialImages() {
  return (tree, file) => {
    // Astro puts the entry's frontmatter on the vfile before user plugins run.
    const articleMode = displayMode(file?.data?.astro?.frontmatter?.imageDisplay) ?? "fill";

    // Pass 1: lazy-load every image in the body.
    visit(tree, "element", (node) => {
      if (node.tagName !== "img") return;
      node.properties = node.properties || {};
      if (node.properties.loading == null) node.properties.loading = "lazy";
      if (node.properties.decoding == null) node.properties.decoding = "async";
    });

    // Pass 2: hand-written <figure> holding one image (+ optional figcaption).
    visit(tree, "element", (node) => {
      if (node.tagName !== "figure") return;
      const kids = node.children.filter((c) => !isWhitespace(c));
      const imgs = kids.filter((c) => isEl(c, "img"));
      const rest = kids.filter((c) => !isEl(c, "img") && !isEl(c, "figcaption"));
      if (imgs.length !== 1 || rest.length || imgs[0].properties.style) return;
      addClass(node, "md-figure");
      addClass(imgs[0], "md-img");
      for (const c of kids) if (isEl(c, "figcaption")) addClass(c, "md-caption");
      applyMode(node, photoMode(imgs[0], node, articleMode));
      return SKIP;
    });

    // Pass 3: image-only paragraphs → <figure>, pulling in the caption.
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "p" || !parent || index == null) return;

      const kids = node.children.filter((c) => !isWhitespace(c) && !isEl(c, "br"));
      const img = kids[0];
      if (!isEl(img, "img") || img.properties.style) return;

      let caption = null;
      if (kids.length === 2) {
        // ![Alt](src)\n*Credit*  →  same paragraph: img, "\n", em
        const em = kids[1];
        if (!isEl(em, "em") || textLength(em) > CAPTION_MAX) return;
        caption = em.children;
      } else if (kids.length !== 1) {
        return; // image mixed with prose: leave it inline
      }

      // Title attribute: moved into the caption, not left as a hover tooltip.
      const title = img.properties.title;
      delete img.properties.title;
      if (!caption && title) caption = [{ type: "text", value: String(title) }];

      // ![Alt](src)  <blank line>  *Credit*  →  caption is the next sibling paragraph.
      let removeNext = 0;
      if (!caption) {
        let j = index + 1;
        while (j < parent.children.length && isWhitespace(parent.children[j])) j++;
        const fromNext = captionFromParagraph(parent.children[j]);
        if (fromNext) {
          caption = fromNext;
          removeNext = j - index;
        }
      }

      addClass(img, "md-img");
      const figure = {
        type: "element",
        tagName: "figure",
        properties: { className: ["md-figure"] },
        children: [img],
      };
      if (caption) {
        figure.children.push({
          type: "element",
          tagName: "figcaption",
          properties: { className: ["md-caption"] },
          children: caption,
        });
      }

      applyMode(figure, photoMode(img, null, articleMode));
      parent.children.splice(index, 1 + removeNext, figure);
      return [SKIP, index + 1];
    });
  };
}

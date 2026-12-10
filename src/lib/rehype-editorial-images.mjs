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
// Every other image in the body (inside lists, mixed with text, raw HTML)
// still gets loading="lazy" + decoding="async". Images with an inline style
// attribute are hand-tuned HTML and are never wrapped. Styling lives in
// src/styles/global.css ("Inline article images").
import { visit, SKIP } from "unist-util-visit";

const CAPTION_MAX = 240; // a longer italic paragraph is prose, not a credit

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

export default function rehypeEditorialImages() {
  return (tree) => {
    // Pass 1: lazy-load every image in the body.
    visit(tree, "element", (node) => {
      if (node.tagName !== "img") return;
      node.properties = node.properties || {};
      if (node.properties.loading == null) node.properties.loading = "lazy";
      if (node.properties.decoding == null) node.properties.decoding = "async";
    });

    // Pass 2: image-only paragraphs → <figure>, pulling in the caption.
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

      parent.children.splice(index, 1 + removeNext, figure);
      return [SKIP, index + 1];
    });
  };
}

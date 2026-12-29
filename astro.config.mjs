import { defineConfig } from "astro/config";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import rehypeEditorialImages from "./src/lib/rehype-editorial-images.mjs";
import seoFiles from "./src/integrations/seo-files.mjs";
import { CITY_CONFIGS } from "./src/lib/cityConfigs.js";
import { brandFor } from "./src/lib/seo/site.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Match Astro's slug normalization: remove apostrophes and curly single quotes
function normalizeSlug(s) {
  return s.replace(/['‘’]/g, "");
}

function generateRedirects() {
  return {
    name: "generate-redirects",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        const postsDir = join(__dirname, "src/content/posts");
        const lines = [];

        // Hand-maintained rules (public/_redirects) come first — this hook
        // overwrites the copy Astro placed in dist, so merge them back in.
        // Currently: /daytona/events → unified GoDoEVENTS hub.
        const staticRedirects = join(__dirname, "public/_redirects");
        if (existsSync(staticRedirects)) {
          const manual = await readFile(staticRedirects, "utf-8");
          lines.push(...manual.split("\n").map(l => l.trimEnd()).filter(Boolean));
        }

        // Posts in src/content/posts/daytona/ — slug = "daytona/<name>"
        const daytonaDir = join(postsDir, "daytona");
        if (existsSync(daytonaDir)) {
          const files = await readdir(daytonaDir);
          for (const file of files.sort()) {
            if (!file.endsWith(".md") && !file.endsWith(".mdx")) continue;
            const slug = normalizeSlug(file.replace(/\.(mdx?)$/, ""));
            lines.push(`/daytona/${slug}/ /daytona/posts/${slug}/ 301`);
          }
        }

        // Root-level posts that have city: daytona in frontmatter
        const rootFiles = await readdir(postsDir);
        for (const file of rootFiles.sort()) {
          if (!file.endsWith(".md") && !file.endsWith(".mdx")) continue;
          const content = await readFile(join(postsDir, file), "utf-8");
          const match = content.match(/^---[\s\S]*?^---/m);
          if (!match) continue;
          const fm = match[0];
          if (!/^city\s*:\s*['"]?daytona['"]?\s*$/im.test(fm)) continue;
          const slug = normalizeSlug(file.replace(/\.(mdx?)$/, ""));
          lines.push(`/daytona/${slug}/ /daytona/posts/${slug}/ 301`);
        }

        if (lines.length > 0) {
          const outPath = fileURLToPath(new URL("_redirects", dir));
          await writeFile(outPath, lines.join("\n") + "\n", "utf-8");
          console.log(`[generate-redirects] Wrote ${lines.length} redirect rules → ${outPath}`);
        }
      },
    },
  };
}

// Email-safe JPEG twins: every dist/images/**/*.webp gets a sibling .jpg.
// The GoDoDaytona newsletter (godoevents-site scripts/build-newsletter.ts)
// swaps a CMS hero's .webp for this .jpg, because Outlook for Windows and
// some older mail clients can't render WebP and show a broken image.
// Site pages keep serving the WebP.
function emailJpegTwins() {
  return {
    name: "email-jpeg-twins",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        let sharp;
        try {
          sharp = (await import("sharp")).default;
        } catch {
          // Never fail a deploy over this: the newsletter keeps the WebP when no twin exists.
          console.warn("[email-jpeg-twins] sharp unavailable — no JPEG twins this build");
          return;
        }
        const root = join(fileURLToPath(dir), "images");
        if (!existsSync(root)) return;
        const webps = [];
        const walk = async (d) => {
          for (const e of await readdir(d, { withFileTypes: true })) {
            const p = join(d, e.name);
            if (e.isDirectory()) await walk(p);
            else if (/\.webp$/i.test(e.name)) webps.push(p);
          }
        };
        await walk(root);
        let made = 0;
        for (const src of webps) {
          const out = src.replace(/\.webp$/i, ".jpg");
          if (existsSync(out)) continue; // a hand-made JPEG with that name wins
          try {
            await sharp(src).flatten({ background: "#ffffff" })
              .resize({ width: 1200, withoutEnlargement: true })
              .jpeg({ quality: 82, mozjpeg: true }).toFile(out);
            made++;
          } catch (err) {
            console.warn(`[email-jpeg-twins] skipped ${src}: ${err.message}`);
          }
        }
        console.log(`[email-jpeg-twins] ${made} JPEG twin(s) for ${webps.length} WebP image(s)`);
      },
    },
  };
}

export default defineConfig({
  site: "https://godocity.com",
  trailingSlash: "always",
  image: {
    service: {
      entrypoint: "astro/assets/services/noop"
    }
  },
  // Inline Body photos → <figure> + caption, lazy-loaded (see the plugin header).
  markdown: {
    rehypePlugins: rehypeEditorialImages, // [rehype-raw, editorial images]
  },
  // seoFiles runs after generateRedirects: it skips _redirects sources.
  integrations: [generateRedirects(), seoFiles({ markets: new Set(Object.keys(CITY_CONFIGS)), brandFor }), emailJpegTwins()],
});

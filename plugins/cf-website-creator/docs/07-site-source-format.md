# 07 — Site Source Format (plain HTML vs a static site generator)

## The flow is the same either way

Claude **edits the page code directly**, the MCP uploads it as a **draft**, and the owner publishes it from chat or the Cloudflare dashboard. The only question is *what kind of files* Claude edits.

## What Astro / Eleventy are

They are **static site generators**: a build tool that runs on the laptop and turns templates + content into plain HTML/CSS. You write the header/nav/footer **once** in a layout, and each page is a small file holding only its own content. The build combines them into ordinary `.html` files, and those get uploaded. Nothing runs on the server. Visitors get the same static HTML as a hand-written site.

## Example: "Add an Events page"

**Plain HTML** — every page repeats the full head, nav and footer.

| File | Change |
|------|--------|
| `events.html` | New file: copy of head/nav/footer + the content |
| `index.html`, `about.html`, `book.html`, `contact.html` | Add the "Events" link to the nav in **each** |

With 5 files edited, one missed nav link or a mismatched footer makes the site look inconsistent.

**Astro** — a shared layout plus content files.

| File | Change |
|------|--------|
| `src/content/pages/events.md` | New file: title + content in Markdown |
| `src/data/navigation.json` | Add one nav entry |

Two small files change, and the layout guarantees every page matches.

## Comparison

| | Plain HTML (+ Tailwind CLI) | Astro + Tailwind |
|-|-----------------------------|------------------|
| What Claude edits = what's uploaded | Yes | No (build step in between) |
| Shared header/nav/footer | Duplicated in every file | Defined once |
| "Add a page" | Many files | 1–2 files |
| Image optimization | Manual (MCP `add_image` handles it) | Built in |
| Broken markup caught before upload | No | Yes: build fails, so nothing is uploaded |
| Extra tooling | Tailwind CLI only | Node + Astro (Node is already needed for wrangler) |
| Developer learning curve | None | Small: `.astro` files are HTML with a front-matter block |

Eleventy is similar to Astro but older and simpler. Astro has better image handling and Tailwind integration.

## Recommendation

**Astro + Tailwind.** Node is already required for wrangler, and Tailwind already needs a build step. Defining the layout once makes Claude's edits smaller and harder to get wrong. Pages written in Markdown are also readable for the owner if she ever opens one.

Fallback: plain HTML is fine for a PoC with 4–5 pages. Moving to Astro later is mostly copy-paste.

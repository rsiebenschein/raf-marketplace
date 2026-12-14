# 08 — Navigation, Pages & Themes

## Navigation: any menu, any page, any nesting

The owner should be able to say *"Add a menu called Workshops, with a page under it for the spring retreat"*. That means the menu is **data**, not hardcoded HTML.

### Model

| File | Holds |
|------|-------|
| `src/data/navigation.json` | The menu tree: ordered items, each one a **page link**, an **external link** (Amazon, podcast) or a **section** that has children |
| `src/content/pages/**/*.md` | One file per page. The folder path becomes the URL: `workshops/spring-retreat.md` → `/workshops/spring-retreat` |
| `public/_redirects` | Old URL → new URL, so a renamed or moved page doesn't break printed links or the QR code |

A shared layout renders the menu from `navigation.json` on every page: a desktop dropdown and a mobile hamburger menu.

Example tree (as a table, the real file is JSON):

| Menu item | Type | Target |
|-----------|------|--------|
| Home | page | `/` |
| The Book | page | `/book` |
| Workshops | section | — |
| ↳ Spring Retreat | page | `/workshops/spring-retreat` |
| ↳ Online Classes | page | `/workshops/online` |
| Buy on Amazon | external | amazon link |
| Contact | page | `/contact` |

### Rules enforced by the MCP

| Rule | Why |
|------|-----|
| Max depth **2** (menu → submenu). Deeper levels are refused with an explanation | Usable on phones |
| Slugs are generated from titles, lowercase, unique | Clean URLs |
| Renaming or moving a page adds a redirect automatically | The QR code and shared links never break |
| Deleting a page also removes it from the menu, after confirmation | No dead links |
| A page can exist without being in the menu (hidden or landing pages like `/book`) | Flexibility |
| `navigation.json` is validated against a schema before every build | Claude can't produce a broken menu |

### Dedicated MCP tools (instead of free-form file edits)

| Tool | Example request |
|------|-----------------|
| `add_menu_section` | "Add a Workshops menu" |
| `add_page` (title, parent section, position, content) | "Add a page about the spring retreat under Workshops" |
| `move_page` | "Move Online Classes to the top level" |
| `rename_page` | "Call it Events instead of Appearances" |
| `reorder_menu` | "Put Contact last" |
| `add_external_link` | "Add a menu link to my publisher's page" |
| `remove_page` / `remove_menu_item` | "Take down the retreat page" |
| `edit_page_content` | "Add two paragraphs about the venue" |

Structured tools mean Claude doesn't need to know how the menu is stored, and every change passes validation. The general `write_file`/`edit_file` tools remain for styling and anything unusual.

### Page building blocks

Pages are Markdown with a small set of ready-made components Claude can drop in, so a new page always looks like it belongs to the site:

| Block | Use |
|-------|-----|
| Image (with caption, alignment) | Photos, book cover |
| Gallery | Event photos |
| Button / buy-links row | Retailer links |
| Quote / testimonial | Reviews, blurbs |
| Video embed | YouTube interview |
| Event list | Dates, places |
| Columns / card grid | Co-authors, workshops |

## Themes: try 10 looks, pick one

Yes. Astro + Tailwind makes this straightforward.

### How a theme is built

| Layer | Varies per theme | Implementation |
|-------|------------------|----------------|
| Design tokens | Colors, fonts, font sizes, spacing, corner radius, shadows | CSS custom properties per theme (`[data-theme="classic"]`, `[data-theme="garden"]`). Tailwind classes reference the variables, so markup doesn't change |
| Layout variants | Header style (centered logo / left logo / big banner), home hero (photo left / full-bleed / book-cover focus), footer | A few variants per component; each theme picks one |
| Google Fonts | 1–2 fonts per theme | Only the active theme's fonts load in production |

Tokens alone can produce 10 genuinely different looks. Layout variants add a lot of character for little extra work. A reasonable target is 10 themes built from about 3 header × 3 hero × 2 footer variants.

### Theme switcher

| Where | Behavior |
|-------|----------|
| Drafts and local preview | A floating "Theme" picker on every page. Switching is instant and remembered while she browses, so she can compare all pages in each look. `?theme=garden` in a link opens a draft in that theme, handy for sending to a friend for a second opinion |
| Live site | No picker. The theme chosen in `src/data/themes.json` (`active`) is the default (unless she wants visitors to have a light/dark toggle) |

Choosing: *"I like Garden, but with the header from Classic"* → the MCP's `set_theme` tool writes the theme plus any overrides to `src/data/themes.json`, then uploads a draft.

**As built in M3** (D45–D48): blocks are front-matter data in each page (`hero`, `blocks:`), not components inside the Markdown, which makes the embed allow-list enforceable. The picker is shown or hidden in the browser from the address (localhost and draft links only), so the live site is the exact build that was checked as a draft.

**As built in M8** (D72): the library has 10 looks (Classic, Garden, Studio, Coast, Elegant, Sunny, Heritage, Blossom, Minimal, Night), each its own mix of the 3 header × 3 hero × 2 footer variants. Claude picks about three for the draft from their "Good for …" descriptions and the owner's mood answers; `list_themes` offers the rest and `set_theme` adds any of them later. Tests hold every theme to WCAG AA contrast.

### Tools

| Tool | Does |
|------|------|
| `list_themes` | Names + short description of each theme |
| `set_theme` | Sets the active theme, with optional token/variant overrides |
| `customize_theme` | "Make the green a bit darker", "bigger text": overrides tokens without editing theme files |

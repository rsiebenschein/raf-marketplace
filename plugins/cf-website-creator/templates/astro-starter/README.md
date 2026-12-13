# Website source

This website was made with **Raf's Cloudflare Website Creator**. Ask Claude to change it; you don't need to edit these files.

| Where | What |
|-------|------|
| `src/content/pages/` | One Markdown file per page. The folder path is the address (`about.md` → `/about`) |
| `src/data/navigation.json` | The menu (at most two levels) |
| `src/data/themes.json` | The looks (themes) and which one is active |
| `src/data/site.json` | Site name, tagline, contact settings |
| `public/` | Pictures and files served as they are; `public/_redirects` keeps old addresses working |
| `spec/` | What the site is for (`brief.md`), decisions, and an up-to-date summary for any AI |

For developers: `npm ci`, then `npm run dev` for a local preview or `npm run build` for the `dist/` folder that Cloudflare serves (`wrangler.jsonc`).

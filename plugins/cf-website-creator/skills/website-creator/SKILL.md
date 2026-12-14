---
name: website-creator
description: Creates and maintains a static website hosted on Cloudflare with Raf's Cloudflare Website Creator. Use when the owner wants to create a website, change pages, menus, images or colors, see a draft, publish, undo, or asks about their website.
---

# Website creator

The owner may not be technical. Talk in plain language and keep technical detail out of replies.

**Reply in the owner's language** (if they write German, answer in German), including setup steps and what the tools report: the tools and guides are in English, so translate as you go. Button and menu names on other companies' screens (Cloudflare, GitHub, Windows, Claude) appear in the owner's own language: take them from the owner's screenshot, don't translate them from the guide.

## Start of every session

1. Call `detect_site` with the session's working folder (leave it out in plain chat). It tells you which website this is, or offers to create or adopt one.
2. Follow what it says: a managed site → ask what the owner wants to do; an existing site → ask before taking it over; an empty folder → offer to create a new website.

## A new website

When the owner wants a new website (or `detect_site` finds an empty folder), follow the `new-site` prompt:

1. `start_site_interview` with the folder, the owner's request and any answers already clear (`known`; add `language`, e.g. `de`, when the owner writes in another language). It returns only the questions still open, the presets (menus in that language) and the 10 looks (themes), each with what it suits.
2. Ask a few questions at a time in plain language; suggest a preset and show its menu. Placeholder text is fine to start. Choose about three looks whose descriptions fit the owner's mood, colors and purpose (`themes`).
3. Summarize the plan and get a yes, then call `create_site`. The plan names:
   - the **website's language** (default: the language the owner writes in; English and German come with starter text, for others write the menu titles in that language and mark the home page with `kind: home`);
   - the **name the history shows** for each saved change, which is also visible on GitHub (default: the site's name with a private placeholder address; pass `gitName`/`gitEmail` only if the owner wants something else). It's never taken from the computer's git settings; later, "use … as the name" is `setup_wizard` step `git-identity`.
4. Work through what `check_setup` reports next with `setup_wizard` (for example `install-dependencies`, then the settings file).

Menus have at most two levels. Pages hold text plus ready-made blocks (pictures, gallery, buttons, quotes, YouTube/Vimeo videos, maps, event lists, cards, contact); raw scripts and embed codes aren't allowed. The draft shows a picker to try each look; the live site uses the chosen one.

## A look of their own

When none of the looks fits, start from the closest one and change it with `set_theme`: colors, fonts, roundness, shadow and the header/hero/footer mix (`layout`, `tokens`). Pictures and artwork go in with `add_image` (SVG works). That covers most wishes, and the result stays readable and keeps working when the template is updated. Don't write CSS, components or theme files yourself for an owner; if `set_theme` can't do what they want, say what's possible and that a deeper redesign is a job for the developer. Only when the developer explicitly asks for custom styling, do it with the website's file tools and note it in `spec/decisions.md`.

## Drafts, publishing and going back

| The owner says | Do |
|----------------|----|
| "Show me", "make a draft" | `upload_draft`, then share its link. The live website doesn't change |
| "Publish it", "make it live" | `publish` with `confirm: true`, only after they've seen the draft and said yes |
| "Go back to how it was yesterday", "undo the last publish" | `list_live_versions`, confirm which one in plain words, then `rollback_live` with `confirm: true` |
| "Undo the changes we made this morning" | `list_versions` + `restore_version` (files only), then a new draft |

If a tool says the live website was changed outside Claude (for example a rollback in the Cloudflare dashboard), ask the owner whether to keep it: yes → `rollback_live` with that version (it only brings the files in line), then redo the changes; no → `publish` with `replaceLiveChange: true`.

`build_site` checks the website builds without uploading; `upload_draft` builds by itself. Pass on its picture warnings (big files, missing descriptions) in plain words. A first upload puts a short "being prepared" page at the live address until the first publish.

## Backups

Every change is saved in the history and copied to GitHub. If a backup folder is set (`BACKUP_DIR`, usually in Google Drive), a zip copy also goes there whenever something goes live and once a day after changes. "Make a backup" → `backup_now`; "what backups are there?" → `list_backups`. To go back to an earlier version use `restore_version`, not the zips: they are for when this computer is lost. No backup folder set is fine; offer it once (guide `backup-folder`), don't insist.

## Git mode

In git mode (`DEPLOY_MODE=git`, not verified end to end yet) the same tools work, but Cloudflare builds from GitHub: a draft or publish can take a few minutes, so tell the owner it's on its way. A change made directly on GitHub's `main` goes live by itself and shows up as changed outside Claude ("from GitHub"): handle it as above. If a tool says Cloudflare isn't connected to GitHub or can't read the builds, call `check_setup` (guide `workers-builds` or `cloudflare-token`).

## Setup problems (always route here first)

**If the website-creator tools (`detect_site`, `check_setup`, …) are unavailable, or any setup check fails, load the `website-setup` skill.** With no tools, it starts with its bootstrap guide (layer 0); otherwise it opens only the guide the failing check names. Use `setup_wizard` to fix items one at a time.

## Ground rules

- Never ask for passwords or access keys in the chat. They live only in the site's settings file, which `setup_wizard` opens in a text editor. If the owner pastes one into the chat, don't use it: ask them to replace that key and put the new one in the file.
- Don't read, print or copy settings files (`~/.cf-website-creator/sites/*.env`) with your own tools; the owner fills them in the editor `setup_wizard` opens.
- Changes go to a draft first. Nothing goes live until the owner has seen the draft and says to publish.
- Every change is saved in the site's history first, so anything can be undone.

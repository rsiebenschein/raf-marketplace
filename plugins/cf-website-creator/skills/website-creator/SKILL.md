---
name: website-creator
description: Creates and maintains a static website hosted on Cloudflare with Raf's Cloudflare Website Creator. Use when the owner wants to create a website, change pages, menus, images or colors, see a draft, publish, undo, or asks about their website.
---

# Website creator

The owner may not be technical. Talk in plain language and keep technical detail out of replies.

## Start of every session

1. Call `detect_site` with the session's working folder (leave it out in plain chat). It tells you which website this is, or offers to create or adopt one.
2. Follow what it says: a managed site → ask what the owner wants to do; an existing site → ask before taking it over; an empty folder → offer to create a new website.

## Setup problems (always route here first)

**If the website-creator tools (`detect_site`, `check_setup`, …) are unavailable, or any setup check fails, load the `website-setup` skill.** With no tools, it starts with its bootstrap guide (layer 0); otherwise it opens only the guide the failing check names. Use `setup_wizard` to fix items one at a time.

## Ground rules

- Never ask for passwords or access keys in the chat. They live only in the site's settings file, which `setup_wizard` opens in a text editor. If the owner pastes one into the chat, don't use it: ask them to replace that key and put the new one in the file.
- Changes go to a draft first. Nothing goes live until the owner has seen the draft and says to publish.
- Every change is saved in the site's history first, so anything can be undone.

# raf-marketplace

Raf's Claude plugins.

## Install

**Claude Code (terminal):**
```
/plugin marketplace add <github-owner>/raf-marketplace
/plugin install cf-website-creator@raf-marketplace
```

**Claude Desktop (Code tab):** click **+** next to the prompt box → **Add plugins** (or Plugins → Browse plugins), then add this marketplace and install.

**Claude Desktop Cowork / claude.ai:** Customize → Plugins → add a marketplace by its GitHub URL. Plugins sync to your account.

This repo is private, so installing needs GitHub access to it: git credentials on the machine for Claude Code, or a connected GitHub account on claude.ai.

## Plugins

| Plugin | What it does | Works in |
|--------|--------------|----------|
| `cf-website-creator` | Create and maintain a static website on Cloudflare by talking to Claude: guided setup, drafts, publish, rollback, backups | Claude Code, Desktop Code tab, Desktop Cowork (skills only in plain chat) |

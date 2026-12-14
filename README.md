# raf-marketplace

Raf's Claude plugins.

## Install

**Claude Code (terminal):**
```
/plugin marketplace add rsiebenschein/raf-marketplace
/plugin install cf-website-creator@raf-marketplace
```

**Claude Desktop (Code tab):** click **+** next to the prompt box → **Add plugins** (or Plugins → Browse plugins), then add this marketplace and install.

**Claude Desktop Cowork / claude.ai:** **Plugins** in the sidebar (or **Customize** → **Plugins**) → **Add** → **Add marketplace** → `rsiebenschein/raf-marketplace`, or **Add** → **Upload plugin** with a zip of the plugin folder. Plugins sync to your account; their local MCP servers run in Cowork sessions on your computer.

Step by step, updates and the upload zip: [`plugins/cf-website-creator/docs/14-install.md`](plugins/cf-website-creator/docs/14-install.md).

This repo is private, so installing needs GitHub access to it: git credentials on the machine for Claude Code, or a connected GitHub account on claude.ai.

## Plugins

| Plugin | What it does | Works in |
|--------|--------------|----------|
| `cf-website-creator` | Create and maintain a static website on Cloudflare by talking to Claude: guided setup, 10 looks to try, drafts, publish, rollback, backups | Claude Code, Desktop Code tab, Desktop Cowork (skills only in plain chat) |

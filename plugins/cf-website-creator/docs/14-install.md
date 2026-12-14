# 14 — Install and update

How the plugin gets onto a computer, per Claude surface. Checked against Anthropic's docs "Plugins on claude.ai and in Cowork" (claude.com/docs/plugins/overview), "Plugin feature support across platforms" (claude.com/docs/plugins/platform-support), "Install plugins" and "Desktop application" (code.claude.com) on 2026-12-13. The local-path install was tried in a throwaway Claude Code config the same day (D70).

## What ships

One Claude plugin, `cf-website-creator`, in the marketplace `raf-marketplace` (this repository). It carries two skills (`website-creator`, `website-setup`), the MCP server as one bundled file (`dist/server.mjs`, started with `node`), the Astro starter template and the setup guides. About 300 files and 4 MB, well inside claude.ai's limits (5,000 files, 200 MB per plugin; a test keeps it so). No `.mcpb` bundle and no plugin settings (`userConfig`): see D70.

The computer also needs **Node.js 22 or newer** and **Git** (Git for Windows on Windows). The plugin can't install them; the setup doctor finds them missing and its guides walk through it (`node-windows`, `git-windows`, …).

## Where it runs

| Surface | MCP server (the tools) | Skills |
|---------|------------------------|--------|
| Claude Desktop → **Cowork**, session on this computer (legacy: separate **Chat** / **Cowork**) | ✅ ("Runs in each session") | ✅ |
| Claude Desktop, unified Claude (no separate **Cowork** option; tasks run in the cloud) | ❓ to confirm in the Windows pilot (15, D73): docs say local connectors work while Desktop is open. Not testable on the developer's Mac, whose Desktop is employer-managed (D76) | ✅ |
| Claude Desktop → **Code** tab, local session | ✅ | ✅ |
| Claude Code in a terminal | ✅ | ✅ |
| claude.ai chat (web, desktop, mobile) | ❌ local servers are ignored | ✅ (they explain, but can't change the website) |

## The site owner: Claude Desktop → Cowork

Plugins added on claude.ai sync to the account: Cowork loads them when a task starts, and Claude Code gets them as `cf-website-creator@synced`.

1. In Claude Desktop, select **Plugins** in the sidebar (if the sidebar shows **Customize** instead, select **Customize**, then **Plugins**). On the web this is https://claude.ai/customize/plugins.
2. Select **Add**, then one of:
   - **Add marketplace** (gets updates): type `rsiebenschein/raf-marketplace` (the short form; the full URL is refused for private repositories) and select **Sync**. The repository is public (D76), so no GitHub account or token is needed. (While it was private, the dialog asked for a fine-grained personal access token pasted into it, not for the Claude GitHub App.) The marketplace then lists the plugin **Raf's Cloudflare Website Creator**; open it and add or install it.
   - **Upload plugin** (no automatic updates): upload the zip the developer made (below). Not **Upload a skill**: that page takes one skill per file and refuses the plugin zip ("This file contains more than one skill"). Not verified yet.
3. Give Claude the website's folder and say "check my website setup". Legacy accounts (the message box shows **Chat** and **Cowork**): select **Cowork**, then **Project or folder** → **Add folder**. Unified accounts (no such options, Pro/Max/Ultra since 2026): start a conversation in Claude Desktop and connect the folder; Desktop must stay open. If the website tools don't appear there, use the Desktop **Code** tab (below), whose local sessions run the plugin's server on the computer. Checked against Anthropic's Cowork docs (overview, surfaces, legacy get-started) on 2026-12-14; the Windows pilot (15) confirms which works.

Ask for a screenshot before each of these clicks the first time: the plugins page has changed names before.

**Updates.** A marketplace plugin updates from GitHub when its `version` changes: on the plugins page open the marketplace and select **Check for updates**, or turn on **Sync automatically**. An uploaded zip is replaced by uploading the new zip.

## The developer: Claude Code (terminal or Desktop Code tab)

```text
/plugin marketplace add rsiebenschein/raf-marketplace
/plugin install cf-website-creator@raf-marketplace
```

In the Desktop Code tab: **+** next to the prompt box → **Add plugins** (or **Plugins** → **Browse plugins**; **Manage plugins** if that's missing). Plugins installed this way stay on this computer and are not added to the claude.ai account. Updates: `/plugin marketplace update raf-marketplace`.

The repository is public, so cloning needs no credentials. Verified 2026-12-14 in Claude Code 2.1.346: "Added marketplace: raf-marketplace", then "Installed Raf's Cloudflare Website Creator. Plugin is now active." (D77).

## Making the upload zip

From the repository root, at the commit to ship (the zip holds the plugin folder's contents, with `.claude-plugin/plugin.json` at the top, as claude.ai expects):

```text
git archive --format=zip -o cf-website-creator-<version>.zip HEAD:plugins/cf-website-creator
```

## Testing an install before pushing

`claude plugin validate .` and `claude plugin validate ./plugins/cf-website-creator`, then install into a throwaway config so the real one isn't touched (`CLAUDE_CONFIG_DIR` pointing at an empty temp folder): `claude plugin marketplace add ./`, `claude plugin install cf-website-creator@raf-marketplace`, `claude plugin details cf-website-creator@raf-marketplace` (two skills, one MCP server). A local-path marketplace copies the working folder including ignored files such as `server/node_modules`; a GitHub install clones only what's committed, which is why `dist/` is committed.

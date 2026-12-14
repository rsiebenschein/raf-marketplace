# Bootstrap: the website tools aren't available

Use when tools such as `detect_site` or `check_setup` don't exist in this session. The plugin's server is a Node.js program: if Node.js is missing, too old, or was installed after Claude started, the server can't run, and so it can't report what's wrong. This guide uses only Claude's own shell.

Checked against the Claude Code plugin docs (code.claude.com/docs/en/discover-plugins, /desktop) on 2026-12-13 and Anthropic's Cowork docs (claude.com/docs/cowork/surfaces, /guide/plugins) on 2026-12-14. Menu names are as of 2026-12.

## 1. Which computer and which app

1. Find the operating system: run `node -e "console.log(process.platform)"`. If that fails, run `uname -s` (prints `Darwin` on a Mac); in PowerShell, `$env:OS` prints `Windows_NT`.
2. Note the app: Claude Code in a terminal, the Claude desktop app's **Code** tab, or **Cowork**.
3. **Cowork:** Claude's shell may run in a sandbox, not on the owner's computer, so its `node --version` says nothing about the computer. Ask the owner to run the checks in step 2 themselves: on a Mac, open **Terminal** (Spotlight: Command+Space, type "Terminal", press Return); on Windows, open **PowerShell** (Start menu, type "PowerShell", click **Windows PowerShell**).

## 2. Is Node.js installed, and new enough?

1. Run `node --version`.
2. Nothing found ("command not found" / "not recognized") → open `node-macos.md` or `node-windows.md`.
3. A version below `v22.23.4` → same guide: update Node.js.
4. `v22.23.4` or newer (any `v24` or later) → continue with step 3.

## 3. Is the plugin installed and turned on?

- **Claude Code (terminal):** type `/plugin`, press **Tab** to reach the **Installed** tab, and check that `cf-website-creator` is listed and enabled (press **Space** on it to enable). If it isn't listed: `/plugin install cf-website-creator@raf-marketplace`. Then type `/reload-plugins`. `/mcp` shows whether the `cf-website-creator` server is connected.
- **Claude desktop, Code tab:** click **+** next to the prompt box → **Plugins** → **Manage plugins** (on some versions **+** shows **Add plugins** instead), and turn `cf-website-creator` on.
- **Cowork:** plugins come from the account: on claude.ai open **Customize** → **Plugins**, check the marketplace is added and `cf-website-creator` is installed. Claude Desktop must be open (a task reaches the plugin's server only through it). On accounts where chat and Cowork are one conversation, tasks run in the cloud; if the tools still don't appear after a restart, open the same folder in Claude Desktop's **Code** tab instead, where the server runs on this computer.

## 4. Restart Claude

If Node.js was just installed or updated, or the plugin was just enabled, quit Claude completely and open it again, so it sees the new programs:

- **Mac:** with Claude in front, press **Command+Q** (or menu **Claude** → **Quit Claude**), then open Claude again.
- **Windows:** close the Claude window; if a Claude icon remains near the clock (click the **^** arrow to see hidden icons), right-click it and choose **Quit**. Then open Claude again from the Start menu.
- **Claude Code in a terminal:** type `/exit`, open a **new** terminal window (so it gets the new PATH), and start `claude` again.

## Verify

The tools `detect_site` and `check_setup` are available in the new session.

## Then

Run `check_setup` and continue with whatever it reports.

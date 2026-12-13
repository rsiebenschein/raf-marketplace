# Install Node.js on a Mac

Node.js runs the website tools and builds the website. Version 22.23.4 or newer is needed; the current LTS ("long-term support") release is the right choice (v26 as of 2026-12).

Checked against nodejs.org/en/download and formulae.brew.sh (node 26.15.0) on 2026-12-13. Screen names are as of 2026-12.

The owner does these steps; Claude can't install programs for them.

## Option A: Homebrew (if `brew --version` works in Terminal)

1. Open **Terminal** (Command+Space, type "Terminal", press Return).
2. Run `brew install node` (or `brew upgrade node` if an old version is installed).
3. Wait for the prompt to come back.

## Option B: the installer from nodejs.org (no Homebrew)

1. In a web browser, go to https://nodejs.org/en/download.
2. The page offers the **LTS** version for macOS. Click **macOS Installer (.pkg)** to download it.
3. Open the downloaded `.pkg` file (in **Downloads**).
4. The macOS installer opens: click **Continue** on the **Introduction** screen, **Continue** on **License**, then **Agree**.
5. On **Installation Type**, click **Install**. Enter the Mac's login password when asked and click **Install Software**.
6. When **The installation was completed successfully** appears, click **Close** (moving the installer to the Bin is fine).

## Restart Claude

Quit Claude completely (**Command+Q**) and open it again, so it finds Node.js. In Claude Code in a terminal, also open a new terminal window.

## Verify

In a new Terminal window, `node --version` prints `v22.23.4` or higher (any `v24` or later is fine). Claude can run this in Claude Code; in Cowork, ask the owner to run it.

## Then

Run `check_setup` again.

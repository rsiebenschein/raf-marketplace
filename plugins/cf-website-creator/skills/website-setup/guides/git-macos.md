# Install Git on a Mac

Git keeps the website's history (every change can be undone) and sends a copy to GitHub. Version 2.31 or newer is needed.

Checked against git-scm.com/install/mac (latest 2.56.1) on 2026-12-13. Dialog names are as of 2026-12.

The owner does these steps; Claude can't install programs for them.

## Option A: Apple's Command Line Tools (no extra software)

1. Open **Terminal** (Command+Space, type "Terminal", press Return).
2. Run `xcode-select --install`.
3. A dialog asks whether to install the command line developer tools: click **Install**.
4. Read the licence and click **Agree**.
5. Wait for the download (it can take several minutes), then click **Done**.

If Terminal says the tools are already installed, Git is there: skip to **Verify**.

## Option B: Homebrew (if `brew --version` works)

1. In Terminal, run `brew install git`.

## Restart Claude

Quit Claude completely (**Command+Q**) and open it again. In Claude Code in a terminal, also open a new terminal window.

## Verify

`git --version` prints `git version 2.31` or higher.

## Then

Run `check_setup` again.

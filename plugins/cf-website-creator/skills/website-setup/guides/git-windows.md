# Install Git on Windows

Git keeps the website's history (every change can be undone) and sends a copy to GitHub. Version 2.31 or newer is needed.

Checked against git-scm.com/install/windows (Git for Windows 2.56.1, released 2026-11-30) and the winget package `Git.Git` on 2026-12-13. Screen names are as of 2026-12.

The owner does these steps; Claude can't install programs for them.

## Option A: winget (recommended, no installer screens)

1. Click **Start**, type `PowerShell`, and click **Windows PowerShell**.
2. Type this and press Enter:
   `winget install --id Git.Git -e --source winget`
3. If it asks `Do you agree to all the source agreements terms?`, type `Y` and press Enter.
4. If Windows asks **Do you want to allow this app to make changes to your device?**, click **Yes**.
5. Wait for `Successfully installed`.

git-scm.com notes that the winget package isn't maintained by the Git for Windows project and can lag the latest version slightly; any version from 2.31 on is fine.

## Option B: the official installer

1. In a web browser, go to https://git-scm.com/install/windows.
2. Click **Click here to download** (the latest x64 version). On an ARM laptop, use **Git for Windows/ARM64 Setup** instead.
3. Open the downloaded file and click **Yes** when Windows asks for permission.
4. Click **Next** on every screen without changing anything; the defaults are what the website tools need. In particular keep **Git from the command line and also from 3rd-party software** on the PATH screen.
5. Click **Install**, then **Finish**.

The installer's screens aren't documented on git-scm.com; if they differ, keep the defaults. Confirm during the Windows pilot (M8).

## Restart Claude

Close Claude completely: close its window, and if a Claude icon remains near the clock (click **^** to see hidden icons), right-click it and choose **Quit**. Open Claude again. PowerShell windows opened before the install also need reopening.

## Verify

In a **new** PowerShell window, `git --version` prints `git version 2.31` or higher.

## Then

Run `check_setup` again.

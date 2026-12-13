# Install Node.js on Windows

Node.js runs the website tools and builds the website. Version 22.23.4 or newer is needed; the current LTS ("long-term support") release is the right choice (v26 as of 2026-12).

Checked against nodejs.org/en/download and the winget package `OpenJS.NodeJS.LTS` (26.15.0) on 2026-12-13. Screen names are as of 2026-12.

The owner does these steps; Claude can't install programs for them.

## Option A: winget (recommended, no installer screens)

1. Click **Start**, type `PowerShell`, and click **Windows PowerShell**.
2. Type this and press Enter:
   `winget install --id OpenJS.NodeJS.LTS -e --source winget`
3. If it asks `Do you agree to all the source agreements terms?`, type `Y` and press Enter.
4. If Windows asks **Do you want to allow this app to make changes to your device?**, click **Yes**.
5. Wait for `Successfully installed`.

## Option B: the installer from nodejs.org

1. In a web browser, go to https://nodejs.org/en/download.
2. The page offers the **LTS** version for Windows. Click **Windows Installer (.msi)** to download it.
3. Open the downloaded `.msi` file.
4. Click **Next** on the welcome screen, tick **I accept the terms in the License Agreement**, click **Next**.
5. Keep the suggested folder and features: click **Next** on each screen. Leave **Automatically install the necessary tools** unticked, then **Next**.
6. Click **Install**, then **Yes** when Windows asks for permission, then **Finish**.

These installer screen names come from the installer itself (nodejs.org doesn't document them); if a screen differs, keep the defaults and click **Next**. Confirm during the Windows pilot (M8).

## Restart Claude

Close Claude completely: close its window, and if a Claude icon remains near the clock (click **^** to see hidden icons), right-click it and choose **Quit**. Open Claude again from the Start menu. PowerShell windows that were open before the install also need to be closed and reopened.

## Verify

In a **new** PowerShell window, `node --version` prints `v22.23.4` or higher (any `v24` or later is fine). Claude can run this in Claude Code; in Cowork, ask the owner to run it.

## Then

Run `check_setup` again.

# Backup folder (recommended)

Besides the history on GitHub, the website tools can keep zip copies of the website in a folder that is synced to the cloud. Google Drive for desktop is the usual choice; any synced folder works (OneDrive, iCloud Drive, Dropbox). The tools put a zip in its `snapshots` folder whenever something goes live, once a day after changes, and on request (`backup_now`), and keep the full-size originals of added photos in its `originals` folder. Daily copies older than `BACKUP_KEEP_DAYS` (90) are removed; the others are kept. It's optional: without it, everything is still in the history and on GitHub.

Checked against Google's help article "Use Google Drive for desktop" (support.google.com/drive/answer/10838124) on 2026-12-13. Screen names are as of 2026-12.

## 1. Install Google Drive for desktop (skip if it's installed)

1. Open https://support.google.com/drive/answer/10838124 and use **DOWNLOAD FOR WINDOWS** or **DOWNLOAD FOR MAC**.
2. Open the download: `GoogleDriveSetup.exe` on Windows, `GoogleDrive.dmg` on a Mac, and follow the on-screen instructions.
3. Open Google Drive for desktop, click **Get started**, then **Sign in**, and sign in to the Google account in the browser.
4. Its menu is in the system tray at the bottom right on Windows (click **^** for hidden icons), or in the menu bar at the top right on a Mac.

Work or school Google accounts may not be allowed to use Drive for desktop; ask the account's administrator.

## 2. Make the folder

1. Open the Google Drive folder: on Windows, **File Explorer** → **Google Drive (G:)** → **My Drive**; on a Mac, **Finder** → **Google Drive** in the sidebar → **My Drive**.
2. Create a folder named `Website Backups` (Windows: right-click → **New** → **Folder**; Mac: right-click → **New Folder**).
3. Find its full location:
   - Windows: usually `G:\My Drive\Website Backups` (click the File Explorer address bar to see it).
   - Mac: usually `/Users/<you>/Library/CloudStorage/GoogleDrive-<account>/My Drive/Website Backups` (in Finder, right-click the folder, hold **Option**, choose **Copy "Website Backups" as Pathname**).

## 3. Put it in the settings file

1. `setup_wizard` step `open-env` opens the settings file.
2. On the line `BACKUP_DIR=`, paste the full location in double quotes, because it contains spaces: `BACKUP_DIR="G:\My Drive\Website Backups"`.
3. Save.

## Verify

`check_setup` shows `backup.dir` as OK (it writes and removes a small test file there). If it says the folder doesn't exist, check that Drive for desktop is running and signed in.

## Then

Run `check_setup` again.

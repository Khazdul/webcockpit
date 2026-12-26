# Stage 108 — The desktop app on the admin page

Status: **Built 2026-12-26, not merged, not released** (branch `web/admin-desktop`). ADR 0216.

## Goal

The owner sees on `/admin` who uses the web client and who the desktop app, wherever numbers tell of clients.

## What was missing

| Where | Before |
|---|---|
| Online now, its graph and table | the app among all others, not to be told |
| Devices, new devices, play time, devices in 7 and 30 days | the same; the texts spoke of browsers only |
| Browsers | the app under Other |
| Client versions | the app under the web client's version; its own nowhere |
| Device types | "Desktop" was a computer, easily read as the app |
| Overview: Online now, today's line, the week | nothing on the app |
| Accounts: list, one account | logins counted, not where |
| How this is counted; Usage counting and the note on switches | browsers and pages only |
| Privacy page | did not name the app |
| An account's own list of devices (the app's fault) | "Desktop app on Linux" on every system |

Looked through and nothing to do: Reports, Hidden, Images, Limits, Log, Cloudflare's figures, the reports' mail and Discord's
posts tell of no client. There is no export and no list of faults.

## Tasks

- [x] The Worker tells the app apart, the figures, migration 0013
- [x] The page: Overview, Numbers, Accounts with a choice of where they are logged in
- [x] The privacy page's words
- [x] The app: a test that holds the name, the system's real name in the account's list
- [x] Real apps (built as 0.1.0, 0.1.2 and this branch) against a local service: each counted as the app with its version
- [ ] The owner looks; merge; release

## Not built

- **The app's system** (Linux, Windows, macOS): not known today, see ADR 0216.
- **Downloads:** GitHub counts them for each file, in public. The site does not ask GitHub; the counts on `native-latest` start
  again at each release, as the files are replaced.

## Test guide (the owner)

1. After the release, start the desktop app and wait a minute. Open `/admin`: "Online now" has a line "… in the app".
2. Numbers → Devices a day: the app's part is orange in each bar from the day of the release. Table has the figures.
3. Numbers → Browser or desktop app, and Desktop app versions.
4. Accounts: "Desktop app" beside a name; choose "Logged in in the app" in the list at the top.
5. Read the privacy page's What is sent and What is kept. Are the words right?

-- The system the desktop app runs on (stage 108, the addendum
-- to ADR 0216): 'linux', 'macos' or 'windows', from a header of the
-- app's heartbeat. NULL for a browser, and for the app up to 0.2.0, which
-- does not say. A Worker of before this migration writes its rows without it.
--
-- The daily figures are rows of `stat_daily` (metric `system`).
ALTER TABLE presence ADD COLUMN system TEXT;

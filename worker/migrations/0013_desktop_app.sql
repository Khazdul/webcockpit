-- The desktop app told from the browsers (stage 108, ADR 0216).
--
-- `online_app`: how many of `online` were in the desktop app. NULL in the
-- samples of before, when the app was counted as the browser `other`:
-- nobody knows how many they were, so nothing is filled in. A Worker of
-- before this migration writes its samples without the column.
--
-- Nothing else needs a table: `presence.browser` holds `app` for the app,
-- and the daily figures are rows of `stat_daily` (`devices_app` and so on).
ALTER TABLE stat_sample ADD COLUMN online_app INTEGER;

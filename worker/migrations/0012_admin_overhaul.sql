-- The admin page overhauled (ADR 0209; stage 105). Additive: an index, two
-- columns without a default value and new rows, so the Worker still running
-- (which knows none of them) is not disturbed.
--
-- Times are milliseconds since the epoch, days 'YYYY-MM-DD', both UTC.

-- The log by its target: when a flag was last switched, and the note of a
-- hidden thing, without a scan of the log. One more row written per action
-- of the admin.
CREATE INDEX admin_log_target ON admin_log (target, action, ts);

-- When a comment or a note was hidden (by the reports or the admin); NULL
-- while it is shown, and for one hidden before this migration. A run needs
-- none: nothing but the hiding moves a hidden run's `updated`.
ALTER TABLE comment ADD COLUMN hidden_at INTEGER;
ALTER TABLE note ADD COLUMN hidden_at INTEGER;

-- The views of a day, each counted once. The metric 'views' of before
-- counted the rows of `pub_view`, two per view (the device's and the
-- address's); its rows stay as they are. From now on the view endpoint adds
-- one to the day's row 'views_once' when, and only when, it adds one to the
-- log's own count (worker/pub.ts). The days still in `pub_view` that are not
-- rolled up yet (today, and yesterday just after midnight) start from what
-- they have: an address's row is a view, but for a viewer who changed network.
INSERT OR IGNORE INTO stat_daily (day, metric, key, value)
SELECT v.day, 'views_once', '', COUNT(*) FROM pub_view v
WHERE v.device LIKE 'a:%'
  AND NOT EXISTS (SELECT 1 FROM stat_daily s WHERE s.day = v.day AND s.metric = 'views' AND s.key = '')
GROUP BY v.day;

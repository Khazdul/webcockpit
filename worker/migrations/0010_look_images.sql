-- Looks (stage 81 part E, ADR 0176): an own image chosen for a character is
-- shown to other players as its token. The client uploads a small public
-- copy (a square of at most 256 px, re-encoded on the device, no metadata);
-- the Worker keeps it in R2 under `look/<id>` and the directory row names
-- it. Additive: a column with a default and a new table, so the Worker
-- still running (which knows neither) is not disturbed.
--
-- Times are milliseconds since the epoch (UTC).

-- The public copy a directory row shows (a `look_image` id), or NULL: the
-- row's library token or the drawing for its kinds. Only the row's owner
-- sets it; a report that says the look is not an own image clears it, and a
-- take-over by another owner (after 30 days, ADR 0173) clears it too.
ALTER TABLE look_dir ADD COLUMN image TEXT;

-- The public copies.
--
--   id       HMAC(AUTH_PEPPER, "wc-look-img|" + owner + "|" + the shelf's
--            image id), base64url, 22 characters: unguessable, the same for
--            the same image of the same owner (so a copy sent again keeps
--            its URL and the other players' caches stay good)
--   owner    the directory owner (look_dir.owner) that sent it
--   type     'image/webp' | 'image/png' | 'image/jpeg'
--   bytes    the object's size
--   created  when it was first stored
--
-- A copy no row of its owner names any more is deleted at once (with its
-- R2 object); the daily cron deletes what a failure left behind.
CREATE TABLE look_image (
  id      TEXT    NOT NULL PRIMARY KEY,
  owner   TEXT    NOT NULL,
  type    TEXT    NOT NULL,
  bytes   INTEGER NOT NULL,
  created INTEGER NOT NULL
) WITHOUT ROWID;

-- An owner's copies (the switch's DELETE, an account's deletion, the unused).
CREATE INDEX look_image_owner ON look_image (owner);
-- The GET's join from a copy to the rows that show it.
CREATE INDEX look_dir_image ON look_dir (image) WHERE image IS NOT NULL;

-- Looks (stage 81 part F, ADR 0177): a lasting block of a shared own image.
-- The admin blocks one public copy (by its id) or every image of the owner
-- behind a directory row. The copy goes from R2 and from every row at once;
-- this record keeps a later upload from bringing it back. Additive: a new
-- table, so the Worker still running (which does not know it) is not
-- disturbed.
--
-- Times are milliseconds since the epoch (UTC).
--
--   kind     'image': one copy; 'owner': every image of the owner
--   id       the copy's id (look_image.id, 22 characters) for 'image';
--            the owner (look_dir.owner) for 'owner'
--   owner    the directory owner the block is about (both kinds), so
--            Delete account takes its blocks with its rows
--   name     the character name the admin blocked it from (lower case), for
--            the admin's list; '' when it was blocked by the id alone
--   created  when it was blocked
--   note     the admin's note (at most 200 characters), '' without one;
--            nothing a player wrote
--
-- A copy's id is HMAC(pepper, owner | shelf id) (ADR 0176), so the same
-- shelf image sent again has the same id and stays blocked. Blocks are
-- not pruned by the cron; Delete account (the player's and the admin's)
-- deletes the owner's blocks in its transaction.
CREATE TABLE look_block (
  kind    TEXT    NOT NULL,
  id      TEXT    NOT NULL,
  owner   TEXT    NOT NULL,
  name    TEXT    NOT NULL DEFAULT '',
  created INTEGER NOT NULL,
  note    TEXT    NOT NULL DEFAULT '',
  PRIMARY KEY (kind, id)
) WITHOUT ROWID;

-- An owner's blocks (the upload's check, Delete account).
CREATE INDEX look_block_owner ON look_block (owner);

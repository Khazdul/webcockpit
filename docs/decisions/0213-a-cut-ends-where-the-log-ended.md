# 0213 — A cut at the end stops where the log ended

- Status: Accepted (2026-12-23), a fix outside the stages (the owner: after a
  run is cut and shared, nothing played later that evening could be shared).
- Context: Share keeps one document of cuts and comments per session, and a
  session grows while the character plays on within the hour. A cut to the
  last line was stored as `[from, null]`, "to the end of the log", so every
  later run of the session was inside it: the new part came up cut away.
- Extends: ADR 0019 "Export doc", ADR 0115 §3.

## Decision

1. **The editor stores the end the log had** (`closeEnd`): the later of the
   last line, the last event and the last run's end, plus 1 µs. The same for
   a comment after the last line.
2. **When it reads a document** whose last cut passes the last line, that cut
   is to the end again (`openEnd`), so the export and the link are made as
   before while the session has not grown.
3. **When the session has grown** the old cuts stand and the new part is
   shown. A new share is a link of its own; the first is not touched. To
   share only the new part, the first part is cut away too: it is one
   document per session still.
4. **The format is unchanged** (schema 1): an older client reads the bounded
   range as any other. A document stored with null before this fix keeps its
   meaning, as nothing says where the log ended then; Include brings the
   lines back.

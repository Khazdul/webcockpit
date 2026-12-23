// The link's time as the web measures it (ADR 0030): a small HTTPS request
// to MUME's web server, made by app/src/link.rs, which has the address. Only
// the unique part of the probe's address goes along.

import type { FetchLike } from '../../src/net/link-probe';

/** None in a check, or when the game is not MUME's own: the GMCP ping is shown then. */
export const linkFetch = (): FetchLike | null => (host.linkTimed() ? async (url, init) => linkAsked(/\?lp=(\w+)$/.exec(url)?.[1] ?? '', init.signal ?? null) : null);

// Remote editing privacy (stage 23, ADR 0208 §10): the text of a mail,
// note or board post MUME hands over for editing or viewing never reaches
// a run, an export, a shared replay or a script.
//
// - The recorder writes `MUME.Client.Edit` / `MUME.Client.View` with the
//   text replaced by its size (`recordedJson`): `{"id","title","max-size",
//   "size"}` / `{"title","size"}`. Our own `Write` is recorded as
//   `WebCockpit.RemoteWrite {"id","title","size"}` (WebCockpit's own GMCP
//   package, which no script sees).
// - The scripts' `gmcp` table and the profile's `IAC SB GMCP` events get
//   `id`, `title` and `max-size` only (`scriptValue`, `scriptJson`).
// - A replay of a run recorded before this change still has the text in
//   its records; the remote-edit service never opens a pane in a replay
//   and prints only `[viewed: …]` / `[edited: …]`.

import { utf8Length } from '../capture/format';

/** Lower-case names of the messages whose text is private. */
export const PRIVATE_TEXT_GMCP: ReadonlySet<string> = new Set(['mume.client.edit', 'mume.client.view']);

/** The record WebCockpit writes for its own `MUME.Client.Write`. */
export const REMOTE_WRITE_GMCP = 'WebCockpit.RemoteWrite';

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** True when `key` (lower case) carries a private text. */
export function hasPrivateText(key: string): boolean {
  return PRIVATE_TEXT_GMCP.has(key);
}

/** The fields kept of a private message: id, title, max-size (those present). */
function kept(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of ['id', 'title', 'max-size'] as const) if (data[k] !== undefined) out[k] = data[k];
  return out;
}

/** What a script sees of message `key`: the value itself, or for Edit/View the kept fields only. */
export function scriptValue(key: string, data: unknown): unknown {
  if (!hasPrivateText(key)) return data;
  return isObj(data) ? kept(data) : {};
}

/** The JSON text a script's `IAC SB GMCP` event gets. */
export function scriptJson(key: string, json: string): string {
  if (!hasPrivateText(key)) return json;
  return JSON.stringify(scriptValue(key, parse(json)));
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * The JSON text the recorder writes for message `pkg` (the JSON as
 * received): unchanged, or for Edit/View the kept fields and the text's
 * size in UTF-8 bytes (`size`; of the whole JSON when it did not parse).
 */
export function recordedJson(pkg: string, json: string): string {
  if (!hasPrivateText(pkg.toLowerCase())) return json;
  const data = parse(json);
  if (!isObj(data)) return JSON.stringify({ size: utf8Length(json) });
  const out = kept(data);
  out.size = typeof data.text === 'string' ? utf8Length(data.text) : 0;
  return JSON.stringify(out);
}

/** The record of our own `Write`: what was sent, without the text. */
export function remoteWriteJson(id: number, title: string, text: string): string {
  return JSON.stringify({ id, title, size: utf8Length(text) });
}

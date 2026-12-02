// Film 3 (video/manuscript-3.md draft 5, stage 91), 1920×1080 at 60 fps,
// acts 0-8, on film 2's model (Film2.tsx):
//
//   acts 0-3  take film3-a from its `film0`: night, Bree with Default, the
//             dock's looks, the wilds, the wolves and the balloon
//   act 4     the device act (DevicesAct, film 3's schedule DEVICES3) from
//             film3-a's `sync`, with film3-tablet and film3-phone; it ends
//             on the monitor waking on take B
//   acts 5-8  take film3-b from its `film0`, one piece, the dawn dissolved
//             in under the end card
//
// "Sunset Plains" once; the film ends with it.
import { AbsoluteFill, Audio, Easing, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import pkg from '../../../package.json';
import { LowerThird } from '../components/Caption';
import { Cursor } from '../components/Cursor';
import { DEVICES3 as DEVICES } from '../devices';
import { FPS, HEIGHT, type TimelineFile, f, marker } from '../timeline';
import { DevicesAct } from './DevicesProto';
import { Tip } from './Film';

export interface Film3Props extends Record<string, unknown> {
  a: TimelineFile | null;
  /** The stepped balloon stretch (film3-balloon): from take A's walk to the device act's desktop part. */
  balloon: TimelineFile | null;
  /** The start page at sunrise (film3-dawn). */
  dawn: TimelineFile | null;
  tablet: TimelineFile | null;
  phone: TimelineFile | null;
  b: TimelineFile | null;
}

export const FILM3_TAKES = { a: 'film3-a', balloon: 'film3-balloon', dawn: 'film3-dawn', tablet: 'film3-tablet', phone: 'film3-phone', b: 'film3-b' } as const;

/** The version as the film names it: major and minor (0.17). */
const VERSION = pkg.version;
/** The caption after the account's (owner round 9, item 5; placeholder until the owner's wording). */
const ENCRYPTION_CAPTION: string | string[] = 'Everything is encrypted in your browser before it is stored.';

/**
 * The film ends with the music (owner round 1, item 10): "Sunset Plains" is
 * 329.68 s long and plays once. Its full sound ends at about 322.7 s and its
 * own tail dies away over the last 7 s: the picture fades to black over that
 * tail, and the last frame is the music's last.
 */
const MUSIC_S = 329.68;
/** The picture and the music fade over the film's last second (owner round 1, item 18: no click at the end). */
const FADE_S = 1.0;

/** The end card is up this long before the end (owner round 1, item 17: about 5–7 s). */
const CARD_S = 6.5;
/** (owner round 6, item 6) From this film s all but the start page's logo fades to black, over LOGO_FADE_S. */
const LOGO_FROM_S = 318.0;
const LOGO_FADE_S = 2.5;
/** The start page's logo (MUME, COCKPIT) in the frame, px: the hole the black leaves. */
const LOGO = { x: 640, y: 125, w: 640, h: 215 } as const;

/** Film s where act 4 starts (take A's `sync`). */
/** Film s where take A gives way to the stepped balloon take (both at the walk's start). */
/**
 * Take A's s (from film0) → film s: the dock's loading after Default's press is cut out (owner round 5,
 * item 1), from DEFAULT_SHOW_S after the press to its `dock-ready` (every pane drawn), so it comes in as one.
 */
const DEFAULT_SHOW_S = 0.05;
function aGap(a: TimelineFile): { at: number; to: number } {
  const f0 = marker(a, 'film0').t;
  const at = marker(a, 'default').t - f0 + DEFAULT_SHOW_S;
  const ready = a.markers.find((x) => x.kind === 'dock-ready');
  return { at, to: ready ? Math.max(at, ready.t - f0) : at };
}
export const fromA = (a: TimelineFile, s: number): number => {
  const g = aGap(a);
  return s < g.at ? s : s < g.to ? g.at : s - (g.to - g.at);
};
const cutAt = (a: TimelineFile): number => fromA(a, marker(a, 'segment', 'walk').t - marker(a, 'film0').t);
/** The balloon take's s at the cut. */
const balloonAt = (bl: TimelineFile): number => marker(bl, 'segment', 'walk').t;
const act4At = (a: TimelineFile, bl: TimelineFile): number => cutAt(a) + marker(bl, 'sync').t - balloonAt(bl);

/** The dissolve from the start page at night to the same page at sunrise (act 8), s: slow (owner round 3), it runs under the end card. */
const DAWN_DISSOLVE_S = 7.5;
/** The dissolve starts this long after the night start page is back. */
const DAWN_AFTER_S = 0.5;
/** The watch page's morph shown this long before the cut to its ready player. */
const WATCH_MORPH_S = 0.3;

/**
 * Where acts 5-8 lie in the film (s): take B in pieces. The Log in page is
 * cut out (owner round 1), and the account's reload; the night start page dissolves into the dawn one
 * (the take reloads the start page at sunrise between them, off the film).
 */
export function film3Plan(a: TimelineFile, bl: TimelineFile, b: TimelineFile) {
  const b0 = marker(b, 'film0').t;
  /** Take B s from its film0. */
  const tb = (kind: string): number => marker(b, kind).t - b0;
  const at5 = act4At(a, bl) + DEVICES.end;
  /** Take B stretches [from, to) in take s, each fading in over `fade` s on top of the one before. */
  const spans: { from: number; to: number; fade: number }[] = [
    // the watch page's load cut out (owner round 4, item 3): from the morph's first moment to its player, ready
    // (stepped since owner round 6 the page is up at once: then no cut)
    ...(tb('watch-up') - tb('watch') > 0.6
      ? [
          { from: 0, to: tb('watch') + WATCH_MORPH_S, fade: 0 },
          // (owner round 6, item 6) no dawn: the night start page to the end
          { from: tb('watch-up') - 0.05, to: tb('start-again') + DAWN_AFTER_S + DAWN_DISSOLVE_S, fade: 0 },
        ]
      : [{ from: 0, to: tb('start-again') + DAWN_AFTER_S + DAWN_DISSOLVE_S, fade: 0 }]),
  ];
  const pieces: { at: number; from: number; to: number; fade: number }[] = [];
  let at = at5;
  for (const sp of spans) {
    at -= sp.fade;
    pieces.push({ at, ...sp });
    at += sp.to - sp.from;
  }
  /** Take B s (from film0) → film s (a moment in a skipped stretch maps to the next piece's start). */
  const fromB = (s: number): number => {
    for (const p of pieces) if (s < p.to) return p.at + Math.max(0, s - p.from);
    return pieces.at(-1)!.at + (s - pieces.at(-1)!.from);
  };
  // the card on the music's last bars, at least a moment after the night start page is back (the dawn may still be coming in under it)
  // the dawn take dissolves in over the night start page's last DAWN_DISSOLVE_S (owner round 7, item 3)
  const last = pieces.at(-1)!;
  const dawnAt = last.at + (last.to - last.from) - DAWN_DISSOLVE_S;
  const dawnIn = dawnAt + DAWN_DISSOLVE_S;
  const cardFrom = MUSIC_S - CARD_S;
  const nightAt = fromB(tb('start-again'));
  if (cardFrom < nightAt + 2) console.warn(`Film3: the night start page is back only at ${nightAt.toFixed(1)} s, the card is at ${cardFrom.toFixed(1)} s`);
  console.log(`Film3: the night start page at ${nightAt.toFixed(1)} s, the dawn in at ${dawnIn.toFixed(1)} s, the card at ${cardFrom.toFixed(1)} s`);
  return { b0, at5, pieces, fromB, dawnAt, dawnIn, cardFrom, fadeFrom: MUSIC_S - FADE_S, end: MUSIC_S };
}

/** The film's length, s. */
export const film3Length = (a: TimelineFile, bl: TimelineFile, b: TimelineFile): number => film3Plan(a, bl, b).end;

export function Film3({ a, balloon, tablet, phone, b, dawn }: Film3Props) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  if (!a || !balloon || !tablet || !phone || !b) return null;
  const f0 = marker(a, 'film0').t;
  /** Film s of take A's marker. */
  const m = (kind: string, label?: string): number => fromA(a, marker(a, kind, label).t - f0);
  const gap = aGap(a);
  const plan = film3Plan(a, balloon, b);
  /** Film s of take B's marker. */
  const mb = (kind: string, label?: string): number => plan.fromB(marker(b, kind, label).t - plan.b0);
  const span = (from: number, to: number) => ({ from: f(from), dur: Math.max(1, f(to) - f(from)) });
  const at4 = act4At(a, balloon);
  const cut = cutAt(a);
  const tips = a.markers
    .filter((x) => x.kind === 'tip' && x.box)
    .map((x) => ({ from: x.t - f0, to: (a.markers.find((e) => e.kind === 'tip-end' && e.label === x.label && e.t >= x.t)?.t ?? x.t + 1.2) - f0, text: x.label, box: x.box! }));

  const ease = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.quad) } as const;
  const black = interpolate(frame, [0, f(1.4), f(plan.fadeFrom), durationInFrames - 1], [1, 0, 0, 1], ease);
  // the music once, at full volume to its own end (a short fade in at the start only)
  // and down to silence over the last second, so the last frame is silent
  const volume = (fr: number): number => interpolate(fr, [0, f(0.4), durationInFrames - 1 - f(FADE_S), durationInFrames - 1], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ backgroundColor: 'black' }}>
      <Sequence durationInFrames={f(gap.at)}>
        <AbsoluteFill>
          <OffthreadVideo src={staticFile(`recordings/${a.scene}.mp4`)} trimBefore={f(f0)} muted style={{ width: '100%', height: '100%' }} />
          <Cursor tl={a} startS={f0} restS={2.5} />
        </AbsoluteFill>
      </Sequence>
      <Sequence from={f(gap.at)} durationInFrames={f(cut) - f(gap.at)}>
        <AbsoluteFill>
          <OffthreadVideo src={staticFile(`recordings/${a.scene}.mp4`)} trimBefore={f(f0 + gap.to)} muted style={{ width: '100%', height: '100%' }} />
          <Cursor tl={a} startS={f0 + gap.to} restS={2.5} />
        </AbsoluteFill>
      </Sequence>
      {/* the walk, the first wolf and its balloon, frame-stepped (owner round 1, item 9) */}
      <Sequence from={f(cut)} durationInFrames={f(at4) - f(cut)}>
        <AbsoluteFill>
          <OffthreadVideo src={staticFile(`recordings/${balloon.scene}.mp4`)} trimBefore={f(balloonAt(balloon))} muted style={{ width: '100%', height: '100%' }} />
        </AbsoluteFill>
      </Sequence>
      <Sequence from={f(at4)} durationInFrames={f(plan.at5) - f(at4)}>
        <DevicesAct desktop={balloon} tablet={tablet} phone={phone} next={b} nextAt={plan.b0} sched={DEVICES} />
      </Sequence>
      {/* acts 5-8: take B in its pieces (act 4's camera ends on its first frame; the dawn dissolves in) */}
      {plan.pieces.map((p, i) => (
        <Sequence key={i} from={f(p.at)} {...(Number.isFinite(p.to) ? { durationInFrames: f(p.at + p.to - p.from) - f(p.at) } : {})}>
          <AbsoluteFill style={p.fade > 0 ? { opacity: interpolate(frame, [f(p.at), f(p.at + p.fade)], [0, 1], ease) } : undefined}>
            <OffthreadVideo src={staticFile(`recordings/${b.scene}.mp4`)} trimBefore={f(plan.b0 + p.from)} muted style={{ width: '100%', height: '100%' }} />
            {i === 0 ? (
              // the camera ends on this take's first frame with the pointer resting on it: it fades in, no pop
              <AbsoluteFill style={{ opacity: interpolate(frame, [f(p.at), f(p.at + 0.4)], [0, 1], ease) }}>
                <Cursor tl={b} startS={plan.b0 + p.from} restS={2.5} />
              </AbsoluteFill>
            ) : (
              <Cursor tl={b} startS={plan.b0 + p.from} restS={2.5} />
            )}
          </AbsoluteFill>
        </Sequence>
      ))}
      {/* the start page at sunrise, dissolving in over the night one */}
      {dawn ? (
        <Sequence from={f(plan.dawnAt)}>
          <AbsoluteFill style={{ opacity: interpolate(frame, [f(plan.dawnAt), f(plan.dawnIn)], [0, 1], ease) }}>
            <OffthreadVideo src={staticFile(`recordings/${dawn.scene}.mp4`)} trimBefore={f(marker(dawn, 'dawn').t)} muted style={{ width: '100%', height: '100%' }} />
          </AbsoluteFill>
        </Sequence>
      ) : null}
      {tips.map((t, i) => (
        <Tip key={i} {...t} />
      ))}
      {/* act 0 */}
      <LowerThird {...span(1.5, 10.5)} text={[`Live demo of MUME Cockpit ${VERSION}`, 'Try it at mumecockpit.com']} />
      {/* acts 1-3 (owner round 1, items 1-5): top left in the game, clear of the dock */}
      <LowerThird {...span(m('segment', 'eilwen') + 5.4, m('segment', 'merc-group') + 3.0)} top={56} text={['Your character, your group,', 'the map and your conversations –', 'each in a pane of its own.']} />
      <LowerThird {...span(m('settings') + 0.4, m('settings-closed') + 0.3)} top={56} text="Customise colours, weather and more." />
      <LowerThird {...span(m('comm-float') - 1.2, m('comm-fold') + 1.6)} text={['Panes can float as windows or dock', 'along any side of the screen.']} />
      <LowerThird {...span(m('segment', 'casts') + 2.0, m('segment', 'casts') + 7.5)} top={56} text={['Spells, buffs, debuffs and more are', 'shown as runes on your character.']} />
      {/* (owner round 8, item 1) from the balloon's rise to the camera's first move out to the devices */}
      {balloon.markers.some((x) => x.kind === 'balloon-up') ? (
        <LowerThird {...span(cut + marker(balloon, 'balloon-up').t - balloonAt(balloon), at4 + 3.4)} top={56} text="Hot weather balloons. Because of reasons.." />
      ) : null}
      {/* act 5 on: bottom left (Profile, Scripts and the start menu) */}
      <LowerThird {...span(mb('profile-caption'), mb('profile-closed') + 0.2)} text="Open the profile to create basic settings." />
      <LowerThird {...span(mb('scripts-caption'), mb('scripts-closed') + 0.4)} text="Write your own Lua scripts for anything more complex." />
      {/* act 6: the account first, then the characters */}
      <LowerThird {...span(mb('owner') - 0.4, mb('owner-mid') + 0.2)} text={['Create an account and log in – everything in the client', 'is kept in sync across your devices.']} />
      {/* (owner round 9, item 5) the wording is the owner's, still to come: ENCRYPTION_CAPTION */}
      <LowerThird {...span(mb('owner-mid') + 0.5, mb('owner-done') + 0.4)} text={ENCRYPTION_CAPTION} />
      <LowerThird {...span(mb('gittan-up') + 0.3, mb('gittan-done'))} text={['Each character is remembered: stats, belongings,', 'where they rent and a timeline of their life.']} />
      <LowerThird {...span(mb('runs-up') + 0.2, mb('runs-done') + 0.3)} text="Every session is saved under the character's Runs." />
      {/* act 7 */}
      <LowerThird {...span(mb('community-up') + 0.3, mb('watch') + 0.2)} text="Runs shared by players are published for the community." />
      {/* act 8: the end card, centred low over the start page at sunrise */}
      <LowerThird from={f(plan.cardFrom)} dur={durationInFrames - f(plan.cardFrom) + f(1)} text={[`MUME Cockpit ${VERSION}`, 'mumecockpit.com · Free and open source']} center />
      <AbsoluteFill style={{ backgroundColor: 'black', opacity: black }} />
      <Audio src={staticFile('music/sunset-plains.wav')} volume={volume} />
    </AbsoluteFill>
  );
}

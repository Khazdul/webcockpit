// The web's map worker as a whole: the core (core.ts) and beside it the guide
// (../guide.ts, shared with the desktop app, which puts the two together in
// native/core/map.ts). The guide has the room's box and the way back to the
// character, following one of the group (ADR 0218), the search and the way to a
// room (ADR 0219), and the player's own pins (ADR 0220).
//
// Of the way the page gets the words its card says (`wayNow`), not the rooms:
// it is told again at every step.
//
// It hears what the page says before the core does, and what the core says
// after the page. Who is outside the picture is worked out only while the
// page has plates for them (`plates`).
//
// A script's mark that takes the view ends the following, and following
// takes the view from a mark: else each would pull it back from the other.

import { outsideFlat } from '../company';
import { wayNow } from '../find';
import { MapGuide, isForGuide } from '../guide';
import { roomAt } from '../hover';
import type { MainToWorker } from '../protocol';
import { MapWorkerCore, type WorkerHost } from './core';

export interface GuidedMap {
  readonly core: MapWorkerCore;
  handle(m: MainToWorker): void;
}

export function guidedMap(host: WorkerHost): GuidedMap {
  const core = new MapWorkerCore({
    ...host,
    post: (m, transfer) => {
      host.post(m, transfer);
      if (m.t === 'frame') guide.looked();
      else guide.said(m);
    },
  });
  const guide = new MapGuide(core, (m) => host.post(m.t === 'way' ? { ...m, t: 'wayNow', way: m.way && wayNow(m.way) } : m), () => host.now());
  guide.under = (x, y, w, h) => {
    const hit = core.map && roomAt(core.map, core.view, w, h, x, y);
    return hit ? { room: hit.room } : null;
  };
  guide.lights = (room) => core.setOpen(room);
  guide.over = () => {
    guide.company.leapt();
    host.post({ t: 'leap' });
  };
  guide.company.scene = () => core.drawn;
  const outside = (): ReturnType<typeof outsideFlat> => outsideFlat(core.view, ...guide.sides);
  return {
    core,
    handle(m) {
      if (isForGuide(m)) {
        if (m.t === 'company' && m.id !== null) core.touch();
        return guide.handle(m);
      }
      if (m.t === 'hold') return guide.company.held();
      if (m.t === 'plates') guide.company.outside = m.on ? outside : null;
      guide.told(m);
      core.handle(m);
      if (m.t === 'resize' && m.free) guide.handle({ t: 'boxFree', free: m.free });
      if (m.t === 'events') guide.company.heard(m.events.some((e) => e.k === 'conn' && e.state === 'disconnected' && !e.replay));
      else if (m.t === 'mark' && m.focus && core.fits && guide.company.on) {
        guide.company.end();
        // (What still glides there stops, as under the player's own hand.)
        guide.told({ t: 'zoomTo' });
      }
    },
  };
}

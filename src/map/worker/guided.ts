// The web's map worker as a whole: the core (core.ts) and beside it the guide
// (../guide.ts, shared with the desktop app, which puts the two together in
// native/core/map.ts). The guide has the room's box and the way back to the
// character (ADR 0218); its search, ways and pins are not asked for yet.
//
// It hears what the page says before the core does, and what the core says
// after the page. Following one of the group stays off: `company.outside`
// is not set, so no plates are worked out.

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
  const guide = new MapGuide(core, (m) => host.post(m), () => host.now());
  guide.under = (x, y, w, h) => {
    const hit = core.map && roomAt(core.map, core.view, w, h, x, y);
    return hit ? { room: hit.room } : null;
  };
  guide.lights = (room) => core.setOpen(room);
  guide.over = () => host.post({ t: 'leap' });
  return {
    core,
    handle(m) {
      if (isForGuide(m)) return guide.handle(m);
      guide.told(m);
      core.handle(m);
    },
  };
}

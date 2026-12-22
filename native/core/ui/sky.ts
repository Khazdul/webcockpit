// The start page's sky: the web's own engine parts (src/start/sky), drawn
// once per call. Four sheets, as the web's layers lie: the smooth sky, the
// stars with sun and moon, the clouds, and the air over them.

import { startSkyLook } from '../../../src/start/start-look';
import { startGameMinutes } from '../../../src/start/clock';
import { Bodies } from '../../../src/start/sky/bodies';
import { CLOUD_BAND, Clouds } from '../../../src/start/sky/clouds';
import { type SkyLook, type SkyScene, skyLayers } from '../../../src/start/sky/look';
import { paintLayers } from '../../../src/start/sky/paint-layers';
import { type Canvas, drawing } from './canvas';

/** Px a logical px: the smooth layers, the clouds (as the web's high tier), and the stars. */
const SMOOTH = 0.25;
const CLOUD = 0.5;
export const SKY_SHEETS = ['sky-back', 'sky-bodies', 'sky-clouds', 'sky-air'];

export class Sky {
  private kit: { bodies: Bodies; clouds: Clouds; canvases: Canvas[] } | null = null;

  /** Draws the sky as it is now for a window of `w` x `h`; gives its look. */
  paint(w: number, h: number, dpr: number): SkyLook {
    const g = startGameMinutes();
    const look = startSkyLook({ w, h }, g);
    const scene = look as SkyScene;
    drawing(() => {
      const make = (): Canvas => document.createElement('canvas') as unknown as Canvas;
      const { bodies, clouds, canvases } = (this.kit ??= { bodies: new Bodies(1), clouds: new Clouds(55), canvases: [make(), make(), make(), make()] });
      const [back, body, cloud, air] = canvases as [Canvas, Canvas, Canvas, Canvas];
      const layers = skyLayers(scene);
      for (const [c, list, id, z] of [[back, layers.back, 'sky-back', 0], [air, layers.air, 'sky-air', 3]] as const) {
        c.size(Math.ceil(w * SMOOTH), Math.ceil(h * SMOOTH));
        const x = c.getContext();
        x.setTransform(SMOOTH, 0, 0, SMOOTH, 0, 0);
        paintLayers(x, list, 0, 0, w, h);
        c.show(id, z, [0, 0, w, h]);
      }
      bodies.refresh(scene);
      body.size(Math.round(w * dpr), Math.round(h * dpr));
      const x = body.getContext();
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      bodies.draw(x, scene, null, { x: 0, y: 0 }, 1);
      body.show('sky-bodies', 1, [0, 0, w, h]);
      clouds.refresh(scene, g, CLOUD);
      clouds.work(Infinity);
      cloud.size(Math.ceil(w * CLOUD), Math.ceil(h * CLOUD_BAND * CLOUD));
      clouds.draw(cloud.getContext(), scene, CLOUD, g, 0);
      cloud.show('sky-clouds', 2, [0, 0, w, h * CLOUD_BAND], Clouds.opacity(scene));
    });
    return look;
  }

  hide(): void {
    for (const id of SKY_SHEETS) host.unsheet(id);
  }
}

// Pictures of text on the map's thread in the app.
import type { Drawing } from './labels';

export const appDrawing: Drawing = (svg, w, h) => {
  const [width, height, data] = host.drawing(svg, w, h);
  return { width, height, data: new Uint8Array(data) };
};

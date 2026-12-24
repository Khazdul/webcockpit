/** Where the compass is on the map in 3D, CSS px: its middle and half its side. The map's thread draws it, the core's takes its presses. */
export const compassBox = (w: number, h: number): { x: number; y: number; r: number } => ({ x: w - 27, y: h - 27, r: 17 });

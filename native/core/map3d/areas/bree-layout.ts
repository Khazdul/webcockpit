// Where the rooms of Bree lie on the place's own map. Only the rooms that move; the rest stay as the map file has them.
// Keyed by the map file's own room number (extId in MapData). The file, the flat map and the web client are never changed.
// Why each block moved, and pictures: notes/lab/key-bree.md. Measured by tools/map3d/layout-bree.mjs, held by tests/bree-layout.test.ts.
// The app has where each room lies from areas/known.ts: run tools/map3d/known.mjs after a change here.

export const LAYOUT: readonly (readonly [room: number, x: number, y: number])[] = [
  // Westhill, 13 west and 20 north: the wooden archway stands north of Hill Road Passage.
  [117667, 234, -90], [117674, 233, -90], [117675, 233, -89], [117676, 232, -89], [117677, 231, -89], [117678, 231, -88], [117679, 230, -88], [117719, 232, -90],
  [117720, 231, -90], [117721, 230, -87], [117722, 229, -88], [117723, 228, -88], [117724, 227, -88], [117725, 229, -89], [117726, 229, -90], [117727, 227, -89],
  [117728, 226, -89], [117729, 227, -87], [117730, 226, -87], [119384, 235, -90], [119463, 234, -89], [119464, 234, -88], [120170, 233, -91], [120171, 233, -92],
  [120218, 233, -88], [120994, 235, -89], [120995, 235, -88], [121007, 232, -88], [122020, 231, -87], [122021, 231, -86], [122271, 229, -87],
  // In Westhill, the dwarven home south of the road, 2 further north: nearer its door (the balcony over the training room to its west, as the alley ends north of it).
  [120172, 230, -92], [120173, 229, -92], [120174, 229, -91], [120175, 229, -93], [120176, 230, -91], [120177, 228, -91],
  // In Westhill, two halls north of the road, 1 further south: the cell between was empty.
  [120765, 232, -87], [120766, 233, -87],
  // Oak Hill and Hummock Lane, 16 west and 19 north: the lane comes down to Stone Passage.
  [117707, 237, -90], [117708, 237, -89], [117709, 237, -88], [117710, 237, -87], [117711, 237, -86], [117712, 238, -89], [117713, 238, -86], [117714, 236, -86],
  [117716, 236, -90], [117717, 242, -88], [117718, 241, -88], [119365, 238, -91], [119366, 238, -88], [119367, 236, -87], [119385, 236, -88], [119393, 239, -91],
  [119394, 238, -92], [119401, 235, -86], [119462, 239, -87], [119720, 239, -88], [119721, 240, -88], [119723, 235, -87], [119752, 237, -85], [119753, 237, -84],
  [119754, 236, -85], [119755, 239, -85], [120219, 238, -87], [120744, 238, -85], [122013, 238, -90], [122014, 239, -90], [122040, 236, -89],
  // South Mason Road with Southwind Lane, Highbluff Plaza and the Clarkston Inn, 1 west and 3 north: under Mason Road.
  [117632, 233, -105], [117633, 233, -106], [117634, 233, -107], [117635, 233, -108], [117636, 232, -106], [117637, 231, -106], [117638, 230, -106], [117639, 232, -108],
  [117640, 234, -107], [119386, 231, -108], [119479, 232, -107], [119729, 231, -107], [119730, 231, -109], [119731, 234, -105], [119732, 234, -106], [120389, 232, -105],
  [120764, 234, -108], [121157, 235, -107], [122022, 234, -104], [122023, 235, -104], [122027, 230, -108], [122028, 228, -108], [122029, 228, -107], [122030, 228, -109],
  [122031, 227, -108], [122032, 230, -107], [122033, 230, -109], [122034, 229, -107], [122035, 229, -106], [122036, 229, -109], [122270, 232, -104],
];

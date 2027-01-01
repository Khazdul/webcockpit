// Where the rooms of Rivendell lie on its own map, when that is another place than the map file's: [room, x, y], the layer is the file's.
// `room` is the map file's own room number (`extId` in MapData), not MUME's: 91 of the 331 have none of MUME's. Only the rooms that move
// are here. Never used on the main map, the flat map or in the web client. Block by block and why: native/notes/lab/key-rivendell.md.
// Measured by native/tools/map3d/layout-rivendell.mjs, held by native/tests/rivendell-layout.test.ts.
// The app has where each room lies from areas/known.ts: run tools/map3d/known.mjs after a change here.

export const LAYOUT: readonly (readonly [room: number, x: number, y: number])[] = [
  // The north-west path, one row up: the Bruinen leaves the valley between it and the path on the south bank, under the bridge and on to the west.
  [7999, 380, -22], [8000, 379, -22], [8001, 378, -22],
  // The northern part of the house, one east and three south: nearer the stairway that its archway comes from.
  [110066, 383, -1], [110065, 384, -1], [105212, 385, -1], [105219, 386, -1], [105220, 387, -1], [105221, 388, -1], [109999, 385, 0],
  [105222, 386, 0], [105223, 387, 0], [105224, 388, 0], [105225, 389, 0], [105226, 390, 0], [110005, 391, 0], [110002, 386, -2],
  [110067, 387, -2], [110068, 388, -2], [105227, 389, -2], [105252, 390, -2], [105253, 391, -2], [115199, 390, -1], [110000, 386, 1],
  [110001, 387, 1], [110118, 388, 1], [119851, 389, 1], [110004, 390, 1], [110728, 391, 1],
  // Its study north of the archway, beside it and not two away.
  [109998, 384, 0],
  // Its chamber with the ivy balcony, straight north of the High Garden.
  [110069, 388, 2], [110070, 389, 2],
  // The high bridge over it, down with the rest.
  [105228, 387, 3], [105229, 388, 3],
  // The Tower of the North, down with the rest.
  [110119, 390, 3], [110120, 390, 4], [110148, 389, 3], [110154, 391, 3],
  // The crown of the great oak: two west, three north. It is clear of the houses on the terraces but for one room.
  [120270, 369, 1], [119743, 370, 1], [120269, 369, 0], [113498, 370, 0], [116465, 371, 0], [122037, 373, 0], [120181, 370, -1],
  [120208, 371, -1], [113525, 372, -1], [115200, 373, -1], [122259, 371, -2], [113497, 372, -2], [113499, 373, -2], [116467, 374, -2],
  [121008, 371, -3], [113501, 372, -3], [113500, 373, -3], [119840, 374, -3], [119842, 372, -4], [119843, 373, -4],
  // Two rooms of it that would lie on others: beside their doors.
  [119744, 374, -4], [119841, 375, -3],
  // The lower branches of the oak, and the beech with its rope bridge: three north, nearer their feet.
  [116490, 373, -5], [116491, 374, -5], [113480, 372, -6], [113479, 373, -6], [113481, 374, -6], [114377, 375, -6], [116489, 372, -7],
  [113483, 373, -7], [113482, 374, -7], [116488, 375, -7], [119745, 373, -8], [120936, 374, -8], [113484, 372, -9], [113485, 373, -9],
  [113486, 374, -9], [116577, 371, -10], [113489, 372, -10], [113488, 373, -10], [120938, 374, -10], [120937, 372, -11], [113502, 373, -11],
  // Two houses behind the vines, by the doors they have.
  [105143, 380, -2], [110124, 380, -3],
  // Behind the two guilds: each guild's rooms straight south of it, what lies up a stair to either side.
  [17943, 392, -7], [17944, 392, -8], [17945, 392, -9], [97484, 394, -7], [97485, 394, -8], [97486, 395, -7], [97487, 393, -8],
  [97488, 393, -9], [97489, 394, -9], [98947, 396, -8], [98948, 396, -9], [98949, 396, -10],
  // Under the patio: one west.
  [8054, 397, 2], [8063, 398, 2], [8064, 399, 2],
  // The house west of the vineyards, which was drawn east of them.
  [99001, 395, -21], [99002, 395, -20], [103763, 395, -19],
  // The house over the courtyard, near the guards' office that leads there.
  [115011, 394, -16], [115012, 395, -16], [115013, 394, -15],
  // The terrace on the roof of the guards' office.
  [119443, 393, -24], [119444, 394, -24],
  // The cave and the hidden house by the waterfall, right beside it.
  [103420, 394, -26], [103421, 395, -26], [103422, 396, -26], [103423, 393, -27], [103424, 393, -28], [103425, 394, -28],
];

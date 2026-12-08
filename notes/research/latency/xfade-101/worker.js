// the worker half of the cross-fade probe: a transferred canvas to show dC on, the arms on OffscreenCanvas
importScripts('xfade.js');
onmessage = async (e) => {
  const disp = e.data.canvas.getContext('2d');
  try {
    postMessage({ ok: true, res: await self.XF.all({ where: 'worker', kinds: ['off'], disp }) });
  } catch (err) {
    postMessage({ ok: false, error: String(err && err.stack || err) });
  }
};

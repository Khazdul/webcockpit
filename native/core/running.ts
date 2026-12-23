// Where the scripts' hang guard (src/scripts/guard.ts) keeps its mark: not in
// localStorage, which is the app's database and has a cost at each call, but
// in a small file that is written before the call goes on (app/src/running.rs).
// A file that cannot be written: the old way.

type Marks = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function runningMark(host: Pick<Host, 'leftRunning' | 'setRunning'>, storage: Marks): Marks {
  let left = host.leftRunning();
  return {
    // (In localStorage: from before there was a file, or when it failed.)
    getItem: (k) => left ?? storage.getItem(k),
    setItem: (k, v) => void (host.setRunning(v) || storage.setItem(k, v)),
    removeItem: (k) => {
      left = null;
      host.setRunning('');
      storage.removeItem(k);
    },
  };
}

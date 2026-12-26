// A press on a borderless pane's title grip, which lies over the content's
// top row (ADR 0012): the cockpit has the pointer and moves the pane when it
// travels; one that moves nothing is a press on what lies under it. Used by
// the Map pane (a room) and the Group pane (a name).

/** `most`: the travel that still counts as a press, CSS px. */
export function gripPress(el: HTMLElement, on: (e: PointerEvent) => boolean, pressed: (x: number, y: number) => void, most: (e: PointerEvent) => number): () => void {
  let done: (() => void) | null = null;
  const down = (e: PointerEvent): void => {
    done?.();
    const t = e.target as HTMLElement;
    if (e.button !== 0 || t.classList?.contains('wc-pane-grip') !== true || !on(e)) return;
    const win = el.ownerDocument.defaultView;
    const { pointerId: id, clientX: x, clientY: y } = e;
    const far = (q: PointerEvent): boolean => Math.hypot(q.clientX - x, q.clientY - y) > most(e);
    const heard = (q: PointerEvent): void => {
      if (q.pointerId !== id || (q.type === 'pointermove' && !far(q))) return;
      done?.();
      if (q.type === 'pointerup' && !far(q)) pressed(x, y);
    };
    const types = ['pointermove', 'pointerup', 'pointercancel'] as const;
    for (const type of types) win?.addEventListener(type, heard, true);
    done = () => {
      done = null;
      for (const type of types) win?.removeEventListener(type, heard, true);
    };
  };
  el.addEventListener('pointerdown', down);
  return () => {
    done?.();
    el.removeEventListener('pointerdown', down);
  };
}

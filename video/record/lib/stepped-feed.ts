// A fed run on the frame clock (record/lib/stepped-driver.ts): the server's
// output at its film time, each command typed so that its Enter lands at its
// time (the keys before it), as a hand types it.
import type { Page, WebSocketRoute } from '@playwright/test';
import type { Step } from '../../../scripts/lib/mume-feed.ts';
import type { Driver } from './stepped-driver.ts';

export type Mk = (kind: string, label: string, box?: { x: number; y: number; w: number; h: number } | null) => void;

/** Real ms the page is given to take a send before the next frame. */
const SEND_MS = 30;

export async function playOn(page: Page, d: Driver, mk: Mk, server: WebSocketRoute, steps: Step[], at0: number, typeDelay: number): Promise<void> {
  for (const st of steps) {
    const at = at0 + (st.at ?? 0);
    if ('out' in st) {
      await d.until(at);
      server.send(st.out);
      await new Promise((r) => setTimeout(r, SEND_MS));
    } else if ('cmd' in st) {
      const keys = st.cmd.length * typeDelay;
      await d.until(at - keys - 120);
      // (owner round 9, item 1) a command goes in the game's input line, never in Comm's reply line
      await page.evaluate(() => {
        const i = document.querySelector<HTMLElement>('.wc-input-field');
        if (i && document.activeElement !== i) i.focus();
      });
      mk('cmd', st.cmd);
      for (const ch of st.cmd) {
        await page.keyboard.type(ch);
        await d.sleep(typeDelay);
      }
      await d.until(at);
      await page.keyboard.press('Enter');
    }
  }
}

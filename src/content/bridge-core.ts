import type { BridgeMessage, MessageWindow, PageMessage } from "../shared/messages";
import { isPreference } from "../shared/quality";
import type { Storage } from "../shared/storage";

export interface BridgeEnv {
  win: MessageWindow;
  storage: Pick<Storage, "loadSettings" | "saveSettings" | "onChange">;
}

/**
 * Runs in the extension's content-script world: it can read extension storage but
 * not touch YouTube's player, so it relays settings to the page script and saves
 * the picks the page script reports.
 */
export function createBridge({ win, storage }: BridgeEnv): void {
  async function send(): Promise<void> {
    const message: BridgeMessage = {
      source: "yql-bridge",
      settings: await storage.loadSettings(),
    };
    win.postMessage(message, win.location.origin);
  }

  win.addEventListener("message", (event) => {
    const data = event.data as Partial<PageMessage> | null;
    if (event.source !== win || data?.source !== "yql-page") return;

    if (data.type === "ready") {
      void send();
    } else if (data.type === "picked" && isPreference(data.quality)) {
      // The storage change below sends the new settings back to the page.
      storage.saveSettings({ preferredQuality: data.quality }).catch(() => {});
    }
  });

  storage.onChange(() => void send());
  void send();
}

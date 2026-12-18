import type { BridgeMessage, MessageWindow, PageEvent, PageMessage } from "../shared/messages";
import { labelToQuality, pickQuality, type Quality } from "../shared/quality";
import { isSettings, type Settings } from "../shared/settings";
import { isClickTarget, isPlayer, QUALITY_MENU_ITEM, type YouTubePlayer } from "../shared/youtube";

export interface PageDocument {
  getElementById(id: string): unknown;
  addEventListener(type: string, listener: (event: PageEvent) => void, useCapture?: boolean): void;
}

export interface PageEnv {
  win: MessageWindow;
  doc: PageDocument;
  retryMs?: number;
  maxAttempts?: number;
}

/**
 * Runs in YouTube's own world, where the player's methods are reachable. Applies
 * the preference sent by the bridge and, if asked, reports qualities picked by hand.
 */
export function createPageController({ win, doc, retryMs = 250, maxAttempts = 40 }: PageEnv) {
  let settings: Settings | null = null; // null until the bridge answers
  let runToken = 0;
  const hooked = new WeakSet<object>();
  const locked = new WeakSet<object>(); // players we have forced to a fixed quality

  function post(message: PageMessage): void {
    win.postMessage(message, win.location.origin);
  }

  function getPlayer(): YouTubePlayer | null {
    const player = doc.getElementById("movie_player");
    return isPlayer(player) ? player : null;
  }

  function wantedFor(player: YouTubePlayer): Quality | null {
    if (!settings || settings.preferredQuality === "auto") return null;
    return pickQuality(player.getAvailableQualityLevels(), settings.preferredQuality);
  }

  function lock(player: YouTubePlayer, quality: Quality): void {
    player.setPlaybackQualityRange(quality, quality);
    player.setPlaybackQuality(quality);
    locked.add(player);
  }

  /** Hands control back to YouTube, but only if we had taken it. */
  function release(player: YouTubePlayer): void {
    if (!locked.has(player)) return;
    player.setPlaybackQualityRange("auto", "auto");
    player.setPlaybackQuality("auto");
    locked.delete(player);
  }

  function hook(player: YouTubePlayer): void {
    if (hooked.has(player)) return;
    hooked.add(player);
    player.addEventListener("onStateChange", (state) => {
      // 1 = playing. YouTube sometimes resets quality after ads or resizes.
      const wanted = wantedFor(player);
      if (state === 1 && wanted && player.getPlaybackQuality() !== wanted) apply();
    });
  }

  function apply(): void {
    if (!settings) return;
    const token = ++runToken;
    let attempts = 0;

    const attempt = (): void => {
      if (token !== runToken || !settings) return; // superseded by a newer run
      const player = getPlayer();
      if (settings.preferredQuality === "auto") {
        if (player) release(player);
        return;
      }
      if (player) {
        hook(player);
        const quality = wantedFor(player);
        if (quality) {
          lock(player, quality);
          return;
        }
      }
      if (++attempts < maxAttempts) setTimeout(attempt, retryMs);
    };
    attempt();
  }

  win.addEventListener("message", (event) => {
    const data = event.data as Partial<BridgeMessage> | null;
    if (event.source !== win || data?.source !== "yql-bridge" || !isSettings(data.settings)) {
      return;
    }
    settings = data.settings;
    apply();
  });

  // Capture phase on window so we see YouTube's events whether or not they bubble.
  win.addEventListener("yt-navigate-finish", apply, true);
  win.addEventListener("yt-player-updated", apply, true);

  // A click on a row of the quality menu is a manual pick.
  doc.addEventListener(
    "click",
    (event) => {
      if (!settings?.rememberManual || !isClickTarget(event.target)) return;
      const item = event.target.closest(QUALITY_MENU_ITEM);
      if (!item) return;
      const quality = labelToQuality(item.textContent ?? "", item.nextElementSibling === null);
      if (!quality) return;
      // Take effect now, so the state-change handler doesn't undo the pick while the
      // round trip through storage is still in flight.
      settings = { ...settings, preferredQuality: quality };
      post({ source: "yql-page", type: "picked", quality });
    },
    true,
  );

  post({ source: "yql-page", type: "ready" });

  return { apply };
}

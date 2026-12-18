/** The parts of YouTube's `#movie_player` element that we call. */
export interface YouTubePlayer {
  getAvailableQualityLevels(): string[];
  getPlaybackQuality(): string;
  setPlaybackQuality(quality: string): void;
  setPlaybackQualityRange(min: string, max?: string): void;
  addEventListener(event: "onStateChange", listener: (state: number) => void): void;
}

export function isPlayer(value: unknown): value is YouTubePlayer {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as YouTubePlayer).getAvailableQualityLevels === "function"
  );
}

/** A row of the quality menu (`.ytp-quality-menu .ytp-menuitem`). */
export interface MenuItem {
  textContent: string | null;
  nextElementSibling: unknown;
}

/** What a click's target must offer for us to find the menu row it belongs to. */
export interface ClickTarget {
  closest(selector: string): MenuItem | null;
}

export function isClickTarget(value: unknown): value is ClickTarget {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ClickTarget).closest === "function"
  );
}

export const QUALITY_MENU_ITEM = ".ytp-quality-menu .ytp-menuitem";

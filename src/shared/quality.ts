/** YouTube's internal quality keys, best first. */
export const QUALITIES = [
  "highres", // 4320p
  "hd2160",
  "hd1440",
  "hd1080",
  "hd720",
  "large", // 480p
  "medium", // 360p
  "small", // 240p
  "tiny", // 144p
] as const;

export type Quality = (typeof QUALITIES)[number];

/** What the user can choose: a fixed quality, the best on offer, or YouTube's own Auto. */
export type Preference = Quality | "highest" | "auto";

const HEIGHT_TO_QUALITY: Record<string, Quality> = {
  "4320": "highres",
  "2160": "hd2160",
  "1440": "hd1440",
  "1080": "hd1080",
  "720": "hd720",
  "480": "large",
  "360": "medium",
  "240": "small",
  "144": "tiny",
};

export function isQuality(value: unknown): value is Quality {
  return typeof value === "string" && (QUALITIES as readonly string[]).includes(value);
}

export function isPreference(value: unknown): value is Preference {
  return value === "highest" || value === "auto" || isQuality(value);
}

/**
 * The best available quality that does not exceed the target. If the target is
 * below everything on offer, the lowest available one. `null` if none is usable.
 */
export function pickQuality(
  available: readonly string[],
  target: Exclude<Preference, "auto">,
): Quality | null {
  const levels = available.filter(isQuality).sort((a, b) => rank(a) - rank(b));
  if (levels.length === 0) return null;
  if (target === "highest") return levels[0];
  return levels.find((q) => rank(q) >= rank(target)) ?? levels[levels.length - 1];
}

/**
 * Reads a row of YouTube's quality menu: "1080p60 HD" gives `hd1080`. YouTube always
 * lists Auto last, so a number-less last row is Auto whatever the UI language.
 */
export function labelToQuality(text: string, isLastItem: boolean): Preference | null {
  if (/\bauto\b/i.test(text)) return "auto";
  const height = /(\d{3,4})p/.exec(text)?.[1];
  if (height === undefined) return isLastItem ? "auto" : null;
  return HEIGHT_TO_QUALITY[height] ?? null;
}

function rank(quality: Quality): number {
  return QUALITIES.indexOf(quality);
}

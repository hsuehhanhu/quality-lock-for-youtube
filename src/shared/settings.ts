import { isPreference, type Preference } from "./quality";

export interface Settings {
  preferredQuality: Preference;
  /** When on, a quality picked in YouTube's own menu becomes the saved preference. */
  rememberManual: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  preferredQuality: "highest",
  rememberManual: false,
};

export function isSettings(value: unknown): value is Settings {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return isPreference(v.preferredQuality) && typeof v.rememberManual === "boolean";
}

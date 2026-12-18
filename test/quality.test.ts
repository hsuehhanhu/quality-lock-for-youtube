import { describe, expect, it } from "vite-plus/test";
import { isPreference, labelToQuality, pickQuality } from "../src/shared/quality";

const OFFERED = ["hd1080", "hd720", "large", "medium", "small", "tiny", "auto"];

describe("pickQuality", () => {
  it("picks the exact match", () => {
    expect(pickQuality(OFFERED, "hd720")).toBe("hd720");
  });

  it("picks the best one below when the target is missing", () => {
    expect(pickQuality(["hd2160", "hd1080", "hd720", "auto"], "hd1440")).toBe("hd1080");
  });

  it("picks the best available when the target is above everything", () => {
    expect(pickQuality(OFFERED, "hd2160")).toBe("hd1080");
  });

  it("picks the lowest available when the target is below everything", () => {
    expect(pickQuality(["large", "medium"], "tiny")).toBe("medium");
  });

  it("picks the top one for 'highest', including 8K", () => {
    expect(pickQuality(OFFERED, "highest")).toBe("hd1080");
    expect(pickQuality(["hd1080", "highres", "hd2160"], "highest")).toBe("highres");
  });

  it("ignores 'auto' and unknown levels, whatever the order", () => {
    expect(pickQuality(["auto", "hd720", "something-new", "hd1080"], "highest")).toBe("hd1080");
  });

  it("returns null when nothing usable is on offer", () => {
    expect(pickQuality([], "highest")).toBeNull();
    expect(pickQuality(["auto"], "hd1080")).toBeNull();
  });
});

describe("labelToQuality", () => {
  it.each([
    ["720p", "hd720"],
    ["1080p60 HD", "hd1080"],
    ["1080p Premium", "hd1080"],
    ["2160p60 4K", "hd2160"],
    ["4320p 8K", "highres"],
    ["144p", "tiny"],
  ])("reads %j as %s", (text, expected) => {
    expect(labelToQuality(text, false)).toBe(expected);
  });

  it("reads the last row without a number as Auto, in any language", () => {
    expect(labelToQuality("Automatisch", true)).toBe("auto");
    expect(labelToQuality("自動", true)).toBe("auto");
  });

  it("reads a row that says Auto as Auto even when it shows the current quality", () => {
    expect(labelToQuality("Auto (720p)", true)).toBe("auto");
  });

  it("ignores a row without a number that is not last", () => {
    expect(labelToQuality("Something else", false)).toBeNull();
  });

  it("ignores heights it does not know", () => {
    expect(labelToQuality("999p", false)).toBeNull();
  });
});

describe("isPreference", () => {
  it("accepts qualities, 'highest' and 'auto'", () => {
    for (const value of ["hd1080", "tiny", "highest", "auto"]) {
      expect(isPreference(value)).toBe(true);
    }
  });

  it("rejects anything else", () => {
    for (const value of ["", "1080p", "HIGHEST", null, undefined, 1080, {}]) {
      expect(isPreference(value)).toBe(false);
    }
  });
});

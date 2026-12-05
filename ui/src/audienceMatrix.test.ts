import { describe, expect, it } from "vitest";

import type { SubscriptionListItem } from "./client";
import { buildAudienceMatrix, placeProfile } from "./audienceMatrix";

function file(name: string, tags: string[] = [], id = name): SubscriptionListItem {
  return { id, kind: "file", name, tags, has_url: false, has_inline_content: false, step_count: 0, disabled_step_count: 0, imported: true } as SubscriptionListItem;
}

describe("placeProfile", () => {
  it("reads the platform from tags first, with clash meaning Mihomo", () => {
    expect(placeProfile("for-openjobs-inner", ["openjobs", "clash"])).toEqual({ audience: "openjobs", platform: "mihomo", via: "tag" });
    expect(placeProfile("for-cdcd-stash", ["cdcd", "self", "stash"])).toEqual({ audience: "cdcd", platform: "stash", via: "tag" });
  });

  it("takes the platform word out of the name wherever it sits", () => {
    expect(placeProfile("for-loon-novpn")).toEqual({ audience: "novpn", platform: "loon", via: "name" });
    expect(placeProfile("for-clash-novpn")).toEqual({ audience: "novpn", platform: "mihomo", via: "name" });
    expect(placeProfile("for-openjobs-shenzhen-loon")).toEqual({ audience: "openjobs-shenzhen", platform: "loon", via: "name" });
  });

  it("treats a for- profile with no platform word as the Mihomo one, and drops default-profile endings", () => {
    expect(placeProfile("for-cdcd-self-use", ["cdcd", "self"])).toEqual({ audience: "cdcd", platform: "mihomo", via: "convention" });
    expect(placeProfile("for-openjobs-fangfang")).toEqual({ audience: "openjobs-fangfang", platform: "mihomo", via: "convention" });
  });

  it("leaves names outside the convention off the grid", () => {
    expect(placeProfile("merge-openjobs")).toBeUndefined();
    expect(placeProfile("for-")).toBeUndefined();
    expect(placeProfile("for-stash")).toBeUndefined();
  });
});

describe("buildAudienceMatrix", () => {
  it("places the live store's profiles and ignores sources and collections", () => {
    const items = [
      file("for-cdcd-self-use", ["cdcd", "self"], "f-cd-self"),
      file("for-cdcd-loon", ["cdcd", "self", "loon"]),
      file("for-clash-novpn", ["openjobs", "metix", "clash", "novpn"]),
      file("for-loon-novpn", ["openjobs", "metix", "loon", "novpn"]),
      file("for-openjobs-shenzhen", ["openjobs", "clash", "shenzhen"]),
      file("for-openjobs-shenzhen-loon"),
      { ...file("merge-openjobs"), kind: "collection" },
      { ...file("for-cdcd-raw"), kind: "sub" },
    ];
    const m = buildAudienceMatrix(items, new Set(["f-cd-self"]));
    expect(m.platforms).toEqual(["mihomo", "loon"]);
    expect(m.audiences).toEqual(["cdcd", "novpn", "openjobs-shenzhen"]);
    expect(m.cells.get("cdcd::mihomo")?.hasShare).toBe(true);
    expect(m.cells.get("novpn::mihomo")?.name).toBe("for-clash-novpn");
    expect(m.cells.get("openjobs-shenzhen::loon")?.name).toBe("for-openjobs-shenzhen-loon");
  });

  it("keeps one record per cell, a shared one over an unshared one, and names the rest as variants", () => {
    const m = buildAudienceMatrix(
      [file("for-openjobs-inner", ["clash"], "a"), file("for-openjobs", ["clash"], "b")],
      new Set(["b"]),
    );
    const cell = m.cells.get("openjobs::mihomo")!;
    expect(cell.recordId).toBe("b");
    expect(cell.variants).toEqual(["for-openjobs-inner"]);
  });
});

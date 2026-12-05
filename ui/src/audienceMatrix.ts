/**
 * audienceMatrix.ts: places each rendered profile file on an audience x client
 * platform grid (the `lattice.substore-profiles.v1` spec in setup-vpn) and runs
 * static stealth and exposure checks on records and shares.
 *
 * The store does not record a profile's platform as a field, so it is read in
 * this order: the record's tags (`clash` is Mihomo), then a platform token in
 * the name (`for-cdcd-stash`, `for-loon-novpn`), then the spec's convention
 * that a `for-` profile with no platform token is the Mihomo one
 * (`for-cdcd-self-use`, `for-openjobs-inner`). Only file records are profiles;
 * sources and collections feed them and never sit on the grid.
 */
import type { SubscriptionListItem } from "./client";

export const KNOWN_PLATFORMS = ["mihomo", "stash", "loon", "egern", "shadowrocket", "surge", "sing-box"] as const;
export type ClientPlatform = (typeof KNOWN_PLATFORMS)[number];

/** Words in tags or names that mean a platform. */
const PLATFORM_ALIASES: Record<string, ClientPlatform> = {
  mihomo: "mihomo",
  clash: "mihomo",
  clashmeta: "mihomo",
  stash: "stash",
  loon: "loon",
  egern: "egern",
  shadowrocket: "shadowrocket",
  surge: "surge",
  "sing-box": "sing-box",
  singbox: "sing-box",
};

/** Name endings that say "the default profile for this audience", not a different audience. */
const DEFAULT_PROFILE_SUFFIXES = ["-self-use", "-self", "-inner"];

export interface AudienceMatrixCell {
  recordId: string;
  name: string;
  audience: string;
  platform: ClientPlatform;
  hasShare: boolean;
  staged: boolean;
  /** Other profile files that classify to the same cell, by name. */
  variants: string[];
}

export interface AudienceMatrixSummary {
  audiences: string[];
  platforms: ClientPlatform[];
  cells: Map<string, AudienceMatrixCell>; // `${audience}::${platform}`
  stealthWarnings: Array<{ recordId: string; name: string; reason: string }>;
}

export interface ProfilePlacement {
  audience: string;
  platform: ClientPlatform;
  /** Where the platform came from, for the cell's title. */
  via: "tag" | "name" | "convention";
}

/** Where a profile file sits on the grid, or undefined when it is not a `for-` profile. */
export function placeProfile(name: string, tags: readonly string[] = []): ProfilePlacement | undefined {
  const lower = name.trim().toLowerCase();
  if (!lower.startsWith("for-") || lower.length <= 4) return undefined;
  const tokens = lower.slice(4).split("-").filter(Boolean);

  let platform: ClientPlatform | undefined;
  let via: ProfilePlacement["via"] = "convention";
  for (const tag of tags) {
    const hit = PLATFORM_ALIASES[tag.trim().toLowerCase()];
    if (hit) {
      platform = hit;
      via = "tag";
      break;
    }
  }
  // The platform word leaves the name whichever source named it, so the
  // audience is what is left: for-loon-novpn and for-clash-novpn are both novpn.
  const rest = tokens.filter((token) => {
    const hit = PLATFORM_ALIASES[token];
    if (!hit) return true;
    if (!platform) {
      platform = hit;
      via = "name";
    }
    return false;
  });
  platform ??= "mihomo";

  let audience = rest.join("-");
  for (const suffix of DEFAULT_PROFILE_SUFFIXES) {
    if (audience.endsWith(suffix) && audience.length > suffix.length) {
      audience = audience.slice(0, -suffix.length);
      break;
    }
  }
  if (!audience) return undefined;
  return { audience, platform, via };
}

export function buildAudienceMatrix(
  items: readonly SubscriptionListItem[],
  sharedRecordIds: ReadonlySet<string>,
): AudienceMatrixSummary {
  const cells = new Map<string, AudienceMatrixCell>();
  const audSet = new Set<string>();
  const platSet = new Set<ClientPlatform>();
  const stealthWarnings: Array<{ recordId: string; name: string; reason: string }> = [];

  for (const item of items) {
    const rawName = (item.name || item.display_name || item.id || "").trim();
    const lower = rawName.toLowerCase();

    if (item.kind === "file") {
      const place = placeProfile(rawName, item.tags ?? []);
      if (place) {
        const key = `${place.audience}::${place.platform}`;
        const held = cells.get(key);
        const shared = sharedRecordIds.has(item.id);
        // A shared profile takes the cell over an unshared one; the other is a variant.
        if (held && !(shared && !held.hasShare)) {
          held.variants.push(rawName);
        } else {
          cells.set(key, {
            recordId: item.id,
            name: rawName,
            audience: place.audience,
            platform: place.platform,
            hasShare: shared,
            staged: !!item.staged_revision,
            variants: held ? [held.name, ...held.variants] : [],
          });
        }
        audSet.add(place.audience);
        platSet.add(place.platform);
      }
    }

    // Stealth & exposure hygiene static check on record metadata
    const tags = (item.tags ?? []).join(" ").toLowerCase();
    if (/skip-cert-verify|insecure/i.test(tags)) {
      stealthWarnings.push({
        recordId: item.id,
        name: rawName,
        reason: "Insecure TLS tag marker detected; verify skip-cert-verify is false",
      });
    }
    if (sharedRecordIds.has(item.id) && (item.kind === "sub" || !item.kind) && lower.includes("raw")) {
      stealthWarnings.push({
        recordId: item.id,
        name: rawName,
        reason: "Raw upstream source has an active public share; prefer sharing rendered profile files only",
      });
    }
  }

  const audiences = [...audSet].sort();
  const platforms = KNOWN_PLATFORMS.filter((p) => platSet.has(p));
  return { audiences, platforms, cells, stealthWarnings };
}

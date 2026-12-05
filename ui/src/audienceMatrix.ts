/**
 * audienceMatrix.ts: Recognizes `lattice.substore-profiles.v1` audience × client
 * platform profile records (e.g. `cdcd-mihomo`, `openjobs-stash`, `openjobs-sz-loon`)
 * and performs static stealth / exposure hygiene checks on records & shares.
 */
import type { SubscriptionListItem } from "./client";

export const KNOWN_PLATFORMS = ["mihomo", "stash", "loon", "egern", "shadowrocket", "surge", "sing-box"] as const;
export type ClientPlatform = (typeof KNOWN_PLATFORMS)[number];

export interface AudienceMatrixCell {
  recordId: string;
  name: string;
  audience: string;
  platform: ClientPlatform;
  hasShare: boolean;
  staged: boolean;
}

export interface AudienceMatrixSummary {
  audiences: string[];
  platforms: ClientPlatform[];
  cells: Map<string, AudienceMatrixCell>; // `${audience}::${platform}`
  stealthWarnings: Array<{ recordId: string; name: string; reason: string }>;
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
    const rawName = (item.display_name || item.name || item.id || "").trim();
    const lower = rawName.toLowerCase();

    // Check if record matches `<audience>-<platform>` convention
    for (const plat of KNOWN_PLATFORMS) {
      const suffix = `-${plat}`;
      if (lower.endsWith(suffix) && lower.length > suffix.length) {
        const audience = rawName.slice(0, rawName.length - suffix.length);
        audSet.add(audience);
        platSet.add(plat);
        cells.set(`${audience}::${plat}`, {
          recordId: item.id,
          name: rawName,
          audience,
          platform: plat,
          hasShare: sharedRecordIds.has(item.id),
          staged: !!item.staged_revision,
        });
        break;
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

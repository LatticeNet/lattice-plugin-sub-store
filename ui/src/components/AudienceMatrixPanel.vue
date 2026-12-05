<script setup lang="ts">
import { computed } from "vue";
import { PcPanel, PcPanelHeader } from "@latticenet/plugin-bridge/chassis";

import type { SubscriptionListItem } from "../client";
import { buildAudienceMatrix } from "../audienceMatrix";

const props = defineProps<{
  items: readonly SubscriptionListItem[];
  sharedIds: ReadonlySet<string>;
  selectedId?: string;
}>();

const emit = defineEmits<{ select: [recordId: string] }>();

const matrix = computed(() => buildAudienceMatrix(props.items, props.sharedIds));
const hasMatrix = computed(() => matrix.value.audiences.length > 0 && matrix.value.platforms.length > 0);
</script>

<template>
  <PcPanel v-if="hasMatrix || matrix.stealthWarnings.length" label="Audience & Client Profile Matrix">
    <PcPanelHeader
      title="Audience × Client Platform Delivery Matrix"
      description="Maps audience tiers (personal, openjobs, regional, novpn) across Mihomo, Stash, Loon, Egern, and Shadowrocket artifacts, plus stealth publishing posture."
    />

    <div v-if="matrix.stealthWarnings.length" class="stealth-warn-list">
      <div v-for="w in matrix.stealthWarnings" :key="w.recordId" class="stealth-warn-item">
        <strong>{{ w.name }}:</strong> {{ w.reason }}
      </div>
    </div>

    <div v-if="hasMatrix" class="matrix-scroll">
      <table class="audience-table">
        <thead>
          <tr>
            <th>Audience</th>
            <th v-for="plat in matrix.platforms" :key="plat">{{ plat }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="aud in matrix.audiences" :key="aud">
            <td class="aud-name"><strong>{{ aud }}</strong></td>
            <td v-for="plat in matrix.platforms" :key="plat">
              <button
                v-if="matrix.cells.get(`${aud}::${plat}`)"
                type="button"
                class="matrix-chip"
                :data-active="selectedId === matrix.cells.get(`${aud}::${plat}`)!.recordId || undefined"
                :data-shared="matrix.cells.get(`${aud}::${plat}`)!.hasShare || undefined"
                @click="emit('select', matrix.cells.get(`${aud}::${plat}`)!.recordId)"
              >
                <span class="dot" />
                <span>{{ matrix.cells.get(`${aud}::${plat}`)!.hasShare ? "shared" : "unlisted" }}</span>
              </button>
              <span v-else class="matrix-empty">-</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </PcPanel>
</template>

<style scoped>
.stealth-warn-list {
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.stealth-warn-item {
  font-size: 12px;
  padding: 6px 10px;
  border-radius: 4px;
  border: 1px solid var(--tone-warn, #f59e0b);
  color: var(--tone-warn, #f59e0b);
}
.matrix-scroll {
  overflow-x: auto;
}
.audience-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.audience-table th,
.audience-table td {
  padding: 6px 8px;
  border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.2));
  text-align: left;
}
.aud-name {
  font-family: var(--font-mono, monospace);
}
.matrix-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid var(--border, rgba(128, 128, 128, 0.3));
  background: transparent;
  color: inherit;
  font-size: 11px;
  cursor: pointer;
}
.matrix-chip[data-shared="true"] {
  border-color: var(--tone-ok, #10b981);
}
.matrix-chip[data-active="true"] {
  background: rgba(16, 185, 129, 0.14);
}
.matrix-chip .dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--muted-foreground, #888);
}
.matrix-chip[data-shared="true"] .dot {
  background: var(--tone-ok, #10b981);
}
.matrix-empty {
  color: var(--muted-foreground, #888);
}
</style>

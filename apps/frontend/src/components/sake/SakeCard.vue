<script setup lang="ts">
import type { FlavorProfile, MySakeItem } from "@sake-app/shared";
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import { createFavorite, deleteFavorite } from "../../api/favoriteApi";
import { createImageViewUrl } from "../../api/imageApi";

type FlavorKey = keyof FlavorProfile;

const props = withDefaults(
  defineProps<{
    item: MySakeItem;
    to?: string;
    hideFavorite?: boolean;
    hideRating?: boolean;
    hideImage?: boolean;
  }>(),
  {
    to: undefined,
    hideFavorite: false,
    hideRating: false,
    hideImage: false,
  },
);

const emit = defineEmits<{
  favoriteChanged: [];
}>();

const flavorAxes: { key: FlavorKey; label: string }[] = [
  { key: "fruity", label: "華やか" },
  { key: "mellow", label: "芳醇" },
  { key: "rich", label: "重厚" },
  { key: "calm", label: "穏やか" },
  { key: "dry", label: "ドライ" },
  { key: "light", label: "軽快" },
];

const imageSrc = ref<string | null>(null);
const isFavoriteUpdating = ref(false);

const hasFlavor = computed(() => Boolean(props.item.flavor));
const detailPath = computed(
  () => props.to ?? `/sakes/${encodeURIComponent(props.item.sakeId)}`,
);
const cardClasses = computed(() => ({
  "has-image": Boolean(imageSrc.value),
  "has-flavor": hasFlavor.value,
  "no-flavor": !hasFlavor.value,
  "hide-image": props.hideImage,
}));

watch(
  () => props.item.imageUrl,
  async (imageUrl) => {
    imageSrc.value = null;

    if (!imageUrl || props.hideImage) {
      return;
    }

    if (imageUrl.startsWith("http")) {
      imageSrc.value = imageUrl;
      return;
    }

    try {
      const response = await createImageViewUrl(imageUrl);
      imageSrc.value = response.viewUrl;
    } catch (error) {
      console.error(error);
    }
  },
  { immediate: true },
);

async function toggleFavorite() {
  if (isFavoriteUpdating.value) {
    return;
  }

  isFavoriteUpdating.value = true;

  try {
    if (props.item.isFavorite) {
      await deleteFavorite(props.item.sakeId);
    } else {
      await createFavorite({
        sakeId: props.item.sakeId,
        sakeNameSnapshot: props.item.sakeName,
        breweryNameSnapshot: props.item.breweryName,
        flavorSnapshot: props.item.flavor,
        imageUrl: props.item.imageUrl,
      });
    }

    emit("favoriteChanged");
  } finally {
    isFavoriteUpdating.value = false;
  }
}

function normalizedFlavorValue(value: number | undefined) {
  return Math.max(0, Math.min(1, value ?? 0));
}

function formatFlavor(value: number | undefined) {
  return Math.round(normalizedFlavorValue(value) * 100);
}

function radarPoint(index: number, value: number, size = 150): string {
  const center = size / 2;
  const radius = size * 0.34 * normalizedFlavorValue(value);
  const angle = -Math.PI / 2 + (Math.PI * 2 * index) / flavorAxes.length;

  return `${center + Math.cos(angle) * radius},${center + Math.sin(angle) * radius}`;
}

function radarPolygon(flavor?: FlavorProfile, fallbackValue = 1): string {
  const values = flavor
    ? flavorAxes.map((axis) => flavor[axis.key])
    : flavorAxes.map(() => fallbackValue);

  return values.map((value, index) => radarPoint(index, value)).join(" ");
}

function radarAxisEnd(index: number): string {
  return radarPoint(index, 1);
}
</script>

<template>
  <article class="sake-card" :class="cardClasses">
    <RouterLink
      class="card-link"
      :to="detailPath"
      :aria-label="`${item.sakeName} の詳細を見る`"
    />
    <div class="top-row">
      <div v-if="!hideImage" class="image-link">
        <img
          v-if="imageSrc"
          class="label-image"
          :src="imageSrc"
          :alt="`${item.sakeName} のラベル写真`"
        />
        <div v-else class="image-placeholder">
          <span class="placeholder-icon">酒</span>
          <span>画像なし</span>
        </div>
      </div>

      <div class="summary">
        <div class="title-row">
          <h2>{{ item.sakeName }}</h2>
          <button
            v-if="!hideFavorite"
            type="button"
            class="favorite-button"
            :class="{ active: item.isFavorite }"
            :disabled="isFavoriteUpdating"
            :aria-label="item.isFavorite ? 'お気に入り解除' : 'お気に入り登録'"
            @click="toggleFavorite"
          >
            {{ item.isFavorite ? "★" : "☆" }}
          </button>
        </div>

        <p v-if="item.breweryName" class="brewery">{{ item.breweryName }}</p>

        <div class="meta-row">
          <span>{{ item.lastDrankAt }}</span>
          <span v-if="!hideRating && item.rating" class="rating">★ {{ item.rating }}</span>
          <span v-else-if="!hideRating" class="muted">未評価</span>
        </div>

        <p v-if="item.memo" class="memo">{{ item.memo }}</p>
      </div>
    </div>

    <div v-if="item.flavor" class="flavor-row">
      <svg class="radar" viewBox="0 0 150 150" aria-hidden="true">
        <polygon class="radar-grid radar-grid-outer" :points="radarPolygon()" />
        <polygon class="radar-grid radar-grid-inner" :points="radarPolygon(undefined, 0.5)" />
        <line
          v-for="(_, index) in flavorAxes"
          :key="index"
          class="radar-axis"
          x1="75"
          y1="75"
          :x2="radarAxisEnd(index).split(',')[0]"
          :y2="radarAxisEnd(index).split(',')[1]"
        />
        <polygon class="radar-fill" :points="radarPolygon(item.flavor)" />
        <text class="radar-label radar-label-top" x="75" y="14">華やか</text>
        <text class="radar-label radar-label-upper-right" x="134" y="48">芳醇</text>
        <text class="radar-label radar-label-lower-right" x="134" y="105">重厚</text>
        <text class="radar-label radar-label-bottom" x="75" y="142">穏やか</text>
        <text class="radar-label radar-label-lower-left" x="16" y="105">ドライ</text>
        <text class="radar-label radar-label-upper-left" x="16" y="48">軽快</text>
      </svg>

      <div class="flavor-values">
        <span v-for="axis in flavorAxes" :key="axis.key" class="flavor-value">
          <span>{{ axis.label }}</span>
          <strong>{{ formatFlavor(item.flavor[axis.key]) }}</strong>
        </span>
      </div>
    </div>

    <div v-else class="missing-flavor">
      <strong>フレーバーデータ未取得</strong>
      <span>
        さけのわ未登録、またはレーダーチャートが無い銘柄として表示しています。
      </span>
    </div>
  </article>
</template>

<style scoped>
.sake-card {
  background:
    linear-gradient(#fff, #fff) padding-box,
    linear-gradient(135deg, var(--color-border), var(--color-border-strong)) border-box;
  border: 1px solid transparent;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  display: grid;
  gap: 16px;
  min-width: 0;
  padding: 16px;
  position: relative;
  transition:
    box-shadow 160ms ease,
    transform 160ms ease;
}

.sake-card:hover {
  box-shadow: var(--shadow-card-hover);
  transform: translateY(-2px);
}

.card-link {
  border-radius: var(--radius-lg);
  inset: 0;
  position: absolute;
  z-index: 1;
}

.top-row {
  display: grid;
  gap: 16px;
  grid-template-columns: 112px minmax(0, 1fr);
}

.hide-image .top-row {
  grid-template-columns: 1fr;
}

.hide-image .summary {
  gap: 6px;
}

.hide-image .meta-row {
  color: #8a651f;
  font-weight: 700;
}

.hide-image .memo {
  margin-top: 2px;
}

.image-link {
  border-radius: var(--radius-md);
  display: block;
  overflow: hidden;
  text-decoration: none;
}

.label-image,
.image-placeholder {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  height: 142px;
  width: 112px;
}

.label-image {
  display: block;
  object-fit: cover;
}

.image-placeholder {
  align-items: center;
  background: linear-gradient(180deg, #f7f0e1, #ece1cd);
  color: var(--color-text-muted);
  display: grid;
  font-size: 0.8rem;
  gap: 6px;
  justify-items: center;
  padding: 16px;
}

.placeholder-icon {
  align-items: center;
  background: #fff;
  border-radius: var(--radius-pill);
  color: var(--color-primary-dark);
  display: flex;
  font-weight: 800;
  height: 38px;
  justify-content: center;
  width: 38px;
}

.summary {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.title-row {
  align-items: start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.name-link {
  color: inherit;
  min-width: 0;
  text-decoration: none;
}

h2 {
  color: var(--color-text);
  font-size: 1.08rem;
  line-height: 1.35;
  margin: 0;
  overflow-wrap: anywhere;
}

p {
  margin: 0;
}

.brewery,
.memo,
.muted,
.missing-flavor span {
  color: var(--color-text-muted);
}

.brewery,
.meta-row,
.memo {
  font-size: 0.86rem;
  line-height: 1.55;
}

.meta-row {
  align-items: center;
  color: var(--color-text-muted);
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.rating,
.favorite-button.active {
  color: #a8701a;
}

.favorite-button {
  background: transparent;
  border: 0;
  color: #bbc2b9;
  cursor: pointer;
  flex: 0 0 auto;
  font: inherit;
  font-size: 1.25rem;
  font-weight: 800;
  line-height: 1;
  padding: 0;
  position: relative;
  z-index: 2;
}

.favorite-button:disabled {
  cursor: wait;
  opacity: 0.55;
}

.flavor-row {
  align-items: center;
  border-top: 1px solid var(--color-border);
  display: grid;
  gap: 14px;
  grid-template-columns: 150px minmax(0, 1fr);
  padding-top: 14px;
}

.radar {
  height: 150px;
  overflow: visible;
  width: 150px;
}

.radar-grid {
  fill: #fbf7ee;
  stroke: #b7a98d;
  stroke-width: 1;
}

.radar-grid-outer {
  stroke: var(--color-primary-dark);
  stroke-width: 1.2;
}

.radar-grid-inner {
  fill: transparent;
  stroke-dasharray: 3 3;
}

.radar-axis {
  stroke: #ded2bd;
  stroke-width: 1;
}

.radar-fill {
  fill: rgb(199 154 69 / 32%);
  stroke: #9b6d25;
  stroke-linejoin: round;
  stroke-width: 1.8;
}

.radar-label {
  fill: var(--color-primary);
  font-size: 8px;
  font-weight: 700;
  paint-order: stroke;
  stroke: #fff;
  stroke-linejoin: round;
  stroke-width: 3px;
}

.radar-label-top,
.radar-label-bottom {
  text-anchor: middle;
}

.radar-label-upper-right,
.radar-label-lower-right {
  text-anchor: end;
}

.radar-label-upper-left,
.radar-label-lower-left {
  text-anchor: start;
}

.flavor-values {
  align-content: center;
  align-self: center;
  display: grid;
  gap: 7px;
  grid-template-columns: minmax(0, 1fr);
  min-width: 0;
}

.flavor-value {
  align-items: center;
  background: var(--color-surface-green);
  border-radius: var(--radius-pill);
  display: grid;
  gap: 6px;
  grid-template-columns: minmax(42px, 1fr) 30px;
  min-width: 0;
  padding: 7px 9px;
}

.flavor-value span {
  color: var(--color-primary);
  font-size: 0.78rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flavor-value strong {
  color: var(--color-primary-dark);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.missing-flavor {
  background: #f6f9fb;
  border: 1px solid #d8e6f1;
  border-radius: var(--radius-md);
  display: grid;
  gap: 4px;
  padding: 14px;
}

.missing-flavor strong {
  color: var(--color-primary-dark);
  font-size: 0.92rem;
}

.missing-flavor span {
  font-size: 0.82rem;
  line-height: 1.6;
}

@media (max-width: 760px) {
  .top-row,
  .flavor-row {
    grid-template-columns: 1fr;
  }

  .flavor-row {
    justify-items: center;
  }

  .label-image,
  .image-placeholder {
    height: 190px;
    width: 100%;
  }

  .radar {
    justify-self: center;
  }

  .flavor-values {
    grid-template-columns: 1fr;
    justify-self: stretch;
    width: 100%;
  }
}
</style>

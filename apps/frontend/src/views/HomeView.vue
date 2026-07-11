<script setup lang="ts">
import type {
  FlavorProfile,
  MySakeItem,
  SakeDetailResponse,
  SakeRecommendation,
  SakeSearchResult,
} from "@sake-app/shared";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import EmptyState from "../components/common/EmptyState.vue";
import ErrorMessage from "../components/common/ErrorMessage.vue";
import LoadingState from "../components/common/LoadingState.vue";
import SakenowaAttribution from "../components/common/SakenowaAttribution.vue";
import SakeCard from "../components/sake/SakeCard.vue";
import {
  getMySakes,
  getRecommendations,
  getSakeDetail,
  searchSakes,
} from "../api/sakeApi";

type HomeMode = "record" | "search";
type FlavorKey = keyof FlavorProfile;
type MySakeSortOption =
  | "lastDrankAtDesc"
  | "lastDrankAtAsc"
  | "ratingDesc"
  | "sakeNameAsc";

type DemoMySakeItem = MySakeItem;

const demoMySakes: DemoMySakeItem[] = [
  {
    sakeId: "144",
    sakeName: "十四代",
    breweryName: "高木酒造",
    flavor: {
      fruity: 0.88,
      mellow: 0.78,
      rich: 0.42,
      calm: 0.34,
      dry: 0.32,
      light: 0.72,
    },
    imageUrl:
      "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=240&q=80",
    rating: 4.5,
    memo: "フルーティーで飲みやすい。バランスが良い。",
    isFavorite: true,
    lastDrankAt: "2026-06-18",
  },
  {
    sakeId: "109",
    sakeName: "新政",
    breweryName: "新政酒造",
    flavor: {
      fruity: 0.76,
      mellow: 0.54,
      rich: 0.36,
      calm: 0.48,
      dry: 0.5,
      light: 0.82,
    },
    rating: 4.2,
    memo: "爽やかで透明感がある。酸味が心地よい。",
    isFavorite: false,
    lastDrankAt: "2026-06-10",
  },
  {
    sakeId: "manual#kuradashi",
    sakeName: "蔵出し直汲み 純米生原酒",
    breweryName: "○○酒造",
    imageUrl:
      "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=240&q=80",
    rating: 4,
    memo: "さけのわ未登録。開けたてのガス感がよかった。",
    isFavorite: true,
    lastDrankAt: "2026-05-30",
  },
  {
    sakeId: "manual#noimage",
    sakeName: "旅先で飲んだ地酒",
    breweryName: "小さな酒蔵",
    memo: "画像も風味データも無い手入力記録。",
    isFavorite: false,
    lastDrankAt: "2026-05-12",
  },
];

const demoSearchResults: SakeSearchResult[] = [
  { sakeId: "144", name: "十四代" },
  { sakeId: "109", name: "新政" },
  { sakeId: "887", name: "獺祭" },
];

const demoRecommendations: SakeRecommendation[] = [
  {
    sakeId: "58",
    similarity: 0.96,
    flavor: {
      fruity: 0.84,
      mellow: 0.72,
      rich: 0.4,
      calm: 0.38,
      dry: 0.34,
      light: 0.76,
    },
  },
  {
    sakeId: "258",
    similarity: 0.92,
    flavor: {
      fruity: 0.78,
      mellow: 0.7,
      rich: 0.46,
      calm: 0.44,
      dry: 0.38,
      light: 0.7,
    },
  },
];

const mode = ref<HomeMode>("record");
const mySakes = ref<MySakeItem[]>([]);
const mySakeSearchQuery = ref("");
const mySakeSortOption = ref<MySakeSortOption>("lastDrankAtDesc");
const filterFavoritesOnly = ref(false);
const filterWithImageOnly = ref(false);
const filterWithFlavorOnly = ref(false);
const searchQuery = ref("");
const searchResults = ref<SakeSearchResult[]>([]);
const selectedSake = ref<SakeDetailResponse | null>(null);
const recommendations = ref<SakeRecommendation[]>([]);
const recommendationCards = ref<MySakeItem[]>([]);
const isLoadingMySakes = ref(false);
const isSearching = ref(false);
const isLoadingRecommendations = ref(false);
const noticeMessage = ref<string | null>(null);
const searchNoticeMessage = ref<string | null>(null);

const flavorAxes: { key: FlavorKey; label: string }[] = [
  { key: "fruity", label: "華やか" },
  { key: "mellow", label: "芳醇" },
  { key: "rich", label: "重厚" },
  { key: "calm", label: "穏やか" },
  { key: "dry", label: "ドライ" },
  { key: "light", label: "軽快" },
];

const filteredMySakes = computed(() => {
  const keyword = mySakeSearchQuery.value.trim().toLowerCase();

  const filtered = mySakes.value.filter((sake) => {
    if (keyword) {
      const searchableText = [sake.sakeName, sake.breweryName, sake.memo]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!searchableText.includes(keyword)) {
        return false;
      }
    }

    if (filterFavoritesOnly.value && !sake.isFavorite) {
      return false;
    }

    if (filterWithImageOnly.value && !sake.imageUrl) {
      return false;
    }

    if (filterWithFlavorOnly.value && !sake.flavor) {
      return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (mySakeSortOption.value) {
      case "lastDrankAtAsc":
        return a.lastDrankAt.localeCompare(b.lastDrankAt);
      case "ratingDesc":
        return (b.rating ?? 0) - (a.rating ?? 0);
      case "sakeNameAsc":
        return a.sakeName.localeCompare(b.sakeName, "ja");
      case "lastDrankAtDesc":
      default:
        return b.lastDrankAt.localeCompare(a.lastDrankAt);
    }
  });
});

const selectedSakeCard = computed<MySakeItem | null>(() => {
  if (!selectedSake.value) {
    return null;
  }

  return {
    sakeId: selectedSake.value.sakeId,
    sakeName: selectedSake.value.name,
    breweryName: selectedSake.value.breweryName,
    flavor: selectedSake.value.flavor,
    memo: "詳細画面で味わいとAI理由つきのおすすめを確認できます。",
    isFavorite: false,
    lastDrankAt: "検索したお酒",
  };
});

function setMode(nextMode: HomeMode) {
  mode.value = nextMode;
}

function formatSimilarityPercent(similarity: number) {
  const percent = Math.max(0, Math.min(99.9, similarity * 100));

  return `${percent.toFixed(1)}%`;
}

function normalizedFlavorValue(value: number | undefined) {
  if (value === undefined || Number.isNaN(value)) {
    return 0;
  }

  return Math.max(0, Math.min(1, value > 1 ? value / 100 : value));
}

function formatFlavor(value: number | undefined) {
  return Math.round(normalizedFlavorValue(value) * 100);
}

function radarPoint(index: number, value: number, size = 190): string {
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

async function buildRecommendationCards(
  candidates: SakeRecommendation[],
): Promise<MySakeItem[]> {
  const cards = await Promise.all(
    candidates.map(async (recommendation) => {
      try {
        const detail = await getSakeDetail(recommendation.sakeId);

        return {
          sakeId: recommendation.sakeId,
          sakeName: detail.name,
          breweryName: detail.breweryName,
          flavor: recommendation.flavor,
          memo: recommendation.reason,
          isFavorite: false,
          lastDrankAt: `類似度 ${formatSimilarityPercent(recommendation.similarity)}`,
        };
      } catch (error) {
        console.error(error);

        return {
          sakeId: recommendation.sakeId,
          sakeName: `sake #${recommendation.sakeId}`,
          flavor: recommendation.flavor,
          memo: recommendation.reason,
          isFavorite: false,
          lastDrankAt: `類似度 ${formatSimilarityPercent(recommendation.similarity)}`,
        };
      }
    }),
  );

  return cards;
}

async function loadMySakes() {
  isLoadingMySakes.value = true;
  noticeMessage.value = null;

  try {
    mySakes.value = await getMySakes();
  } catch (error) {
    console.error(error);
    mySakes.value = demoMySakes;
    noticeMessage.value =
      "APIから取得できないため、カード確認用のサンプルを表示しています。";
  } finally {
    isLoadingMySakes.value = false;
  }
}

async function submitSearch() {
  const q = searchQuery.value.trim();

  if (!q) {
    searchNoticeMessage.value = "検索キーワードを入力してください。";
    return;
  }

  isSearching.value = true;
  searchNoticeMessage.value = null;
  selectedSake.value = null;
  recommendations.value = [];
  recommendationCards.value = [];

  try {
    searchResults.value = await searchSakes(q);
  } catch (error) {
    console.error(error);
    searchResults.value = demoSearchResults;
    searchNoticeMessage.value =
      "APIから検索できないため、サンプル候補を表示しています。";
  } finally {
    isSearching.value = false;
  }
}

async function selectSake(result: SakeSearchResult) {
  isLoadingRecommendations.value = true;
  searchNoticeMessage.value = null;
  recommendations.value = [];
  recommendationCards.value = [];

  try {
    try {
      selectedSake.value = await getSakeDetail(result.sakeId);
    } catch (error) {
      console.error(error);
      selectedSake.value = {
        sakeId: result.sakeId,
        name: result.name,
        breweryName: result.breweryName,
      };
    }

    recommendations.value = await getRecommendations(result.sakeId);
    recommendationCards.value = await buildRecommendationCards(
      recommendations.value,
    );
  } catch (error) {
    console.error(error);
    recommendations.value = [];
    recommendationCards.value = [];
    searchNoticeMessage.value = "おすすめ候補を取得できませんでした。";
  } finally {
    isLoadingRecommendations.value = false;
  }
}

onMounted(() => {
  void loadMySakes();
});
</script>

<template>
  <section class="home">
    <div class="mode-switch" aria-label="ホーム表示切り替え">
      <button
        type="button"
        class="mode-button"
        :class="{ active: mode === 'record' }"
        @click="setMode('record')"
      >
        <span class="mode-icon mode-icon-record" aria-hidden="true"></span>
        <span>記録する</span>
      </button>
      <button
        type="button"
        class="mode-button"
        :class="{ active: mode === 'search' }"
        @click="setMode('search')"
      >
        <span class="mode-icon mode-icon-search" aria-hidden="true"></span>
        <span>探す</span>
      </button>
    </div>

    <section v-if="mode === 'record'" class="panel">
      <div class="section-heading">
        <h1>今まで飲んだお酒</h1>
        <button
          type="button"
          class="text-button"
          :disabled="isLoadingMySakes"
          @click="loadMySakes"
        >
          更新
        </button>
        <RouterLink class="secondary-action heading-action" to="/drinks/new">
          記録する
        </RouterLink>
      </div>

      <div v-if="mySakes.length > 0" class="list-controls">
        <label class="search-control">
          <span>検索</span>
          <input
            v-model="mySakeSearchQuery"
            type="search"
            placeholder="銘柄名・酒蔵名・メモ"
          />
        </label>

        <label class="sort-control">
          <span>並び替え</span>
          <select v-model="mySakeSortOption">
            <option value="lastDrankAtDesc">最終飲酒日が新しい順</option>
            <option value="lastDrankAtAsc">最終飲酒日が古い順</option>
            <option value="ratingDesc">評価が高い順</option>
            <option value="sakeNameAsc">銘柄名順</option>
          </select>
        </label>

        <div class="filter-controls" aria-label="絞り込み">
          <label>
            <input v-model="filterFavoritesOnly" type="checkbox" />
            <span>お気に入りのみ</span>
          </label>
          <label>
            <input v-model="filterWithImageOnly" type="checkbox" />
            <span>画像ありのみ</span>
          </label>
          <label>
            <input v-model="filterWithFlavorOnly" type="checkbox" />
            <span>フレーバーありのみ</span>
          </label>
        </div>
      </div>

      <LoadingState
        v-if="isLoadingMySakes"
        message="今まで飲んだお酒を読み込み中..."
      />
      <ErrorMessage
        v-if="noticeMessage"
        :message="noticeMessage"
        retryable
        @retry="loadMySakes"
      />
      <EmptyState
        v-if="!isLoadingMySakes && mySakes.length === 0"
        title="まだ飲んだお酒がありません。"
        message="最初の一杯を記録してみましょう。"
        action-label="新規記録"
        action-to="/drinks/new"
      />

      <EmptyState
        v-if="
          !isLoadingMySakes &&
          mySakes.length > 0 &&
          filteredMySakes.length === 0
        "
        title="条件に一致するお酒がありません。"
        message="検索キーワードやフィルタを変えてみてください。"
      />

      <div v-if="filteredMySakes.length > 0" class="card-grid">
        <SakeCard
          v-for="sake in filteredMySakes"
          :key="sake.sakeId"
          :item="sake"
          @favorite-changed="loadMySakes"
        />
      </div>

      <SakenowaAttribution />

      <!--
        新規記録
      -->
    </section>

    <section v-else class="panel search-panel">
      <div class="search-block">
        <h1>日本酒を探す</h1>
        <form class="search-form" @submit.prevent="submitSearch">
          <input
            v-model="searchQuery"
            type="search"
            placeholder="銘柄名で検索"
            aria-label="銘柄名で検索"
          />
          <button type="submit" :disabled="isSearching">検索</button>
        </form>
      </div>

      <ErrorMessage v-if="searchNoticeMessage" :message="searchNoticeMessage" />

      <div v-if="searchResults.length > 0" class="result-strip">
        <button
          v-for="result in searchResults.slice(0, 6)"
          :key="result.sakeId"
          type="button"
          class="result-card"
          @click="selectSake(result)"
        >
          <span class="sake-name">{{ result.name }}</span>
          <span v-if="result.breweryName" class="sub-text">{{ result.breweryName }}</span>
        </button>
      </div>

      <LoadingState v-else-if="isSearching" message="銘柄を検索中..." />

      <section v-if="selectedSake" class="recommendation-block">
        <div class="selected-sake-block">
          <div class="section-heading">
            <div>
              <h2>選択中の日本酒</h2>
              <p class="status">
                詳細画面で、このお酒を起点にしたAI理由つきのおすすめを見られます。
              </p>
            </div>
            <RouterLink
              class="selected-detail-link"
              :to="`/sakes/${encodeURIComponent(selectedSake.sakeId)}`"
            >
              詳細を見る
              <span aria-hidden="true">›</span>
            </RouterLink>
            <RouterLink
              class="secondary-action compact"
              :to="`/drinks/new?sakeId=${encodeURIComponent(selectedSake.sakeId)}`"
            >
              記録する
            </RouterLink>
          </div>

          <div class="selected-sake-summary">
            <div class="selected-name">
              <h3>{{ selectedSake.name }}</h3>
              <p v-if="selectedSake.breweryName">{{ selectedSake.breweryName }}</p>
              <div class="selected-mobile-actions">
                <RouterLink
                  class="selected-detail-link"
                  :to="`/sakes/${encodeURIComponent(selectedSake.sakeId)}`"
                >
                  詳細を見る
                  <span aria-hidden="true">›</span>
                </RouterLink>
              </div>
            </div>

            <div v-if="selectedSake.flavor" class="selected-flavor">
              <svg class="selected-radar" viewBox="0 0 190 190" aria-hidden="true">
                <polygon class="radar-grid radar-grid-outer" :points="radarPolygon()" />
                <polygon class="radar-grid radar-grid-inner" :points="radarPolygon(undefined, 0.5)" />
                <line
                  v-for="(_, index) in flavorAxes"
                  :key="index"
                  class="radar-axis"
                  x1="95"
                  y1="95"
                  :x2="radarAxisEnd(index).split(',')[0]"
                  :y2="radarAxisEnd(index).split(',')[1]"
                />
                <polygon class="radar-fill" :points="radarPolygon(selectedSake.flavor)" />
                <text class="radar-label radar-label-top" x="95" y="18">華やか</text>
                <text class="radar-label radar-label-upper-right" x="172" y="62">芳醇</text>
                <text class="radar-label radar-label-lower-right" x="172" y="132">重厚</text>
                <text class="radar-label radar-label-bottom" x="95" y="178">穏やか</text>
                <text class="radar-label radar-label-lower-left" x="18" y="132">ドライ</text>
                <text class="radar-label radar-label-upper-left" x="18" y="62">軽快</text>
              </svg>

              <div class="selected-flavor-values">
                <span v-for="axis in flavorAxes" :key="axis.key" class="selected-flavor-value">
                  <span>{{ axis.label }}</span>
                  <strong>{{ formatFlavor(selectedSake.flavor[axis.key]) }}</strong>
                </span>
              </div>
            </div>

            <div v-else class="selected-missing-flavor">
              フレーバーデータ未取得
            </div>
          </div>

          <div class="selected-mobile-footer">
            <RouterLink
              class="secondary-action compact"
              :to="`/drinks/new?sakeId=${encodeURIComponent(selectedSake.sakeId)}`"
            >
              記録する
            </RouterLink>
          </div>

          <SakeCard
            v-if="selectedSakeCard"
            :item="selectedSakeCard"
            :to="`/sakes/${encodeURIComponent(selectedSake.sakeId)}`"
            hide-favorite
            hide-rating
          />
        </div>

        <div class="recommendation-heading">
          <h2>近い風味の日本酒</h2>
          <p class="status">{{ selectedSake.name }} に近い味わいの候補です。</p>
        </div>

        <LoadingState
          v-if="isLoadingRecommendations"
          message="近い風味の日本酒を読み込み中..."
        />

        <div v-else class="card-grid">
          <SakeCard
            v-for="sake in recommendationCards"
            :key="sake.sakeId"
            :item="sake"
            :to="`/sakes/${encodeURIComponent(sake.sakeId)}`"
            hide-favorite
            hide-image
            hide-rating
            @favorite-changed="loadMySakes"
          />
        </div>
      </section>

      <SakenowaAttribution class="search-attribution" />
    </section>
  </section>
</template>

<style scoped>
.home {
  display: grid;
  gap: 28px;
  max-width: 1160px;
  min-width: 0;
  width: 100%;
}

.mode-switch {
  background: #efe5cf;
  border: 1px solid #e1d3ba;
  border-radius: var(--radius-pill);
  display: inline-flex;
  gap: 6px;
  padding: 5px;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 52%),
    0 8px 20px rgb(92 65 26 / 8%);
  width: fit-content;
}

.mode-button,
.text-button,
.search-form button,
.result-card {
  cursor: pointer;
  font: inherit;
}

.mode-button {
  background: transparent;
  border: 0;
  border-radius: var(--radius-pill);
  color: var(--color-text);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  justify-content: center;
  min-height: 48px;
  min-width: 144px;
  padding: 0 24px;
  transition:
    background-color 140ms ease,
    box-shadow 140ms ease,
    color 140ms ease,
    transform 140ms ease;
}

.mode-button.active {
  background: #fffdf8;
  box-shadow:
    0 6px 16px rgb(92 65 26 / 12%),
    inset 0 1px 0 rgb(255 255 255 / 80%);
  color: var(--color-primary-dark);
  font-weight: 700;
}

.mode-button:hover {
  color: var(--color-primary-dark);
}

.mode-button:active {
  transform: translateY(1px);
}

.mode-icon {
  background: #b77b22;
  display: inline-block;
  flex: 0 0 auto;
  height: 21px;
  width: 21px;
}

.mode-icon-record {
  mask: url("data:image/svg+xml,%3Csvg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M4 17.5V21h3.5L18.1 10.4l-3.5-3.5L4 17.5Zm12-12 1.7-1.7a1.2 1.2 0 0 1 1.7 0l.8.8a1.2 1.2 0 0 1 0 1.7L18.5 8 16 5.5Z'/%3E%3C/svg%3E") center / contain no-repeat;
}

.mode-icon-search {
  mask: url("data:image/svg+xml,%3Csvg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M10.5 4a6.5 6.5 0 0 1 5.15 10.46l4.44 4.45-1.41 1.41-4.45-4.44A6.5 6.5 0 1 1 10.5 4Zm0 2a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z'/%3E%3C/svg%3E") center / contain no-repeat;
}

.panel {
  display: grid;
  gap: 22px;
  justify-items: start;
  min-width: 0;
  padding: 20px;
  width: 100%;
}

.section-heading {
  align-items: center;
  display: flex;
  gap: 16px;
  width: 100%;
}

.heading-action {
  margin-left: auto;
  font-size: 0;
}

.heading-action::before {
  display: none;
}

.heading-action::after {
  align-items: center;
  content: "記録する";
  display: inline-flex;
  font-size: 1rem;
  gap: 10px;
}

.heading-action .record-icon {
  display: none;
}

.heading-action::before {
  content: "記録する";
  font-size: 1rem;
}

h1,
h2,
p {
  margin: 0;
}

h1,
h2 {
  color: var(--color-text);
  font-size: 1rem;
  font-weight: 700;
}

.status {
  color: var(--color-text-muted);
}

.notice {
  color: #7a5b00;
  line-height: 1.6;
  max-width: 680px;
}

.text-button {
  background: transparent;
  border: 0;
  color: var(--color-primary);
  flex: 0 0 auto;
  line-height: 1.4;
  padding: 4px 0;
  white-space: nowrap;
}

.text-button:disabled {
  cursor: wait;
  opacity: 0.5;
}

.list-controls {
  align-items: end;
  background: var(--color-surface-green);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(220px, 1.2fr) minmax(200px, 0.8fr) minmax(
      260px,
      1fr
    );
  padding: 16px;
  width: 100%;
}

.search-control,
.sort-control {
  display: grid;
  gap: 7px;
  min-width: 0;
}

.search-control span,
.sort-control span {
  color: var(--color-primary);
  font-size: 0.82rem;
  font-weight: 700;
}

.search-control input,
.sort-control select {
  background-color: #fff;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font: inherit;
  min-height: 42px;
  min-width: 0;
  padding: 0 14px;
  width: 100%;
}

.sort-control select {
  padding-right: 44px;
}

.filter-controls {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  min-width: 0;
}

.filter-controls label {
  align-items: center;
  color: var(--color-primary);
  display: inline-flex;
  gap: 6px;
  font-size: 0.88rem;
  white-space: nowrap;
}

.filter-controls input {
  accent-color: var(--color-primary);
}

.card-grid,
.result-strip {
  display: grid;
  gap: 18px;
  align-items: start;
  max-width: 100%;
  width: 100%;
}

.card-grid {
  grid-template-columns: repeat(auto-fill, minmax(320px, 340px));
  justify-content: start;
}

.result-strip {
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

.search-panel > .result-strip {
  gap: 6px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 0 28px 20px;
  position: relative;
}

.search-panel > .result-strip::before {
  color: var(--color-text-muted);
  content: "候補";
  font-size: 0.82rem;
  font-weight: 700;
  grid-column: 1 / -1;
}

.secondary-action {
  align-items: center;
  background: #fff;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-primary-dark);
  display: inline-flex;
  min-height: 56px;
  padding: 0 26px;
  text-decoration: none;
}

.secondary-action.compact {
  background: linear-gradient(180deg, #d9b56c 0%, #cfa052 100%);
  border: 0;
  border-radius: 8px;
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 28%),
    0 6px 14px rgb(109 72 17 / 10%);
  color: #fff;
  font-weight: 700;
  justify-content: center;
  letter-spacing: 0;
  min-width: 156px;
  transition:
    background 140ms ease,
    box-shadow 140ms ease,
    transform 140ms ease;
}

.heading-action {
  min-height: 52px;
}

.heading-action::before {
  background: currentColor;
  content: "";
  display: inline-block;
  height: 20px;
  margin-right: 10px;
  mask: url("data:image/svg+xml,%3Csvg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M9 2h6v2l-1 1v4.4l5.3 8.9A2.4 2.4 0 0 1 17.2 22H6.8a2.4 2.4 0 0 1-2.1-3.7L10 9.4V5L9 4V2Zm2.1 9.9-4.7 7.8c-.1.2 0 .3.2.3h10.8c.2 0 .3-.1.2-.3l-4.7-7.8h-1.8Z'/%3E%3C/svg%3E") center / contain no-repeat;
  width: 20px;
}

.heading-action::after {
  content: "\8A18\9332\3059\308B";
  font-size: 1rem;
}

.heading-action:hover,
.secondary-action.compact:hover {
  background: linear-gradient(180deg, #dec17d 0%, #c99745 100%);
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 30%),
    0 8px 16px rgb(109 72 17 / 14%);
  transform: translateY(-1px);
}

.heading-action:active,
.secondary-action.compact:active {
  background: linear-gradient(180deg, #c69443 0%, #b78332 100%);
  box-shadow:
    inset 0 2px 5px rgb(75 43 5 / 16%),
    0 3px 8px rgb(109 72 17 / 12%);
  transform: translateY(1px);
}

.heading-action {
  background: #fffdf8;
  border: 1px solid #d9ab5a;
  border-radius: 8px;
  box-shadow: 0 5px 14px rgb(109 72 17 / 8%);
  color: var(--color-text);
  font-weight: 700;
  justify-content: center;
  min-height: 52px;
  min-width: 156px;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    box-shadow 140ms ease,
    transform 140ms ease;
}

.heading-action::before {
  color: #c9953c;
}

.heading-action:hover {
  background: #fffaf0;
  border-color: #d0a04f;
  box-shadow: 0 8px 18px rgb(109 72 17 / 12%);
  transform: translateY(-1px);
}

.heading-action:active {
  background: #f5ecd9;
  border-color: #bf8b35;
  box-shadow:
    inset 0 2px 5px rgb(75 43 5 / 10%),
    0 3px 8px rgb(109 72 17 / 10%);
  transform: translateY(1px);
}

.secondary-action.compact {
  gap: 8px;
  min-height: 42px;
  padding: 0 18px;
}

.secondary-action.compact::before {
  background: currentColor;
  content: "";
  display: inline-block;
  height: 18px;
  mask: url("data:image/svg+xml,%3Csvg viewBox='0 0 24 24' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M9 2h6v2l-1 1v4.4l5.3 8.9A2.4 2.4 0 0 1 17.2 22H6.8a2.4 2.4 0 0 1-2.1-3.7L10 9.4V5L9 4V2Zm2.1 9.9-4.7 7.8c-.1.2 0 .3.2.3h10.8c.2 0 .3-.1.2-.3l-4.7-7.8h-1.8Z'/%3E%3C/svg%3E") center / contain no-repeat;
  width: 18px;
}

.search-panel {
  gap: 0;
  padding: 0;
  overflow: hidden;
}

.search-attribution {
  padding: 0 28px 20px;
}

.search-block {
  display: grid;
  gap: 10px;
  padding: 20px 28px 20px;
  position: relative;
  width: 100%;
}

.search-block::before,
.selected-sake-block::before {
  align-items: center;
  background: var(--color-accent);
  border-radius: 999px;
  color: #fff;
  display: inline-flex;
  font-size: 0.82rem;
  font-weight: 700;
  height: 26px;
  justify-content: center;
  left: 28px;
  position: absolute;
  top: 20px;
  width: 26px;
}

.search-block::before {
  content: "1";
}

.search-block h1 {
  padding-left: 42px;
}

.search-form {
  align-items: center;
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(240px, 360px) auto;
}

.search-form input {
  border: 1px solid var(--color-border-strong);
  border-radius: 8px;
  font: inherit;
  min-height: 44px;
  min-width: min(280px, 70vw);
  padding: 0 14px;
}

.search-form button {
  background: var(--color-primary-dark);
  border: 1px solid var(--color-primary-dark);
  border-radius: 8px;
  color: #fff;
  min-height: 44px;
  padding: 0 18px;
  width: fit-content;
}

.search-form button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.search-panel > :deep(.loading-state) {
  align-items: center;
  background: #fbf7ee;
  border: 1px solid #eadfc9;
  border-radius: 999px;
  color: var(--color-text-muted);
  display: inline-flex;
  font-size: 0.88rem;
  margin: -6px 28px 20px;
  min-height: 34px;
  padding: 6px 12px;
  width: fit-content;
}

.search-panel > :deep(.spinner) {
  border-color: #e1d4bd;
  border-top-color: #b8862f;
  flex: 0 0 auto;
  height: 16px;
  width: 16px;
}

.result-card {
  align-items: start;
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  display: block;
  min-height: 46px;
  padding: 7px 12px 7px 24px;
  position: relative;
  text-align: left;
}

.result-card::before {
  color: #9a6a24;
  content: "›";
  font-size: 1.15rem;
  left: 10px;
  line-height: 1;
  position: absolute;
  top: 9px;
}

.sake-name {
  color: var(--color-text);
  display: block;
  font-weight: 700;
}

.sub-text {
  color: var(--color-text-muted);
  display: block;
  font-size: 0.82rem;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recommendation-block {
  display: grid;
  gap: 22px;
  min-width: 0;
  padding: 0 28px 28px;
  width: 100%;
}

.recommendation-heading {
  border-top: 1px solid var(--color-border);
  display: grid;
  gap: 4px;
  padding: 20px 0 0;
  position: relative;
}

.recommendation-heading::before {
  align-items: center;
  background: var(--color-accent);
  border-radius: 999px;
  color: #fff;
  content: "3";
  display: inline-flex;
  font-size: 0.82rem;
  font-weight: 700;
  height: 26px;
  justify-content: center;
  left: 0;
  position: absolute;
  top: 20px;
  width: 26px;
}

.recommendation-heading h2 {
  padding-left: 34px;
}

.selected-sake-block {
  border-top: 1px solid var(--color-border);
  display: grid;
  gap: 10px;
  padding: 14px 0 20px;
  position: relative;
  width: 100%;
}

.selected-sake-block::before {
  content: "2";
  left: 0;
  top: 18px;
}

.selected-sake-block > .section-heading {
  align-items: center;
  display: flex;
  min-height: 42px;
  padding-left: 42px;
}

.selected-sake-block > .section-heading h2 {
  line-height: 26px;
  padding-left: 0;
}

.selected-sake-block > .section-heading > div {
  min-width: 0;
}

.selected-sake-block > .section-heading .status {
  display: none;
}

.selected-detail-link {
  align-items: center;
  color: var(--color-text);
  display: inline-flex;
  font-size: 0.88rem;
  gap: 4px;
  margin-left: auto;
  min-height: 34px;
  padding: 0 2px;
  position: relative;
  text-decoration: none;
  white-space: nowrap;
  z-index: 2;
}

.selected-detail-link span {
  color: #9a6a24;
  font-size: 1.2rem;
  line-height: 1;
}

.selected-detail-link:hover {
  color: var(--color-primary-dark);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.selected-sake-block .secondary-action.compact {
  background: #fffdf8;
  border: 1px solid #d9ab5a;
  box-shadow: 0 4px 12px rgb(109 72 17 / 8%);
  color: var(--color-text);
  min-width: 132px;
}

.selected-sake-block .secondary-action.compact::before {
  color: #c9953c;
}

.selected-sake-block .secondary-action.compact:hover {
  background: #fffaf0;
  box-shadow: 0 7px 16px rgb(109 72 17 / 12%);
}

.selected-sake-block .secondary-action.compact:active {
  background: #f5ecd9;
  box-shadow:
    inset 0 2px 5px rgb(75 43 5 / 10%),
    0 3px 8px rgb(109 72 17 / 10%);
}

.selected-mobile-actions {
  display: none;
}

.selected-mobile-footer {
  display: none;
}

.selected-sake-block > .sake-card {
  display: none;
}

.selected-sake-summary {
  align-items: center;
  display: grid;
  gap: 24px;
  grid-template-columns: minmax(150px, 0.34fr) minmax(660px, 1.66fr);
  padding-left: 42px;
  padding-top: 0;
  min-width: 0;
  width: 100%;
}

.selected-name h3 {
  color: var(--color-text);
  font-size: 1.45rem;
  margin: 0 0 4px;
}

.selected-name p {
  color: var(--color-text-muted);
}

.selected-flavor {
  align-items: center;
  display: grid;
  gap: 22px;
  grid-template-columns: 190px auto;
  min-width: 0;
}

.selected-radar {
  height: 190px;
  overflow: visible;
  width: 190px;
}

.radar-grid {
  fill: none;
  stroke: #c9baa0;
  stroke-width: 1;
}

.radar-grid-inner {
  stroke-dasharray: 4 4;
}

.radar-axis {
  stroke: #d9cdb9;
  stroke-width: 1;
}

.radar-fill {
  fill: rgb(199 154 69 / 24%);
  stroke: #b48332;
  stroke-width: 2;
}

.radar-label {
  fill: var(--color-text);
  font-size: 8px;
  font-weight: 700;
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

.selected-flavor-values {
  display: grid;
  gap: 10px 18px;
  grid-template-columns: repeat(2, 220px);
  justify-content: start;
}

.selected-flavor-value {
  align-items: center;
  background: #f2eadb;
  border-radius: 999px;
  color: var(--color-text);
  display: grid;
  font-size: 0.86rem;
  grid-template-columns: 1fr auto;
  min-width: 0;
  padding: 6px 12px;
}

.selected-flavor-value strong {
  color: var(--color-primary-dark);
  font-size: 0.82rem;
}

.selected-missing-flavor {
  background: #f6f1e7;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  color: var(--color-text-muted);
  padding: 18px;
}

@media (max-width: 760px) {
  .home {
    max-width: 100%;
  }

  .mode-switch {
    width: 100%;
  }

  .mode-button {
    min-width: 0;
    width: 50%;
  }

  .panel {
    padding: 16px;
  }

  .section-heading {
    align-items: center;
    display: grid;
    gap: 10px 12px;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .section-heading h1 {
    line-height: 1.55;
  }

  .section-heading .text-button {
    justify-self: start;
  }

  .heading-action {
    grid-column: 1 / -1;
    justify-self: start;
    margin-left: 0;
    min-height: 44px;
    padding-inline: 18px;
  }

  .selected-sake-block > .section-heading {
    align-items: center;
    display: grid;
    gap: 8px 10px;
    grid-template-columns: minmax(0, 1fr);
    padding-left: 38px;
  }

  .selected-sake-block > .section-heading > div {
    grid-column: 1 / -1;
  }

  .selected-sake-block > .section-heading h2 {
    line-height: 1.45;
    white-space: nowrap;
  }

  .selected-detail-link {
    grid-column: 1;
    grid-row: 2;
    justify-self: end;
    margin-left: 0;
    margin-right: 140px;
  }

  .selected-sake-block .secondary-action.compact {
    grid-column: 1;
    grid-row: 2;
    justify-self: end;
    min-width: 122px;
  }

  .selected-sake-block > .section-heading > .selected-detail-link,
  .selected-sake-block > .section-heading > .secondary-action.compact {
    display: none;
  }

  .list-controls {
    grid-template-columns: 1fr;
  }

  .search-form {
    grid-template-columns: 1fr;
  }

  .search-form button {
    justify-self: end;
    margin-top: -2px;
  }

  .search-block,
  .selected-sake-block,
  .recommendation-block {
    padding-inline: 18px;
  }

  .search-block {
    padding-top: 28px;
  }

  .search-attribution {
    padding-inline: 18px;
  }

  .search-block h1 {
    padding-left: 48px;
  }

  .recommendation-heading {
    margin-inline: 0;
    padding-inline: 0;
  }

  .search-panel > .result-strip {
    grid-template-columns: 1fr;
    padding-inline: 18px;
  }

  .selected-sake-summary,
  .selected-flavor {
    grid-template-columns: 1fr;
  }

  .selected-sake-summary {
    gap: 18px;
    padding-left: 0;
  }

  .selected-name {
    text-align: left;
  }

  .selected-mobile-actions {
    align-items: center;
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
    margin-top: 10px;
  }

  .selected-mobile-actions .selected-detail-link {
    background: #f7efe1;
    border-radius: 999px;
    color: var(--color-text);
    font-size: 0.82rem;
    margin: 0;
    min-height: 34px;
    padding-inline: 14px;
  }

  .selected-mobile-footer {
    border-top: 1px solid var(--color-border);
    display: block;
    margin-top: 18px;
    padding: 16px 0 0;
    width: 100%;
  }

  .selected-mobile-footer .secondary-action.compact {
    display: inline-flex;
    grid-column: auto;
    grid-row: auto;
    justify-content: center;
    min-height: 48px;
    width: 100%;
  }

  .selected-radar {
    justify-self: center;
  }

  .selected-flavor-values {
    grid-template-columns: minmax(0, 1fr);
  }

  .card-grid,
  .result-strip {
    grid-template-columns: 1fr;
    width: 100%;
  }
}
</style>

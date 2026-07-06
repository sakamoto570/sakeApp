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
import SakeCard from "../components/sake/SakeCard.vue";
import {
  getMySakes,
  getRecommendations,
  getSakeDetail,
  searchSakes,
} from "../api/sakeApi";

type HomeMode = "record" | "search";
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
          memo: recommendation.reason ?? "味わいが近い候補です。",
          isFavorite: false,
          lastDrankAt: `類似度 ${formatSimilarityPercent(recommendation.similarity)}`,
        };
      } catch (error) {
        console.error(error);

        return {
          sakeId: recommendation.sakeId,
          sakeName: `sake #${recommendation.sakeId}`,
          flavor: recommendation.flavor,
          memo: recommendation.reason ?? "味わいが近い候補です。",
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
          <span class="sub-text">sake #{{ result.sakeId }}</span>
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

        <div>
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
            hide-rating
            @favorite-changed="loadMySakes"
          />
        </div>
      </section>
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
  padding: 4px 0;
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

.heading-action,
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
  gap: 28px;
}

.search-block {
  display: grid;
  gap: 10px;
}

.search-form {
  align-items: center;
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(240px, 360px) auto;
}

.search-form input {
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  font: inherit;
  min-height: 44px;
  min-width: min(280px, 70vw);
  padding: 0 14px;
}

.search-form button {
  background: var(--color-primary-dark);
  border: 1px solid var(--color-primary-dark);
  border-radius: var(--radius-sm);
  color: #fff;
  min-height: 44px;
  padding: 0 18px;
  width: fit-content;
}

.search-form button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.result-card {
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  display: grid;
  gap: 6px;
  min-height: 86px;
  padding: 14px;
  text-align: left;
}

.sake-name {
  color: var(--color-text);
  font-weight: 700;
}

.sub-text {
  color: var(--color-text-muted);
  font-size: 0.82rem;
}

.recommendation-block {
  display: grid;
  gap: 22px;
  min-width: 0;
  width: 100%;
}

.selected-sake-block {
  display: grid;
  gap: 14px;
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

  .list-controls {
    grid-template-columns: 1fr;
  }

  .search-form {
    grid-template-columns: 1fr;
  }

  .card-grid,
  .result-strip {
    grid-template-columns: 1fr;
    width: 100%;
  }
}
</style>

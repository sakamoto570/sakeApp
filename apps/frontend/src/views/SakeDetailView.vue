<script setup lang="ts">
import type {
  FlavorProfile,
  SakeDetailResponse,
  SakeRecommendation,
  UpdateDrinkRequest,
} from "@sake-app/shared";
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import { deleteDrink, updateDrink } from "../api/drinkApi";
import { createFavorite, deleteFavorite } from "../api/favoriteApi";
import {
  createImageUploadUrl,
  createImageViewUrl,
  uploadImageToS3,
} from "../api/imageApi";
import {
  getMySakeDetail,
  type MySakeDetail,
} from "../services/sakeDetailService";
import {
  getRecommendations,
  getSakeDetail,
} from "../api/sakeApi";
import { ApiClientError } from "../api/client";
import EmptyState from "../components/common/EmptyState.vue";
import ErrorMessage from "../components/common/ErrorMessage.vue";
import LoadingState from "../components/common/LoadingState.vue";
import SakenowaAttribution from "../components/common/SakenowaAttribution.vue";

type FlavorKey = keyof FlavorProfile;

type RecommendationCard = SakeRecommendation & {
  detail: SakeDetailResponse;
};

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

const flavorAxes: { key: FlavorKey; label: string }[] = [
  { key: "fruity", label: "華やか" },
  { key: "mellow", label: "芳醇" },
  { key: "rich", label: "重厚" },
  { key: "calm", label: "穏やか" },
  { key: "dry", label: "ドライ" },
  { key: "light", label: "軽快" },
];

const route = useRoute();
const router = useRouter();

const detail = ref<MySakeDetail | null>(null);
const imageSrc = ref<string | null>(null);
const isLoading = ref(false);
const isFavoriteUpdating = ref(false);
const deletingActionKey = ref<string | null>(null);
const savingActionKey = ref<string | null>(null);
const recommendations = ref<RecommendationCard[]>([]);
const isLoadingRecommendations = ref(false);
const recommendationError = ref<string | null>(null);
const hasLoadedReasons = ref(false);
const editForm = ref<{
  actionKey: string;
  rating: string;
  memo: string;
  drankAt: string;
  imageUrl: string;
  imageFile: File | null;
  imagePreviewUrl: string | null;
  currentImagePreviewUrl: string | null;
} | null>(null);
const errorMessage = ref<string | null>(null);

const sakeId = computed(() => String(route.params.sakeId ?? ""));
const hasDrinkRecords = computed(
  () => (detail.value?.records.length ?? 0) > 0,
);
const recommendationsWithReason = computed(() =>
  recommendations.value.filter((recommendation) => recommendation.reason),
);

watch(
  () => detail.value?.latestImageUrl,
  async (imageUrl) => {
    imageSrc.value = null;

    if (!imageUrl) {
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
);

async function loadDetail() {
  isLoading.value = true;
  errorMessage.value = null;

  try {
    const result = await getMySakeDetail(sakeId.value);

    if (!result) {
      detail.value = null;
      errorMessage.value = "飲酒記録が見つかりませんでした。";
      return;
    }

    detail.value = result;
  } catch (error) {
    console.error(error);
    detail.value = null;
    errorMessage.value = "詳細情報を取得できませんでした。";
  } finally {
    isLoading.value = false;
  }
}

async function loadRecommendations(withReason = false) {
  if (!sakeId.value) {
    return;
  }

  isLoadingRecommendations.value = true;
  recommendationError.value = null;

  try {
    const candidates = (await getRecommendations(sakeId.value, withReason)).slice(
      0,
      5,
    );
    const cards = await Promise.all(
      candidates.map(async (candidate) => {
        try {
          const candidateDetail = await getSakeDetail(candidate.sakeId);

          return {
            ...candidate,
            detail: candidateDetail,
          };
        } catch (error) {
          console.error(error);
          return undefined;
        }
      }),
    );

    recommendations.value = cards.filter(
      (card): card is RecommendationCard => card !== undefined,
    );
    hasLoadedReasons.value = withReason;
  } catch (error) {
    console.error(error);
    if (
      error instanceof ApiClientError &&
      (error.status === 404 || error.status === 422)
    ) {
      recommendations.value = [];
      hasLoadedReasons.value = withReason;
      return;
    }

    recommendationError.value = "おすすめ候補を取得できませんでした。";
  } finally {
    isLoadingRecommendations.value = false;
  }
}

async function loadRecommendationsWithReasons() {
  await loadRecommendations(true);
}

async function toggleFavorite() {
  if (!detail.value || isFavoriteUpdating.value) {
    return;
  }

  isFavoriteUpdating.value = true;

  try {
    if (detail.value.isSample) {
      detail.value = {
        ...detail.value,
        isFavorite: !detail.value.isFavorite,
      };
      return;
    }

    if (detail.value.isFavorite) {
      await deleteFavorite(detail.value.sakeId);
      detail.value = { ...detail.value, isFavorite: false };
    } else {
      await createFavorite({
        sakeId: detail.value.sakeId,
        sakeNameSnapshot: detail.value.sakeName,
        breweryNameSnapshot: detail.value.breweryName,
        flavorSnapshot: detail.value.flavor,
        imageUrl: detail.value.latestImageUrl,
      });
      detail.value = { ...detail.value, isFavorite: true };
    }
  } catch (error) {
    console.error(error);
    errorMessage.value = "お気に入りを更新できませんでした。";
  } finally {
    isFavoriteUpdating.value = false;
  }
}

async function deleteRecord(actionKey: string) {
  if (!detail.value || deletingActionKey.value) {
    return;
  }

  deletingActionKey.value = actionKey;
  errorMessage.value = null;
  const willDeleteLastRecord = detail.value.records.length <= 1;

  try {
    if (detail.value.isSample) {
      if (willDeleteLastRecord) {
        await router.push("/");
        return;
      }

      const records = detail.value.records.filter(
        (record) => record.actionKey !== actionKey,
      );

      detail.value = {
        ...detail.value,
        records,
        drinkCount: records.length,
      };
      return;
    }

    await deleteDrink(actionKey);
    if (willDeleteLastRecord) {
      await router.push("/");
      return;
    }

    await loadDetail();
  } catch (error) {
    console.error(error);
    errorMessage.value = "飲酒記録を削除できませんでした。";
  } finally {
    deletingActionKey.value = null;
  }
}

function openEditForm(record: MySakeDetail["records"][number]) {
  editForm.value = {
    actionKey: record.actionKey,
    rating: record.rating === undefined ? "" : String(record.rating),
    memo: record.memo ?? "",
    drankAt: toDateInputValue(record.drankAt),
    imageUrl: record.imageUrl ?? "",
    imageFile: null,
    imagePreviewUrl: null,
    currentImagePreviewUrl: null,
  };
  errorMessage.value = null;

  void resolveEditCurrentImage(record.imageUrl);
}

function toDateInputValue(value: string): string {
  return value.includes("T") ? value.slice(0, 10) : value;
}

function closeEditForm() {
  if (editForm.value?.imagePreviewUrl) {
    URL.revokeObjectURL(editForm.value.imagePreviewUrl);
  }

  editForm.value = null;
}

async function resolveEditCurrentImage(imageUrl: string | undefined) {
  if (!editForm.value) {
    return;
  }

  if (!imageUrl) {
    editForm.value.currentImagePreviewUrl = null;
    return;
  }

  if (imageUrl.startsWith("http")) {
    editForm.value.currentImagePreviewUrl = imageUrl;
    return;
  }

  try {
    const response = await createImageViewUrl(imageUrl);

    if (editForm.value) {
      editForm.value.currentImagePreviewUrl = response.viewUrl;
    }
  } catch (error) {
    console.error(error);
    if (editForm.value) {
      editForm.value.currentImagePreviewUrl = null;
    }
  }
}

function handleEditImageChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0] ?? null;

  if (editForm.value?.imagePreviewUrl) {
    URL.revokeObjectURL(editForm.value.imagePreviewUrl);
  }

  if (!editForm.value) {
    return;
  }

  editForm.value.imageFile = null;
  editForm.value.imagePreviewUrl = null;

  if (!file) {
    return;
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    errorMessage.value = "画像は jpeg / png / webp のみ選択できます。";
    input.value = "";
    return;
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    errorMessage.value = "画像サイズは5MB以下にしてください。";
    input.value = "";
    return;
  }

  errorMessage.value = null;
  editForm.value.imageFile = file;
  editForm.value.imagePreviewUrl = URL.createObjectURL(file);
}

function buildUpdateDrinkRequest(): UpdateDrinkRequest | undefined {
  if (!editForm.value) {
    return undefined;
  }

  const request: UpdateDrinkRequest = {
    memo: editForm.value.memo,
    drankAt: editForm.value.drankAt,
    imageUrl: editForm.value.imageUrl,
  };

  if (editForm.value.rating.trim().length > 0) {
    const rating = Number(editForm.value.rating);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      errorMessage.value = "評価は1〜5で入力してください。";
      return undefined;
    }

    request.rating = rating;
  }

  if (!request.drankAt || request.drankAt.trim().length === 0) {
    errorMessage.value = "飲酒日を入力してください。";
    return undefined;
  }

  return request;
}

async function uploadEditImageIfNeeded(): Promise<string | undefined> {
  const file = editForm.value?.imageFile;

  if (!file) {
    return undefined;
  }

  const upload = await createImageUploadUrl({
    fileName: file.name,
    contentType: file.type,
  });

  await uploadImageToS3({
    uploadUrl: upload.uploadUrl,
    file,
  });

  return upload.imageUrl;
}

async function saveEditForm() {
  if (!detail.value || !editForm.value || savingActionKey.value) {
    return;
  }

  const request = buildUpdateDrinkRequest();

  if (!request) {
    return;
  }

  savingActionKey.value = editForm.value.actionKey;
  errorMessage.value = null;

  try {
    if (detail.value.isSample) {
      request.imageUrl = editForm.value.imagePreviewUrl ?? request.imageUrl;

      const records = detail.value.records.map((record) =>
        record.actionKey === editForm.value?.actionKey
          ? {
              ...record,
              rating: request.rating,
              memo: request.memo,
              drankAt: request.drankAt ?? record.drankAt,
              imageUrl: request.imageUrl,
            }
          : record,
      );

      detail.value = {
        ...detail.value,
        records,
      };
      closeEditForm();
      return;
    }

    const uploadedImageUrl = await uploadEditImageIfNeeded();

    if (uploadedImageUrl) {
      request.imageUrl = uploadedImageUrl;
    }

    await updateDrink(editForm.value.actionKey, request);
    closeEditForm();
    await loadDetail();
  } catch (error) {
    console.error(error);
    errorMessage.value =
      error instanceof Error
        ? `飲酒記録を更新できませんでした。${error.message}`
        : "飲酒記録を更新できませんでした。";
  } finally {
    savingActionKey.value = null;
  }
}

function normalizedFlavorValue(value: number | undefined) {
  return Math.max(0, Math.min(1, value ?? 0));
}

function formatFlavor(value: number | undefined) {
  return Math.round(normalizedFlavorValue(value) * 100);
}

function formatSimilarityPercent(similarity: number) {
  const percent = Math.max(0, Math.min(99.9, similarity * 100));

  return `${percent.toFixed(1)}%`;
}

function radarPoint(index: number, value: number, size = 220): string {
  const center = size / 2;
  const radius = size * 0.36 * normalizedFlavorValue(value);
  const angle = -Math.PI / 2 + (Math.PI * 2 * index) / flavorAxes.length;

  return `${center + Math.cos(angle) * radius},${center + Math.sin(angle) * radius}`;
}

function radarPolygon(
  flavor?: FlavorProfile,
  fallbackValue = 1,
  size = 220,
): string {
  const values = flavor
    ? flavorAxes.map((axis) => flavor[axis.key])
    : flavorAxes.map(() => fallbackValue);

  return values.map((value, index) => radarPoint(index, value, size)).join(" ");
}

function radarAxisEnd(index: number): string {
  return radarPoint(index, 1);
}

watch(
  sakeId,
  () => {
    void loadDetail();
    void loadRecommendations(false);
  },
  { immediate: true },
);
</script>

<template>
  <section class="detail-page">
    <div class="page-actions">
      <RouterLink class="back-link" to="/">戻る</RouterLink>
    </div>

    <LoadingState v-if="isLoading" message="詳細を読み込み中..." />
    <ErrorMessage
      v-if="errorMessage"
      :message="errorMessage"
      retryable
      @retry="loadDetail"
    />
    <p v-if="detail?.isSample" class="sample-notice">
      APIから取得できないため、詳細画面確認用のサンプルを表示しています。
    </p>

    <article v-if="detail" class="detail-shell">
      <section class="hero-section">
        <div class="image-area">
          <h2>画像一覧</h2>
          <div class="image-frame">
            <img
              v-if="imageSrc"
              class="main-image"
              :src="imageSrc"
              :alt="`${detail.sakeName} のラベル写真`"
            />
            <div v-else class="image-placeholder">
              <span class="placeholder-mark">酒</span>
              <span>画像なし</span>
            </div>
          </div>
        </div>

        <div class="summary-area">
          <div class="title-row">
            <div>
              <h1>{{ detail.sakeName }}</h1>
              <p v-if="detail.breweryName" class="brewery">
                {{ detail.breweryName }}
              </p>
            </div>

            <button
              type="button"
              class="favorite-button"
              :class="{ active: detail.isFavorite }"
              :disabled="isFavoriteUpdating"
              :aria-label="detail.isFavorite ? 'お気に入り解除' : 'お気に入り登録'"
              @click="toggleFavorite"
            >
              {{ detail.isFavorite ? "★" : "☆" }}
            </button>
          </div>

          <dl class="summary-grid">
            <div>
              <dt>飲んだ回数</dt>
              <dd>{{ detail.drinkCount }}回</dd>
            </div>
            <div>
              <dt>最終飲酒日</dt>
              <dd>{{ detail.lastDrankAt ?? "未記録" }}</dd>
            </div>
            <div>
              <dt>最新評価</dt>
              <dd>{{ detail.latestRating ? `★ ${detail.latestRating}` : "未評価" }}</dd>
            </div>
          </dl>

          <p v-if="detail.latestMemo" class="memo">{{ detail.latestMemo }}</p>
          <RouterLink
            v-if="!hasDrinkRecords"
            class="record-recommendation-button"
            :to="`/drinks/new?sakeId=${encodeURIComponent(detail.sakeId)}`"
          >
            このお酒を記録する
          </RouterLink>
        </div>
      </section>

      <section class="flavor-section">
        <div class="section-heading">
          <h2>味わい</h2>
        </div>

        <div v-if="detail.flavor" class="flavor-content">
          <svg class="radar" viewBox="0 0 220 220" aria-hidden="true">
            <polygon class="radar-grid radar-grid-outer" :points="radarPolygon()" />
            <polygon class="radar-grid radar-grid-inner" :points="radarPolygon(undefined, 0.5)" />
            <line
              v-for="(_, index) in flavorAxes"
              :key="index"
              class="radar-axis"
              x1="110"
              y1="110"
              :x2="radarAxisEnd(index).split(',')[0]"
              :y2="radarAxisEnd(index).split(',')[1]"
            />
            <polygon class="radar-fill" :points="radarPolygon(detail.flavor)" />
            <text class="radar-label radar-label-top" x="110" y="18">華やか</text>
            <text class="radar-label radar-label-upper-right" x="202" y="74">芳醇</text>
            <text class="radar-label radar-label-lower-right" x="202" y="148">重厚</text>
            <text class="radar-label radar-label-bottom" x="110" y="210">穏やか</text>
            <text class="radar-label radar-label-lower-left" x="18" y="148">ドライ</text>
            <text class="radar-label radar-label-upper-left" x="18" y="74">軽快</text>
          </svg>

          <div class="flavor-values">
            <span v-for="axis in flavorAxes" :key="axis.key" class="flavor-value">
              <span>{{ axis.label }}</span>
              <strong>{{ formatFlavor(detail.flavor[axis.key]) }}</strong>
            </span>
          </div>
        </div>

        <div v-else class="missing-flavor">
          <strong>フレーバーデータ未取得</strong>
          <span>手動登録酒や、さけのわ側に風味情報がない銘柄として表示しています。</span>
        </div>
      </section>

      <section class="records-section">
        <div class="section-heading">
          <h2>過去の飲酒記録</h2>
        </div>

        <ul v-if="hasDrinkRecords" class="record-list">
          <li v-for="record in detail.records" :key="record.actionKey">
            <div class="record-header">
              <div>
                <strong>{{ record.drankAt }}</strong>
                <span v-if="record.rating">★ {{ record.rating }}</span>
                <span v-else>未評価</span>
              </div>
              <div class="record-actions">
                <button
                  type="button"
                  class="edit-record-button"
                  @click="openEditForm(record)"
                >
                  編集
                </button>
                <button
                  type="button"
                  class="delete-record-button"
                  :disabled="deletingActionKey === record.actionKey"
                  @click="deleteRecord(record.actionKey)"
                >
                  {{ deletingActionKey === record.actionKey ? "削除中" : "削除" }}
                </button>
              </div>
            </div>
            <p v-if="record.memo">{{ record.memo }}</p>
            <p v-else class="muted">メモなし</p>
          </li>
        </ul>
        <EmptyState
          v-else
          title="まだ飲酒記録がありません。"
          message="おすすめや検索から見ている銘柄です。飲んだら最初の記録を残しましょう。"
          action-label="このお酒を記録する"
          :action-to="`/drinks/new?sakeId=${encodeURIComponent(detail.sakeId)}`"
        />
      </section>

      <section class="recommendations-section">
        <div class="section-heading">
          <h2>このお酒が好きなら、これも好きかも</h2>
          <button
            type="button"
            class="reason-button"
            :class="{ regenerated: hasLoadedReasons }"
            :disabled="isLoadingRecommendations"
            @click="loadRecommendationsWithReasons"
          >
            {{ hasLoadedReasons ? "AI理由を再生成" : "AI理由を表示" }}
          </button>
        </div>

        <LoadingState
          v-if="isLoadingRecommendations"
          message="おすすめを読み込み中..."
        />
        <ErrorMessage
          v-if="recommendationError"
          :message="recommendationError"
          retryable
          @retry="loadRecommendations"
        />

        <div
          v-if="recommendationsWithReason.length > 0"
          class="ai-reason-panel"
        >
          <strong>AIによるおすすめ解説</strong>
          <ul>
            <li
              v-for="recommendation in recommendationsWithReason"
              :key="recommendation.sakeId"
            >
              <span aria-hidden="true">♙</span>
              <p>{{ recommendation.reason }}</p>
            </li>
          </ul>
        </div>

        <div
          v-if="!isLoadingRecommendations && recommendations.length > 0"
          class="recommendation-grid"
        >
          <article
            v-for="recommendation in recommendations"
            :key="recommendation.sakeId"
            class="recommendation-card"
          >
            <div class="recommendation-head">
              <div>
                <h3>{{ recommendation.detail.name }}</h3>
                <p v-if="recommendation.detail.breweryName">
                  {{ recommendation.detail.breweryName }}
                </p>
              </div>
              <strong>{{ formatSimilarityPercent(recommendation.similarity) }}</strong>
            </div>

            <div class="recommendation-body">
              <svg class="recommendation-radar" viewBox="0 0 180 180" aria-hidden="true">
                <g transform="translate(10 10)">
                  <polygon class="radar-grid radar-grid-outer" :points="radarPolygon(undefined, 1, 160)" />
                  <polygon class="radar-grid radar-grid-inner" :points="radarPolygon(undefined, 0.5, 160)" />
                  <line
                    v-for="(_, index) in flavorAxes"
                    :key="index"
                    class="radar-axis"
                    x1="80"
                    y1="80"
                    :x2="radarPoint(index, 1, 160).split(',')[0]"
                    :y2="radarPoint(index, 1, 160).split(',')[1]"
                  />
                  <polygon class="radar-fill" :points="radarPolygon(recommendation.flavor, 1, 160)" />
                </g>
                <text class="radar-label radar-label-top" x="90" y="14">華やか</text>
                <text class="radar-label radar-label-upper-right" x="170" y="56">芳醇</text>
                <text class="radar-label radar-label-lower-right" x="170" y="122">重厚</text>
                <text class="radar-label radar-label-bottom" x="90" y="174">穏やか</text>
                <text class="radar-label radar-label-lower-left" x="10" y="122">ドライ</text>
                <text class="radar-label radar-label-upper-left" x="10" y="56">軽快</text>
              </svg>

              <div class="flavor-values compact">
                <span v-for="axis in flavorAxes" :key="axis.key" class="flavor-value">
                  <span>{{ axis.label }}</span>
                  <strong>{{ formatFlavor(recommendation.flavor[axis.key]) }}</strong>
                </span>
              </div>
            </div>

            <p v-if="recommendation.reason" class="recommendation-reason">
              {{ recommendation.reason }}
            </p>

            <RouterLink
              class="record-recommendation-button"
              :to="`/sakes/${encodeURIComponent(recommendation.sakeId)}`"
            >
              詳細を見る
            </RouterLink>
          </article>
        </div>

        <EmptyState
          v-if="!isLoadingRecommendations && !recommendationError && recommendations.length === 0"
          title="おすすめ候補はまだありません。"
          message="フレーバーデータが増えると、近い味わいのお酒を表示できます。"
        />
      </section>

      <SakenowaAttribution />
    </article>

    <div v-if="editForm" class="modal-backdrop">
      <form class="edit-modal" @submit.prevent="saveEditForm">
        <div class="modal-heading">
          <h2>飲酒記録を編集</h2>
          <button type="button" class="modal-close-button" @click="closeEditForm">
            閉じる
          </button>
        </div>

        <label>
          <span>評価</span>
          <input
            v-model="editForm.rating"
            type="number"
            min="1"
            max="5"
            step="1"
            placeholder="1〜5"
          />
        </label>

        <label>
          <span>飲酒日</span>
          <input v-model="editForm.drankAt" type="date" required />
        </label>

        <label>
          <span>画像URL / 画像キー</span>
          <input v-model="editForm.imageUrl" type="text" />
        </label>

        <div class="edit-image-panel">
          <div class="edit-image-preview">
            <span>現在の画像</span>
            <img
              v-if="editForm.currentImagePreviewUrl"
              :src="editForm.currentImagePreviewUrl"
              alt="現在のラベル画像"
            />
            <div v-else class="edit-image-placeholder">画像なし</div>
          </div>

          <div class="edit-image-preview">
            <span>選択後の画像</span>
            <img
              v-if="editForm.imagePreviewUrl"
              :src="editForm.imagePreviewUrl"
              alt="新しいラベル画像"
            />
            <div v-else class="edit-image-placeholder">未選択</div>
          </div>
        </div>

        <label>
          <span>新しい画像を選択</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @change="handleEditImageChange"
          />
        </label>

        <label>
          <span>メモ</span>
          <textarea v-model="editForm.memo" rows="5" />
        </label>

        <div class="modal-actions">
          <button type="button" class="modal-sub-button" @click="closeEditForm">
            キャンセル
          </button>
          <button
            type="submit"
            class="modal-main-button"
            :disabled="savingActionKey === editForm.actionKey"
          >
            {{ savingActionKey === editForm.actionKey ? "保存中" : "保存" }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.detail-page {
  display: grid;
  gap: 18px;
  margin-inline: auto;
  max-width: 1100px;
  width: 100%;
}

.page-actions {
  display: flex;
}

.back-link {
  align-items: center;
  background: #fffdf8;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  color: var(--color-primary);
  display: inline-flex;
  font-weight: 700;
  min-height: 38px;
  min-width: 86px;
  padding: 0 18px;
  text-decoration: none;
}

.back-link::before {
  content: "←";
  margin-right: 8px;
}

.status,
.error-message {
  margin: 0;
}

.status {
  color: var(--color-text-muted);
}

.error-message {
  color: var(--color-danger);
}

.sample-notice {
  color: #9a6a00;
  margin: 0;
}

.detail-shell {
  display: grid;
  gap: 10px;
}

.hero-section,
.flavor-section,
.records-section,
.recommendations-section {
  background: rgb(255 253 248 / 92%);
  border: 1px solid var(--color-border);
  border-radius: 14px;
  box-shadow: 0 10px 28px rgb(65 49 28 / 7%);
}

.hero-section {
  display: grid;
  gap: 30px;
  grid-template-columns: minmax(220px, 280px) minmax(0, 1fr);
  padding: 22px;
}

.image-area {
  display: grid;
  gap: 12px;
  min-width: 0;
}

.image-frame {
  min-width: 0;
}

.main-image,
.image-placeholder {
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  height: 270px;
  width: 100%;
}

.main-image {
  background: #f4f7f1;
  display: block;
  object-fit: contain;
}

.image-placeholder {
  align-items: center;
  background: linear-gradient(180deg, #f7f0e1, #ece1cd);
  color: #657064;
  display: grid;
  gap: 10px;
  justify-items: center;
  padding: 24px;
}

.placeholder-mark {
  align-items: center;
  background: #fff;
  border-radius: 999px;
  color: var(--color-primary-dark);
  display: flex;
  font-size: 1.2rem;
  font-weight: 800;
  height: 52px;
  justify-content: center;
  width: 52px;
}

.summary-area {
  align-content: start;
  display: grid;
  gap: 20px;
  min-width: 0;
  padding-top: 30px;
}

.title-row {
  align-items: start;
  display: flex;
  gap: 16px;
  justify-content: space-between;
}

h1,
h2,
p,
dl,
dd {
  margin: 0;
}

h1 {
  color: var(--color-text);
  font-size: clamp(1.6rem, 3vw, 2.4rem);
  line-height: 1.25;
  overflow-wrap: anywhere;
}

h2 {
  color: var(--color-text);
  font-size: 1.05rem;
}

.brewery,
.memo,
.muted,
.missing-flavor span {
  color: var(--color-text-muted);
}

.brewery {
  margin-top: 6px;
}

.favorite-button {
  background: #fffdf8;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  color: #4d9b7c;
  cursor: pointer;
  flex: 0 0 auto;
  font-size: 1.5rem;
  font-weight: 800;
  height: 44px;
  line-height: 1;
  width: 44px;
}

.favorite-button.active {
  color: #a8701a;
}

.favorite-button:disabled {
  cursor: wait;
  opacity: 0.55;
}

.summary-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.summary-grid div {
  background: var(--color-surface-green);
  border-radius: var(--radius-md);
  padding: 14px 16px;
}

.summary-grid dt {
  color: var(--color-text-muted);
  font-size: 0.78rem;
  margin-bottom: 4px;
}

.summary-grid dd {
  color: var(--color-primary-dark);
  font-weight: 800;
}

.memo {
  background: #fbfcfa;
  border-left: 4px solid var(--color-accent);
  border-radius: 10px;
  line-height: 1.8;
  padding: 12px 14px;
}

.flavor-section,
.records-section,
.recommendations-section {
  display: grid;
  gap: 18px;
  padding: 20px 22px;
}

.section-heading {
  align-items: center;
  display: flex;
  justify-content: space-between;
}

.flavor-content {
  align-items: center;
  display: grid;
  gap: 28px;
  grid-template-columns: 320px minmax(0, 1fr);
}

.radar {
  height: 260px;
  overflow: visible;
  width: 260px;
}

.radar-grid {
  fill: #fbf7ee;
  stroke: #b7a98d;
  stroke-width: 1;
}

.radar-grid-outer {
  stroke: var(--color-primary-dark);
  stroke-width: 1.3;
}

.radar-grid-inner {
  fill: transparent;
  stroke-dasharray: 4 4;
}

.radar-axis {
  stroke: #ded2bd;
  stroke-width: 1;
}

.radar-fill {
  fill: rgb(199 154 69 / 32%);
  stroke: #9b6d25;
  stroke-linejoin: round;
  stroke-width: 2;
}

.radar-label {
  fill: var(--color-primary);
  font-size: 11px;
  font-weight: 800;
  paint-order: stroke;
  stroke: #fff;
  stroke-linejoin: round;
  stroke-width: 4px;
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
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.flavor-value {
  align-items: center;
  background: #eef3ee;
  border-radius: 999px;
  display: grid;
  gap: 10px;
  grid-template-columns: minmax(60px, 1fr) 44px;
  min-width: 0;
  padding: 10px 14px;
}

.flavor-value span {
  color: #4f5f52;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.flavor-value strong {
  color: #1f4d33;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.missing-flavor {
  background: #f6f9fb;
  border: 1px solid #d8e6f1;
  border-radius: 16px;
  display: grid;
  gap: 6px;
  padding: 18px;
}

.missing-flavor strong {
  color: var(--color-primary-dark);
}

.record-list {
  display: grid;
  gap: 10px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.record-list li {
  background: #fffdf8;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  display: grid;
  gap: 8px;
  padding: 14px;
}

.record-header,
.record-header > div {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.record-header {
  justify-content: space-between;
}

.record-actions {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

.delete-record-button {
  background: #fff;
  border: 1px solid #d8b8b2;
  border-radius: 999px;
  color: #9f3429;
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  padding: 6px 12px;
}

.edit-record-button {
  background: #f7faf5;
  border: 1px solid #cbd9c7;
  border-radius: 999px;
  color: #23543a;
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  font-weight: 700;
  padding: 6px 12px;
}

.delete-record-button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.modal-backdrop {
  align-items: center;
  background: rgb(16 23 17 / 38%);
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 24px;
  position: fixed;
  z-index: 10;
}

.edit-modal {
  background: #fff;
  border: 1px solid var(--color-border);
  border-radius: 18px;
  box-shadow: 0 18px 50px rgb(29 49 34 / 20%);
  display: grid;
  gap: 16px;
  max-width: 520px;
  padding: 22px;
  width: min(100%, 520px);
}

.modal-heading {
  align-items: center;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.modal-close-button,
.modal-sub-button,
.modal-main-button {
  border-radius: 999px;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  padding: 9px 14px;
}

.modal-close-button,
.modal-sub-button {
  background: #fff;
  border: 1px solid #cbd9c7;
  color: #23543a;
}

.modal-main-button {
  background: var(--color-accent);
  border: 1px solid #a97a2c;
  color: var(--color-primary-dark);
}

.modal-main-button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.edit-modal label {
  display: grid;
  gap: 7px;
}

.edit-modal label span {
  color: var(--color-primary);
  font-size: 0.84rem;
  font-weight: 700;
}

.edit-modal input,
.edit-modal textarea {
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  color: var(--color-text);
  font: inherit;
  padding: 10px 12px;
  width: 100%;
}

.edit-modal textarea {
  resize: vertical;
}

.edit-image-panel {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.edit-image-preview {
  display: grid;
  gap: 7px;
}

.edit-image-preview span {
  color: var(--color-primary);
  font-size: 0.84rem;
  font-weight: 700;
}

.edit-image-preview img,
.edit-image-placeholder {
  background: var(--color-surface-green);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  height: 160px;
  width: 100%;
}

.edit-image-preview img {
  display: block;
  object-fit: contain;
}

.edit-image-placeholder {
  align-items: center;
  color: var(--color-text-muted);
  display: flex;
  justify-content: center;
}

.modal-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .edit-image-panel {
    grid-template-columns: 1fr;
  }
}

.record-list span {
  color: #a8701a;
  font-weight: 800;
}

.record-list p {
  color: var(--color-text-muted);
  line-height: 1.7;
}

.reason-button,
.record-recommendation-button {
  border-radius: 999px;
  font: inherit;
  font-weight: 700;
  text-decoration: none;
}

.reason-button {
  background: #fffdf8;
  border: 1px solid var(--color-border);
  color: var(--color-primary);
  cursor: pointer;
  font-size: 0;
  padding: 8px 13px;
}

.reason-button::before {
  content: "AI理由を表示";
  font-size: 0.9rem;
}

.reason-button.regenerated::before {
  content: "AI理由を再生成";
}

.reason-button:disabled {
  cursor: wait;
  opacity: 0.65;
}

.recommendation-grid {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.recommendation-card {
  background: #fffdf8;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  container-type: inline-size;
  display: grid;
  gap: 12px;
  min-width: 0;
  overflow: hidden;
  padding: 16px;
}

.recommendation-head {
  align-items: start;
  display: flex;
  gap: 12px;
  justify-content: space-between;
}

.recommendation-head h3 {
  color: var(--color-text);
  font-size: 1rem;
  line-height: 1.35;
  margin: 0;
  overflow-wrap: anywhere;
}

.recommendation-head p {
  color: var(--color-text-muted);
  font-size: 0.82rem;
  margin-top: 4px;
}

.recommendation-head strong {
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
  color: var(--color-primary);
  flex: 0 0 auto;
  font-size: 0.82rem;
  padding: 5px 9px;
}

.recommendation-body {
  align-items: start;
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(130px, 0.9fr) minmax(120px, 1fr);
  min-width: 0;
}

.recommendation-radar {
  align-self: center;
  height: 150px;
  overflow: hidden;
  width: min(100%, 150px);
}

.flavor-values.compact {
  align-self: center;
  gap: 7px;
  grid-template-columns: 1fr;
  min-width: 0;
}

.flavor-values.compact .flavor-value {
  grid-template-columns: minmax(48px, 1fr) 34px;
  padding: 8px 10px;
}

.flavor-values.compact .flavor-value span {
  font-size: 0.84rem;
}

.flavor-values.compact .flavor-value strong {
  font-size: 0.84rem;
}

.recommendation-reason {
  background: #fbfdff;
  border: 1px solid #d8e6f1;
  border-radius: 10px;
  color: var(--color-primary-dark);
  display: block;
  font-size: 0.82rem;
  line-height: 1.75;
  margin: 2px 0 0;
  overflow: visible;
  padding: 13px 14px 14px;
}

.ai-reason-panel {
  display: none;
}

.ai-reason-panel strong {
  color: var(--color-primary-dark);
  font-size: 0.92rem;
}

.ai-reason-panel ul {
  display: grid;
  gap: 8px;
  list-style: none;
  margin: 0;
  padding: 0;
}

.ai-reason-panel li {
  align-items: start;
  display: grid;
  gap: 8px;
  grid-template-columns: 18px 1fr;
}

.ai-reason-panel li span {
  color: #5b93bd;
  font-size: 0.9rem;
  line-height: 1.6;
}

.ai-reason-panel li p {
  color: var(--color-primary-dark);
  font-size: 0.9rem;
  line-height: 1.7;
}

.record-recommendation-button {
  background: linear-gradient(180deg, #d9b56c 0%, #cfa052 100%);
  border: 0;
  box-shadow: 0 6px 14px rgb(109 72 17 / 10%);
  color: #fff;
  justify-self: start;
  padding: 9px 14px;
}

@media (max-width: 800px) {
  .hero-section,
  .flavor-content {
    grid-template-columns: 1fr;
  }

  .main-image,
  .image-placeholder {
    height: 320px;
  }

  .summary-grid,
  .flavor-values {
    grid-template-columns: 1fr;
  }

  .recommendation-grid {
    grid-template-columns: 1fr;
  }

  .recommendation-body {
    grid-template-columns: 1fr;
  }

  .recommendation-radar {
    justify-self: center;
  }
}

@media (min-width: 801px) and (max-width: 1040px) {
  .recommendation-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@container (max-width: 430px) {
  .recommendation-body {
    grid-template-columns: 1fr;
  }

  .recommendation-radar {
    justify-self: center;
  }

  .flavor-values.compact {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

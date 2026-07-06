import { computed, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { deleteDrink, updateDrink } from "../api/drinkApi";
import { createFavorite, deleteFavorite } from "../api/favoriteApi";
import { createImageUploadUrl, createImageViewUrl, uploadImageToS3, } from "../api/imageApi";
import { getMySakeDetail, } from "../services/sakeDetailService";
import { getRecommendations, getSakeDetail, } from "../api/sakeApi";
import { ApiClientError } from "../api/client";
import EmptyState from "../components/common/EmptyState.vue";
import ErrorMessage from "../components/common/ErrorMessage.vue";
import LoadingState from "../components/common/LoadingState.vue";
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const flavorAxes = [
    { key: "fruity", label: "華やか" },
    { key: "mellow", label: "芳醇" },
    { key: "rich", label: "重厚" },
    { key: "calm", label: "穏やか" },
    { key: "dry", label: "ドライ" },
    { key: "light", label: "軽快" },
];
const route = useRoute();
const router = useRouter();
const detail = ref(null);
const imageSrc = ref(null);
const isLoading = ref(false);
const isFavoriteUpdating = ref(false);
const deletingActionKey = ref(null);
const savingActionKey = ref(null);
const recommendations = ref([]);
const isLoadingRecommendations = ref(false);
const recommendationError = ref(null);
const hasLoadedReasons = ref(false);
const editForm = ref(null);
const errorMessage = ref(null);
const sakeId = computed(() => String(route.params.sakeId ?? ""));
const hasDrinkRecords = computed(() => (detail.value?.records.length ?? 0) > 0);
watch(() => detail.value?.latestImageUrl, async (imageUrl) => {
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
    }
    catch (error) {
        console.error(error);
    }
});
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
    }
    catch (error) {
        console.error(error);
        detail.value = null;
        errorMessage.value = "詳細情報を取得できませんでした。";
    }
    finally {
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
        const candidates = (await getRecommendations(sakeId.value, withReason)).slice(0, 5);
        const cards = await Promise.all(candidates.map(async (candidate) => {
            try {
                const candidateDetail = await getSakeDetail(candidate.sakeId);
                return {
                    ...candidate,
                    detail: candidateDetail,
                };
            }
            catch (error) {
                console.error(error);
                return undefined;
            }
        }));
        recommendations.value = cards.filter((card) => card !== undefined);
        hasLoadedReasons.value = withReason;
    }
    catch (error) {
        console.error(error);
        if (error instanceof ApiClientError &&
            (error.status === 404 || error.status === 422)) {
            recommendations.value = [];
            hasLoadedReasons.value = withReason;
            return;
        }
        recommendationError.value = "おすすめ候補を取得できませんでした。";
    }
    finally {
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
        }
        else {
            await createFavorite({
                sakeId: detail.value.sakeId,
                sakeNameSnapshot: detail.value.sakeName,
                breweryNameSnapshot: detail.value.breweryName,
                flavorSnapshot: detail.value.flavor,
                imageUrl: detail.value.latestImageUrl,
            });
            detail.value = { ...detail.value, isFavorite: true };
        }
    }
    catch (error) {
        console.error(error);
        errorMessage.value = "お気に入りを更新できませんでした。";
    }
    finally {
        isFavoriteUpdating.value = false;
    }
}
async function deleteRecord(actionKey) {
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
            const records = detail.value.records.filter((record) => record.actionKey !== actionKey);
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
    }
    catch (error) {
        console.error(error);
        errorMessage.value = "飲酒記録を削除できませんでした。";
    }
    finally {
        deletingActionKey.value = null;
    }
}
function openEditForm(record) {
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
function toDateInputValue(value) {
    return value.includes("T") ? value.slice(0, 10) : value;
}
function closeEditForm() {
    if (editForm.value?.imagePreviewUrl) {
        URL.revokeObjectURL(editForm.value.imagePreviewUrl);
    }
    editForm.value = null;
}
async function resolveEditCurrentImage(imageUrl) {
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
    }
    catch (error) {
        console.error(error);
        if (editForm.value) {
            editForm.value.currentImagePreviewUrl = null;
        }
    }
}
function handleEditImageChange(event) {
    const input = event.target;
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
function buildUpdateDrinkRequest() {
    if (!editForm.value) {
        return undefined;
    }
    const request = {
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
async function uploadEditImageIfNeeded() {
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
            const records = detail.value.records.map((record) => record.actionKey === editForm.value?.actionKey
                ? {
                    ...record,
                    rating: request.rating,
                    memo: request.memo,
                    drankAt: request.drankAt ?? record.drankAt,
                    imageUrl: request.imageUrl,
                }
                : record);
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
    }
    catch (error) {
        console.error(error);
        errorMessage.value =
            error instanceof Error
                ? `飲酒記録を更新できませんでした。${error.message}`
                : "飲酒記録を更新できませんでした。";
    }
    finally {
        savingActionKey.value = null;
    }
}
function normalizedFlavorValue(value) {
    return Math.max(0, Math.min(1, value ?? 0));
}
function formatFlavor(value) {
    return Math.round(normalizedFlavorValue(value) * 100);
}
function formatSimilarityPercent(similarity) {
    const percent = Math.max(0, Math.min(99.9, similarity * 100));
    return `${percent.toFixed(1)}%`;
}
function radarPoint(index, value, size = 220) {
    const center = size / 2;
    const radius = size * 0.36 * normalizedFlavorValue(value);
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / flavorAxes.length;
    return `${center + Math.cos(angle) * radius},${center + Math.sin(angle) * radius}`;
}
function radarPolygon(flavor, fallbackValue = 1, size = 220) {
    const values = flavor
        ? flavorAxes.map((axis) => flavor[axis.key])
        : flavorAxes.map(() => fallbackValue);
    return values.map((value, index) => radarPoint(index, value, size)).join(" ");
}
function radarAxisEnd(index) {
    return radarPoint(index, 1);
}
watch(sakeId, () => {
    void loadDetail();
    void loadRecommendations(false);
}, { immediate: true });
const __VLS_ctx = {
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
/** @type {__VLS_StyleScopedClasses['status']} */ ;
/** @type {__VLS_StyleScopedClasses['error-message']} */ ;
/** @type {__VLS_StyleScopedClasses['hero-section']} */ ;
/** @type {__VLS_StyleScopedClasses['main-image']} */ ;
/** @type {__VLS_StyleScopedClasses['image-placeholder']} */ ;
/** @type {__VLS_StyleScopedClasses['brewery']} */ ;
/** @type {__VLS_StyleScopedClasses['favorite-button']} */ ;
/** @type {__VLS_StyleScopedClasses['favorite-button']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['memo']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-section']} */ ;
/** @type {__VLS_StyleScopedClasses['records-section']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendations-section']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
/** @type {__VLS_StyleScopedClasses['missing-flavor']} */ ;
/** @type {__VLS_StyleScopedClasses['missing-flavor']} */ ;
/** @type {__VLS_StyleScopedClasses['record-list']} */ ;
/** @type {__VLS_StyleScopedClasses['record-header']} */ ;
/** @type {__VLS_StyleScopedClasses['record-header']} */ ;
/** @type {__VLS_StyleScopedClasses['delete-record-button']} */ ;
/** @type {__VLS_StyleScopedClasses['modal-close-button']} */ ;
/** @type {__VLS_StyleScopedClasses['modal-sub-button']} */ ;
/** @type {__VLS_StyleScopedClasses['modal-main-button']} */ ;
/** @type {__VLS_StyleScopedClasses['modal-main-button']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-image-preview']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-image-preview']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-image-preview']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-image-placeholder']} */ ;
/** @type {__VLS_StyleScopedClasses['edit-image-panel']} */ ;
/** @type {__VLS_StyleScopedClasses['record-list']} */ ;
/** @type {__VLS_StyleScopedClasses['record-list']} */ ;
/** @type {__VLS_StyleScopedClasses['reason-button']} */ ;
/** @type {__VLS_StyleScopedClasses['reason-button']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-head']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-head']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-head']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['compact']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['compact']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['compact']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
/** @type {__VLS_StyleScopedClasses['record-recommendation-button']} */ ;
/** @type {__VLS_StyleScopedClasses['hero-section']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-content']} */ ;
/** @type {__VLS_StyleScopedClasses['main-image']} */ ;
/** @type {__VLS_StyleScopedClasses['image-placeholder']} */ ;
/** @type {__VLS_StyleScopedClasses['summary-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-body']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-radar']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-body']} */ ;
/** @type {__VLS_StyleScopedClasses['recommendation-radar']} */ ;
/** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
/** @type {__VLS_StyleScopedClasses['compact']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
    ...{ class: "detail-page" },
});
/** @type {__VLS_StyleScopedClasses['detail-page']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
    ...{ class: "page-actions" },
});
/** @type {__VLS_StyleScopedClasses['page-actions']} */ ;
let __VLS_0;
/** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
RouterLink;
// @ts-ignore
const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new __VLS_0({
    ...{ class: "back-link" },
    to: "/",
}));
const __VLS_2 = __VLS_1({
    ...{ class: "back-link" },
    to: "/",
}, ...__VLS_functionalComponentArgsRest(__VLS_1));
/** @type {__VLS_StyleScopedClasses['back-link']} */ ;
const { default: __VLS_5 } = __VLS_3.slots;
var __VLS_3;
if (__VLS_ctx.isLoading) {
    const __VLS_6 = LoadingState;
    // @ts-ignore
    const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new __VLS_6({
        message: "詳細を読み込み中...",
    }));
    const __VLS_8 = __VLS_7({
        message: "詳細を読み込み中...",
    }, ...__VLS_functionalComponentArgsRest(__VLS_7));
}
if (__VLS_ctx.errorMessage) {
    const __VLS_11 = ErrorMessage;
    // @ts-ignore
    const __VLS_12 = __VLS_asFunctionalComponent1(__VLS_11, new __VLS_11({
        ...{ 'onRetry': {} },
        message: (__VLS_ctx.errorMessage),
        retryable: true,
    }));
    const __VLS_13 = __VLS_12({
        ...{ 'onRetry': {} },
        message: (__VLS_ctx.errorMessage),
        retryable: true,
    }, ...__VLS_functionalComponentArgsRest(__VLS_12));
    let __VLS_16;
    const __VLS_17 = {
        /** @type {typeof __VLS_16.retry} */
        onRetry: (__VLS_ctx.loadDetail),
    };
    var __VLS_14;
    var __VLS_15;
}
if (__VLS_ctx.detail?.isSample) {
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "sample-notice" },
    });
    /** @type {__VLS_StyleScopedClasses['sample-notice']} */ ;
}
if (__VLS_ctx.detail) {
    __VLS_asFunctionalElement1(__VLS_intrinsics.article, __VLS_intrinsics.article)({
        ...{ class: "detail-shell" },
    });
    /** @type {__VLS_StyleScopedClasses['detail-shell']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "hero-section" },
    });
    /** @type {__VLS_StyleScopedClasses['hero-section']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "image-area" },
    });
    /** @type {__VLS_StyleScopedClasses['image-area']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "image-frame" },
    });
    /** @type {__VLS_StyleScopedClasses['image-frame']} */ ;
    if (__VLS_ctx.imageSrc) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.img)({
            ...{ class: "main-image" },
            src: (__VLS_ctx.imageSrc),
            alt: (`${__VLS_ctx.detail.sakeName} のラベル写真`),
        });
        /** @type {__VLS_StyleScopedClasses['main-image']} */ ;
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "image-placeholder" },
        });
        /** @type {__VLS_StyleScopedClasses['image-placeholder']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "placeholder-mark" },
        });
        /** @type {__VLS_StyleScopedClasses['placeholder-mark']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "summary-area" },
    });
    /** @type {__VLS_StyleScopedClasses['summary-area']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "title-row" },
    });
    /** @type {__VLS_StyleScopedClasses['title-row']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.h1, __VLS_intrinsics.h1)({});
    (__VLS_ctx.detail.sakeName);
    if (__VLS_ctx.detail.breweryName) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "brewery" },
        });
        /** @type {__VLS_StyleScopedClasses['brewery']} */ ;
        (__VLS_ctx.detail.breweryName);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_ctx.toggleFavorite) },
        type: "button",
        ...{ class: "favorite-button" },
        ...{ class: ({ active: __VLS_ctx.detail.isFavorite }) },
        disabled: (__VLS_ctx.isFavoriteUpdating),
        'aria-label': (__VLS_ctx.detail.isFavorite ? 'お気に入り解除' : 'お気に入り登録'),
    });
    /** @type {__VLS_StyleScopedClasses['favorite-button']} */ ;
    /** @type {__VLS_StyleScopedClasses['active']} */ ;
    (__VLS_ctx.detail.isFavorite ? "★" : "☆");
    __VLS_asFunctionalElement1(__VLS_intrinsics.dl, __VLS_intrinsics.dl)({
        ...{ class: "summary-grid" },
    });
    /** @type {__VLS_StyleScopedClasses['summary-grid']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dt, __VLS_intrinsics.dt)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dd, __VLS_intrinsics.dd)({});
    (__VLS_ctx.detail.drinkCount);
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dt, __VLS_intrinsics.dt)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dd, __VLS_intrinsics.dd)({});
    (__VLS_ctx.detail.lastDrankAt ?? "未記録");
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dt, __VLS_intrinsics.dt)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.dd, __VLS_intrinsics.dd)({});
    (__VLS_ctx.detail.latestRating ? `★ ${__VLS_ctx.detail.latestRating}` : "未評価");
    if (__VLS_ctx.detail.latestMemo) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "memo" },
        });
        /** @type {__VLS_StyleScopedClasses['memo']} */ ;
        (__VLS_ctx.detail.latestMemo);
    }
    if (!__VLS_ctx.hasDrinkRecords) {
        let __VLS_18;
        /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
        RouterLink;
        // @ts-ignore
        const __VLS_19 = __VLS_asFunctionalComponent1(__VLS_18, new __VLS_18({
            ...{ class: "record-recommendation-button" },
            to: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.detail.sakeId)}`),
        }));
        const __VLS_20 = __VLS_19({
            ...{ class: "record-recommendation-button" },
            to: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.detail.sakeId)}`),
        }, ...__VLS_functionalComponentArgsRest(__VLS_19));
        /** @type {__VLS_StyleScopedClasses['record-recommendation-button']} */ ;
        const { default: __VLS_23 } = __VLS_21.slots;
        // @ts-ignore
        [isLoading, errorMessage, errorMessage, loadDetail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, detail, imageSrc, imageSrc, toggleFavorite, isFavoriteUpdating, hasDrinkRecords,];
        var __VLS_21;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "flavor-section" },
    });
    /** @type {__VLS_StyleScopedClasses['flavor-section']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "section-heading" },
    });
    /** @type {__VLS_StyleScopedClasses['section-heading']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
    if (__VLS_ctx.detail.flavor) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flavor-content" },
        });
        /** @type {__VLS_StyleScopedClasses['flavor-content']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "radar" },
            viewBox: "0 0 220 220",
            'aria-hidden': "true",
        });
        /** @type {__VLS_StyleScopedClasses['radar']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
            ...{ class: "radar-grid radar-grid-outer" },
            points: (__VLS_ctx.radarPolygon()),
        });
        /** @type {__VLS_StyleScopedClasses['radar-grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-grid-outer']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
            ...{ class: "radar-grid radar-grid-inner" },
            points: (__VLS_ctx.radarPolygon(undefined, 0.5)),
        });
        /** @type {__VLS_StyleScopedClasses['radar-grid']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-grid-inner']} */ ;
        for (const [_, index] of __VLS_vFor((__VLS_ctx.flavorAxes))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.line)({
                key: (index),
                ...{ class: "radar-axis" },
                x1: "110",
                y1: "110",
                x2: (__VLS_ctx.radarAxisEnd(index).split(',')[0]),
                y2: (__VLS_ctx.radarAxisEnd(index).split(',')[1]),
            });
            /** @type {__VLS_StyleScopedClasses['radar-axis']} */ ;
            // @ts-ignore
            [detail, radarPolygon, radarPolygon, flavorAxes, radarAxisEnd, radarAxisEnd,];
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
            ...{ class: "radar-fill" },
            points: (__VLS_ctx.radarPolygon(__VLS_ctx.detail.flavor)),
        });
        /** @type {__VLS_StyleScopedClasses['radar-fill']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-top" },
            x: "110",
            y: "18",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-top']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-upper-right" },
            x: "202",
            y: "74",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-upper-right']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-lower-right" },
            x: "202",
            y: "148",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-lower-right']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-bottom" },
            x: "110",
            y: "210",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-bottom']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-lower-left" },
            x: "18",
            y: "148",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-lower-left']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
            ...{ class: "radar-label radar-label-upper-left" },
            x: "18",
            y: "74",
        });
        /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
        /** @type {__VLS_StyleScopedClasses['radar-label-upper-left']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flavor-values" },
        });
        /** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
        for (const [axis] of __VLS_vFor((__VLS_ctx.flavorAxes))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                key: (axis.key),
                ...{ class: "flavor-value" },
            });
            /** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
            (axis.label);
            __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
            (__VLS_ctx.formatFlavor(__VLS_ctx.detail.flavor[axis.key]));
            // @ts-ignore
            [detail, detail, radarPolygon, flavorAxes, formatFlavor,];
        }
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "missing-flavor" },
        });
        /** @type {__VLS_StyleScopedClasses['missing-flavor']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "records-section" },
    });
    /** @type {__VLS_StyleScopedClasses['records-section']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "section-heading" },
    });
    /** @type {__VLS_StyleScopedClasses['section-heading']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
    if (__VLS_ctx.hasDrinkRecords) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.ul, __VLS_intrinsics.ul)({
            ...{ class: "record-list" },
        });
        /** @type {__VLS_StyleScopedClasses['record-list']} */ ;
        for (const [record] of __VLS_vFor((__VLS_ctx.detail.records))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.li, __VLS_intrinsics.li)({
                key: (record.actionKey),
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "record-header" },
            });
            /** @type {__VLS_StyleScopedClasses['record-header']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
            (record.drankAt);
            if (record.rating) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
                (record.rating);
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "record-actions" },
            });
            /** @type {__VLS_StyleScopedClasses['record-actions']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        if (!(__VLS_ctx.detail))
                            return;
                        if (!(__VLS_ctx.hasDrinkRecords))
                            return;
                        __VLS_ctx.openEditForm(record);
                        // @ts-ignore
                        [detail, hasDrinkRecords, openEditForm,];
                    } },
                type: "button",
                ...{ class: "edit-record-button" },
            });
            /** @type {__VLS_StyleScopedClasses['edit-record-button']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        if (!(__VLS_ctx.detail))
                            return;
                        if (!(__VLS_ctx.hasDrinkRecords))
                            return;
                        __VLS_ctx.deleteRecord(record.actionKey);
                        // @ts-ignore
                        [deleteRecord,];
                    } },
                type: "button",
                ...{ class: "delete-record-button" },
                disabled: (__VLS_ctx.deletingActionKey === record.actionKey),
            });
            /** @type {__VLS_StyleScopedClasses['delete-record-button']} */ ;
            (__VLS_ctx.deletingActionKey === record.actionKey ? "削除中" : "削除");
            if (record.memo) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({});
                (record.memo);
            }
            else {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "muted" },
                });
                /** @type {__VLS_StyleScopedClasses['muted']} */ ;
            }
            // @ts-ignore
            [deletingActionKey, deletingActionKey,];
        }
    }
    else {
        const __VLS_24 = EmptyState;
        // @ts-ignore
        const __VLS_25 = __VLS_asFunctionalComponent1(__VLS_24, new __VLS_24({
            title: "まだ飲酒記録がありません。",
            message: "おすすめや検索から見ている銘柄です。飲んだら最初の記録を残しましょう。",
            actionLabel: "このお酒を記録する",
            actionTo: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.detail.sakeId)}`),
        }));
        const __VLS_26 = __VLS_25({
            title: "まだ飲酒記録がありません。",
            message: "おすすめや検索から見ている銘柄です。飲んだら最初の記録を残しましょう。",
            actionLabel: "このお酒を記録する",
            actionTo: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.detail.sakeId)}`),
        }, ...__VLS_functionalComponentArgsRest(__VLS_25));
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "recommendations-section" },
    });
    /** @type {__VLS_StyleScopedClasses['recommendations-section']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "section-heading" },
    });
    /** @type {__VLS_StyleScopedClasses['section-heading']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_ctx.loadRecommendationsWithReasons) },
        type: "button",
        ...{ class: "reason-button" },
        disabled: (__VLS_ctx.isLoadingRecommendations),
    });
    /** @type {__VLS_StyleScopedClasses['reason-button']} */ ;
    (__VLS_ctx.hasLoadedReasons ? "AI理由を再生成" : "AI理由を表示");
    if (__VLS_ctx.isLoadingRecommendations) {
        const __VLS_29 = LoadingState;
        // @ts-ignore
        const __VLS_30 = __VLS_asFunctionalComponent1(__VLS_29, new __VLS_29({
            message: "おすすめを読み込み中...",
        }));
        const __VLS_31 = __VLS_30({
            message: "おすすめを読み込み中...",
        }, ...__VLS_functionalComponentArgsRest(__VLS_30));
    }
    if (__VLS_ctx.recommendationError) {
        const __VLS_34 = ErrorMessage;
        // @ts-ignore
        const __VLS_35 = __VLS_asFunctionalComponent1(__VLS_34, new __VLS_34({
            ...{ 'onRetry': {} },
            message: (__VLS_ctx.recommendationError),
            retryable: true,
        }));
        const __VLS_36 = __VLS_35({
            ...{ 'onRetry': {} },
            message: (__VLS_ctx.recommendationError),
            retryable: true,
        }, ...__VLS_functionalComponentArgsRest(__VLS_35));
        let __VLS_39;
        const __VLS_40 = {
            /** @type {typeof __VLS_39.retry} */
            onRetry: (__VLS_ctx.loadRecommendations),
        };
        var __VLS_37;
        var __VLS_38;
    }
    if (!__VLS_ctx.isLoadingRecommendations && __VLS_ctx.recommendations.length > 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "recommendation-grid" },
        });
        /** @type {__VLS_StyleScopedClasses['recommendation-grid']} */ ;
        for (const [recommendation] of __VLS_vFor((__VLS_ctx.recommendations))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.article, __VLS_intrinsics.article)({
                key: (recommendation.sakeId),
                ...{ class: "recommendation-card" },
            });
            /** @type {__VLS_StyleScopedClasses['recommendation-card']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "recommendation-head" },
            });
            /** @type {__VLS_StyleScopedClasses['recommendation-head']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.h3, __VLS_intrinsics.h3)({});
            (recommendation.detail.name);
            if (recommendation.detail.breweryName) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({});
                (recommendation.detail.breweryName);
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
            (__VLS_ctx.formatSimilarityPercent(recommendation.similarity));
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "recommendation-body" },
            });
            /** @type {__VLS_StyleScopedClasses['recommendation-body']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                ...{ class: "recommendation-radar" },
                viewBox: "0 0 180 180",
                'aria-hidden': "true",
            });
            /** @type {__VLS_StyleScopedClasses['recommendation-radar']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.g, __VLS_intrinsics.g)({
                transform: "translate(10 10)",
            });
            __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
                ...{ class: "radar-grid radar-grid-outer" },
                points: (__VLS_ctx.radarPolygon(undefined, 1, 160)),
            });
            /** @type {__VLS_StyleScopedClasses['radar-grid']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-grid-outer']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
                ...{ class: "radar-grid radar-grid-inner" },
                points: (__VLS_ctx.radarPolygon(undefined, 0.5, 160)),
            });
            /** @type {__VLS_StyleScopedClasses['radar-grid']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-grid-inner']} */ ;
            for (const [_, index] of __VLS_vFor((__VLS_ctx.flavorAxes))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.line)({
                    key: (index),
                    ...{ class: "radar-axis" },
                    x1: "80",
                    y1: "80",
                    x2: (__VLS_ctx.radarPoint(index, 1, 160).split(',')[0]),
                    y2: (__VLS_ctx.radarPoint(index, 1, 160).split(',')[1]),
                });
                /** @type {__VLS_StyleScopedClasses['radar-axis']} */ ;
                // @ts-ignore
                [detail, radarPolygon, radarPolygon, flavorAxes, loadRecommendationsWithReasons, isLoadingRecommendations, isLoadingRecommendations, isLoadingRecommendations, hasLoadedReasons, recommendationError, recommendationError, loadRecommendations, recommendations, recommendations, formatSimilarityPercent, radarPoint, radarPoint,];
            }
            __VLS_asFunctionalElement1(__VLS_intrinsics.polygon)({
                ...{ class: "radar-fill" },
                points: (__VLS_ctx.radarPolygon(recommendation.flavor, 1, 160)),
            });
            /** @type {__VLS_StyleScopedClasses['radar-fill']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-top" },
                x: "90",
                y: "14",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-top']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-upper-right" },
                x: "170",
                y: "56",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-upper-right']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-lower-right" },
                x: "170",
                y: "122",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-lower-right']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-bottom" },
                x: "90",
                y: "174",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-bottom']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-lower-left" },
                x: "10",
                y: "122",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-lower-left']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.text, __VLS_intrinsics.text)({
                ...{ class: "radar-label radar-label-upper-left" },
                x: "10",
                y: "56",
            });
            /** @type {__VLS_StyleScopedClasses['radar-label']} */ ;
            /** @type {__VLS_StyleScopedClasses['radar-label-upper-left']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "flavor-values compact" },
            });
            /** @type {__VLS_StyleScopedClasses['flavor-values']} */ ;
            /** @type {__VLS_StyleScopedClasses['compact']} */ ;
            for (const [axis] of __VLS_vFor((__VLS_ctx.flavorAxes))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    key: (axis.key),
                    ...{ class: "flavor-value" },
                });
                /** @type {__VLS_StyleScopedClasses['flavor-value']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
                (axis.label);
                __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({});
                (__VLS_ctx.formatFlavor(recommendation.flavor[axis.key]));
                // @ts-ignore
                [radarPolygon, flavorAxes, formatFlavor,];
            }
            if (recommendation.reason) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "recommendation-reason" },
                });
                /** @type {__VLS_StyleScopedClasses['recommendation-reason']} */ ;
                (recommendation.reason);
            }
            let __VLS_41;
            /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
            RouterLink;
            // @ts-ignore
            const __VLS_42 = __VLS_asFunctionalComponent1(__VLS_41, new __VLS_41({
                ...{ class: "record-recommendation-button" },
                to: (`/sakes/${encodeURIComponent(recommendation.sakeId)}`),
            }));
            const __VLS_43 = __VLS_42({
                ...{ class: "record-recommendation-button" },
                to: (`/sakes/${encodeURIComponent(recommendation.sakeId)}`),
            }, ...__VLS_functionalComponentArgsRest(__VLS_42));
            /** @type {__VLS_StyleScopedClasses['record-recommendation-button']} */ ;
            const { default: __VLS_46 } = __VLS_44.slots;
            // @ts-ignore
            [];
            var __VLS_44;
            // @ts-ignore
            [];
        }
    }
    if (!__VLS_ctx.isLoadingRecommendations && !__VLS_ctx.recommendationError && __VLS_ctx.recommendations.length === 0) {
        const __VLS_47 = EmptyState;
        // @ts-ignore
        const __VLS_48 = __VLS_asFunctionalComponent1(__VLS_47, new __VLS_47({
            title: "おすすめ候補はまだありません。",
            message: "フレーバーデータが増えると、近い味わいのお酒を表示できます。",
        }));
        const __VLS_49 = __VLS_48({
            title: "おすすめ候補はまだありません。",
            message: "フレーバーデータが増えると、近い味わいのお酒を表示できます。",
        }, ...__VLS_functionalComponentArgsRest(__VLS_48));
    }
}
if (__VLS_ctx.editForm) {
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "modal-backdrop" },
    });
    /** @type {__VLS_StyleScopedClasses['modal-backdrop']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
        ...{ onSubmit: (__VLS_ctx.saveEditForm) },
        ...{ class: "edit-modal" },
    });
    /** @type {__VLS_StyleScopedClasses['edit-modal']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "modal-heading" },
    });
    /** @type {__VLS_StyleScopedClasses['modal-heading']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_ctx.closeEditForm) },
        type: "button",
        ...{ class: "modal-close-button" },
    });
    /** @type {__VLS_StyleScopedClasses['modal-close-button']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "number",
        min: "1",
        max: "5",
        step: "1",
        placeholder: "1〜5",
    });
    (__VLS_ctx.editForm.rating);
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "date",
        required: true,
    });
    (__VLS_ctx.editForm.drankAt);
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        value: (__VLS_ctx.editForm.imageUrl),
        type: "text",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "edit-image-panel" },
    });
    /** @type {__VLS_StyleScopedClasses['edit-image-panel']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "edit-image-preview" },
    });
    /** @type {__VLS_StyleScopedClasses['edit-image-preview']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    if (__VLS_ctx.editForm.currentImagePreviewUrl) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.img)({
            src: (__VLS_ctx.editForm.currentImagePreviewUrl),
            alt: "現在のラベル画像",
        });
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "edit-image-placeholder" },
        });
        /** @type {__VLS_StyleScopedClasses['edit-image-placeholder']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "edit-image-preview" },
    });
    /** @type {__VLS_StyleScopedClasses['edit-image-preview']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    if (__VLS_ctx.editForm.imagePreviewUrl) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.img)({
            src: (__VLS_ctx.editForm.imagePreviewUrl),
            alt: "新しいラベル画像",
        });
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "edit-image-placeholder" },
        });
        /** @type {__VLS_StyleScopedClasses['edit-image-placeholder']} */ ;
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        ...{ onChange: (__VLS_ctx.handleEditImageChange) },
        type: "file",
        accept: "image/jpeg,image/png,image/webp",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.textarea)({
        value: (__VLS_ctx.editForm.memo),
        rows: "5",
    });
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "modal-actions" },
    });
    /** @type {__VLS_StyleScopedClasses['modal-actions']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_ctx.closeEditForm) },
        type: "button",
        ...{ class: "modal-sub-button" },
    });
    /** @type {__VLS_StyleScopedClasses['modal-sub-button']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        type: "submit",
        ...{ class: "modal-main-button" },
        disabled: (__VLS_ctx.savingActionKey === __VLS_ctx.editForm.actionKey),
    });
    /** @type {__VLS_StyleScopedClasses['modal-main-button']} */ ;
    (__VLS_ctx.savingActionKey === __VLS_ctx.editForm.actionKey ? "保存中" : "保存");
}
// @ts-ignore
[isLoadingRecommendations, recommendationError, recommendations, editForm, editForm, editForm, editForm, editForm, editForm, editForm, editForm, editForm, editForm, editForm, saveEditForm, closeEditForm, closeEditForm, handleEditImageChange, savingActionKey, savingActionKey,];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};

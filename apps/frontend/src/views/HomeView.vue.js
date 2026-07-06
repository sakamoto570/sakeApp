import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import EmptyState from "../components/common/EmptyState.vue";
import ErrorMessage from "../components/common/ErrorMessage.vue";
import LoadingState from "../components/common/LoadingState.vue";
import SakeCard from "../components/sake/SakeCard.vue";
import { getMySakes, getRecommendations, getSakeDetail, searchSakes, } from "../api/sakeApi";
const demoMySakes = [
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
        imageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=240&q=80",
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
        imageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=240&q=80",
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
const demoSearchResults = [
    { sakeId: "144", name: "十四代" },
    { sakeId: "109", name: "新政" },
    { sakeId: "887", name: "獺祭" },
];
const demoRecommendations = [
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
const mode = ref("record");
const mySakes = ref([]);
const mySakeSearchQuery = ref("");
const mySakeSortOption = ref("lastDrankAtDesc");
const filterFavoritesOnly = ref(false);
const filterWithImageOnly = ref(false);
const filterWithFlavorOnly = ref(false);
const searchQuery = ref("");
const searchResults = ref([]);
const selectedSake = ref(null);
const recommendations = ref([]);
const recommendationCards = ref([]);
const isLoadingMySakes = ref(false);
const isSearching = ref(false);
const isLoadingRecommendations = ref(false);
const noticeMessage = ref(null);
const searchNoticeMessage = ref(null);
const filteredMySakes = computed(() => {
    const keyword = mySakeSearchQuery.value.trim().toLowerCase();
    const filtered = mySakes.value.filter((sake) => {
        if (keyword) {
            const searchableText = [
                sake.sakeName,
                sake.breweryName,
                sake.memo,
            ]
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
const selectedSakeCard = computed(() => {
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
function setMode(nextMode) {
    mode.value = nextMode;
}
function formatSimilarityPercent(similarity) {
    const percent = Math.max(0, Math.min(99.9, similarity * 100));
    return `${percent.toFixed(1)}%`;
}
async function buildRecommendationCards(candidates) {
    const cards = await Promise.all(candidates.map(async (recommendation) => {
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
        }
        catch (error) {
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
    }));
    return cards;
}
async function loadMySakes() {
    isLoadingMySakes.value = true;
    noticeMessage.value = null;
    try {
        mySakes.value = await getMySakes();
    }
    catch (error) {
        console.error(error);
        mySakes.value = demoMySakes;
        noticeMessage.value =
            "APIから取得できないため、カード確認用のサンプルを表示しています。";
    }
    finally {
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
    }
    catch (error) {
        console.error(error);
        searchResults.value = demoSearchResults;
        searchNoticeMessage.value =
            "APIから検索できないため、サンプル候補を表示しています。";
    }
    finally {
        isSearching.value = false;
    }
}
async function selectSake(result) {
    isLoadingRecommendations.value = true;
    searchNoticeMessage.value = null;
    recommendations.value = [];
    recommendationCards.value = [];
    try {
        try {
            selectedSake.value = await getSakeDetail(result.sakeId);
        }
        catch (error) {
            console.error(error);
            selectedSake.value = {
                sakeId: result.sakeId,
                name: result.name,
            };
        }
        recommendations.value = await getRecommendations(result.sakeId);
        recommendationCards.value = await buildRecommendationCards(recommendations.value);
    }
    catch (error) {
        console.error(error);
        recommendations.value = [];
        recommendationCards.value = [];
        searchNoticeMessage.value =
            "おすすめ候補を取得できませんでした。";
    }
    finally {
        isLoadingRecommendations.value = false;
    }
}
onMounted(() => {
    void loadMySakes();
});
const __VLS_ctx = {
    ...{},
    ...{},
};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
/** @type {__VLS_StyleScopedClasses['mode-button']} */ ;
/** @type {__VLS_StyleScopedClasses['mode-button']} */ ;
/** @type {__VLS_StyleScopedClasses['text-button']} */ ;
/** @type {__VLS_StyleScopedClasses['text-button']} */ ;
/** @type {__VLS_StyleScopedClasses['search-control']} */ ;
/** @type {__VLS_StyleScopedClasses['sort-control']} */ ;
/** @type {__VLS_StyleScopedClasses['search-control']} */ ;
/** @type {__VLS_StyleScopedClasses['sort-control']} */ ;
/** @type {__VLS_StyleScopedClasses['filter-controls']} */ ;
/** @type {__VLS_StyleScopedClasses['filter-controls']} */ ;
/** @type {__VLS_StyleScopedClasses['card-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['result-strip']} */ ;
/** @type {__VLS_StyleScopedClasses['secondary-action']} */ ;
/** @type {__VLS_StyleScopedClasses['search-form']} */ ;
/** @type {__VLS_StyleScopedClasses['search-form']} */ ;
/** @type {__VLS_StyleScopedClasses['search-form']} */ ;
/** @type {__VLS_StyleScopedClasses['search-form']} */ ;
/** @type {__VLS_StyleScopedClasses['result-card']} */ ;
/** @type {__VLS_StyleScopedClasses['home']} */ ;
/** @type {__VLS_StyleScopedClasses['mode-switch']} */ ;
/** @type {__VLS_StyleScopedClasses['mode-button']} */ ;
/** @type {__VLS_StyleScopedClasses['panel']} */ ;
/** @type {__VLS_StyleScopedClasses['list-controls']} */ ;
/** @type {__VLS_StyleScopedClasses['search-form']} */ ;
/** @type {__VLS_StyleScopedClasses['card-grid']} */ ;
/** @type {__VLS_StyleScopedClasses['result-strip']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
    ...{ class: "home" },
});
/** @type {__VLS_StyleScopedClasses['home']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
    ...{ class: "mode-switch" },
    'aria-label': "ホーム表示切り替え",
});
/** @type {__VLS_StyleScopedClasses['mode-switch']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
    ...{ onClick: (...[$event]) => {
            __VLS_ctx.setMode('record');
            // @ts-ignore
            [setMode,];
        } },
    type: "button",
    ...{ class: "mode-button" },
    ...{ class: ({ active: __VLS_ctx.mode === 'record' }) },
});
/** @type {__VLS_StyleScopedClasses['mode-button']} */ ;
/** @type {__VLS_StyleScopedClasses['active']} */ ;
__VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
    ...{ onClick: (...[$event]) => {
            __VLS_ctx.setMode('search');
            // @ts-ignore
            [setMode, mode,];
        } },
    type: "button",
    ...{ class: "mode-button" },
    ...{ class: ({ active: __VLS_ctx.mode === 'search' }) },
});
/** @type {__VLS_StyleScopedClasses['mode-button']} */ ;
/** @type {__VLS_StyleScopedClasses['active']} */ ;
if (__VLS_ctx.mode === 'record') {
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "panel" },
    });
    /** @type {__VLS_StyleScopedClasses['panel']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "section-heading" },
    });
    /** @type {__VLS_StyleScopedClasses['section-heading']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h1, __VLS_intrinsics.h1)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        ...{ onClick: (__VLS_ctx.loadMySakes) },
        type: "button",
        ...{ class: "text-button" },
        disabled: (__VLS_ctx.isLoadingMySakes),
    });
    /** @type {__VLS_StyleScopedClasses['text-button']} */ ;
    if (__VLS_ctx.mySakes.length > 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "list-controls" },
        });
        /** @type {__VLS_StyleScopedClasses['list-controls']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "search-control" },
        });
        /** @type {__VLS_StyleScopedClasses['search-control']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "search",
            placeholder: "銘柄名・酒蔵名・メモ",
        });
        (__VLS_ctx.mySakeSearchQuery);
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "sort-control" },
        });
        /** @type {__VLS_StyleScopedClasses['sort-control']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.select, __VLS_intrinsics.select)({
            value: (__VLS_ctx.mySakeSortOption),
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "lastDrankAtDesc",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "lastDrankAtAsc",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "ratingDesc",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.option, __VLS_intrinsics.option)({
            value: "sakeNameAsc",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "filter-controls" },
            'aria-label': "絞り込み",
        });
        /** @type {__VLS_StyleScopedClasses['filter-controls']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "checkbox",
        });
        (__VLS_ctx.filterFavoritesOnly);
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "checkbox",
        });
        (__VLS_ctx.filterWithImageOnly);
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "checkbox",
        });
        (__VLS_ctx.filterWithFlavorOnly);
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({});
    }
    if (__VLS_ctx.isLoadingMySakes) {
        const __VLS_0 = LoadingState;
        // @ts-ignore
        const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new __VLS_0({
            message: "今まで飲んだお酒を読み込み中...",
        }));
        const __VLS_2 = __VLS_1({
            message: "今まで飲んだお酒を読み込み中...",
        }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    }
    if (__VLS_ctx.noticeMessage) {
        const __VLS_5 = ErrorMessage;
        // @ts-ignore
        const __VLS_6 = __VLS_asFunctionalComponent1(__VLS_5, new __VLS_5({
            ...{ 'onRetry': {} },
            message: (__VLS_ctx.noticeMessage),
            retryable: true,
        }));
        const __VLS_7 = __VLS_6({
            ...{ 'onRetry': {} },
            message: (__VLS_ctx.noticeMessage),
            retryable: true,
        }, ...__VLS_functionalComponentArgsRest(__VLS_6));
        let __VLS_10;
        const __VLS_11 = {
            /** @type {typeof __VLS_10.retry} */
            onRetry: (__VLS_ctx.loadMySakes),
        };
        var __VLS_8;
        var __VLS_9;
    }
    if (!__VLS_ctx.isLoadingMySakes && __VLS_ctx.mySakes.length === 0) {
        const __VLS_12 = EmptyState;
        // @ts-ignore
        const __VLS_13 = __VLS_asFunctionalComponent1(__VLS_12, new __VLS_12({
            title: "まだ飲んだお酒がありません。",
            message: "最初の一杯を記録してみましょう。",
            actionLabel: "新規記録",
            actionTo: "/drinks/new",
        }));
        const __VLS_14 = __VLS_13({
            title: "まだ飲んだお酒がありません。",
            message: "最初の一杯を記録してみましょう。",
            actionLabel: "新規記録",
            actionTo: "/drinks/new",
        }, ...__VLS_functionalComponentArgsRest(__VLS_13));
    }
    if (!__VLS_ctx.isLoadingMySakes && __VLS_ctx.mySakes.length > 0 && __VLS_ctx.filteredMySakes.length === 0) {
        const __VLS_17 = EmptyState;
        // @ts-ignore
        const __VLS_18 = __VLS_asFunctionalComponent1(__VLS_17, new __VLS_17({
            title: "条件に一致するお酒がありません。",
            message: "検索キーワードやフィルタを変えてみてください。",
        }));
        const __VLS_19 = __VLS_18({
            title: "条件に一致するお酒がありません。",
            message: "検索キーワードやフィルタを変えてみてください。",
        }, ...__VLS_functionalComponentArgsRest(__VLS_18));
    }
    if (__VLS_ctx.filteredMySakes.length > 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "card-grid" },
        });
        /** @type {__VLS_StyleScopedClasses['card-grid']} */ ;
        for (const [sake] of __VLS_vFor((__VLS_ctx.filteredMySakes))) {
            const __VLS_22 = SakeCard;
            // @ts-ignore
            const __VLS_23 = __VLS_asFunctionalComponent1(__VLS_22, new __VLS_22({
                ...{ 'onFavoriteChanged': {} },
                key: (sake.sakeId),
                item: (sake),
            }));
            const __VLS_24 = __VLS_23({
                ...{ 'onFavoriteChanged': {} },
                key: (sake.sakeId),
                item: (sake),
            }, ...__VLS_functionalComponentArgsRest(__VLS_23));
            let __VLS_27;
            const __VLS_28 = {
                /** @type {typeof __VLS_27.favoriteChanged} */
                onFavoriteChanged: (__VLS_ctx.loadMySakes),
            };
            var __VLS_25;
            var __VLS_26;
            // @ts-ignore
            [mode, mode, loadMySakes, loadMySakes, loadMySakes, isLoadingMySakes, isLoadingMySakes, isLoadingMySakes, isLoadingMySakes, mySakes, mySakes, mySakes, mySakeSearchQuery, mySakeSortOption, filterFavoritesOnly, filterWithImageOnly, filterWithFlavorOnly, noticeMessage, noticeMessage, filteredMySakes, filteredMySakes, filteredMySakes,];
        }
    }
    let __VLS_29;
    /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
    RouterLink;
    // @ts-ignore
    const __VLS_30 = __VLS_asFunctionalComponent1(__VLS_29, new __VLS_29({
        ...{ class: "secondary-action" },
        to: "/drinks/new",
    }));
    const __VLS_31 = __VLS_30({
        ...{ class: "secondary-action" },
        to: "/drinks/new",
    }, ...__VLS_functionalComponentArgsRest(__VLS_30));
    /** @type {__VLS_StyleScopedClasses['secondary-action']} */ ;
    const { default: __VLS_34 } = __VLS_32.slots;
    // @ts-ignore
    [];
    var __VLS_32;
}
else {
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "panel search-panel" },
    });
    /** @type {__VLS_StyleScopedClasses['panel']} */ ;
    /** @type {__VLS_StyleScopedClasses['search-panel']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "search-block" },
    });
    /** @type {__VLS_StyleScopedClasses['search-block']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.h1, __VLS_intrinsics.h1)({});
    __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
        ...{ onSubmit: (__VLS_ctx.submitSearch) },
        ...{ class: "search-form" },
    });
    /** @type {__VLS_StyleScopedClasses['search-form']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
        type: "search",
        placeholder: "銘柄名で検索",
        'aria-label': "銘柄名で検索",
    });
    (__VLS_ctx.searchQuery);
    __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
        type: "submit",
        disabled: (__VLS_ctx.isSearching),
    });
    if (__VLS_ctx.searchNoticeMessage) {
        const __VLS_35 = ErrorMessage;
        // @ts-ignore
        const __VLS_36 = __VLS_asFunctionalComponent1(__VLS_35, new __VLS_35({
            message: (__VLS_ctx.searchNoticeMessage),
        }));
        const __VLS_37 = __VLS_36({
            message: (__VLS_ctx.searchNoticeMessage),
        }, ...__VLS_functionalComponentArgsRest(__VLS_36));
    }
    if (__VLS_ctx.searchResults.length > 0) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "result-strip" },
        });
        /** @type {__VLS_StyleScopedClasses['result-strip']} */ ;
        for (const [result] of __VLS_vFor((__VLS_ctx.searchResults.slice(0, 6)))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
                ...{ onClick: (...[$event]) => {
                        if (!!(__VLS_ctx.mode === 'record'))
                            return;
                        if (!(__VLS_ctx.searchResults.length > 0))
                            return;
                        __VLS_ctx.selectSake(result);
                        // @ts-ignore
                        [submitSearch, searchQuery, isSearching, searchNoticeMessage, searchNoticeMessage, searchResults, searchResults, selectSake,];
                    } },
                key: (result.sakeId),
                type: "button",
                ...{ class: "result-card" },
            });
            /** @type {__VLS_StyleScopedClasses['result-card']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "sake-name" },
            });
            /** @type {__VLS_StyleScopedClasses['sake-name']} */ ;
            (result.name);
            __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                ...{ class: "sub-text" },
            });
            /** @type {__VLS_StyleScopedClasses['sub-text']} */ ;
            (result.sakeId);
            // @ts-ignore
            [];
        }
    }
    else if (__VLS_ctx.isSearching) {
        const __VLS_40 = LoadingState;
        // @ts-ignore
        const __VLS_41 = __VLS_asFunctionalComponent1(__VLS_40, new __VLS_40({
            message: "銘柄を検索中...",
        }));
        const __VLS_42 = __VLS_41({
            message: "銘柄を検索中...",
        }, ...__VLS_functionalComponentArgsRest(__VLS_41));
    }
    if (__VLS_ctx.selectedSake) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
            ...{ class: "recommendation-block" },
        });
        /** @type {__VLS_StyleScopedClasses['recommendation-block']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "selected-sake-block" },
        });
        /** @type {__VLS_StyleScopedClasses['selected-sake-block']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "section-heading" },
        });
        /** @type {__VLS_StyleScopedClasses['section-heading']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "status" },
        });
        /** @type {__VLS_StyleScopedClasses['status']} */ ;
        let __VLS_45;
        /** @ts-ignore @type { | typeof __VLS_components.RouterLink | typeof __VLS_components.RouterLink} */
        RouterLink;
        // @ts-ignore
        const __VLS_46 = __VLS_asFunctionalComponent1(__VLS_45, new __VLS_45({
            ...{ class: "secondary-action compact" },
            to: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.selectedSake.sakeId)}`),
        }));
        const __VLS_47 = __VLS_46({
            ...{ class: "secondary-action compact" },
            to: (`/drinks/new?sakeId=${encodeURIComponent(__VLS_ctx.selectedSake.sakeId)}`),
        }, ...__VLS_functionalComponentArgsRest(__VLS_46));
        /** @type {__VLS_StyleScopedClasses['secondary-action']} */ ;
        /** @type {__VLS_StyleScopedClasses['compact']} */ ;
        const { default: __VLS_50 } = __VLS_48.slots;
        // @ts-ignore
        [isSearching, selectedSake, selectedSake,];
        var __VLS_48;
        if (__VLS_ctx.selectedSakeCard) {
            const __VLS_51 = SakeCard;
            // @ts-ignore
            const __VLS_52 = __VLS_asFunctionalComponent1(__VLS_51, new __VLS_51({
                item: (__VLS_ctx.selectedSakeCard),
                to: (`/sakes/${encodeURIComponent(__VLS_ctx.selectedSake.sakeId)}`),
                hideFavorite: true,
                hideRating: true,
            }));
            const __VLS_53 = __VLS_52({
                item: (__VLS_ctx.selectedSakeCard),
                to: (`/sakes/${encodeURIComponent(__VLS_ctx.selectedSake.sakeId)}`),
                hideFavorite: true,
                hideRating: true,
            }, ...__VLS_functionalComponentArgsRest(__VLS_52));
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.h2, __VLS_intrinsics.h2)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "status" },
        });
        /** @type {__VLS_StyleScopedClasses['status']} */ ;
        (__VLS_ctx.selectedSake.name);
        if (__VLS_ctx.isLoadingRecommendations) {
            const __VLS_56 = LoadingState;
            // @ts-ignore
            const __VLS_57 = __VLS_asFunctionalComponent1(__VLS_56, new __VLS_56({
                message: "近い風味の日本酒を読み込み中...",
            }));
            const __VLS_58 = __VLS_57({
                message: "近い風味の日本酒を読み込み中...",
            }, ...__VLS_functionalComponentArgsRest(__VLS_57));
        }
        else {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "card-grid" },
            });
            /** @type {__VLS_StyleScopedClasses['card-grid']} */ ;
            for (const [sake] of __VLS_vFor((__VLS_ctx.recommendationCards))) {
                const __VLS_61 = SakeCard;
                // @ts-ignore
                const __VLS_62 = __VLS_asFunctionalComponent1(__VLS_61, new __VLS_61({
                    ...{ 'onFavoriteChanged': {} },
                    key: (sake.sakeId),
                    item: (sake),
                    to: (`/sakes/${encodeURIComponent(sake.sakeId)}`),
                    hideFavorite: true,
                    hideRating: true,
                }));
                const __VLS_63 = __VLS_62({
                    ...{ 'onFavoriteChanged': {} },
                    key: (sake.sakeId),
                    item: (sake),
                    to: (`/sakes/${encodeURIComponent(sake.sakeId)}`),
                    hideFavorite: true,
                    hideRating: true,
                }, ...__VLS_functionalComponentArgsRest(__VLS_62));
                let __VLS_66;
                const __VLS_67 = {
                    /** @type {typeof __VLS_66.favoriteChanged} */
                    onFavoriteChanged: (__VLS_ctx.loadMySakes),
                };
                var __VLS_64;
                var __VLS_65;
                // @ts-ignore
                [loadMySakes, selectedSake, selectedSake, selectedSakeCard, selectedSakeCard, isLoadingRecommendations, recommendationCards,];
            }
        }
    }
}
// @ts-ignore
[];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};

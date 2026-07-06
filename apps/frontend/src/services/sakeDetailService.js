import { ApiClientError } from "../api/client";
import { getMySakeDetail as fetchMySakeDetail, getSakeDetail, } from "../api/sakeApi";
export async function getMySakeDetail(sakeId) {
    try {
        return await fetchMySakeDetail(sakeId);
    }
    catch (error) {
        console.error(error);
        if (error instanceof ApiClientError && error.status === 404) {
            return getCatalogSakeDetail(sakeId);
        }
        return import.meta.env.DEV ? getSampleSakeDetail(sakeId) : undefined;
    }
}
async function getCatalogSakeDetail(sakeId) {
    const detail = await getSakeDetail(sakeId);
    return {
        sakeId: detail.sakeId,
        sakeName: detail.name,
        breweryName: detail.breweryName,
        flavor: detail.flavor,
        isFavorite: false,
        drinkCount: 0,
        records: [],
    };
}
function getSampleSakeDetail(sakeId) {
    const samples = [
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
            isFavorite: true,
            drinkCount: 3,
            latestRating: 4.5,
            latestMemo: "フルーティーで飲みやすい。バランスが良い。",
            latestImageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=640&q=80",
            lastDrankAt: "2026-06-18",
            isSample: true,
            records: [
                {
                    actionKey: "DRINK#2026-06-18T12:00:00.000Z",
                    imageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=640&q=80",
                    rating: 4.5,
                    memo: "フルーティーで飲みやすい。バランスが良い。",
                    drankAt: "2026-06-18",
                    createdAt: "2026-06-18T12:00:00.000Z",
                },
                {
                    actionKey: "DRINK#2026-05-03T12:00:00.000Z",
                    rating: 5,
                    memo: "香りが華やかで、食前にも合わせやすかった。",
                    drankAt: "2026-05-03",
                    createdAt: "2026-05-03T12:00:00.000Z",
                },
                {
                    actionKey: "DRINK#2026-03-21T12:00:00.000Z",
                    rating: 4,
                    memo: "軽快さがあって飲み疲れしない。",
                    drankAt: "2026-03-21",
                    createdAt: "2026-03-21T12:00:00.000Z",
                },
            ],
        },
        {
            sakeId: "manual#kuradashi",
            sakeName: "蔵出し直汲み 純米生原酒",
            breweryName: "○○酒造",
            isFavorite: true,
            drinkCount: 1,
            latestRating: 4,
            latestMemo: "さけのわ未登録。開けたてのガス感がよかった。",
            latestImageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=640&q=80",
            lastDrankAt: "2026-05-30",
            isSample: true,
            records: [
                {
                    actionKey: "DRINK#2026-05-30T12:00:00.000Z",
                    imageUrl: "https://images.unsplash.com/photo-1612878010854-1250dfc5000a?auto=format&fit=crop&w=640&q=80",
                    rating: 4,
                    memo: "さけのわ未登録。開けたてのガス感がよかった。",
                    drankAt: "2026-05-30",
                    createdAt: "2026-05-30T12:00:00.000Z",
                },
            ],
        },
        {
            sakeId: "manual#noimage",
            sakeName: "旅先で飲んだ地酒",
            breweryName: "小さな酒蔵",
            isFavorite: false,
            drinkCount: 1,
            latestMemo: "画像も風味データも無い手入力記録。",
            lastDrankAt: "2026-05-12",
            isSample: true,
            records: [
                {
                    actionKey: "DRINK#2026-05-12T12:00:00.000Z",
                    memo: "画像も風味データも無い手入力記録。",
                    drankAt: "2026-05-12",
                    createdAt: "2026-05-12T12:00:00.000Z",
                },
            ],
        },
    ];
    return samples.find((sample) => sample.sakeId === sakeId) ?? samples[0];
}

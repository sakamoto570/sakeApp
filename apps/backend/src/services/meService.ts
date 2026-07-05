import type {
  MySakeDetailResponse,
  MySakeItem,
  UserDrinkItem,
} from "@sake-app/shared";

import type { UserActionRepository } from "../repositories/userActionRepository";

export class MeService {
  constructor(private readonly userActionRepository: UserActionRepository) {}

  async listDrunkSakes(userId: string): Promise<MySakeItem[]> {
    const [drinks, favorites] = await Promise.all([
      this.userActionRepository.findDrinksByUserId(userId),
      this.userActionRepository.findFavoritesByUserId(userId),
    ]);

    const favoriteSakeIds = new Set(
      favorites.map((favorite) =>
        favorite.actionKey.replace(/^FAVORITE#/, ""),
      ),
    );
    const latestDrinksBySakeId = new Map<string, UserDrinkItem>();

    for (const drink of drinks) {
      const current = latestDrinksBySakeId.get(drink.sakeId);

      if (!current || drink.createdAt > current.createdAt) {
        latestDrinksBySakeId.set(drink.sakeId, drink);
      }
    }

    return Array.from(latestDrinksBySakeId.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((drink) => ({
        sakeId: drink.sakeId,
        sakeName: drink.sakeNameSnapshot,
        breweryName: drink.breweryNameSnapshot,
        flavor: drink.flavorSnapshot,
        imageUrl: drink.imageUrl,
        rating: drink.rating,
        memo: drink.memo,
        lastDrankAt: drink.drankAt,
        isFavorite: favoriteSakeIds.has(drink.sakeId),
      }));
  }

  async getDrunkSakeDetail(
    userId: string,
    sakeId: string,
  ): Promise<MySakeDetailResponse | undefined> {
    const [drinks, favorites] = await Promise.all([
      this.userActionRepository.findDrinksByUserId(userId),
      this.userActionRepository.findFavoritesByUserId(userId),
    ]);

    const matchedDrinks = drinks
      .filter((drink) => drink.actionType === "DRINK" && drink.sakeId === sakeId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const latestDrink = matchedDrinks[0];

    if (!latestDrink) {
      return undefined;
    }

    const isFavorite = favorites.some(
      (favorite) => favorite.actionKey === `FAVORITE#${sakeId}`,
    );

    return {
      sakeId,
      sakeName: latestDrink.sakeNameSnapshot,
      breweryName: latestDrink.breweryNameSnapshot,
      flavor: latestDrink.flavorSnapshot,
      isFavorite,
      drinkCount: matchedDrinks.length,
      latestRating: latestDrink.rating,
      latestMemo: latestDrink.memo,
      latestImageUrl: latestDrink.imageUrl,
      lastDrankAt: latestDrink.drankAt,
      records: matchedDrinks.map((drink) => ({
        actionKey: drink.actionKey,
        rating: drink.rating,
        memo: drink.memo,
        drankAt: drink.drankAt,
        imageUrl: drink.imageUrl,
        createdAt: drink.createdAt,
      })),
    };
  }
}

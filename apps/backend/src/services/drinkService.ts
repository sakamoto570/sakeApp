import type {
  CreateDrinkRequest,
  DrinkRecord,
  UpdateDrinkRequest,
  UserDrinkItem,
} from "@sake-app/shared";

import type { UserActionRepository } from "../repositories/userActionRepository";

export class DrinkService {
  constructor(private readonly userActionRepository: UserActionRepository) {}

  async createDrink(
    userId: string,
    request: CreateDrinkRequest,
  ): Promise<DrinkRecord> {
    const now = new Date().toISOString();
    const item: UserDrinkItem = {
      userId,
      actionKey: `DRINK#${now}`,
      actionType: "DRINK",
      sakeId: request.sakeId,
      sakeNameSnapshot: request.sakeNameSnapshot,
      breweryNameSnapshot: request.breweryNameSnapshot,
      flavorSnapshot: request.flavorSnapshot,
      imageUrl: request.imageUrl,
      rating: request.rating,
      memo: request.memo,
      drankAt: request.drankAt,
      createdAt: now,
      updatedAt: now,
    };

    await this.userActionRepository.putDrink(item);

    return item;
  }

  async deleteDrink(userId: string, actionKey: string): Promise<void> {
    if (!actionKey.startsWith("DRINK#")) {
      throw new Error("actionKey must start with DRINK#");
    }

    await this.userActionRepository.deleteDrink(userId, actionKey);
  }

  async updateDrink(
    userId: string,
    actionKey: string,
    request: UpdateDrinkRequest,
  ): Promise<DrinkRecord> {
    if (!actionKey.startsWith("DRINK#")) {
      throw new Error("actionKey must start with DRINK#");
    }

    return this.userActionRepository.updateDrink(userId, actionKey, {
      ...request,
      updatedAt: new Date().toISOString(),
    });
  }
}

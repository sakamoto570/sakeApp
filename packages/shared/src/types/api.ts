export type FlavorProfile = {
  fruity: number;
  mellow: number;
  rich: number;
  calm: number;
  dry: number;
  light: number;
};

export type SakeSearchResult = {
  sakeId: string;
  name: string;
  breweryName?: string;
};

export type SakeDetailResponse = {
  sakeId: string;
  name: string;
  breweryName?: string;
  flavor?: FlavorProfile;
};

export type SakeRecommendation = {
  sakeId: string;
  similarity: number;
  flavor: FlavorProfile;
  reason?: string;
};

export type CreateDrinkRequest = {
  sakeId: string;
  sakeNameSnapshot: string;
  breweryNameSnapshot?: string;
  flavorSnapshot?: FlavorProfile;
  imageUrl?: string;
  rating?: number;
  memo?: string;
  drankAt: string;
};

export type UpdateDrinkRequest = {
  rating?: number;
  memo?: string;
  drankAt?: string;
  imageUrl?: string;
};

export type MySakeItem = {
  sakeId: string;
  sakeName: string;
  breweryName?: string;
  flavor?: FlavorProfile;
  imageUrl?: string;
  rating?: number;
  memo?: string;
  isFavorite: boolean;
  lastDrankAt: string;
};

export type MySakeDetailRecord = {
  actionKey: string;
  rating?: number;
  memo?: string;
  drankAt: string;
  imageUrl?: string;
  createdAt: string;
};

export type MySakeDetailResponse = {
  sakeId: string;
  sakeName: string;
  breweryName?: string;
  flavor?: FlavorProfile;
  isFavorite: boolean;
  drinkCount: number;
  latestRating?: number;
  latestMemo?: string;
  latestImageUrl?: string;
  lastDrankAt?: string;
  records: MySakeDetailRecord[];
};

export type CreateImageUploadUrlRequest = {
  fileName: string;
  contentType: string;
};

export type CreateImageUploadUrlResponse = {
  uploadUrl: string;
  imageUrl: string;
};

export type CreateImageViewUrlRequest = {
  imageKey: string;
};

export type CreateImageViewUrlResponse = {
  viewUrl: string;
};

export type CreateFavoriteRequest = {
  sakeId: string;
  sakeNameSnapshot: string;
  breweryNameSnapshot?: string;
  flavorSnapshot?: FlavorProfile;
  imageUrl?: string;
};

export type FavoriteItem = {
  sakeId: string;
  sakeName: string;
  breweryName?: string;
  flavor?: FlavorProfile;
  isFavorite: true;
  createdAt: string;
};

export type ErrorResponse = {
  message: string;
  code?: string;
};

import type { SakeSearchResult } from "@sake-app/shared";

import { fetchBrands, fetchBreweries } from "../clients/sakenowaClient";

export class SakeSearchService {
  constructor(
    private readonly brandsClient: () => Promise<
      Awaited<ReturnType<typeof fetchBrands>>
    > = fetchBrands,
    private readonly breweriesClient: () => Promise<
      Awaited<ReturnType<typeof fetchBreweries>>
    > = fetchBreweries,
  ) {}

  async search(keyword: string): Promise<SakeSearchResult[]> {
    const normalizedKeyword = keyword.trim().toLocaleLowerCase();
    const [brands, breweries] = await Promise.all([
      this.brandsClient(),
      this.breweriesClient(),
    ]);
    const breweryNameById = new Map(
      breweries.map((brewery) => [brewery.id, brewery.name]),
    );

    return brands
      .filter((brand) =>
        brand.name.toLocaleLowerCase().includes(normalizedKeyword),
      )
      .slice(0, 20)
      .map((brand) => ({
        sakeId: String(brand.id),
        name: brand.name,
        breweryName: breweryNameById.get(brand.breweryId),
      }));
  }
}

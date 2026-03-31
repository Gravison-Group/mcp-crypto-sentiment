/**
 * Tool: get_market_overview
 * Returns a high-level overview of the entire crypto market
 * Data source: CoinGecko /global endpoint
 */

import { z } from "zod";
import { fetchGlobalData, fetchTopCoins } from "../data/coingecko.js";
import { MarketOverviewResult } from "../types.js";

export const marketOverviewInputSchema = z.object({
  include_top_coins: z
    .boolean()
    .optional()
    .default(true)
    .describe("Include top 3 coins by market cap with their 24h change"),
});

export type MarketOverviewInput = z.infer<typeof marketOverviewInputSchema>;

export async function getMarketOverview(input: MarketOverviewInput): Promise<MarketOverviewResult> {
  const globalData = await fetchGlobalData();

  const totalMarketCapUsd = globalData.total_market_cap["usd"] ?? 0;
  const totalVolumeUsd = globalData.total_volume["usd"] ?? 0;
  const btcDominance = globalData.market_cap_percentage["btc"] ?? 0;

  // Build top coins list from dominance percentages
  const topCoins: MarketOverviewResult["top_coins"] = [];

  if (input.include_top_coins) {
    // Fetch top 3 coins to get 24h price change data
    const topCoinData = await fetchTopCoins(3);

    // Get top 3 by dominance from global data
    const dominanceEntries = Object.entries(globalData.market_cap_percentage)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    for (const [symbol, share] of dominanceEntries) {
      const coinDetails = topCoinData.find(
        (c) => c.symbol.toLowerCase() === symbol.toLowerCase()
      );
      topCoins.push({
        symbol: symbol.toUpperCase(),
        market_cap_share_percent: Math.round(share * 100) / 100,
        price_change_24h: coinDetails
          ? Math.round((coinDetails.price_change_percentage_24h || 0) * 100) / 100
          : null,
      });
    }
  }

  return {
    total_market_cap_usd: totalMarketCapUsd,
    total_volume_24h_usd: totalVolumeUsd,
    btc_dominance_percent: Math.round(btcDominance * 100) / 100,
    market_cap_change_24h_percent:
      Math.round(globalData.market_cap_change_percentage_24h_usd * 100) / 100,
    active_cryptocurrencies: globalData.active_cryptocurrencies,
    markets: globalData.markets,
    top_coins: topCoins,
    analysis_timestamp: new Date().toISOString(),
    source: "https://api.coingecko.com/api/v3/global",
  };
}

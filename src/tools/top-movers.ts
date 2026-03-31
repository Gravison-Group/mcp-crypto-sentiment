/**
 * Tool: get_top_movers
 * Returns top sentiment movers in last 24h
 * Combines price action with trending status and volume data
 */

import { z } from "zod";
import { fetchTopCoins, fetchTrendingCoins } from "../data/coingecko.js";
import { TopMoversResult, SentimentMover } from "../types.js";

export const topMoversInputSchema = z.object({
  limit: z
    .number()
    .int()
    .positive()
    .max(20)
    .optional()
    .default(5)
    .describe("Number of top gainers and losers to return (each)"),
  min_market_cap_rank: z
    .number()
    .int()
    .positive()
    .optional()
    .default(1)
    .describe("Filter to coins with market cap rank >= this value"),
  max_market_cap_rank: z
    .number()
    .int()
    .positive()
    .optional()
    .default(200)
    .describe("Filter to coins with market cap rank <= this value (default: top 200)"),
  include_trending: z
    .boolean()
    .optional()
    .default(true)
    .describe("Include CoinGecko trending coins section"),
});

export type TopMoversInput = z.infer<typeof topMoversInputSchema>;

function getMomentum(priceChange: number, isTrending: boolean): SentimentMover["momentum"] {
  const boost = isTrending ? 5 : 0;
  const adjusted = priceChange + boost;
  if (adjusted >= 15) return "strong_bullish";
  if (adjusted >= 5) return "bullish";
  if (adjusted >= -5) return "neutral";
  if (adjusted >= -15) return "bearish";
  return "strong_bearish";
}

function momentumEmoji(momentum: SentimentMover["momentum"]): string {
  const map = {
    strong_bullish: "🚀",
    bullish: "📈",
    neutral: "➡️",
    bearish: "📉",
    strong_bearish: "💥",
  };
  return map[momentum];
}

function generateMoverSignal(
  coin: string,
  symbol: string,
  priceChange: number,
  momentum: SentimentMover["momentum"],
  isTrending: boolean
): string {
  const emoji = momentumEmoji(momentum);
  const direction = priceChange >= 0 ? "up" : "down";
  const pct = Math.abs(priceChange).toFixed(1);
  
  let signal = `${emoji} ${coin} (${symbol}) moved ${direction} ${pct}% in 24h.`;
  
  if (isTrending) {
    signal += " Currently trending on CoinGecko — high search interest.";
  }

  if (momentum === "strong_bullish") {
    signal += " Strong bullish momentum — watch for continuation or exhaustion.";
  } else if (momentum === "strong_bearish") {
    signal += " Strong bearish momentum — potential oversold bounce or continued selling.";
  }

  return signal;
}

export async function getTopMovers(input: TopMoversInput): Promise<TopMoversResult> {
  const coinsToFetch = Math.min(input.max_market_cap_rank + 10, 250);

  const [coinsResult, trendingResult] = await Promise.allSettled([
    fetchTopCoins(coinsToFetch),
    fetchTrendingCoins(),
  ]);

  if (coinsResult.status === "rejected") {
    throw new Error(`Failed to fetch coin data: ${coinsResult.reason}`);
  }

  const coins = coinsResult.value;
  const trending = trendingResult.status === "fulfilled" ? trendingResult.value : null;

  // Build trending coin ID set for fast lookup
  const trendingMap = new Map<string, number>(); // coinId -> trending rank
  if (trending) {
    trending.coins.forEach((entry, idx) => {
      trendingMap.set(entry.item.id, idx + 1);
    });
  }

  // Filter by rank range
  const filtered = coins.filter(
    (c) =>
      c.market_cap_rank >= input.min_market_cap_rank &&
      c.market_cap_rank <= input.max_market_cap_rank &&
      c.price_change_percentage_24h !== null &&
      c.price_change_percentage_24h !== undefined
  );

  // Sort by 24h price change
  const sorted = [...filtered].sort(
    (a, b) => (b.price_change_percentage_24h || 0) - (a.price_change_percentage_24h || 0)
  );

  const buildMover = (coin: (typeof sorted)[0]): SentimentMover => {
    const trendingRank = trendingMap.get(coin.id) ?? null;
    const isTrending = trendingRank !== null;
    const priceChange = Math.round((coin.price_change_percentage_24h || 0) * 100) / 100;
    const momentum = getMomentum(priceChange, isTrending);

    return {
      rank: coin.market_cap_rank,
      coin: coin.name,
      symbol: coin.symbol.toUpperCase(),
      price_change_24h: priceChange,
      volume_change_note: coin.total_volume > coin.market_cap * 0.3
        ? "High volume (>30% of market cap) — strong conviction move"
        : "Normal volume",
      market_cap_rank: coin.market_cap_rank,
      price_usd: coin.current_price,
      market_cap: coin.market_cap,
      trending_rank: trendingRank,
      momentum,
      signal: generateMoverSignal(
        coin.name,
        coin.symbol.toUpperCase(),
        priceChange,
        momentum,
        isTrending
      ),
    };
  };

  const gainers = sorted.slice(0, input.limit).map(buildMover);
  const losers = sorted.slice(-input.limit).reverse().map(buildMover);

  // Trending section
  const trendingSection: TopMoversResult["trending"] = [];
  if (input.include_trending && trending) {
    for (const entry of trending.coins.slice(0, 7)) {
      const { item } = entry;
      const priceChange24h = item.data?.price_change_percentage_24h?.usd ?? null;
      trendingSection.push({
        rank: item.score + 1,
        coin: item.name,
        symbol: item.symbol.toUpperCase(),
        trending_score: item.score,
        price_btc: item.price_btc,
        price_change_24h: priceChange24h !== null ? Math.round(priceChange24h * 100) / 100 : null,
      });
    }
  }

  // Build summary
  const topGainer = gainers[0];
  const topLoser = losers[0];
  let summary = `Top 24h movers out of ${filtered.length} tracked coins. `;
  if (topGainer) {
    summary += `Biggest gainer: ${topGainer.coin} (+${topGainer.price_change_24h}%). `;
  }
  if (topLoser) {
    summary += `Biggest loser: ${topLoser.coin} (${topLoser.price_change_24h}%). `;
  }
  if (trendingSection.length > 0) {
    summary += `Trending: ${trendingSection.map((t) => t.coin).join(", ")}.`;
  }

  return {
    gainers,
    losers,
    trending: trendingSection,
    summary,
    analysis_timestamp: new Date().toISOString(),
    sources: ["https://api.coingecko.com (market data + trending)"],
  };
}

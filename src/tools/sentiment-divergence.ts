/**
 * Tool: get_sentiment_divergence
 * Finds coins where price action diverges from social/community sentiment
 * 
 * Divergence signals:
 * - Bearish price + Bullish sentiment = potential buy signal (market oversold vs sentiment)
 * - Bullish price + Bearish sentiment = potential sell signal (market overbought vs sentiment)
 */

import { z } from "zod";
import { fetchTopCoins } from "../data/coingecko.js";
import { SentimentDivergenceResult, SentimentDivergenceItem, CoinGeckoMarketData } from "../types.js";

export const sentimentDivergenceInputSchema = z.object({
  min_market_cap_rank: z
    .number()
    .int()
    .positive()
    .optional()
    .default(1)
    .describe("Minimum market cap rank to include (1 = Bitcoin)"),
  max_market_cap_rank: z
    .number()
    .int()
    .positive()
    .optional()
    .default(100)
    .describe("Maximum market cap rank to include (default: top 100)"),
  min_divergence_threshold: z
    .number()
    .optional()
    .default(20)
    .describe("Minimum divergence score to include in results (0-100)"),
  limit: z
    .number()
    .int()
    .positive()
    .max(20)
    .optional()
    .default(10)
    .describe("Maximum number of divergence signals to return"),
});

export type SentimentDivergenceInput = z.infer<typeof sentimentDivergenceInputSchema>;

/**
 * Estimate a sentiment score (0-100) from CoinGecko community sentiment votes
 * Falls back to neutral (50) if not available
 */
function estimateSentimentScore(coin: CoinGeckoMarketData): number {
  if (
    coin.sentiment_votes_up_percentage !== null &&
    coin.sentiment_votes_up_percentage !== undefined
  ) {
    return Math.round(coin.sentiment_votes_up_percentage);
  }
  // No sentiment data — return neutral
  return 50;
}

/**
 * Classify sentiment score into label
 */
function classifySentiment(score: number): string {
  if (score >= 70) return "Very Bullish";
  if (score >= 55) return "Bullish";
  if (score >= 45) return "Neutral";
  if (score >= 30) return "Bearish";
  return "Very Bearish";
}

/**
 * Calculate divergence magnitude (0-100)
 * High = strong divergence between price direction and sentiment
 */
function calculateDivergence(
  priceChange24h: number,
  sentimentScore: number
): { magnitude: number; type: SentimentDivergenceItem["divergence_type"] | null } {
  // Normalize price change to a -50 to +50 scale (cap at ±50%)
  const normalizedPrice = Math.max(-50, Math.min(50, priceChange24h));
  // Convert price to 0-100 scale (50 = no change, 100 = +50%, 0 = -50%)
  const priceScore = normalizedPrice + 50;

  // Divergence = how far apart they are
  const rawDivergence = Math.abs(priceScore - sentimentScore);

  // Determine divergence type
  const bearishPrice = priceChange24h < -3; // Down >3%
  const bullishPrice = priceChange24h > 3;  // Up >3%
  const bullishSentiment = sentimentScore > 55;
  const bearishSentiment = sentimentScore < 45;

  let type: SentimentDivergenceItem["divergence_type"] | null = null;

  if (bearishPrice && bullishSentiment) {
    type = "bearish_price_bullish_sentiment";
  } else if (bullishPrice && bearishSentiment) {
    type = "bullish_price_bearish_sentiment";
  }

  return { magnitude: rawDivergence, type };
}

/**
 * Generate human-readable signal description
 */
function generateSignal(item: Omit<SentimentDivergenceItem, "signal">): string {
  if (item.divergence_type === "bearish_price_bullish_sentiment") {
    return `${item.coin} dropped ${Math.abs(item.price_change_24h).toFixed(1)}% in 24h but community sentiment is ${item.sentiment_label.toLowerCase()} (${item.sentiment_score}/100). Price weakness may not reflect true market conviction — potential oversold opportunity.`;
  } else {
    return `${item.coin} gained ${item.price_change_24h.toFixed(1)}% in 24h but community sentiment is ${item.sentiment_label.toLowerCase()} (${item.sentiment_score}/100). Price strength may be front-running fundamentals — watch for reversal.`;
  }
}

export async function getSentimentDivergence(
  input: SentimentDivergenceInput
): Promise<SentimentDivergenceResult> {
  const coinsToFetch = Math.min(input.max_market_cap_rank + 10, 250);
  
  const coins = await fetchTopCoins(coinsToFetch);

  // Filter by rank
  const filtered = coins.filter(
    (c) =>
      c.market_cap_rank >= input.min_market_cap_rank &&
      c.market_cap_rank <= input.max_market_cap_rank
  );

  const divergences: SentimentDivergenceItem[] = [];

  for (const coin of filtered) {
    if (coin.price_change_percentage_24h === null || coin.price_change_percentage_24h === undefined) {
      continue;
    }

    const sentimentScore = estimateSentimentScore(coin);
    const { magnitude, type } = calculateDivergence(coin.price_change_percentage_24h, sentimentScore);

    if (type === null || magnitude < input.min_divergence_threshold) {
      continue;
    }

    const sentimentLabel = classifySentiment(sentimentScore);
    const partial: Omit<SentimentDivergenceItem, "signal"> = {
      coin: coin.name,
      symbol: coin.symbol.toUpperCase(),
      rank: coin.market_cap_rank,
      price_change_24h: Math.round(coin.price_change_percentage_24h * 100) / 100,
      sentiment_score: sentimentScore,
      sentiment_label: sentimentLabel,
      divergence_type: type,
      divergence_magnitude: Math.round(magnitude),
      price_usd: coin.current_price,
      volume_24h: coin.total_volume,
    };

    divergences.push({
      ...partial,
      signal: generateSignal(partial),
    });
  }

  // Sort by divergence magnitude descending
  divergences.sort((a, b) => b.divergence_magnitude - a.divergence_magnitude);

  return {
    divergences: divergences.slice(0, input.limit),
    analysis_timestamp: new Date().toISOString(),
    coins_analyzed: filtered.length,
    methodology:
      "Compares 24h price change direction against CoinGecko community sentiment votes. " +
      "Divergence score = gap between price momentum (normalized) and sentiment score. " +
      "Min threshold applied to reduce noise.",
    sources: ["https://api.coingecko.com (market + community sentiment)"],
  };
}

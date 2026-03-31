// ============================================================
// Types for MCP Crypto Sentiment Server
// ============================================================

// --- Fear & Greed ---

export interface FearGreedDataPoint {
  value: string;
  value_classification: string;
  timestamp: string;
  time_until_update?: string;
}

export interface FearGreedAPIResponse {
  name: string;
  data: FearGreedDataPoint[];
  metadata: {
    error: string | null;
  };
}

export interface FearGreedResult {
  score: number;
  classification: string;
  label: string;
  description: string;
  historical: {
    yesterday: { score: number; classification: string } | null;
    last_week: { score: number; classification: string } | null;
    last_month: { score: number; classification: string } | null;
  };
  timestamp: string;
  source: string;
}

// --- CoinGecko ---

export interface CoinGeckoMarketData {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number;
  price_change_percentage_7d_in_currency?: number;
  market_cap: number;
  market_cap_rank: number;
  total_volume: number;
  sentiment_votes_up_percentage: number | null;
  sentiment_votes_down_percentage: number | null;
  image: string;
  last_updated: string;
}

export interface CoinGeckoTrendingCoin {
  id: string;
  coin_id: number;
  name: string;
  symbol: string;
  market_cap_rank: number;
  score: number;
  thumb: string;
  large: string;
  slug: string;
  price_btc: number;
  data?: {
    price: number;
    price_btc: string;
    price_change_percentage_24h: { usd: number };
    market_cap: string;
    market_cap_btc: string;
    total_volume: string;
    total_volume_btc: string;
    sparkline: string;
  };
}

export interface CoinGeckoTrendingResponse {
  coins: Array<{ item: CoinGeckoTrendingCoin }>;
  nfts: unknown[];
  categories: unknown[];
}

export interface CoinGeckoGlobalData {
  active_cryptocurrencies: number;
  upcoming_icos: number;
  ongoing_icos: number;
  ended_icos: number;
  markets: number;
  total_market_cap: Record<string, number>;
  total_volume: Record<string, number>;
  market_cap_percentage: Record<string, number>;
  market_cap_change_percentage_24h_usd: number;
  updated_at: number;
}

// --- Sentiment Divergence ---

export interface SentimentDivergenceItem {
  coin: string;
  symbol: string;
  rank: number;
  price_change_24h: number;
  sentiment_score: number;
  sentiment_label: string;
  divergence_type: "bearish_price_bullish_sentiment" | "bullish_price_bearish_sentiment";
  divergence_magnitude: number;
  price_usd: number;
  volume_24h: number;
  signal: string;
}

export interface SentimentDivergenceResult {
  divergences: SentimentDivergenceItem[];
  analysis_timestamp: string;
  coins_analyzed: number;
  methodology: string;
  sources: string[];
}

// --- Top Movers ---

export interface SentimentMover {
  rank: number;
  coin: string;
  symbol: string;
  price_change_24h: number;
  volume_change_note: string;
  market_cap_rank: number;
  price_usd: number;
  market_cap: number;
  trending_rank: number | null;
  momentum: "strong_bullish" | "bullish" | "neutral" | "bearish" | "strong_bearish";
  signal: string;
}

export interface TopMoversResult {
  gainers: SentimentMover[];
  losers: SentimentMover[];
  trending: Array<{
    rank: number;
    coin: string;
    symbol: string;
    trending_score: number;
    price_btc: number;
    price_change_24h: number | null;
  }>;
  summary: string;
  analysis_timestamp: string;
  sources: string[];
}

// --- Market Overview ---

export interface MarketOverviewTopCoin {
  symbol: string;
  market_cap_share_percent: number;
  price_change_24h: number | null;
}

export interface MarketOverviewResult {
  total_market_cap_usd: number;
  total_volume_24h_usd: number;
  btc_dominance_percent: number;
  market_cap_change_24h_percent: number;
  active_cryptocurrencies: number;
  markets: number;
  top_coins: MarketOverviewTopCoin[];
  analysis_timestamp: string;
  source: string;
}

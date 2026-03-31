/**
 * CoinGecko Free API client
 * Free tier, no API key required (rate limited to ~30 req/min)
 * Docs: https://docs.coingecko.com/reference/introduction
 */

import { CoinGeckoMarketData, CoinGeckoTrendingResponse, CoinGeckoGlobalData } from "../types.js";

const BASE_URL = "https://api.coingecko.com/api/v3";
const TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT || "10000", 10);

// Simple in-memory cache to respect rate limits
interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "Accept": "application/json",
        "User-Agent": "mcp-crypto-sentiment/1.0",
      },
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function cachedFetch<T>(url: string, ttlMs: number = 60_000): Promise<T> {
  const cached = cache.get(url);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data as T;
  }

  let lastError: Error = new Error("Unknown error");

  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) {
      // Exponential backoff: 1s, 2s, 4s
      const delayMs = Math.pow(2, attempt - 1) * 1000;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    const response = await fetchWithTimeout(url, TIMEOUT_MS);

    if (response.status === 429) {
      lastError = new Error(
        `CoinGecko rate limit hit (attempt ${attempt + 1}/4). Retrying with backoff.`
      );
      continue;
    }

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json() as T;
    cache.set(url, { data, expiresAt: Date.now() + ttlMs });
    return data;
  }

  throw new Error(
    `CoinGecko rate limit exceeded after 4 attempts. ${lastError.message}`
  );
}

/**
 * Fetch top coins by market cap with sentiment data
 * @param limit Number of coins (max 250 on free tier)
 */
export async function fetchTopCoins(limit: number = 50): Promise<CoinGeckoMarketData[]> {
  const url = `${BASE_URL}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${limit}&page=1&sparkline=false&price_change_percentage=24h,7d`;
  return cachedFetch<CoinGeckoMarketData[]>(url, 120_000); // 2 min cache
}

/**
 * Fetch trending coins (search trending, updated every 10 min by CoinGecko)
 */
export async function fetchTrendingCoins(): Promise<CoinGeckoTrendingResponse> {
  const url = `${BASE_URL}/search/trending`;
  return cachedFetch<CoinGeckoTrendingResponse>(url, 300_000); // 5 min cache
}

/**
 * Fetch global market data
 */
export async function fetchGlobalData(): Promise<CoinGeckoGlobalData> {
  const url = `${BASE_URL}/global`;
  const response = await cachedFetch<{ data: CoinGeckoGlobalData }>(url, 300_000);
  return response.data;
}

/**
 * Alternative.me Fear & Greed Index API client
 * Free API, no key required
 * Docs: https://alternative.me/crypto/fear-and-greed-index/
 */

import { FearGreedAPIResponse, FearGreedDataPoint } from "../types.js";

const BASE_URL = "https://api.alternative.me/fng/";
const TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT || "10000", 10);

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch fear & greed data for the last N days
 * @param limit Number of data points (1 = current, up to 30 free)
 */
export async function fetchFearGreedData(limit: number = 4): Promise<FearGreedAPIResponse> {
  const url = `${BASE_URL}?limit=${limit}&format=json`;
  
  const response = await fetchWithTimeout(url, TIMEOUT_MS);
  
  if (!response.ok) {
    throw new Error(`Alternative.me API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json() as FearGreedAPIResponse;

  if (data.metadata?.error) {
    throw new Error(`Alternative.me API returned error: ${data.metadata.error}`);
  }

  return data;
}

/**
 * Get classification label with emoji
 */
export function getClassificationEmoji(classification: string): string {
  const map: Record<string, string> = {
    "Extreme Fear": "😱",
    "Fear": "😨",
    "Neutral": "😐",
    "Greed": "🤑",
    "Extreme Greed": "🚀",
  };
  return map[classification] || "❓";
}

/**
 * Get description for the current fear/greed level
 */
export function getDescription(score: number, classification: string): string {
  if (score <= 20) {
    return "Extreme Fear — market participants are very worried. Historically a buying opportunity.";
  } else if (score <= 40) {
    return "Fear — bearish sentiment dominates. Market may be oversold.";
  } else if (score <= 60) {
    return "Neutral — balanced sentiment. No strong directional bias.";
  } else if (score <= 80) {
    return "Greed — bullish momentum. Watch for overextension.";
  } else {
    return "Extreme Greed — market euphoria. Historically a caution signal.";
  }
}

/**
 * Parse a data point from the API response
 */
export function parseDataPoint(point: FearGreedDataPoint): { score: number; classification: string } {
  return {
    score: parseInt(point.value, 10),
    classification: point.value_classification,
  };
}

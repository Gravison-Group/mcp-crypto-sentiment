/**
 * Tool: get_fear_greed_score
 * Returns the current crypto Fear & Greed Index with historical context
 */

import { z } from "zod";
import {
  fetchFearGreedData,
  getClassificationEmoji,
  getDescription,
  parseDataPoint,
} from "../data/alternative-me.js";
import { FearGreedResult } from "../types.js";

export const fearGreedInputSchema = z.object({
  include_history: z
    .boolean()
    .optional()
    .default(true)
    .describe("Include yesterday, last week, and last month historical data"),
});

export type FearGreedInput = z.infer<typeof fearGreedInputSchema>;

export async function getFearGreedScore(input: FearGreedInput): Promise<FearGreedResult> {
  const limit = input.include_history ? 32 : 1;
  
  const apiData = await fetchFearGreedData(limit);

  if (!apiData.data || apiData.data.length === 0) {
    throw new Error("No data returned from Fear & Greed API");
  }

  const current = parseDataPoint(apiData.data[0]);
  
  // Historical snapshots (data[0] = today, data[1] = yesterday, ~data[7] = week ago, ~data[30] = month ago)
  const yesterday = apiData.data[1] ? parseDataPoint(apiData.data[1]) : null;
  const lastWeek = apiData.data[7] ? parseDataPoint(apiData.data[7]) : null;
  const lastMonth = apiData.data[30] ? parseDataPoint(apiData.data[30]) : null;

  const emoji = getClassificationEmoji(current.classification);

  const result: FearGreedResult = {
    score: current.score,
    classification: current.classification,
    label: `${emoji} ${current.classification}`,
    description: getDescription(current.score, current.classification),
    historical: {
      yesterday: yesterday,
      last_week: lastWeek,
      last_month: lastMonth,
    },
    timestamp: new Date(parseInt(apiData.data[0].timestamp, 10) * 1000).toISOString(),
    source: "https://alternative.me/crypto/fear-and-greed-index/",
  };

  return result;
}

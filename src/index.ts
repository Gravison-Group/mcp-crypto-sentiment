/**
 * MCP Crypto Sentiment Server
 * 
 * Supports two transports:
 *   - stdio (default) — for local testing / Claude Desktop
 *   - http (streamable HTTP) — for deployment + xpay.sh monetization
 * 
 * Set MCP_TRANSPORT=http to enable HTTP mode
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import express, { Request, Response } from "express";
import { randomUUID } from "crypto";

import { fearGreedInputSchema, getFearGreedScore } from "./tools/fear-greed.js";
import { sentimentDivergenceInputSchema, getSentimentDivergence } from "./tools/sentiment-divergence.js";
import { topMoversInputSchema, getTopMovers } from "./tools/top-movers.js";
import { marketOverviewInputSchema, getMarketOverview } from "./tools/market-overview.js";

// ─── Server Setup ───────────────────────────────────────────────────────────

const server = new McpServer({
  name: "mcp-crypto-sentiment",
  version: "1.0.0",
});

// ─── Tool: get_fear_greed_score ──────────────────────────────────────────────

server.tool(
  "get_fear_greed_score",
  "Returns the current Crypto Fear & Greed Index score (0-100) with classification, description, and historical comparison (yesterday, last week, last month). Use this to gauge overall market sentiment before making trading decisions.",
  fearGreedInputSchema.shape,
  async (input) => {
    try {
      const parsed = fearGreedInputSchema.parse(input);
      const result = await getFearGreedScore(parsed);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// ─── Tool: get_sentiment_divergence ─────────────────────────────────────────

server.tool(
  "get_sentiment_divergence",
  "Finds cryptocurrency coins where price action diverges from community sentiment. Identifies two signal types: (1) bearish_price_bullish_sentiment — price dropped but sentiment is positive (potential oversold opportunity), (2) bullish_price_bearish_sentiment — price pumped but sentiment is negative (potential reversal risk). Returns ranked list with divergence magnitude scores.",
  sentimentDivergenceInputSchema.shape,
  async (input) => {
    try {
      const parsed = sentimentDivergenceInputSchema.parse(input);
      const result = await getSentimentDivergence(parsed);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// ─── Tool: get_top_movers ────────────────────────────────────────────────────

server.tool(
  "get_top_movers",
  "Returns the top cryptocurrency gainers and losers by price change in the last 24 hours, with trending data overlay. Each coin includes a momentum classification (strong_bullish/bullish/neutral/bearish/strong_bearish) and human-readable signal. Also includes CoinGecko trending coins.",
  topMoversInputSchema.shape,
  async (input) => {
    try {
      const parsed = topMoversInputSchema.parse(input);
      const result = await getTopMovers(parsed);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// ─── Tool: get_market_overview ───────────────────────────────────────────────

server.tool(
  "get_market_overview",
  "Returns a high-level overview of the entire crypto market: total market cap, BTC dominance, 24h volume, market cap change %, active cryptocurrency count, number of markets, and top 3 coins by market cap with their 24h price change.",
  marketOverviewInputSchema.shape,
  async (input) => {
    try {
      const parsed = marketOverviewInputSchema.parse(input);
      const result = await getMarketOverview(parsed);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${message}` }],
        isError: true,
      };
    }
  }
);

// ─── Transport ───────────────────────────────────────────────────────────────

const transport = process.env.MCP_TRANSPORT || "stdio";

async function startStdio() {
  const t = new StdioServerTransport();
  await server.connect(t);
  console.error("[mcp-crypto-sentiment] Running on stdio transport");
}

async function startHttp() {
  const app = express();
  app.use(express.json());

  // CORS middleware — allow browsers and external clients
  app.use((_req: Request, res: Response, next: () => void) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");
    next();
  });

  // Handle CORS preflight
  app.options("*", (_req: Request, res: Response) => {
    res.sendStatus(204);
  });

  const port = parseInt(process.env.PORT || "3000", 10);
  const host = process.env.HOST || "0.0.0.0";

  // Map of session ID → transport (for stateful sessions)
  const transports = new Map<string, StreamableHTTPServerTransport>();

  // Health check
  app.get("/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      server: "mcp-crypto-sentiment",
      version: "1.0.0",
      transport: "streamable-http",
      tools: [
        "get_fear_greed_score",
        "get_sentiment_divergence",
        "get_top_movers",
        "get_market_overview",
      ],
    });
  });

  // MCP endpoint — Streamable HTTP
  app.post("/mcp", async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;

    let t: StreamableHTTPServerTransport;

    if (sessionId && transports.has(sessionId)) {
      // Reuse existing session
      t = transports.get(sessionId)!;
    } else if (!sessionId && isInitializeRequest(req.body)) {
      // New session — create transport
      const newSessionId = randomUUID();
      t = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => newSessionId,
        onsessioninitialized: (sid) => {
          transports.set(sid, t);
        },
      });

      t.onclose = () => {
        transports.delete(newSessionId);
      };

      await server.connect(t);
    } else {
      res.status(400).json({ error: "Invalid request: missing session ID or not an initialize request" });
      return;
    }

    await t.handleRequest(req, res, req.body);
  });

  // Handle GET (for SSE streams) and DELETE (session cleanup)
  app.get("/mcp", async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId || !transports.has(sessionId)) {
      res.status(404).json({ error: "Session not found" });
      return;
    }
    const t = transports.get(sessionId)!;
    await t.handleRequest(req, res);
  });

  app.delete("/mcp", async (req: Request, res: Response) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (sessionId && transports.has(sessionId)) {
      const t = transports.get(sessionId)!;
      await t.handleRequest(req, res);
      transports.delete(sessionId);
    } else {
      res.status(404).json({ error: "Session not found" });
    }
  });

  app.listen(port, host, () => {
    console.error(`[mcp-crypto-sentiment] HTTP transport listening on http://${host}:${port}/mcp`);
    console.error(`[mcp-crypto-sentiment] Health check: http://${host}:${port}/health`);
  });
}

// ─── Start ───────────────────────────────────────────────────────────────────

if (transport === "http") {
  startHttp().catch((err) => {
    console.error("Failed to start HTTP server:", err);
    process.exit(1);
  });
} else {
  startStdio().catch((err) => {
    console.error("Failed to start stdio server:", err);
    process.exit(1);
  });
}

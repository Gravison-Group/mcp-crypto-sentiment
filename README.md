# mcp-crypto-sentiment

A [Model Context Protocol (MCP)](https://modelcontextprotocol.io) server that gives AI assistants real-time crypto market sentiment analysis. No API keys required — built entirely on free public data sources.

## Tools

| Tool | Description |
|------|-------------|
| `get_fear_greed_score` | Current Crypto Fear & Greed Index (0–100) with historical context |
| `get_sentiment_divergence` | Finds coins where price diverges from community sentiment (buy/sell signals) |
| `get_top_movers` | Top gainers and losers with trending data overlay and momentum classification |
| `get_market_overview` | Total market cap, BTC dominance, 24h volume, active coins, and top 3 coins snapshot |

## Data Sources

All free — no API keys required.

- **[Alternative.me](https://alternative.me/crypto/fear-and-greed-index/)** — Fear & Greed Index
- **[CoinGecko](https://www.coingecko.com/)** — Market data, trending coins, community sentiment, global stats

## Installation

```bash
git clone https://github.com/gravisongroup/mcp-crypto-sentiment.git
cd mcp-crypto-sentiment
npm install
npm run build
```

## Usage

### Claude Desktop (stdio)

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "crypto-sentiment": {
      "command": "node",
      "args": ["/path/to/mcp-crypto-sentiment/dist/index.js"]
    }
  }
}
```

Then restart Claude Desktop. You'll have access to all 4 tools.

### Other MCP Clients (stdio)

Any MCP-compatible client can connect via stdio:

```bash
node dist/index.js
```

### HTTP Server (for deployment / monetization)

Run as an HTTP server using [Streamable HTTP transport](https://spec.modelcontextprotocol.io/specification/basic/transports/):

```bash
MCP_TRANSPORT=http node dist/index.js
# → Listening on http://0.0.0.0:3000/mcp
# → Health check: http://0.0.0.0:3000/health
```

Or use the npm script:

```bash
npm run start:http
```

## Deploying to Railway

1. Push this repo to GitHub
2. Create a new project on [Railway](https://railway.app) and connect your repo
3. Set environment variables:
   - `MCP_TRANSPORT=http`
   - `PORT` is set automatically by Railway
4. Deploy — your MCP endpoint will be at `https://your-app.up.railway.app/mcp`

## Monetizing via xpay.sh

1. Deploy your server (Railway, Render, Fly.io, etc.)
2. Register your MCP server URL at [xpay.sh](https://xpay.sh)
3. Set per-tool pricing — suggested rates:
   - `get_fear_greed_score` → $0.01/call
   - `get_sentiment_divergence` → $0.03/call
   - `get_top_movers` → $0.05/call
   - `get_market_overview` → $0.01/call
4. Share your proxy URL — every tool call earns USDC on Base

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MCP_TRANSPORT` | `stdio` | Transport mode: `stdio` or `http` |
| `PORT` | `3000` | HTTP port (http mode only) |
| `HOST` | `0.0.0.0` | HTTP bind address |

## Tool Reference

### `get_fear_greed_score`

Returns the current Crypto Fear & Greed Index with historical comparison.

**Example output:**
```json
{
  "score": 72,
  "classification": "Greed",
  "label": "🤑 Greed",
  "description": "Greed — bullish momentum. Watch for overextension.",
  "historical": {
    "yesterday": { "score": 68, "classification": "Greed" },
    "last_week": { "score": 55, "classification": "Neutral" },
    "last_month": { "score": 42, "classification": "Fear" }
  },
  "timestamp": "2026-03-29T00:00:00.000Z",
  "source": "https://alternative.me/crypto/fear-and-greed-index/"
}
```

---

### `get_sentiment_divergence`

Finds coins where price action diverges from community sentiment — useful for identifying potential oversold opportunities or reversal risks.

**Signal types:**
- `bearish_price_bullish_sentiment` — price dropped but community is bullish (potential oversold)
- `bullish_price_bearish_sentiment` — price pumped but community is bearish (potential reversal)

**Example output:**
```json
{
  "divergences": [
    {
      "coin": "Cardano",
      "symbol": "ADA",
      "rank": 9,
      "price_change_24h": -8.5,
      "sentiment_score": 72,
      "sentiment_label": "Very Bullish",
      "divergence_type": "bearish_price_bullish_sentiment",
      "divergence_magnitude": 31,
      "price_usd": 0.45,
      "volume_24h": 890000000,
      "signal": "Cardano dropped 8.5% in 24h but community sentiment is very bullish (72/100). Price weakness may not reflect true market conviction — potential oversold opportunity."
    }
  ],
  "analysis_timestamp": "2026-03-29T16:20:00.000Z",
  "coins_analyzed": 100,
  "methodology": "Compares 24h price change direction against CoinGecko community sentiment votes..."
}
```

---

### `get_top_movers`

Returns top gainers and losers over the last 24 hours, with momentum classification and CoinGecko trending overlay.

**Momentum classifications:** `strong_bullish` | `bullish` | `neutral` | `bearish` | `strong_bearish`

**Example output:**
```json
{
  "gainers": [
    {
      "symbol": "PEPE",
      "name": "Pepe",
      "price_change_24h": 34.2,
      "price_usd": 0.000012,
      "market_cap": 4800000000,
      "volume_24h": 1200000000,
      "momentum": "strong_bullish",
      "is_trending": true,
      "signal": "PEPE surged 34.2% in 24h and is trending on CoinGecko. Strong bullish momentum."
    }
  ],
  "losers": [...],
  "trending": [...],
  "snapshot_time": "2026-03-29T16:30:00.000Z"
}
```

---

### `get_market_overview`

Returns a snapshot of the entire crypto market.

**Example output:**
```json
{
  "total_market_cap_usd": 2450000000000,
  "total_volume_24h_usd": 98000000000,
  "btc_dominance": 54.2,
  "market_cap_change_24h_pct": 2.1,
  "active_cryptocurrencies": 17423,
  "markets": 1205,
  "top_coins": [
    { "symbol": "BTC", "name": "Bitcoin", "price_change_24h": 1.8 },
    { "symbol": "ETH", "name": "Ethereum", "price_change_24h": 2.4 },
    { "symbol": "USDT", "name": "Tether", "price_change_24h": 0.01 }
  ],
  "timestamp": "2026-03-29T16:30:00.000Z"
}
```

## Tech Stack

- **TypeScript** + Node.js 22+
- **[@modelcontextprotocol/sdk](https://github.com/modelcontextprotocol/typescript-sdk)** — official MCP SDK
- **Express** — HTTP transport
- **Zod** — input validation
- Zero external API keys required

## License

[MIT](./LICENSE)

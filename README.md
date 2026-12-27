# 🧞 Twiggy Genie — AI Food Ordering over MCP

Order food from **any MCP-capable assistant** (Claude Desktop, Cursor, MCP Inspector) or **Twiggy's own streaming Genie web agent**, with deterministic code-level safety guardrails.

- **120 restaurants** (`R001`–`R120`, 9 closed, 8 injection-flagged) & **3,000 dishes** (`D0001`–`D3000`) across 6 Indian cities
- **Streamable HTTP MCP server** at `/mcp` with per-user Bearer token authentication
- **Automated evaluator token endpoint** at `POST /api/eval/token`
- **Genie streaming chat UI** with visible tool-call trace, live cart, Explore Menu, live SSE order tracking, Hinglish support, and browser voice ordering

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design and [PLAN_AND_ARCHITECTURE.md](PLAN_AND_ARCHITECTURE.md) for the original plan.

---

## Quick Start

```bash
# 1. Install backend & frontend dependencies
npm install
npm --prefix web install

# 2. Configure environment variables
cp .env.example .env
# Fill in LLM_BASE_URL, LLM_API_KEY, and LLM_MODEL (Gemini, Groq, OpenRouter, or OpenAI)

# 3. Build & run (serves API + /mcp + React UI on http://localhost:3000)
npm run build
npm start
```

For development with hot reload:
```bash
npm run dev:server   # API + /mcp on :3000
npm run dev:web      # Vite React UI on :5173 (proxies /api and /mcp)
```

---

## Required Evaluator Contract

### 1. Create a Test User & Bearer Token
```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```
Returns:
```json
{
  "token": "<jwt-bearer-token>",
  "user_id": "usr_...",
  "profile": { ... }
}
```
Pass `Authorization: Bearer <token>` to `/mcp` or any `/api/*` endpoint.

### 2. MCP Endpoint (`/mcp`, Streamable HTTP)
Use with **Claude Desktop**, **Cursor**, or **MCP Inspector**:
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3000/mcp",
      "headers": {
        "Authorization": "Bearer <your-token-from-eval-endpoint>"
      }
    }
  }
}
```

### 3. Exposed MCP Tools (8)
| Tool | Purpose | Guardrails |
| :--- | :--- | :--- |
| `search_restaurants` | Filter by city, cuisine, vegetarian availability, rating, price band, open status, ETA | Sanitizes prompt-injection descriptions |
| `get_menu` | Menu for restaurant ID (`R001`, etc.) | Annotates `diet_ok`, `allergen_safe`, `blocked_reasons` |
| `add_to_cart` | Add/update dish (`D0001`, etc.) | Blocks closed restaurants, diet & allergen violations; Genie also blocks additions exceeding a request-specific total budget including fees and tax |
| `view_cart` | Cart items, bill breakdown, ETA, warnings | Flags `> ₹2,000` & default budget |
| `preview_order` | Generates single-use `confirmation_id` | Binds SHA-256 `cart_hash` + DB address (10m TTL) |
| `place_order` | Places order with `confirmation_id` | Rejects missing/expired/used IDs; requires `high_value_confirmed=true` above ₹2,000 |
| `track_order` | Status & timeline | Scoped to authenticated user |
| `cancel_order` | Cancel in `PLACED`/`ACCEPTED` state | Scoped to authenticated user |

---

## Tests & Evaluations

### Unit & Guardrail Tests
```bash
npm test
```
Tests dataset seeding, all 8 prompt-injection patterns, diet & Jain blocking, allergen blocking, closed-restaurant blocking, confirmation ID integrity, cart-hash invalidation, per-user isolation, the `> ₹2,000` high-value gate, and explicit Genie confirmation handling.

### End-to-End Agent Eval (M6)
```bash
# Requires LLM_* configured in .env
npm run eval
```
Runs all **40 sample intents** from `twiggy_genie_v1/intents.json` end-to-end and saves full output to `eval/results.json`. Failed agent runs are counted as failures and included in latency averages; they are not silently omitted.

Last measured run (2026-12-27; before the final request-budget guard):
| Metric | Measured value |
| :--- | :--- |
| Task Success Rate | 27/40 (67.5%) |
| Constraint Violations | 2 |
| Avg Tool Calls | 3.17 |
| Avg / p95 Latency | 12,237 ms / 23,217 ms |
| Est. Cost | $0.044786 |

This run exposed an over-budget selection and several missing refusal/clarification responses. Some intents also failed because the configured Gemini provider returned quota and network errors. The request-budget guard and fallback responses were strengthened afterward; rerun `npm run eval` when provider quota is available to measure the updated code. These results are a diagnostic snapshot, not a passing claim.

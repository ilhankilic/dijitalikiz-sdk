# `@dijitalikiz/mcp-server`

Thin stdio **Model Context Protocol (MCP)** server for **Dijitalİkiz**. Connect it to Antigravity, Cursor, Claude Code, or any MCP-compatible AI IDE using only `DIJITALIKIZ_API_KEY`.

## Tools

- `list_twins` — list workspace twins and added ready assistants (`GET /v1/ikizler`)
- `get_usage` — inspect live minute/credit usage (`GET /v1/kullanim`)
- `search_knowledge` — run semantic RAG search on a twin (`POST /v1/ikizler/{dis_id}/ara`)
- `get_credit_guide` — credit costs, plans, rounding rules, and 9 ready assistants overview
- `get_integration_recipe` — verified BFF integration recipes (`nextjs`, `kiosk`, `cloudflare`, `python`, `widget`)

## IDE Configuration

```json
{
  "mcpServers": {
    "dijitalikiz": {
      "command": "node",
      "args": ["packages/mcp-server/dist/cli.js"],
      "env": {
        "DIJITALIKIZ_API_KEY": "dk_live_..."
      }
    }
  }
}
```

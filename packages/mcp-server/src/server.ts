import {
  API_SCOPES,
  CREDIT_COSTS,
  DijitalIkizClient,
  READY_ASSISTANTS,
  milliToCredits,
} from "@dijitalikiz/sdk";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: "list_twins",
    description:
      "List digital twins in your Dijitalİkiz workspace (GET /v1/ikizler) and return the 9 ready-made assistant catalog IDs.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
        offset: { type: "integer", minimum: 0, default: 0 },
      },
    },
  },
  {
    name: "get_usage",
    description:
      "Fetch closed session counts, billed seconds, and credit usage from GET /v1/kullanim.",
    inputSchema: {
      type: "object",
      properties: {
        baslangic: { type: "string", description: "Start date (YYYY-MM-DD, Turkey time)" },
        bitis: { type: "string", description: "End date inclusive (YYYY-MM-DD, Turkey time)" },
        kanal: { type: "string", enum: ["api", "widget", "hepsi"], default: "api" },
        ikiz_id: { type: "string", description: "Optional filter by twin ID" },
      },
    },
  },
  {
    name: "search_knowledge",
    description:
      "Run semantic RAG search (POST /v1/ikizler/{dis_id}/ara) over a twin's knowledge base.",
    inputSchema: {
      type: "object",
      required: ["dis_id", "sorgu"],
      properties: {
        dis_id: { type: "string", description: "Twin ID (from list_twins)" },
        sorgu: { type: "string", description: "Search query text" },
        top_k: { type: "integer", minimum: 1, maximum: 20, default: 4 },
        min_skor: { type: "number", minimum: 0, maximum: 1 },
      },
    },
  },
  {
    name: "get_credit_guide",
    description:
      "Return official Dijitalİkiz credit costs, rounding rules, plans, scopes, and rate limits.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_integration_recipe",
    description:
      "Return a ready-to-use integration recipe (BFF + WebRTC WHEP, Kiosk, Cloudflare Worker, Python TTS/RAG, or HTML Widget).",
    inputSchema: {
      type: "object",
      required: ["target"],
      properties: {
        target: {
          type: "string",
          enum: ["nextjs", "vite-kiosk", "cloudflare-worker", "python-tts", "widget-html"],
        },
      },
    },
  },
];

const RECIPES: Record<string, string> = {
  nextjs: [
    "# Next.js App Router BFF + Live Twin Recipe",
    "1. Put `DIJITALIKIZ_API_KEY` in `.env.local` (NEVER `NEXT_PUBLIC_*`).",
    "2. Create server route handlers under `app/api/ikiz/*` using `new DijitalIkizClient({ apiKey: process.env.DIJITALIKIZ_API_KEY })`.",
    "3. Render `<DijitalIkizPlayer proxyBaseUrl=\"/api/ikiz\" twinId={selectedTwinId} />` in a Client Component (get `selectedTwinId` from `GET /api/ikiz/ikizler`).",
    "4. See `examples/01-nextjs-starter` for the complete working app.",
  ].join("\n"),
  "vite-kiosk": [
    "# Fullscreen Interactive Kiosk Recipe (Vite + Express)",
    "1. Run an Express BFF with `DIJITALIKIZ_API_KEY` exposing `/api/ikiz/*`.",
    "2. Mount `<DijitalIkizKiosk proxyBaseUrl=\"/api/ikiz\" twinId={twinId} idleResetSeconds={90} />`.",
    "3. Always close sessions on `pagehide` and idle timeout via `DELETE /v1/oturumlar/{id}`.",
    "4. See `examples/02-vite-express-kiosk` for the complete working app.",
  ].join("\n"),
  "cloudflare-worker": [
    "# Cloudflare Workers Edge BFF Recipe (Hono)",
    "1. Set secret with `wrangler secret put DIJITALIKIZ_API_KEY` (or `DIJITALIKIZ_SANDBOX=true` locally).",
    "2. Use `DijitalIkizClient` from `@dijitalikiz/sdk` (zero Node dependencies, native fetch).",
    "3. Proxy `/api/ikiz/ikizler`, `/kullanim`, `/oturumlar`, `/whep`, `/hazir`, `/nabiz`, `/mesajlar`, `/stt/jeton`, `/son-sozler`, `/kes`, and `DELETE`.",
    "4. See `examples/03-cloudflare-worker` for the complete working worker.",
  ].join("\n"),
  "python-tts": [
    "# Python Cloned Voice TTS + RAG Recipe",
    "1. Install from this repo (`pip install -e packages/python`) or via Git (`pip install \"git+https://github.com/ilhankilic/dijitalikiz-sdk.git#subdirectory=packages/python\"`) and set `DIJITALIKIZ_API_KEY`.",
    "2. Ensure the key has `ses:uret`, `ikiz:oku`, and `bilgi:yaz` scopes and twin TTS is enabled in dashboard.",
    "3. Keep TTS text <= 1500 chars, <= 160 chars per sentence/comma, <= 40 digits, and timeout >= 180s.",
    "4. See `examples/04-python-tts-rag` for FastAPI + CLI examples.",
  ].join("\n"),
  "widget-html": [
    "# Zero-Backend Web Widget (w.js) Recipe",
    "1. Create a widget in Dashboard -> Widget and add your site origin to the allowlist.",
    "2. Embed: `<script src=\"https://w.dijitalikiz.app/w.js\" data-widget=\"wg_xxxxxxxxxxxx\" referrerpolicy=\"no-referrer\" async></script>`.",
    "3. Optional inline mode: add `data-balon=\"0\"` and call `window.dzWidget.ac({ hedef: el, baslat: true })`.",
    "4. See `examples/05-widget-html` for a 5-line working HTML page.",
  ].join("\n"),
};

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export class DijitalIkizMcpServer {
  private readonly client: DijitalIkizClient;

  constructor(client: DijitalIkizClient) {
    this.client = client;
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    switch (name) {
      case "list_twins": {
        const limit = typeof args.limit === "number" ? args.limit : 50;
        const offset = typeof args.offset === "number" ? args.offset : 0;
        const workspace = await this.client.listTwins({ limit, offset });
        return {
          workspace,
          ready_assistants_catalog: READY_ASSISTANTS,
        };
      }
      case "get_usage": {
        const usage = await this.client.getUsage({
          baslangic: typeof args.baslangic === "string" ? args.baslangic : undefined,
          bitis: typeof args.bitis === "string" ? args.bitis : undefined,
          kanal:
            args.kanal === "api" || args.kanal === "widget" || args.kanal === "hepsi"
              ? args.kanal
              : "api",
          ikiz_id: typeof args.ikiz_id === "string" ? args.ikiz_id : undefined,
        });
        return {
          ...usage,
          kredi_toplam: milliToCredits(usage.kredi_milli),
        };
      }
      case "search_knowledge": {
        const disId = String(args.dis_id ?? "").trim();
        const sorgu = String(args.sorgu ?? "").trim();
        if (!disId || !sorgu) {
          throw new Error("Both `dis_id` and `sorgu` are required.");
        }
        return this.client.searchKnowledge(disId, {
          sorgu,
          top_k: typeof args.top_k === "number" ? args.top_k : undefined,
          min_skor: typeof args.min_skor === "number" ? args.min_skor : undefined,
        });
      }
      case "get_credit_guide": {
        return {
          credit_costs: CREDIT_COSTS,
          scopes: API_SCOPES,
          rate_limits: {
            general_per_key_per_min: 600,
            inference_per_key_per_min: 60,
            inference_workspace_per_min: 120,
            session_messages_per_min: 30,
            tts_per_hour: 200,
          },
          plans: [
            { kod: "deneme", kredi: 460, ikiz: 1, belge: 20, gorusme_dk: 3, try: 0, usd: 0 },
            { kod: "pro", kredi: 3000, ikiz: 2, belge: 500, gorusme_dk: null, try: 1990, usd: 59 },
            { kod: "kurumsal", kredi: null, ikiz: null, belge: null, gorusme_dk: null, try: null, usd: null },
          ],
          live_catalog_url: "https://dijitalikiz.app/api/katalog",
        };
      }
      case "get_integration_recipe": {
        const target = String(args.target ?? "nextjs");
        const recipe = RECIPES[target];
        if (!recipe) {
          throw new Error(`Unknown target "${target}". Expected one of: ${Object.keys(RECIPES).join(", ")}`);
        }
        return { target, recipe };
      }
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  async handleMessage(req: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    if (req.method === "notifications/initialized") {
      return null;
    }

    const id = req.id ?? null;

    if (req.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "@dijitalikiz/mcp-server", version: "0.1.0" },
        },
      };
    }

    if (req.method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      };
    }

    if (req.method === "tools/call") {
      const params = req.params ?? {};
      const toolName = String(params.name ?? "");
      const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;
      try {
        const data = await this.callTool(toolName, toolArgs);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: msg }],
          },
        };
      }
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${req.method}` },
    };
  }
}

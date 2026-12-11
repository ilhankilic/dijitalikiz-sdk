import { describe, expect, it } from "vitest";
import { DijitalIkizClient } from "@dijitalikiz/sdk";
import { DijitalIkizMcpServer, MCP_TOOLS } from "../src/index.js";

describe("@dijitalikiz/mcp-server", () => {
  const client = new DijitalIkizClient({ sandbox: true });
  const server = new DijitalIkizMcpServer(client);

  it("handles initialize and tools/list JSON-RPC calls", async () => {
    const init = await server.handleMessage({ jsonrpc: "2.0", id: 1, method: "initialize" });
    expect(init?.result).toMatchObject({ serverInfo: { name: "@dijitalikiz/mcp-server" } });

    const list = await server.handleMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = (list?.result as { tools: typeof MCP_TOOLS }).tools;
    expect(tools.map((t) => t.name)).toEqual([
      "list_twins",
      "get_usage",
      "search_knowledge",
      "get_credit_guide",
      "get_integration_recipe",
    ]);
  });

  it("executes all 5 MCP tools cleanly", async () => {
    const twins = (await server.callTool("list_twins")) as {
      workspace: { toplam: number };
      ready_assistants_catalog: unknown[];
    };
    expect(twins.workspace.toplam).toBe(9);
    expect(twins.ready_assistants_catalog.length).toBe(9);

    const usage = (await server.callTool("get_usage", { kanal: "api" })) as {
      kanal: string;
      kredi_toplam: number;
    };
    expect(usage.kanal).toBe("api");
    expect(usage.kredi_toplam).toBe(0);

    const search = (await server.callTool("search_knowledge", {
      dis_id: "tw-sandbox-defne",
      sorgu: "İngilizce",
    })) as { sonuc_sayisi: number };
    expect(search.sonuc_sayisi).toBeGreaterThan(0);

    const guide = (await server.callTool("get_credit_guide")) as {
      credit_costs: { rounding: string };
      scopes: string[];
    };
    expect(guide.credit_costs.rounding).toBe("dakika_yukari");
    expect(guide.scopes).toContain("ses:uret");

    const recipe = (await server.callTool("get_integration_recipe", {
      target: "nextjs",
    })) as { recipe: string };
    expect(recipe.recipe).toContain("DIJITALIKIZ_API_KEY");

    const widgetRecipe = (await server.callTool("get_integration_recipe", {
      target: "widget-html",
    })) as { recipe: string };
    expect(widgetRecipe.recipe).toContain("https://w.dijitalikiz.app/w.js");
    expect(widgetRecipe.recipe).not.toContain("https://dijitalikiz.app/w.js");

    const pyRecipe = (await server.callTool("get_integration_recipe", {
      target: "python-tts",
    })) as { recipe: string };
    expect(pyRecipe.recipe).toContain("packages/python");
    expect(pyRecipe.recipe).not.toContain("`pip install dijitalikiz`");
  });
});

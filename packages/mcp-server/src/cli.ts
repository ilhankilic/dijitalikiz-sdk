#!/usr/bin/env node
import { createInterface } from "node:readline";
import { DijitalIkizClient } from "@dijitalikiz/sdk";
import { DijitalIkizMcpServer, type JsonRpcRequest } from "./server.js";

const apiKey = process.env.DIJITALIKIZ_API_KEY?.trim();
const baseUrl = process.env.DIJITALIKIZ_BASE_URL?.trim();
const sandbox = process.env.DIJITALIKIZ_SANDBOX === "true" || !apiKey;

const client = new DijitalIkizClient({
  apiKey,
  baseUrl,
  sandbox,
});

const server = new DijitalIkizMcpServer(client);
const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const req = JSON.parse(trimmed) as JsonRpcRequest;
    const res = await server.handleMessage(req);
    if (res) {
      process.stdout.write(`${JSON.stringify(res)}\n`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Parse error";
    process.stdout.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message } })}\n`
    );
  }
});

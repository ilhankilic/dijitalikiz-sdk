import { DijitalIkizClient } from "@dijitalikiz/sdk";

let cachedClient: DijitalIkizClient | null = null;

/** Server-only singleton client. Never import this file from Client Components. */
export function getServerIkizClient(): DijitalIkizClient {
  if (cachedClient) return cachedClient;
  const apiKey = process.env.DIJITALIKIZ_API_KEY?.trim();
  const sandbox = process.env.DIJITALIKIZ_SANDBOX === "true" || !apiKey;
  cachedClient = new DijitalIkizClient({
    apiKey,
    baseUrl: process.env.DIJITALIKIZ_BASE_URL?.trim() || undefined,
    sandbox,
  });
  return cachedClient;
}

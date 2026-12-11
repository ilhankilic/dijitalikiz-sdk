import { NextRequest, NextResponse } from "next/server";
import { DijitalIkizError, buildSttWebSocketUrl } from "@dijitalikiz/sdk";
import { getServerIkizClient } from "@/lib/ikiz";

/**
 * Server-side BFF proxy for Dijitalİkiz `/v1` API.
 * PRODUCTION SECURITY: Before deploying publicly, verify your user session / auth token
 * and apply rate limiting here so unauthorized visitors cannot consume your workspace credits.
 */
function handleError(err: unknown): NextResponse {
  if (err instanceof DijitalIkizError) {
    return NextResponse.json(
      { hata: { kod: err.kod, mesaj: err.mesaj, istek_id: err.istekId, ayrinti: err.ayrinti } },
      { status: err.status }
    );
  }
  const message = err instanceof Error ? err.message : "Sunucu hatası";
  return NextResponse.json({ hata: { kod: "ic_hata", mesaj: message } }, { status: 500 });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const client = getServerIkizClient();

  try {
    if (path[0] === "ikizler" && path.length === 1) {
      return NextResponse.json(await client.listTwins());
    }
    if (path[0] === "kullanim" && path.length === 1) {
      const kanal = (req.nextUrl.searchParams.get("kanal") as "api" | "widget" | "hepsi") || "hepsi";
      return NextResponse.json(await client.getUsage({ kanal }));
    }
    if (path[0] === "oturumlar" && path.length === 2) {
      return NextResponse.json(await client.getSession(path[1]));
    }
    if (path[0] === "oturumlar" && path.length === 3 && path[2] === "son-sozler") {
      return NextResponse.json(await client.getRecentUtterances(path[1]));
    }
    return NextResponse.json({ hata: { kod: "bulunamadi", mesaj: "Bilinmeyen BFF yolu" } }, { status: 404 });
  } catch (err) {
    return handleError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const client = getServerIkizClient();

  try {
    if (path[0] === "oturumlar" && path.length === 1) {
      const body = (await req.json()) as { dis_id: string; mod?: "video" | "ses" | "metin" };
      const opened = await client.openSession(body.dis_id, { mod: body.mod ?? "video" });
      return NextResponse.json(opened, { status: body.mod === "metin" ? 201 : 202 });
    }
    if (path[0] === "oturumlar" && path.length === 3) {
      const [, oturumId, action] = path;
      if (action === "whep") {
        const offerSdp = await req.text();
        const whep = await client.exchangeWhep(oturumId, offerSdp);
        return new NextResponse(whep.answerSdp, {
          status: 201,
          headers: {
            "Content-Type": "application/sdp",
            ...(whep.location ? { Location: whep.location } : {}),
          },
        });
      }
      if (action === "hazir") {
        return NextResponse.json(await client.sendReady(oturumId));
      }
      if (action === "nabiz") {
        const body = (await req.json().catch(() => ({}))) as { konusuyor?: boolean };
        return NextResponse.json(await client.sendHeartbeat(oturumId, { konusuyor: Boolean(body.konusuyor) }));
      }
      if (action === "mesajlar") {
        const body = (await req.json()) as { metin: string; gecmis?: Array<{ rol: "kullanici" | "ikiz"; metin: string; imza?: string; onceki?: string }> };
        const result = await client.sendMessage(oturumId, body);
        return NextResponse.json(result, { status: "yanit" in result ? 200 : 202 });
      }
      if (action === "kes") {
        await client.interruptSession(oturumId);
        return new NextResponse(null, { status: 204 });
      }
    }
    if (path[0] === "oturumlar" && path.length === 4 && path[2] === "stt" && path[3] === "jeton") {
      const oturumId = path[1];
      const body = (await req.json().catch(() => ({}))) as {
        dil?: string;
        yedek_dil?: string;
        sozluk?: string[];
      };
      const tok = await client.createSttToken(oturumId, body);
      return NextResponse.json(
        { ...tok, ws_full_url: buildSttWebSocketUrl(tok, client.baseUrl) },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
    if (path[0] === "ara" && path.length === 1) {
      const body = (await req.json()) as { dis_id: string; sorgu: string; top_k?: number };
      return NextResponse.json(await client.searchKnowledge(body.dis_id, { sorgu: body.sorgu, top_k: body.top_k ?? 4 }));
    }
    return NextResponse.json({ hata: { kod: "bulunamadi", mesaj: "Bilinmeyen BFF yolu" } }, { status: 404 });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params;
  const client = getServerIkizClient();

  try {
    if (path[0] === "oturumlar" && path.length === 2) {
      await client.closeSession(path[1]);
      return new NextResponse(null, { status: 204 });
    }
    return NextResponse.json({ hata: { kod: "bulunamadi", mesaj: "Bilinmeyen BFF yolu" } }, { status: 404 });
  } catch (err) {
    return handleError(err);
  }
}

from __future__ import annotations

import os
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from dijitalikiz import AsyncDijitalIkizClient, DijitalIkizError

load_dotenv()

app = FastAPI(title="Dijitalİkiz Python TTS + RAG Example")


def _client() -> AsyncDijitalIkizClient:
    api_key = os.environ.get("DIJITALIKIZ_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(status_code=500, detail="DIJITALIKIZ_API_KEY is not configured")
    return AsyncDijitalIkizClient(
        api_key=api_key,
        base_url=os.environ.get("DIJITALIKIZ_BASE_URL", "https://dijitalikiz.app"),
    )


class TtsRequest(BaseModel):
    dis_id: str = Field(..., min_length=1, max_length=128)
    metin: str = Field(..., min_length=1, max_length=4000)
    dil: str | None = None
    bicim: str = "mp3"


class RagAddRequest(BaseModel):
    dis_id: str = Field(..., min_length=1, max_length=128)
    baslik: str = Field(..., min_length=1, max_length=300)
    icerik: str = Field(..., min_length=1, max_length=20000)
    kategori: str = Field(default="genel", min_length=1, max_length=64)


class RagSearchRequest(BaseModel):
    dis_id: str = Field(..., min_length=1, max_length=128)
    sorgu: str = Field(..., min_length=1, max_length=1000)
    top_k: int = Field(default=4, ge=1, le=20)


@app.post("/tts")
async def tts(body: TtsRequest) -> Response:
    try:
        async with _client() as client:
            result = await client.synthesize_speech(
                body.dis_id,
                metin=body.metin,
                dil=body.dil,  # type: ignore[arg-type]
                bicim="wav" if body.bicim == "wav" else "mp3",
            )
            return Response(
                content=result.audio,
                media_type=result.content_type,
                headers={
                    "X-Ikiz-Filigran": "1" if result.filigran else "0",
                    "X-Ikiz-Yapay-Zeka": "1" if result.yapay_zeka else "0",
                    **({"X-Ikiz-Sure-Ms": str(result.sure_ms)} if result.sure_ms is not None else {}),
                },
            )
    except DijitalIkizError as exc:
        raise HTTPException(status_code=exc.status, detail={"kod": exc.kod, "mesaj": exc.mesaj}) from exc


@app.post("/rag/add")
async def rag_add(body: RagAddRequest) -> dict:
    try:
        async with _client() as client:
            return await client.add_knowledge(
                body.dis_id,
                baslik=body.baslik,
                icerik=body.icerik,
                kategori=body.kategori,
            )
    except DijitalIkizError as exc:
        raise HTTPException(status_code=exc.status, detail={"kod": exc.kod, "mesaj": exc.mesaj}) from exc


@app.post("/rag/search")
async def rag_search(body: RagSearchRequest) -> dict:
    try:
        async with _client() as client:
            return await client.search_knowledge(body.dis_id, sorgu=body.sorgu, top_k=body.top_k)
    except DijitalIkizError as exc:
        raise HTTPException(status_code=exc.status, detail={"kod": exc.kod, "mesaj": exc.mesaj}) from exc


@app.get("/usage")
async def usage(kanal: str = "hepsi") -> dict:
    try:
        async with _client() as client:
            return await client.get_usage(kanal=kanal)  # type: ignore[arg-type]
    except DijitalIkizError as exc:
        raise HTTPException(status_code=exc.status, detail={"kod": exc.kod, "mesaj": exc.mesaj}) from exc

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from typing import Any, Literal
from urllib.parse import quote, urlencode

import httpx

from .errors import DijitalIkizError

DEFAULT_BASE_URL = "https://dijitalikiz.app"


@dataclass(frozen=True)
class SpeechResult:
    audio: bytes
    content_type: str
    sure_ms: int | None
    filigran: bool
    yapay_zeka: bool
    ses_saglayici: str | None


@dataclass(frozen=True)
class WhepResult:
    answer_sdp: str
    location: str | None


def _build_auth_headers(api_key: str, auth_scheme: Literal["x-api-key", "bearer"]) -> dict[str, str]:
    key = api_key.strip()
    if not key:
        raise ValueError("api_key is required. Keep DIJITALIKIZ_API_KEY server-side only.")
    if auth_scheme == "bearer":
        return {"Authorization": f"Bearer {key}"}
    return {"X-API-Key": key}


def _parse_speech_result(res: httpx.Response) -> SpeechResult:
    sure_raw = res.headers.get("x-ikiz-sure-ms")
    sure_ms = int(sure_raw) if sure_raw and sure_raw.isdigit() else None
    return SpeechResult(
        audio=res.content,
        content_type=res.headers.get("content-type", "audio/mpeg"),
        sure_ms=sure_ms,
        filigran=res.headers.get("x-ikiz-filigran") == "1",
        yapay_zeka=res.headers.get("x-ikiz-yapay-zeka") == "1",
        ses_saglayici=res.headers.get("x-ikiz-ses-saglayici"),
    )


def _check_response(res: httpx.Response) -> httpx.Response:
    if res.is_error:
        raise DijitalIkizError.from_response(res)
    return res


def build_stt_websocket_url(
    token_response: dict[str, Any],
    *,
    base_url: str = DEFAULT_BASE_URL,
) -> str:
    """Build a browser/client-ready `wss://` URL from a `POST /v1/oturumlar/{id}/stt/jeton` payload."""
    ws_path = str(token_response.get("ws_url") or "").strip()
    jeton = str(token_response.get("jeton") or "").strip()
    if not ws_path or not jeton:
        raise ValueError("Invalid STT token response: `ws_url` and `jeton` are required.")
    if ws_path.startswith(("wss://", "ws://")):
        base_ws = ws_path
    elif ws_path.startswith("/"):
        clean = base_url.rstrip("/")
        if clean.lower().startswith("https://"):
            ws_origin = "wss://" + clean[8:]
        elif clean.lower().startswith("http://"):
            ws_origin = "ws://" + clean[7:]
        else:
            ws_origin = clean
        base_ws = f"{ws_origin}{ws_path}"
    else:
        raise ValueError(f"Unsupported STT ws_url format: {ws_path}")

    sorgu = token_response.get("sorgu") or {}
    params: dict[str, str] = {}
    for key in ("model_id", "language_code", "audio_format", "commit_strategy"):
        val = sorgu.get(key)
        if isinstance(val, str) and val.strip():
            params[key] = val.strip()
    params["token"] = jeton
    sep = "&" if "?" in base_ws else "?"
    return f"{base_ws}{sep}{urlencode(params)}"


class DijitalIkizClient:
    """Synchronous Python SDK client for the Dijitalİkiz /v1 REST API."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = DEFAULT_BASE_URL,
        auth_scheme: Literal["x-api-key", "bearer"] = "x-api-key",
        timeout: float = 30.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self._headers = _build_auth_headers(api_key, auth_scheme)
        self._client = httpx.Client(
            base_url=self.base_url,
            headers=self._headers,
            timeout=timeout,
            transport=transport,
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "DijitalIkizClient":
        return self

    def __exit__(self, *_: Any) -> None:
        self.close()

    # -- Health & Version
    def health(self) -> dict[str, Any]:
        """Direct backend health check (`/health`). Against https://dijitalikiz.app, prefer `get_version()` (`/v1/surum`)."""
        res = _check_response(self._client.get("/health"))
        if "application/json" not in res.headers.get("content-type", "").lower():
            raise DijitalIkizError(
                status=res.status_code,
                kod="beklenmeyen_yanit",
                mesaj="Non-JSON response from /health; use get_version() (/v1/surum) against https://dijitalikiz.app.",
            )
        return res.json()

    def get_version(self) -> dict[str, Any]:
        return _check_response(self._client.get("/v1/surum")).json()

    # -- Twins
    def list_twins(self, *, limit: int = 50, offset: int = 0) -> dict[str, Any]:
        return _check_response(
            self._client.get("/v1/ikizler", params={"limit": limit, "offset": offset})
        ).json()

    def get_twin(self, dis_id: str) -> dict[str, Any]:
        return _check_response(self._client.get(f"/v1/ikizler/{quote(dis_id, safe='')}")).json()

    def upsert_twin(self, dis_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return _check_response(
            self._client.put(f"/v1/ikizler/{quote(dis_id, safe='')}", json=payload)
        ).json()

    def delete_twin(self, dis_id: str) -> None:
        _check_response(self._client.delete(f"/v1/ikizler/{quote(dis_id, safe='')}"))

    # -- Knowledge & RAG
    def add_knowledge(
        self,
        dis_id: str,
        *,
        baslik: str,
        icerik: str,
        kategori: str = "genel",
        kaynak: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"baslik": baslik, "icerik": icerik, "kategori": kategori}
        if kaynak is not None:
            body["kaynak"] = kaynak
        return _check_response(
            self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler", json=body)
        ).json()

    def list_knowledge(self, dis_id: str, *, limit: int = 100, offset: int = 0) -> dict[str, Any]:
        return _check_response(
            self._client.get(
                f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler",
                params={"limit": limit, "offset": offset},
            )
        ).json()

    def delete_knowledge(self, dis_id: str, parca_id: int) -> None:
        _check_response(
            self._client.delete(f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler/{parca_id}")
        )

    def search_knowledge(
        self,
        dis_id: str,
        *,
        sorgu: str,
        top_k: int | None = None,
        min_skor: float | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"sorgu": sorgu}
        if top_k is not None:
            body["top_k"] = top_k
        if min_skor is not None:
            body["min_skor"] = min_skor
        return _check_response(
            self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/ara", json=body)
        ).json()

    def build_prompt(self, dis_id: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
        return _check_response(
            self._client.post(
                f"/v1/ikizler/{quote(dis_id, safe='')}/prompt",
                json=payload or {},
            )
        ).json()

    # -- Sessions
    def open_session(
        self,
        dis_id: str,
        *,
        mod: Literal["video", "ses", "metin"] = "video",
        not_text: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"mod": mod}
        if not_text is not None:
            body["not"] = not_text
        return _check_response(
            self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/oturumlar", json=body)
        ).json()

    def get_session(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(self._client.get(f"/v1/oturumlar/{quote(oturum_id, safe='')}")).json()

    def wait_until_session_open(
        self,
        oturum_id: str,
        *,
        poll_interval_sec: float = 2.0,
        timeout_sec: float = 60.0,
    ) -> dict[str, Any]:
        deadline = time.monotonic() + timeout_sec
        while True:
            state = self.get_session(oturum_id)
            if state.get("durum") == "acik":
                return state
            if state.get("durum") == "kapali":
                raise DijitalIkizError(
                    status=410,
                    kod="oturum_kapandi",
                    mesaj=f"Session closed during startup ({state.get('kapanis_nedeni')})",
                )
            if time.monotonic() >= deadline:
                raise DijitalIkizError(
                    status=504,
                    kod="canli_zaman_asimi",
                    mesaj=f"Session did not open within {timeout_sec}s",
                )
            time.sleep(poll_interval_sec)

    def exchange_whep(self, oturum_id: str, offer_sdp: str) -> WhepResult:
        res = _check_response(
            self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/whep",
                content=offer_sdp.encode("utf-8"),
                headers={"Content-Type": "application/sdp"},
            )
        )
        return WhepResult(answer_sdp=res.text, location=res.headers.get("location"))

    def send_ready(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(
            self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/hazir", json={})
        ).json()

    def send_heartbeat(self, oturum_id: str, *, konusuyor: bool = False) -> dict[str, Any]:
        return _check_response(
            self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/nabiz",
                json={"konusuyor": konusuyor},
            )
        ).json()

    def send_message(
        self,
        oturum_id: str,
        *,
        metin: str,
        gecmis: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"metin": metin}
        if gecmis is not None:
            body["gecmis"] = gecmis
        return _check_response(
            self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/mesajlar", json=body)
        ).json()

    def interrupt_session(self, oturum_id: str) -> None:
        _check_response(
            self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/kes", json={})
        )

    def speak_verbatim(self, oturum_id: str, *, metin: str, kesme: bool = False) -> dict[str, Any]:
        return _check_response(
            self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/soyle",
                json={"metin": metin, "kesme": kesme},
            )
        ).json()

    def create_stt_token(
        self,
        oturum_id: str,
        *,
        dil: str | None = None,
        yedek_dil: str | None = None,
        sozluk: list[str] | None = None,
    ) -> dict[str, Any]:
        """Request a single-use live streaming STT token (`POST /v1/oturumlar/{oturum_id}/stt/jeton`)."""
        body: dict[str, Any] = {}
        if dil is not None:
            body["dil"] = dil
        if yedek_dil is not None:
            body["yedek_dil"] = yedek_dil
        if sozluk is not None:
            body["sozluk"] = sozluk
        return _check_response(
            self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/stt/jeton", json=body)
        ).json()

    def get_recent_utterances(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(
            self._client.get(f"/v1/oturumlar/{quote(oturum_id, safe='')}/son-sozler")
        ).json()

    def close_session(self, oturum_id: str) -> None:
        _check_response(self._client.delete(f"/v1/oturumlar/{quote(oturum_id, safe='')}"))

    # -- Usage
    def get_usage(
        self,
        *,
        baslangic: str | None = None,
        bitis: str | None = None,
        kanal: Literal["api", "widget", "hepsi"] = "api",
        ikiz_id: str | None = None,
    ) -> dict[str, Any]:
        params: dict[str, str] = {"kanal": kanal}
        if baslangic:
            params["baslangic"] = baslangic
        if bitis:
            params["bitis"] = bitis
        if ikiz_id:
            params["ikiz_id"] = ikiz_id
        return _check_response(self._client.get("/v1/kullanim", params=params)).json()

    # -- Media & TTS
    def synthesize_speech(
        self,
        dis_id: str,
        *,
        metin: str,
        dil: Literal["tr", "en"] | None = None,
        bicim: Literal["mp3", "wav"] = "mp3",
        toplu: bool = False,
        timeout: float = 180.0,
    ) -> SpeechResult:
        body: dict[str, Any] = {"metin": metin, "bicim": bicim, "toplu": toplu}
        if dil is not None:
            body["dil"] = dil
        res = _check_response(
            self._client.post(
                f"/v1/ikizler/{quote(dis_id, safe='')}/seslendir",
                json=body,
                timeout=timeout,
            )
        )
        return _parse_speech_result(res)


class AsyncDijitalIkizClient:
    """Asynchronous Python SDK client for the Dijitalİkiz /v1 REST API."""

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = DEFAULT_BASE_URL,
        auth_scheme: Literal["x-api-key", "bearer"] = "x-api-key",
        timeout: float = 30.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self._headers = _build_auth_headers(api_key, auth_scheme)
        self._client = httpx.AsyncClient(
            base_url=self.base_url,
            headers=self._headers,
            timeout=timeout,
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._client.aclose()

    async def __aenter__(self) -> "AsyncDijitalIkizClient":
        return self

    async def __aexit__(self, *_: Any) -> None:
        await self.aclose()

    async def health(self) -> dict[str, Any]:
        """Direct backend health check (`/health`). Against https://dijitalikiz.app, prefer `get_version()` (`/v1/surum`)."""
        res = _check_response(await self._client.get("/health"))
        if "application/json" not in res.headers.get("content-type", "").lower():
            raise DijitalIkizError(
                status=res.status_code,
                kod="beklenmeyen_yanit",
                mesaj="Non-JSON response from /health; use get_version() (/v1/surum) against https://dijitalikiz.app.",
            )
        return res.json()

    async def get_version(self) -> dict[str, Any]:
        return _check_response(await self._client.get("/v1/surum")).json()

    async def list_twins(self, *, limit: int = 50, offset: int = 0) -> dict[str, Any]:
        return _check_response(
            await self._client.get("/v1/ikizler", params={"limit": limit, "offset": offset})
        ).json()

    async def get_twin(self, dis_id: str) -> dict[str, Any]:
        return _check_response(
            await self._client.get(f"/v1/ikizler/{quote(dis_id, safe='')}")
        ).json()

    async def upsert_twin(self, dis_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return _check_response(
            await self._client.put(f"/v1/ikizler/{quote(dis_id, safe='')}", json=payload)
        ).json()

    async def delete_twin(self, dis_id: str) -> None:
        _check_response(await self._client.delete(f"/v1/ikizler/{quote(dis_id, safe='')}"))

    async def add_knowledge(
        self,
        dis_id: str,
        *,
        baslik: str,
        icerik: str,
        kategori: str = "genel",
        kaynak: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"baslik": baslik, "icerik": icerik, "kategori": kategori}
        if kaynak is not None:
            body["kaynak"] = kaynak
        return _check_response(
            await self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler", json=body)
        ).json()

    async def list_knowledge(
        self, dis_id: str, *, limit: int = 50, offset: int = 0
    ) -> dict[str, Any]:
        return _check_response(
            await self._client.get(
                f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler",
                params={"limit": limit, "offset": offset},
            )
        ).json()

    async def delete_knowledge(self, dis_id: str, bilgi_id: int) -> None:
        _check_response(
            await self._client.delete(
                f"/v1/ikizler/{quote(dis_id, safe='')}/bilgiler/{bilgi_id}"
            )
        )

    async def search_knowledge(
        self,
        dis_id: str,
        *,
        sorgu: str,
        top_k: int | None = None,
        min_skor: float | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"sorgu": sorgu}
        if top_k is not None:
            body["top_k"] = top_k
        if min_skor is not None:
            body["min_skor"] = min_skor
        return _check_response(
            await self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/ara", json=body)
        ).json()

    async def build_prompt(
        self,
        dis_id: str,
        *,
        sorgu: str | None = None,
        top_k: int | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {}
        if sorgu is not None:
            body["sorgu"] = sorgu
        if top_k is not None:
            body["top_k"] = top_k
        return _check_response(
            await self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/prompt", json=body)
        ).json()

    async def open_session(
        self,
        dis_id: str,
        *,
        mod: Literal["video", "ses", "metin"] = "video",
        not_text: str | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"mod": mod}
        if not_text is not None:
            body["not"] = not_text
        return _check_response(
            await self._client.post(f"/v1/ikizler/{quote(dis_id, safe='')}/oturumlar", json=body)
        ).json()

    async def get_session(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(
            await self._client.get(f"/v1/oturumlar/{quote(oturum_id, safe='')}")
        ).json()

    async def wait_until_session_open(
        self,
        oturum_id: str,
        *,
        poll_interval_sec: float = 2.0,
        timeout_sec: float = 60.0,
    ) -> dict[str, Any]:
        deadline = time.monotonic() + timeout_sec
        while True:
            state = await self.get_session(oturum_id)
            if state.get("durum") == "acik":
                return state
            if state.get("durum") == "kapali":
                raise DijitalIkizError(
                    status=410,
                    kod="oturum_kapandi",
                    mesaj=f"Session closed during startup ({state.get('kapanis_nedeni')})",
                )
            if time.monotonic() >= deadline:
                raise DijitalIkizError(
                    status=504,
                    kod="canli_zaman_asimi",
                    mesaj=f"Session did not open within {timeout_sec}s",
                )
            await asyncio.sleep(poll_interval_sec)

    async def exchange_whep(self, oturum_id: str, offer_sdp: str) -> WhepResult:
        res = _check_response(
            await self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/whep",
                content=offer_sdp.encode("utf-8"),
                headers={"Content-Type": "application/sdp"},
            )
        )
        return WhepResult(answer_sdp=res.text, location=res.headers.get("location"))

    async def send_ready(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(
            await self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/hazir", json={})
        ).json()

    async def send_heartbeat(self, oturum_id: str, *, konusuyor: bool = False) -> dict[str, Any]:
        return _check_response(
            await self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/nabiz",
                json={"konusuyor": konusuyor},
            )
        ).json()

    async def send_message(
        self,
        oturum_id: str,
        *,
        metin: str,
        gecmis: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"metin": metin}
        if gecmis is not None:
            body["gecmis"] = gecmis
        return _check_response(
            await self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/mesajlar", json=body
            )
        ).json()

    async def interrupt_session(self, oturum_id: str) -> None:
        _check_response(
            await self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/kes", json={})
        )

    async def speak_verbatim(self, oturum_id: str, *, metin: str, kesme: bool = False) -> dict[str, Any]:
        return _check_response(
            await self._client.post(
                f"/v1/oturumlar/{quote(oturum_id, safe='')}/soyle",
                json={"metin": metin, "kesme": kesme},
            )
        ).json()

    async def create_stt_token(
        self,
        oturum_id: str,
        *,
        dil: str | None = None,
        yedek_dil: str | None = None,
        sozluk: list[str] | None = None,
    ) -> dict[str, Any]:
        """Request a single-use live streaming STT token (`POST /v1/oturumlar/{oturum_id}/stt/jeton`)."""
        body: dict[str, Any] = {}
        if dil is not None:
            body["dil"] = dil
        if yedek_dil is not None:
            body["yedek_dil"] = yedek_dil
        if sozluk is not None:
            body["sozluk"] = sozluk
        return _check_response(
            await self._client.post(f"/v1/oturumlar/{quote(oturum_id, safe='')}/stt/jeton", json=body)
        ).json()

    async def get_recent_utterances(self, oturum_id: str) -> dict[str, Any]:
        return _check_response(
            await self._client.get(f"/v1/oturumlar/{quote(oturum_id, safe='')}/son-sozler")
        ).json()

    async def close_session(self, oturum_id: str) -> None:
        _check_response(await self._client.delete(f"/v1/oturumlar/{quote(oturum_id, safe='')}"))

    async def get_usage(
        self,
        *,
        baslangic: str | None = None,
        bitis: str | None = None,
        kanal: Literal["api", "widget", "hepsi"] = "api",
        ikiz_id: str | None = None,
    ) -> dict[str, Any]:
        params: dict[str, str] = {"kanal": kanal}
        if baslangic:
            params["baslangic"] = baslangic
        if bitis:
            params["bitis"] = bitis
        if ikiz_id:
            params["ikiz_id"] = ikiz_id
        return _check_response(await self._client.get("/v1/kullanim", params=params)).json()

    async def synthesize_speech(
        self,
        dis_id: str,
        *,
        metin: str,
        dil: Literal["tr", "en"] | None = None,
        bicim: Literal["mp3", "wav"] = "mp3",
        toplu: bool = False,
        timeout: float = 180.0,
    ) -> SpeechResult:
        body: dict[str, Any] = {"metin": metin, "bicim": bicim, "toplu": toplu}
        if dil is not None:
            body["dil"] = dil
        res = _check_response(
            await self._client.post(
                f"/v1/ikizler/{quote(dis_id, safe='')}/seslendir",
                json=body,
                timeout=timeout,
            )
        )
        return _parse_speech_result(res)

from __future__ import annotations

import httpx
import pytest

from dijitalikiz import (
    AsyncDijitalIkizClient,
    DijitalIkizClient,
    DijitalIkizError,
    build_stt_websocket_url,
)


def _mock_handler(request: httpx.Request) -> httpx.Response:
    assert request.headers.get("X-API-Key") == "dk_test_demo.secret"
    path = request.url.path

    if path == "/v1/surum":
        return httpx.Response(200, json={"ad": "ikiz-api", "surum": "0.70.14", "kiraci": "demo"})
    if path == "/v1/ikizler/tw-demo/oturumlar" and request.method == "POST":
        return httpx.Response(
            202,
            json={"oturum_id": "sess-py-1", "durum": "hazirlaniyor", "mod": "video", "nabiz_sn": 15},
        )
    if path == "/v1/oturumlar/sess-py-1" and request.method == "GET":
        return httpx.Response(200, json={"oturum_id": "sess-py-1", "durum": "acik", "mod": "video"})
    if path == "/v1/oturumlar/sess-py-1/whep" and request.method == "POST":
        return httpx.Response(
            201,
            text="v=0\r\ns=answer\r\n",
            headers={"Content-Type": "application/sdp", "Location": "/v1/oturumlar/sess-py-1/whep"},
        )
    if path == "/v1/oturumlar/sess-py-1/nabiz":
        return httpx.Response(200, json={"durum": "acik", "kalan_sn": 500, "uyari": False})
    if path == "/v1/oturumlar/sess-py-1/stt/jeton" and request.method == "POST":
        return httpx.Response(
            200,
            json={
                "saglayici": "google",
                "ws_url": "/v1/oturumlar/sess-py-1/stt/akis",
                "sorgu": {
                    "model_id": "dijitalikiz-stt-live",
                    "language_code": "auto",
                    "audio_format": "pcm_16000",
                    "commit_strategy": "manual",
                },
                "jeton": "gstt_py_tok_1",
                "gecerlilik_sn": 120,
                "kalan_jeton": 24,
            },
        )
    if path == "/v1/oturumlar/sess-py-1" and request.method == "DELETE":
        return httpx.Response(204)
    if path == "/v1/ikizler/tw-demo/seslendir":
        return httpx.Response(
            200,
            content=b"ID3-MOCK-MP3",
            headers={
                "Content-Type": "audio/mpeg",
                "X-Ikiz-Filigran": "1",
                "X-Ikiz-Yapay-Zeka": "1",
                "X-Ikiz-Sure-Ms": "1850",
                "X-Ikiz-Ses-Saglayici": "yerel",
            },
        )
    if path == "/v1/ikizler/tw-busy/oturumlar":
        return httpx.Response(
            409,
            headers={"Retry-After": "15"},
            json={
                "hata": {
                    "kod": "canli_mesgul",
                    "mesaj": "Hat dolu",
                    "istek_id": "req-py-409",
                }
            },
        )
    return httpx.Response(404, json={"hata": {"kod": "bulunamadi", "mesaj": "Yok"}})


def test_sync_client_lifecycle_and_tts() -> None:
    transport = httpx.MockTransport(_mock_handler)
    with DijitalIkizClient("dk_test_demo.secret", transport=transport) as client:
        ver = client.get_version()
        assert ver["kiraci"] == "demo"

        opened = client.open_session("tw-demo", mod="video")
        assert opened["oturum_id"] == "sess-py-1"

        ready = client.wait_until_session_open("sess-py-1", poll_interval_sec=0.01)
        assert ready["durum"] == "acik"

        whep = client.exchange_whep("sess-py-1", "v=0\r\ns=offer\r\n")
        assert "s=answer" in whep.answer_sdp

        beat = client.send_heartbeat("sess-py-1", konusuyor=True)
        assert beat["kalan_sn"] == 500

        stt = client.create_stt_token("sess-py-1", dil="auto", sozluk=["Dijitalİkiz", "Acme Corp"])
        assert stt["saglayici"] == "google"
        assert stt["sorgu"]["model_id"] == "dijitalikiz-stt-live"
        ws_url = build_stt_websocket_url(stt)
        assert ws_url == (
            "wss://dijitalikiz.app/v1/oturumlar/sess-py-1/stt/akis"
            "?model_id=dijitalikiz-stt-live&language_code=auto"
            "&audio_format=pcm_16000&commit_strategy=manual&token=gstt_py_tok_1"
        )

        client.close_session("sess-py-1")

        tts = client.synthesize_speech("tw-demo", metin="Merhaba dünya.", bicim="mp3")
        assert tts.audio == b"ID3-MOCK-MP3"
        assert tts.filigran is True
        assert tts.yapay_zeka is True
        assert tts.sure_ms == 1850


def test_error_envelope_parsing() -> None:
    transport = httpx.MockTransport(_mock_handler)
    with DijitalIkizClient("dk_test_demo.secret", transport=transport) as client:
        with pytest.raises(DijitalIkizError) as exc_info:
            client.open_session("tw-busy")
        err = exc_info.value
        assert err.status == 409
        assert err.kod == "canli_mesgul"
        assert err.istek_id == "req-py-409"
        assert err.retry_after_sec == 15
        assert err.is_retryable() is True


async def test_async_client_lifecycle_and_tts() -> None:
    transport = httpx.MockTransport(_mock_handler)
    async with AsyncDijitalIkizClient("dk_test_demo.secret", transport=transport) as client:
        ver = await client.get_version()
        assert ver["surum"] == "0.70.14"

        opened = await client.open_session("tw-demo", mod="video")
        ready = await client.wait_until_session_open(opened["oturum_id"], poll_interval_sec=0.01)
        assert ready["durum"] == "acik"

        stt = await client.create_stt_token(opened["oturum_id"], dil="auto", sozluk=["Acme Corp"])
        assert stt["sorgu"]["model_id"] == "dijitalikiz-stt-live"
        assert build_stt_websocket_url(stt, base_url="http://localhost:8930").startswith(
            "ws://localhost:8930/v1/oturumlar/sess-py-1/stt/akis?"
        )

        tts = await client.synthesize_speech("tw-demo", metin="Async test.", bicim="mp3")
        assert tts.audio == b"ID3-MOCK-MP3"
        await client.close_session(opened["oturum_id"])

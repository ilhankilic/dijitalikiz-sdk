# dijitalikiz

Official MIT-licensed synchronous and asynchronous Python SDK for the **[Dijitalİkiz](https://dijitalikiz.app) `/v1` REST API**.

- **Sync & Async clients:** `DijitalIkizClient` and `AsyncDijitalIkizClient` built on `httpx`
- **Full `/v1` workflow:** Twins CRUD, RAG knowledge base & semantic search, live WebRTC (WHEP) sessions, live streaming STT tokens, heartbeat & usage tracking, and cloned-voice TTS (`seslendir`)
- **Typed error envelope:** `DijitalIkizError` with HTTP `status`, `kod`, `mesaj`, `istek_id`, `ayrinti`, and `retry_after`

> **Security rule:** `DIJITALIKIZ_API_KEY` is server-to-server only. Never expose your API key in client-side browser bundles.

## Installation

```bash
pip install dijitalikiz
```

## Quickstart (Sync)

```python
import os
from dijitalikiz import DijitalIkizClient

with DijitalIkizClient(api_key=os.environ["DIJITALIKIZ_API_KEY"]) as client:
    # List workspace twins & added ready assistants
    twins = client.list_twins()
    twin_id = twins["ikizler"][0]["id"]

    # Semantic RAG search
    hits = client.search_knowledge(twin_id, sorgu="office hours", top_k=3)
    print(hits)

    # Synthesize speech with the twin's voice (MP3)
    speech = client.synthesize_speech(twin_id, metin="Hello, welcome!", bicim="mp3")
    with open("hello.mp3", "wb") as f:
        f.write(speech.audio)
```

## Quickstart (Async)

```python
import asyncio
import os
from dijitalikiz import AsyncDijitalIkizClient


async def main() -> None:
    async with AsyncDijitalIkizClient(api_key=os.environ["DIJITALIKIZ_API_KEY"]) as client:
        usage = await client.get_usage(kanal="hepsi")
        print(usage)


asyncio.run(main())
```

## Documentation & Examples

- Full SDK repository & starter templates: https://github.com/ilhankilic/dijitalikiz-sdk
- API Docs: https://dijitalikiz.app/gelistiriciler
- License: MIT

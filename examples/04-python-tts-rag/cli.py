#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from dotenv import load_dotenv

from dijitalikiz import DijitalIkizClient

load_dotenv()


def main() -> None:
    parser = argparse.ArgumentParser(description="Dijitalİkiz Python CLI (TTS + RAG)")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_tts = sub.add_parser("tts", help="Synthesize speech in the twin's voice")
    p_tts.add_argument("--twin", required=True)
    p_tts.add_argument("--text", required=True)
    p_tts.add_argument("--format", choices=["mp3", "wav"], default="mp3")
    p_tts.add_argument("--out", default="output.mp3")

    p_add = sub.add_parser("rag-add", help="Add a knowledge base passage")
    p_add.add_argument("--twin", required=True)
    p_add.add_argument("--title", required=True)
    p_add.add_argument("--content", required=True)
    p_add.add_argument("--category", default="genel")

    p_search = sub.add_parser("rag-search", help="Semantic search in RAG")
    p_search.add_argument("--twin", required=True)
    p_search.add_argument("--query", required=True)
    p_search.add_argument("--top-k", type=int, default=4)

    args = parser.parse_args()
    api_key = os.environ["DIJITALIKIZ_API_KEY"]
    base_url = os.environ.get("DIJITALIKIZ_BASE_URL", "https://dijitalikiz.app")

    with DijitalIkizClient(api_key=api_key, base_url=base_url) as client:
        if args.cmd == "tts":
            res = client.synthesize_speech(args.twin, metin=args.text, bicim=args.format)
            Path(args.out).write_bytes(res.audio)
            print(f"Saved {args.out} ({len(res.audio)} bytes, duration_ms={res.sure_ms}, watermark={res.filigran})")
        elif args.cmd == "rag-add":
            created = client.add_knowledge(
                args.twin, baslik=args.title, icerik=args.content, kategori=args.category
            )
            print(json.dumps(created, ensure_ascii=False, indent=2))
        elif args.cmd == "rag-search":
            found = client.search_knowledge(args.twin, sorgu=args.query, top_k=args.top_k)
            print(json.dumps(found, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

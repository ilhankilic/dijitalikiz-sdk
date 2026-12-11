# 04 · Python TTS (`seslendir`) + RAG (FastAPI & CLI)

Cloned-voice speech synthesis (`POST /v1/ikizler/{dis_id}/seslendir`) and RAG knowledge management (`POST .../bilgiler`, `POST .../ara`) using the official `dijitalikiz` Python SDK.

## Setup
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

## Run CLI
```bash
# Synthesize twin speech (MP3)
python cli.py tts --twin tw-your-id --text "Welcome to today's session." --out output.mp3

# Add RAG knowledge passage
python cli.py rag-add --twin tw-your-id --title "Office Hours" --content "Monday through Friday, 09:00-18:00."

# Semantic RAG search
python cli.py rag-search --twin tw-your-id --query "What are the office hours?"
```

## Run FastAPI Server
```bash
uvicorn app:app --reload --port 8000
```

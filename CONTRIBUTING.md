# Contributing to Dijitalİkiz SDK

Thank you for contributing! This repository is MIT-licensed.

## Development Setup

```bash
# Node 18+ packages (JS SDK, React, MCP Server)
npm install
npm run build
npm test

# Python SDK
cd packages/python
pip install -e ".[dev]"
pytest -v
```

## Guidelines

- Keep `@dijitalikiz/sdk` zero runtime dependency so it works cleanly in Node 18+, Cloudflare Workers, Bun, and Deno.
- Follow `openapi/ikiz-api.yaml` as the single source of truth — never invent undocumented paths or fields.
- Never commit real API keys, tokens, or internal server addresses.
- Add unit tests for every new endpoint, helper, or bug fix.

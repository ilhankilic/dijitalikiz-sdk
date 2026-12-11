# 9 Ready Assistants Catalog

Dijitalİkiz provides **9 specialized, ready-to-talk assistants** you can deploy immediately without producing a custom twin from scratch.

- **Cost advantage:** Ready assistant calls are billed at `asistan_dk_rt` (**4.5 credits/min**) or `asistan_dk_rt_pro` (**10 credits/min** in Pro mode), compared to 20 credits/min for custom twin API calls.
- **Verbatim speech (`POST /v1/oturumlar/{id}/soyle`):** Supported on ready assistant sessions so your app can make the assistant speak exact scripted lines (disabled on custom personal twins).
- **How to use:** Add the assistant to your workspace from the **Ready Assistants** tab in the dashboard, then call `GET /v1/ikizler` to retrieve your workspace's assigned `id` (`dis_id`) and start sessions via `POST /v1/ikizler/{dis_id}/oturumlar`.

## Ready Assistants Overview

| # | Name | Category | Tone | Highlights |
| :-: | :--- | :--- | :---: | :--- |
| 1 | **Defne** | Scene-Based English Speaking Coach | Friendly | 6 visual roleplay scenes (Café, Airport, Hotel, Doctor, Job Interview, City Tour) with live practice and gentle corrections |
| 2 | **Simüle Hasta** | Medical Education Simulated Patient (OSCE) | Neutral | 20 clinical cases and 208 physical exam/lab/imaging findings with progressive history-taking and end-of-case OSCE feedback |
| 3 | **Elif** | Corporate Training & Onboarding | Friendly | New-hire onboarding, internal training programs, company culture, and workflow guidance |
| 4 | **Murat** | University & Academic Advisor | Formal | Faculties, undergraduate/graduate programs, admissions, scholarships, transfers, and campus life |
| 5 | **Ayşe** | Customer Service & Support | Friendly | Empathetic first-line support for orders, shipping, returns/exchanges, billing, and troubleshooting |
| 6 | **Zeynep** | HR & Pre-Screening Interview | Formal | Open positions, hiring stages, benefits, and structured candidate pre-screening interviews |
| 7 | **Can** | Trade Fair Booth & Product Showcase | Friendly | Energetic booth greeting for trade shows and launches, quick product pitches, and demo lead routing |
| 8 | **Kerem** | Enterprise Sales & Solutions Consultant | Formal | B2B discovery, solution/security/integration matching, and meeting qualification without unauthorized price commitments |
| 9 | **Emre** | Business English & Presentation Coach | Neutral | Meeting, presentation, and interview rehearsal with executive vocabulary and fluency coaching |

## Example Startup (`@dijitalikiz/sdk`)

```ts
import { DijitalIkizClient } from "@dijitalikiz/sdk";

const client = new DijitalIkizClient({
  apiKey: process.env.DIJITALIKIZ_API_KEY!,
});

// 1. Fetch your workspace twin / added ready assistant ID
const { ikizler } = await client.listTwins();
const twinId = ikizler[0].id;

// 2. Open a live session and wait until ready
const session = await client.openSession(twinId, { mod: "video" });
const ready = await client.waitUntilSessionOpen(session.oturum_id);

// 3. Ready assistants support verbatim speech (/soyle):
await client.speakVerbatim(ready.oturum_id, {
  metin: "Welcome to the Café scene! What would you like to order today?",
  kesme: true,
});
```

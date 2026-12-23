# OpenMind AI

A self-hostable conversational AI web app with a vanilla HTML/CSS/JavaScript frontend and a Node.js streaming inference gateway. It supports Ollama and OpenAI-compatible chat-completions endpoints. It is not a model: response quality depends on the model you connect and the hardware hosting it.

## Project layout

```text
openmind-ai/
├── docs/                 # GitHub Pages publish directory (ready to select)
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── frontend/             # same source frontend for local development
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── config.js
│   │   ├── providers.js
│   │   └── server.js
│   └── test/config.test.js
├── Dockerfile
├── docker-compose.yml
└── README.md
```

## Requirements

- Node.js 20+ (22 LTS recommended) and npm.
- Ollama installed locally or reachable over a private network, OR an OpenAI-compatible endpoint.
- A modern browser. Frontend is static and can be hosted on GitHub Pages; inference must run on a separate machine/service.

## Run locally (Ollama)

1. Install Ollama from <https://ollama.com/download> and start it.
2. Pull a model. A good starting point for capable general conversation is:

   ```bash
   ollama pull qwen2.5:7b
   ```

   Other options: `qwen2.5:14b` for stronger output if memory allows; `llama3.1:8b` as another general model. Model availability and names can change; use `ollama list` to verify.
3. In a terminal:

   ```bash
   cd openmind-ai/backend
   cp .env.example .env
   npm install
   npm test
   npm start
   ```

4. Serve the frontend (open `frontend/index.html` directly may work, but a local HTTP server is recommended):

   ```bash
   cd ../frontend
   npx --yes http-server -p 8080
   ```

5. Open <http://localhost:8080>. Settings → Test connection should report connected. The default backend URL is `http://localhost:8787`.

If the backend runs in Docker Compose, the Ollama URL inside the backend container must use the Compose service hostname. Set `OLLAMA_BASE_URL=http://ollama:11434` in `backend/.env` before starting Compose.

## Model and provider configuration

Edit `backend/.env`, then restart the backend:

| Setting | Meaning |
|---|---|
| `AI_PROVIDER` | `ollama` or `openai-compatible` |
| `OLLAMA_BASE_URL` | Ollama server base URL |
| `OPENAI_BASE_URL` | API base URL, normally ending in `/v1` |
| `OPENAI_API_KEY` | Optional for local endpoints; required by many hosted endpoints |
| `AI_MODEL` | Exact model identifier understood by the provider |
| `AI_TEMPERATURE` | 0–2; higher is more varied |
| `AI_TOP_P` | 0–1 nucleus sampling |
| `AI_CONTEXT_LENGTH` | Context window requested from Ollama |
| `AI_MAX_TOKENS` | Maximum generated output tokens |
| `AI_TIMEOUT_MS` | Request timeout |

OpenAI-compatible example:

```env
AI_PROVIDER=openai-compatible
OPENAI_BASE_URL=http://127.0.0.1:1234/v1
OPENAI_API_KEY=
AI_MODEL=your-loaded-model-id
```

The provider must implement `POST /chat/completions` with streaming Server-Sent Events. For Ollama, the backend uses `/api/chat` NDJSON streaming.

An administrator can update the in-memory provider settings without restarting by calling `POST /api/admin/config` with `x-admin-key: <ADMIN_API_KEY>`. Supported JSON fields: `provider`, `ollamaBaseUrl`, `openaiBaseUrl`, `apiKey`, `model`, `temperature`, `topP`, `contextLength`, `maxTokens`, `timeoutMs`. Changes are in-memory only and reset on restart; for durable settings, edit `.env`. Do not expose the admin key to browser JavaScript.

## Docker Compose

1. Copy `backend/.env.example` to `backend/.env` and set long random `APP_API_KEY` and `ADMIN_API_KEY` values before public use.
2. Set `OLLAMA_BASE_URL=http://ollama:11434` in `backend/.env`.
3. Start services:

   ```bash
   docker compose up -d --build
   docker compose exec ollama ollama pull qwen2.5:7b
   ```

4. Serve `frontend/` separately (for example, `npx http-server frontend -p 8080`).

The Compose file binds the backend and Ollama ports to loopback on the host. Put a TLS reverse proxy in front if remote access is required. If using an NVIDIA GPU in Docker, install the NVIDIA Container Toolkit and configure GPU access for the Ollama service according to the current Ollama Docker documentation; the default Compose file intentionally does not assume a specific GPU runtime.

## Deploy frontend to GitHub Pages

1. Create a GitHub repository and upload the contents of this project (or at least the `frontend/` directory).
2. In repository Settings → Pages, choose **Deploy from a branch**, select your branch and the `/docs` folder. The `docs/` folder is included at the repository root and already contains `index.html`, CSS, and JavaScript.
3. Deploy the backend separately on a machine or hosting provider that supports a persistent Node process and outbound model access. Configure HTTPS, environment variables, firewall rules, and a domain.
4. Open the deployed frontend → Settings. Set Backend URL to the public HTTPS backend URL and set the App API key if configured.
5. Set `CORS_ORIGINS` on the backend to the exact GitHub Pages origin, e.g. `https://YOURNAME.github.io`. Do not use `*` for a public deployment.

GitHub Pages cannot run Node.js, Ollama, or model inference. It hosts only the static frontend. Never place model-provider keys or the admin key in frontend files or GitHub Pages settings that are exposed to client-side code.

## Security and privacy

- Chat history is stored in browser `localStorage`; it is not uploaded as a conversation database by this starter. The browser sends the current conversation context to the backend for inference on each turn.
- The backend does not persist prompts or generated responses. Your chosen model provider receives the prompt context. With Ollama on your own machine, inference stays on your Ollama host. With a hosted compatible provider, that provider's data policies apply.
- `APP_API_KEY` protects inference requests when set. `ADMIN_API_KEY` protects runtime configuration. Use long, separate random secrets. The app key is entered in the browser settings and therefore is visible to that browser user; it is a shared access token, not individual user authentication.
- Rate limiting is per IP and in-memory. For a public multi-user service, put it behind a reverse proxy/WAF and add proper user accounts, persistent per-user quotas, abuse monitoring, and a database-backed rate limiter.
- Use HTTPS for every public deployment. Restrict CORS to your frontend origin. Do not expose Ollama's port publicly. Keep dependencies updated and rotate secrets if exposed.
- Data retention: the backend retains no chat logs by default. Browser data remains until the user deletes chats or clears site storage. This is not end-to-end encryption; local browser profiles and device backups may expose stored chats.

## Model hardware guidance

Approximate model-memory planning varies by quantization, context size, runtime overhead, and architecture. These are practical ballparks, not guarantees:

| Model class | Approx. memory to plan for | Typical use |
|---|---:|---|
| 3B–4B quantized | 4–6 GB RAM/VRAM | Basic chat, lower latency |
| 7B–8B quantized | 8–12 GB combined available memory; 6–8 GB VRAM is more comfortable | Good starter quality |
| 14B quantized | 12–20 GB memory; 10–12 GB VRAM preferred | Better reasoning and writing |
| 30B–32B quantized | 22–32+ GB memory; 20–24 GB VRAM preferred | Higher quality, heavier hosting |
| 70B quantized | 48–64+ GB memory; multi-GPU or large system RAM | Stronger output, expensive to run |

CPU-only inference is possible but can be slow. More context increases memory use. For a laptop with 8 GB system RAM and no dedicated GPU, start with a 3B–4B quantized model and modest context; a 7B model may be slow or memory-constrained. For best response quality, use a capable GPU host or a trusted compatible endpoint. Keep expectations tied to the model's actual benchmark and behavior rather than the UI.

## Features

- Single general-purpose assistant; no character selection.
- Streaming responses, stop generation, regenerate, copy response and code blocks.
- Multiple locally stored conversations, rename-by-first-prompt, delete one or clear all.
- Markdown-like formatting for headings, lists, emphasis, quotes and fenced code.
- System prompt supports mature discussion and consensual adult fictional roleplay between adults, while setting boundaries around minors, coercion, exploitation and non-consensual sexual impersonation. Actual moderation and behavior are also determined by the selected model and its own policy/alignment.
- Mobile-responsive dark interface with violet accents.

## Troubleshooting

- **Cannot connect:** make sure backend is running; check Settings backend URL; verify `/api/health`; ensure CORS origin matches exactly; check firewall and HTTPS mixed-content rules.
- **401:** app key in Settings must exactly match `APP_API_KEY`.
- **403 on admin endpoint:** use the `ADMIN_API_KEY` in the `x-admin-key` header; never use the app key there.
- **Ollama connection refused:** start Ollama; verify `ollama list`; test `curl http://localhost:11434/api/tags`. In Compose use `http://ollama:11434` from the backend container.
- **Model not found:** run `ollama pull MODEL_NAME` and ensure `AI_MODEL` exactly matches `ollama list`.
- **Slow or empty output:** use a smaller quantized model, lower context length, check backend logs, increase `AI_TIMEOUT_MS`, and verify the model supports chat.
- **Hosted endpoint error:** confirm base URL ends in `/v1`, model identifier is correct, API key is valid, and streaming SSE is supported.
- **GitHub Pages shows 404:** ensure `index.html` is at the published directory root and Pages is enabled for the correct branch/path.

## Tests

Run `cd backend && npm install && npm test`. Tests cover configuration defaults, public config secret redaction, message validation, and invalid providers. Test the full provider stream against your actual Ollama or compatible endpoint after setup; the repository cannot verify a model service that is not running in your environment.

## License

MIT. Add a `LICENSE` file with the MIT text before distributing if you want to apply the MIT license formally.

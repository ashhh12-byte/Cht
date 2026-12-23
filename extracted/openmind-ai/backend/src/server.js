import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { readConfig, publicConfig, validateMessages } from './config.js';
import { streamCompletion } from './providers.js';

const app = express();
let config = readConfig();
const port = Number(process.env.PORT || 8787);
const apiKey = process.env.APP_API_KEY || '';
const adminKey = process.env.ADMIN_API_KEY || '';
const origins = (process.env.CORS_ORIGINS || 'http://localhost:8080').split(',').map(s => s.trim()).filter(Boolean);
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin(origin, cb) { if (!origin || origins.includes('*') || origins.includes(origin)) return cb(null, true); cb(new Error('Origin not allowed by CORS')); } }));
app.use(express.json({ limit: process.env.MAX_REQUEST_BYTES || '256kb' }));
const limiter = rateLimit({ windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000), limit: Number(process.env.RATE_LIMIT_MAX || 20), standardHeaders: 'draft-7', legacyHeaders: false });
function auth(req, res, next) { if (!apiKey) return next(); if (req.get('authorization') !== `Bearer ${apiKey}`) return res.status(401).json({ error: 'Authentication required. Configure the app API key in the frontend settings.' }); next(); }
function admin(req, res, next) { if (!adminKey || req.get('x-admin-key') !== adminKey) return res.status(403).json({ error: 'Admin authentication failed.' }); next(); }
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'OpenMind AI', provider: config.provider }));
app.get('/api/config', auth, (_req, res) => res.json({ config: publicConfig(config) }));
app.post('/api/admin/config', admin, (req, res) => {
  const allowed = ['provider', 'ollamaBaseUrl', 'openaiBaseUrl', 'apiKey', 'model', 'temperature', 'topP', 'contextLength', 'maxTokens', 'timeoutMs'];
  const next = { ...config }; for (const key of allowed) if (req.body?.[key] !== undefined) next[key] = req.body[key];
  if (!['ollama', 'openai-compatible'].includes(next.provider) || typeof next.model !== 'string' || !next.model.trim()) return res.status(400).json({ error: 'Invalid provider or model.' });
  for (const key of ['ollamaBaseUrl', 'openaiBaseUrl']) { try { const u = new URL(next[key]); if (!['http:', 'https:'].includes(u.protocol)) throw 0; next[key] = next[key].replace(/\/$/, ''); } catch { return res.status(400).json({ error: `${key} must be a valid HTTP(S) URL.` }); } }
  next.temperature = clamp(next.temperature, 0, 2, 0.8); next.topP = clamp(next.topP, 0, 1, 0.9); next.contextLength = clamp(next.contextLength, 1024, 131072, 8192); next.maxTokens = clamp(next.maxTokens, 64, 32768, 2048); config = next;
  res.json({ ok: true, config: publicConfig(config) });
});
app.post('/api/chat', auth, limiter, async (req, res) => {
  let messages; try { messages = validateMessages(req.body?.messages); } catch (e) { return res.status(400).json({ error: e.message }); }
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(new Error('Model request timed out')), config.timeoutMs);
  res.on('close', () => { if (!res.writableEnded) controller.abort(new Error('Client disconnected')); });
  res.status(200).set({ 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' }); res.flushHeaders?.();
  const send = (event, data) => { if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
  try { await streamCompletion({ config, messages, signal: controller.signal, onToken: token => send('token', { token }) }); send('done', { ok: true }); }
  catch (e) { if (!controller.signal.aborted || !res.writableEnded) send('error', { error: controller.signal.reason?.message || e.message || 'Generation failed' }); }
  finally { clearTimeout(timer); if (!res.writableEnded) res.end(); }
});
app.use((err, _req, res, _next) => { if (res.headersSent) return; res.status(400).json({ error: err.message || 'Request failed' }); });
function clamp(v, min, max, fallback) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; }
app.listen(port, process.env.HOST || '0.0.0.0', () => console.log(`OpenMind AI backend listening on ${process.env.HOST || '0.0.0.0'}:${port}`));

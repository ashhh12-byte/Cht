export function readConfig(env = process.env) {
  const provider = (env.AI_PROVIDER || 'ollama').toLowerCase();
  if (!['ollama', 'openai-compatible'].includes(provider)) throw new Error('AI_PROVIDER must be ollama or openai-compatible');
  return {
    provider,
    ollamaBaseUrl: (env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
    openaiBaseUrl: (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
    apiKey: env.OPENAI_API_KEY || '',
    model: env.AI_MODEL || 'qwen2.5:7b',
    temperature: number(env.AI_TEMPERATURE, 0.8, 0, 2),
    topP: number(env.AI_TOP_P, 0.9, 0, 1),
    contextLength: Math.round(number(env.AI_CONTEXT_LENGTH, 8192, 1024, 131072)),
    maxTokens: Math.round(number(env.AI_MAX_TOKENS, 2048, 64, 32768)),
    timeoutMs: Math.round(number(env.AI_TIMEOUT_MS, 180000, 10000, 600000))
  };
}
function number(v, fallback, min, max) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; }
export function publicConfig(c) { return { provider: c.provider, model: c.model, temperature: c.temperature, topP: c.topP, contextLength: c.contextLength, maxTokens: c.maxTokens }; }
export function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 100) throw new Error('messages must contain between 1 and 100 items');
  let total = 0;
  const clean = messages.map(m => {
    if (!m || !['user', 'assistant', 'system'].includes(m.role) || typeof m.content !== 'string') throw new Error('Each message needs a valid role and text content');
    if (m.content.length > 30000) throw new Error('A message is too long (30,000 character maximum)');
    total += m.content.length;
    return { role: m.role, content: m.content };
  });
  if (total > 100000) throw new Error('Conversation context is too large');
  if (!clean.some(m => m.role === 'user')) throw new Error('At least one user message is required');
  return clean;
}

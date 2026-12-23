export async function streamCompletion({ config, messages, signal, onToken }) {
  if (config.provider === 'ollama') return ollamaStream({ config, messages, signal, onToken });
  return openAIStream({ config, messages, signal, onToken });
}
async function ollamaStream({ config, messages, signal, onToken }) {
  const response = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: config.model, messages, stream: true, options: { temperature: config.temperature, top_p: config.topP, num_ctx: config.contextLength, num_predict: config.maxTokens } })
  });
  if (!response.ok) throw new Error(await providerError(response));
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n'); buffer = lines.pop() || '';
    for (const line of lines) if (line.trim()) {
      const data = JSON.parse(line); const token = data.message?.content || '';
      if (token) onToken(token); if (data.error) throw new Error(data.error);
    }
  }
  if (buffer.trim()) { const data = JSON.parse(buffer); const token = data.message?.content || ''; if (token) onToken(token); }
}
async function openAIStream({ config, messages, signal, onToken }) {
  const headers = { 'content-type': 'application/json' }; if (config.apiKey) headers.authorization = `Bearer ${config.apiKey}`;
  const response = await fetch(`${config.openaiBaseUrl}/chat/completions`, { method: 'POST', signal, headers,
    body: JSON.stringify({ model: config.model, messages, stream: true, temperature: config.temperature, top_p: config.topP, max_tokens: config.maxTokens }) });
  if (!response.ok) throw new Error(await providerError(response));
  const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
  while (true) {
    const { value, done } = await reader.read(); if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n'); buffer = chunks.pop() || '';
    for (const line of chunks) {
      if (!line.startsWith('data:')) continue;
      const dataText = line.slice(5).trim(); if (!dataText || dataText === '[DONE]') continue;
      const data = JSON.parse(dataText); const token = data.choices?.[0]?.delta?.content;
      if (typeof token === 'string' && token) onToken(token);
      if (data.error?.message) throw new Error(data.error.message);
    }
  }
}
async function providerError(response) { let detail = ''; try { const body = await response.json(); detail = body.error?.message || body.error || body.message || ''; } catch {} return `Model provider returned HTTP ${response.status}${detail ? `: ${String(detail).slice(0, 500)}` : ''}`; }

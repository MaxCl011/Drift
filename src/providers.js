// ─── Provider adapters ────────────────────────────────────────────────────────
// All providers normalised to:
//   chatStream({ model, messages, systemPrompt }) → AsyncGenerator<string>
// ─────────────────────────────────────────────────────────────────────────────

// ── Streaming SSE line parser ─────────────────────────────────────────────────
async function* parseSSE(response) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop(); // keep incomplete last line
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const data = line.slice(6).trim();
        if (data === '[DONE]') return;
        if (data) yield data;
      }
    }
  }
}

// ── Anthropic ─────────────────────────────────────────────────────────────────
async function* anthropicStream({ model, messages, systemPrompt, apiKey }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 8192,
      system: systemPrompt,
      messages,
      stream: true,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${err}`);
  }

  for await (const raw of parseSSE(res)) {
    try {
      const obj = JSON.parse(raw);
      if (obj.type === 'content_block_delta' && obj.delta?.type === 'text_delta') {
        yield obj.delta.text;
      }
    } catch { /* skip malformed */ }
  }
}

// ── OpenAI-compatible (OpenAI, Groq, Mistral, Cohere, custom, Ollama) ─────────
async function* openaiStream({ model, messages, systemPrompt, apiKey, baseUrl }) {
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const allMessages = [
    { role: 'system', content: systemPrompt },
    ...messages,
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey || 'ollama'}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: allMessages,
      stream: true,
      max_tokens: 8192,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err}`);
  }

  for await (const raw of parseSSE(res)) {
    try {
      const obj = JSON.parse(raw);
      const delta = obj.choices?.[0]?.delta?.content;
      if (delta) yield delta;
    } catch { /* skip */ }
  }
}

// ─── Provider base URLs & Model Lists ─────────────────────────────────────────
export const PROVIDER_MODELS = {
  anthropic: [
    'claude-3-5-sonnet-20240620',
    'claude-3-opus-20240229',
    'claude-3-sonnet-20240229',
    'claude-3-haiku-20240307',
  ],
  openai: [
    'gpt-4o',
    'gpt-4o-mini',
    'o1-preview',
    'o1-mini',
    'gpt-4-turbo',
    'gpt-4',
    'gpt-3.5-turbo',
  ],
  groq: [
    'llama-3.1-405b-reasoning',
    'llama-3.1-70b-versatile',
    'llama-3.1-8b-instant',
    'mixtral-8x7b-32768',
    'gemma2-9b-it',
  ],
  mistral: [
    'mistral-large-latest',
    'pixtral-12b-2409',
    'codestral-latest',
    'mistral-medium-latest',
    'mistral-small-latest',
    'open-mixtral-8x22b',
  ],
  google: [
    'gemini-1.5-pro',
    'gemini-1.5-flash',
  ],
  cohere: [
    'command-r-plus',
    'command-r',
  ],
};

const PROVIDER_BASE_URLS = {
  openai:   'https://api.openai.com/v1',
  mistral:  'https://api.mistral.ai/v1',
  groq:     'https://api.groq.com/openai/v1',
  cohere:   'https://api.cohere.com/compatibility/v1',
  google:   'https://generativelanguage.googleapis.com/v1beta/openai',
};

// ── Main chat function ────────────────────────────────────────────────────────
/**
 * chatStream(config, messages, systemPrompt) → AsyncGenerator<string>
 *
 * config: { provider, model, apiKey, ollamaBaseUrl, customBaseUrl }
 * messages: [{ role: 'user'|'assistant', content: string }]
 * systemPrompt: string
 */
export async function* chatStream(config, messages, systemPrompt) {
  const { provider, model, apiKey, ollamaBaseUrl, customBaseUrl } = config;

  if (provider === 'anthropic') {
    yield* anthropicStream({ model, messages, systemPrompt, apiKey });
    return;
  }

  // All others use the OpenAI-compatible path
  let baseUrl;
  if (provider === 'ollama') {
    baseUrl = `${(ollamaBaseUrl || 'http://localhost:11434').replace(/\/$/, '')}/v1`;
  } else if (provider === 'custom') {
    baseUrl = customBaseUrl || 'http://localhost:11434/v1';
  } else {
    baseUrl = PROVIDER_BASE_URLS[provider];
    if (!baseUrl) throw new Error(`Unknown provider: ${provider}`);
  }

  yield* openaiStream({ model, messages, systemPrompt, apiKey, baseUrl });
}

// ─── Model Discovery ────────────────────────────────────────────────────────
export async function fetchOllamaModels(baseUrl) {
  try {
    const url = `${baseUrl.replace(/\/$/, '')}/api/tags`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.models || []).map(m => m.name);
  } catch {
    return [];
  }
}

// ─── Provider display name ─────────────────────────────────────────────────────
export function providerLabel(provider) {
  const labels = {
    anthropic: 'Anthropic',
    openai:    'OpenAI',
    ollama:    'Ollama (local)',
    mistral:   'Mistral AI',
    groq:      'Groq',
    cohere:    'Cohere',
    google:    'Google Gemini',
    custom:    'Custom endpoint',
  };
  return labels[provider] ?? provider;
}

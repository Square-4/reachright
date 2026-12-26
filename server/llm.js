/** Small OpenAI-compatible client that moves to the next model when one is busy or down. */
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const AMD = 'https://developer.amd.com.cn/radeon/api/v1/chat/completions';

function chain() {
  const g = list(process.env.GEMINI_API_KEYS), a = list(process.env.AMD_API_KEYS);
  const spread = (keys, model, url, label, max) => shuffle(keys).slice(0, max).map((key) => ({ url, model, key, label }));
  return [
    ...spread(g, 'gemini-flash-lite-latest', GOOGLE, 'Gemini Flash-Lite', 2),
    ...spread(a, 'DeepSeek-V4.1-Flash', AMD, 'DeepSeek V4.1 Flash', 1),
    ...spread(g, 'gemini-flash-lite-latest', GOOGLE, 'Gemini Flash-Lite', 4).slice(2),
    ...spread(g, 'gemini-3.8-flash', GOOGLE, 'Gemini 3.8 Flash', 1),
  ];
}
function shuffle(a) { return a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }

export class NoModel extends Error {}

/**
 * @param {object} o
 * @param {object[]} o.messages
 * @param {object[]} [o.tools]
 * @param {boolean} [o.json]
 * @param {number} o.deadline epoch ms after which no new attempt starts
 * @param {string} [o.stick]  model label to stay on: tool-call signatures are not portable between vendors
 */
export async function chat({ messages, tools, json, deadline, stick }) {
  const errors = [];
  let links = chain();
  if (stick) links = links.filter((l) => l.label === stick);
  if (!links.length) throw new NoModel('No model keys are configured');
  for (const l of links) {
    const left = deadline - Date.now();
    if (left < 2500) break;
    try {
      const res = await fetch(l.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${l.key}` },
        body: JSON.stringify({ model: l.model, messages, temperature: 0.2, max_tokens: 1500, ...(tools ? { tools, tool_choice: 'auto' } : {}), ...(json ? { response_format: { type: 'json_object' } } : {}) }),
        signal: AbortSignal.timeout(Math.min(left, 20000)),
      });
      if (!res.ok) { errors.push(`${l.label}: HTTP ${res.status}`); continue; }
      const data = await res.json();
      const message = data.choices?.[0]?.message;
      if (!message || (!message.content && !message.tool_calls?.length)) { errors.push(`${l.label}: empty answer`); continue; }
      return { message, model: l.label };
    } catch (e) { errors.push(`${l.label}: ${e.name === 'TimeoutError' ? 'timed out' : 'network error'}`); }
  }
  throw new NoModel(errors.join('; ') || 'Out of time');
}

export function parseJson(text) {
  const s = String(text || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}

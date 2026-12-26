// Runs the three samples against a deployed copy. Usage: node eval/live.js https://your-app.vercel.app
import { samples } from '../core/samples.js';
const base = process.argv[2];
await Promise.all(samples().map(async (s) => {
  const t = Date.now(), r = await fetch(`${base}/api/agent`, { method: 'POST', body: JSON.stringify({ action: 'run', state: { card: s.card, pin: s.pin, start: s.start, transport: s.transport } }) });
  const ev = (await r.text()).split('\n\n').filter(Boolean).map((x) => JSON.parse(x.slice(6)));
  console.log(`${s.id}: HTTP ${r.status}, ${((Date.now() - t) / 1000).toFixed(1)} s, model: ${ev.filter((e) => e.type === 'mode').at(-1)?.model ?? 'backup'}, ended: ${ev.at(-1)?.type}\n   ${ev.filter((e) => e.type === 'step' && e.status !== 'run').map((e) => `${e.tool}:${e.status}`).join(' ')}\n   ${ev.filter((e) => e.type === 'say' || e.type === 'ask').map((e) => e.text || e.question).join(' | ')}`);
}));

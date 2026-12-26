const post = (body, signal) => fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });

export async function ask(body) {
  let r;
  try { r = await post(body); } catch { throw new Error('No internet connection. Check it and try again.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'The server did not answer. Try again.');
  return d;
}

/** Streams the agent's steps as they happen. */
export async function stream(body, onEvent, signal) {
  let r;
  try { r = await post(body, signal); } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('No internet connection. Check it and try again.'); }
  if (!r.ok || !r.body) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'The agent did not answer. Try again.'); }
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', done = false;
  for (;;) {
    const x = await rd.read(); if (x.done) break;
    buf += dec.decode(x.value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const e = JSON.parse(buf.slice(0, i).replace(/^data: /, '')); buf = buf.slice(i + 2);
      if (e.type === 'done') done = true;
      if (e.type === 'error') throw new Error(e.text);
      onEvent(e);
    }
  }
  if (!done) throw new Error('The connection dropped before the agent finished. Try again.');
}

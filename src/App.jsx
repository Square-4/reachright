import { useEffect, useRef, useState } from 'react';
import { ask, stream } from './client.js';
import { fileToImage, drawSample } from './image.js';
import { partsOf } from '../core/samples.js';
import { Home, Details } from './ui/Setup.jsx';
import Plan from './ui/Plan.jsx';

const EMPTY = { card: { exam: '', date: '', gateClose: '', centre: '', address: '', pin: '', city: '', state: '', parts: [] }, pin: null, start: null, transport: 'car' };

export default function App() {
  const [stage, setStage] = useState('home'), [draft, setDraft] = useState(EMPTY), [preview, setPreview] = useState(null), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [found, setFound] = useState({}), [steps, setSteps] = useState([]), [chat, setChat] = useState([]), [model, setModel] = useState(), [question, setQuestion] = useState(null);
  const abort = useRef(null), again = useRef(null), live = useRef({});
  useEffect(() => { window.scrollTo(0, 0); }, [stage]);

  async function read(image, sample) {
    setPreview(image); setBusy('Reading your card…');
    try {
      const r = await ask({ action: 'read', image }), card = { ...EMPTY.card, ...r.card };
      setDraft({ ...EMPTY, ...(sample ? { pin: sample.pin, start: sample.start, transport: sample.transport, planted: sample.planted ? sample.pin : null } : {}), card });
      setNotice(r.missing.length ? 'I could not read everything. Fill in the empty boxes from your card.' : 'I read these from your card. Fix anything that is wrong, because the plan depends on it.');
      setStage('details');
    } catch (e) {
      setDraft(sample ? { pin: sample.pin, start: sample.start, transport: sample.transport, planted: sample.planted ? sample.pin : null, card: sample.card } : EMPTY);
      setNotice(sample ? 'The card reader is busy, so these are the sample’s own details.' : e.message); setStage('details');
    }
    setBusy('');
  }
  async function onFile(f) { setError(''); setBusy('Opening your card…'); try { await read(await fileToImage(f)); } catch (e) { setError(e.message); setBusy(''); } }
  async function onSample(s) { setError(''); setBusy('Reading the sample card…'); await read(await drawSample(s), s); }

  async function go(body, extra = {}) {
    abort.current?.abort(); const ctl = new AbortController(); abort.current = ctl; again.current = () => go(body, extra);
    const run = Date.now(); setBusy('plan'); setError(''); setQuestion(null);
    try {
      await stream(body, (e) => {
        if (ctl.signal.aborted) return;
        if (e.type === 'step') setSteps((l) => { const key = `${run}-${e.id}`, i = l.findIndex((x) => x.key === key); return i < 0 ? [...l, { ...e, key }] : l.map((x, j) => (j === i ? { ...x, ...e } : x)); });
        if (e.type === 'state') { live.current = { ...live.current, ...e.patch }; setFound(live.current); }
        if (e.type === 'mode') setModel(e.model);
        if (e.type === 'say') setChat((c) => [...c, { role: 'assistant', content: e.text }]);
        if (e.type === 'ask') { setQuestion(e); setChat((c) => [...c, { role: 'assistant', content: e.question }]); }
      }, ctl.signal);
    } catch (e) { if (e.name !== 'AbortError' && !ctl.signal.aborted) setError(e.message); }
    if (abort.current === ctl) setBusy('');
  }
  const stateOf = (d) => {
    const c = d.card, parts = c.parts?.length ? c.parts : partsOf(c.address, c.city, c.state, c.centre), i = live.current.inputs || {};
    return { card: { ...c, state: c.state || null, reporting: c.reporting || null, examStart: c.examStart || null, parts }, pin: d.pin, start: { ...(live.current.start || d.start), label: (live.current.start || d.start).label.slice(0, 160) }, transport: i.transport || d.transport, force: i.force || {}, leaveAt: i.leaveAt ?? null, pinStatus: live.current.check?.status || null };
  };
  function plan(d = draft) { live.current = {}; setFound({}); setSteps([]); setChat([]); setModel(undefined); setStage('plan'); go({ action: 'run', state: stateOf(d) }); }
  function send(message) {
    const history = chat.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 700) }));
    setChat((c) => [...c, { role: 'user', content: message }]); go({ action: 'chat', state: stateOf(draft), message, history });
  }
  function reset() { abort.current?.abort(); setBusy(''); setError(''); setDraft(EMPTY); setPreview(null); setStage('home'); }

  return (
    <>
      <header className="top"><button onClick={reset} aria-label="ReachRight, start page"><img src="/icon.svg" alt="" width="30" height="30" />ReachRight</button></header>
      {stage === 'home' && <Home onFile={onFile} onSample={onSample} onManual={() => { setNotice(''); setPreview(null); setDraft(EMPTY); setStage('details'); }} busy={busy} error={error} />}
      {stage === 'details' && <Details draft={draft} setDraft={setDraft} preview={preview} notice={notice} onBack={reset} onRun={() => plan()} />}
      {stage === 'plan' && <Plan {...{ draft, found, steps, model, chat, question, error }} busy={!!busy} onSend={send} onRetry={() => again.current?.()} onReset={reset} onEdit={() => { abort.current?.abort(); setBusy(''); setNotice(''); setStage('details'); }}
        onUsePin={(s) => { const d = { ...draft, pin: { lat: s.lat, lon: s.lon } }; setDraft(d); plan(d); }} />}
      <footer>ReachRight is a student project. It is not connected to NTA or any exam body. Always follow your admit card. Map data © OpenStreetMap contributors. Weather by Open-Meteo.</footer>
    </>
  );
}

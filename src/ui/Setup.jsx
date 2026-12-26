import { useRef, useState } from 'react';
import { Upload, LoaderCircle, ArrowRight, LocateFixed, Search, ScanLine, MapPinned, Clock3, PencilLine } from 'lucide-react';
import { ask } from '../client.js';
import { parsePin, mapsUrl } from '../../core/geo.js';
import { toMin, clock } from '../../core/planner.js';
import { samples } from '../../core/samples.js';
import Map from './Map.jsx';

export function Home({ onFile, onSample, onManual, busy, error }) {
  const input = useRef(null), [over, setOver] = useState(false);
  return (
    <main className="home">
      <section className="hero">
        <div>
          <h1>Is your map pin really your exam centre?</h1>
          <p className="lead">Google Maps takes you to whatever pin you give it. ReachRight checks that pin against your admit card, then works back from the gate-closing time and tells you when to leave.</p>
          <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0] && !busy) onFile(e.dataTransfer.files[0]); }}>
            <button className="btn big" disabled={!!busy} onClick={() => input.current.click()}>{busy ? <LoaderCircle className="spin" /> : <Upload />}{busy || 'Upload admit card'}</button>
            <button className="btn ghost" disabled={!!busy} onClick={onManual}><PencilLine />Type the details</button>
            <input ref={input} type="file" accept="image/*,application/pdf" hidden onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f); }} />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <p className="small">Photo, screenshot or PDF. The picture goes to an AI model to be read. This app does not store it, and your name and roll number are never asked for.</p>
        </div>
        <div className="board demo" aria-hidden="true">
          <span className="board-top">Leave by</span><strong>10:35 AM</strong>
          <div className="board-row"><span>Gate closes<b>1:30 PM</b></span><span>On the road<b>1 h 23 min</b></span></div>
        </div>
      </section>
      <section className="try">
        <h2>No admit card? Try a sample</h2>
        <div className="samples">
          {samples().map((s) => <button key={s.id} disabled={!!busy} onClick={() => onSample(s)}><b>{s.title}</b><span>{s.note}</span><ArrowRight /></button>)}
        </div>
      </section>
      <section className="why">
        <blockquote>“Map applications may show incorrect pins for some centres and should not be relied upon as the sole reference”<cite>National Testing Agency, NEET (UG) 2026 notice, 2 May 2026</cite></blockquote>
        <ul>
          <li><ScanLine /><div><b>Reads your card</b>Gate time, centre and PIN code. You check them before anything else happens.</div></li>
          <li><MapPinned /><div><b>Doubts the map</b>Compares your pin with the printed address. In our test on 24 real colleges, none of 120 wrong pins was called fine.</div></li>
          <li><Clock3 /><div><b>Plans back from the gate</b>Adds rush hour, rain, fog and a safety buffer. Tell it “my bus is late” and it plans again.</div></li>
        </ul>
      </section>
    </main>
  );
}

const Field = ({ label, bad, hint, wide, children }) => <label className={`field ${wide ? 'wide' : ''} ${bad ? 'bad' : ''}`}><span>{label}</span>{children}{bad ? <em>{bad}</em> : hint && <small>{hint}</small>}</label>;
const as24 = (s) => { const m = toMin(s); return m == null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function Details({ draft, setDraft, onRun, onBack, preview, notice }) {
  const { card, pin, start, transport } = draft;
  const [tried, setTried] = useState(false), [pinText, setPinText] = useState(''), [pinMsg, setPinMsg] = useState(''), [q, setQ] = useState(''), [places, setPlaces] = useState(null), [startMsg, setStartMsg] = useState(''), [busy, setBusy] = useState('');
  // Always build on the latest draft: two quick edits must not undo each other.
  const put = (p) => setDraft((d) => ({ ...d, ...p })), putCard = (p) => setDraft((d) => ({ ...d, card: { ...d.card, ...p } }));
  const set = (k) => (e) => putCard({ [k]: e.target.value });
  const today = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
  const errs = {
    exam: !card.exam?.trim() && 'Add the exam name', date: !card.date ? 'Add the exam date' : card.date < today && 'This date has passed', gateClose: toMin(card.gateClose) == null && 'Add the gate-closing time',
    centre: !card.centre?.trim() && 'Add the centre name', address: !card.address?.trim() && 'Add the address', city: !card.city?.trim() && 'Add the city', pin: !/^[1-9]\d{5}$/.test(card.pin || '') && 'Add the 6-digit PIN code', start: !start && 'Choose where you will start from',
  };
  const e = (k) => (tried && errs[k]) || '';
  async function readPin(text) {
    setPinText(text); setPinMsg('');
    if (!text.trim()) return;
    const p = parsePin(text);
    if (p) { put({ pin: p }); setPinMsg('Pin added.'); return; }
    const url = mapsUrl(text);
    if (url) {
      setBusy('pin');
      try { const d = await ask({ action: 'link', url }); setDraft((x) => ({ ...x, pin: d.pin })); setPinMsg('Pin added.'); } catch (x) { setPinMsg(x.message); }
      setBusy('');
    } else if (text.length > 8) setPinMsg('That does not look like a Google Maps link or two map numbers.');
  }
  async function findStart(ev) {
    ev?.preventDefault(); if (q.trim().length < 3) return;
    setBusy('start'); setStartMsg('');
    try { const d = await ask({ action: 'place', q: q.trim() }); setPlaces(d.places); if (!d.places.length) setStartMsg('Nothing found. Try the town or a bigger road nearby.'); } catch (x) { setStartMsg(x.message); }
    setBusy('');
  }
  function here() {
    if (!navigator.geolocation) return setStartMsg('This browser cannot share your location. Search for the place instead.');
    setBusy('gps'); setStartMsg('');
    navigator.geolocation.getCurrentPosition((p) => { setBusy(''); setPlaces(null); setDraft((x) => ({ ...x, start: { lat: p.coords.latitude, lon: p.coords.longitude, label: 'My current location' } })); },
      () => { setBusy(''); setStartMsg('Location is blocked. Search for the place instead.'); }, { timeout: 10000 });
  }
  function go(ev) {
    ev.preventDefault(); setTried(true);
    if (Object.values(errs).some(Boolean)) { setTimeout(() => document.querySelector('.field.bad input, .field.bad textarea')?.focus(), 0); return; }
    onRun();
  }
  return (
    <main className="details">
      <button className="link" onClick={onBack}>Back</button>
      <h1>Check these against your card</h1>
      {notice && <p className="notice" role="status">{notice}</p>}
      <form onSubmit={go} noValidate>
        <div className="cols">
          <fieldset><legend>Your exam</legend><div className="grid">
            <Field label="Exam" bad={e('exam')} wide><input value={card.exam || ''} onChange={set('exam')} maxLength={120} /></Field>
            <Field label="Exam date" bad={e('date')}><input type="date" value={card.date || ''} onChange={set('date')} /></Field>
            <Field label="Gate closes at" bad={e('gateClose')} hint="Not the exam start time"><input type="time" value={as24(card.gateClose)} onChange={(x) => putCard({ gateClose: x.target.value ? clock(toMin(x.target.value)) : '' })} /></Field>
            <Field label="Centre name" bad={e('centre')} wide><input value={card.centre || ''} onChange={set('centre')} maxLength={200} /></Field>
            <Field label="Centre address" bad={e('address')} wide hint="Include the road or area. The agent uses it to check your pin."><textarea rows={2} value={card.address || ''} onChange={(x) => putCard({ address: x.target.value, parts: [] })} maxLength={400} /></Field>
            <Field label="City" bad={e('city')}><input value={card.city || ''} onChange={set('city')} maxLength={80} /></Field>
            <Field label="PIN code" bad={e('pin')}><input inputMode="numeric" value={card.pin || ''} onChange={(x) => putCard({ pin: x.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field>
          </div></fieldset>
          <div>
            {preview && <details className="preview"><summary>See the card</summary><img src={preview} alt="The admit card you gave" /></details>}
            <fieldset><legend>Your journey</legend>
              <Field label="Starting from" bad={e('start')} wide><div className="row"><input value={q} placeholder={start?.label || 'Area, town or landmark'} onChange={(x) => setQ(x.target.value)} onKeyDown={(x) => x.key === 'Enter' && findStart(x)} />
                <button type="button" className="btn icon" onClick={findStart} aria-label="Search for the starting place">{busy === 'start' ? <LoaderCircle className="spin" /> : <Search />}</button><button type="button" className="btn icon" onClick={here} aria-label="Use my current location">{busy === 'gps' ? <LoaderCircle className="spin" /> : <LocateFixed />}</button></div></Field>
              {places?.length > 0 && <ul className="picks">{places.map((p, i) => <li key={i}><button type="button" onClick={() => { put({ start: p }); setPlaces(null); setQ(''); }}>{p.label}</button></li>)}</ul>}
              {start && <p className="chosen">From <b>{start.label}</b></p>}
              {startMsg && <p className="error" role="alert">{startMsg}</p>}
              <div className="seg" role="radiogroup" aria-label="How you will travel">{[['car', 'Car or cab'], ['bike', 'Two-wheeler'], ['auto', 'Auto'], ['bus', 'Bus']].map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={transport === k} onClick={() => put({ transport: k })}>{l}</button>)}</div>
            </fieldset>
          </div>
        </div>
        <fieldset><legend>The pin you were going to follow</legend>
          <p className="small">In Google Maps, press and hold on your centre and copy the two numbers that appear. Paste them here. A Google Maps link also works if it holds the location, or you can tap the map below. You can skip this for now.</p>
          <div className="row"><input aria-label="Map numbers or Google Maps link" value={pinText} placeholder="25.6114, 85.1250 or a link" onChange={(x) => readPin(x.target.value)} />{pin && <button type="button" className="btn ghost" onClick={() => { put({ pin: null }); setPinText(''); setPinMsg(''); }}>Remove pin</button>}</div>
          {(pinMsg || busy === 'pin') && <p className={`pinmsg ${pin && !busy ? 'ok' : ''}`} role="status">{busy === 'pin' ? 'Opening the link…' : pinMsg}</p>}
          <Map start={start} pin={pin} height={260} onPick={(p) => { put({ pin: p }); setPinMsg('Pin placed on the map.'); }} />
        </fieldset>
        <div className="go"><button className="btn big" type="submit">Plan my exam day<ArrowRight /></button>{tried && Object.values(errs).some(Boolean) && <p className="error" role="alert">Fill in the marked details first.</p>}</div>
      </form>
    </main>
  );
}

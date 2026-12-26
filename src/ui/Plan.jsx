import { useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleX, TriangleAlert, LoaderCircle, Send, CalendarPlus, Share2, Play, Pause, Phone, CloudRain, CloudFog, Sun, RotateCcw, Info, Navigation } from 'lucide-react';
import { clock, span, makePlan, travelForward, baseMinutes, toMin, TRANSPORT } from '../../core/planner.js';
import { rulesFor } from '../../core/rules.js';
import { calendar, shareText } from '../../core/export.js';
import Map from './Map.jsx';

const ICON = { run: <LoaderCircle className="spin" />, ok: <CircleCheck />, warn: <TriangleAlert />, bad: <CircleX />, fail: <CircleX />, info: <Info /> };
const dayName = (d) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });

function Countdown({ date, minute }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const m = Math.round((Date.parse(`${date}T00:00:00+05:30`) + minute * 60000 - now) / 60000);
  if (m < 0) return <>that time has passed</>;
  const d = Math.floor(m / 1440);
  return <>{d ? `in ${d} day${d > 1 ? 's' : ''} ${Math.floor((m % 1440) / 60)} h` : `in ${span(m)}`}</>;
}

function Board({ card, plan, check, busy }) {
  if (!plan) return <div className="board waiting"><span className="board-top">{busy ? 'Working it out' : 'No plan yet'}</span><strong>--:--</strong><div className="board-row"><span>Gate closes<b>{card.gateClose}</b></span></div></div>;
  const a = plan.actual, tone = a ? { ok: '', tight: 'amber', danger: 'red', late: 'red' }[a.status] : '';
  return (
    <div className={`board ${tone}`}>
      <span className="board-top">{a ? (a.status === 'late' ? 'You would be late' : `If you leave at ${clock(a.leaveAt)}`) : plan.dayBefore ? 'Travel' : 'Leave by'}</span>
      <strong>{a ? <><small>Reach </small>{clock(a.arrive)}</> : plan.dayBefore ? 'The day before' : clock(plan.leave)}</strong>
      <p>{a ? (a.spare >= 0 ? `${span(a.spare)} before the gate closes` : `${span(-a.spare)} after the gate closes`) : plan.dayBefore ? `Stay near the centre that night. Going the same morning would mean leaving at ${clock(plan.leave)}.` : <>{dayName(card.date)}, <Countdown date={card.date} minute={plan.leave} /></>}</p>
      <div className="board-row"><span>Gate closes<b>{clock(plan.gateClose)}</b></span><span>On the road<b>{span(plan.travel)}</b></span><span>Too late after<b>{clock(plan.latest)}</b></span></div>
      {check && check.status !== 'consistent' && <p className="board-note">{check.status === 'mismatch' ? 'Your pin looks wrong, so this is timed to the middle of your PIN area.' : check.status === 'nopin' ? 'No pin yet, so this is timed to the middle of your PIN area.' : 'Your centre’s location is not confirmed yet.'}</p>}
    </div>
  );
}

const PIN = {
  mismatch: ['bad', 'This pin does not match your admit card', 'Do not travel to it. Find the right place first.'],
  unconfirmed: ['warn', 'I cannot confirm this pin', 'It may be right, but something is missing or does not fit.'],
  consistent: ['ok', 'This pin fits your admit card', 'That is good evidence, not proof. Confirm it once before exam day.'],
  nopin: ['warn', 'You have not added a map pin', 'Add one so the agent can check it.'],
};
/** Google Maps is better at live traffic, so hand over to it once the pin has been checked. Never for a pin that failed. */
const mapsLink = ({ start, pin, transport }) => `https://www.google.com/maps/dir/?api=1&origin=${start.lat},${start.lon}&destination=${pin.lat},${pin.lon}&travelmode=${{ bus: 'transit', bike: 'two-wheeler' }[transport] || 'driving'}`;
function PinCard({ trip, check, card, suggestions, onUse, onEdit, busy }) {
  const [call, setCall] = useState(false);
  if (!check) return null;
  const [tone, title, sub] = PIN[check.status], list = check.status === 'consistent' ? [] : (suggestions || []).map((s, i) => ({ ...s, tag: String.fromCharCode(65 + i) }));
  const named = list.filter((s) => s.centre), around = list.filter((s) => !s.centre);
  return (
    <section className={`panel pin ${tone}`}>
      <h2>{ICON[tone]}{title}</h2>{trip.planted && check.status === 'mismatch' && <p className="planted">This is a sample. We put this pin in the wrong place on purpose, and the agent caught it.</p>}<p>{sub}</p>
      {check.signals.length > 0 && <ul className="signals">{[...check.signals].sort((a, b) => 'bad warn info ok'.indexOf(a.level) - 'bad warn info ok'.indexOf(b.level)).map((s) => <li key={s.id} className={s.level}>{ICON[s.level]}{s.text}</li>)}</ul>}
      {named.length > 0 && <><h3>Could it be one of these?</h3><ul className="picks">{named.map((s) => <li key={s.name}><button disabled={busy} onClick={() => onUse(s)}><b>{s.tag}</b> {[s.name, s.detail].filter(Boolean).join(', ')}<i>Check this one</i></button></li>)}</ul></>}
      {named.length === 0 && around.length > 0 && <><h3>Where to look</h3><p>These are in the address on your card and near your PIN area. Search for the centre around them.</p><ul className="picks">{around.map((s) => <li key={s.name}><a href={`https://www.google.com/maps/search/${encodeURIComponent(card.centre)}/@${s.lat},${s.lon},16z`} target="_blank" rel="noreferrer"><b>{s.tag}</b> {s.name}<i>Look near here in Google Maps</i></a></li>)}</ul></>}
      <div className="acts">{trip.pin && ['consistent', 'unconfirmed'].includes(check.status) && <a className="btn" href={mapsLink(trip)} target="_blank" rel="noreferrer"><Navigation />Open this pin in Google Maps</a>}<button className="btn ghost" onClick={onEdit} disabled={busy}>Change the pin</button><button className="btn ghost" aria-expanded={call} onClick={() => setCall(!call)}><Phone />What to say on a call</button></div>
      {call && <p className="script">“Hello, I have {card.exam} on {dayName(card.date)}. My admit card says {card.centre}, {card.address}. Is this the exam centre? Which gate do candidates use, and what is a landmark nearby?”</p>}
    </section>
  );
}

function Timeline({ plan, card }) {
  if (!plan) return null;
  const items = plan.dayBefore ? [['Day before', 'Travel and stay near the centre'], ['Evening', 'Visit the gate once'], [clock(plan.target), 'Be at the gate'], [clock(plan.gateClose), 'Gate closes']]
    : [[clock(plan.wake), 'Wake up'], [clock(plan.leave), `Leave by ${plan.transport}`], [clock(plan.target), 'Reach the gate'], [clock(plan.gateClose), 'Gate closes']];
  const why = [`${plan.routeKm.toFixed(0)} km by ${plan.transport}`, ...plan.slowedBy.map((w) => ({ rush: 'rush hour', rain: 'rain', fog: 'fog' }[w])), plan.wait && `${plan.wait} min waiting`, `${plan.slack} min safety buffer`].filter(Boolean);
  return (
    <section className="panel"><h2>Exam morning</h2>
      <ol className="line">{items.map(([t, l], i) => <li key={i} className={i === items.length - 1 ? 'gate' : ''}><b>{t}</b><span>{l}</span></li>)}</ol>
      <p className="small">Counted in: {why.join(', ')}. These are careful estimates, not live traffic. <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${card.centre}, ${card.address}`)}`} target="_blank" rel="noreferrer">See live traffic in Google Maps</a>, but check that its pin is right.</p>
    </section>
  );
}

function Checklist({ card }) {
  const r = rulesFor(card.exam), key = `reachright:${card.exam}:${card.date}`;
  const [on, setOn] = useState(() => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } });
  const flip = (i) => { const n = { ...on, [i]: !on[i] }; setOn(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* private mode */ } };
  return (
    <section className="panel"><h2>Carry this</h2>
      <ul className="checks">{r.carry.map((c, i) => <li key={c}><label><input type="checkbox" checked={!!on[i]} onChange={() => flip(i)} /><span>{c}</span></label></li>)}</ul>
      <h3>Leave at home</h3><p>{r.banned.join(' · ')}</p><h3>Allowed</h3><p>{r.allowed.join(' · ')}</p><p>{r.tip}</p>
      <p className="small">Source: {r.source.url ? <a href={r.source.url} target="_blank" rel="noreferrer">{r.source.label}</a> : r.source.label}. If your admit card says something different, follow the card.</p>
    </section>
  );
}

/** A pretend morning, calculated by the same planner code as the real plan. */
function Replay({ plan, route }) {
  const [t, setT] = useState(0), [on, setOn] = useState(false);
  const freeFlow = (route.km / 45) * 60, key = Object.keys(TRANSPORT).find((k) => TRANSPORT[k].label === plan.transport), base = baseMinutes(route.km, freeFlow, key);
  const start = plan.leave, jamAt = Math.round(base * 0.35), jam = Math.max(25, Math.round(base * 0.45));
  const first = Math.ceil(travelForward(start + plan.wait, base)), eta = t >= jamAt ? first + jam : first, total = eta - start, now = start + Math.min(t, total);
  const spare = plan.gateClose - eta, state = spare < 0 ? 'late' : spare < 20 ? 'danger' : spare < 60 ? 'tight' : 'ok', done = t >= total;
  useEffect(() => { if (!on || done) return; const step = Math.max(1, Math.round(total / 90)), i = setInterval(() => setT((x) => x + step), 110); return () => clearInterval(i); }, [on, done, total]);
  return (
    <section className={`panel replay ${state}`}><h2>Test the plan with a bad morning</h2>
      <p>A simulation: you leave on time, then get stuck in a jam for {jam} minutes.</p>
      <div className="gauge"><div><span>Time now</span><b>{clock(now)}</b></div><div><span>You reach</span><b>{clock(eta)}</b></div><div><span>Gate closes</span><b>{clock(plan.gateClose)}</b></div></div>
      <div className="track" role="progressbar" aria-label="Journey" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, (t / total) * 100))}><i style={{ width: `${Math.min(100, (t / total) * 100)}%` }} />{t >= jamAt && <em style={{ left: `${(jamAt / total) * 100}%` }}>Jam</em>}</div>
      <p role="status">{done ? `Reached with ${span(Math.max(spare, 0))} left. This is why the plan has a buffer.` : t >= jamAt ? `Jam ahead. You now reach ${jam} minutes later, still ${span(Math.max(spare, 0))} before the gate closes.` : t ? 'On the way and on time.' : 'Press play to see what the buffer does.'}</p>
      <button className="btn ghost" onClick={() => { if (done) { setT(0); setOn(true); } else setOn(!on); }}>{done ? <RotateCcw /> : on ? <Pause /> : <Play />}{done ? 'Play again' : on ? 'Pause' : 'Play the morning'}</button>
    </section>
  );
}

function Chat({ chat, onSend, busy, question, plan, city }) {
  const [v, setV] = useState('');
  const send = (s) => { if (s.trim() && !busy) { onSend(s.trim()); setV(''); } };
  const chips = question?.options?.length ? question.options : plan?.dayBefore ? [`I am already in ${city}`, 'I will go by car instead', 'Why the day before?'] : [plan?.transport === 'bus' ? 'My bus is 40 min late' : 'I am 40 min late', 'It is raining now', `I will leave at ${clock((plan?.leave ?? 600) + 30)}`, 'I am going by auto'];
  return (
    <section className="panel chat"><h2>Something changed?</h2>
      <div className="msgs" role="log" aria-live="polite">{chat.map((m, i) => <p key={i} className={m.role}>{m.content}</p>)}{busy && <p className="assistant typing"><LoaderCircle className="spin" />Working on it</p>}</div>
      <div className="chips">{chips.map((c) => <button key={c} disabled={busy} onClick={() => send(c)}>{c}</button>)}</div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(v); }}><input aria-label="Tell the agent what changed" value={v} maxLength={400} placeholder="Tell the agent what changed" onChange={(e) => setV(e.target.value)} /><button className="btn icon" aria-label="Send" disabled={busy || !v.trim()}><Send /></button></form>
    </section>
  );
}

export default function Plan({ draft, found, steps, model, chat, question, busy, error, onSend, onUsePin, onEdit, onRetry, onReset }) {
  const { card } = draft, { plan, check, weather, route, suggestions } = found, [copied, setCopied] = useState('');
  function ics() {
    const u = URL.createObjectURL(new Blob([calendar({ card, plan: base, rules: rulesFor(card.exam) })], { type: 'text/calendar' })), a = document.createElement('a');
    a.href = u; a.download = 'exam-day.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
  async function share() {
    const text = shareText({ card, plan: base, check });
    try { if (navigator.share) return await navigator.share({ text }); await navigator.clipboard.writeText(text); setCopied('Copied. Paste it in WhatsApp.'); } catch (e) { if (e.name !== 'AbortError') setCopied('Could not copy on this browser.'); }
    setTimeout(() => setCopied(''), 4000);
  }
  const base = plan && { ...plan, actual: undefined };
  return (
    <main className="plan">
      <div className="bar"><div><b>{card.exam}</b><span>{card.centre}, {card.city}</span></div><button className="link" onClick={onReset}>Start again</button></div>
      {error && <p className="error block" role="alert">{error} <button className="link" onClick={onRetry}>Try again</button></p>}
      <div className="layout">
        <div className="main">
          <Board card={card} plan={plan} check={check} busy={busy} />
          <PinCard trip={{ start: found.start || draft.start, pin: draft.pin, planted: draft.planted && draft.planted === draft.pin, transport: found.inputs?.transport || draft.transport }} check={check} card={card} suggestions={suggestions} onUse={onUsePin} onEdit={onEdit} busy={busy} />
          {(chat.length > 0 || !busy) && <Chat chat={chat} onSend={onSend} busy={busy} question={question} plan={plan} city={card.city} />}
          <Timeline plan={base} card={card} />
          {base && !base.dayBefore && route && <Replay key={`${base.leave}-${base.travel}`} plan={base} route={route} />}
        </div>
        <div className="side">
          <Map start={found.start || draft.start} pin={draft.pin} check={check} route={route} suggestions={check?.status === 'consistent' ? null : suggestions} height={320} />
          {weather && <p className="weather">{weather.rain >= 40 ? <CloudRain /> : weather.fog ? <CloudFog /> : <Sun />}{weather.min} to {weather.max}°C near the centre that morning, {weather.rain}% chance of rain{weather.fog ? ', fog likely' : ''}</p>}
          <section className="panel log"><h2>What the agent did</h2>
            <ol>{steps.map((s) => <li key={s.key} className={s.status}>{ICON[s.status]}<div><b>{s.label}</b>{s.detail && <span>{s.detail}</span>}</div></li>)}{!steps.length && <li className="run">{ICON.run}<div><b>Deciding what to check first</b></div></li>}</ol>
            {model !== undefined && <p className="small">{model ? `Decisions by ${model}. Every time and distance is calculated in code.` : 'The AI model is busy, so the backup planner ran the same checks in a fixed order.'}</p>}
          </section>
          {base && <div className="acts out"><button className="btn" onClick={ics}><CalendarPlus />Add alarms to calendar</button><button className="btn ghost" onClick={share}><Share2 />Send to a parent</button>{copied && <span role="status">{copied}</span>}</div>}
          <Checklist card={card} />
        </div>
      </div>
    </main>
  );
}

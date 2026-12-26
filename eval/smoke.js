// Runs the real agent once from the command line. Usage: node eval/smoke.js [wrong|right|none] ["chat message"]
import '../scripts/load-env.js';
import { run } from '../server/agent.js';
const pins = { wrong: { lat: 29.2183, lon: 79.513 }, right: { lat: 28.8353, lon: 78.7665 }, none: null };
const [, , which = 'wrong', message] = process.argv;
const date = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
const state = { card: { exam: 'SAMPLE MEDICAL ENTRANCE TEST', date, reporting: '11:00 AM', gateClose: '1:30 PM', examStart: '2:00 PM', centre: 'Sarvodaya Model Inter College', address: 'Station Road, Civil Lines, Moradabad, Uttar Pradesh 244001', pin: '244001', city: 'Moradabad', state: 'Uttar Pradesh', parts: ['Station Road', 'Civil Lines'] }, pin: pins[which], start: { lat: 28.7893, lon: 79.025, label: 'Rampur, Uttar Pradesh' }, transport: 'car', force: {}, leaveAt: null };
const t = Date.now();
await run({ state, message, emit: (e) => { if (e.type === 'step' && e.status === 'run') return; const s = JSON.stringify(e); console.log(((Date.now() - t) / 1000).toFixed(1), s.length > 420 ? s.slice(0, 420) + '…' : s); } });

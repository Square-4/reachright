/** Invented candidates and invented schools at real addresses, so anyone can try the app. */
const soon = (days) => new Date(Date.now() + days * 864e5 + 5.5 * 36e5).toISOString().slice(0, 10);
export const samples = () => [
  { id: 'medical', title: 'Medical entrance', note: 'Rampur to Moradabad. We put the pin in the wrong city on purpose.',
    start: { lat: 28.7893, lon: 79.025, label: 'Rampur, Uttar Pradesh' }, transport: 'car', planted: true, pin: { lat: 29.2183, lon: 79.513 },
    card: { exam: 'Sample Medical Entrance Test', date: soon(5), reporting: '11:00 AM', gateClose: '1:30 PM', examStart: '2:00 PM', centre: 'Sarvodaya Model Inter College', address: 'Station Road, Civil Lines, Moradabad, Uttar Pradesh 244001', pin: '244001', city: 'Moradabad', state: 'Uttar Pradesh', parts: ['Station Road', 'Civil Lines'] } },
  { id: 'engineering', title: 'Engineering entrance', note: 'Muzaffarpur to Patna. The pin is right, but the gate closes at 8:30 AM.',
    start: { lat: 26.1209, lon: 85.3647, label: 'Muzaffarpur, Bihar' }, transport: 'bus', pin: { lat: 25.6187, lon: 85.1706 },
    card: { exam: 'Sample Engineering Entrance, Shift 1', date: soon(6), reporting: '7:00 AM', gateClose: '8:30 AM', examStart: '9:00 AM', centre: 'Vidya Niketan Institute of Technology', address: 'Ashok Rajpath, Mahendru, Patna, Bihar 800006', pin: '800006', city: 'Patna', state: 'Bihar', parts: ['Ashok Rajpath', 'Mahendru'] } },
  { id: 'job', title: 'Government job', note: 'Across Pune. We put the pin in the wrong part of town on purpose.',
    start: { lat: 18.5913, lon: 73.7389, label: 'Hinjawadi, Pune' }, transport: 'auto', planted: true, pin: { lat: 18.4966, lon: 73.8567 },
    card: { exam: 'Sample Clerk Recruitment Exam', date: soon(8), reporting: '9:30 AM', gateClose: '11:00 AM', examStart: '11:30 AM', centre: 'Pragati Vidyalaya High School', address: 'Fergusson College Road, Shivajinagar, Pune, Maharashtra 411005', pin: '411005', city: 'Pune', state: 'Maharashtra', parts: ['Fergusson College Road', 'Shivajinagar'] } },
];
/** Address parts worth searching for, when the card was typed in by hand. */
export function partsOf(address, city, state, centre) {
  const drop = [city, state, centre, 'india'].filter(Boolean).map((s) => s.toLowerCase().trim());
  return String(address || '').replace(/\b\d{6}\b/g, '').split(/[,;\n]/).map((s) => s.trim().replace(/[-–\s]+$/, '')).filter((s) => s.length > 3 && !drop.includes(s.toLowerCase()) && !/^(plot|ward|sector no|dist|po|ps)\b/i.test(s)).slice(0, 4);
}

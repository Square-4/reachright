const MAX = 1600;
function toJpeg(src, w, h) {
  const k = Math.min(1, MAX / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
/** Turns a photo or the first page of a PDF into one small picture, on the device. */
export async function fileToImage(file) {
  if (file.size > 15e6) throw new Error('That file is larger than 15 MB. Take a screenshot of the card instead.');
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    let doc;
    try { doc = await pdf.getDocument({ data: await file.arrayBuffer() }).promise; }
    catch (e) { throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password. Take a screenshot of it instead.' : 'I could not open that PDF. Take a screenshot of it instead.'); }
    const page = await doc.getPage(1), v = page.getViewport({ scale: 2 }), c = document.createElement('canvas');
    c.width = v.width; c.height = v.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: v, canvas: c }).promise;
    return toJpeg(c, c.width, c.height);
  }
  try { const b = await createImageBitmap(file); return toJpeg(b, b.width, b.height); }
  catch { throw new Error('I could not open that file. Use a JPG, PNG or PDF.'); }
}

/** Draws a clearly marked, invented admit card, so the sample goes through the same reading step as a real one. */
export async function drawSample({ card }) {
  await document.fonts.ready;
  const c = document.createElement('canvas'); c.width = 1000; c.height = 1180;
  const x = c.getContext('2d'), F = '"Inter Variable", sans-serif';
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1000, 1180); x.strokeStyle = '#222'; x.lineWidth = 3; x.strokeRect(30, 30, 940, 1120);
  x.save(); x.translate(500, 640); x.rotate(-0.5); x.font = `800 190px ${F}`; x.fillStyle = 'rgba(200,40,30,.10)'; x.textAlign = 'center'; x.fillText('SAMPLE', 0, 60); x.restore();
  x.fillStyle = '#111'; x.textAlign = 'center'; x.font = `800 38px ${F}`; x.fillText(card.exam.toUpperCase(), 500, 100, 900);
  x.font = `600 28px ${F}`; x.fillText('ADMIT CARD (SAMPLE, NOT A REAL EXAM)', 500, 146);
  x.textAlign = 'left';
  const d = new Date(`${card.date}T00:00:00`), date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const rows = [['Candidate', 'ASHA KUMARI (invented)'], ['Date of exam', `${date} (DD/MM/YYYY)`], ['Reporting time', card.reporting], ['Gate closing time', card.gateClose], ['Exam starts', card.examStart], ['Exam centre', card.centre], ['Centre address', card.address]];
  let y = 200;
  for (const [k, v] of rows) {
    x.strokeStyle = '#999'; x.lineWidth = 1.5; x.font = `500 27px ${F}`;
    const lines = []; let cur = '';
    for (const w of v.split(' ')) { if (x.measureText(`${cur} ${w}`).width > 560) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; }
    lines.push(cur);
    const h = 44 + lines.length * 38; x.strokeRect(60, y, 880, h); x.beginPath(); x.moveTo(340, y); x.lineTo(340, y + h); x.stroke();
    x.fillStyle = '#444'; x.fillText(k, 80, y + 50); x.fillStyle = '#111'; x.font = `700 28px ${F}`;
    lines.forEach((l, i) => x.fillText(l, 360, y + 50 + i * 38)); y += h;
  }
  x.font = `500 24px ${F}`; x.fillStyle = '#333';
  ['1. No candidate will be allowed to enter after the gate closing time.', '2. Bring this admit card and one original photo ID.', '3. Phones and smart watches are not allowed.'].forEach((l, i) => x.fillText(l, 70, y + 60 + i * 40));
  return c.toDataURL('image/jpeg', 0.9);
}

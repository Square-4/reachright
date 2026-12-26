// Local development only. Reads .env.local, then an optional shared key file named in REACHRIGHT_KEYS_FILE. Never prints values.
import fs from 'node:fs';
const read = (f) => (f && fs.existsSync(f) ? Object.fromEntries(fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')])) : {});
const own = read('.env.local');
for (const [k, v] of Object.entries(own)) process.env[k] ??= v;
const shared = read(process.env.REACHRIGHT_KEYS_FILE);
const join = (...v) => [...new Set(v.join(',').split(',').map((s) => s.trim()).filter(Boolean))].join(',');
process.env.GEMINI_API_KEYS ??= join(...Object.keys(shared).filter((k) => /^GOOGLE_API_KEY_P\d$/.test(k)).map((k) => shared[k]), shared.GOOGLE_AI_STUDIO_KEYS || '');
process.env.AMD_API_KEYS ??= shared.AMD_TOKEN_FACTORY_KEYS || '';

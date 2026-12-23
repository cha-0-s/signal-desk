// Builds scores.json from the Signal Desk leaderboard form on Tally.
// Runs in GitHub Actions with the TALLY_API_KEY repository secret. Node 20+, no dependencies.
const fs = require('fs');
const FORM = 'bZO2PE', KEY = process.env.TALLY_API_KEY;
if (!KEY) { console.log('TALLY_API_KEY is not set; leaving scores.json unchanged.'); process.exit(0); }
// Hidden-field ids on the form, in case the API returns ids instead of names.
const HID = { 'c63dcb54-2402-4a2a-8807-10f3dfeba6a5': 'uplift', 'fb407568-21be-4859-87ce-1b51a3d806dc': 'grades', '394eed33-8f8d-4855-82c0-ccfe1b80b960': 'acts', 'c0e333d6-86f2-4025-926f-c488baf459c4': 'build_path', 'ee97fd2e-1c05-4b61-82f6-3123b5270af4': 'archetype', 'c1f39cfc-5e3a-40dc-9666-17f88bbe401e': 'seed', '8f0d08c5-16ec-49c4-b08a-349a6842f245': 'chk', '025ae3e7-fd73-4aa8-a4cb-63c7293f58c2': 'game_version', '4790b280-c447-4b8f-ac19-a11b603b8ac0': 'nickname', '8e016d64-94a4-4552-9a8d-d78f0426f231': 'company' };
const chkOf = (up, g, a, seed) => { let h = 2166136261; for (const c of `${up}|${g}|${a}|${seed}|sd-1.0`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); };
const clean = (t, n) => String(t || '').replace(/[\u0000-\u001f<>]/g, '').replace(/https?:\/\/\S+/gi, '').trim().slice(0, n);
(async () => {
  let page = 1, more = true, subs = [], qs = [];
  while (more && page <= 20) {
    const r = await fetch(`https://api.tally.so/forms/${FORM}/submissions?page=${page}&limit=100&filter=completed`, { headers: { Authorization: `Bearer ${KEY}`, 'tally-version': '2025-02-01' } });
    if (!r.ok) { console.error('Tally API', r.status, await r.text()); process.exit(1); }
    const j = await r.json(); subs = subs.concat(j.submissions || []); qs = qs.concat(j.questions || []); more = !!j.hasMore; page++;
  }
  const title = {}; qs.forEach(q => { title[q.id] = q.title; (q.fields || []).forEach(f => title[f.uuid] = f.title || f.name); });
  const out = new Map();
  for (const sub of subs) {
    const v = {};
    for (const r of sub.responses || []) {
      const a = r.answer, name = HID[r.questionId] || (title[r.questionId] || '').toLowerCase();
      if (a && typeof a === 'object' && !Array.isArray(a)) Object.entries(a).forEach(([k, x]) => v[HID[k] || k] = x);
      else v[name.startsWith('nickname') ? 'nickname' : name.startsWith('company') ? 'company' : name] = Array.isArray(a) ? a.join(' ') : a;
    }
    const up = Number(v.uplift), a = Number(v.acts), g = String(v.grades || ''), seed = String(v.seed || '');
    if (!isFinite(up) || up < -0.3 || up > 0.6 || !/^[A-F]{3}$/.test(g) || !(a >= 0 && a <= 3)) continue;
    if (v.chk !== chkOf(up, g, a, seed)) continue;
    const n = clean(v.nickname, 30); if (!n) continue;
    const k = `${seed}-${up}`;
    if (!out.has(k)) out.set(k, { k, n, c: clean(v.company, 40), up, g, a, p: clean(v.build_path, 6), s: clean(v.archetype, 24), d: (sub.submittedAt || sub.createdAt || '').slice(0, 10) });
  }
  const scores = [...out.values()].sort((x, y) => y.up - x.up || y.a - x.a).slice(0, 200);
  const next = JSON.stringify({ updated: new Date().toISOString().slice(0, 16) + 'Z', scores }, null, 1);
  const prev = fs.existsSync('scores.json') ? fs.readFileSync('scores.json', 'utf8') : '';
  if (prev.replace(/"updated":"[^"]*"/, '') === next.replace(/"updated":"[^"]*"/, '')) { console.log('No change,', scores.length, 'scores'); return; }
  fs.writeFileSync('scores.json', next); console.log('Wrote', scores.length, 'scores');
})();

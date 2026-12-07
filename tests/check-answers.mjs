// Runs every step's answer against its case database and checks the story holds:
// no SQL errors, no empty results, and the last step names the culprit.
import fs from 'node:fs';
import initSqlJs from 'sql.js';
const SQL = await initSqlJs();
const meta = JSON.parse(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/window\.GAME = (\{.*?\});<\/script>/s)[1]);
let bad = 0;
for (const f of meta.CASE_FILES) {
  const c = JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
  const run = q => { const db = new SQL.Database(); db.run(c.seed); try { const r = db.exec(q); return r[r.length - 1] || {columns: [], values: []}; } finally { db.close(); } };
  c.steps.forEach((s, i) => {
    try {
      const r = run(s.a || s.q);
      if (!r.values.length) { bad++; console.log('EMPTY', f, i, s.title); }
      if (process.argv.includes('-v')) console.log(f, i, s.kind, s.title, '|', r.values.length, '|', r.values.slice(0, 6).map(v => v.join('/')).join(' ; '));
    } catch (e) { bad++; console.log('ERROR', f, i, s.title, e.message); }
  });
  const last = run(c.steps[c.steps.length - 1].a);
  const who = c.lineup[c.culprit].n;
  if (last.values.length !== 1 || !last.values[0].includes(who)) { bad++; console.log('CULPRIT MISMATCH', f, JSON.stringify(last.values), 'expected', who); }
  console.log((bad ? '…' : 'ok'), f, c.steps.length, 'steps');
}
if (bad) { console.log(bad, 'problems'); process.exit(1); }
console.log('all cases ok');

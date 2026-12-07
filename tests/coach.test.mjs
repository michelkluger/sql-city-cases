import fs from 'node:fs';
import assert from 'node:assert/strict';
new Function(fs.readFileSync(new URL('../coach.js', import.meta.url), 'utf8'))();
const {sqlShape, sqlCoach, markDiff} = globalThis;
const cols = {sales: ['id', 'machine_id', 'day', 'price_chf'], staff: ['id', 'name', 'role'], machines: ['id', 'location']};
const has = (q, err, bit) => { const r = sqlCoach(q, err, cols); assert.ok(r && r.includes(bit), q + '\n  -> ' + r); };

// The mistake that started this: an aggregate after FROM.
has('SELECT machine_id FROM sales SUM(price_chf);', 'near "(": syntax error', 'SELECT list');
has('SELECT machine_id, SUM(price_chf) FROM sales;', null, 'GROUP BY');
has('SELECT machine_id FROM sales GROUP BY machine_id WHERE day = 1;', 'near "WHERE": syntax error', 'must come before');
has("SELECT * FROM sales WHERE day = 'Mon;", 'unrecognized token', 'quote');
has('SELECT machine_id, FROM sales;', 'near "FROM": syntax error', 'comma');
has('SELECT name role FROM staff;', null, 'Missing a comma');
has('SELECT * FROM sales WHERE day = Mon;', 'no such column: Mon', "'Mon'");
has('SELECT prise_chf FROM sales;', 'no such column: prise_chf', 'price_chf');
has('SELECT name FROM sales;', 'no such column: name', 'staff');
has('SELECT * FROM sale;', 'no such table: sale', 'sales');
has('SELECT id FROM sales JOIN staff ON staff.id = sales.id;', 'ambiguous column name: id', 'sales.id');
has('SELECT machine_id FROM sales WHERE COUNT(*) > 2 GROUP BY machine_id;', 'misuse of aggregate: COUNT()', 'HAVING');
has('SELCT * FROM sales;', 'near "SELCT": syntax error', 'SELECT');
has('SELECT * FROM sales WHERE day = NULL;', null, 'IS NULL');
// No false alarms on correct queries.
for (const q of ['SELECT machine_id, SUM(price_chf) FROM sales GROUP BY machine_id;',
  "SELECT name FROM staff WHERE id IN (SELECT id FROM sales WHERE day = 'Mon') ORDER BY name;",
  'SELECT name, RANK() OVER (PARTITION BY role ORDER BY id) FROM staff;',
  'SELECT name FROM staff UNION SELECT location FROM machines ORDER BY 1;',
  'WITH m AS (SELECT * FROM sales WHERE day = 1) SELECT machine_id, COUNT(*) FROM m GROUP BY machine_id HAVING COUNT(*) > 1;',
  'SELECT s.name FROM staff s LEFT JOIN sales ON sales.id = s.id WHERE sales.id IS NULL;'])
  assert.equal(sqlCoach(q, null, cols), null, q);
const sh = sqlShape('SELECT a FROM t JOIN u ON 1 WHERE x GROUP BY a ORDER BY a');
assert.deepEqual([...sh.used], ['SELECT', 'FROM', 'JOIN', 'WHERE', 'GROUP BY', 'ORDER BY']);
assert.equal(sh.bad, null);
const d = markDiff('SELECT machine_id, COUNT(*) AS sold FROM sales GROUP BY machine_id;', 'SELECT machine_id, SUM(price_chf) FROM sales GROUP BY machine_id;');
assert.ok(d.marked && d.html.includes('<mark>COUNT(*) AS sold</mark>'), d.html);
// No false alarms on any example or answer in the real cases.
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const files = JSON.parse(html.match(/"CASE_FILES":(\[[^\]]*\])/)[1]);
let n = 0;
for (const f of files) {
  const c = JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')), cc = {};
  for (const m of c.seed.matchAll(/CREATE TABLE (\w+)\(([^;]*?)\);/g)) cc[m[1]] = m[2].split(',').map(x => x.trim().split(/\s+/)[0]);
  for (const s of c.steps) for (const q of [s.q, s.a].filter(Boolean)) { assert.equal(sqlCoach(q, null, cc), null, f + ': ' + q); assert.equal(sqlShape(q).bad, null, f + ': ' + q); n++; }
}
console.log('coach ok,', n, 'case queries without false alarms');

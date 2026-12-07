// Plain-language help for common beginner SQL mistakes. Pure functions, no DOM, so tests can load this file.
(function (root) {
  const ORDER = ['SELECT', 'FROM', 'JOIN', 'WHERE', 'GROUP BY', 'HAVING', 'ORDER BY', 'LIMIT'];
  const CL = /\b(select|from|(?:(?:left|inner|cross)\s+)?join|where|group\s+by|having|order\s+by|limit)\b/gi;
  const AGG = /\b(count|sum|avg|min|max)\s*\(/i;
  const WORDS = ['SELECT', 'FROM', 'WHERE', 'GROUP', 'ORDER', 'HAVING', 'JOIN', 'LIMIT', 'DISTINCT', 'COUNT', 'BETWEEN', 'LIKE', 'NULL', 'UNION', 'EXCEPT', 'INTERSECT', 'WITH', 'CASE', 'WHEN', 'THEN', 'ELSE', 'OVER', 'PARTITION', 'LEFT', 'INNER'];
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const code = s => '<code>' + esc(s) + '</code>';
  const norm = k => k.toUpperCase().replace(/\s+/g, ' ').replace(/^(LEFT|INNER|CROSS) /, '');

  // Same length as q: text in quotes and inside brackets is blanked, the outermost brackets stay.
  function topLevel(q) {
    let out = '', depth = 0, str = false;
    for (const ch of q) {
      if (str) { if (ch === "'") str = false; out += ' '; continue; }
      if (ch === "'") { str = true; out += ' '; continue; }
      if (ch === '(') { out += depth ? ' ' : '('; depth++; continue; }
      if (ch === ')') { depth = Math.max(0, depth - 1); out += depth ? ' ' : ')'; continue; }
      out += depth ? ' ' : ch;
    }
    return out;
  }
  // Each SELECT of a UNION / EXCEPT / INTERSECT is checked on its own.
  function segments(q) {
    const t = topLevel(q), out = []; let last = 0, m;
    const re = /\b(union(\s+all)?|except|intersect)\b/gi;
    while ((m = re.exec(t))) { out.push([last, m.index]); last = m.index + m[0].length; }
    out.push([last, t.length]);
    return out.map(([a, b]) => ({t: t.slice(a, b), q: q.slice(a, b)}));
  }
  function clauses(seg) {
    const out = []; let m; CL.lastIndex = 0;
    while ((m = CL.exec(seg.t))) out.push({kw: norm(m[1]), at: m.index, end: m.index + m[0].length});
    return out;
  }
  function sqlShape(q) {
    const used = new Set(); let bad = null;
    for (const seg of segments(q)) {
      let max = -1, maxKw = null;
      for (const c of clauses(seg)) {
        const r = ORDER.indexOf(c.kw); used.add(c.kw);
        if (r < max && !bad) bad = {kw: c.kw, after: maxKw};
        if (r > max) { max = r; maxKw = c.kw; }
      }
    }
    return {order: ORDER, used, bad};
  }
  const part = (seg, cs, kw) => { const i = cs.findIndex(c => c.kw === kw); if (i < 0) return null; const e = cs[i + 1] ? cs[i + 1].at : seg.t.length; return {t: seg.t.slice(cs[i].end, e), q: seg.q.slice(cs[i].end, e)}; };
  function dist(a, b) {
    const d = Array.from({length: a.length + 1}, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const closest = (x, list) => { let best = null, bd = 3; for (const w of list) { const v = dist(x.toLowerCase(), w.toLowerCase()); if (v < bd && v <= Math.max(1, Math.floor(x.length / 3))) { bd = v; best = w; } } return best; };

  // err: the database error, or null when the query ran but gave the wrong rows. cols: {table: [column, ...]}.
  function sqlCoach(q, err, cols) {
    cols = cols || {};
    const allCols = [...new Set(Object.values(cols).flat())], tables = Object.keys(cols);
    if (err) {
      if ((q.match(/'/g) || []).length % 2) return "A quote is not closed. Text needs a <code>'</code> on both sides, like <code>'Mon'</code>.";
      const o = (q.match(/\(/g) || []).length, c = (q.match(/\)/g) || []).length;
      if (o !== c) return 'Brackets do not match: ' + o + ' open, ' + c + ' closed.';
    }
    const sh = sqlShape(q);
    if (sh.bad) return code(sh.bad.kw) + ' must come before ' + code(sh.bad.after) + '. The order is always SELECT → FROM → JOIN → WHERE → GROUP BY → HAVING → ORDER BY → LIMIT.';
    if (err && /,\s*from\b/i.test(q)) return 'There is a comma right before ' + code('FROM') + '. Commas go <strong>between</strong> columns, not after the last one.';
    for (const seg of segments(q)) {
      const cs = clauses(seg), from = part(seg, cs, 'FROM'), where = part(seg, cs, 'WHERE'), sel = part(seg, cs, 'SELECT');
      let m;
      if (from && (m = from.t.match(AGG))) return code(m[1].toUpperCase() + '(…)') + ' is something you want to <strong>see</strong> in the result, so it goes in the SELECT list, before FROM, separated by a comma.';
      if (where && (m = where.t.match(AGG))) return 'WHERE checks one row at a time, before any grouping, so it cannot use ' + code(m[1].toUpperCase() + '(…)') + '. Filter groups with HAVING, after GROUP BY.';
      if ((m = seg.t.match(/\b(having|where|and|or)\s*(<=|>=|<>|!=|<|>|=)/i))) return code(m[1].toUpperCase()) + ' needs something on the left of ' + code(m[2]) + ': what are you comparing? A column, or a count like ' + code('COUNT(*)') + '.';
      if (where && /(=|<>|!=)\s*null\b/i.test(where.q)) return 'Nothing is equal to NULL, not even NULL. Write ' + code('IS NULL') + ' or ' + code('IS NOT NULL') + '.';
      if (sel) {
        const items = sel.t.split(',').map(x => x.trim().replace(/^distinct\s+/i, '')).filter(Boolean);
        for (const it of items) {
          const mm = it.match(/^([\w.]+)\s+([\w.]+)$/);
          if (mm && !/^as$/i.test(mm[2]) && allCols.includes(mm[2].split('.').pop())) return 'Missing a comma? ' + code(mm[1] + ' ' + mm[2]) + ' shows ' + code(mm[1]) + ' under the heading ' + code(mm[2]) + '. Write ' + code(mm[1] + ', ' + mm[2]) + '.';
        }
        const agg = items.find(x => AGG.test(x)), bare = items.find(x => /^[a-z_][\w.]*(\s+(as\s+)?\w+)?$/i.test(x));
        if (agg && bare && !sh.used.has('GROUP BY') && !/\bover\s*\(/i.test(seg.t)) return 'You show ' + code(bare.split(/\s/)[0]) + ' next to ' + code(agg.match(AGG)[1].toUpperCase() + '(…)') + ', but without GROUP BY all rows collapse into one. Add a GROUP BY for the column that should get its own row.';
      }
    }
    if (!err) return null;
    let m;
    if ((m = err.match(/no such column: ([\w.]+)/))) {
      const x = m[1];
      if (x.includes('.')) {
        const [t, col] = x.split('.');
        const has = tables.filter(tb => cols[tb].includes(col));
        if (!new RegExp('\\b' + t + '\\b', 'i').test(q.replace(new RegExp('\\b' + t + '\\.', 'gi'), ''))) return code(t) + ' is not a table or a name you gave one. Name it in FROM or JOIN first, like ' + code('JOIN ' + (has[0] || 'table') + ' ' + t) + '.';
        if (has.length) return code(t) + ' has no column ' + code(col) + '. You will find it in ' + has.map(code).join(', ') + '.';
      }
      const tb = tables.filter(t => cols[t].includes(x));
      if (tb.length) return code(x) + ' is in ' + tb.map(code).join(', ') + ', but that table is not in your query. Add it with FROM or JOIN.';
      const near = closest(x, allCols);
      if (near) return 'There is no column ' + code(x) + '. Did you mean ' + code(near) + '?';
      if (new RegExp('(=|<>|!=|<|>|like|in\\s*\\(|,)\\s*' + x + '\\b', 'i').test(q)) return code(x) + ' is not a column. If you mean the text, put it in quotes: ' + code("'" + x + "'") + '.';
      return 'There is no column ' + code(x) + '. The columns of each table are listed under the results.';
    }
    if ((m = err.match(/no such table: (\w+)/))) { const n = closest(m[1], tables); return 'There is no table ' + code(m[1]) + '.' + (n ? ' Did you mean ' + code(n) + '?' : ' The tables are listed under the results.'); }
    if ((m = err.match(/ambiguous column name: ([\w.]+)/))) { const has = tables.filter(t => cols[t].includes(m[1])); return 'Several tables in your query have a column ' + code(m[1]) + '. Say which one, like ' + code((has[0] || 'table') + '.' + m[1]) + '.'; }
    if (/HAVING clause on a non-aggregate|GROUP BY clause is required before HAVING/i.test(err)) return 'HAVING filters groups, so it needs a GROUP BY before it. To filter single rows, use WHERE.';
    if (/misuse of window function/i.test(err)) return 'A window function (… OVER) cannot go in WHERE. Wrap the query in a subquery, name the column with AS, and filter outside.';
    if (/misuse of aggregate/i.test(err)) return 'SUM, COUNT and friends cannot go in WHERE or GROUP BY. To filter on them, use HAVING after GROUP BY.';
    if (/do not have the same number of result columns/i.test(err)) return 'Both sides of UNION, EXCEPT or INTERSECT must return the same number of columns.';
    if (/incomplete input/i.test(err)) return 'The query stops too early. Is something missing at the end, like a condition or a closing bracket?';
    if ((m = err.match(/near "(\w+)": syntax error/)) && !WORDS.includes(m[1].toUpperCase())) { const n = closest(m[1].toUpperCase(), WORDS); if (n && m[1].length > 2) return 'Typo? ' + code(m[1]) + ' looks like ' + code(n) + '.'; }
    return null;
  }

  // GROUP BY items of the query's first SELECT, lowercased, table prefixes dropped.
  function groupCols(q) {
    const seg = segments(q)[0], g = part(seg, clauses(seg), 'GROUP BY');
    return g ? g.q.replace(/;\s*$/, '').split(',').map(x => x.trim().toLowerCase().replace(/^\w+\./, '').replace(/\s+/g, ' ')).filter(Boolean) : [];
  }
  // Why the row count is off. Names the grouping when that is the cause, instead of blaming a filter that may not exist.
  function rowsWhy(q, ans, got, want) {
    const base = 'I expected ' + want + ' row' + (want === 1 ? '' : 's') + ', you got ' + got + '. ';
    const g = groupCols(q), ga = groupCols(ans), same = g.length === ga.length && g.every(x => ga.includes(x));
    if (ga.length && !g.length) return base + 'The task wants one row per ' + ga.map(code).join(' and ') + '. That needs a ' + code('GROUP BY') + '.';
    if (ga.length && !same) return base + 'You make one row per ' + g.map(code).join(' and ') + ', but the task wants one row per ' + ga.map(code).join(' and ') + '. Change your ' + code('GROUP BY') + '.';
    if (!ga.length && g.length) return base + 'Your ' + code('GROUP BY') + ' squeezes rows together, but this task wants single rows.';
    const used = sqlShape(q).used, cond = used.has('WHERE') || used.has('HAVING');
    if (got > want) return base + (cond ? 'A condition lets too many rows through.' : 'Something should keep fewer rows: a condition, a ' + code('LIMIT') + ' or ' + code('DISTINCT') + '?');
    return base + (cond ? 'A condition is too strict, or a JOIN drops rows.' : 'Something drops rows. Check your JOIN.');
  }

  // Character ranges of the example that the answer changes: [[start, end], ...]. Empty when nearly everything changes.
  function markRanges(ex, ans) {
    const tok = s => { const out = []; const re = /'(?:[^']|'')*'|\w+|[^\s\w]/g; let m; while ((m = re.exec(s))) out.push({v: m[0].toLowerCase(), at: m.index, len: m[0].length}); return out; };
    const a = tok(ex), b = tok(ans), L = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i].v === b[j].v ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const keep = new Set(); let i = 0, j = 0;
    while (i < a.length && j < b.length) { if (a[i].v === b[j].v) { keep.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
    // brackets and commas squeezed between two changed tokens belong to the change
    const orig = new Set(keep);
    a.forEach((t, n) => { if (orig.has(n) && /^[^\w']$/.test(t.v) && n > 0 && !orig.has(n - 1) && n + 1 < a.length && !orig.has(n + 1)) keep.delete(n); });
    const changed = a.length - keep.size;
    if (!changed || changed > a.length * 0.4) return {ranges: [], marked: false};
    const ranges = [];
    a.forEach((t, n) => { if (keep.has(n)) return; const last = ranges[ranges.length - 1]; if (last && !ex.slice(last[1], t.at).trim()) last[1] = t.at + t.len; else ranges.push([t.at, t.at + t.len]); });
    return {ranges, marked: true};
  }
  // The example query as HTML, with the changed parts in <mark>.
  function markDiff(ex, ans) {
    const {ranges, marked} = markRanges(ex, ans); let h = '', last = 0;
    for (const [s, e] of ranges) { h += esc(ex.slice(last, s)) + '<mark>' + esc(ex.slice(s, e)) + '</mark>'; last = e; }
    return {html: h + esc(ex.slice(last)), marked};
  }

  Object.assign(root, {sqlShape, sqlCoach, markDiff, markRanges, groupCols, rowsWhy});
})(typeof window !== 'undefined' ? window : globalThis);

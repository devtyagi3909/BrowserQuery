/*
  DBMS CSV Query Explorer
  - Loads ABR.csv via PapaParse
  - Registers as table ABR in AlaSQL
  - Lets user run SQL queries and view results with pagination and export
*/

const state = {
  data: [], // array of row objects
  columns: [], // column names
  types: {}, // inferred types per column
  lastResults: [], // last query results (array of objects)
  page: 1,
  pageSize: 25,
};

function showError(msg) {
  const box = document.getElementById('errorBox');
  box.textContent = msg;
  box.classList.remove('d-none');
}
function clearError() {
  const box = document.getElementById('errorBox');
  box.classList.add('d-none');
  box.textContent = '';
}

function humanCount(n) {
  return n.toLocaleString();
}

function inferTypes(rows, columns) {
  const types = {};
  const sample = rows.slice(0, 200);
  columns.forEach(col => {
    let isNumber = true;
    let isBoolean = true;
    for (const r of sample) {
      const v = r[col];
      if (v === null || v === undefined || v === '') continue;
      // boolean check
      const lv = String(v).toLowerCase();
      if (lv !== 'true' && lv !== 'false' && lv !== 'yes' && lv !== 'no') {
        isBoolean = false;
      }
      // number check
      if (typeof v === 'number') continue;
      const num = Number(v);
      if (!Number.isFinite(num)) {
        isNumber = false;
      }
    }
    types[col] = isBoolean ? 'boolean' : (isNumber ? 'number' : 'string');
  });
  return types;
}

function coerceRows(rows, types) {
  const yes = new Set(['true','yes','1']);
  const no = new Set(['false','no','0']);
  return rows.map(row => {
    const r = { ...row };
    for (const [col, t] of Object.entries(types)) {
      let v = r[col];
      if (v === '' || v === null || v === undefined) { r[col] = null; continue; }
      if (t === 'number') {
        const n = Number(v);
        r[col] = Number.isFinite(n) ? n : null;
      } else if (t === 'boolean') {
        const lv = String(v).toLowerCase();
        if (yes.has(lv)) r[col] = true;
        else if (no.has(lv)) r[col] = false;
        else r[col] = null;
      } else {
        r[col] = String(v);
      }
    }
    return r;
  });
}

function updateDatasetMeta() {
  const meta = document.getElementById('datasetMeta');
  meta.innerHTML = `Rows: ${humanCount(state.data.length)} | Columns: ${state.columns.length}`;
}

function isSafeIdent(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}
function quoteIdent(name) {
  if (!name) return '';
  return isSafeIdent(name) ? name : `[${name}]`;
}

function populateBuilderFields() {
  const selects = ['qbSelectCols','qbWhereCol','qbGroupBy','qbOrderBy'];
  selects.forEach(id => {
    const el = document.getElementById(id);
    el.innerHTML = '';
    const optEmpty = document.createElement('option');
    optEmpty.value = '';
    optEmpty.textContent = id === 'qbSelectCols' ? '' : '—';
    if (id !== 'qbSelectCols') el.appendChild(optEmpty);
    state.columns.forEach(c => {
      const o = document.createElement('option');
      o.value = c;
      o.textContent = `${c} ${state.types[c] ? '('+state.types[c]+')' : ''}`;
      el.appendChild(o);
    });
  });
}

function renderSchemaList() {
  const ul = document.getElementById('schemaList');
  if (!ul) return;
  ul.innerHTML = '';
  state.columns.forEach(c => {
    const li = document.createElement('li');
    const type = state.types[c] || 'string';
    li.innerHTML = `<code>${quoteIdent(c)}</code> <span class="text-muted">- ${type}</span>`;
    ul.appendChild(li);
  });
}

function buildSQLFromBuilder() {
  const sel = Array.from(document.getElementById('qbSelectCols').selectedOptions).map(o=>o.value).filter(Boolean);
  const whereCol = document.getElementById('qbWhereCol').value;
  const whereOp = document.getElementById('qbWhereOp').value;
  const whereValRaw = document.getElementById('qbWhereVal').value.trim();
  const groupBy = document.getElementById('qbGroupBy').value;
  const agg = document.getElementById('qbAgg').value; // may contain __col__ placeholder
  const orderBy = document.getElementById('qbOrderBy').value;
  const orderDir = document.getElementById('qbOrderDir').value || 'ASC';
  const limit = document.getElementById('qbLimit').value;
  const offset = document.getElementById('qbOffset').value;

  const selects = [];
  if (sel.length) selects.push(sel.map(quoteIdent).join(', ')); else selects.push('*');
  if (agg) {
    if (agg.includes('__col__')) {
      const col = groupBy || state.columns[0];
      selects.push(agg.replace(/__col__/g, quoteIdent(col)));
    } else {
      selects.push(agg);
    }
  }

  let sql = `SELECT ${selects.join(', ')} FROM ABR`;

  if (whereCol && whereOp && whereValRaw) {
    let whereExpr = '';
    if (whereOp === 'IN') {
      const vals = whereValRaw.split(',').map(s=>s.trim()).filter(Boolean);
      const formatted = vals.map(v => isNaN(Number(v)) ? `'${v.replace(/'/g, "''")}'` : v).join(', ');
      whereExpr = `${quoteIdent(whereCol)} IN (${formatted})`;
    } else if (whereOp === 'LIKE') {
      whereExpr = `${quoteIdent(whereCol)} LIKE '%${whereValRaw.replace(/'/g, "''")}%'`;
    } else {
      const t = state.types[whereCol];
      const val = (t === 'number' || t === 'boolean') ? whereValRaw : `'${whereValRaw.replace(/'/g, "''")}'`;
      whereExpr = `${quoteIdent(whereCol)} ${whereOp} ${val}`;
    }
    sql += ` WHERE ${whereExpr}`;
  }

  if (groupBy) sql += ` GROUP BY ${quoteIdent(groupBy)}`;
  if (orderBy) sql += ` ORDER BY ${quoteIdent(orderBy)} ${orderDir}`;
  if (limit) sql += ` LIMIT ${limit}`;
  if (offset) sql += ` OFFSET ${offset}`;

  return sql + ';';
}

function resetBuilder() {
  ['qbSelectCols','qbWhereCol','qbWhereOp','qbWhereVal','qbGroupBy','qbAgg','qbOrderBy','qbOrderDir','qbLimit','qbOffset'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'SELECT') el.selectedIndex = 0; else el.value = '';
  });
}

function renderResultsPage() {
  const pageSize = state.pageSize;
  const start = (state.page - 1) * pageSize;
  const pageRows = state.lastResults.slice(start, start + pageSize);
  const table = document.getElementById('resultTable');
  const thead = table.querySelector('thead');
  const tbody = table.querySelector('tbody');

  thead.innerHTML = '';
  tbody.innerHTML = '';

  if (!pageRows.length) {
    document.getElementById('paginationInfo').textContent = 'No rows.';
    document.getElementById('resultInfo').textContent = '';
    return;
  }

  const cols = Object.keys(pageRows[0]);
  const trh = document.createElement('tr');
  cols.forEach(c => {
    const th = document.createElement('th');
    th.textContent = c;
    trh.appendChild(th);
  });
  thead.appendChild(trh);

  pageRows.forEach(r => {
    const tr = document.createElement('tr');
    cols.forEach(c => {
      const td = document.createElement('td');
      const v = r[c];
      td.textContent = v === null || v === undefined ? '' : v;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });

  const total = state.lastResults.length;
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  document.getElementById('paginationInfo').textContent = `Page ${state.page} of ${lastPage}`;
  document.getElementById('resultInfo').textContent = `${humanCount(total)} row(s)`;
}

function runSQL(sql) {
  clearError();
  try {
    // Remove line comments starting with --
    const cleaned = sql
      .split(/\n/)
      .filter(line => !/^\s*--/.test(line))
      .join('\n');
    const stmts = cleaned
      .split(';')
      .map(s => s.trim())
      .filter(Boolean);

    let lastRes = null;
    for (const stmt of stmts) {
      const res = alasql(stmt);
      lastRes = res;
    }
    const res = lastRes;
    if (Array.isArray(res)) {
      state.lastResults = res;
    } else {
      state.lastResults = [{ result: res }];
    }
    state.page = 1;
    renderResultsPage();
  } catch (e) {
    showError(e.message || String(e));
  }
}

function exportCsv() {
  if (!state.lastResults || !state.lastResults.length) return;
  const csv = Papa.unparse(state.lastResults);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'query_results.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function setupEvents() {
  document.getElementById('btnRun').addEventListener('click', () => {
    const sql = document.getElementById('sqlInput').value.trim();
    if (!sql) return;
    runSQL(sql);
  });
  document.getElementById('btnClear').addEventListener('click', () => {
    document.getElementById('sqlInput').value = '';
    state.lastResults = [];
    renderResultsPage();
  });
  document.getElementById('btnExamples').addEventListener('click', () => {
    const first = state.columns[0] || '*';
    const qFirst = first === '*' ? '*' : quoteIdent(first);
    const numericCol = state.columns.find(c => state.types[c] === 'number');
    const qNum = numericCol ? quoteIdent(numericCol) : qFirst;
    const example = `-- Examples\n-- Show a few rows\nSELECT * FROM ABR LIMIT 10;\n\n-- Count rows\nSELECT COUNT(*) AS count FROM ABR;\n\n-- Order by a column\nSELECT * FROM ABR ORDER BY ${qFirst} DESC LIMIT 10;\n\n-- Average of a numeric column\nSELECT AVG(${qNum}) AS avg_${numericCol || 'col'} FROM ABR;`;
    document.getElementById('sqlInput').value = example;
  });
  document.getElementById('btnPrev').addEventListener('click', () => {
    if (state.page > 1) { state.page--; renderResultsPage(); }
  });
  document.getElementById('btnNext').addEventListener('click', () => {
    const total = state.lastResults.length;
    const lastPage = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page < lastPage) { state.page++; renderResultsPage(); }
  });
  document.getElementById('pageSize').addEventListener('change', (e) => {
    state.pageSize = parseInt(e.target.value, 10) || 25;
    state.page = 1;
    renderResultsPage();
  });
  document.getElementById('btnExportCsv').addEventListener('click', exportCsv);

  // Query Builder
  document.getElementById('btnBuildQuery').addEventListener('click', () => {
    const sql = buildSQLFromBuilder();
    document.getElementById('sqlInput').value = sql;
  });
  document.getElementById('btnRunBuilder').addEventListener('click', () => {
    const sql = buildSQLFromBuilder();
    document.getElementById('sqlInput').value = sql;
    runSQL(sql);
  });
  document.getElementById('btnResetBuilder').addEventListener('click', resetBuilder);
}

function loadCSV() {
  return new Promise((resolve, reject) => {
    Papa.parse('ABR.csv', {
      header: true,
      dynamicTyping: false, // we'll infer separately
      skipEmptyLines: 'greedy',
      download: true,
      complete: (results) => {
        const rows = results.data || [];
        // Filter out empty objects possibly from trailing newlines
        const clean = rows.filter(r => Object.keys(r).some(k => r[k] !== null && r[k] !== undefined && r[k] !== ''));
        const columns = results.meta?.fields || (clean[0] ? Object.keys(clean[0]) : []);
        resolve({ rows: clean, columns });
      },
      error: (err) => reject(err),
    });
  });
}

function registerInAlaSQL(rows, columns) {
  // Create database and table dynamically
  alasql('CREATE TABLE ABR');
  // AlaSQL with array of objects: INSERT INTO ABR SELECT * FROM ?
  alasql('INSERT INTO ABR SELECT * FROM ?', [rows]);
}

async function init() {
  try {
    const { rows, columns } = await loadCSV();
    state.columns = columns;
    state.types = inferTypes(rows, columns);
    state.data = coerceRows(rows, state.types);
    updateDatasetMeta();
    populateBuilderFields();
    renderSchemaList();

    registerInAlaSQL(state.data, columns);

    // initial query
    document.getElementById('sqlInput').value = 'SELECT * FROM ABR LIMIT 25;';
    runSQL('SELECT * FROM ABR LIMIT 25;');
  } catch (e) {
    showError('Failed to load ABR.csv: ' + (e.message || e));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  setupEvents();
  init();
});

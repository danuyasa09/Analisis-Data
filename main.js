/* ═══════════════════════════════════════════════════
   WAWASAN AKADEMIK — main.js
   Fetch data dari Flask API (localhost:5000)
═══════════════════════════════════════════════════ */

const API = 'http://localhost:5000/api';

let allStudents = [];
let filteredStudents = [];
let fullTableStudents = [];

// ─── VIEW ROUTER ──────────────────────────────────────────────────────────────
function showView(name) {
  document.querySelectorAll('main').forEach(m => m.classList.add('hidden'));
  document.getElementById('view-' + name).classList.remove('hidden');

  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  const idx = { dashboard: 0, analisis: 1, data: 2 };
  document.querySelectorAll('.nav-link')[idx[name]]?.classList.add('active');

  if (name === 'data') renderFullTable(fullTableStudents);
}

// ─── API STATUS ───────────────────────────────────────────────────────────────
function setApiStatus(ok) {
  const el = document.getElementById('apiStatus');
  const txt = document.getElementById('apiStatusText');
  el.className = 'api-status ' + (ok ? 'ok' : 'err');
  txt.textContent = ok ? 'Terhubung' : 'Tidak terhubung';
}

// ─── CHIP HELPER ──────────────────────────────────────────────────────────────
function rencanaChip(r) {
  const map = {
    'IT': 'chip-it', 'Bisnis': 'chip-bisnis',
    'Pariwisata': 'chip-pariwisata', 'Mesin': 'chip-mesin',
  };
  const cls = map[r] || 'chip-default';
  return `<span class="chip ${cls}">${r || '—'}</span>`;
}

// ─── LOAD ALL DATA ────────────────────────────────────────────────────────────
async function loadAll() {
  try {
    const [siRes, statRes] = await Promise.all([
      fetch(`${API}/siswa`),
      fetch(`${API}/statistik`),
    ]);

    if (!siRes.ok || !statRes.ok) throw new Error('API tidak merespons');

    const siData  = await siRes.json();
    const statData = await statRes.json();

    setApiStatus(true);

    allStudents = siData.data || [];
    filteredStudents = [...allStudents];

    // Ambil rekomendasi untuk setiap siswa (batch analisis)
    await enrichWithRekomendasi(allStudents);

    fullTableStudents = [...allStudents];

    renderStats(statData);
    renderChartRencana(statData.distribusi_rencana);
    renderRekomendasiList(statData.distribusi_rekomendasi);
    renderKelasList(statData.distribusi_kelas);
    renderTable(allStudents);
    renderCsvSiswaCards(allStudents);

  } catch (err) {
    setApiStatus(false);
    console.error('Gagal fetch API:', err);
    showOfflineNotice();
  }
}

// Tambahkan field rekomendasi ke setiap siswa via API
async function enrichWithRekomendasi(students) {
  const promises = students.map(s =>
    fetch(`${API}/analisis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama: s.nama, minat: s.minat || '', rencana: s.rencana || '' }),
    }).then(r => r.json()).catch(() => ({ rekomendasi_utama: '—' }))
  );
  const results = await Promise.all(promises);
  results.forEach((r, i) => {
    students[i].rekomendasi = r.rekomendasi_utama || '—';
  });
}

function showOfflineNotice() {
  const tbody = document.getElementById('tableBody');
  if (tbody) tbody.innerHTML = `
    <tr><td colspan="6" class="loading-row" style="color:var(--warn);">
      ⚠️ Tidak dapat terhubung ke server Flask.
      Pastikan <code>python app.py</code> sudah berjalan di <code>localhost:5000</code>.
    </td></tr>`;
}

// ─── RENDER STATS ─────────────────────────────────────────────────────────────
function renderStats(stat) {
  setText('statTotal', stat.total_siswa ?? '—');

  const rencana = stat.distribusi_rencana || {};
  setText('statIT',     rencana['IT'] ?? 0);
  setText('statBisnis', rencana['Bisnis'] ?? 0);
  setText('statFavorit', shortenJurusan(stat.jurusan_terfavorit ?? '—'));
}

function shortenJurusan(j) {
  const map = {
    'Teknik Informatika':         'Teknik Informatika',
    'Bisnis & Manajemen':         'Bisnis & Manajemen',
    'Desain & Seni Kreatif':      'Desain & Seni',
    'Ilmu Sosial & Komunikasi':   'Ilmu Sosial',
    'Teknik Mesin & Otomotif':    'Teknik Mesin',
    'Olahraga & Kesehatan':       'Olahraga',
    'Pariwisata & Perhotelan':    'Pariwisata',
  };
  return map[j] || j;
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ─── RENDER CHART RENCANA ─────────────────────────────────────────────────────
function renderChartRencana(dist) {
  const el = document.getElementById('chartRencana');
  if (!el || !dist) return;

  const entries = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(...entries.map(e => e[1]), 1);
  const MAX_H = 120;

  el.innerHTML = entries.map(([label, count], i) => {
    const h = Math.max(Math.round(count / maxVal * MAX_H), 4);
    const isAlt = i % 2 === 1;
    return `
      <div class="bar-wrap">
        <div class="bar-outer">
          <div class="bar-inner ${isAlt ? 'alt' : ''}" style="height:${h}px;">
            <span class="bar-value">${count}</span>
          </div>
        </div>
        <span class="bar-label">${label}</span>
      </div>`;
  }).join('');
}

// ─── RENDER REKOMENDASI LIST ──────────────────────────────────────────────────
function renderRekomendasiList(dist) {
  const el = document.getElementById('rekomendasiList');
  if (!el || !dist) return;

  const entries = Object.entries(dist).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(...entries.map(e => e[1]), 1);

  el.innerHTML = entries.map(([label, count]) => `
    <div class="rekom-row">
      <span class="rekom-label">${shortenJurusan(label)}</span>
      <div class="rekom-bar-wrap">
        <div class="rekom-bar" style="width:${Math.round(count / maxVal * 100)}%;"></div>
      </div>
      <span class="rekom-count">${count}</span>
    </div>`).join('');
}

// ─── RENDER KELAS LIST ────────────────────────────────────────────────────────
function renderKelasList(dist) {
  const el = document.getElementById('kelasList');
  if (!el || !dist) return;

  const entries = Object.entries(dist).sort((a, b) => b[1] - a[1]);
  const maxVal = Math.max(...entries.map(e => e[1]), 1);

  el.innerHTML = entries.map(([label, count]) => `
    <div class="rekom-row">
      <span class="rekom-label" style="font-family:'DM Mono',monospace;font-size:.75rem;">${label}</span>
      <div class="rekom-bar-wrap">
        <div class="rekom-bar" style="width:${Math.round(count / maxVal * 100)}%;background:linear-gradient(90deg,var(--accent),rgba(52,211,153,.4));"></div>
      </div>
      <span class="rekom-count">${count}</span>
    </div>`).join('');
}

// ─── RENDER TABLE ─────────────────────────────────────────────────────────────
function renderTable(data) {
  const tbody = document.getElementById('tableBody');
  if (!tbody) return;

  if (!data.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="loading-row">Tidak ada data ditemukan.</td></tr>`;
    return;
  }

  tbody.innerHTML = data.map((s, i) => `
    <tr>
      <td style="font-family:'DM Mono',monospace;font-size:.72rem;color:var(--on-surface-3);">${i + 1}</td>
      <td style="font-weight:600;color:var(--on-surface);">${s.nama || '—'}</td>
      <td style="font-family:'DM Mono',monospace;font-size:.75rem;">${s.kelas || '—'}</td>
      <td class="td-minat">${s.minat || '—'}</td>
      <td>${rencanaChip(s.rencana)}</td>
      <td class="center">
        <span class="rekom-chip">
          <span class="mi sm fill" style="font-size:.8rem;">auto_awesome</span>
          ${s.rekomendasi || '—'}
        </span>
      </td>
    </tr>`).join('');

  setText('showingText', `Menampilkan ${data.length} dari ${allStudents.length} data`);
}

function filterTable(query) {
  const q = query.toLowerCase();
  filteredStudents = allStudents.filter(s =>
    (s.nama || '').toLowerCase().includes(q) ||
    (s.kelas || '').toLowerCase().includes(q) ||
    (s.minat || '').toLowerCase().includes(q) ||
    (s.rencana || '').toLowerCase().includes(q)
  );
  renderTable(filteredStudents);
}

// ─── FULL TABLE (DATA VIEW) ───────────────────────────────────────────────────
function renderFullTable(data) {
  const tbody = document.getElementById('fullTableBody');
  if (!tbody) return;
  tbody.innerHTML = data.map((s, i) => `
    <tr>
      <td style="font-family:'DM Mono',monospace;font-size:.72rem;color:var(--on-surface-3);">${i + 1}</td>
      <td style="font-weight:600;color:var(--on-surface);">${s.nama || '—'}</td>
      <td style="font-family:'DM Mono',monospace;font-size:.75rem;">${s.kelas || '—'}</td>
      <td class="td-minat">${s.minat || '—'}</td>
      <td>${rencanaChip(s.rencana)}</td>
      <td class="center">
        <span class="rekom-chip">
          <span class="mi sm fill" style="font-size:.8rem;">auto_awesome</span>
          ${s.rekomendasi || '—'}
        </span>
      </td>
    </tr>`).join('');
}

function filterTableFull(query) {
  const q = query.toLowerCase();
  const filtered = fullTableStudents.filter(s =>
    (s.nama || '').toLowerCase().includes(q) ||
    (s.kelas || '').toLowerCase().includes(q) ||
    (s.minat || '').toLowerCase().includes(q)
  );
  const tbody = document.getElementById('fullTableBody');
  if (tbody) {
    renderFullTable(filtered);
  }
}

// ─── CSV SISWA CARDS (ANALISIS VIEW) ─────────────────────────────────────────
function renderCsvSiswaCards(students) {
  const el = document.getElementById('csvSiswaList');
  if (!el) return;

  el.innerHTML = students.map(s => `
    <div class="csv-siswa-card" onclick="isiFormDariCsv('${escape(s.nama)}','${escape(s.minat)}','${escape(s.rencana)}')">
      <div class="csv-siswa-name">${s.nama}</div>
      <div class="csv-siswa-kelas">${s.kelas}</div>
      <div class="csv-siswa-minat">${(s.minat || '').substring(0, 80)}${s.minat?.length > 80 ? '...' : ''}</div>
      ${rencanaChip(s.rencana)}
    </div>`).join('');
}

function isiFormDariCsv(nama, minat, rencana) {
  document.getElementById('inpNama').value = unescape(nama);
  document.getElementById('inpMinat').value = unescape(minat);

  const sel = document.getElementById('inpRencana');
  const opts = ['IT', 'Bisnis', 'Pariwisata', 'Mesin', 'PNS'];
  const r = unescape(rencana);
  sel.value = opts.includes(r) ? r : '';

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── ANALISIS ─────────────────────────────────────────────────────────────────
async function jalankanAnalisis() {
  const nama   = document.getElementById('inpNama').value.trim();
  const minat  = document.getElementById('inpMinat').value.trim();
  const rencana = document.getElementById('inpRencana').value;

  if (!minat) {
    alert('Isi dulu kolom Minat & Bakat!');
    return;
  }

  const btn = document.getElementById('btnAnalisis');
  btn.disabled = true;
  btn.innerHTML = '<span class="mi sm" style="animation:spin 1s linear infinite;">sync</span> Menganalisis...';

  try {
    const res = await fetch(`${API}/analisis`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nama, minat, rencana }),
    });
    const data = await res.json();
    tampilkanHasil(data);
  } catch {
    alert('Gagal menghubungi server. Pastikan Flask berjalan.');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<span class="mi sm">psychology</span> Analisis Sekarang';
  }
}

function tampilkanHasil(data) {
  document.getElementById('resultNama').textContent  = data.nama || 'Siswa';
  document.getElementById('resultJurusan').textContent = data.rekomendasi_utama || '—';

  // Top 3 bars
  const top3El = document.getElementById('resultTop3');
  const maxPct = Math.max(...(data.top3 || []).map(t => t.persen), 1);
  top3El.innerHTML = (data.top3 || []).map(t => `
    <div class="top3-row">
      <span class="top3-label">${t.jurusan}</span>
      <div class="top3-bar-track">
        <div class="top3-bar-fill" style="width:${t.persen}%;"></div>
      </div>
      <span class="top3-pct">${t.persen}%</span>
    </div>`).join('');

  document.getElementById('hasilAnalisis').style.display = 'block';
  document.getElementById('hasilAnalisis').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetAnalisis() {
  document.getElementById('inpNama').value = '';
  document.getElementById('inpMinat').value = '';
  document.getElementById('inpRencana').value = '';
  document.getElementById('hasilAnalisis').style.display = 'none';
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
loadAll();

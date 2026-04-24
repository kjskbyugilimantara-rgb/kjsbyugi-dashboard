/* ============================================================================
   KJSB Admin Dashboard — app.js
   Logic: Fetch API, Password Gate, Dynamic Dropdown, Auto-Update Dashboard
   ============================================================================ */

// 🔴 GANTI DENGAN URL WEB APP APPS SCRIPT ANDA (hasil Deploy → Web App)
const API_URL = 'https://script.google.com/macros/s/AKfycbyup30ixAo9ruJxfqRbzz9jZ9tslVM_yqkUXd46YyYhlVaL_byMbMNbMvrHJYN2IoJh/exec';

// 🔐 Password gate untuk tambah pekerjaan
const ADMIN_PASSWORD = '249828';

// ============ STATE ============
const state = {
  dropdowns: null,   // { personil, alat, bidang_usaha, jenis_pekerjaan, tahapan }
  projects: [],
  dataTable: null,
  calendar: null,
  map: null,
  mapMarkers: []
};

// ============ INIT ============
document.addEventListener('DOMContentLoaded', async () => {
  pingApi();
  setupTabs();
  setupEventListeners();

  // Load data awal paralel
  await Promise.all([loadDropdowns(), loadProjects()]);
  initCalendar();
  initMap();
  renderAll();
});

// ============ API ============

/**
 * Fetch GET — pakai mode default, GAS support GET simple request
 */
async function apiGet(action, params = {}) {
  const query = new URLSearchParams({ action, ...params }).toString();
  const res = await fetch(`${API_URL}?${query}`);
  if (!res.ok) throw new Error('GET gagal: ' + res.status);
  return await res.json();
}

/**
 * Fetch POST — WAJIB pakai Content-Type 'text/plain' agar browser tidak
 * melakukan preflight OPTIONS (yang tidak disupport oleh GAS).
 */
async function apiPost(action, payload) {
  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // <<< CORS workaround
    body: JSON.stringify({ action, payload })
  });
  if (!res.ok) throw new Error('POST gagal: ' + res.status);
  return await res.json();
}

async function pingApi() {
  const badge = document.getElementById('apiStatus');
  try {
    const r = await apiGet('ping');
    if (r.status === 'success') {
      badge.textContent = '🟢 API Online';
      badge.className = 'text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-700';
    }
  } catch (e) {
    badge.textContent = '🔴 API Offline';
    badge.className = 'text-xs px-3 py-1 rounded-full bg-red-100 text-red-700';
  }
}

// ============ LOAD DATA ============

async function loadDropdowns() {
  try {
    const r = await apiGet('getDropdowns');
    if (r.status === 'success') {
      state.dropdowns = r.data;
      populateDropdowns();
    } else {
      showToast('Gagal load dropdown: ' + r.message, 'error');
    }
  } catch (e) {
    showToast('Error load dropdown: ' + e.message, 'error');
  }
}

async function loadProjects() {
  try {
    const r = await apiGet('getProjects');
    if (r.status === 'success') {
      state.projects = r.data || [];
    }
  } catch (e) {
    showToast('Error load project: ' + e.message, 'error');
  }
}

// ============ POPULATE DROPDOWN & CHECKLIST ============

function populateDropdowns() {
  const d = state.dropdowns;

  // Dropdown Bidang Usaha
  const selBidang = document.getElementById('selBidang');
  selBidang.innerHTML = '<option value="">-- Pilih Bidang --</option>';
  d.bidang_usaha.forEach(b => {
    selBidang.insertAdjacentHTML('beforeend',
      `<option value="${b.nama_bidang}" data-id="${b.id}">${b.nama_bidang}</option>`);
  });

  // Filter personil di tabel
  const filterP = document.getElementById('filterPersonil');
  filterP.innerHTML = '<option value="">Semua Personil</option>';
  d.personil.forEach(p => {
    filterP.insertAdjacentHTML('beforeend', `<option value="${p.id}">${p.nama}</option>`);
  });

  // Checklist Personil
  const listP = document.getElementById('listPersonil');
  listP.innerHTML = d.personil.map(p => `
    <label class="flex items-center gap-2 text-sm py-1 cursor-pointer hover:bg-slate-50 px-1 rounded">
      <input type="checkbox" name="personil" value="${p.id}" class="accent-sky-600" />
      <span>${p.nama} <span class="text-slate-400 text-xs">— ${p.jabatan}</span></span>
    </label>
  `).join('');

  // Checklist Alat
  const listA = document.getElementById('listAlat');
  listA.innerHTML = d.alat.map(a => `
    <label class="flex items-center gap-2 text-sm py-1 cursor-pointer hover:bg-slate-50 px-1 rounded">
      <input type="checkbox" name="alat" value="${a.id}" class="accent-sky-600" />
      <span>${a.jenis} <strong>${a.merk} ${a.type}</strong> <span class="text-slate-400 text-xs">(SN: ${a.serial_number})</span></span>
    </label>
  `).join('');

  // Update stat
  document.getElementById('statPersonil').textContent = d.personil.length;
}

// Chained dropdown: Bidang → Jenis Pekerjaan
function onBidangChange() {
  const selBidang = document.getElementById('selBidang');
  const selJenis = document.getElementById('selJenis');
  const inpTahapan = document.getElementById('inpTahapanAwal');
  inpTahapan.value = '';

  const selectedOption = selBidang.options[selBidang.selectedIndex];
  const bidangId = selectedOption?.dataset.id;

  if (!bidangId) {
    selJenis.innerHTML = '<option value="">-- Pilih Bidang dulu --</option>';
    selJenis.disabled = true;
    return;
  }

  const jenisList = state.dropdowns.jenis_pekerjaan
    .filter(j => String(j.bidang_usaha_id) === String(bidangId));

  selJenis.innerHTML = '<option value="">-- Pilih Jenis --</option>' +
    jenisList.map(j => `<option value="${j.nama_jenis}" data-id="${j.id}">${j.nama_jenis}</option>`).join('');
  selJenis.disabled = false;
}

// Chained dropdown: Jenis → Tahapan Awal
function onJenisChange() {
  const selJenis = document.getElementById('selJenis');
  const inpTahapan = document.getElementById('inpTahapanAwal');
  const jenisId = selJenis.options[selJenis.selectedIndex]?.dataset.id;

  if (!jenisId) { inpTahapan.value = ''; return; }

  const tahapan = state.dropdowns.tahapan
    .filter(t => String(t.jenis_pekerjaan_id) === String(jenisId))
    .sort((a, b) => Number(a.urutan) - Number(b.urutan));

  inpTahapan.value = tahapan.length ? tahapan[0].nama_tahapan : '(Tahapan belum di-setup di sheet)';
}

// ============ RENDER ============

function renderAll() {
  renderStats();
  renderTable();
  renderCalendar();
  renderMap();
}

function renderStats() {
  const total = state.projects.length;
  const aktif = state.projects.filter(p => p.status === 'Aktif').length;
  const selesai = state.projects.filter(p => p.status === 'Selesai').length;
  document.getElementById('statTotal').textContent = total;
  document.getElementById('statAktif').textContent = aktif;
  document.getElementById('statSelesai').textContent = selesai;
}

function renderTable() {
  const filterPersonilId = document.getElementById('filterPersonil').value;
  const filterStatusVal = document.getElementById('filterStatus').value;

  let rows = state.projects.slice();
  if (filterPersonilId) {
    rows = rows.filter(r => String(r.personil_ids || '').split(',').map(s => s.trim()).includes(String(filterPersonilId)));
  }
  if (filterStatusVal) {
    rows = rows.filter(r => r.status === filterStatusVal);
  }

  // Destroy existing DataTable
  if (state.dataTable) { state.dataTable.destroy(); }
  const tbody = document.querySelector('#tblProject tbody');
  tbody.innerHTML = rows.map(r => {
    const statusClass = r.status === 'Aktif' ? 'badge-aktif'
                      : r.status === 'Selesai' ? 'badge-selesai' : 'badge-tertunda';
    return `
      <tr>
        <td class="font-mono text-xs font-semibold">${r.job_no || ''}</td>
        <td>${escapeHtml(r.nama_klien || '')}</td>
        <td>${escapeHtml(r.jenis_pekerjaan || '')}</td>
        <td><span class="text-sky-700 font-medium">${escapeHtml(r.tahapan_terkini || '-')}</span></td>
        <td class="text-xs">${escapeHtml(r.personil_nama || '')}</td>
        <td class="text-xs">${formatDate(r.tanggal_mulai)} → ${formatDate(r.tanggal_selesai)}</td>
        <td><span class="badge ${statusClass}">${r.status || '-'}</span></td>
        <td><button onclick="openDetail('${r.job_no}')" class="text-sky-600 hover:underline text-xs">Detail</button></td>
      </tr>
    `;
  }).join('');

  state.dataTable = new DataTable('#tblProject', {
    pageLength: 10,
    language: {
      search: '🔍',
      emptyTable: 'Belum ada project',
      paginate: { next: '›', previous: '‹' }
    }
  });
}

function initCalendar() {
  const el = document.getElementById('calendar');
  state.calendar = new FullCalendar.Calendar(el, {
    initialView: 'dayGridMonth',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,listWeek'
    },
    locale: 'id',
    height: 600,
    events: []
  });
  state.calendar.render();
}

function renderCalendar() {
  if (!state.calendar) return;
  const events = state.projects
    .filter(p => p.tanggal_mulai && p.tanggal_selesai)
    .map(p => ({
      title: `${p.job_no} — ${p.nama_klien}`,
      start: p.tanggal_mulai,
      end: addOneDay(p.tanggal_selesai), // FullCalendar treats end as exclusive
      color: p.status === 'Selesai' ? '#10b981' : p.status === 'Tertunda' ? '#f59e0b' : '#0ea5e9',
      extendedProps: { jobNo: p.job_no }
    }));
  state.calendar.removeAllEvents();
  state.calendar.addEventSource(events);
}

function initMap() {
  state.map = L.map('map').setView([-2.5, 118], 5); // Default: Indonesia
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(state.map);
}

function renderMap() {
  if (!state.map) return;
  // Clear existing markers
  state.mapMarkers.forEach(m => state.map.removeLayer(m));
  state.mapMarkers = [];

  const coords = [];
  state.projects.forEach(p => {
    const lat = Number(p.latitude);
    const lng = Number(p.longitude);
    if (!isFinite(lat) || !isFinite(lng) || lat === 0 || lng === 0) return;

    const marker = L.marker([lat, lng]).addTo(state.map);
    marker.bindPopup(`
      <strong>${p.job_no}</strong><br>
      ${escapeHtml(p.nama_klien)}<br>
      <em>${escapeHtml(p.lokasi_nama || '')}</em><br>
      <small>Status: ${p.status}</small>
    `);
    state.mapMarkers.push(marker);
    coords.push([lat, lng]);
  });

  if (coords.length) {
    state.map.fitBounds(coords, { padding: [40, 40], maxZoom: 11 });
  }
}

// ============ PASSWORD GATE ============

function openPassModal() {
  document.getElementById('modalPass').classList.remove('hidden');
  document.getElementById('modalPass').classList.add('flex');
  document.getElementById('inputPass').value = '';
  document.getElementById('errPass').classList.add('hidden');
  setTimeout(() => document.getElementById('inputPass').focus(), 100);
}
function closePassModal() {
  document.getElementById('modalPass').classList.add('hidden');
  document.getElementById('modalPass').classList.remove('flex');
}
function cekPassword() {
  const val = document.getElementById('inputPass').value;
  if (val === ADMIN_PASSWORD) {
    closePassModal();
    openFormModal();
  } else {
    document.getElementById('errPass').classList.remove('hidden');
  }
}

// ============ FORM MODAL ============

function openFormModal() {
  document.getElementById('modalForm').classList.remove('hidden');
  document.getElementById('modalForm').classList.add('flex');
  document.getElementById('formProject').reset();
  document.getElementById('selJenis').disabled = true;
  document.getElementById('selJenis').innerHTML = '<option value="">-- Pilih Bidang dulu --</option>';
  document.getElementById('inpTahapanAwal').value = '';
}
function closeFormModal() {
  document.getElementById('modalForm').classList.add('hidden');
  document.getElementById('modalForm').classList.remove('flex');
}

// ============ SUBMIT FORM ============

async function submitProject(e) {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);

  const personilIds = Array.from(form.querySelectorAll('input[name="personil"]:checked')).map(c => c.value);
  const alatIds = Array.from(form.querySelectorAll('input[name="alat"]:checked')).map(c => c.value);

  if (personilIds.length === 0) {
    showToast('⚠️ Pilih minimal 1 personil', 'error');
    return;
  }

  const payload = {
    nama_klien: fd.get('nama_klien'),
    kontak_klien: fd.get('kontak_klien'),
    nama_badan_usaha: fd.get('nama_badan_usaha'),
    bidang_usaha: fd.get('bidang_usaha'),
    jenis_pekerjaan: fd.get('jenis_pekerjaan'),
    personil_ids: personilIds,
    alat_ids: alatIds,
    lokasi_nama: fd.get('lokasi_nama'),
    latitude: Number(fd.get('latitude')),
    longitude: Number(fd.get('longitude')),
    tanggal_mulai: fd.get('tanggal_mulai'),
    tanggal_selesai: fd.get('tanggal_selesai'),
    keterangan: fd.get('keterangan')
  };

  // Loading state
  const btnText = document.getElementById('btnSubmitText');
  const btnSpin = document.getElementById('btnSubmitSpin');
  const btn = document.getElementById('btnSubmit');
  btn.disabled = true;
  btnText.textContent = 'Menyimpan...';
  btnSpin.classList.remove('hidden');

  try {
    const r = await apiPost('createProject', payload);
    if (r.status === 'success') {
      showToast(`✅ Project ${r.job_no} berhasil dibuat. Email notifikasi dikirim.`, 'success');
      closeFormModal();
      // AUTO-UPDATE: reload data & re-render seluruh dashboard tanpa refresh browser
      await loadProjects();
      renderAll();
    } else {
      showToast('❌ ' + (r.message || 'Gagal menyimpan'), 'error');
    }
  } catch (err) {
    showToast('❌ Error: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btnText.textContent = '💾 Simpan Project';
    btnSpin.classList.add('hidden');
  }
}

// ============ DETAIL MODAL ============

function openDetail(jobNo) {
  const p = state.projects.find(x => x.job_no === jobNo);
  if (!p) return;

  let progres = [];
  try { progres = JSON.parse(p.progres_json || '[]'); } catch (e) {}

  const progresHtml = progres.length ? progres.map((t, idx) => `
    <div class="flex items-center gap-3 py-2 border-b border-slate-100">
      <input type="checkbox" class="accent-emerald-600 w-5 h-5"
             ${t.selesai ? 'checked' : ''}
             onchange="toggleStage('${p.job_no}', ${idx}, this.checked)" />
      <span class="${t.selesai ? 'line-through text-slate-400' : ''}">${t.nama}</span>
    </div>
  `).join('') : '<p class="text-slate-400 text-xs italic">Belum ada tahapan tercatat</p>';

  document.getElementById('detailTitle').textContent = `${p.job_no} — ${p.nama_klien}`;
  document.getElementById('detailBody').innerHTML = `
    <div class="grid grid-cols-2 gap-3 mb-4 text-sm">
      <div><p class="text-slate-500 text-xs">Badan Usaha</p><p>${escapeHtml(p.nama_badan_usaha)}</p></div>
      <div><p class="text-slate-500 text-xs">Bidang Usaha</p><p>${escapeHtml(p.bidang_usaha)}</p></div>
      <div class="col-span-2"><p class="text-slate-500 text-xs">Jenis Pekerjaan</p><p>${escapeHtml(p.jenis_pekerjaan)}</p></div>
      <div><p class="text-slate-500 text-xs">Lokasi</p><p>${escapeHtml(p.lokasi_nama)}</p></div>
      <div><p class="text-slate-500 text-xs">Koordinat</p><p class="font-mono text-xs">${p.latitude}, ${p.longitude}</p></div>
      <div><p class="text-slate-500 text-xs">Periode</p><p>${formatDate(p.tanggal_mulai)} — ${formatDate(p.tanggal_selesai)}</p></div>
      <div><p class="text-slate-500 text-xs">Status</p><p><span class="badge badge-${(p.status||'aktif').toLowerCase()}">${p.status}</span></p></div>
      <div class="col-span-2"><p class="text-slate-500 text-xs">Personil</p><p>${escapeHtml(p.personil_nama)}</p></div>
      <div class="col-span-2"><p class="text-slate-500 text-xs">Alat</p><p>${escapeHtml(p.alat_nama)}</p></div>
      <div class="col-span-2"><p class="text-slate-500 text-xs">Keterangan</p><p>${escapeHtml(p.keterangan || '-')}</p></div>
    </div>
    <div class="mt-4 p-4 bg-slate-50 rounded-lg">
      <h4 class="font-semibold mb-2">📋 Progres Tahapan</h4>
      ${progresHtml}
    </div>
  `;
  document.getElementById('modalDetail').classList.remove('hidden');
  document.getElementById('modalDetail').classList.add('flex');
}
function closeDetailModal() {
  document.getElementById('modalDetail').classList.add('hidden');
  document.getElementById('modalDetail').classList.remove('flex');
}

async function toggleStage(jobNo, idx, selesai) {
  try {
    const r = await apiPost('updateProjectStage', {
      job_no: jobNo,
      tahapan_index: idx,
      selesai: selesai
    });
    if (r.status === 'success') {
      showToast('✅ Tahapan diperbarui', 'success');
      await loadProjects();
      renderAll();
      openDetail(jobNo); // refresh modal
    } else {
      showToast('❌ ' + r.message, 'error');
    }
  } catch (e) {
    showToast('❌ ' + e.message, 'error');
  }
}

// ============ EVENT LISTENERS ============

function setupEventListeners() {
  document.getElementById('btnTambah').addEventListener('click', openPassModal);
  document.getElementById('inputPass').addEventListener('keypress', e => {
    if (e.key === 'Enter') cekPassword();
  });
  document.getElementById('selBidang').addEventListener('change', onBidangChange);
  document.getElementById('selJenis').addEventListener('change', onJenisChange);
  document.getElementById('formProject').addEventListener('submit', submitProject);
  document.getElementById('filterPersonil').addEventListener('change', renderTable);
  document.getElementById('filterStatus').addEventListener('change', renderTable);
}

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => {
        b.classList.remove('tab-active');
        b.classList.add('text-slate-600');
      });
      btn.classList.add('tab-active');
      btn.classList.remove('text-slate-600');

      document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
      document.getElementById('tab-' + btn.dataset.tab).classList.remove('hidden');

      // Re-render map/calendar ketika tab dibuka (fix render bug Leaflet/FC)
      if (btn.dataset.tab === 'kalender' && state.calendar) {
        setTimeout(() => state.calendar.updateSize(), 100);
      }
      if (btn.dataset.tab === 'peta' && state.map) {
        setTimeout(() => state.map.invalidateSize(), 100);
      }
    });
  });
}

// ============ UTILS ============

function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  const bg = type === 'success' ? 'bg-emerald-600' : type === 'error' ? 'bg-red-600' : 'bg-slate-800';
  t.className = `fixed bottom-6 right-6 z-[60] ${bg} text-white px-5 py-3 rounded-lg shadow-lg text-sm`;
  t.textContent = msg;
  t.classList.remove('hidden');
  setTimeout(() => t.classList.add('hidden'), 4000);
}

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function formatDate(s) {
  if (!s) return '-';
  const d = new Date(s);
  if (isNaN(d)) return s;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function addOneDay(dateStr) {
  if (!dateStr) return dateStr;
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

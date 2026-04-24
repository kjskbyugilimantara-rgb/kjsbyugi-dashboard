/* ============================================================================
   KJSB Client Portal — client.js
   Lacak progres project via Job No
   ============================================================================ */

// 🔴 GANTI DENGAN URL WEB APP APPS SCRIPT (sama dengan yang di app.js)
const API_URL = 'https://script.google.com/macros/s/AKfycbyup30ixAo9ruJxfqRbzz9jZ9tslVM_yqkUXd46YyYhlVaL_byMbMNbMvrHJYN2IoJh/exec
';

// ============ INIT ============
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('btnCari').addEventListener('click', cariProject);
  document.getElementById('searchJobNo').addEventListener('keypress', e => {
    if (e.key === 'Enter') cariProject();
  });

  // Support URL param ?job=JOB-2025-0001
  const urlJob = new URLSearchParams(window.location.search).get('job');
  if (urlJob) {
    document.getElementById('searchJobNo').value = urlJob;
    cariProject();
  }
});

// ============ SEARCH ============

async function cariProject() {
  const jobNo = document.getElementById('searchJobNo').value.trim();
  const resultArea = document.getElementById('resultArea');

  if (!jobNo) {
    resultArea.innerHTML = `
      <div class="bg-amber-50 border border-amber-200 text-amber-700 p-4 rounded-xl text-center text-sm">
        ⚠️ Masukkan Job No terlebih dahulu
      </div>`;
    return;
  }

  // Loading state
  resultArea.innerHTML = `
    <div class="bg-white rounded-2xl shadow p-8 text-center">
      <div class="spinner"></div>
      <p class="text-slate-500 text-sm mt-3">Mencari project...</p>
    </div>`;

  try {
    const res = await fetch(`${API_URL}?action=getProjectByJobNo&jobNo=${encodeURIComponent(jobNo)}`);
    const r = await res.json();

    if (r.status === 'success') {
      renderProject(r.data);
    } else {
      resultArea.innerHTML = `
        <div class="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl text-center">
          <div class="text-4xl mb-2">😔</div>
          <p class="font-semibold">Project tidak ditemukan</p>
          <p class="text-sm mt-1">${r.message || 'Pastikan Job No yang Anda masukkan benar.'}</p>
        </div>`;
    }
  } catch (e) {
    resultArea.innerHTML = `
      <div class="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl text-center text-sm">
        ❌ Error koneksi: ${escapeHtml(e.message)}
      </div>`;
  }
}

// ============ RENDER ============

function renderProject(p) {
  const statusClass = p.status === 'Aktif' ? 'badge-aktif'
                    : p.status === 'Selesai' ? 'badge-selesai' : 'badge-tertunda';

  let progres = [];
  try { progres = JSON.parse(p.progres_json || '[]'); } catch (e) {}

  // Tentukan current step: tahapan selesai pertama yang belum selesai
  let currentIdx = progres.findIndex(t => !t.selesai);
  if (currentIdx === -1 && progres.length > 0) currentIdx = progres.length - 1;

  // Hitung persen progres
  const doneCount = progres.filter(t => t.selesai).length;
  const percent = progres.length ? Math.round((doneCount / progres.length) * 100) : 0;

  const timeline = progres.map((t, idx) => {
    const state = t.selesai ? 'done' : (idx === currentIdx ? 'current' : 'pending');
    const lineClass = idx < currentIdx || t.selesai ? 'done' : '';
    const icon = t.selesai ? '✓' : (idx + 1);
    const isLast = idx === progres.length - 1;
    return `
      <div class="relative flex gap-4 pb-6 ${isLast ? '' : ''}">
        ${isLast ? '' : `<div class="step-line ${lineClass}"></div>`}
        <div class="step-dot ${state}">${icon}</div>
        <div class="pt-1 flex-1">
          <p class="font-semibold ${state === 'current' ? 'text-sky-700' : state === 'done' ? 'text-emerald-700' : 'text-slate-500'}">${escapeHtml(t.nama)}</p>
          <p class="text-xs ${state === 'current' ? 'text-sky-500' : 'text-slate-400'}">
            ${state === 'done' ? '✓ Selesai' : state === 'current' ? '⏳ Sedang dikerjakan' : 'Belum dimulai'}
          </p>
        </div>
      </div>`;
  }).join('');

  const resultArea = document.getElementById('resultArea');
  resultArea.innerHTML = `
    <div class="bg-white rounded-2xl shadow-lg overflow-hidden">
      <!-- Header -->
      <div class="bg-gradient-to-r from-sky-600 to-blue-700 text-white p-6">
        <div class="flex items-start justify-between flex-wrap gap-2">
          <div>
            <p class="text-xs text-sky-100 uppercase tracking-wide">Job Number</p>
            <p class="text-2xl font-bold font-mono mt-1">${escapeHtml(p.job_no)}</p>
          </div>
          <span class="badge ${statusClass} bg-white/90">${p.status}</span>
        </div>
        <p class="text-sky-100 text-sm mt-3">${escapeHtml(p.nama_klien || '-')}</p>
      </div>

      <!-- Progres Bar -->
      <div class="p-6 border-b border-slate-100">
        <div class="flex justify-between items-center mb-2">
          <span class="text-sm font-medium text-slate-700">Progres Keseluruhan</span>
          <span class="text-sm font-bold text-sky-600">${percent}%</span>
        </div>
        <div class="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
          <div class="bg-gradient-to-r from-sky-500 to-emerald-500 h-full transition-all" style="width: ${percent}%"></div>
        </div>
        <p class="text-xs text-slate-500 mt-2">${doneCount} dari ${progres.length} tahapan selesai</p>
      </div>

      <!-- Detail Info -->
      <div class="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm border-b border-slate-100">
        <div>
          <p class="text-xs text-slate-500 uppercase">Badan Usaha</p>
          <p class="font-medium text-slate-800">${escapeHtml(p.nama_badan_usaha || '-')}</p>
        </div>
        <div>
          <p class="text-xs text-slate-500 uppercase">Bidang Usaha</p>
          <p class="font-medium text-slate-800">${escapeHtml(p.bidang_usaha || '-')}</p>
        </div>
        <div class="md:col-span-2">
          <p class="text-xs text-slate-500 uppercase">Jenis Pekerjaan</p>
          <p class="font-medium text-slate-800">${escapeHtml(p.jenis_pekerjaan || '-')}</p>
        </div>
        <div>
          <p class="text-xs text-slate-500 uppercase">Lokasi</p>
          <p class="font-medium text-slate-800">${escapeHtml(p.lokasi_nama || '-')}</p>
        </div>
        <div>
          <p class="text-xs text-slate-500 uppercase">Periode</p>
          <p class="font-medium text-slate-800">${formatDate(p.tanggal_mulai)} — ${formatDate(p.tanggal_selesai)}</p>
        </div>
        <div class="md:col-span-2 bg-sky-50 p-3 rounded-lg">
          <p class="text-xs text-sky-600 uppercase font-semibold">Tahapan Terkini</p>
          <p class="text-lg font-bold text-sky-800 mt-1">${escapeHtml(p.tahapan_terkini || '-')}</p>
        </div>
      </div>

      <!-- Timeline -->
      <div class="p-6">
        <h3 class="font-semibold text-slate-700 mb-4">📋 Timeline Tahapan</h3>
        ${progres.length
          ? `<div class="space-y-0">${timeline}</div>`
          : '<p class="text-sm text-slate-400 italic">Belum ada tahapan tercatat untuk project ini.</p>'
        }
      </div>

      <!-- Footer info -->
      <div class="bg-slate-50 p-4 text-center text-xs text-slate-500">
        Data terakhir diperbarui: ${new Date().toLocaleString('id-ID')} •
        Hubungi tim kami jika ada pertanyaan.
      </div>
    </div>
  `;

  // Scroll ke hasil
  resultArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ============ UTILS ============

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

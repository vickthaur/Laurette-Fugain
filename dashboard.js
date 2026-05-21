// ============================================================
//  dashboard.js — Tableau de bord, leaderboard, stats, don
// ============================================================

let profile = null;
let bdsId   = null;

async function initDashboard() {
  showLoading();
  try {
    profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    bdsId = profile.bds_id;

    // Affichage infos hero
    document.getElementById('hero-name').textContent  = profile.full_name || 'Ambassadeur';
    document.getElementById('hero-bds').textContent   = profile.bds?.name || '—';

    // Charge parallèle
    await Promise.all([loadStats(), loadLeaderboard()]);

    // Action rapide depuis URL
    const params = new URLSearchParams(window.location.search);
    if (params.get('action') === 'register') openModal('register-modal');
  } finally { hideLoading(); }
}

// ---------- STATS ----------
async function loadStats() {
  const [natRes, bdsRes, rankRes] = await Promise.all([
    supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('status', 'validated'),
    bdsId ? supabase.from('registrations').select('id', { count: 'exact', head: true }).eq('bds_id', bdsId).eq('status', 'validated') : Promise.resolve({ count: 0 }),
    bdsId ? supabase.from('leaderboard').select('rank').eq('id', bdsId).single() : Promise.resolve({ data: null }),
  ]);
  document.getElementById('stat-national').textContent = natRes.count ?? '—';
  document.getElementById('stat-bds').textContent      = bdsRes.count ?? '—';
  document.getElementById('stat-rank').textContent     = rankRes.data?.rank ? `#${rankRes.data.rank}` : '—';
  document.getElementById('stat-ambas').textContent    = profile.full_name ? '1' : '—';
}

// ---------- LEADERBOARD ----------
async function loadLeaderboard() {
  const { data, error } = await supabase
    .from('leaderboard')
    .select('*')
    .limit(10);
  if (error) { toast('Erreur classement', 'error'); return; }
  renderLeaderboard(data || []);
}

function renderLeaderboard(rows) {
  const container = document.getElementById('leaderboard-list');
  if (!rows.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🏆</div><p>Aucun BDS encore enregistré.</p></div>`;
    return;
  }
  container.innerHTML = rows.map(row => {
    const isCurrent  = row.id === bdsId;
    const rankClass  = row.rank <= 3 ? ` rank-${row.rank}` : '';
    return `
    <div class="lb-card${isCurrent ? ' current' : ''}">
      <div class="rank-badge${rankClass}">${row.rank <= 3 ? ['🥇','🥈','🥉'][row.rank-1] : row.rank}</div>
      <div class="lb-info">
        <div class="lb-name">${sanitize(row.name)}${isCurrent ? ' <span class="tag">Vous</span>' : ''}</div>
        <div class="lb-school">${sanitize(row.school)} · ${sanitize(row.city)}</div>
      </div>
      <div class="lb-score">
        <div class="lb-score-num">${row.total_registrations}</div>
        <div class="lb-score-lbl">inscrits</div>
      </div>
    </div>`;
  }).join('');
}

// ---------- INSCRIPTION DONNEUR ----------
async function submitRegistration() {
  if (!bdsId) { toast('Vous devez être rattaché à un BDS', 'warn'); return; }
  const btn = document.getElementById('register-submit-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';
  try {
    const data = {
      bds_id:          bdsId,
      ambassador_id:   profile.id,
      donor_first_name: document.getElementById('donor-first').value.trim(),
      donor_last_name:  document.getElementById('donor-last').value.trim(),
      donor_email:      document.getElementById('donor-email').value.trim(),
      donor_phone:      document.getElementById('donor-phone').value.trim(),
      donor_birthdate:  document.getElementById('donor-birth').value || null,
      notes:            document.getElementById('donor-notes').value.trim(),
      status:           'pending',
    };
    if (!data.donor_first_name || !data.donor_last_name) { toast('Prénom et nom requis', 'warn'); return; }
    const { error } = await supabase.from('registrations').insert(data);
    if (error) throw error;
    toast(`✅ ${data.donor_first_name} enregistré(e) avec succès !`, 'success');
    closeModal('register-modal');
    clearForm('register-form');
    await loadStats();
    await loadLeaderboard();
  } catch (err) {
    toast(supaError(err), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Enregistrer';
  }
}

// ---------- INIT ----------
document.addEventListener('DOMContentLoaded', initDashboard);

// ============================================================
//  admin.js — Panneau d'administration Laurette Fugain
// ============================================================

let adminProfile = null;
let allBds       = [];
let allUsers     = [];
let allEvents    = [];
let allRegs      = [];
let activeTab    = 'overview';

async function initAdmin() {
  showLoading();
  try {
    adminProfile = await checkAdmin(); // Redirect if not laurette_admin
    if (!adminProfile) return;
    await populateHeader(adminProfile);
    await Promise.all([loadAllBds(), loadAllUsers(), loadAllRegistrations(), loadAllEvents()]);
    renderTab('overview');
  } finally { hideLoading(); }
}

// ---------- DATA LOADING ----------
async function loadAllBds() {
  const { data } = await supabase.from('bds').select('*').order('name');
  allBds = data || [];
}

async function loadAllUsers() {
  const { data } = await supabase
    .from('profiles')
    .select('*, bds:bds_id(name, school)')
    .order('created_at', { ascending: false });
  allUsers = data || [];
}

async function loadAllRegistrations() {
  const { data } = await supabase
    .from('registrations')
    .select('*, bds:bds_id(name), ambassador:ambassador_id(full_name)')
    .order('created_at', { ascending: false });
  allRegs = data || [];
}

async function loadAllEvents() {
  const { data } = await supabase
    .from('events')
    .select('*, bds:bds_id(name, school), creator:created_by(full_name)')
    .order('event_date', { ascending: true });
  allEvents = data || [];
}

// ---------- TABS ----------
function renderTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.admin-tab').forEach(el =>
    el.classList.toggle('active', el.dataset.tab === tab));
  document.querySelectorAll('.admin-section').forEach(el =>
    el.classList.toggle('active', el.id === `tab-${tab}`));

  const renderers = {
    overview:      renderOverview,
    planning:      renderAdminPlanning,
    users:         renderUsers,
    registrations: renderRegistrations,
    bds:           renderBdsList,
  };
  renderers[tab]?.();
}

// ---------- OVERVIEW ----------
function renderOverview() {
  const validated = allRegs.filter(r => r.status === 'validated').length;
  const pending   = allRegs.filter(r => r.status === 'pending').length;
  const upcoming  = allEvents.filter(e => new Date(e.event_date) >= new Date()).length;

  document.getElementById('admin-stat-regs').textContent    = validated;
  document.getElementById('admin-stat-pending').textContent  = pending;
  document.getElementById('admin-stat-bds').textContent      = allBds.length;
  document.getElementById('admin-stat-users').textContent    = allUsers.length;
  document.getElementById('admin-stat-events').textContent   = upcoming;

  // Leaderboard
  const lbContainer = document.getElementById('admin-leaderboard');
  const counts = {};
  allRegs.filter(r => r.status === 'validated').forEach(r => {
    counts[r.bds_id] = (counts[r.bds_id] || 0) + 1;
  });
  const sorted = allBds.map(b => ({ ...b, count: counts[b.id] || 0 }))
    .sort((a, b) => b.count - a.count).slice(0, 8);

  lbContainer.innerHTML = sorted.map((b, i) => `
    <div class="lb-card">
      <div class="rank-badge${i < 3 ? ` rank-${i+1}` : ''}">${i < 3 ? ['🥇','🥈','🥉'][i] : i+1}</div>
      <div class="lb-info"><div class="lb-name">${sanitize(b.name)}</div><div class="lb-school">${sanitize(b.school)}</div></div>
      <div class="lb-score"><div class="lb-score-num">${b.count}</div><div class="lb-score-lbl">validés</div></div>
    </div>`).join('');

  // Pending registrations
  const pendingContainer = document.getElementById('admin-pending-regs');
  const pending_regs = allRegs.filter(r => r.status === 'pending').slice(0, 10);
  if (!pending_regs.length) {
    pendingContainer.innerHTML = `<div class="empty-state" style="padding:24px 0"><div class="empty-icon">✅</div><p>Aucune inscription en attente</p></div>`;
  } else {
    pendingContainer.innerHTML = `<div class="data-table-wrap"><table class="data-table">
      <thead><tr><th>Donneur</th><th>BDS</th><th>Date</th><th>Action</th></tr></thead>
      <tbody>${pending_regs.map(r => `
      <tr>
        <td>${sanitize(r.donor_first_name)} ${sanitize(r.donor_last_name)}</td>
        <td>${sanitize(r.bds?.name || '—')}</td>
        <td>${formatDate(r.created_at)}</td>
        <td>
          <button class="btn btn-sm btn-ghost" style="color:var(--success)" onclick="validateReg('${r.id}')">✅</button>
          <button class="btn btn-sm btn-ghost" style="color:var(--danger)" onclick="rejectReg('${r.id}')">❌</button>
        </td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
}

async function validateReg(id) {
  const { error } = await supabase.from('registrations').update({ status: 'validated' }).eq('id', id);
  if (error) { toast(supaError(error), 'error'); return; }
  toast('Inscription validée ✅', 'success');
  await loadAllRegistrations();
  renderOverview();
}

async function rejectReg(id) {
  confirm('Rejeter cette inscription ?', async () => {
    await supabase.from('registrations').update({ status: 'rejected' }).eq('id', id);
    toast('Inscription rejetée', 'info');
    await loadAllRegistrations();
    renderOverview();
  });
}

// ---------- ADMIN PLANNING ----------
function renderAdminPlanning() {
  const bdsFilter = document.getElementById('admin-planning-bds');
  bdsFilter.innerHTML = `<option value="">Tous les BDS</option>` +
    allBds.map(b => `<option value="${b.id}">${sanitize(b.name)}</option>`).join('');

  renderFilteredEvents(null);

  bdsFilter.addEventListener('change', () => renderFilteredEvents(bdsFilter.value || null));
}

function renderFilteredEvents(bdsId) {
  const now = new Date();
  const events = allEvents.filter(e => {
    const matchBds  = !bdsId || e.bds_id === bdsId;
    const isUpcoming = new Date(e.event_date) >= now;
    return matchBds && isUpcoming;
  }).slice(0, 30);

  const container = document.getElementById('admin-events-list');
  if (!events.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">📅</div><p>Aucun événement à venir</p></div>`;
    return;
  }
  container.innerHTML = `<div class="data-table-wrap"><table class="data-table">
    <thead><tr><th>BDS</th><th>Événement</th><th>Date</th><th>Type</th><th>Statut</th><th></th></tr></thead>
    <tbody>${events.map(e => {
      const type   = EVENT_TYPES[e.type]      || EVENT_TYPES.autre;
      const status = EVENT_STATUSES[e.status] || EVENT_STATUSES.planned;
      return `<tr>
        <td style="font-size:.8rem">${sanitize(e.bds?.name || '—')}</td>
        <td><strong>${sanitize(e.title)}</strong>${e.location ? `<br><small style="color:var(--text-muted)">📍 ${sanitize(e.location)}</small>` : ''}</td>
        <td style="font-size:.8rem;white-space:nowrap">${formatDate(e.event_date)}<br>${formatTime(e.event_date)}</td>
        <td><span class="tag">${type.emoji} ${type.label}</span></td>
        <td><span class="event-status-badge ${status.css}">${status.label}</span></td>
        <td><button class="btn btn-ghost btn-sm" onclick="adminChangeStatus('${e.id}', event)">✏️</button></td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

async function adminChangeStatus(eventId, e) {
  e.stopPropagation();
  const statuses = ['planned','confirmed','completed','cancelled'];
  const current  = allEvents.find(ev => ev.id === eventId)?.status || 'planned';
  const next     = statuses[(statuses.indexOf(current) + 1) % statuses.length];
  await supabase.from('events').update({ status: next }).eq('id', eventId);
  await loadAllEvents();
  renderFilteredEvents(document.getElementById('admin-planning-bds')?.value || null);
}

// ---------- USERS ----------
function renderUsers() {
  const container = document.getElementById('admin-users-list');
  container.innerHTML = `<div class="data-table-wrap"><table class="data-table">
    <thead><tr><th>Nom</th><th>Email</th><th>BDS</th><th>Rôle</th><th>Action</th></tr></thead>
    <tbody>${allUsers.map(u => `
    <tr>
      <td><strong>${sanitize(u.full_name || '—')}</strong></td>
      <td style="font-size:.8rem">${sanitize(u.email)}</td>
      <td style="font-size:.8rem">${sanitize(u.bds?.name || '—')}</td>
      <td><span class="role-badge role-${u.role}">${ROLES[u.role] || u.role}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="openUserEdit('${u.id}')">✏️</button></td>
    </tr>`).join('')}
    </tbody></table></div>`;
}

async function openUserEdit(userId) {
  const user = allUsers.find(u => u.id === userId);
  if (!user) return;
  document.getElementById('edit-user-id').value   = userId;
  document.getElementById('edit-user-name').textContent  = user.full_name || user.email;
  document.getElementById('edit-user-role').value  = user.role;
  const bdsSel = document.getElementById('edit-user-bds');
  bdsSel.innerHTML = `<option value="">— Aucun —</option>` +
    allBds.map(b => `<option value="${b.id}"${b.id === user.bds_id ? ' selected' : ''}>${sanitize(b.name)}</option>`).join('');
  openModal('user-edit-modal');
}

async function saveUserEdit() {
  const userId = document.getElementById('edit-user-id').value;
  const payload = {
    role:   document.getElementById('edit-user-role').value,
    bds_id: document.getElementById('edit-user-bds').value || null,
  };
  const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
  if (error) { toast(supaError(error), 'error'); return; }
  toast('Utilisateur mis à jour ✅', 'success');
  closeModal('user-edit-modal');
  await loadAllUsers();
  renderUsers();
}

// ---------- REGISTRATIONS ----------
function renderRegistrations() {
  const container = document.getElementById('admin-regs-list');
  container.innerHTML = `<div class="data-table-wrap"><table class="data-table">
    <thead><tr><th>Donneur</th><th>BDS</th><th>Ambassadeur</th><th>Date</th><th>Statut</th><th>Action</th></tr></thead>
    <tbody>${allRegs.slice(0, 50).map(r => {
      const statusStyles = { pending:'color:var(--warning)', validated:'color:var(--success)', rejected:'color:var(--danger)' };
      return `<tr>
        <td><strong>${sanitize(r.donor_first_name)} ${sanitize(r.donor_last_name)}</strong>
          ${r.donor_email ? `<br><small style="color:var(--text-muted)">${sanitize(r.donor_email)}</small>` : ''}</td>
        <td style="font-size:.8rem">${sanitize(r.bds?.name || '—')}</td>
        <td style="font-size:.8rem">${sanitize(r.ambassador?.full_name || '—')}</td>
        <td style="font-size:.8rem">${formatDate(r.created_at)}</td>
        <td style="font-size:.8rem;font-weight:700;${statusStyles[r.status]}">${r.status}</td>
        <td>
          ${r.status === 'pending' ? `
          <button class="btn btn-sm btn-ghost" style="color:var(--success)" onclick="validateReg('${r.id}')">✅</button>
          <button class="btn btn-sm btn-ghost" style="color:var(--danger)" onclick="rejectReg('${r.id}')">❌</button>` : '—'}
        </td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}

// ---------- BDS LIST ----------
function renderBdsList() {
  const counts = {};
  allRegs.filter(r => r.status === 'validated').forEach(r => { counts[r.bds_id] = (counts[r.bds_id] || 0) + 1; });
  const container = document.getElementById('admin-bds-list');
  container.innerHTML = `<div class="data-table-wrap"><table class="data-table">
    <thead><tr><th>BDS</th><th>École</th><th>Ville</th><th>Validés</th><th>Action</th></tr></thead>
    <tbody>${allBds.map(b => `
    <tr>
      <td><strong>${sanitize(b.name)}</strong></td>
      <td style="font-size:.8rem">${sanitize(b.school)}</td>
      <td style="font-size:.8rem">${sanitize(b.city)}</td>
      <td><span class="lb-score-num" style="font-size:1rem">${counts[b.id] || 0}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="openBdsEdit('${b.id}')">✏️</button></td>
    </tr>`).join('')}</tbody></table></div>
  <button class="btn btn-purple btn-full mt-16" onclick="openAddBds()">➕ Ajouter un BDS</button>`;
}

async function openAddBds() {
  clearForm('bds-form');
  document.getElementById('bds-form-id').value = '';
  document.getElementById('bds-modal-title').textContent = 'Nouveau BDS';
  openModal('bds-modal');
}

function openBdsEdit(id) {
  const bds = allBds.find(b => b.id === id);
  if (!bds) return;
  document.getElementById('bds-form-id').value = id;
  document.getElementById('bds-modal-title').textContent = 'Modifier le BDS';
  setFormData('bds-form', {
    'bds-name':    bds.name,
    'bds-school':  bds.school,
    'bds-city':    bds.city,
    'bds-region':  bds.region,
    'bds-email':   bds.contact_email,
    'bds-phone':   bds.contact_phone,
  });
  openModal('bds-modal');
}

async function saveBds() {
  const id = document.getElementById('bds-form-id').value;
  const payload = {
    name:          document.getElementById('bds-name').value.trim(),
    school:        document.getElementById('bds-school').value.trim(),
    city:          document.getElementById('bds-city').value.trim(),
    region:        document.getElementById('bds-region').value.trim(),
    contact_email: document.getElementById('bds-email').value.trim(),
    contact_phone: document.getElementById('bds-phone').value.trim(),
  };
  if (!payload.name || !payload.school) { toast('Nom et école requis', 'warn'); return; }
  let error;
  if (id) {
    ({ error } = await supabase.from('bds').update(payload).eq('id', id));
  } else {
    ({ error } = await supabase.from('bds').insert(payload));
  }
  if (error) { toast(supaError(error), 'error'); return; }
  toast('BDS sauvegardé ✅', 'success');
  closeModal('bds-modal');
  await loadAllBds();
  renderBdsList();
}

// ---------- SEARCH USERS ----------
function filterUsers(q) {
  const lower = q.toLowerCase();
  const filtered = allUsers.filter(u =>
    (u.full_name || '').toLowerCase().includes(lower) ||
    u.email.toLowerCase().includes(lower) ||
    (u.bds?.name || '').toLowerCase().includes(lower));
  renderFilteredUsers(filtered);
}

function renderFilteredUsers(users) {
  const container = document.getElementById('admin-users-list');
  container.innerHTML = `<div class="data-table-wrap"><table class="data-table">
    <thead><tr><th>Nom</th><th>Email</th><th>BDS</th><th>Rôle</th><th>Action</th></tr></thead>
    <tbody>${users.map(u => `
    <tr>
      <td>${sanitize(u.full_name || '—')}</td>
      <td style="font-size:.8rem">${sanitize(u.email)}</td>
      <td style="font-size:.8rem">${sanitize(u.bds?.name || '—')}</td>
      <td><span class="role-badge role-${u.role}">${ROLES[u.role] || u.role}</span></td>
      <td><button class="btn btn-ghost btn-sm" onclick="openUserEdit('${u.id}')">✏️</button></td>
    </tr>`).join('')}</tbody></table></div>`;
}

document.addEventListener('DOMContentLoaded', initAdmin);

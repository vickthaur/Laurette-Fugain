// ============================================================
//  profile.js — Profil ambassadeur, BDS, paramètres
// ============================================================

let profile = null;

async function initProfile() {
  showLoading();
  try {
    profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    renderProfile();
    await loadProfileStats();
    await loadBdsSelect();
  } finally { hideLoading(); }
}

function renderProfile() {
  const avatarEl  = document.getElementById('profile-avatar');
  const initChar  = initials(profile.full_name || profile.email);
  avatarEl.textContent = initChar;

  document.getElementById('profile-name').textContent  = profile.full_name  || 'Ambassadeur';
  document.getElementById('profile-role').textContent  = ROLES[profile.role] || profile.role;
  document.getElementById('profile-bds').textContent   = profile.bds?.name  || 'Non rattaché à un BDS';
  document.getElementById('profile-email').textContent = profile.email;
  document.getElementById('profile-phone').textContent = profile.phone || '—';

  // Pré-remplir le formulaire
  setFormData('profile-edit-form', {
    'profile-fullname': profile.full_name || '',
    'profile-phone':    profile.phone     || '',
    'profile-bio':      profile.bio       || '',
  });

  // Admin link
  if (profile.role === 'laurette_admin') {
    document.getElementById('admin-nav-item')?.classList.remove('hidden');
    document.getElementById('admin-settings-link')?.classList.remove('hidden');
  }
}

async function loadProfileStats() {
  const statsEl   = document.getElementById('profile-stats');
  const registRes = await supabase
    .from('registrations')
    .select('id', { count: 'exact', head: true })
    .eq('ambassador_id', profile.id);

  const commsRes = await supabase
    .from('communications')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', profile.id);

  const eventsRes = await supabase
    .from('events')
    .select('id', { count: 'exact', head: true })
    .eq('created_by', profile.id);

  document.getElementById('stat-registrations').textContent = registRes.count ?? 0;
  document.getElementById('stat-events').textContent        = eventsRes.count ?? 0;
  document.getElementById('stat-comms').textContent         = commsRes.count ?? 0;
}

// ---------- BDS SELECT ----------
async function loadBdsSelect() {
  if (profile.role === 'ambassador') {
    // Regular ambassador: show current BDS only
    document.getElementById('bds-info-section').innerHTML = `
      <div class="info-row"><span class="info-icon">🏫</span><span>BDS</span>
        <span class="info-value">${sanitize(profile.bds?.name || 'Non rattaché')}</span></div>
      <div class="info-row"><span class="info-icon">🎓</span><span>École</span>
        <span class="info-value">${sanitize(profile.bds?.school || '—')}</span></div>
      <div class="info-row"><span class="info-icon">📍</span><span>Ville</span>
        <span class="info-value">${sanitize(profile.bds?.city || '—')}</span></div>`;
    return;
  }

  // Admin / BDS admin: can change BDS affiliation
  const { data: bdsAll } = await supabase.from('bds').select('id, name, school').order('name');
  const sel = document.getElementById('profile-bds-select');
  if (!sel || !bdsAll) return;
  sel.innerHTML = `<option value="">— Aucun BDS —</option>` +
    bdsAll.map(b => `<option value="${b.id}"${b.id === profile.bds_id ? ' selected' : ''}>${sanitize(b.name)} — ${sanitize(b.school)}</option>`).join('');
  document.getElementById('bds-select-wrap').classList.remove('hidden');
}

// ---------- SAVE PROFILE ----------
async function saveProfile() {
  const btn = document.getElementById('profile-save-btn');
  btn.disabled = true;
  btn.textContent = 'Sauvegarde…';
  try {
    const payload = {
      full_name: document.getElementById('profile-fullname').value.trim(),
      phone:     document.getElementById('profile-phone').value.trim(),
      bio:       document.getElementById('profile-bio').value.trim(),
    };
    const bdsSel = document.getElementById('profile-bds-select');
    if (bdsSel) payload.bds_id = bdsSel.value || null;

    const { error } = await supabase.from('profiles').update(payload).eq('id', profile.id);
    if (error) throw error;
    clearProfileCache();
    profile = await getProfile(true);
    renderProfile();
    toast('Profil mis à jour ✅', 'success');
    closeModal('profile-edit-modal');
  } catch (err) {
    toast(supaError(err), 'error');
  } finally { btn.disabled = false; btn.textContent = 'Sauvegarder'; }
}

// ---------- CHANGE PASSWORD ----------
async function changePassword() {
  const current = document.getElementById('password-current').value;
  const next    = document.getElementById('password-new').value;
  const confirm = document.getElementById('password-confirm').value;
  if (!current || !next) { toast('Remplissez tous les champs', 'warn'); return; }
  if (next !== confirm)  { toast('Les mots de passe ne correspondent pas', 'warn'); return; }
  if (next.length < 8)   { toast('Minimum 8 caractères', 'warn'); return; }
  try {
    // Re-authenticate then update
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email: profile.email, password: current });
    if (signInErr) throw new Error('Mot de passe actuel incorrect');
    await updatePassword(next);
    toast('Mot de passe modifié ✅', 'success');
    closeModal('password-modal');
    clearForm('password-form');
  } catch (err) {
    toast(err.message || supaError(err), 'error');
  }
}

// ---------- NOTIFICATIONS ----------
async function loadNotifications() {
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', profile.id)
    .order('created_at', { ascending: false })
    .limit(20);

  const container = document.getElementById('notif-list');
  if (!data?.length) {
    container.innerHTML = `<div class="empty-state" style="padding:24px 0">
      <div class="empty-icon">🔔</div><p>Aucune notification</p></div>`;
    return;
  }
  container.innerHTML = data.map(n => `
    <div class="settings-item${n.is_read ? '' : ' card-active'}" onclick="markRead('${n.id}', this)">
      <span class="settings-icon">${{info:'ℹ️',success:'✅',warning:'⚠️',alert:'🚨'}[n.type]||'🔔'}</span>
      <div style="flex:1;min-width:0">
        <div style="font-weight:600;font-size:.9rem">${sanitize(n.title)}</div>
        <div style="font-size:.78rem;color:var(--text-muted)">${sanitize(n.message)}</div>
        <div style="font-size:.7rem;color:var(--text-dim);margin-top:3px">${relativeTime(n.created_at)}</div>
      </div>
    </div>`).join('');

  // Mark all as read
  await supabase.from('notifications').update({ is_read: true }).eq('user_id', profile.id).eq('is_read', false);
  document.getElementById('notif-badge')?.style?.setProperty('display','none');
}

async function markRead(id, el) {
  await supabase.from('notifications').update({ is_read: true }).eq('id', id);
  el.classList.remove('card-active');
}

document.addEventListener('DOMContentLoaded', initProfile);

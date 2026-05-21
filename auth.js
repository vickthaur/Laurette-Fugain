// ============================================================
//  auth.js — Authentication & Session
// ============================================================

let _session  = null;
let _profile  = null;

async function getSession() {
  const { data } = await supabase.auth.getSession();
  _session = data.session;
  return _session;
}

async function getProfile(force = false) {
  if (_profile && !force) return _profile;
  const sess = await getSession();
  if (!sess) return null;
  const { data } = await supabase
    .from('profiles')
    .select('*, bds:bds_id(id, name, school, city, logo_url)')
    .eq('id', sess.user.id)
    .single();
  _profile = data;
  return _profile;
}

async function checkAuth(redirectTo = 'login.html') {
  const sess = await getSession();
  if (!sess) { window.location.href = redirectTo; return null; }
  return getProfile();
}

async function checkAdmin() {
  const p = await getProfile();
  if (!p || p.role !== 'laurette_admin') {
    window.location.href = 'dashboard.html';
    return null;
  }
  return p;
}

async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  _session = data.session;
  _profile = null;
  return data;
}

async function register(email, password, fullName) {
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: { full_name: fullName } }
  });
  if (error) throw error;
  return data;
}

async function logout() {
  await supabase.auth.signOut();
  _session = null;
  _profile = null;
  window.location.href = 'login.html';
}

async function resetPassword(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/login.html?mode=reset',
  });
  if (error) throw error;
}

async function updatePassword(newPassword) {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
}

function clearProfileCache() { _profile = null; }

// Popule le header avec infos utilisateur
async function populateHeader(profile) {
  if (!profile) return;
  const nameEl  = document.getElementById('header-bds-name');
  const labelEl = document.getElementById('header-app-name');
  if (nameEl)  nameEl.textContent  = profile.bds?.name || 'Laurette Fugain';
  if (labelEl) labelEl.textContent = profile.full_name  || 'Ambassadeur';

  const notifCount = await getUnreadNotifCount(profile.id);
  const notifBadge = document.getElementById('notif-badge');
  if (notifBadge) notifBadge.style.display = notifCount > 0 ? 'block' : 'none';
}

async function getUnreadNotifCount(userId) {
  const { count } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_read', false);
  return count || 0;
}

// Marque la nav active selon la page courante
function setActiveNav() {
  const page = window.location.pathname.split('/').pop().replace('.html','');
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
}

function navigateTo(page) {
  window.location.href = page + '.html';
}

// Init auth listener
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    _session = null; _profile = null;
    if (!window.location.pathname.includes('login')) window.location.href = 'login.html';
  }
});

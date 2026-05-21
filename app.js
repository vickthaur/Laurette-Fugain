// ============================================================
//  app.js — Utilitaires globaux (toast, modal, loading, helpers)
// ============================================================

// ---------- TOAST ----------
function toast(message, type = 'info', duration = 3000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const t = document.createElement('div');
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warn: '⚠️' };
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span>${icons[type] || icons.info}</span><span>${message}</span>`;
  container.appendChild(t);
  setTimeout(() => t.remove(), duration + 300);
}

// ---------- LOADING ----------
function showLoading() {
  const el = document.getElementById('loading-overlay');
  if (el) { el.classList.remove('hidden'); }
}
function hideLoading() {
  const el = document.getElementById('loading-overlay');
  if (el) { el.classList.add('hidden'); }
}

// ---------- MODAL ----------
let _activeModal = null;
function openModal(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.classList.add('open');
  _activeModal = overlay;
  document.addEventListener('keydown', onEscClose);
}
function closeModal(id) {
  const overlay = id ? document.getElementById(id) : _activeModal;
  if (!overlay) return;
  overlay.classList.remove('open');
  _activeModal = null;
  document.removeEventListener('keydown', onEscClose);
}
function onEscClose(e) { if (e.key === 'Escape') closeModal(); }

// Click outside modal to close
document.addEventListener('click', (e) => {
  if (_activeModal && e.target === _activeModal) closeModal();
});

// ---------- CONFIRM DIALOG ----------
function confirm(message, onYes) {
  openModal('confirm-modal');
  const msgEl = document.getElementById('confirm-message');
  if (msgEl) msgEl.textContent = message;
  const btn = document.getElementById('confirm-yes-btn');
  if (btn) {
    btn.onclick = () => { closeModal('confirm-modal'); onYes(); };
  }
}

// ---------- DATE HELPERS ----------
function formatDate(iso, opts = {}) {
  if (!iso) return '—';
  const d = new Date(iso);
  const defaults = { day: '2-digit', month: 'short', year: 'numeric' };
  return d.toLocaleDateString('fr-FR', { ...defaults, ...opts });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function toInputDate(iso) {
  if (!iso) return '';
  return new Date(iso).toISOString().slice(0, 16);
}

function relativeTime(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'À l\'instant';
  if (mins < 60) return `Il y a ${mins}min`;
  const h = Math.floor(mins / 60);
  if (h < 24)    return `Il y a ${h}h`;
  const d = Math.floor(h / 24);
  return `Il y a ${d}j`;
}

// ---------- STRING HELPERS ----------
function initials(name = '') {
  return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2) || '?';
}

function truncate(str, len = 80) {
  return str?.length > len ? str.slice(0, len) + '…' : (str || '');
}

function sanitize(str = '') {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

// ---------- FORM HELPERS ----------
function getFormData(formId) {
  const form = document.getElementById(formId);
  if (!form) return {};
  const data = {};
  new FormData(form).forEach((v, k) => data[k] = v);
  return data;
}

function setFormData(formId, data = {}) {
  const form = document.getElementById(formId);
  if (!form) return;
  Object.entries(data).forEach(([k, v]) => {
    const el = form.elements[k];
    if (el && v !== null && v !== undefined) el.value = v;
  });
}

function clearForm(formId) {
  const form = document.getElementById(formId);
  if (form) form.reset();
}

function disableForm(formId, disabled = true) {
  document.querySelectorAll(`#${formId} input, #${formId} textarea, #${formId} select, #${formId} button`)
    .forEach(el => el.disabled = disabled);
}

// ---------- SUPABASE ERROR ----------
function supaError(error, fallback = 'Une erreur est survenue.') {
  console.error(error);
  const msg = error?.message || fallback;
  const MSGS = {
    'Invalid login credentials': 'Email ou mot de passe incorrect.',
    'Email not confirmed': 'Veuillez confirmer votre email.',
    'User already registered': 'Un compte existe déjà avec cet email.',
  };
  return MSGS[msg] || msg;
}

// ---------- PAGINATION ----------
function paginate(items, page, perPage = 10) {
  const start = (page - 1) * perPage;
  return { items: items.slice(start, start + perPage), total: items.length, pages: Math.ceil(items.length / perPage) };
}

// ---------- DEBOUNCE ----------
function debounce(fn, delay = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}

// ---------- INIT GLOBAL EVENTS ----------
document.addEventListener('DOMContentLoaded', () => {
  // Register SW
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(console.warn);
  }
  // Modal close buttons
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });
  // Nav items
  document.querySelectorAll('.nav-item[data-page]').forEach(item => {
    item.addEventListener('click', () => navigateTo(item.dataset.page));
  });
  // Set active nav
  setActiveNav?.();
});

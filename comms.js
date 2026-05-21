// ============================================================
//  comms.js — Communications : liste, composition, envoi
// ============================================================

let profile    = null;
let bdsId      = null;
let allComms   = [];
let contacts   = [];
let selectedContacts = new Set();
let activeFilter = 'all';
let editCommId = null;

async function initComms() {
  showLoading();
  try {
    profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    bdsId = profile.bds_id;
    await Promise.all([loadComms(), loadContacts()]);
  } finally { hideLoading(); }
}

// ---------- LOAD COMMS ----------
async function loadComms() {
  let query = supabase
    .from('communications')
    .select('*, creator:created_by(full_name)')
    .order('created_at', { ascending: false });

  if (profile.role !== 'laurette_admin') query = query.eq('bds_id', bdsId);

  const { data, error } = await query;
  if (error) { toast('Erreur chargement', 'error'); return; }
  allComms = data || [];
  renderComms();
}

function renderComms() {
  const filtered = activeFilter === 'all'
    ? allComms
    : allComms.filter(c => c.status === activeFilter);

  const container = document.getElementById('comms-list');
  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">✉️</div>
      <h3>Aucune communication</h3>
      <p>Créez votre première communication ci-dessous.</p></div>`;
    return;
  }

  container.innerHTML = filtered.map(c => {
    const ch = CHANNELS[c.channel] || CHANNELS.email;
    const statusLabels = { draft: '📝 Brouillon', sent: '✅ Envoyée', scheduled: '🕐 Planifiée' };
    return `
    <div class="comm-card" onclick="openCommDetail('${c.id}')">
      <div class="comm-header">
        <div class="comm-title">${sanitize(c.title)}</div>
        <span class="comm-channel-badge ${ch.css}">${ch.emoji} ${ch.label}</span>
      </div>
      <div class="comm-preview">${sanitize(c.content)}</div>
      <div class="comm-footer">
        <span>${statusLabels[c.status] || c.status}</span>
        <span>👥 ${c.recipient_count} · ${relativeTime(c.created_at)}</span>
      </div>
    </div>`;
  }).join('');
}

// ---------- FILTER ----------
function setFilter(f) {
  activeFilter = f;
  document.querySelectorAll('.filter-chip').forEach(el =>
    el.classList.toggle('active', el.dataset.filter === f));
  renderComms();
}

// ---------- LOAD CONTACTS ----------
async function loadContacts() {
  let query = supabase.from('contacts').select('*').eq('is_active', true).order('name');
  if (profile.role !== 'laurette_admin') query = query.eq('bds_id', bdsId);
  const { data } = await query;
  contacts = data || [];
}

function renderContactPicker() {
  const grid = document.getElementById('contact-grid');
  if (!contacts.length) {
    grid.innerHTML = `<div style="grid-column:1/-1" class="empty-state"><div class="empty-icon">👥</div>
      <p>Aucun contact. Ajoutez-en dans la section contacts.</p></div>`;
    return;
  }
  grid.innerHTML = contacts.map(c => {
    const sel = selectedContacts.has(c.id);
    return `
    <div class="contact-item${sel ? ' selected' : ''}" onclick="toggleContact('${c.id}')">
      <div class="contact-avatar">${initials(c.name)}</div>
      <div style="min-width:0">
        <div class="contact-name">${sanitize(c.name)}</div>
        <div class="contact-type">${CONTACT_TYPES[c.type] || c.type}${c.email ? ` · ${c.email}` : ''}</div>
      </div>
    </div>`;
  }).join('');
  document.getElementById('selected-count').textContent = selectedContacts.size;
}

function toggleContact(id) {
  selectedContacts.has(id) ? selectedContacts.delete(id) : selectedContacts.add(id);
  renderContactPicker();
}

function selectAllContacts() {
  contacts.forEach(c => selectedContacts.add(c.id));
  renderContactPicker();
}
function clearContactSelection() {
  selectedContacts.clear();
  renderContactPicker();
}

// ---------- COMPOSE ----------
function openCompose(templateType = null) {
  if (!bdsId && profile.role !== 'laurette_admin') { toast('Vous devez être rattaché à un BDS', 'warn'); return; }
  editCommId = null;
  selectedContacts.clear();
  clearForm('comm-form');
  if (templateType) applyTemplate(templateType);
  document.getElementById('comm-modal-title').textContent = 'Nouvelle communication';
  renderContactPicker();
  openModal('comm-modal');
}

const TEMPLATES = {
  sensi: {
    title: '💜 Rejoins le registre national !',
    content: `Bonjour !\n\nNous organisons une journée d'inscription au don de moelle osseuse en partenariat avec l'association Laurette Fugain.\n\n📅 Date : [DATE]\n📍 Lieu : [LIEU]\n\nEn 20 minutes, tu peux potentiellement sauver une vie. L'inscription est simple : un frottis de joue suffit !\n\nRéserve ta place dès maintenant.\n\nL'équipe BDS 💜`,
  },
  rappel: {
    title: '⏰ Rappel — Journée don de moelle osseuse',
    content: `Rappel : notre journée d'inscription au don de moelle osseuse a lieu demain !\n\n📅 [DATE] — [HEURE]\n📍 [LIEU]\n\nNe manque pas ce rendez-vous solidaire. On compte sur toi ! 💪\n\nL'équipe BDS`,
  },
  bilan: {
    title: '🏆 Bilan de notre campagne !',
    content: `Merci à tous les participants !\n\nGrâce à vous, [NOMBRE] nouvelles personnes ont rejoint le registre national de don de moelle osseuse.\n\nChaque inscription peut sauver une vie. Vous avez fait une différence réelle. 💜\n\nÀ très bientôt,\nL'équipe BDS`,
  },
};

function applyTemplate(type) {
  const tpl = TEMPLATES[type];
  if (!tpl) return;
  document.getElementById('comm-title').value   = tpl.title;
  document.getElementById('comm-content').value = tpl.content;
}

// ---------- SAVE / SEND ----------
async function saveComm(status = 'draft') {
  const btn = document.getElementById('comm-save-btn');
  btn.disabled = true;
  try {
    const payload = {
      bds_id:          bdsId,
      created_by:      profile.id,
      title:           document.getElementById('comm-title').value.trim(),
      content:         document.getElementById('comm-content').value.trim(),
      channel:         document.getElementById('comm-channel').value,
      status,
      recipient_count: selectedContacts.size,
      scheduled_at:    document.getElementById('comm-schedule').value || null,
      sent_at:         status === 'sent' ? new Date().toISOString() : null,
    };
    if (!payload.title || !payload.content) { toast('Titre et contenu requis', 'warn'); return; }

    let commId;
    if (editCommId) {
      const { error } = await supabase.from('communications').update(payload).eq('id', editCommId);
      if (error) throw error;
      commId = editCommId;
    } else {
      const { data, error } = await supabase.from('communications').insert(payload).select().single();
      if (error) throw error;
      commId = data.id;
    }

    // Insert recipients
    if (selectedContacts.size > 0) {
      const recipients = [...selectedContacts].map(cid => ({ comm_id: commId, contact_id: cid }));
      await supabase.from('comm_recipients').upsert(recipients, { onConflict: 'comm_id,contact_id' });
    }

    toast(status === 'sent' ? `Envoyée à ${selectedContacts.size} contact(s) ✅` : 'Brouillon sauvegardé', 'success');
    closeModal('comm-modal');
    await loadComms();
  } catch (err) {
    toast(supaError(err), 'error');
  } finally { btn.disabled = false; }
}

// ---------- DETAIL ----------
async function openCommDetail(id) {
  const c = allComms.find(x => x.id === id);
  if (!c) return;
  const ch = CHANNELS[c.channel] || CHANNELS.email;
  const { data: recips } = await supabase
    .from('comm_recipients')
    .select('contact:contact_id(name, email, type)')
    .eq('comm_id', id);

  const content = document.getElementById('comm-detail-content');
  content.innerHTML = `
    <div class="flex items-center gap-8 mb-16">
      <span class="comm-channel-badge ${ch.css}">${ch.emoji} ${ch.label}</span>
      <span class="tag">${{ draft:'📝 Brouillon', sent:'✅ Envoyée', scheduled:'🕐 Planifiée' }[c.status] || c.status}</span>
    </div>
    <div class="info-row"><span class="info-icon">📅</span><span>Créée</span><span class="info-value">${formatDateTime(c.created_at)}</span></div>
    ${c.sent_at ? `<div class="info-row"><span class="info-icon">📤</span><span>Envoyée</span><span class="info-value">${formatDateTime(c.sent_at)}</span></div>` : ''}
    <div class="info-row"><span class="info-icon">👥</span><span>Destinataires</span><span class="info-value">${c.recipient_count}</span></div>
    <div class="separator"></div>
    <p style="white-space:pre-wrap;font-size:.88rem;color:var(--text-muted);line-height:1.7">${sanitize(c.content)}</p>
    ${recips?.length ? `
    <div class="separator"></div>
    <div class="section-title"><span class="icon">👥</span> Destinataires</div>
    <div style="display:flex;flex-wrap:wrap;gap:6px">
      ${recips.map(r => `<span class="tag">${sanitize(r.contact?.name || '—')}</span>`).join('')}
    </div>` : ''}
  `;
  document.getElementById('comm-detail-title').textContent = c.title;
  const editBtn = document.getElementById('comm-detail-edit-btn');
  editBtn.onclick = () => { closeModal('comm-detail-modal'); openEditComm(id); };
  editBtn.classList.toggle('hidden', c.status === 'sent');
  openModal('comm-detail-modal');
}

async function openEditComm(id) {
  const c = allComms.find(x => x.id === id);
  if (!c) return;
  editCommId = id;
  selectedContacts.clear();

  const { data: recips } = await supabase.from('comm_recipients').select('contact_id').eq('comm_id', id);
  (recips || []).forEach(r => selectedContacts.add(r.contact_id));

  document.getElementById('comm-modal-title').textContent = 'Modifier la communication';
  setFormData('comm-form', { 'comm-title': c.title, 'comm-content': c.content, 'comm-channel': c.channel });
  renderContactPicker();
  openModal('comm-modal');
}

// ---------- CONTACTS MANAGEMENT ----------
function openAddContact() {
  clearForm('contact-form');
  openModal('contact-modal');
}

async function saveContact() {
  const payload = {
    bds_id: bdsId,
    name:   document.getElementById('contact-name').value.trim(),
    email:  document.getElementById('contact-email').value.trim(),
    phone:  document.getElementById('contact-phone').value.trim(),
    type:   document.getElementById('contact-type').value,
  };
  if (!payload.name) { toast('Nom requis', 'warn'); return; }
  const { error } = await supabase.from('contacts').insert(payload);
  if (error) { toast(supaError(error), 'error'); return; }
  toast('Contact ajouté ✅', 'success');
  closeModal('contact-modal');
  await loadContacts();
  if (document.getElementById('comm-modal')?.classList.contains('open')) renderContactPicker();
}

document.addEventListener('DOMContentLoaded', initComms);

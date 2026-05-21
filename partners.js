// ============================================================
//  partners.js — Partenaires de la campagne
// ============================================================

let _partners    = [];
let _partnerType = 'all';
let _currentPartner = null;

async function initPartners() {
  showLoading();
  try {
    const profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    await loadPartners();
  } finally { hideLoading(); }
}

// ---------- CHARGEMENT ----------
async function loadPartners() {
  const { data, error } = await supabase
    .from('partners')
    .select('*')
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('name');

  if (error) { toast('Erreur chargement partenaires', 'error'); return; }
  _partners = data || [];
  renderPartners();
}

// ---------- FILTRE ----------
function setPartnerFilter(type, btn) {
  _partnerType = type;
  document.querySelectorAll('#partner-filters .chip').forEach(c => c.classList.remove('chip-active'));
  btn.classList.add('chip-active');
  renderPartners();
}

// ---------- RENDU ----------
function renderPartners() {
  const grid = document.getElementById('partners-grid');
  const filtered = _partnerType === 'all'
    ? _partners
    : _partners.filter(p => p.type === _partnerType);

  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state empty-state--full"><div class="empty-icon">🤝</div><p>Aucun partenaire dans cette catégorie.</p></div>`;
    return;
  }

  grid.innerHTML = filtered.map(p => partnerCardHtml(p)).join('');
}

function partnerCardHtml(p) {
  const typeLabels = {
    partner:       'Partenaire',
    sponsor:       'Sponsor',
    media:         'Média',
    institutional: 'Institutionnel',
  };
  const typeClass = {
    partner:       'type-partner',
    sponsor:       'type-sponsor',
    media:         'type-media',
    institutional: 'type-institutional',
  };

  const logoHtml = p.logo_url
    ? `<img src="${escHtml(p.logo_url)}" alt="${escHtml(p.name)}" class="partner-logo" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"/><div class="partner-logo-fallback" style="display:none">${escHtml(p.name.substring(0,2).toUpperCase())}</div>`
    : `<div class="partner-logo-fallback">${escHtml(p.name.substring(0,2).toUpperCase())}</div>`;

  return `
    <div class="partner-card" onclick="openPartnerDetail('${p.id}')">
      <div class="partner-logo-wrap">${logoHtml}</div>
      <div class="partner-card-name">${escHtml(p.name)}</div>
      <div class="partner-type-badge ${typeClass[p.type] || ''}">${typeLabels[p.type] || p.type}</div>
    </div>
  `;
}

// ---------- DÉTAIL ----------
function openPartnerDetail(id) {
  const p = _partners.find(x => x.id === id);
  if (!p) return;
  _currentPartner = p;

  document.getElementById('pd-title').textContent = p.name;

  const typeLabels = {
    partner:'Partenaire', sponsor:'Sponsor', media:'Média', institutional:'Institutionnel'
  };

  const body = document.getElementById('partner-detail-body');
  body.innerHTML = `
    <div class="partner-detail-logo-wrap">
      ${p.logo_url
        ? `<img src="${escHtml(p.logo_url)}" alt="${escHtml(p.name)}" class="partner-detail-logo"/>`
        : `<div class="partner-logo-fallback partner-logo-fallback--lg">${escHtml(p.name.substring(0,2).toUpperCase())}</div>`
      }
    </div>
    ${p.description ? `<p class="partner-description">${escHtml(p.description)}</p>` : ''}
    <div class="partner-detail-meta">
      <div class="profile-info-row">
        <span class="profile-info-label">Type</span>
        <span class="profile-info-value">${typeLabels[p.type] || p.type}</span>
      </div>
      ${p.website ? `
      <div class="profile-info-row">
        <span class="profile-info-label">Site web</span>
        <span class="profile-info-value"><a href="${escHtml(p.website)}" target="_blank" rel="noopener" class="txt-flavy">${escHtml(p.website.replace(/^https?:\/\//, ''))}</a></span>
      </div>` : ''}
      ${p.contact_email ? `
      <div class="profile-info-row">
        <span class="profile-info-label">Contact</span>
        <span class="profile-info-value"><a href="mailto:${escHtml(p.contact_email)}" class="txt-flavy">${escHtml(p.contact_email)}</a></span>
      </div>` : ''}
    </div>
  `;

  // Bouton lien externe
  const linkBtn = document.getElementById('pd-link-btn');
  if (p.website) {
    linkBtn.style.display = '';
    linkBtn.onclick = () => window.open(p.website, '_blank', 'noopener');
  } else {
    linkBtn.style.display = 'none';
  }

  openModal('partner-detail-modal');
}

// ---------- CONTACT PARTENAIRE ----------
function openContactPartnerModal() {
  closeModal('partner-detail-modal');
  openModal('contact-partner-modal');
}

async function sendPartnerContact() {
  const org  = document.getElementById('cp-org').value.trim();
  const name = document.getElementById('cp-name').value.trim();
  const email= document.getElementById('cp-email').value.trim();
  const msg  = document.getElementById('cp-message').value.trim();

  if (!org || !name || !email) { toast('Remplis les champs obligatoires', 'error'); return; }

  showLoading();
  try {
    // Stocke comme contact de type "partner" sans BDS spécifique (bds_id null pour admin)
    // On crée une comm interne pour notifier l'admin
    const { error } = await supabase.from('communications').insert({
      subject: `[Demande partenariat] ${org} — ${name}`,
      body: `Organisation: ${org}\nContact: ${name}\nEmail: ${email}\n\n${msg}`,
      channel: 'email',
      status: 'sent',
      bds_id: null,
      created_by: (await getSession()).user.id,
    });
    if (error) throw error;

    toast('Demande envoyée ! L\'équipe Laurette Fugain vous contactera.', 'success');
    closeModal('contact-partner-modal');
    // Réinitialiser le form
    ['cp-org','cp-name','cp-email','cp-message'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  } catch(e) {
    toast(e.message || 'Erreur lors de l\'envoi', 'error');
  } finally { hideLoading(); }
}

// ---------- UTILS ----------
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

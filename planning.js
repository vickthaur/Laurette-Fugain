// ============================================================
//  planning.js — Calendrier et gestion d'événements
// ============================================================

let profile      = null;
let bdsId        = null;
let currentDate  = new Date();
let selectedDate = new Date();
let allEvents    = [];
let editEventId  = null;
let viewBdsId    = null; // Admin: BDS sélectionné

async function initPlanning() {
  showLoading();
  try {
    profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    bdsId = profile.bds_id;

    // Admin: selector de BDS
    if (profile.role === 'laurette_admin') {
      document.getElementById('admin-bds-bar').classList.remove('hidden');
      await loadBdsList();
      viewBdsId = null; // voir tous par défaut
    } else {
      viewBdsId = bdsId;
    }

    renderCalendar();
    await loadEvents();
  } finally { hideLoading(); }
}

// ---------- BDS LIST (admin) ----------
async function loadBdsList() {
  const { data } = await supabase.from('bds').select('id, name, school').order('name');
  const sel = document.getElementById('admin-bds-select');
  if (!sel || !data) return;
  sel.innerHTML = `<option value="">Tous les BDS</option>` +
    data.map(b => `<option value="${b.id}">${sanitize(b.name)} — ${sanitize(b.school)}</option>`).join('');
  sel.addEventListener('change', async () => {
    viewBdsId = sel.value || null;
    await loadEvents();
    renderDayEvents();
  });
}

// ---------- CALENDAR ----------
function renderCalendar() {
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();
  document.getElementById('cal-month-label').textContent = `${MONTHS_FR[m]} ${y}`;

  const grid = document.getElementById('calendar-grid');
  const first = new Date(y, m, 1);
  const last  = new Date(y, m + 1, 0);
  // Start from Monday
  let startDay = (first.getDay() + 6) % 7;
  const cells = [];

  // Days from previous month
  for (let i = startDay - 1; i >= 0; i--) {
    const d = new Date(y, m, -i);
    cells.push({ date: d, other: true });
  }
  // Days of current month
  for (let d = 1; d <= last.getDate(); d++) cells.push({ date: new Date(y, m, d), other: false });
  // Days from next month to fill 6 rows
  let fill = 42 - cells.length;
  for (let i = 1; i <= fill; i++) cells.push({ date: new Date(y, m + 1, i), other: true });

  const today = new Date(); today.setHours(0,0,0,0);
  grid.innerHTML = cells.map(({ date, other }) => {
    const isToday    = !other && date.getTime() === today.getTime();
    const isSelected = date.toDateString() === selectedDate.toDateString();
    const hasEvents  = allEvents.some(e => sameDay(new Date(e.event_date), date));
    let cls = 'cal-day';
    if (other)      cls += ' other-month';
    if (isToday)    cls += ' today';
    if (isSelected) cls += ' selected';
    if (hasEvents)  cls += ' has-events';
    return `<div class="${cls}" data-date="${date.toISOString()}">${date.getDate()}</div>`;
  }).join('');

  grid.querySelectorAll('.cal-day:not(.other-month)').forEach(cell => {
    cell.addEventListener('click', () => {
      selectedDate = new Date(cell.dataset.date);
      renderCalendar();
      renderDayEvents();
    });
  });
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth()    === b.getMonth()    &&
         a.getDate()     === b.getDate();
}

// ---------- EVENTS ----------
async function loadEvents() {
  let query = supabase
    .from('events')
    .select('*, bds:bds_id(name, school), creator:created_by(full_name)')
    .order('event_date');

  if (viewBdsId) query = query.eq('bds_id', viewBdsId);

  const { data, error } = await query;
  if (error) { toast('Erreur chargement planning', 'error'); return; }
  allEvents = data || [];
  renderCalendar();
  renderDayEvents();
}

function renderDayEvents() {
  const container  = document.getElementById('event-list');
  const dayTitle   = document.getElementById('day-events-title');
  const dayEvents  = allEvents.filter(e => sameDay(new Date(e.event_date), selectedDate));

  dayTitle.textContent = `${selectedDate.getDate()} ${MONTHS_FR[selectedDate.getMonth()]} ${selectedDate.getFullYear()}`;

  if (!dayEvents.length) {
    container.innerHTML = `<div class="empty-state" style="padding:32px 0">
      <div class="empty-icon">📭</div>
      <p>Aucun événement ce jour.</p>
    </div>`;
    return;
  }

  container.innerHTML = dayEvents.map(ev => {
    const type   = EVENT_TYPES[ev.type]   || EVENT_TYPES.autre;
    const status = EVENT_STATUSES[ev.status] || EVENT_STATUSES.planned;
    const canEdit = profile.role === 'laurette_admin' || ev.created_by === profile.id ||
                    (profile.role === 'bds_admin' && ev.bds_id === bdsId);
    return `
    <div class="event-card" onclick="openEventDetail('${ev.id}')">
      <div class="event-type-dot ${type.css}"></div>
      <div class="event-info">
        <div class="event-title">${sanitize(ev.title)}</div>
        <div class="event-meta">
          <span>⏰ ${formatTime(ev.event_date)}</span>
          ${ev.location ? `<span>📍 ${sanitize(ev.location)}</span>` : ''}
          ${profile.role === 'laurette_admin' ? `<span>🏫 ${sanitize(ev.bds?.name || '')}</span>` : ''}
        </div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center">
          <span class="event-status-badge ${status.css}">${status.label}</span>
          <span class="tag">${type.emoji} ${type.label}</span>
          ${canEdit ? `<button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="event.stopPropagation();openEditEvent('${ev.id}')">✏️ Modifier</button>` : ''}
        </div>
      </div>
    </div>`;
  }).join('');
}

// ---------- EVENT DETAIL ----------
function openEventDetail(id) {
  const ev = allEvents.find(e => e.id === id);
  if (!ev) return;
  const type   = EVENT_TYPES[ev.type]   || EVENT_TYPES.autre;
  const status = EVENT_STATUSES[ev.status] || EVENT_STATUSES.planned;
  const content = document.getElementById('event-detail-content');
  content.innerHTML = `
    <div class="flex items-center gap-8 mb-16">
      <span class="event-status-badge ${status.css}">${status.label}</span>
      <span class="tag">${type.emoji} ${type.label}</span>
    </div>
    <div class="info-row"><span class="info-icon">📅</span><span>Date</span><span class="info-value">${formatDate(ev.event_date)}</span></div>
    <div class="info-row"><span class="info-icon">⏰</span><span>Heure</span><span class="info-value">${formatTime(ev.event_date)}${ev.end_date ? ' → ' + formatTime(ev.end_date) : ''}</span></div>
    ${ev.location ? `<div class="info-row"><span class="info-icon">📍</span><span>Lieu</span><span class="info-value">${sanitize(ev.location)}</span></div>` : ''}
    ${ev.expected_registrations ? `<div class="info-row"><span class="info-icon">🎯</span><span>Objectif</span><span class="info-value">${ev.expected_registrations} inscriptions</span></div>` : ''}
    ${ev.actual_registrations   ? `<div class="info-row"><span class="info-icon">✅</span><span>Réalisé</span><span class="info-value">${ev.actual_registrations} inscriptions</span></div>` : ''}
    ${ev.description ? `<div class="separator"></div><p style="color:var(--text-muted);font-size:.88rem">${sanitize(ev.description)}</p>` : ''}
    ${ev.notes ? `<div class="separator"></div><p style="color:var(--text-dim);font-size:.8rem">📝 ${sanitize(ev.notes)}</p>` : ''}
    <div class="separator"></div>
    <p style="color:var(--text-dim);font-size:.75rem">Créé par ${sanitize(ev.creator?.full_name || 'Inconnu')} · ${relativeTime(ev.created_at)}</p>
  `;
  document.getElementById('event-detail-title').textContent = ev.title;
  openModal('event-detail-modal');
}

// ---------- ADD / EDIT EVENT ----------
function openAddEvent() {
  if (!bdsId && profile.role !== 'laurette_admin') { toast('Vous devez être rattaché à un BDS', 'warn'); return; }
  editEventId = null;
  clearForm('event-form');
  // Pré-remplir la date sélectionnée
  const dt = document.getElementById('event-date');
  if (dt) {
    const d = new Date(selectedDate);
    d.setHours(10, 0, 0, 0);
    dt.value = toInputDate(d.toISOString());
  }
  document.getElementById('event-modal-title').textContent = 'Nouvel événement';
  document.getElementById('event-delete-btn').classList.add('hidden');
  openModal('event-modal');
}

function openEditEvent(id) {
  const ev = allEvents.find(e => e.id === id);
  if (!ev) return;
  editEventId = id;
  document.getElementById('event-modal-title').textContent = 'Modifier l\'événement';
  document.getElementById('event-delete-btn').classList.remove('hidden');
  setFormData('event-form', {
    'event-title':    ev.title,
    'event-type':     ev.type,
    'event-status':   ev.status,
    'event-date':     toInputDate(ev.event_date),
    'event-end-date': ev.end_date ? toInputDate(ev.end_date) : '',
    'event-location': ev.location,
    'event-expected': ev.expected_registrations,
    'event-actual':   ev.actual_registrations,
    'event-desc':     ev.description,
    'event-notes':    ev.notes,
  });
  closeModal('event-detail-modal');
  openModal('event-modal');
}

async function saveEvent() {
  const btn = document.getElementById('event-save-btn');
  btn.disabled = true;
  try {
    const payload = {
      bds_id:                 viewBdsId || bdsId,
      created_by:             profile.id,
      title:                  document.getElementById('event-title').value.trim(),
      type:                   document.getElementById('event-type').value,
      status:                 document.getElementById('event-status').value,
      event_date:             document.getElementById('event-date').value,
      end_date:               document.getElementById('event-end-date').value || null,
      location:               document.getElementById('event-location').value.trim(),
      expected_registrations: parseInt(document.getElementById('event-expected').value) || 0,
      actual_registrations:   parseInt(document.getElementById('event-actual').value)   || 0,
      description:            document.getElementById('event-desc').value.trim(),
      notes:                  document.getElementById('event-notes').value.trim(),
    };
    if (!payload.title || !payload.event_date) { toast('Titre et date requis', 'warn'); return; }

    let error;
    if (editEventId) {
      ({ error } = await supabase.from('events').update(payload).eq('id', editEventId));
    } else {
      ({ error } = await supabase.from('events').insert(payload));
    }
    if (error) throw error;
    toast(editEventId ? 'Événement modifié ✅' : 'Événement créé ✅', 'success');
    closeModal('event-modal');
    await loadEvents();
  } catch (err) {
    toast(supaError(err), 'error');
  } finally { btn.disabled = false; }
}

async function deleteEvent() {
  if (!editEventId) return;
  confirm('Supprimer cet événement ?', async () => {
    const { error } = await supabase.from('events').delete().eq('id', editEventId);
    if (error) { toast(supaError(err), 'error'); return; }
    toast('Événement supprimé', 'info');
    closeModal('event-modal');
    await loadEvents();
  });
}

// Calendar navigation
function prevMonth() { currentDate.setMonth(currentDate.getMonth() - 1); renderCalendar(); }
function nextMonth() { currentDate.setMonth(currentDate.getMonth() + 1); renderCalendar(); }

document.addEventListener('DOMContentLoaded', initPlanning);

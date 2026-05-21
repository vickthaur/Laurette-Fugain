// ============================================================
//  faq.js — FAQ avec catégories, recherche et accordéon
// ============================================================

let faqItems    = [];
let activeCategory = 'all';
let searchQuery    = '';

async function initFaq() {
  showLoading();
  try {
    const profile = await checkAuth();
    if (!profile) return;
    await populateHeader(profile);
    await loadFaq();
  } finally { hideLoading(); }
}

async function loadFaq() {
  const { data, error } = await supabase
    .from('faq_items')
    .select('*')
    .eq('is_active', true)
    .order('order_index');
  if (error) { toast('Erreur chargement FAQ', 'error'); return; }
  faqItems = data || [];
  renderCategoryBadges();
  renderFaq();
}

function renderCategoryBadges() {
  const container = document.getElementById('faq-categories');
  const cats = ['all', ...new Set(faqItems.map(f => f.category))];
  container.innerHTML = cats.map(c => `
    <button class="cat-chip${c === activeCategory ? ' active' : ''}" onclick="setFaqCategory('${c}')">
      ${c === 'all' ? '🌐 Tous' : (FAQ_CATS[c] || c)}
    </button>`).join('');
}

function setFaqCategory(cat) {
  activeCategory = cat;
  document.querySelectorAll('.cat-chip').forEach(el =>
    el.classList.toggle('active', el.textContent.includes(FAQ_CATS[cat] || cat) || (cat === 'all' && el.textContent.includes('Tous'))));
  renderFaq();
}

function setFaqSearch(q) {
  searchQuery = q.toLowerCase();
  renderFaq();
}

function renderFaq() {
  const items = faqItems.filter(f => {
    const matchCat    = activeCategory === 'all' || f.category === activeCategory;
    const matchSearch = !searchQuery ||
      f.question.toLowerCase().includes(searchQuery) ||
      f.answer.toLowerCase().includes(searchQuery);
    return matchCat && matchSearch;
  });

  const container = document.getElementById('faq-accordion');
  if (!items.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🔍</div>
      <h3>Aucun résultat</h3><p>Essayez un autre terme ou une autre catégorie.</p></div>`;
    return;
  }

  container.innerHTML = items.map((f, i) => `
    <div class="faq-item" id="faq-${i}">
      <div class="faq-question" onclick="toggleFaq('faq-${i}')">
        <span>${sanitize(f.question)}</span>
        <span class="faq-chevron">▼</span>
      </div>
      <div class="faq-answer">${sanitize(f.answer)}</div>
    </div>`).join('');
}

function toggleFaq(id) {
  const item = document.getElementById(id);
  if (!item) return;
  const isOpen = item.classList.contains('open');
  // Close all
  document.querySelectorAll('.faq-item.open').forEach(el => el.classList.remove('open'));
  // Open this one if it was closed
  if (!isOpen) item.classList.add('open');
}

document.addEventListener('DOMContentLoaded', initFaq);

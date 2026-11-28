// Boot and render for Friday Verdict. Loads the checked deals once,
// then renders from the URL alone: the query string carries the search
// and filters (?q=&cat=&store=&min=&verdict=&sort=) and the hash carries
// the view (#/ for the list, #/deal/<id> for one deal, #/compare for the
// cross-store comparison page). Changing a control rewrites the query
// string in place, so every filtered view is a plain shareable URL.
//
// window.__shotReady is false while a view renders and true once it is
// on screen, so a screenshot script knows when to capture.

import { applyFilters, sortDeals, distinctValues } from './filters.js';
import { buildCompareGroups, groupSummary } from './compare.js';
import { verdictLabel, verdictClass, verdictNote } from './verdict.js';

const app = document.getElementById('app');
const statsBar = document.getElementById('stats');
const resultCount = document.getElementById('result-count');

let deals = [];
let compareGroups = [];

export function money(value) {
  const fixed = Number(value).toFixed(2);
  return '$' + fixed.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function shortName(product, length) {
  const text = String(product || '');
  return text.length > length ? text.slice(0, length - 1).trimEnd() + '…' : text;
}

const ICONS = {
  TV: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="3" width="14" height="9" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 14h4" stroke="currentColor" stroke-width="1.4"/></svg>',
  Audio:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="2" y="9" width="3" height="5" rx="1" fill="currentColor"/><rect x="11" y="9" width="3" height="5" rx="1" fill="currentColor"/></svg>',
  Laptop:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M1 13h14" stroke="currentColor" stroke-width="1.4"/></svg>',
  'Smart Home':
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8 8 2l6 6v6H2z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6 14v-4h4v4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  Kitchen:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6h10v2a5 5 0 0 1-10 0z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 3V2M5 13h6" stroke="currentColor" stroke-width="1.4"/></svg>',
  Vacuum:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="11" r="3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M7 9 13 3M13 3h-3M13 3v3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  Console:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="5" width="14" height="7" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 7v3M3.5 8.5h3M11 8h.01M12.5 9.5h.01" stroke="currentColor" stroke-width="1.4"/></svg>',
  Fashion:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2 2 4l1.5 2L5 5.5V14h6V5.5l1.5.5L14 4 10 2a2 2 0 0 1-4 0z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  Toys:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="8" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="9" y="8" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="5.5" y="3" width="5" height="5" rx="1" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  'Video Games':
    '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1" y="4" width="14" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 7.5 9 8.5l-2.5 1z" fill="currentColor"/><path d="M11 7h.01M12.5 9h.01" stroke="currentColor" stroke-width="1.4"/></svg>',
  Beauty:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v2M5 6h6l-.7 8H5.7z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.5 4h3" stroke="currentColor" stroke-width="1.4"/></svg>',
  Home:
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 9V6a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4 10v3M12 10v3M4 13h8" stroke="currentColor" stroke-width="1.4"/></svg>',
};

export function categoryIcon(category) {
  return ICONS[category] || ICONS.TV;
}

export function readState() {
  const params = new URLSearchParams(location.search);
  return {
    q: params.get('q') || '',
    cat: params.get('cat') || '',
    store: params.get('store') || '',
    min: params.get('min') || '',
    verdict: params.get('verdict') || '',
    sort: params.get('sort') || 'discount',
  };
}

export function stateToQuery(state) {
  const params = new URLSearchParams();
  if (state.q) params.set('q', state.q);
  if (state.cat) params.set('cat', state.cat);
  if (state.store) params.set('store', state.store);
  if (state.min) params.set('min', state.min);
  if (state.verdict) params.set('verdict', state.verdict);
  if (state.sort && state.sort !== 'discount') params.set('sort', state.sort);
  const text = params.toString();
  return text ? '?' + text : '';
}

function dealCard(deal) {
  const pct = Math.round(deal.discount_pct);
  return (
    '<article class="deal-card">' +
    '<div class="card-top"><span class="cat"><span class="cat-icon">' +
    categoryIcon(deal.category) +
    '</span>' +
    escapeHtml(deal.category) +
    '</span><span class="badge ' +
    verdictClass(deal.verdict) +
    '">' +
    escapeHtml(verdictLabel(deal.verdict)) +
    '</span></div>' +
    '<h3 class="card-title"><a href="#/deal/' +
    encodeURIComponent(deal.id) +
    '">' +
    escapeHtml(deal.product) +
    '</a></h3>' +
    '<p class="card-prices"><span class="sale">' +
    money(deal.sale_price) +
    '</span> <s class="usual">' +
    money(deal.usual_price) +
    '</s> <span class="pct">-' +
    pct +
    '%</span></p>' +
    '<p class="card-save">Save ' +
    money(deal.save_usd) +
    ' at ' +
    escapeHtml(deal.store) +
    '</p>' +
    '<p class="card-meta">Checked ' +
    escapeHtml(deal.checked_at_wib) +
    ' · ' +
    escapeHtml(deal.source) +
    '</p>' +
    '<p class="card-links"><a class="store-link" href="' +
    escapeHtml(deal.url) +
    '" target="_blank" rel="noopener">View at ' +
    escapeHtml(deal.store) +
    ' ↗</a> <a class="detail-link" href="#/deal/' +
    encodeURIComponent(deal.id) +
    '">Details</a></p>' +
    '</article>'
  );
}

function leaderboardHtml(top) {
  const items = top
    .map(
      (deal, index) =>
        '<li><a href="#/deal/' +
        encodeURIComponent(deal.id) +
        '"><span class="rank">' +
        (index + 1) +
        '</span><span class="lb-text"><span class="lb-name">' +
        escapeHtml(shortName(deal.product, 52)) +
        '</span><span class="lb-sub">' +
        escapeHtml(deal.store) +
        ' · ' +
        money(deal.sale_price) +
        ' · save ' +
        money(deal.save_usd) +
        '</span></span><span class="lb-pct">-' +
        Math.round(deal.discount_pct) +
        '%</span></a></li>',
    )
    .join('');
  return (
    '<section class="leaderboard" aria-label="Biggest drops">' +
    '<h2>Biggest drops</h2><ol class="lb-list">' +
    items +
    '</ol></section>'
  );
}

function compareTable(group) {
  const summary = groupSummary(group);
  const rows = group.rows
    .map((row, index) => {
      const best = index === 0 ? '<span class="best-tag">Best price</span> ' : '';
      const detail = row.dealId
        ? ' <a class="detail-link" href="#/deal/' +
          encodeURIComponent(row.dealId) +
          '">Details</a>'
        : ' <span class="ext-note">price listed elsewhere</span>';
      return (
        '<tr><td>' +
        best +
        escapeHtml(row.store) +
        '</td><td class="num">' +
        money(row.price) +
        '</td><td><a class="store-link" href="' +
        escapeHtml(row.url) +
        '" target="_blank" rel="noopener">View at ' +
        escapeHtml(row.store) +
        ' ↗</a>' +
        detail +
        '</td></tr>'
      );
    })
    .join('');
  const saving =
    summary.difference > 0
      ? '<p class="compare-saving">Cheapest beats dearest by ' +
        money(summary.difference) +
        '.</p>'
      : '<p class="compare-saving">All stores match at ' +
        money(summary.cheapest.price) +
        '.</p>';
  return (
    '<article class="compare-group"><h3>' +
    escapeHtml(group.title) +
    '</h3>' +
    saving +
    '<table class="compare-table"><thead><tr><th>Store</th><th>Price</th><th>Link</th></tr></thead><tbody>' +
    rows +
    '</tbody></table></article>'
  );
}

function compareSection(groups) {
  if (groups.length === 0) return '';
  return (
    '<section class="compare-section" id="compare">' +
    '<h2>Same product, different stores</h2>' +
    '<p class="section-note">' +
    groups.length +
    ' products found at two or more stores. Prices are the sale prices we checked on 28 Nov 2026; the cheapest row wins.</p>' +
    groups.map(compareTable).join('') +
    '</section>'
  );
}

function renderStats() {
  const totalSaved = deals.reduce((sum, d) => sum + d.save_usd, 0);
  const stores = new Set(deals.map((d) => d.store)).size;
  const newLow = deals.filter((d) => d.verdict === 'NEW LOW').length;
  statsBar.innerHTML =
    '<span><strong>' +
    deals.length +
    '</strong> deals</span>' +
    '<span><strong>' +
    money(totalSaved) +
    '</strong> total saved</span>' +
    '<span><strong>' +
    stores +
    '</strong> stores</span>' +
    '<span><strong>' +
    newLow +
    '</strong> new lows</span>' +
    '<span>Checked <strong>28 Nov 2026</strong></span>';
}

function fillSelects() {
  const state = readState();
  const catSelect = document.getElementById('filter-cat');
  const storeSelect = document.getElementById('filter-store');
  const minSelect = document.getElementById('filter-min');
  const verdictSelect = document.getElementById('filter-verdict');
  const sortSelect = document.getElementById('sort');
  const searchInput = document.getElementById('search');

  for (const cat of distinctValues(deals, 'category')) {
    const option = document.createElement('option');
    option.value = cat;
    option.textContent = cat;
    catSelect.appendChild(option);
  }
  for (const store of distinctValues(deals, 'store')) {
    const option = document.createElement('option');
    option.value = store;
    option.textContent = store;
    storeSelect.appendChild(option);
  }
  catSelect.value = state.cat;
  storeSelect.value = state.store;
  minSelect.value = state.min;
  verdictSelect.value = state.verdict;
  sortSelect.value = state.sort;
  searchInput.value = state.q;
}

function renderHome() {
  const state = readState();
  const top = sortDeals(deals, 'discount').slice(0, 10);
  app.innerHTML =
    leaderboardHtml(top) +
    '<section class="deals-section"><div class="deals-head"><h2>All deals</h2>' +
    '<p id="grid-count" class="grid-count"></p></div>' +
    '<div class="deals-grid" id="deals-grid"></div></section>' +
    compareSection(compareGroups);
  updateGrid();
  document.title = 'Friday Verdict — Black Friday deal finder';
}

function updateGrid() {
  const grid = document.getElementById('deals-grid');
  if (!grid) return;
  const state = readState();
  const shown = sortDeals(applyFilters(deals, state), state.sort);
  const count = document.getElementById('grid-count');
  if (count) {
    count.textContent =
      'Showing ' + shown.length + ' of ' + deals.length + ' deals';
  }
  if (resultCount) {
    resultCount.textContent =
      shown.length + ' of ' + deals.length + ' deals';
  }
  grid.innerHTML =
    shown.length === 0
      ? '<p class="empty">No deals match those filters. Clear the search or loosen a filter to see the full list again.</p>'
      : shown.map(dealCard).join('');
}

function renderDetail(id) {
  const deal = deals.find((d) => d.id === id);
  if (!deal) {
    app.innerHTML =
      '<p class="empty">That deal was not found.</p><p><a href="#/">← Back to all deals</a></p>';
    document.title = 'Deal not found — Friday Verdict';
    return;
  }
  const group = compareGroups.find((g) =>
    g.rows.some((r) => r.dealId === deal.id),
  );
  const pct = Math.round(deal.discount_pct);
  app.innerHTML =
    '<p class="back"><a href="#/">← Back to all deals</a></p>' +
    '<article class="detail">' +
    '<div class="card-top"><span class="cat"><span class="cat-icon">' +
    categoryIcon(deal.category) +
    '</span>' +
    escapeHtml(deal.category) +
    ' · ' +
    escapeHtml(deal.store) +
    '</span><span class="badge ' +
    verdictClass(deal.verdict) +
    '">' +
    escapeHtml(verdictLabel(deal.verdict)) +
    '</span></div>' +
    '<h2>' +
    escapeHtml(deal.product) +
    '</h2>' +
    '<p class="detail-prices"><span class="sale">' +
    money(deal.sale_price) +
    '</span> <s class="usual">' +
    money(deal.usual_price) +
    '</s> <span class="pct">-' +
    pct +
    '%</span></p>' +
    '<p class="detail-save">You save ' +
    money(deal.save_usd) +
    ' off the usual price of ' +
    money(deal.usual_price) +
    '.</p>' +
    '<p class="verdict-note"><strong>Verdict: ' +
    escapeHtml(verdictLabel(deal.verdict)) +
    '.</strong> ' +
    escapeHtml(verdictNote(deal.verdict)) +
    '</p>' +
    '<p><a class="store-link big" href="' +
    escapeHtml(deal.url) +
    '" target="_blank" rel="noopener">View this deal at ' +
    escapeHtml(deal.store) +
    ' ↗</a></p>' +
    '<dl class="detail-facts">' +
    '<dt>Checked</dt><dd>' +
    escapeHtml(deal.checked_at_wib) +
    '</dd>' +
    '<dt>Source</dt><dd>' +
    escapeHtml(deal.source) +
    '</dd>' +
    '<dt>How it was checked</dt><dd>' +
    escapeHtml(deal.evidence) +
    '</dd>' +
    '</dl>' +
    (group ? compareTable(group) : '') +
    '</article>';
  document.title = shortName(deal.product, 60) + ' — Friday Verdict';
}

function renderComparePage() {
  app.innerHTML =
    '<p class="back"><a href="#/">← Back to all deals</a></p>' +
    '<h2 class="page-title">Same product, different stores</h2>' +
    '<p class="section-note">Every product below was found at two or more stores. The cheapest row wins; equal prices mean no store is beating the others today.</p>' +
    compareSection(compareGroups).replace(
      '<section class="compare-section" id="compare">',
      '<section class="compare-section">',
    );
  document.title = 'Compare stores — Friday Verdict';
}

export function render() {
  window.__shotReady = false;
  const hash = location.hash || '#/';
  const dealMatch = hash.match(/^#\/deal\/([^/?]+)/);
  if (dealMatch) {
    renderDetail(decodeURIComponent(dealMatch[1]));
  } else if (hash === '#/compare') {
    renderComparePage();
  } else {
    renderHome();
  }
  try {
    // Only scroll when the page has actually moved down; this also
    // keeps embedded viewers that stub scrolling quiet.
    if (window.scrollY > 0) window.scrollTo(0, 0);
  } catch {
    // Some embedded viewers do not implement scrolling; the page is
    // already at the top on a fresh render without it.
  }
  window.__shotReady = true;
}

function syncUrlFromControls() {
  const state = {
    q: document.getElementById('search').value.trim(),
    cat: document.getElementById('filter-cat').value,
    store: document.getElementById('filter-store').value,
    min: document.getElementById('filter-min').value,
    verdict: document.getElementById('filter-verdict').value,
    sort: document.getElementById('sort').value,
  };
  const query = stateToQuery(state);
  history.replaceState(null, '', query + (location.hash || '#/'));
  if ((location.hash || '#/') === '#/' || location.hash === '') {
    updateGrid();
  } else {
    render();
  }
}

function wireControls() {
  const search = document.getElementById('search');
  const controls = ['filter-cat', 'filter-store', 'filter-min', 'filter-verdict', 'sort'];
  search.addEventListener('input', syncUrlFromControls);
  for (const id of controls) {
    document.getElementById(id).addEventListener('change', syncUrlFromControls);
  }
  document.getElementById('clear-filters').addEventListener('click', () => {
    // A bare '#/' would keep the current query string (a fragment-only
    // reference leaves path and query alone), so rebuild the URL from
    // the path to actually drop the filters.
    history.replaceState(null, '', location.pathname + '#/');
    document.getElementById('search').value = '';
    document.getElementById('filter-cat').value = '';
    document.getElementById('filter-store').value = '';
    document.getElementById('filter-min').value = '';
    document.getElementById('filter-verdict').value = '';
    document.getElementById('sort').value = 'discount';
    render();
  });
}

async function boot() {
  window.__shotReady = false;
  try {
    // The checked deals live in one file per store, exactly as the
    // researchers wrote them. Load them all, drop the one Shark vacuum
    // (wal-vac-01) that was set aside when the list was settled, and
    // order by biggest discount first so the list matches the order
    // the site has always shown.
    const stores = ['amazon', 'bestbuy', 'newegg', 'target', 'walmart'];
    const loaded = await Promise.all(
      stores.map(async (store) => {
        const response = await fetch(`./data/${store}.json`);
        return response.json();
      }),
    );
    deals = sortDeals(
      loaded.flat().filter((deal) => deal.id !== 'wal-vac-01'),
      'discount',
    );
  } catch (error) {
    app.innerHTML =
      '<p class="empty">The deal list could not be loaded. Please reload the page.</p>';
    window.__shotReady = true;
    return;
  }
  compareGroups = buildCompareGroups(deals);
  renderStats();
  fillSelects();
  wireControls();
  window.addEventListener('hashchange', render);
  window.addEventListener('popstate', render);
  render();
}

boot();

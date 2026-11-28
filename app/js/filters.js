// Search, filter and sort for the deal finder. Every function here is
// pure: it takes a deals array and a small options object and returns a
// new array, so the same logic can be tested without a browser and the
// page can re-render from the URL query string alone.
//
// Options:
//   q        free text, matched against product, store and category
//   cat      exact category name, or '' for all
//   store    exact store name, or '' for all
//   min      minimum discount percent (number, 0 means no minimum)
//   verdict  exact verdict ('NEW LOW', 'STRONG', 'ROUTINE'), or '' for all
//   sort     'discount' | 'save' | 'price-asc' | 'price-desc'

export function normaliseText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchesQuery(deal, query) {
  const needle = normaliseText(query);
  if (!needle) return true;
  const haystack = normaliseText(
    [deal.product, deal.store, deal.category, deal.id].join(' '),
  );
  return needle.split(' ').every((word) => haystack.includes(word));
}

export function applyFilters(deals, options) {
  const opts = options || {};
  const min = Number(opts.min) || 0;
  return deals.filter((deal) => {
    if (!matchesQuery(deal, opts.q)) return false;
    if (opts.cat && deal.category !== opts.cat) return false;
    if (opts.store && deal.store !== opts.store) return false;
    if (opts.verdict && deal.verdict !== opts.verdict) return false;
    if (min > 0 && !(deal.discount_pct >= min)) return false;
    return true;
  });
}

const SORTERS = {
  discount: (a, b) =>
    b.discount_pct - a.discount_pct || b.save_usd - a.save_usd,
  save: (a, b) => b.save_usd - a.save_usd || b.discount_pct - a.discount_pct,
  'price-asc': (a, b) => a.sale_price - b.sale_price,
  'price-desc': (a, b) => b.sale_price - a.sale_price,
};

export function sortDeals(deals, sort) {
  const key = SORTERS[sort] ? sort : 'discount';
  return [...deals].sort(SORTERS[key]);
}

export function filterAndSort(deals, options) {
  return sortDeals(applyFilters(deals, options), options && options.sort);
}

// The distinct values for the filter dropdowns, in a stable order.
export function distinctValues(deals, field) {
  const seen = [];
  for (const deal of deals) {
    if (deal[field] && !seen.includes(deal[field])) seen.push(deal[field]);
  }
  return seen.sort();
}

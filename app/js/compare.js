// Same-product cross-store comparison. A comparison group is built two
// ways, and the two are merged:
//   1. From a deal's own `compare` list: another store's price for the
//      same product, with that store's link (the other store may not
//      itself have a deal in our list).
//   2. By grouping deals in our own list that describe the same product
//      at different stores: two deals count as the same product when they
//      share a category and their product names overlap heavily on
//      significant words, including any screen size they both name.
//
// Every group is returned as { key, title, rows }, where each row is
// { store, price, url, dealId, inList }: rows from our list carry the
// deal id, rows from a `compare` list are marked inList: false. Rows are
// sorted cheapest first, and groups with only one distinct store are
// dropped — a comparison needs at least two stores.

const STOPWORDS = new Set([
  'the', 'and', 'with', 'for', 'inch', 'inches', 'class', 'series',
  'smart', 'wireless', 'bluetooth', 'cordless', 'newest', '2025', '2026',
  '2024', 'model', 'edition', 'version', 'black', 'white', 'silver',
]);

function significantTokens(product) {
  const words = String(product || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !STOPWORDS.has(w) && w.length > 1);
  return new Set(words);
}

function sizeToken(product) {
  const match = String(product || '').match(/(\d{2})\s*(?:"|inch|in\b|-inch)/i);
  return match ? match[1] : null;
}

function overlapScore(a, b) {
  const setA = significantTokens(a);
  const setB = significantTokens(b);
  let shared = 0;
  for (const word of setA) if (setB.has(word)) shared += 1;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : shared / union;
}

export function sameProduct(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.category !== b.category) return false;
  const sizeA = sizeToken(a.product);
  const sizeB = sizeToken(b.product);
  if (sizeA && sizeB && sizeA !== sizeB) return false;
  // A shared model code (long, letters and digits, e.g. OLED65C6PUA)
  // identifies the same product even when one listing piles on
  // feature words that dilute the word-overlap score.
  const modelA = new Set(
    [...significantTokens(a.product)].filter(
      (w) => w.length >= 7 && /[a-z]/.test(w) && /\d/.test(w),
    ),
  );
  for (const word of significantTokens(b.product)) {
    if (modelA.has(word)) return true;
  }
  // Long listings name the same set with extra feature words, so the
  // bar is 0.4; the size check above keeps different sizes apart.
  return overlapScore(a.product, b.product) >= 0.4;
}

export function buildCompareGroups(deals) {
  const groups = new Map();

  function addRow(key, title, row) {
    if (!groups.has(key)) groups.set(key, { key, title, rows: [] });
    const group = groups.get(key);
    const existing = group.rows.find((r) => r.store === row.store);
    if (existing) {
      if (row.dealId) {
        existing.dealId = row.dealId;
        existing.inList = true;
        existing.url = row.url;
        existing.price = row.price;
      }
      return;
    }
    group.rows.push(row);
  }

  // 1. Groups from the deals' own compare lists.
  for (const deal of deals) {
    const others = Array.isArray(deal.compare) ? deal.compare : [];
    if (others.length === 0) continue;
    const key = `compare:${deal.id}`;
    addRow(key, deal.product, {
      store: deal.store,
      price: deal.sale_price,
      url: deal.url,
      dealId: deal.id,
      inList: true,
    });
    for (const other of others) {
      addRow(key, deal.product, {
        store: other.store,
        price: other.price,
        url: other.url,
        dealId: null,
        inList: false,
      });
    }
  }

  // 2. Groups from identical products sold by several of our stores.
  const grouped = new Set();
  for (const deal of deals) {
    if (grouped.has(deal.id)) continue;
    const mates = deals.filter((other) => sameProduct(deal, other));
    if (mates.length === 0) continue;
    const key = `group:${deal.id}`;
    const title = deal.product;
    addRow(key, title, {
      store: deal.store,
      price: deal.sale_price,
      url: deal.url,
      dealId: deal.id,
      inList: true,
    });
    for (const mate of mates) {
      grouped.add(mate.id);
      addRow(key, title, {
        store: mate.store,
        price: mate.sale_price,
        url: mate.url,
        dealId: mate.id,
        inList: true,
      });
    }
    grouped.add(deal.id);
  }

  // Merge a compare-list group into a same-product group when they share
  // a deal, so one product is never shown twice.
  const merged = [];
  for (const group of groups.values()) {
    const target = merged.find(
      (g) =>
        g.rows.some((r) => r.dealId && group.rows.some((o) => o.dealId === r.dealId)) ||
        overlapScore(g.title, group.title) >= 0.6,
    );
    if (target) {
      for (const row of group.rows) {
        if (!target.rows.some((r) => r.store === row.store)) target.rows.push(row);
      }
      if (group.title.length < target.title.length) target.title = group.title;
    } else {
      merged.push(group);
    }
  }

  return merged
    .filter((group) => new Set(group.rows.map((r) => r.store)).size >= 2)
    .map((group) => ({
      ...group,
      rows: [...group.rows].sort((a, b) => a.price - b.price),
    }))
    .sort((a, b) => {
      const spread = (g) =>
        g.rows[g.rows.length - 1].price - g.rows[0].price;
      return spread(b) - spread(a);
    });
}

// The cheapest row of a group, and how much it saves over the dearest.
export function groupSummary(group) {
  const cheapest = group.rows[0];
  const dearest = group.rows[group.rows.length - 1];
  return {
    cheapest,
    dearest,
    difference: Math.round((dearest.price - cheapest.price) * 100) / 100,
  };
}

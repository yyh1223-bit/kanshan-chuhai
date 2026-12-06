'use strict';

const range = 'last7Day';
const defaultBaseUrl = 'https://www.kalodata.com/openapi/v1';
const cache = new Map();

function apiKey() {
  return String(process.env.KALODATA_API_KEY || '').trim();
}

function baseUrl() {
  return String(process.env.KALODATA_BASE_URL || defaultBaseUrl).trim().replace(/\/+$/, '');
}

function configured() {
  return Boolean(apiKey());
}

function asList(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && Array.isArray(data.data)) return data.data;
  return [];
}

async function kaloRequest(endpoint, body, options = {}) {
  const key = apiKey();
  if (!key) throw new Error('KALODATA_API_KEY not configured');
  const url = baseUrl() + endpoint;
  const attempts = 3;
  let lastError = null;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'secret-key': key
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000)
      });

      if (response.status >= 500) {
        throw new Error('Kalodata HTTP ' + response.status);
      }

      const envelope = await response.json().catch(() => null);
      if (!envelope || typeof envelope !== 'object') {
        throw new Error('Unexpected Kalodata payload');
      }

      if (envelope.success) {
        return envelope.data;
      }

      if (response.status === 401 || response.status === 403) {
        const err = new Error('Kalodata authentication rejected');
        err.nonRetryable = true;
        throw err;
      }

      if (options.emptyOnNotFound && /not\s*found|no\s*data|empty/i.test(String(envelope.message || ''))) {
        return [];
      }

      const err = new Error(String(envelope.message || 'Kalodata request failed'));
      err.nonRetryable = true;
      throw err;
    } catch (error) {
      lastError = error;
      if (error && error.nonRetryable) throw error;
      if (attempt < attempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
      }
    }
  }

  throw lastError || new Error('Kalodata request failed');
}

function digits(value) {
  return /^\d{1,25}$/.test(String(value)) && (typeof value !== 'number' || Number.isSafeInteger(value))
    ? String(value) : '';
}

function metric(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(\.\d+)?$/.test(value))) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function signedMetric(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(\.\d+)?$/.test(value))) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function baseBody() {
  return {
    region: 'US',
    language: 'en-US',
    currency: 'USD',
    date_range: range
  };
}

async function searchCategories(terms) {
  if (!terms.length) return [];
  const results = await Promise.all(
    terms.map((term) =>
      kaloRequest('/tiktok/category/searchByKeyword', { ...baseBody(), keyword: term }, { emptyOnNotFound: true })
        .then(asList)
    )
  );
  return results.flatMap((rows, index) => {
    const term = terms[index].toLowerCase();
    const matches = rows.filter((row) => String(row.name || row.category_name || '').toLowerCase().includes(term));
    const row = matches.find((item) => Number(item.level) === 1) || matches[0] || rows[0];
    const id = digits(row?.id ?? row?.category_id);
    return id ? [{ id, name: String(row.name || row.category_name || '').slice(0, 120) }] : [];
  }).filter((item, index, rows) => rows.findIndex((row) => row.id === item.id) === index);
}

async function collect(terms) {
  const categories = await searchCategories(terms);
  if (terms.length && !categories.length) return { status: 'unmapped', products: [], categories };

  const body = {
    ...baseBody(),
    page_number: 1,
    page_size: 12,
    sort_field: { field: 'revenue', type: 'DESC' }
  };
  if (categories.length) {
    body.category_ids = categories.map((category) => category.id);
  }

  const data = await kaloRequest('/tiktok/product/rank', body, { emptyOnNotFound: true });
  const rows = asList(data);
  const products = rows.map((row) => ({
    id: digits(row.product_id),
    name: String(row.product_name || '').slice(0, 180),
    revenue: metric(row.revenue),
    units: metric(row.sales_volumn),
    price: metric(row.unit_price),
    growthRate: signedMetric(row.revenue_growth_rate),
    commissionRate: metric(row.commission_rate),
    videoRevenue: metric(row.video_revenue),
    liveRevenue: metric(row.live_revenue),
    showcaseRevenue: metric(row.showcase_revenue),
    launchDate: typeof row.launch_date === 'string' ? row.launch_date.slice(0, 20) : '',
    category: String(row.pri_category?.category_name || row.sec_category?.category_name || '').slice(0, 120),
    subCategory: String(row.ter_category?.category_name || row.sec_category?.category_name || '').slice(0, 120)
  })).filter((row) => row.id && row.name).slice(0, 12);

  return {
    status: products.length ? 'ok' : 'empty',
    products,
    categories,
    range,
    fetchedAt: new Date().toISOString()
  };
}

async function ranking(terms = []) {
  if (!configured()) return { status: 'unconfigured', products: [], categories: [] };
  const key = terms.join('|');
  const previous = cache.get(key);
  if (previous && previous.expires > Date.now()) return previous.result;

  const result = collect(terms).catch((error) => {
    console.warn('[kalodata] ranking unavailable:', error && error.message ? error.message : 'unknown error');
    return { status: 'failed', products: [], categories: [] };
  });
  const entry = { expires: Date.now() + 15 * 60000, result };
  cache.set(key, entry);
  const data = await result;
  if (data.status !== 'ok' && cache.get(key) === entry) cache.delete(key);
  return data;
}

module.exports = { configured, ranking };

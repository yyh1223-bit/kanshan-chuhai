'use strict';

const source = {
  id: 'ecb-fx',
  label: '欧元外汇参考汇率',
  platform: '欧洲中央银行',
  url: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
  verified: true,
  isSample: false,
  summary: '欧洲央行工作日参考汇率。人民币对美元和英镑通过欧元交叉计算。'
};

async function load(date) {
  try {
    const response = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml', {
      signal: AbortSignal.timeout(8500)
    });
    if (!response.ok) return { rates: [] };
    const xml = await response.text();
    const days = [...xml.matchAll(/<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]\s*>([\s\S]*?)<\/Cube\s*>/g)]
      .filter((match) => match[1] <= date)
      .map((match) => ({
        date: match[1],
        quotes: Object.fromEntries([...match[2].matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)]
          .map((entry) => [entry[1], Number(entry[2])]))
      })).sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
    const latest = days.at(-1);
    if (!latest || days.length < 2) return { rates: [] };
    const rates = [['USD', '美元'], ['EUR', '欧元'], ['GBP', '英镑']].flatMap(([currency, label]) => {
      const series = days.map(({ quotes }) => quotes.CNY / (currency === 'EUR' ? 1 : quotes[currency]));
      if (series.some((value) => !Number.isFinite(value) || value <= 0)) return [];
      const rate = series.at(-1);
      const change = 100 * (rate / series.at(-2) - 1);
      return [{
        id: currency.toLowerCase() + '-cny', pair: currency + '/CNY', label: label + '兑人民币', rate,
        unitDecimals: 4, dailyChangePct: change, dailyChangeBps: Math.round(change * 100) + ' bp',
        sevenDayTrend: series, sellerImpact: '按最新参考价复核回款折算，实际结汇以支付渠道报价为准。',
        updatedAtBeijing: latest.date, isSample: false
      }];
    });
    return { rates, source: rates.length ? { ...source, publishedAt: latest.date } : undefined };
  } catch {
    return { rates: [] };
  }
}

module.exports = { load };

import {
  buildDeterministicSampleIssue,
  buildSevenDayLabels,
  getOffsetBeijingDate,
  getTodayBeijingDate,
} from '../data/dailyBriefRepository.ts';
import type {
  DailyBriefGenerateResponse,
  DailyBriefIssue,
  DailyBriefReadResponse,
} from '../types/dailyBrief.ts';

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, options?: RequestInit, timeoutMs = 3500): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, { ...options, signal: controller.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new RequestError(res.status, data?.error?.message || '日报服务暂时无法访问。');
    }
    return data as T;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 保留介面已經取到的即時資料。缺榜單、平台動態或營銷案例時維持缺失，不用樣本數字補位。
 */
function hydrateIssue(live: DailyBriefIssue, date: string): DailyBriefIssue {
  const hasLiveKalo = live.kalodata?.status === 'ok' && (live.kalodata.items || []).length > 0;
  const missing: string[] = [];
    if (!hasLiveKalo) missing.push('商品榜');
  if (!live.fxRates?.length) missing.push('汇率');
  if (!live.platformUpdates?.length) missing.push('平台动态');
  if (!live.marketingTrends?.length) missing.push('营销案例');
  if (!live.newsSignals?.length) missing.push('知乎时事');

  const fxRates = (live.fxRates || []).map((item) => ({
    ...item,
    sevenDayDates:
      item.sevenDayDates && item.sevenDayTrend && item.sevenDayDates.length === item.sevenDayTrend.length
        ? item.sevenDayDates
        : buildSevenDayLabels(String(item.updatedAtBeijing || date).slice(0, 10), (item.sevenDayTrend || []).length || 7),
  }));

  const kalodata = hasLiveKalo
    ? live.kalodata
    : {
        status: 'missing' as const,
        missingReason: live.kalodata?.missingReason || '榜单未取得。未用样本名次补位。',
        market: live.kalodata?.market || '美國站 (US)',
        periodLabel: live.kalodata?.periodLabel || '',
        updatedAtBeijing: live.kalodata?.updatedAtBeijing || date,
        hasPriorPeriod: false,
        isSample: false,
        sourceName: live.kalodata?.sourceName || 'Kalodata · TikTok Shop',
        sourceUrl: live.kalodata?.sourceUrl || 'https://www.kalodata.com/',
        items: [],
      };

  const summary = live.summary?.headline
    ? live.summary
    : {
        headline: '今日实时情报',
        leadParagraph: '已取得的来源会显示在对应板块；没有取到的板块保持空白。',
        keyTakeaways: [],
        editorNote: '',
      };

  return {
    ...live,
    isSample: false,
    sampleNotice: missing.length
      ? '以下板块这次没有实时资料，未用样本补位：' + missing.join('、') + '。'
      : (live.sampleNotice || ''),
    summary,
    kalodata,
    amazonSnapshots: live.amazonSnapshots || [],
    fxRates,
    tariffPolicies: live.tariffPolicies || [],
    platformUpdates: live.platformUpdates || [],
    marketingTrends: live.marketingTrends || [],
    newsSignals: live.newsSignals || [],
    todoBoard: live.todoBoard || [],
    allSources: (live.allSources || []).filter((item) => !item.isSample),
  };
}

let knownServerDates: Set<string> | null = null;

export async function fetchDailyBrief(
  date: string,
  simulateMissing = false
): Promise<DailyBriefReadResponse> {
  if (simulateMissing) {
    return {
      ok: true,
      endpoint: 'GET /api/daily-brief',
      cachedForBeijingDate: false,
      issue: buildDeterministicSampleIssue(date, { simulateMissing: true }),
    };
  }
  const today = getTodayBeijingDate();
  if (knownServerDates && date !== today && !knownServerDates.has(date)) {
    throw new RequestError(404, '此日期没有已生成的日报，未改用样本。');
  }
  try {
    const res = await request<DailyBriefReadResponse>(
      '/api/daily-brief?' + new URLSearchParams({ date })
    );
    return { ...res, issue: hydrateIssue(res.issue, date) };
  } catch (error) {
    if (error instanceof RequestError && error.status === 404 && date === today) {
      try {
        const { issue, regenerated } = await generateDailyBrief(date);
        return {
          ok: true,
          endpoint: 'GET /api/daily-brief',
          cachedForBeijingDate: !regenerated,
          issue: hydrateIssue(issue, date),
        };
      } catch (generationError) {
        throw generationError instanceof RequestError
          ? generationError
          : new RequestError(0, '日报生成失败，未改用样本冒充成功。');
      }
    }
    throw error instanceof RequestError ? error : new RequestError(0, '日报读取失败，未改用样本冒充成功。');
  }
}

export function generateDailyBrief(date: string): Promise<DailyBriefGenerateResponse> {
  return request<DailyBriefGenerateResponse>('/api/daily-brief/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ beijingDate: date }),
  }).then((res) => ({
    ...res,
    issue: hydrateIssue(res.issue, date),
  }));
}

export async function fetchAvailableBriefDates(): Promise<{
  todayBeijing: string;
  dates: string[];
}> {
  const today = getTodayBeijingDate();
  const yesterday = getOffsetBeijingDate(-1);
  try {
    const res = await request<{ todayBeijing: string; dates: string[] }>('/api/daily-brief/dates');
    knownServerDates = new Set(res.dates || []);
    const merged = Array.from(new Set([res.todayBeijing || today, ...res.dates, yesterday])).sort(
      (a, b) => b.localeCompare(a)
    );
    return { todayBeijing: res.todayBeijing || today, dates: merged };
  } catch {
    return { todayBeijing: today, dates: [today, yesterday] };
  }
}

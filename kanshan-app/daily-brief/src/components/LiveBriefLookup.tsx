import { Fragment, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';

type Topic = 'platform' | 'marketing';
type Citation = { title?: string; url: string; end: number };
type Block = { text: string; citations: Citation[] };
type Result = { blocks: Block[]; suggestions: string[]; status: 'grounded' | 'no_citations' };

function safeLink(value: string, base?: string): string | null {
  try {
    const link = new URL(value, base);
    return link.protocol === 'https:' || link.protocol === 'http:' ? link.href : null;
  } catch {
    return null;
  }
}

function suggestionsFor(values: string[]) {
  const links = new Map<string, string>();
  for (const value of values) {
    const template = document.createElement('template');
    template.innerHTML = value;
    for (const node of template.content.querySelectorAll('a[href]')) {
      const href = safeLink(node.getAttribute('href') || '', 'https://www.google.com');
      const label = node.textContent?.trim();
      if (href && label && !links.has(href) && links.size < 5) links.set(href, label);
    }
  }
  return Array.from(links);
}

function sectionsFor({ text, citations }: Block) {
  const groups: Array<Array<{ heading: boolean; text: string; links: Citation[] }>> = [[]];
  let offset = 0;
  for (const line of text.split('\n')) {
    const start = offset;
    const end = start + line.length;
    offset = end + 1;
    if (!line.trim()) continue;
    const heading = /^#{1,4}\s+/.test(line);
    if (heading && groups.at(-1)?.length) groups.push([]);
    groups.at(-1)?.push({
      heading,
      text: line.replace(/^#{1,4}\s+/, '').replace(/\*\*([^*]+)\*\*/g, '$1'),
      links: citations.filter(({ end: position }) => Number.isInteger(position) && position >= start && position <= end),
    });
  }
  return groups.filter((group) => group.length);
}

export function LiveBriefLookup({ topic, date }: { topic: Topic; date: string }) {
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function run() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/daily-brief/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, beijingDate: date }),
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) {
        throw new Error(payload?.error?.message || '暂时无法取得联网资料。');
      }
      if (!controller.signal.aborted) setResult(payload.data);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : '联网请求失败。');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const label = topic === 'platform' ? '平台动态' : '营销 Trend';
  const suggestions = suggestionsFor(result?.suggestions ?? []);
  return (
    <div className="space-y-3">
      {!result && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={loading} onClick={run}
            className="inline-flex items-center gap-2 rounded-lg border border-[#BFDBFE] bg-white px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-60">
            <Search className="h-4 w-4" aria-hidden="true" />
            {loading ? 'Gemini 正在搜索…' : error ? '重试联网查询' : '用 Gemini 查' + label}
          </button>
          <span className="text-xs text-[#64748B]">即时补充 · 北京时间 {date}</span>
        </div>
      )}
      {error && <p role="status" className="text-sm text-[#9A3412]">{error}</p>}
      {result?.status === 'no_citations' && <p role="status" className="text-sm text-[#475569]">本次未找到带可核查出处的结果。</p>}
      {result?.status === 'grounded' && (
        <div aria-label={'Gemini 联网' + label}>
          <p className="mb-2 text-xs text-[#64748B]">Gemini 联网补充 · 北京时间 {date}</p>
          <div className="grid gap-3 lg:grid-cols-2">
            {result.blocks.flatMap(sectionsFor).map((group, index) => (
              <article key={index} className="space-y-2 rounded-xl border border-[#E2E8F0] bg-white p-4">
                {group.map(({ heading, text, links }, lineIndex) => (
                  <Fragment key={lineIndex}>
                    {heading ? <h3 className="font-semibold text-[#0F172A]">{text}</h3>
                      : <p className="text-sm leading-relaxed text-[#334155] break-words">{text}</p>}
                    {links.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {links.map((item, linkIndex) => {
                          const link = safeLink(item.url);
                          return link && <a key={linkIndex} href={link} target="_blank" rel="noreferrer"
                            className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-xs text-[#1D4ED8] break-all">
                            {item.title || new URL(link).hostname}
                          </a>;
                        })}
                      </div>
                    )}
                  </Fragment>
                ))}
              </article>
            ))}
          </div>
          {suggestions.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
              <span>Google 搜索建议</span>
              {suggestions.map(([url, text]) => <a key={url} href={url} target="_blank" rel="noreferrer"
                className="text-[#1D4ED8] underline">{text}</a>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

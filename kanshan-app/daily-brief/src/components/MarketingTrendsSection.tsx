import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Play,
  Plus,
  Video,
} from 'lucide-react';
import { LiveBriefLookup } from './LiveBriefLookup.tsx';
import { SourceLink } from './SourceLink.tsx';
import type {
  MarketingTrendItem,
  SourceReference,
  TodoPriority,
} from '../types/dailyBrief.ts';

interface MarketingTrendsSectionProps {
  trends: MarketingTrendItem[];
  liveDate?: string;
  addedTodoKeys: Set<string>;
  onAddQuickTodo: (item: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: 'marketing_trends';
    linkLabel: string;
  }) => void;
  onInspectSource: (source: SourceReference) => void;
}

const PLATFORM_TABS = ['全部平台', 'TikTok', 'Instagram Reels'] as const;
type TrendPlatformFilter = (typeof PLATFORM_TABS)[number];

const SEGMENT_TONES = ['bg-[#1D4ED8]', 'bg-[#3B82F6]', 'bg-[#93C5FD]'];

export function MarketingTrendsSection({
  trends,
  liveDate,
  addedTodoKeys,
  onAddQuickTodo,
  onInspectSource,
}: MarketingTrendsSectionProps) {
  const [platformFilter, setPlatformFilter] = useState<TrendPlatformFilter>('全部平台');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeStepByCard, setActiveStepByCard] = useState<Record<string, number>>({});

  const filteredTrends = useMemo(() => {
    if (platformFilter === '全部平台') return trends;
    return trends.filter((t) => t.platform === platformFilter);
  }, [trends, platformFilter]);

  const handleCopyScript = (item: MarketingTrendItem) => {
    const lines = [
      `【${item.platform} · ${item.formatTitle}】`,
      `适用类目：${item.categoryFit}`,
      ...(item.viralCaseExample ? [item.viralCaseExample] : []),
      ...item.scriptSteps.map(
        (s) => `${s.timeRange}${s.phaseLabel ? `（${s.phaseLabel}）` : ''}：${s.instruction}`
      ),
      `A/B 测试变量：${item.testVariable}`,
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => undefined);
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === item.id ? null : current));
    }, 1800);
  };

  return (
    <section
      id="section-marketing-trends"
      aria-labelledby="heading-marketing-trends"
      className="space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-marketing-trends"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              营销 Trend
            </h2>
            <span className="text-xs text-[#64748B]">
              TikTok · Instagram Reels 近期爆火带货视频结构与脚本拆解
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            拆解正在起量的新型带货短视频节奏，点击时间轴分镜可高亮细节并一键复制拍摄脚本
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 bg-[#EBF0F7] rounded-lg self-start md:self-auto shrink-0"
          role="tablist"
          aria-label="按内容平台筛选营销趋势"
        >
          {PLATFORM_TABS.map((tab) => {
            const active = platformFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPlatformFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {liveDate && <LiveBriefLookup key={liveDate} topic="marketing" date={liveDate} />}

      {filteredTrends.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 text-sm text-[#475569]">
          {platformFilter === '全部平台'
            ? '目前没有已归档的营销案例。这是数据缺失，未用样本补位。'
            : `目前「${platformFilter}」没有已归档案例，可切换「全部平台」查看。`}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
          {filteredTrends.map((item) => {
            const activeStep = activeStepByCard[item.id] ?? 0;
            const isAdded = addedTodoKeys.has(item.id);
            const fallbackShare = Math.round(100 / Math.max(item.scriptSteps.length, 1));

            return (
              <article
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  {/* Top Metric & Platform Row */}
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                        <Video className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.platform}</span>
                        {item.totalDurationSec && (
                          <>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="font-data text-[#64748B] font-normal">
                              {item.totalDurationSec}s 结构
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-[15.5px] font-semibold text-[#0F172A] leading-snug">
                        {item.formatTitle}
                      </h3>
                      <SourceLink url={item.source?.url} className="mt-1" />
                      <div className="mt-1 text-xs text-[#64748B]">{item.categoryFit}</div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-data text-[24px] font-bold leading-none text-[#1D4ED8]">
                        {item.metricValue}
                      </div>
                      <div className="mt-1 text-[11px] text-[#64748B] whitespace-nowrap">
                        {item.metricLabel}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-[#475569] font-data">{item.secondaryStat}</div>

                  {item.viralCaseExample && (
                    <div className="mt-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-xs leading-relaxed text-[#1E293B]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] mr-1">
                        <Play className="w-3 h-3 shrink-0" />
                        <span>爆火案例</span>
                      </span>
                      <span>{item.viralCaseExample.replace(/^热传案例：/, '')}</span>
                    </div>
                  )}

                  <p className="mt-3 text-[13px] leading-relaxed text-[#334155]">
                    {item.whyItWorks}
                  </p>

                  {/* Interactive Visual Proportional Shot Timeline */}
                  <div className="mt-4 pt-4 border-t border-[#F1F5F9]">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        节奏分镜时间轴
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyScript(item)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#15803D]" />
                            <span className="text-[#15803D]">已复制脚本</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>复制脚本</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Visual Proportional Bar */}
                    <div
                      className="flex h-2.5 w-full rounded-full overflow-hidden gap-0.5 mb-3"
                      role="group"
                      aria-label="短视频分镜时长占比"
                    >
                      {item.scriptSteps.map((step, idx) => {
                        const widthPct = step.sharePct ?? fallbackShare;
                        const selected = activeStep === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setActiveStepByCard((prev) => ({ ...prev, [item.id]: idx }))
                            }
                            style={{ width: `${widthPct}%` }}
                            className={`h-full transition-opacity cursor-pointer ${
                              SEGMENT_TONES[idx % SEGMENT_TONES.length]
                            } ${selected ? 'opacity-100' : 'opacity-45 hover:opacity-80'}`}
                            title={`${step.timeRange} ${step.phaseLabel ?? ''}`}
                            aria-label={`${step.timeRange} ${step.phaseLabel ?? ''}`}
                          />
                        );
                      })}
                    </div>

                    {/* Shot List */}
                    <ol className="space-y-2">
                      {item.scriptSteps.map((step, idx) => {
                        const selected = activeStep === idx;
                        return (
                          <li
                            key={idx}
                            onClick={() =>
                              setActiveStepByCard((prev) => ({ ...prev, [item.id]: idx }))
                            }
                            className={`rounded-lg px-2.5 py-2 text-[12.5px] leading-relaxed transition-colors cursor-pointer ${
                              selected ? 'bg-[#EFF6FF]/80' : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-data text-[11.5px] font-semibold text-[#1D4ED8]">
                                {step.timeRange}
                              </span>
                              {step.phaseLabel && (
                                <span className="text-[11px] font-medium text-[#475569]">
                                  {step.phaseLabel}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[#1E293B]">{step.instruction}</p>
                          </li>
                        );
                      })}
                    </ol>

                    <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] text-xs text-[#475569] leading-relaxed">
                      <span className="font-semibold text-[#0F172A]">A/B 测试建议：</span>
                      {item.testVariable}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    disabled={isAdded}
                    onClick={() =>
                      onAddQuickTodo({
                        sourceKey: item.id,
                        title: `复刻 ${item.platform}「${item.formatTitle.slice(0, 18)}」测试素材`,
                        detail: item.testVariable,
                        category: '爆品与内容',
                        priority: 'medium',
                        linkType: 'marketing_trends',
                        linkLabel: '查看拍摄脚本',
                      })
                    }
                    className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                      isAdded
                        ? 'text-[#15803D] cursor-default'
                        : 'text-[#1D4ED8] hover:underline cursor-pointer'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>已加 Todo</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>加入 Todo</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectSource(item.source)}
                    className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4 cursor-pointer"
                  >
                    <span>趋势来源</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

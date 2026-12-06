import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { SourceLink } from './SourceLink.tsx';
import type {
  NewsSignalCard,
  SourceReference,
  TodoPriority,
} from '../types/dailyBrief.ts';

interface PlatformSignalsSectionProps {
  signals: NewsSignalCard[];
  addedTodoKeys: Set<string>;
  onAddQuickTodo: (item: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: 'news_signals';
    linkLabel: string;
  }) => void;
  onInspectSource: (source: SourceReference) => void;
}

type SignalFilter = 'all' | 'zhihu' | 'overseas_news' | 'merged';

const FILTER_OPTIONS: Array<{ key: SignalFilter; label: string }> = [
  { key: 'all', label: '全部线索' },
  { key: 'zhihu', label: '知乎热议' },
  { key: 'overseas_news', label: '海外时事' },
  { key: 'merged', label: '双源交叉印证' },
];

export function PlatformSignalsSection({
  signals,
  addedTodoKeys,
  onAddQuickTodo,
  onInspectSource,
}: PlatformSignalsSectionProps) {
  const [filter, setFilter] = useState<SignalFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filteredSignals = useMemo(() => {
    if (filter === 'all') return signals;
    if (filter === 'merged') return signals.filter((s) => s.mergedCount > 1);
    return signals.filter((s) => s.sourceTypes.includes(filter));
  }, [signals, filter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      id="section-news-signals"
      aria-labelledby="heading-news-signals"
      className="space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-news-signals"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              知乎热议与海外时事
            </h2>
            <span className="text-xs text-[#64748B] font-data">
              共 {signals.length} 组线索 · 同主题已去重合并
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            聚合一线卖家知乎实战讨论与海外物流/政策时事，按「发生了什么 / 影响谁 / 查什么」快速核验
          </p>
        </div>

        {/* Interactive Filter Tabs */}
        <div
          className="inline-flex items-center p-1 bg-[#EBF0F7] rounded-lg self-start md:self-auto overflow-x-auto max-w-full"
          role="tablist"
          aria-label="按来源筛选社区与海外时事"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredSignals.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 text-sm text-[#475569]">
          当前筛选条件下暂无对应线索，可切换「全部线索」查看。
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          {filteredSignals.map((card) => {
            const isExpanded = Boolean(expandedIds[card.id]);
            const isAdded = addedTodoKeys.has(card.id);
            const heatScore = card.heatScore ?? (card.mergedCount > 1 ? 85 : 70);

            return (
              <article
                key={card.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
                      {card.mergedCount > 1 ? (
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{card.sourceBadgeText}</span>
                    </span>
                    {card.heatLabel && (
                      <span className="font-data text-[#475569]">{card.heatLabel}</span>
                    )}
                  </div>

                  <h3 className="mt-2.5 text-[16px] font-semibold leading-snug text-[#0F172A]">
                    {card.title}
                  </h3>
                  <SourceLink url={card.sources?.[0]?.url} className="mt-1" />

                  {/* Visual Signal Heat Bar */}
                  <div className="mt-3 flex items-center gap-2.5">
                    <span className="text-[11px] text-[#64748B] whitespace-nowrap">关注热度</span>
                    <div className="flex-1 h-1.5 bg-[#EDF2F7] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#2563EB] rounded-full"
                        style={{ width: `${Math.min(100, Math.max(20, heatScore))}%` }}
                      />
                    </div>
                    <span className="font-data text-[11px] font-semibold text-[#334155]">
                      {heatScore}
                    </span>
                  </div>

                  <dl className="mt-4 space-y-2.5 text-[13.5px] leading-[1.6]">
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">发生了什么</dt>
                      <dd className="mt-0.5 text-[#1E293B]">{card.whatHappened}</dd>
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9]">
                      <dt className="text-xs font-semibold text-[#64748B]">影响哪类卖家</dt>
                      <dd className="mt-0.5 text-[#334155]">{card.affectedSellers}</dd>
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9]">
                      <dt className="text-xs font-semibold text-[#1D4ED8]">可以验证什么</dt>
                      <dd className="mt-0.5 text-[#0F172A] font-medium">{card.whatToVerify}</dd>
                    </div>
                  </dl>

                  {isExpanded && card.expandedContext.length > 0 && (
                    <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] space-y-2 text-xs text-[#475569] leading-relaxed">
                      <div className="font-semibold text-[#334155]">详细线索与合并背景</div>
                      {card.expandedContext.map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    <button
                      type="button"
                      disabled={isAdded}
                      onClick={() =>
                        onAddQuickTodo({
                          sourceKey: card.id,
                          title: card.whatToVerify.slice(0, 38),
                          detail: card.title,
                          category: card.sourceTypes.includes('zhihu') ? '知乎线索' : '海外时事',
                          priority: 'medium',
                          linkType: 'news_signals',
                          linkLabel: '回到知乎与时事',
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

                    {card.sources.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => onInspectSource(src)}
                        className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4 decoration-[#CBD5E1] hover:decoration-[#1D4ED8] cursor-pointer"
                      >
                        <span>{src.platform}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    ))}
                  </div>

                  {card.expandedContext.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(card.id)}
                      className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>{isExpanded ? '收起背景' : '展开背景'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

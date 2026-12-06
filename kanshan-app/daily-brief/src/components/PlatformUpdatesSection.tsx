import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Plus,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { LiveBriefLookup } from './LiveBriefLookup.tsx';
import { SourceLink } from './SourceLink.tsx';
import type {
  PlatformUpdateItem,
  SourceReference,
  TodoPriority,
} from '../types/dailyBrief.ts';

interface PlatformUpdatesSectionProps {
  updates: PlatformUpdateItem[];
  liveDate?: string;
  addedTodoKeys: Set<string>;
  onAddQuickTodo: (item: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: 'platform_updates';
    linkLabel: string;
  }) => void;
  onInspectSource: (source: SourceReference) => void;
}

const PLATFORM_FILTERS = ['全部平台', 'TikTok Shop', 'Amazon', 'Temu / SHEIN'] as const;
type PlatformFilter = (typeof PLATFORM_FILTERS)[number];

export function PlatformUpdatesSection({
  updates,
  liveDate,
  addedTodoKeys,
  onAddQuickTodo,
  onInspectSource,
}: PlatformUpdatesSectionProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformFilter>('全部平台');

  const filteredUpdates = useMemo(() => {
    if (selectedPlatform === '全部平台') return updates;
    return updates.filter((u) => u.platform === selectedPlatform);
  }, [updates, selectedPlatform]);

  const highAlertCount = useMemo(
    () => updates.filter((u) => u.severityLevel === 'high').length,
    [updates]
  );

  return (
    <section
      id="section-platform-updates"
      aria-labelledby="heading-platform-updates"
      className="space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-platform-updates"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              平台动态
            </h2>
            <span className="text-xs text-[#64748B] font-data">
              共 {updates.length} 条重点变化
              {highAlertCount > 0 ? ` · ${highAlertCount} 条高优先级预警` : ''}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            追踪 TikTok Shop、Amazon、Temu / SHEIN 近期规则调整、退货费率与履约流量变化
          </p>
        </div>

        {/* Interactive Platform Segmented Filter */}
        <div
          className="inline-flex items-center p-1 bg-[#EBF0F7] rounded-lg self-start md:self-auto overflow-x-auto max-w-full"
          role="tablist"
          aria-label="按平台筛选动态"
        >
          {PLATFORM_FILTERS.map((plat) => {
            const active = selectedPlatform === plat;
            return (
              <button
                key={plat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedPlatform(plat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {plat}
              </button>
            );
          })}
        </div>
      </div>

      {liveDate && <LiveBriefLookup key={liveDate} topic="platform" date={liveDate} />}

      {filteredUpdates.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 text-sm text-[#475569]">
          {selectedPlatform === '全部平台'
            ? '目前没有平台动态。这是数据缺失，未用样本补位。'
            : `目前「${selectedPlatform}」没有平台动态，可切换「全部平台」查看。`}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 items-stretch">
          {filteredUpdates.map((item) => {
            const isHigh =
              item.severityLevel === 'high' ||
              item.categoryLabel.includes('抽查') ||
              item.categoryLabel.includes('退货');
            const isMedium = item.severityLevel === 'medium';
            const meterPct = Math.min(100, Math.max(20, item.impactMeterPct ?? (isHigh ? 86 : isMedium ? 65 : 48)));
            const isAdded = addedTodoKeys.has(item.id);

            return (
              <article
                key={item.id}
                className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 flex flex-col justify-between"
              >
                <div>
                  {/* Top Metric & Platform Row */}
                  <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F1F5F9]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-semibold text-[#0F172A]">{item.platform}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B]">{item.region}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isHigh ? 'text-[#C2410C]' : isMedium ? 'text-[#1D4ED8]' : 'text-[#475569]'
                          }`}
                        >
                          {isHigh ? (
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          ) : isMedium ? (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{item.categoryLabel}</span>
                        </span>
                      </div>

                      <h3 className="mt-2 text-[16px] font-semibold leading-snug text-[#0F172A]">
                        {item.title}
                      </h3>
                      <SourceLink url={item.source?.url} className="mt-1" />
                    </div>

                    <div className="text-right shrink-0 pl-2">
                      <div
                        className={`font-data text-[24px] font-bold leading-none ${
                          isHigh ? 'text-[#C2410C]' : 'text-[#1D4ED8]'
                        }`}
                      >
                        {item.keyMetricValue}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#64748B] whitespace-nowrap">
                        {item.keyMetricLabel}
                      </div>
                    </div>
                  </div>

                  {/* Visual Impact Intensity Bar */}
                  <div className="mt-3.5 flex items-center gap-3">
                    <span className="text-[11.5px] text-[#64748B] whitespace-nowrap shrink-0">
                      影响紧迫度
                    </span>
                    <div className="flex-1 h-1.5 bg-[#EDF2F7] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isHigh ? 'bg-[#C2410C]' : isMedium ? 'bg-[#2563EB]' : 'bg-[#64748B]'
                        }`}
                        style={{ width: `${meterPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[11.5px] font-medium whitespace-nowrap shrink-0 ${
                        isHigh ? 'text-[#C2410C]' : isMedium ? 'text-[#1D4ED8]' : 'text-[#475569]'
                      }`}
                    >
                      {isHigh ? '高优先级' : isMedium ? '重点跟进' : '常规关注'}
                    </span>
                  </div>

                  {/* Structured Details */}
                  <dl className="mt-4 space-y-2.5 text-[13.5px] leading-relaxed">
                    <div>
                      <dt className="text-xs font-semibold text-[#64748B]">变化细节</dt>
                      <dd className="mt-0.5 text-[#334155]">{item.detail}</dd>
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9]">
                      <dt className="text-xs font-semibold text-[#64748B]">影响类目与卖家</dt>
                      <dd className="mt-0.5 text-[#475569]">{item.affectedSellers}</dd>
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9]">
                      <dt className="text-xs font-semibold text-[#1D4ED8]">建议自查动作</dt>
                      <dd className="mt-0.5 text-[#0F172A] font-medium">{item.checkAction}</dd>
                    </div>
                  </dl>
                </div>

                {/* Footer Actions */}
                <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    disabled={isAdded}
                    onClick={() =>
                      onAddQuickTodo({
                        sourceKey: item.id,
                        title: `[${item.platform}] ${item.checkAction.slice(0, 36)}`,
                        detail: item.title,
                        category: '平台合规',
                        priority: isHigh ? 'high' : 'medium',
                        linkType: 'platform_updates',
                        linkLabel: '回到平台动态',
                      })
                    }
                    className={`inline-flex items-center gap-1 font-medium transition-colors whitespace-nowrap ${
                      isAdded
                        ? 'text-[#15803D] cursor-default'
                        : 'text-[#1D4ED8] hover:underline cursor-pointer'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>已在今日 Todo 看板</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5 shrink-0" />
                        <span>加入今日 Todo</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2.5 text-[#64748B]">
                    <span>{item.isSample ? '参考样本' : '已核验'}</span>
                    <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                    <button
                      type="button"
                      onClick={() => onInspectSource(item.source)}
                      className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4 cursor-pointer"
                    >
                      <span>来源：{item.source.platform}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

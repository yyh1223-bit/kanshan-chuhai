import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Check,
  ExternalLink,
  Plus,
} from 'lucide-react';
import { SourceLink } from './SourceLink.tsx';
import type {
  FxRateItem,
  SourceReference,
  TariffPolicyItem,
  TodoPriority,
} from '../types/dailyBrief.ts';

interface FxTariffSectionProps {
  fxRates: FxRateItem[];
  tariffPolicies: TariffPolicyItem[];
  addedTodoKeys: Set<string>;
  onAddQuickTodo: (item: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: 'fx_tariff';
    linkLabel: string;
  }) => void;
  onInspectSource: (source: SourceReference) => void;
}

function InteractiveFxSparkline({
  values,
  dates,
  unitDecimals,
  isUp,
  hoveredIndex,
  onHoverIndex,
}: {
  values: number[];
  dates?: string[];
  unitDecimals: number;
  isUp: boolean;
  hoveredIndex: number | null;
  onHoverIndex: (idx: number | null) => void;
}) {
  if (values.length < 2) return null;
  const width = 120;
  const height = 42;
  const padX = 7;
  const padY = 7;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 0.001;

  const points = values.map((v, idx) => {
    const x = padX + (idx / (values.length - 1)) * (width - padX * 2);
    const y = height - padY - ((v - min) / range) * (height - padY * 2);
    return { x, y, value: v, date: dates?.[idx] ?? `D${idx + 1}` };
  });

  const polylinePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = [
    `M ${points[0].x.toFixed(1)} ${height - 2}`,
    ...points.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`),
    `L ${points[points.length - 1].x.toFixed(1)} ${height - 2}`,
    'Z',
  ].join(' ');

  const strokeColor = isUp ? '#1D4ED8' : '#C2410C';
  const fillColor = isUp ? 'rgba(29, 78, 216, 0.10)' : 'rgba(194, 65, 12, 0.10)';
  const activeIdx = hoveredIndex ?? points.length - 1;
  const activePt = points[activeIdx];
  const stepWidth = (width - padX * 2) / Math.max(points.length - 1, 1);

  return (
    <div className="w-[88px] sm:w-[96px] xl:w-[116px] shrink-0 overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[40px] block"
        preserveAspectRatio="xMidYMid meet"
        aria-label="近 7 日汇率交互走势图"
        onMouseLeave={() => onHoverIndex(null)}
      >
        <path d={areaPath} fill={fillColor} />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polylinePoints}
        />
        <line
          x1={activePt.x}
          y1={padY}
          x2={activePt.x}
          y2={height - 2}
          stroke={strokeColor}
          strokeOpacity="0.24"
          strokeDasharray="2 2"
        />
        <circle
          cx={activePt.x}
          cy={activePt.y}
          r="3.2"
          fill={strokeColor}
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
        {points.map((pt, idx) => (
          <rect
            key={idx}
            x={Math.max(0, pt.x - stepWidth / 2)}
            y={0}
            width={stepWidth}
            height={height}
            fill="transparent"
            className="cursor-crosshair"
            onMouseEnter={() => onHoverIndex(idx)}
          >
            <title>
              {pt.date}: {pt.value.toFixed(unitDecimals)}
            </title>
          </rect>
        ))}
      </svg>
    </div>
  );
}

export function FxTariffSection({
  fxRates,
  tariffPolicies,
  addedTodoKeys,
  onAddQuickTodo,
  onInspectSource,
}: FxTariffSectionProps) {
  const [hoveredByPair, setHoveredByPair] = useState<Record<string, number | null>>({});
  const [calcCurrencyId, setCalcCurrencyId] = useState<string>(fxRates[0]?.id ?? '');
  const [payoutAmount, setPayoutAmount] = useState<string>('10000');

  const selectedFx = useMemo(() => {
    return fxRates.find((f) => f.id === calcCurrencyId) ?? fxRates[0] ?? null;
  }, [fxRates, calcCurrencyId]);

  const settlementEstimate = useMemo(() => {
    if (!selectedFx) return null;
    const amount = Math.max(0, Number(payoutAmount) || 0);
    const todayRmb = amount * selectedFx.rate;
    const firstRate = selectedFx.sevenDayTrend[0] ?? selectedFx.rate;
    const weekAgoRmb = amount * firstRate;
    const diffRmb = todayRmb - weekAgoRmb;
    return { amount, todayRmb, weekAgoRmb, diffRmb, firstRate };
  }, [selectedFx, payoutAmount]);

  return (
    <section
      id="section-fx-tariff"
      aria-labelledby="heading-fx-tariff"
      className="space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-fx-tariff"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              汇率和关税政策变化
            </h2>
            <span className="text-xs text-[#64748B] font-data">
              主要结算币种 7 日走势 · 美欧清关与税费节点
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            直接关联结汇时机、新品核价汇损缓冲以及直邮 / 海外仓清关合规风险，悬停走势图可逐日查价
          </p>
        </div>
      </div>

      {/* FX Rate Cards — strictly clipped inside card borders with responsive sparkline & single-line bps */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {fxRates.length === 0 && (
          <p className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-sm text-[#475569] md:col-span-3">
            本期未取得汇率数据。
          </p>
        )}
        {fxRates.map((fx) => {
          const isUp = fx.dailyChangePct >= 0;
          const hoverIdx = hoveredByPair[fx.id] ?? null;
          const displayRate =
            hoverIdx !== null && fx.sevenDayTrend[hoverIdx] !== undefined
              ? fx.sevenDayTrend[hoverIdx]
              : fx.rate;
          const displayMeta =
            hoverIdx !== null
              ? fx.sevenDayDates?.[hoverIdx] ?? `第 ${hoverIdx + 1} 日`
              : fx.dailyChangeBps
              ? fx.dailyChangeBps.replace(/\s+/g, '')
              : fx.updatedAtBeijing.slice(5, 10);

          const minVal = Math.min(...fx.sevenDayTrend);
          const maxVal = Math.max(...fx.sevenDayTrend);
          const range = maxVal - minVal || 0.0001;
          const posPct = Math.min(100, Math.max(0, ((fx.rate - minVal) / range) * 100));

          return (
            <article
              key={fx.id}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between overflow-hidden min-w-0"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-data font-semibold text-[#0F172A] whitespace-nowrap">
                    {fx.pair}
                  </span>
                  <span className="text-[#64748B] truncate">
                    {fx.label}
                    {fx.isSample ? ' · 参考样本' : ' · 实时来源'}
                  </span>
                </div>

                <div className="mt-3.5 flex items-end justify-between gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <div className="font-data text-[23px] xl:text-[26px] font-bold tracking-tight text-[#0F172A] leading-none whitespace-nowrap">
                      {displayRate.toFixed(fx.unitDecimals)}
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 font-data text-xs whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-0.5 font-semibold ${
                          isUp ? 'text-[#1D4ED8]' : 'text-[#C2410C]'
                        }`}
                      >
                        {isUp ? (
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {isUp ? '+' : ''}
                        {fx.dailyChangePct.toFixed(2)}%
                      </span>
                      <span className="text-[#94A3B8]">·</span>
                      <span className="text-[#64748B]">{displayMeta}</span>
                    </div>
                  </div>

                  <InteractiveFxSparkline
                    values={fx.sevenDayTrend}
                    dates={fx.sevenDayDates}
                    unitDecimals={fx.unitDecimals}
                    isUp={isUp}
                    hoveredIndex={hoverIdx}
                    onHoverIndex={(idx) =>
                      setHoveredByPair((prev) => ({ ...prev, [fx.id]: idx }))
                    }
                  />
                </div>

                {/* 7-Day Range Position Meter */}
                <div className="mt-4 pt-3 border-t border-[#F1F5F9]">
                  <div className="flex items-center justify-between text-[11px] font-data text-[#64748B] mb-1.5">
                    <span>7 日低 {minVal.toFixed(fx.unitDecimals)}</span>
                    <span>7 日高 {maxVal.toFixed(fx.unitDecimals)}</span>
                  </div>
                  <div className="relative h-1.5 bg-[#EDF2F7] rounded-full">
                    <div
                      className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-white ${
                        isUp ? 'bg-[#1D4ED8]' : 'bg-[#C2410C]'
                      }`}
                      style={{ left: `${posPct}%` }}
                    />
                  </div>
                </div>
              </div>

              <p className="mt-3.5 text-xs leading-relaxed text-[#475569]">
                {fx.sellerImpact}
              </p>
            </article>
          );
        })}
      </div>

      {/* Inline Quick FX Settlement Impact Calculator */}
      {selectedFx && settlementEstimate && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] whitespace-nowrap">
              <Calculator className="w-4 h-4 text-[#1D4ED8] shrink-0" />
              <span>回款结汇快算</span>
            </div>

            <div className="inline-flex items-center p-0.5 bg-[#EBF0F7] rounded-lg">
              {fxRates.map((fx) => {
                const code = fx.pair.split('/')[0].trim();
                const active = selectedFx.id === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => setCalcCurrencyId(fx.id)}
                    className={`px-2.5 py-1 text-xs font-data font-medium rounded-md transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#64748B]">
              <span>回款金额</span>
              <input
                type="number"
                min="0"
                step="500"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                aria-label="输入待结汇外币金额"
                className="w-28 font-data text-xs font-semibold text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <div>
              <span className="text-[#64748B]">今日参考折算 </span>
              <span className="font-data text-sm font-bold text-[#0F172A]">
                ¥{settlementEstimate.todayRmb.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}
              </span>
            </div>
            <div>
              <span className="text-[#64748B]">较 7 日前汇差 </span>
              <span
                className={`font-data text-sm font-bold ${
                  settlementEstimate.diffRmb >= 0 ? 'text-[#15803D]' : 'text-[#C2410C]'
                }`}
              >
                {settlementEstimate.diffRmb >= 0 ? '+' : '-'}¥
                {Math.abs(settlementEstimate.diffRmb).toLocaleString('zh-CN', {
                  maximumFractionDigits: 0,
                })}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Wide Horizontal Tariff & Customs Policy Cards — matching reference Screenshot 3 */}
      <div className="space-y-4">
        {tariffPolicies.length === 0 && (
          <p className="rounded-xl border border-[#E2E8F0] bg-white p-5 text-sm text-[#475569]">
            本期没有符合筛选条件的官方关税公告。
          </p>
        )}
        {tariffPolicies.map((policy) => {
          const isHigh = policy.urgency === 'high';
          const isAdded = addedTodoKeys.has(policy.id);

          return (
            <article
              key={policy.id}
              className="bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6"
            >
              {/* Header Row: Region + Urgency left, Effective Window + HS Codes right */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-[#0F172A]">{policy.region}</span>
                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isHigh ? 'text-[#C2410C]' : 'text-[#1D4ED8]'
                    }`}
                  >
                    {isHigh && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{policy.urgencyLabel}</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-data text-[#64748B]">
                  <span>{policy.effectiveWindow}</span>
                  {policy.hsCodes && (
                    <>
                      <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                      <span className="text-[#334155] font-medium">{policy.hsCodes}</span>
                    </>
                  )}
                </div>
              </div>

              <h3 className="mt-2.5 text-[16.5px] sm:text-[17.5px] font-bold text-[#0F172A] leading-snug">
                {policy.title}
              </h3>
              <SourceLink url={policy.source?.url} className="mt-1.5" />

              {/* Spacious 3-Column Horizontal Detail Row */}
              <dl className="mt-4 pt-4 border-t border-[#F1F5F9] grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 text-[13.5px] leading-relaxed">
                <div>
                  <dt className="text-xs font-semibold text-[#64748B]">政策变化细节</dt>
                  <dd className="mt-1 text-[#334155]">{policy.summary}</dd>
                </div>
                <div className="md:border-l md:border-[#F1F5F9] md:pl-6">
                  <dt className="text-xs font-semibold text-[#64748B]">影响卖家</dt>
                  <dd className="mt-1 text-[#475569]">{policy.affectedSellers}</dd>
                </div>
                <div className="md:border-l md:border-[#F1F5F9] md:pl-6">
                  <dt className="text-xs font-semibold text-[#1D4ED8]">建议核查动作</dt>
                  <dd className="mt-1 text-[#0F172A] font-medium">{policy.actionHint}</dd>
                </div>
              </dl>

              {/* Footer Actions */}
              <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={isAdded}
                  onClick={() =>
                    onAddQuickTodo({
                      sourceKey: policy.id,
                      title: `[${policy.region.split('·')[0].trim()}] ${policy.actionHint.slice(0, 34)}`,
                      detail: policy.title,
                      category: '关税物流',
                      priority: isHigh ? 'high' : 'medium',
                      linkType: 'fx_tariff',
                      linkLabel: '回到汇率关税',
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
                      <span>已在今日 Todo 看板</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>加入今日 Todo</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectSource(policy.source)}
                  className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4 cursor-pointer"
                >
                  <span>来源：{policy.source.platform}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

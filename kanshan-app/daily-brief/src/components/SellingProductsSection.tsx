import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Compass,
  ExternalLink,
  Flame,
  ListOrdered,
  Plus,
} from 'lucide-react';
import type {
  AmazonSnapshotCard,
  KalodataProductItem,
  KalodataRankingSection,
  TodoPriority,
} from '../types/dailyBrief.ts';

export type RankingMetric = 'gmv' | 'units' | 'growth';

interface SellingProductsSectionProps {
  kalodata: KalodataRankingSection;
  amazonSnapshots: AmazonSnapshotCard[];
  metric: RankingMetric;
  onChangeMetric: (metric: RankingMetric) => void;
  selectedProductId: string | null;
  onSelectProduct: (productId: string) => void;
  onOpenFullRanking: () => void;
  onStartSelectionFromProduct: (product: KalodataProductItem) => void;
  addedTodoKeys: Set<string>;
  onAddQuickTodo: (item: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: 'product_rank';
    linkLabel: string;
    targetId: string;
  }) => void;
}

function formatUsd(val: number | null): string {
  if (val === null) return '—';
  if (val >= 1000000) {
    return `$${(val / 1000000).toFixed(2)}M`;
  }
  return `$${val.toLocaleString('en-US')}`;
}

function formatUnits(val: number | null): string {
  if (val === null) return '—';
  return `${val.toLocaleString('en-US')} 件`;
}

export function SellingProductsSection({
  kalodata,
  amazonSnapshots,
  metric,
  onChangeMetric,
  selectedProductId,
  onSelectProduct,
  onOpenFullRanking,
  onStartSelectionFromProduct,
  addedTodoKeys,
  onAddQuickTodo,
}: SellingProductsSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<string>('全部');

  const categoryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of kalodata.items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    const topCats = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([cat]) => cat);
    const hasNew = kalodata.items.some((item) => item.isNewEntrant);
    return ['全部', ...(hasNew ? ['新晋黑马'] : []), ...topCats];
  }, [kalodata.items]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === '全部') return kalodata.items;
    if (categoryFilter === '新晋黑马') {
      return kalodata.items.filter((item) => item.isNewEntrant);
    }
    return kalodata.items.filter((item) => item.category === categoryFilter);
  }, [kalodata.items, categoryFilter]);

  const topSixItems = useMemo(() => {
    const getVal = (item: KalodataProductItem) => {
      if (metric === 'gmv') return item.gmvUsd;
      if (metric === 'units') return item.unitsSold;
      return item.gmvChangePct;
    };
    return [...filteredItems]
      .filter((item) => getVal(item) !== null)
      .sort((a, b) => (getVal(b) ?? -999) - (getVal(a) ?? -999))
      .slice(0, 6);
  }, [filteredItems, metric]);

  const maxMetricValue = useMemo(() => {
    if (topSixItems.length === 0) return 1;
    return Math.max(
      ...topSixItems.map((item) => {
        if (metric === 'gmv') return item.gmvUsd ?? 0;
        if (metric === 'units') return item.unitsSold ?? 0;
        return Math.max(item.gmvChangePct ?? 0, 0);
      }),
      1
    );
  }, [topSixItems, metric]);

  const selectedProduct = useMemo(() => {
    if (kalodata.items.length === 0) return null;
    const found = topSixItems.find((item) => item.id === selectedProductId);
    if (found) return found;
    const anyFound = kalodata.items.find((item) => item.id === selectedProductId);
    return topSixItems[0] ?? anyFound ?? kalodata.items[0];
  }, [kalodata.items, selectedProductId, topSixItems]);

  const summaryKpis = useMemo(() => {
    const totalGmvTop6 = kalodata.items
      .slice(0, 6)
      .reduce((acc, item) => acc + (item.gmvUsd ?? 0), 0);
    const totalUnitsTop6 = kalodata.items
      .slice(0, 6)
      .reduce((acc, item) => acc + (item.unitsSold ?? 0), 0);
    const newEntrantCount = kalodata.items.filter((i) => i.isNewEntrant).length;
    const topGrowing = kalodata.items.reduce<KalodataProductItem | null>((best, item) => {
      if (item.gmvChangePct === null) return best;
      if (!best || (best.gmvChangePct ?? -Infinity) < item.gmvChangePct) return item;
      return best;
    }, null);
    const maxGrowth = topGrowing?.gmvChangePct ?? null;
    const topGrowthLabel = topGrowing
      ? `${topGrowing.category}品类增速居前`
      : '以近 7 天实时销售额排序';
    return { totalGmvTop6, totalUnitsTop6, newEntrantCount, maxGrowth, topGrowthLabel };
  }, [kalodata.items]);

  const selectedIsAdded = selectedProduct ? addedTodoKeys.has(selectedProduct.id) : false;

  return (
    <section
      id="section-selling-products"
      aria-labelledby="heading-selling-products"
      className="space-y-5"
    >
      {/* Section Header + Metric Segmented Control */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-selling-products"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              今日爆品追踪
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
              <span className="font-medium text-[#334155]">{kalodata.sourceName}</span>
              <span aria-hidden="true">·</span>
              <span>{kalodata.market}</span>
              <span aria-hidden="true">·</span>
              <span className="font-data">{kalodata.periodLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-data">更新于 {kalodata.updatedAtBeijing}</span>
              <span aria-hidden="true">·</span>
              {kalodata.status !== 'ok' || kalodata.items.length === 0 ? (
                <span className="text-[#C2410C] font-medium">数据缺失</span>
              ) : kalodata.isSample ? (
                <span className="text-[#64748B] font-medium">参考样本</span>
              ) : (
                <span className="text-[#15803D] font-medium">实时来源</span>
              )}
            </div>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            追踪美区热卖新品与环比黑马，支持按销售额 / 销量 / 增速切换并拆解爆单短视频结构
          </p>
        </div>

        {/* Segmented Control for GMV vs Units vs Growth */}
        <div
          className="inline-flex items-center p-1 bg-[#EBF0F7] rounded-lg self-start md:self-auto shrink-0"
          role="tablist"
          aria-label="榜单排序指标"
        >
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'gmv'}
            onClick={() => onChangeMetric('gmv')}
            className={`px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              metric === 'gmv'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            销售额 (GMV)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'units'}
            onClick={() => onChangeMetric('units')}
            className={`px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              metric === 'units'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            销量 (件)
          </button>
          {kalodata.hasPriorPeriod && (
            <button
              type="button"
              role="tab"
              aria-selected={metric === 'growth'}
              onClick={() => onChangeMetric('growth')}
              className={`px-3 py-1.5 text-xs sm:text-[13px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                metric === 'growth'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              环比增速
            </button>
          )}
        </div>
      </div>

      {/* Flat 4-Column KPI Strip (single elevation, hairline dividers) */}
      {kalodata.status === 'ok' && kalodata.items.length > 0 && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EEF2F6]">
          <div className="px-5 py-4">
            <div className="text-xs text-[#64748B]">Top 6 近 7 日 GMV 合计</div>
            <div className="mt-1.5 font-data text-[22px] font-bold text-[#0F172A] leading-none">
              {formatUsd(summaryKpis.totalGmvTop6)}
            </div>
            <div className="mt-1 text-xs text-[#64748B] font-data">
              累计出单 {summaryKpis.totalUnitsTop6.toLocaleString('en-US')} 件
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs text-[#64748B]">本周新晋黑马新品</div>
            <div className="mt-1.5 font-data text-[22px] font-bold text-[#1D4ED8] leading-none">
              {summaryKpis.newEntrantCount}
              <span className="text-xs font-sans font-medium text-[#64748B] ml-1">款</span>
            </div>
            <div className="mt-1 text-xs text-[#64748B]">近上架或高增速重点款</div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs text-[#64748B]">最高周环比增速</div>
            <div className={`mt-1.5 font-data text-[22px] font-bold leading-none ${
              summaryKpis.maxGrowth !== null && summaryKpis.maxGrowth < 0 ? 'text-[#C2410C]' : 'text-[#15803D]'
            }`}>
              {summaryKpis.maxGrowth !== null
                ? `${summaryKpis.maxGrowth >= 0 ? '+' : ''}${summaryKpis.maxGrowth.toFixed(1)}%`
                : '—'}
            </div>
            <div className="mt-1 text-xs text-[#64748B]">{summaryKpis.topGrowthLabel}</div>
          </div>

          <div className="px-5 py-4">
            <div className="text-xs text-[#64748B]">本期监测榜单样本</div>
            <div className="mt-1.5 font-data text-[22px] font-bold text-[#0F172A] leading-none">
              {kalodata.items.length}
              <span className="text-xs font-sans font-medium text-[#64748B] ml-1">款</span>
            </div>
            <button
              type="button"
              onClick={onOpenFullRanking}
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
            >
              <span>打开完整数据表</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Bar Chart + Selected Product Deep-Dive */}
      {kalodata.status === 'missing' || kalodata.items.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#C2410C] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-[15px] font-semibold text-[#0F172A]">
                Kalodata TikTok Shop 榜单数据缺失
              </h3>
              <p className="mt-1 text-sm text-[#475569] max-w-2xl">
                {kalodata.missingReason ?? '当前指标暂无可显示的榜单数据。'}
              </p>
            </div>
          </div>
          <a
            href={kalodata.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
          >
            <span>前往 Kalodata 查看</span>
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 7 cols: Category Filter + Visual Horizontal Bar Chart */}
          <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-3.5 border-b border-[#F1F5F9]">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="按类目筛选爆品">
                  {categoryOptions.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onOpenFullRanking}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                  <span>完整榜单 ({kalodata.items.length})</span>
                </button>
              </div>

              {topSixItems.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#64748B]">
                  该筛选条件下暂无符合指标的商品，请切换「全部」查看。
                </div>
              ) : (
                <div className="space-y-2" role="listbox" aria-label="爆品排行可视化条形图">
                  {topSixItems.map((item, idx) => {
                    const rawVal =
                      metric === 'gmv'
                        ? item.gmvUsd
                        : metric === 'units'
                        ? item.unitsSold
                        : item.gmvChangePct;
                    const pct = Math.max(
                      8,
                      Math.round((Math.max(rawVal ?? 0, 0) / maxMetricValue) * 100)
                    );
                    const isSelected = selectedProduct?.id === item.id;
                    const changePct =
                      metric === 'units' ? item.unitsChangePct : item.gmvChangePct;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => onSelectProduct(item.id)}
                        className={`w-full text-left rounded-xl px-3.5 py-3.5 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                          isSelected
                            ? 'bg-[#EFF6FF] ring-1 ring-inset ring-[#93C5FD]'
                            : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <div className="flex items-baseline gap-2.5 min-w-0">
                            <span
                              className={`font-data text-xs font-semibold w-5 shrink-0 ${
                                isSelected || idx === 0 ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                              }`}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="text-[14.5px] font-semibold text-[#0F172A] truncate">
                              {item.shortName}
                            </span>
                            <span className="hidden sm:inline text-xs text-[#64748B] whitespace-nowrap shrink-0">
                              {item.category}
                            </span>
                            {item.isNewEntrant && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#C2410C] whitespace-nowrap shrink-0">
                                <Flame className="w-3 h-3" />
                                <span>新晋</span>
                              </span>
                            )}
                          </div>

                          <div className="flex items-baseline gap-3 shrink-0">
                            {metric !== 'growth' &&
                              kalodata.hasPriorPeriod &&
                              changePct !== null && (
                                <span
                                  className={`font-data text-xs font-semibold inline-flex items-center whitespace-nowrap ${
                                    changePct >= 0 ? 'text-[#15803D]' : 'text-[#C2410C]'
                                  }`}
                                >
                                  {changePct >= 0 ? (
                                    <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                                  ) : (
                                    <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />
                                  )}
                                  {changePct >= 0
                                    ? `+${changePct.toFixed(1)}%`
                                    : `${changePct.toFixed(1)}%`}
                                </span>
                              )}
                            <span className="font-data text-[15px] font-bold text-[#0F172A] min-w-[82px] text-right whitespace-nowrap">
                              {metric === 'gmv'
                                ? formatUsd(item.gmvUsd)
                                : metric === 'units'
                                ? formatUnits(item.unitsSold)
                                : item.gmvChangePct !== null
                                ? `${item.gmvChangePct >= 0 ? '+' : ''}${item.gmvChangePct.toFixed(1)}%`
                                : '—'}
                            </span>
                          </div>
                        </div>

                        {/* Horizontal Bar Track — sleek rounded-full cobalt bar */}
                        <div className="mt-2.5 ml-7 h-2.5 bg-[#EDF2F7] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              isSelected
                                ? 'bg-[#1D4ED8]'
                                : idx === 0
                                ? 'bg-[#2563EB]'
                                : 'bg-[#60A5FA]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 5 cols: Clicked Product Deep-Dive Card */}
          <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
            {selectedProduct ? (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-semibold text-[#1D4ED8]">爆品深度拆解</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedProduct.category}</span>
                      {selectedProduct.isNewEntrant && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#C2410C]">本周新晋黑马</span>
                        </>
                      )}
                    </div>
                    <span className="font-data text-xs text-[#475569]">
                      总榜 #{selectedProduct.rank}
                      {kalodata.hasPriorPeriod && selectedProduct.prevRank !== null
                        ? ` (上期 #${selectedProduct.prevRank})`
                        : ''}
                    </span>
                  </div>

                  <h3 className="mt-4 text-[17px] font-semibold text-[#0F172A] leading-snug">
                    {selectedProduct.shortName}
                  </h3>
                  {selectedProduct.title !== selectedProduct.shortName && (
                    <details className="mt-1 text-xs text-[#64748B]">
                      <summary className="cursor-pointer hover:text-[#1D4ED8]">查看英文原标题</summary>
                      <p className="mt-1 break-words font-data text-[11.5px]">{selectedProduct.title}</p>
                    </details>
                  )}

                  {/* Big Key Metrics Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 py-4 border-y border-[#F1F5F9]">
                    <div>
                      <div className="text-xs text-[#64748B]">近 7 天销售额</div>
                      <div className="mt-1 font-data text-[22px] font-semibold text-[#0F172A] leading-none">
                        {formatUsd(selectedProduct.gmvUsd)}
                      </div>
                      <div className="mt-1 text-xs font-data text-[#64748B]">
                        {kalodata.hasPriorPeriod && selectedProduct.gmvChangePct !== null
                          ? `较上期 ${selectedProduct.gmvChangePct >= 0 ? '+' : ''}${selectedProduct.gmvChangePct}%`
                          : '暂无上期对比'}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs text-[#64748B]">近 7 天销量</div>
                      <div className="mt-1 font-data text-[22px] font-semibold text-[#0F172A] leading-none">
                        {selectedProduct.unitsSold?.toLocaleString('en-US') ?? '—'}
                        <span className="text-xs font-sans font-normal text-[#64748B] ml-1">件</span>
                      </div>
                      <div className="mt-1 text-xs font-data text-[#64748B]">
                        成交均价 {formatUsd(selectedProduct.avgPriceUsd)}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs text-[#64748B]">带货达人数</div>
                      <div className="mt-1 font-data text-[16px] font-semibold text-[#0F172A]">
                        {selectedProduct.creatorCount === null
                          ? '暂无'
                          : `${selectedProduct.creatorCount} 位`}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs text-[#64748B]">关联带货短视频</div>
                      <div className="mt-1 font-data text-[16px] font-semibold text-[#0F172A]">
                        {selectedProduct.videoCount === null
                          ? '暂无'
                          : `${selectedProduct.videoCount} 条`}
                      </div>
                    </div>
                  </div>

                  {/* Visual Channel Contribution Bar */}
                  {selectedProduct.videoSharePct != null && (
                    <div className="mt-4 pb-4 border-b border-[#F1F5F9]">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-[#475569] font-medium">成交来源拆解</span>
                        <span className="font-data text-[#1D4ED8] font-semibold">
                          短视频带货 {selectedProduct.videoSharePct}% · 商城/直播{' '}
                          {100 - selectedProduct.videoSharePct}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-[#E2E8F0] rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-[#1D4ED8]"
                          style={{ width: `${selectedProduct.videoSharePct}%` }}
                        />
                        <div
                          className="h-full bg-[#93C5FD]"
                          style={{ width: `${100 - selectedProduct.videoSharePct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Actionable Insights */}
                  <div className="mt-4 space-y-2.5 text-[13px] leading-relaxed">
                    <p className="text-[#334155]">
                      <span className="font-semibold text-[#0F172A]">爆单驱动：</span>
                      {selectedProduct.whySelling}
                    </p>
                    <p className="text-[#475569]">
                      <span className="font-semibold text-[#0F172A]">高转化钩子：</span>
                      {selectedProduct.topVideoHook}
                    </p>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="mt-5 pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartSelectionFromProduct(selectedProduct)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>带入选品研究</span>
                    </button>

                    <button
                      type="button"
                      disabled={selectedIsAdded}
                      onClick={() =>
                        onAddQuickTodo({
                          sourceKey: selectedProduct.id,
                          title: `测算「${selectedProduct.shortName.slice(0, 22)}」拿样与毛利`,
                          detail: `美区均价 ${formatUsd(selectedProduct.avgPriceUsd)}，7日销量 ${formatUnits(selectedProduct.unitsSold)}。`,
                          category: '选品测款',
                          priority: 'medium',
                          linkType: 'product_rank',
                          linkLabel: '回到爆品榜单',
                          targetId: selectedProduct.id,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        selectedIsAdded
                          ? 'text-[#15803D] border-[#BBF7D0] bg-[#F0FDF4] cursor-default'
                          : 'text-[#334155] border-[#CBD5E1] bg-white hover:border-[#93C5FD] hover:text-[#1D4ED8] cursor-pointer'
                      }`}
                    >
                      {selectedIsAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>已加 Todo</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>加入 Todo</span>
                        </>
                      )}
                    </button>
                  </div>

                  <a
                    href={selectedProduct.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] hover:text-[#1D4ED8] underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>原榜单</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </>
            ) : (
              <div className="text-sm text-[#64748B]">点击左侧任意商品查看详细数据与拆解。</div>
            )}
          </div>
        </div>
      )}

      {/* Amazon Cross-Site Snapshot Cards */}
      <div className="pt-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-[15px] font-semibold text-[#0F172A]">
              Amazon 跨站点榜单快照
            </h3>
            <span className="text-xs text-[#64748B]">
              对比美 / 德 / 英站点热卖榜位，单次快照标「当前畅销」，有前后周期则展示排名变化
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {amazonSnapshots.map((card) => {
            const isMissing = card.snapshotMode === 'missing';
            const isMulti = card.snapshotMode === 'multi_period';

            return (
              <article
                key={card.id}
                className={`bg-white border rounded-xl p-4 sm:p-5 flex flex-col justify-between ${
                  isMissing ? 'border-dashed border-[#CBD5E1] bg-[#FAFCFF]' : 'border-[#E2E8F0]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F172A]">{card.site}</span>
                    <span
                      className={`font-medium ${
                        isMissing
                          ? 'text-[#C2410C]'
                          : isMulti
                          ? 'text-[#15803D]'
                          : 'text-[#1D4ED8]'
                      }`}
                    >
                      {card.statusText}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-[#64748B] truncate" title={card.category}>
                    {card.category}
                  </p>

                  {isMissing ? (
                    <div className="mt-4 py-2">
                      <div className="text-sm font-medium text-[#475569]">暂无有效榜单快照</div>
                      <p className="mt-1 text-xs text-[#64748B] leading-relaxed">
                        {card.missingReason ?? '该站点今日数据缺失，暂不展示估算榜位。'}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#0F172A] truncate">
                          {card.productTitle}
                        </div>
                        <div className="mt-1 text-xs text-[#64748B] font-data">
                          {isMulti && card.prevRank && card.rank
                            ? `#${card.prevRank} → #${card.rank} · ${card.deltaText}`
                            : '仅本期单次快照 · 当前畅销'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-data text-[26px] font-bold leading-none text-[#0F172A]">
                          #{card.rank}
                        </div>
                        <div className="mt-1 text-[11px] text-[#64748B]">类目榜位</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#64748B]">
                  <span className="font-data">
                    {card.snapshotTimeBeijing.slice(5)} 北京时间
                    {card.snapshotMode === 'missing'
                      ? ' · 数据缺失'
                      : card.isSample
                        ? ' · 参考样本'
                        : ' · 实时来源'}
                  </span>
                  <a
                    href={card.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#475569] hover:text-[#1D4ED8] underline underline-offset-2"
                  >
                    <span>看站点</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

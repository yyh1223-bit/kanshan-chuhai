import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { REAL_API_FIELD_SPECS } from '../data/dailyBriefRepository.ts';
import type {
  DailyBriefIssue,
  KalodataProductItem,
  SourceReference,
} from '../types/dailyBrief.ts';
import type { RankingMetric } from './SellingProductsSection.tsx';

export type ActiveDrawerState =
  | { type: 'closed' }
  | { type: 'full_ranking' }
  | { type: 'sources'; highlightSourceId?: string }
  | { type: 'api_spec' };

interface DetailDrawersProps {
  drawer: ActiveDrawerState;
  issue: DailyBriefIssue;
  rankingMetric: RankingMetric;
  onChangeRankingMetric: (metric: RankingMetric) => void;
  onClose: () => void;
  onSelectRankingProduct: (productId: string) => void;
  onStartSelectionFromProduct: (product: KalodataProductItem) => void;
  onVerifyReadEndpoint: () => Promise<void>;
  onTriggerGenerateEndpoint: () => Promise<void>;
  simulateMissing: boolean;
  onToggleSimulateMissing: () => void;
  apiCheckMessage: string | null;
  apiBusy: boolean;
}

export function DetailDrawers({
  drawer,
  issue,
  rankingMetric,
  onChangeRankingMetric,
  onClose,
  onSelectRankingProduct,
  onStartSelectionFromProduct,
  onVerifyReadEndpoint,
  onTriggerGenerateEndpoint,
  simulateMissing,
  onToggleSimulateMissing,
  apiCheckMessage,
  apiBusy,
}: DetailDrawersProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRanking = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...issue.kalodata.items].sort((a, b) => {
      if (rankingMetric === 'gmv') return (b.gmvUsd ?? -1) - (a.gmvUsd ?? -1);
      if (rankingMetric === 'units') return (b.unitsSold ?? -1) - (a.unitsSold ?? -1);
      return (b.gmvChangePct ?? -999) - (a.gmvChangePct ?? -999);
    });
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.shortName.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [issue.kalodata.items, rankingMetric, searchQuery]);

  if (drawer.type === 'closed') return null;

  const isWide = drawer.type === 'full_ranking' || drawer.type === 'api_spec';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/30 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={`relative z-10 bg-white h-full w-full ${
          isWide ? 'max-w-3xl' : 'max-w-xl'
        } border-l border-[#E2E8F0] flex flex-col shadow-xl`}
      >
        {/* Drawer Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-[#0F172A] truncate">
              {drawer.type === 'full_ranking' && `Kalodata 完整榜单 (${issue.kalodata.items.length})`}
              {drawer.type === 'sources' && `本期全部来源 (${issue.allSources.length})`}
              {drawer.type === 'api_spec' && '同日稳定机制与真实接口字段规范'}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] font-data">
              期次 {issue.beijingDate} 北京时间 · {issue.issueId}
              {issue.isSample ? ' · 示例' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
            aria-label="关闭抽屉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {/* 1. Full Kalodata Ranking Drawer */}
          {drawer.type === 'full_ranking' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="按商品名或类目筛选…"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                </div>

                <div className="inline-flex items-center p-1 bg-[#EBF0F7] rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeRankingMetric('gmv')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      rankingMetric === 'gmv'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    按销售额
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeRankingMetric('units')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      rankingMetric === 'units'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569]'
                    }`}
                  >
                    按销量
                  </button>
                </div>
              </div>

              {issue.kalodata.status === 'missing' ? (
                <div className="border border-dashed border-[#CBD5E1] rounded-lg p-6 text-sm text-[#475569]">
                  {issue.kalodata.missingReason}
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                        <th className="py-2.5 px-3 w-12">#</th>
                        <th className="py-2.5 px-3">商品与类目</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">7日销售额</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">7日销量</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">环比</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-sm">
                      {filteredRanking.map((item, idx) => {
                        const delta =
                          rankingMetric === 'gmv' ? item.gmvChangePct : item.unitsChangePct;
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-[#F8FAFC] transition-colors"
                          >
                            <td className="py-3 px-3 font-data text-xs font-semibold text-[#64748B]">
                              {String(idx + 1).padStart(2, '0')}
                            </td>
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectRankingProduct(item.id);
                                  onClose();
                                }}
                                className="text-left font-medium text-[#0F172A] hover:text-[#1D4ED8] cursor-pointer"
                              >
                                {item.shortName}
                              </button>
                              <div className="text-xs text-[#64748B]">
                                {item.category} · 单位价格 {item.avgPriceUsd === null ? '—' : '$' + item.avgPriceUsd.toFixed(2)} ·{' '}
                                {item.creatorCount === null ? '达人数据暂无' : item.creatorCount + ' 位达人'}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-data font-semibold text-[#0F172A] whitespace-nowrap">
                              {item.gmvUsd === null ? '—' : '$' + item.gmvUsd.toLocaleString('en-US')}
                            </td>
                            <td className="py-3 px-3 text-right font-data text-[#334155] whitespace-nowrap">
                              {item.unitsSold?.toLocaleString('en-US') ?? '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-data text-xs whitespace-nowrap">
                              {issue.kalodata.hasPriorPeriod && delta !== null ? (
                                <span
                                  className={
                                    delta >= 0
                                      ? 'text-[#15803D] font-medium'
                                      : 'text-[#C2410C] font-medium'
                                  }
                                >
                                  {delta >= 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`}
                                </span>
                              ) : (
                                <span className="text-[#94A3B8]">暂无上期</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  onStartSelectionFromProduct(item);
                                  onClose();
                                }}
                                className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                              >
                                去选品
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredRanking.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-sm text-[#64748B]">
                            没有匹配“{searchQuery}”的榜单商品
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* 2. All Sources Ledger */}
          {drawer.type === 'sources' && (
            <div className="space-y-3">
              <p className="text-xs text-[#64748B] leading-relaxed">
                以下为 {issue.beijingDate}（北京时间）期次引用的全部信息源；示例期次已标注「示例」，缺失采集任务已标明未入库。
              </p>

              <div className="divide-y divide-[#EEF2F6] border border-[#E2E8F0] rounded-xl overflow-hidden">
                {issue.allSources.map((src: SourceReference) => {
                  const isHighlighted = drawer.highlightSourceId === src.id;
                  return (
                    <div
                      key={src.id}
                      className={`p-4 ${isHighlighted ? 'bg-[#EFF6FF]' : 'bg-white'}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-semibold text-[#1D4ED8]">{src.platform}</span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="font-data text-[#64748B]">{src.publishedAt}</span>
                            {!src.verified && (
                              <>
                                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                                <span className="text-[#C2410C] font-medium">采集缺失</span>
                              </>
                            )}
                            {src.isSample && (
                              <>
                                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                                <span className="text-[#64748B]">示例</span>
                              </>
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-semibold text-[#0F172A]">{src.label}</h4>
                          <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                            {src.summary}
                          </p>
                        </div>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0 mt-0.5"
                        >
                          <span>打开</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Real Backend API Contract & Same-Day Stability Controls */}
          {drawer.type === 'api_spec' && (
            <div className="space-y-6">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 space-y-3">
                <div className="text-sm font-semibold text-[#0F172A]">
                  同日稳定验证（读取与生成接口已物理拆分）
                </div>
                <p className="text-xs text-[#475569] leading-relaxed">
                  前端默认只调用 <code className="font-data text-[#1D4ED8]">GET /api/daily-brief?date={issue.beijingDate}</code> 读取当日固化快照，刷新页面不会改变总览、榜单或来源顺序。
                  生成与重算由独立接口 <code className="font-data text-[#1D4ED8]">POST /api/daily-brief/generate</code> 承担。
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={apiBusy}
                    onClick={onVerifyReadEndpoint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] bg-white border border-[#93C5FD] hover:bg-[#EFF6FF] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${apiBusy ? 'animate-spin' : ''}`} />
                    <span>验证读取接口 (GET)</span>
                  </button>

                  <button
                    type="button"
                    disabled={apiBusy}
                    onClick={onTriggerGenerateEndpoint}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>调用生成接口 (POST · 幂等)</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleSimulateMissing}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      simulateMissing
                        ? 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]'
                        : 'bg-white text-[#475569] border-[#CBD5E1] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>{simulateMissing ? '恢复正常示例数据' : '预览榜单缺失状态'}</span>
                  </button>
                </div>

                {apiCheckMessage && (
                  <div className="flex items-start gap-2 pt-2 text-xs text-[#15803D] font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{apiCheckMessage}</span>
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] mb-3">
                  接入真实后端所需预留字段清单
                </h3>
                <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                        <th className="py-2.5 px-3 font-semibold whitespace-nowrap">模块</th>
                        <th className="py-2.5 px-3 font-semibold">字段名 / 路径</th>
                        <th className="py-2.5 px-3 font-semibold">约定说明</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {REAL_API_FIELD_SPECS.map((spec, idx) => (
                        <tr key={idx}>
                          <td className="py-3 px-3 font-medium text-[#0F172A] whitespace-nowrap align-top">
                            {spec.section}
                          </td>
                          <td className="py-3 px-3 font-data text-[#1D4ED8] align-top">
                            <div>{spec.field}</div>
                            <div className="text-[11px] text-[#64748B] mt-0.5">{spec.type}</div>
                          </td>
                          <td className="py-3 px-3 text-[#334155] leading-relaxed align-top">
                            {spec.description}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

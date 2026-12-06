import { useState } from 'react';
import { ArrowLeft, CheckSquare, Square } from 'lucide-react';

export interface SelectionDraft {
  topic: string;
  sourceLabel: string;
  suggestedPriceUsd: number;
  notes: string;
}

interface SelectionWorkbenchViewProps {
  draft: SelectionDraft;
  onBackToBrief: () => void;
}

export function SelectionWorkbenchView({
  draft,
  onBackToBrief,
}: SelectionWorkbenchViewProps) {
  const [salePrice, setSalePrice] = useState<number>(draft.suggestedPriceUsd);
  const [productCost, setProductCost] = useState<number>(4.5);
  const [shippingCost, setShippingCost] = useState<number>(5.8);
  const [creatorCommissionPct, setCreatorCommissionPct] = useState<number>(15);
  const [platformFeePct, setPlatformFeePct] = useState<number>(6);
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({
    0: true,
    1: false,
    2: false,
    3: false,
  });

  const commissionCost = (salePrice * creatorCommissionPct) / 100;
  const platformFee = (salePrice * platformFeePct) / 100;
  const totalCost = productCost + shippingCost + commissionCost + platformFee;
  const netProfit = salePrice - totalCost;
  const marginPct = salePrice > 0 ? (netProfit / salePrice) * 100 : 0;

  const checklist = [
    '核对 1688 / 合作工厂最小起订量（目标 30–50 件小批测款）',
    '排查美区外观专利、类目资质及成分/电器认证要求',
    '准备 15 秒前后对比实拍分镜脚本并同步给寄样达人',
    '核算直邮小包与美西海外仓履约时效及退货损耗',
  ];

  const toggleStep = (idx: number) => {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={onBackToBrief}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回出海机会日报</span>
          </button>
          <h1 className="text-[22px] font-bold tracking-tight text-[#0F172A]">
            选品研究 · 快速测算与立项核查
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            已从日报带入方向：{draft.sourceLabel}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 7 cols: Direction + Margin Calculator */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="pb-4 border-b border-[#F1F5F9]">
            <div className="text-xs font-medium text-[#64748B]">当前验证方向</div>
            <h2 className="mt-1 text-lg font-semibold text-[#0F172A]">{draft.topic}</h2>
            <p className="mt-1.5 text-sm text-[#475569]">{draft.notes}</p>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[#0F172A]">单件毛利快算（USD）</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="text-xs font-medium text-[#475569]">预估售价 ($)</span>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={salePrice}
                  onChange={(e) => setSalePrice(Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full font-data text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#475569]">拿货与包装成本 ($)</span>
                <input
                  type="number"
                  step="0.2"
                  min="0"
                  value={productCost}
                  onChange={(e) => setProductCost(Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full font-data text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-[#475569]">头程 + 尾程物流 ($)</span>
                <input
                  type="number"
                  step="0.2"
                  min="0"
                  value={shippingCost}
                  onChange={(e) => setShippingCost(Math.max(0, Number(e.target.value)))}
                  className="mt-1 w-full font-data text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#475569]">达人佣金 (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={creatorCommissionPct}
                    onChange={(e) => setCreatorCommissionPct(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full font-data text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#475569]">平台抽佣 (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="30"
                    value={platformFeePct}
                    onChange={(e) => setPlatformFeePct(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full font-data text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  />
                </label>
              </div>
            </div>

            <div className="pt-4 border-t border-[#F1F5F9] grid grid-cols-3 gap-4">
              <div>
                <div className="text-xs text-[#64748B]">单件总成本</div>
                <div className="mt-1 font-data text-xl font-semibold text-[#0F172A]">
                  ${totalCost.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">预估单件毛利</div>
                <div
                  className={`mt-1 font-data text-xl font-semibold ${
                    netProfit >= 0 ? 'text-[#1D4ED8]' : 'text-[#C2410C]'
                  }`}
                >
                  ${netProfit.toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">预估毛利率</div>
                <div
                  className={`mt-1 font-data text-xl font-semibold ${
                    marginPct >= 25
                      ? 'text-[#15803D]'
                      : marginPct >= 15
                      ? 'text-[#1D4ED8]'
                      : 'text-[#C2410C]'
                  }`}
                >
                  {marginPct.toFixed(1)}%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Pre-launch Verification Checklist */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#0F172A]">测款前 4 项必查清单</h3>
          <div className="divide-y divide-[#F1F5F9]">
            {checklist.map((item, idx) => {
              const checked = Boolean(checkedSteps[idx]);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleStep(idx)}
                  className="w-full py-3 flex items-start gap-3 text-left hover:bg-[#F8FAFC] rounded-md px-1 transition-colors cursor-pointer"
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
                  )}
                  <span
                    className={`text-sm leading-relaxed ${
                      checked ? 'line-through text-[#94A3B8]' : 'text-[#1E293B]'
                    }`}
                  >
                    {item}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  Check,
  CheckSquare,
  Copy,
} from 'lucide-react';
import type { DailySummarySectionData } from '../types/dailyBrief.ts';

interface DailySummarySectionProps {
  summary: DailySummarySectionData;
  beijingDate: string;
  generatedAtBeijing: string;
  isSample: boolean;
  todoRemainingCount: number;
  onJumpToSection: (anchorId: string) => void;
}

export function DailySummarySection({
  summary,
  beijingDate,
  generatedAtBeijing,
  isSample,
  todoRemainingCount,
  onJumpToSection,
}: DailySummarySectionProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySummary = () => {
    const lines = [
      `【出海机会日报 · ${beijingDate} 今日总结】`,
      summary.headline,
      '',
      summary.leadParagraph,
      '',
      ...summary.keyTakeaways.map((item) => `· ${item.category}：${item.text}`),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      id="section-daily-summary"
      aria-labelledby="heading-daily-summary"
      className="space-y-4"
    >
      {/* Editorial Masthead Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1
            id="heading-daily-summary"
            className="text-[22px] sm:text-[26px] font-bold tracking-tight text-[#0F172A] leading-tight"
          >
            出海机会日报 · 今日总结
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            今日全部情报文字总览：平台动态、爆品追踪、汇率关税、知乎时事、营销 Trend 与待办看板
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
          <span className="font-data">
            北京时间 {beijingDate} · {generatedAtBeijing.slice(11, 16) || '08:30'}
            {isSample ? ' · 含参考样本' : ''}
          </span>
          <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                <span className="text-[#15803D]">已复制总结</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>复制文字总结</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Executive Text Summary Card — Clean editorial typography matching reference */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 sm:p-8">
        <div className="max-w-4xl">
          <h2
            className="text-[20px] sm:text-[24px] font-bold text-[#0F172A] leading-[1.35] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {summary.headline}
          </h2>
          <p className="mt-3.5 text-[14.5px] sm:text-[15.5px] leading-[1.85] text-[#1E293B]">
            {summary.leadParagraph}
          </p>
        </div>

        {/* Clean 2-Column All-Module Digest Index */}
        <div className="mt-6 pt-6 border-t border-[#EEF2F6]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-4">
            {summary.keyTakeaways.map((point) => (
              <button
                key={point.id}
                type="button"
                onClick={() => onJumpToSection(point.anchorId)}
                className="group text-left flex items-start gap-3.5 rounded-lg px-2.5 py-2 -mx-2.5 hover:bg-[#F8FAFC] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                <span className="text-[13px] font-semibold text-[#1D4ED8] whitespace-nowrap pt-0.5 min-w-[66px] shrink-0">
                  {point.category}
                </span>
                <span className="flex-1 text-[13.5px] sm:text-[14px] leading-[1.65] text-[#1E293B] group-hover:text-[#0F172A]">
                  {point.text}
                </span>
                <ArrowDownRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#1D4ED8] shrink-0 mt-1 transition-colors" />
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Reading Guide + Primary CTA to Todo Kanban */}
        <div className="mt-6 pt-5 border-t border-[#EEF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-[12.5px] text-[#64748B] leading-relaxed max-w-2xl">
            {summary.editorNote}
          </p>

          <button
            type="button"
            onClick={() => onJumpToSection('section-todo-kanban')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13.5px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <CheckSquare className="w-4 h-4 shrink-0" />
            <span>直达今日 Todo 看板（待处理 {todoRemainingCount}）</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </section>
  );
}

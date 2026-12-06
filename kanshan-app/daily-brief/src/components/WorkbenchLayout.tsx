import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  CheckSquare,
  Compass,
  Globe2,
  Landmark,
  Menu,
  Newspaper,
  Radar,
  Video,
  X,
} from 'lucide-react';

export type WorkbenchNavKey =
  | 'daily_brief'
  | 'platform_updates'
  | 'rankings'
  | 'fx_tariff'
  | 'news_signals'
  | 'marketing_trends'
  | 'todo_kanban'
  | 'selection';

interface WorkbenchLayoutProps {
  activeNav: WorkbenchNavKey;
  onSelectNav: (nav: WorkbenchNavKey) => void;
  beijingDate: string;
  availableDates: string[];
  todayBeijing: string;
  onChangeDate: (date: string) => void;
  onOpenSources: () => void;
  todoRemainingCount: number;
  children: React.ReactNode;
}

const BRIEF_ANCHOR_ITEMS: Array<{
  key: WorkbenchNavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'daily_brief', label: '今日总结', icon: Newspaper },
  { key: 'platform_updates', label: '平台动态', icon: Globe2 },
  { key: 'rankings', label: '今日爆品追踪', icon: BarChart3 },
  { key: 'fx_tariff', label: '汇率与关税政策', icon: Landmark },
  { key: 'news_signals', label: '知乎与海外时事', icon: Radar },
  { key: 'marketing_trends', label: '营销 Trend', icon: Video },
  { key: 'todo_kanban', label: '今日 Todo 看板', icon: CheckSquare },
];

const NAV_TITLES: Record<WorkbenchNavKey, string> = {
  daily_brief: '出海机会日报 · 今日总结',
  platform_updates: '出海机会日报 · 平台动态',
  rankings: '出海机会日报 · 今日爆品追踪',
  fx_tariff: '出海机会日报 · 汇率与关税政策',
  news_signals: '出海机会日报 · 知乎与海外时事',
  marketing_trends: '出海机会日报 · 营销 Trend',
  todo_kanban: '出海机会日报 · 今日 Todo 看板',
  selection: '选品研究',
};

export function WorkbenchLayout({
  activeNav,
  onSelectNav,
  beijingDate,
  availableDates,
  todayBeijing,
  onChangeDate,
  onOpenSources,
  todoRemainingCount,
  children,
}: WorkbenchLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const embedded = new URLSearchParams(location.search).get('embedded') === '1';

  const handleNavClick = (key: WorkbenchNavKey) => {
    onSelectNav(key);
    setMobileMenuOpen(false);
  };

  const renderNavList = () => (
    <div className="space-y-5">
      <div>
        <div className="px-3 mb-1.5 text-[11px] font-semibold text-[#94A3B8]">
          日报目录
        </div>
        <div className="space-y-0.5">
          {BRIEF_ANCHOR_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#1D4ED8]' : 'text-[#94A3B8]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.key === 'todo_kanban' && todoRemainingCount > 0 && (
                  <span className="font-data text-xs text-[#64748B] shrink-0">
                    {todoRemainingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-4 border-t border-[#EEF2F6] space-y-0.5">
        <div className="px-3 mb-1.5 text-[11px] font-semibold text-[#94A3B8]">
          工作台工具
        </div>
        <a
          href="/workbench.html"
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#1D4ED8] whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#94A3B8] shrink-0" />
          <span>返回卖家工作台</span>
        </a>
        <button
          type="button"
          onClick={() => handleNavClick('selection')}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Compass className="w-4 h-4 text-[#94A3B8] shrink-0" />
          <span>选品研究</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A] flex">
      {/* Desktop Sidebar */}
      <aside
        hidden={embedded}
        className={
          (embedded ? '!hidden ' : '') +
          'hidden lg:flex lg:flex-col lg:w-[240px] lg:shrink-0 bg-white border-r border-[#E2E8F0] sticky top-0 h-screen'
        }
      >
        <div className="h-14 px-5 flex items-center border-b border-[#EEF2F6]">
          <button
            type="button"
            onClick={() => handleNavClick('daily_brief')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center font-bold text-sm tracking-tight shrink-0">
              山
            </span>
            <span className="text-[16px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
              看山出海
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto" aria-label="日报导航">
          {renderNavList()}
        </nav>

        <div className="px-4 py-3.5 border-t border-[#EEF2F6]">
          <button
            type="button"
            onClick={onOpenSources}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-[13px] text-[#475569] hover:text-[#1D4ED8] hover:bg-[#F8FAFC] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>本期来源清单</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {!embedded && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/35"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-64 max-w-[82vw] bg-white h-full flex flex-col border-r border-[#E2E8F0] z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#EEF2F6]">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center font-bold text-sm">
                  山
                </span>
                <span className="font-bold text-[15px] text-[#0F172A]">看山出海</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-[#64748B] hover:text-[#0F172A] rounded-md"
                aria-label="关闭导航菜单"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 overflow-y-auto">{renderNavList()}</nav>
            <div className="p-3 border-t border-[#EEF2F6]">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSources();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#475569] rounded-md hover:bg-[#F8FAFC]"
              >
                <BookOpen className="w-4 h-4" />
                <span>本期来源清单</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
          <div className="h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                hidden={embedded}
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-md"
                aria-label="打开导航"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-[#64748B] whitespace-nowrap">
                  看山出海
                </span>
                <span className="hidden sm:inline text-[#CBD5E1]" aria-hidden="true">
                  /
                </span>
                <span className="font-semibold text-[#0F172A] truncate">
                  {NAV_TITLES[activeNav]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label className="flex items-center gap-2 text-xs sm:text-[13px] text-[#475569]">
                <span className="hidden md:inline whitespace-nowrap">北京时间期次</span>
                <select
                  value={beijingDate}
                  onChange={(e) => onChangeDate(e.target.value)}
                  aria-label="选择北京时间日报期次"
                  className="font-data text-xs sm:text-[13px] font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2.5 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
                >
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                      {d === todayBeijing ? ' (今日)' : ' (往期)'}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={onOpenSources}
                className="hidden sm:inline-flex items-center px-3.5 py-1.5 text-[13px] font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                查看来源
              </button>
            </div>
          </div>

          {/* Sticky single-line section anchor bar when embedded inside workbench iframe */}
          {embedded && (
            <nav
              aria-label="日报章节"
              className="border-t border-[#EEF2F6] px-3 sm:px-6 flex items-center gap-0.5 sm:gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {BRIEF_ANCHOR_ITEMS.map(({ key, label }) => {
                const isActive = activeNav === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleNavClick(key)}
                    className={`relative py-2.5 px-2.5 sm:px-3 text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] rounded-t-md ${
                      isActive
                        ? 'text-[#1D4ED8]'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>{label}</span>
                    {key === 'todo_kanban' && todoRemainingCount > 0 && (
                      <span className="ml-1 font-data text-[11px] text-[#64748B]">
                        ({todoRemainingCount})
                      </span>
                    )}
                    {isActive && (
                      <span
                        className="absolute bottom-0 left-2.5 right-2.5 h-0.5 bg-[#1D4ED8] rounded-full"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        <main className="flex-1 w-full max-w-[1220px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

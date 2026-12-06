import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, ListOrdered } from 'lucide-react';
import { DailySummarySection } from './components/DailySummarySection.tsx';
import {
  DetailDrawers,
  type ActiveDrawerState,
} from './components/DetailDrawers.tsx';
import { FxTariffSection } from './components/FxTariffSection.tsx';
import { MarketingTrendsSection } from './components/MarketingTrendsSection.tsx';
import { PlatformSignalsSection } from './components/PlatformSignalsSection.tsx';
import { PlatformUpdatesSection } from './components/PlatformUpdatesSection.tsx';
import {
  SellingProductsSection,
  type RankingMetric,
} from './components/SellingProductsSection.tsx';
import { TodoKanbanSection } from './components/TodoKanbanSection.tsx';
import {
  WorkbenchLayout,
  type WorkbenchNavKey,
} from './components/WorkbenchLayout.tsx';
import {
  buildDeterministicSampleIssue,
  getOffsetBeijingDate,
  getTodayBeijingDate,
} from './data/dailyBriefRepository.ts';
import {
  fetchAvailableBriefDates,
  fetchDailyBrief,
  generateDailyBrief,
} from './services/dailyBriefApi.ts';
import type {
  DailyBriefIssue,
  KalodataProductItem,
  SourceReference,
  TodoActionLinkType,
  TodoBoardItem,
  TodoColumnStatus,
  TodoPriority,
} from './types/dailyBrief.ts';

const NAV_ANCHORS: Partial<Record<WorkbenchNavKey, string>> = {
  daily_brief: 'section-daily-summary',
  platform_updates: 'section-platform-updates',
  rankings: 'section-selling-products',
  fx_tariff: 'section-fx-tariff',
  news_signals: 'section-news-signals',
  marketing_trends: 'section-marketing-trends',
  todo_kanban: 'section-todo-kanban',
};

const ANCHOR_TO_NAV: Array<{ anchor: string; nav: WorkbenchNavKey }> = [
  { anchor: 'section-daily-summary', nav: 'daily_brief' },
  { anchor: 'section-platform-updates', nav: 'platform_updates' },
  { anchor: 'section-selling-products', nav: 'rankings' },
  { anchor: 'section-fx-tariff', nav: 'fx_tariff' },
  { anchor: 'section-news-signals', nav: 'news_signals' },
  { anchor: 'section-marketing-trends', nav: 'marketing_trends' },
  { anchor: 'section-todo-kanban', nav: 'todo_kanban' },
];

function getTodoStorageKey(beijingDate: string): string {
  return `kanshanchuhai:todo-board:v2:${beijingDate}`;
}

function loadSavedTodos(beijingDate: string, fallback: TodoBoardItem[]): TodoBoardItem[] {
  try {
    const raw = window.localStorage.getItem(getTodoStorageKey(beijingDate));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as TodoBoardItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const initialDate = useMemo(() => getTodayBeijingDate(), []);
  const initialIssue = useMemo(() => buildDeterministicSampleIssue(initialDate), [initialDate]);

  const [activeNav, setActiveNav] = useState<WorkbenchNavKey>('daily_brief');
  const [todayBeijing, setTodayBeijing] = useState<string>(initialDate);
  const [beijingDate, setBeijingDate] = useState<string>(initialDate);
  const [availableDates, setAvailableDates] = useState<string[]>(() => [
    initialDate,
    getOffsetBeijingDate(-1),
  ]);

  const [issue, setIssue] = useState<DailyBriefIssue>(initialIssue);
  const [todoItems, setTodoItems] = useState<TodoBoardItem[]>(() =>
    loadSavedTodos(initialIssue.beijingDate, initialIssue.todoBoard)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [rankingMetric, setRankingMetric] = useState<RankingMetric>('gmv');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    () => initialIssue.kalodata.items[0]?.id ?? null
  );
  const [simulateMissing, setSimulateMissing] = useState<boolean>(false);

  const [drawer, setDrawer] = useState<ActiveDrawerState>({ type: 'closed' });
  const [apiCheckMessage, setApiCheckMessage] = useState<string | null>(null);
  const [apiBusy, setApiBusy] = useState<boolean>(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const requestId = useRef(0);
  const toastTimer = useRef<number | null>(null);
  const userPickedDate = useRef(false);

  useEffect(() => {
    let active = true;
    fetchAvailableBriefDates()
      .then((res) => {
        if (!active) return;
        setTodayBeijing(res.todayBeijing);
        setAvailableDates(res.dates);
        if (!userPickedDate.current && res.todayBeijing && res.todayBeijing !== initialDate) {
          setBeijingDate(res.todayBeijing);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialDate]);

  const loadBrief = useCallback(async (targetDate: string, missingMode: boolean) => {
    const id = ++requestId.current;
    setErrorMessage(null);
    setLoading(true);
    if (missingMode) {
      const immediate = buildDeterministicSampleIssue(targetDate, { simulateMissing: true });
      if (requestId.current !== id) return;
      setIssue(immediate);
      setTodoItems(loadSavedTodos(immediate.beijingDate, immediate.todoBoard));
      setSelectedProductId(immediate.kalodata.items[0]?.id ?? null);
      setLoading(false);
      return;
    }
    try {
      const response = await fetchDailyBrief(targetDate, false);
      if (requestId.current !== id) return;
      if (!response.ok) throw new Error('日报读取失败，未改用样本冒充成功。');
      setIssue(response.issue);
      setTodoItems(loadSavedTodos(response.issue.beijingDate, response.issue.todoBoard));
      setSelectedProductId((prev) => {
        const stillExists = response.issue.kalodata.items.some((p) => p.id === prev);
        return stillExists ? prev : response.issue.kalodata.items[0]?.id ?? null;
      });
    } catch (error) {
      if (requestId.current !== id) return;
      setErrorMessage(error instanceof Error ? error.message : '日报读取失败，未改用样本冒充成功。');
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBrief(beijingDate, simulateMissing);
    return () => {
      requestId.current++;
    };
  }, [beijingDate, simulateMissing, loadBrief]);

  // Scroll-spy for sidebar & embedded top navigation
  useEffect(() => {
    if (!issue) return;
    const handleScroll = () => {
      const scrollY = window.scrollY + 130;
      let current: WorkbenchNavKey = 'daily_brief';
      for (const { anchor, nav } of ANCHOR_TO_NAV) {
        const el = document.getElementById(anchor);
        if (el && el.offsetTop <= scrollY) {
          current = nav;
        }
      }
      setActiveNav(current);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [issue]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastText(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(null), 3200);
  };

  const persistTodos = (next: TodoBoardItem[]) => {
    setTodoItems(next);
    if (issue) {
      try {
        window.localStorage.setItem(getTodoStorageKey(issue.beijingDate), JSON.stringify(next));
      } catch {
        // Ignore storage quota issues
      }
    }
  };

  const scrollToAnchor = (anchorId: string) => {
    const matched = ANCHOR_TO_NAV.find((entry) => entry.anchor === anchorId);
    if (matched) setActiveNav(matched.nav);
    window.setTimeout(() => {
      const el = document.getElementById(anchorId);
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 104;
        window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
      }
    }, 30);
  };

  const parentSearch = () => {
    const topWindow = window.top ?? window;
    try { return topWindow.location.search; } catch { return window.location.search; }
  };

  const workbenchURL = (hash: string, extra?: Record<string, string>, keepLive = false) => {
    const current = new URLSearchParams(parentSearch());
    const params = new URLSearchParams();
    if (keepLive || current.get('live') === '1') params.set('live', '1');
    Object.entries(extra || {}).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    return '/workbench.html' + (query ? '?' + query : '') + hash;
  };

  const handleSelectNav = (nav: WorkbenchNavKey) => {
    if (nav === 'selection') {
      (window.top ?? window).location.assign(workbenchURL('#research'));
      return;
    }
    setActiveNav(nav);
    if (nav === 'daily_brief') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const anchor = NAV_ANCHORS[nav];
    if (anchor) {
      scrollToAnchor(anchor);
    }
  };

  const handleStartSelectionFromProduct = (product: KalodataProductItem) => {
    (window.top ?? window).location.assign(workbenchURL('#research', {
      product: product.title,
      market: 'US',
      platform: 'TikTok Shop',
      category: product.category || '',
      price: product.avgPriceUsd == null ? '' : String(product.avgPriceUsd),
      link: product.sourceUrl || '',
      source: product.isSample ? 'sample' : 'live',
    }, true));
  };

  const handleMoveTodoStatus = (id: string, nextStatus: TodoColumnStatus) => {
    persistTodos(
      todoItems.map((item) => (item.id === id ? { ...item, status: nextStatus } : item))
    );
  };

  const handleAddTodo = (title: string, category: string, priority: TodoPriority) => {
    const priorityMap: Record<TodoPriority, TodoBoardItem['priorityLabel']> = {
      high: '优先处理',
      medium: '本周验证',
      watch: '持续跟踪',
    };
    const newItem: TodoBoardItem = {
      id: `custom-${Date.now()}`,
      title,
      detail: '由你手动添加到今日看板的跟进任务。',
      category,
      priority,
      priorityLabel: priorityMap[priority],
      status: 'todo',
      estimatedTime: '20 分钟',
      isCustom: true,
    };
    persistTodos([newItem, ...todoItems]);
    showToast('已加入「待开始」看板');
  };

  const handleAddQuickTodo = (payload: {
    sourceKey: string;
    title: string;
    detail: string;
    category: string;
    priority: TodoPriority;
    linkType: TodoActionLinkType;
    linkLabel: string;
    targetId?: string;
  }) => {
    if (todoItems.some((item) => item.sourceKey === payload.sourceKey)) return;
    const priorityMap: Record<TodoPriority, TodoBoardItem['priorityLabel']> = {
      high: '优先处理',
      medium: '本周验证',
      watch: '持续跟踪',
    };
    const newItem: TodoBoardItem = {
      id: `quick-${payload.sourceKey}-${Date.now()}`,
      sourceKey: payload.sourceKey,
      title: payload.title,
      detail: payload.detail,
      category: payload.category,
      priority: payload.priority,
      priorityLabel: priorityMap[payload.priority],
      status: 'todo',
      estimatedTime: '15 分钟',
      linkType: payload.linkType,
      linkLabel: payload.linkLabel,
      targetId: payload.targetId,
      isCustom: true,
    };
    persistTodos([newItem, ...todoItems]);
    showToast(`已将「${payload.category}」事项加入今日 Todo 看板`);
  };

  const handleDeleteTodo = (id: string) => {
    persistTodos(todoItems.filter((item) => item.id !== id));
  };

  const handleTodoActionLink = (item: TodoBoardItem) => {
    if (item.linkType === 'selection_workbench') {
      (window.top ?? window).location.assign(workbenchURL('#research'));
      return;
    }
    if (item.linkType === 'sources') {
      setDrawer({ type: 'sources', highlightSourceId: item.targetId });
      return;
    }
    if (item.linkType === 'platform_updates') {
      scrollToAnchor('section-platform-updates');
      return;
    }
    if (item.linkType === 'fx_tariff') {
      scrollToAnchor('section-fx-tariff');
      return;
    }
    if (item.linkType === 'news_signals') {
      scrollToAnchor('section-news-signals');
      return;
    }
    if (item.linkType === 'marketing_trends') {
      scrollToAnchor('section-marketing-trends');
      return;
    }
    if (item.linkType === 'product_rank') {
      if (item.targetId) setSelectedProductId(item.targetId);
      scrollToAnchor('section-selling-products');
    }
  };

  const handleInspectSource = (source: SourceReference) => {
    setDrawer({ type: 'sources', highlightSourceId: source.id });
  };

  const handleVerifyReadEndpoint = async () => {
    setApiBusy(true);
    try {
      const res = await fetchDailyBrief(beijingDate, simulateMissing);
      setIssue(res.issue);
      setApiCheckMessage(
        `GET /api/daily-brief 成功返回期次 ${res.issue.issueId}（缓存命中：${
          res.cachedForBeijingDate ? '是' : '否'
        }）。`
      );
    } catch (error) {
      setApiCheckMessage(error instanceof Error ? error.message : '日报接口暂时不可用。');
    } finally {
      setApiBusy(false);
    }
  };

  const handleTriggerGenerateEndpoint = async () => {
    setApiBusy(true);
    try {
      const res = await generateDailyBrief(beijingDate);
      setIssue(res.issue);
      setApiCheckMessage(`POST /api/daily-brief/generate 返回：${res.message}`);
    } catch (error) {
      setApiCheckMessage(error instanceof Error ? error.message : '日报接口暂时不可用。');
    } finally {
      setApiBusy(false);
    }
  };

  const addedTodoKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of todoItems) {
      if (item.sourceKey) keys.add(item.sourceKey);
    }
    return keys;
  }, [todoItems]);

  const todoRemainingCount = todoItems.filter((t) => t.status !== 'done').length;

  return (
    <WorkbenchLayout
      activeNav={activeNav}
      onSelectNav={handleSelectNav}
      beijingDate={beijingDate}
      availableDates={availableDates}
      todayBeijing={todayBeijing}
      onChangeDate={(date) => {
        userPickedDate.current = true;
        setBeijingDate(date);
        setApiCheckMessage(null);
      }}
      onOpenSources={() => setDrawer({ type: 'sources' })}
      todoRemainingCount={todoRemainingCount}
    >
      {loading ? (
        <div className="space-y-8" aria-busy="true" aria-label="加载出海机会日报">
          <div className="h-[260px] bg-white border border-[#E2E8F0] rounded-xl p-6 animate-pulse" />
          <div className="h-[340px] bg-white border border-[#E2E8F0] rounded-xl p-6 animate-pulse" />
        </div>
      ) : errorMessage || !issue ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 flex items-center justify-between gap-4">
          <p className="text-sm text-[#C2410C]">{errorMessage || '当前期次暂无数据。'}</p>
          <button
            type="button"
            onClick={() => loadBrief(beijingDate, simulateMissing)}
            className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] rounded-lg cursor-pointer"
          >
            重新读取
          </button>
        </div>
      ) : (
        <div className="space-y-10 lg:space-y-12">
          {/* 1. 今日总结（全篇文字总览，无“值得做”板块） */}
          <DailySummarySection
            summary={issue.summary}
            beijingDate={issue.beijingDate}
            generatedAtBeijing={issue.generatedAtBeijing}
            isSample={issue.isSample}
            todoRemainingCount={todoRemainingCount}
            onJumpToSection={scrollToAnchor}
          />

          {/* 2. 平台动态 */}
          <PlatformUpdatesSection
            updates={issue.platformUpdates}
            liveDate={!issue.isSample && issue.beijingDate === todayBeijing ? issue.beijingDate : undefined}
            addedTodoKeys={addedTodoKeys}
            onAddQuickTodo={handleAddQuickTodo}
            onInspectSource={handleInspectSource}
          />

          {/* 3. 今日爆品追踪（新品黑马 + 可视化条形图 + 亚马逊跨站点快照） */}
          <SellingProductsSection
            kalodata={issue.kalodata}
            amazonSnapshots={issue.amazonSnapshots}
            metric={rankingMetric}
            onChangeMetric={setRankingMetric}
            selectedProductId={selectedProductId}
            onSelectProduct={setSelectedProductId}
            onOpenFullRanking={() => setDrawer({ type: 'full_ranking' })}
            onStartSelectionFromProduct={handleStartSelectionFromProduct}
            addedTodoKeys={addedTodoKeys}
            onAddQuickTodo={handleAddQuickTodo}
          />

          {/* 4. 汇率和关税政策变化 */}
          <FxTariffSection
            fxRates={issue.fxRates}
            tariffPolicies={issue.tariffPolicies}
            addedTodoKeys={addedTodoKeys}
            onAddQuickTodo={handleAddQuickTodo}
            onInspectSource={handleInspectSource}
          />

          {/* 5. 知乎热议与海外时事 */}
          <PlatformSignalsSection
            signals={issue.newsSignals}
            addedTodoKeys={addedTodoKeys}
            onAddQuickTodo={handleAddQuickTodo}
            onInspectSource={handleInspectSource}
          />

          {/* 6. 营销 Trend（TikTok / Instagram Reels 爆火带货视频） */}
          <MarketingTrendsSection
            trends={issue.marketingTrends}
            liveDate={!issue.isSample && issue.beijingDate === todayBeijing ? issue.beijingDate : undefined}
            addedTodoKeys={addedTodoKeys}
            onAddQuickTodo={handleAddQuickTodo}
            onInspectSource={handleInspectSource}
          />

          {/* 7. 今日可以做什么 · Todo 看板 */}
          <TodoKanbanSection
            items={todoItems}
            onMoveStatus={handleMoveTodoStatus}
            onAddTodo={handleAddTodo}
            onDeleteTodo={handleDeleteTodo}
            onActionLink={handleTodoActionLink}
          />

          {/* Clean Footer Action Bar */}
          <footer className="pt-6 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-[#64748B] leading-relaxed">
              <span className="font-medium text-[#334155]">
                看山出海 · 出海机会日报（{issue.beijingDate} 北京时间期次）
              </span>
              {issue.sampleNotice && <span> · {issue.sampleNotice}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setDrawer({ type: 'sources' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:border-[#93C5FD] hover:text-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>查看来源 ({issue.allSources.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setDrawer({ type: 'full_ranking' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ListOrdered className="w-4 h-4 shrink-0" />
                <span>查看完整榜单 ({issue.kalodata.items.length})</span>
              </button>
            </div>
          </footer>
        </div>
      )}

      {/* Subtle Toast Confirmation when adding Todo from sections */}
      {toastText && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 bg-[#0F172A] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-3"
        >
          <CheckCircle2 className="w-4 h-4 text-[#60A5FA] shrink-0" />
          <span>{toastText}</span>
          <button
            type="button"
            onClick={() => {
              setToastText(null);
              scrollToAnchor('section-todo-kanban');
            }}
            className="text-[#93C5FD] hover:text-white underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            去看板
          </button>
        </div>
      )}

      {issue && (
        <DetailDrawers
          drawer={drawer}
          issue={issue}
          rankingMetric={rankingMetric}
          onChangeRankingMetric={setRankingMetric}
          onClose={() => setDrawer({ type: 'closed' })}
          onSelectRankingProduct={(id) => {
            setSelectedProductId(id);
            scrollToAnchor('section-selling-products');
          }}
          onStartSelectionFromProduct={handleStartSelectionFromProduct}
          onVerifyReadEndpoint={handleVerifyReadEndpoint}
          onTriggerGenerateEndpoint={handleTriggerGenerateEndpoint}
          simulateMissing={simulateMissing}
          onToggleSimulateMissing={() => setSimulateMissing((prev) => !prev)}
          apiCheckMessage={apiCheckMessage}
          apiBusy={apiBusy}
        />
      )}
    </WorkbenchLayout>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  TodoBoardItem,
  TodoColumnStatus,
  TodoPriority,
} from '../types/dailyBrief.ts';

interface TodoKanbanSectionProps {
  items: TodoBoardItem[];
  onMoveStatus: (id: string, nextStatus: TodoColumnStatus) => void;
  onAddTodo: (title: string, category: string, priority: TodoPriority) => void;
  onDeleteTodo: (id: string) => void;
  onActionLink: (item: TodoBoardItem) => void;
}

const COLUMNS: Array<{
  status: TodoColumnStatus;
  title: string;
  hint: string;
}> = [
  { status: 'todo', title: '待开始', hint: '今日建议切入' },
  { status: 'in_progress', title: '推进中', hint: '正在测算或核查' },
  { status: 'done', title: '已完成', hint: '今日已闭环' },
];

const PRIORITY_FILTERS: Array<{ key: 'all' | TodoPriority; label: string }> = [
  { key: 'all', label: '全部任务' },
  { key: 'high', label: '优先处理' },
  { key: 'medium', label: '本周验证' },
  { key: 'watch', label: '持续跟踪' },
];

const PRIORITY_STYLE: Record<TodoPriority, string> = {
  high: 'text-[#C2410C]',
  medium: 'text-[#1D4ED8]',
  watch: 'text-[#475569]',
};

export function TodoKanbanSection({
  items,
  onMoveStatus,
  onAddTodo,
  onDeleteTodo,
  onActionLink,
}: TodoKanbanSectionProps) {
  const [adding, setAdding] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'all' | TodoPriority>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('选品测款');
  const [newPriority, setNewPriority] = useState<TodoPriority>('high');

  const completedCount = items.filter((item) => item.status === 'done').length;
  const inProgressCount = items.filter((item) => item.status === 'in_progress').length;
  const completionPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const visibleItems = useMemo(() => {
    if (priorityFilter === 'all') return items;
    return items.filter((item) => item.priority === priorityFilter);
  }, [items, priorityFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    onAddTodo(trimmed, newCategory, newPriority);
    setNewTitle('');
    setAdding(false);
  };

  return (
    <section
      id="section-todo-kanban"
      aria-labelledby="heading-todo-kanban"
      className="space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2
              id="heading-todo-kanban"
              className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#0F172A]"
            >
              今日可以做什么 · Todo 看板
            </h2>
            <span className="font-data text-xs text-[#64748B]">
              已完成 {completedCount} / {items.length} 项 · 推进中 {inProgressCount} 项
            </span>
          </div>
          <p className="mt-1 text-[13px] text-[#64748B]">
            将今日情报拆解为可执行动作卡片，支持从上方各板块一键加入，并按期次自动保存进度
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAdding((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-[#1D4ED8] bg-white border border-[#93C5FD] hover:bg-[#EFF6FF] rounded-lg transition-colors whitespace-nowrap self-start md:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{adding ? '收起新建' : '新增今日待办'}</span>
        </button>
      </div>

      {/* Progress Strip + Priority Filter */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <span className="text-xs font-semibold text-[#0F172A] whitespace-nowrap">今日执行进度</span>
          <div className="flex-1 max-w-xs h-2 bg-[#EDF2F7] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8] rounded-full transition-all duration-200"
              style={{ width: `${completionPct}%` }}
            />
          </div>
          <span className="font-data text-xs font-semibold text-[#1D4ED8] whitespace-nowrap">
            {completionPct}%
          </span>
        </div>

        <div
          className="inline-flex items-center p-0.5 bg-[#EBF0F7] rounded-lg self-start sm:self-auto overflow-x-auto max-w-full"
          role="tablist"
          aria-label="按优先级筛选待办"
        >
          {PRIORITY_FILTERS.map((opt) => {
            const active = priorityFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPriorityFilter(opt.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

      {/* Inline Add Todo Form */}
      {adding && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#CBD5E1] rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="输入今天要落实的动作，例如：联系义乌收纳厂确认 50 套打样交期…"
            className="flex-1 text-sm px-3.5 py-2 border border-[#CBD5E1] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            aria-label="选择任务分类"
            className="text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white text-[#334155]"
          >
            <option value="选品测款">选品测款</option>
            <option value="平台合规">平台合规</option>
            <option value="关税物流">关税物流</option>
            <option value="爆品与内容">爆品与内容</option>
            <option value="汇率结汇">汇率结汇</option>
          </select>
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as TodoPriority)}
            aria-label="选择任务优先级"
            className="text-sm px-3 py-2 border border-[#CBD5E1] rounded-lg bg-white text-[#334155]"
          >
            <option value="high">优先处理</option>
            <option value="medium">本周验证</option>
            <option value="watch">持续跟踪</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            加入待开始
          </button>
        </form>
      )}

      {/* 3-Column Kanban Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {COLUMNS.map((col) => {
          const colItems = visibleItems.filter((item) => item.status === col.status);
          return (
            <div
              key={col.status}
              className="bg-[#EEF3F9]/75 border border-[#E2E8F0] rounded-xl p-3.5 space-y-3"
            >
              {/* Column Header */}
              <div className="px-1 flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-[14px] font-bold text-[#0F172A]">{col.title}</h3>
                  <span className="text-xs text-[#64748B]">{col.hint}</span>
                </div>
                <span className="font-data text-xs font-semibold text-[#475569]">
                  {colItems.length}
                </span>
              </div>

              {/* Column Task Cards */}
              {colItems.length === 0 ? (
                <div className="bg-white/75 border border-dashed border-[#CBD5E1] rounded-lg p-5 text-center text-xs text-[#64748B]">
                  {col.status === 'done'
                    ? '点击任意卡片的「完成」即可归档到这里'
                    : '当前列暂无匹配事项'}
                </div>
              ) : (
                <div className="space-y-3">
                  {colItems.map((task) => {
                    const isDone = task.status === 'done';
                    return (
                      <article
                        key={task.id}
                        className={`bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-2.5 transition-colors ${
                          isDone ? 'opacity-80' : 'hover:border-[#CBD5E1]'
                        }`}
                      >
                        {/* Clean Unboxed Metadata Line */}
                        <div className="flex items-center justify-between gap-2 text-[11.5px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`font-semibold ${PRIORITY_STYLE[task.priority]}`}>
                              {task.priorityLabel}
                            </span>
                            <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                            <span className="text-[#64748B] truncate">{task.category}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="inline-flex items-center gap-1 font-data text-[#64748B]">
                              <Clock className="w-3 h-3" />
                              <span>{task.estimatedTime}</span>
                            </span>
                            {task.isCustom && (
                              <button
                                type="button"
                                onClick={() => onDeleteTodo(task.id)}
                                className="text-[#94A3B8] hover:text-[#C2410C] cursor-pointer"
                                aria-label="删除自定义待办"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <h4
                          className={`text-[14px] font-semibold leading-snug ${
                            isDone ? 'line-through text-[#64748B]' : 'text-[#0F172A]'
                          }`}
                        >
                          {task.title}
                        </h4>

                        {task.detail && (
                          <p className="text-xs leading-relaxed text-[#475569]">
                            {task.detail}
                          </p>
                        )}

                        {/* Card Footer: Context Link + Status Flow Controls */}
                        <div className="pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                          {task.linkType && task.linkLabel ? (
                            <button
                              type="button"
                              onClick={() => onActionLink(task)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                            >
                              <span>{task.linkLabel}</span>
                              <ArrowRight className="w-3 h-3 shrink-0" />
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#94A3B8]">自建待办</span>
                          )}

                          <div className="flex items-center gap-2 shrink-0">
                            {task.status === 'todo' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onMoveStatus(task.id, 'in_progress')}
                                  className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#93C5FD] hover:text-[#1D4ED8] rounded-md transition-colors cursor-pointer"
                                >
                                  开始做
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveStatus(task.id, 'done')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] rounded-md transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>完成</span>
                                </button>
                              </>
                            )}

                            {task.status === 'in_progress' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onMoveStatus(task.id, 'todo')}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
                                >
                                  <Circle className="w-3 h-3" />
                                  <span>退回</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveStatus(task.id, 'done')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>标记完成</span>
                                </button>
                              </>
                            )}

                            {task.status === 'done' && (
                              <button
                                type="button"
                                onClick={() => onMoveStatus(task.id, 'todo')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-[#64748B] hover:text-[#1D4ED8] rounded-md cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>重新打开</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

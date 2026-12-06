export type TodoPriority = 'high' | 'medium' | 'watch';
export type TodoColumnStatus = 'todo' | 'in_progress' | 'done';
export type TodoActionLinkType =
  | 'product_rank'
  | 'selection_workbench'
  | 'sources'
  | 'fx_tariff'
  | 'platform_updates'
  | 'news_signals'
  | 'marketing_trends';

export interface SourceReference {
  id: string;
  label: string;
  platform: string;
  publishedAt: string;
  url: string;
  verified: boolean;
  isSample: boolean;
  summary: string;
}

export interface DailySummarySectionData {
  headline: string;
  leadParagraph: string;
  overviewParagraphs?: string[];
  keyTakeaways: Array<{
    id: string;
    category: string;
    text: string;
    anchorId: string;
  }>;
  editorNote: string;
}

export interface KalodataProductItem {
  id: string;
  rank: number;
  prevRank: number | null;
  isNewEntrant?: boolean;
  title: string;
  shortName: string;
  category: string;
  categoryInferred?: boolean;
  gmvUsd: number | null;
  unitsSold: number | null;
  avgPriceUsd: number | null;
  gmvChangePct: number | null;
  unitsChangePct: number | null;
  creatorCount: number | null;
  videoCount: number | null;
  videoSharePct?: number | null;
  topVideoHook: string;
  whySelling: string;
  sourceUrl: string;
  isSample: boolean;
}

export interface KalodataRankingSection {
  status: 'ok' | 'missing';
  missingReason?: string;
  market: string;
  periodLabel: string;
  updatedAtBeijing: string;
  hasPriorPeriod: boolean;
  isSample: boolean;
  sourceName: string;
  sourceUrl: string;
  items: KalodataProductItem[];
}

export type AmazonSnapshotMode = 'multi_period' | 'single_snapshot' | 'missing';

export interface AmazonSnapshotCard {
  id: string;
  site: string;
  category: string;
  productTitle: string | null;
  asin: string | null;
  rank: number | null;
  prevRank: number | null;
  snapshotMode: AmazonSnapshotMode;
  statusText: string;
  deltaText: string | null;
  snapshotTimeBeijing: string;
  missingReason?: string;
  sourceUrl: string;
  isSample: boolean;
}

export interface FxRateItem {
  id: string;
  pair: string;
  label: string;
  rate: number;
  unitDecimals: number;
  dailyChangePct: number;
  dailyChangeBps: string;
  sevenDayTrend: number[];
  sevenDayDates?: string[];
  sellerImpact: string;
  updatedAtBeijing: string;
  isSample: boolean;
}

export interface TariffPolicyItem {
  id: string;
  region: string;
  title: string;
  urgency: 'high' | 'medium' | 'info';
  urgencyLabel: string;
  effectiveWindow: string;
  hsCodes?: string;
  summary: string;
  affectedSellers: string;
  actionHint: string;
  source: SourceReference;
  isSample: boolean;
}

export interface PlatformUpdateItem {
  id: string;
  platform: 'TikTok Shop' | 'Amazon' | 'Temu / SHEIN';
  region: string;
  categoryLabel: string;
  severityLevel?: 'high' | 'medium' | 'normal';
  impactMeterPct?: number;
  publishedDate?: string;
  title: string;
  keyMetricValue: string;
  keyMetricLabel: string;
  detail: string;
  affectedSellers: string;
  checkAction: string;
  source: SourceReference;
  isSample: boolean;
}

export interface MarketingTrendItem {
  id: string;
  platform: 'TikTok' | 'Instagram Reels';
  formatTitle: string;
  categoryFit: string;
  metricValue: string;
  metricLabel: string;
  secondaryStat: string;
  viralCaseExample?: string;
  totalDurationSec?: number;
  whyItWorks: string;
  scriptSteps: Array<{
    timeRange: string;
    phaseLabel?: string;
    sharePct?: number;
    instruction: string;
  }>;
  testVariable: string;
  source: SourceReference;
  isSample: boolean;
}

export type NewsSourceType = 'zhihu' | 'overseas_news';

export interface NewsSignalCard {
  id: string;
  title: string;
  sourceTypes: NewsSourceType[];
  sourceBadgeText: string;
  mergedCount: number;
  heatLabel?: string;
  heatScore?: number;
  whatHappened: string;
  affectedSellers: string;
  whatToVerify: string;
  sources: SourceReference[];
  expandedContext: string[];
  isSample: boolean;
}

export interface TodoBoardItem {
  id: string;
  sourceKey?: string;
  title: string;
  detail: string;
  category: string;
  priority: TodoPriority;
  priorityLabel: '优先处理' | '本周验证' | '持续跟踪';
  status: TodoColumnStatus;
  estimatedTime: string;
  linkType?: TodoActionLinkType;
  linkLabel?: string;
  targetId?: string;
  presetTopic?: string;
  suggestedPriceUsd?: number;
  isCustom?: boolean;
}

export interface DailyBriefIssue {
  issueId: string;
  beijingDate: string;
  generatedAtBeijing: string;
  timezone: 'Asia/Shanghai';
  isSample: boolean;
  sampleNotice: string;
  summary: DailySummarySectionData;
  kalodata: KalodataRankingSection;
  amazonSnapshots: AmazonSnapshotCard[];
  fxRates: FxRateItem[];
  tariffPolicies: TariffPolicyItem[];
  platformUpdates: PlatformUpdateItem[];
  marketingTrends: MarketingTrendItem[];
  newsSignals: NewsSignalCard[];
  todoBoard: TodoBoardItem[];
  allSources: SourceReference[];
}

export interface ApiFieldSpecItem {
  section: string;
  field: string;
  type: string;
  required: boolean;
  description: string;
}

export interface DailyBriefReadResponse {
  ok: boolean;
  endpoint: 'GET /api/daily-brief';
  cachedForBeijingDate: boolean;
  issue: DailyBriefIssue;
}

export interface DailyBriefGenerateResponse {
  ok: boolean;
  endpoint: 'POST /api/daily-brief/generate';
  regenerated: boolean;
  message: string;
  issue: DailyBriefIssue;
}

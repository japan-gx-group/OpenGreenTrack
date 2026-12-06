import {
  Building2,
  FileCheck2,
  FileEdit,
  FileText,
  LayoutDashboard,
  PieChart,
  Settings2,
  type LucideIcon,
} from 'lucide-react';
import { SSBJ_REPORT_CONTENTS, ssbjReportPath } from '@/features/ssbj/utils/reportContents';

/**
 * サイドバーのナビゲーション定義（デザイン正のグループ分け）。
 * パンくず（AppTopBar）も画面名をこの定義から引くため、
 * 画面を増やすときはここ1か所に足せば両方に反映される。
 * SSBJ レポート内の子画面名は詳細のナビゲーションと SSBJ_REPORT_CONTENTS を共用する。
 */
export type NavItem = {
  path: string;
  label: string;
  icon: LucideIcon;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'ワークスペース',
    items: [
      { path: '/dashboard', label: 'ダッシュボード', icon: LayoutDashboard },
      { path: '/data-input', label: 'データ入力', icon: FileEdit },
      { path: '/scope-analysis', label: 'Scope分析', icon: PieChart },
    ],
  },
  {
    label: 'マスタ',
    items: [
      { path: '/factors', label: '排出係数', icon: Settings2 },
      { path: '/locations', label: '拠点', icon: Building2 },
    ],
  },
  {
    label: '出力',
    items: [
      { path: '/reports', label: 'レポート', icon: FileText },
      { path: '/ssbj', label: 'SSBJレポート', icon: FileCheck2 },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap(group => group.items);

/** パンくず末尾に出す画面名。ナビに無いパス（設定・拠点詳細など）はここで補う。 */
const EXTRA_PAGE_TITLES: { prefix: string; label: string }[] = [
  { prefix: '/settings/company', label: '企業・メンバー設定' },
  { prefix: '/settings/account', label: 'アカウント設定' },
  { prefix: '/settings', label: '設定' },
  { prefix: '/locations/', label: '拠点詳細' },
  // SSBJ の権限（/ssbj/roles）はレポート詳細（/ssbj/<id>）より先に見る。
  { prefix: '/ssbj/roles', label: 'SSBJ の権限' },
  { prefix: '/ssbj/', label: 'SSBJレポート詳細' },
];

export const getPageTitle = (pathname: string): string | null => {
  const navMatch = NAV_ITEMS.find(
    item => pathname === item.path || pathname.startsWith(`${item.path}/`),
  );
  // 拠点詳細（/locations/<id>）は一覧と別名にしたいので、より長い前方一致を先に見る。
  const extra = EXTRA_PAGE_TITLES.find(entry => pathname.startsWith(entry.prefix));
  if (extra) return extra.label;
  return navMatch?.label ?? null;
};

/** パンくずの 1 段。上位階層には href があり、現在地には付けない。 */
export type Breadcrumb = { label: string; href?: string };

/** SSBJ は実在する画面の階層を並べる。それ以外の画面はこれまでどおり画面名 1 段。 */
export const getBreadcrumbs = (pathname: string): Breadcrumb[] => {
  const path = pathname.startsWith('/ssbj/') ? pathname.replace(/\/$/, '') : pathname;
  const match = /^\/ssbj\/([^/]+)(?:\/([^/]+)(\/print)?)?$/.exec(path);
  if (match) {
    const [, segment, page, print] = match;
    const root: Breadcrumb = { label: 'SSBJレポート', href: '/ssbj' };
    if (segment === 'roles' && !page) return [root, { label: 'SSBJ の権限' }];

    const content = SSBJ_REPORT_CONTENTS.find(item => item.path === page);
    if ((!page || content) && (!print || page === 'preview')) {
      try {
        const reportId = decodeURIComponent(segment);
        if (reportId !== 'roles' && reportId !== '.' && reportId !== '..' && !reportId.includes('/')) {
          const detail = { label: 'レポート詳細' };
          if (!content) return [root, detail];
          const crumbs = [root, { ...detail, href: ssbjReportPath(reportId, '') }];
          if (print) {
            return [...crumbs, { label: content.label, href: ssbjReportPath(reportId, content.path) }, { label: '印刷・PDF' }];
          }
          return [...crumbs, { label: content.label }];
        }
      } catch {
        // 不正な URL には存在しない上位階層へのリンクを作らない。
      }
    }
  }

  const title = getPageTitle(path);
  return title ? [{ label: title }] : [];
};

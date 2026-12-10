'use client';

// 画面上部の細いバー（デザイン正）。左に組織名とパンくず（SSBJ は上位階層へのリンク）、
// 右に「最新データに更新」とお知らせベルだけを置く。
// 画面ごとの見出し・年度セレクタは本文側の PageHeading が持つ。

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import { getBreadcrumbs, getPageTitle } from './navItems';
import { NotificationBell } from './NotificationBell.client';

export const AppTopBar = () => {
  const pathname = usePathname();
  const { profile } = useCurrentUser();
  const { refreshToken, requestRefresh } = useAppRefresh();
  // 押した手応えとして 1 回転させるための累積角度。
  const [spin, setSpin] = useState(0);

  const isSsbj = pathname === '/ssbj' || pathname.startsWith('/ssbj/');
  const breadcrumbs = isSsbj ? getBreadcrumbs(pathname) : [];
  const pageTitle = isSsbj ? null : getPageTitle(pathname);
  const organizationName = profile?.organizationName ?? 'OpenGreenTrack';

  const handleRefresh = () => {
    setSpin(previous => previous + 360);
    requestRefresh();
  };

  return (
    <header className={isSsbj ? 'header h-auto min-h-[53px] md:py-2' : 'header'}>
      <div
        className={isSsbj ? 'flex min-w-0 flex-wrap items-center' : 'flex items-center'}
        style={{ gap: '9px', ...(isSsbj ? { rowGap: '4px' } : {}), fontSize: '13px', color: 'var(--color-text-muted)' }}
      >
        <span
          className={isSsbj ? 'max-w-48 truncate' : 'truncate'}
          title={isSsbj ? organizationName : undefined}
        >
          {organizationName}
        </span>
        {isSsbj ? breadcrumbs.length > 0 && (
          <nav aria-label="パンくず" className="min-w-0 border-l border-border pl-2">
            <ol className="m-0 flex min-w-0 list-none flex-wrap items-center gap-x-2 gap-y-1 p-0">
              {breadcrumbs.map((crumb, index) => (
                <li key={crumb.label} className="flex min-w-0 max-w-full items-center gap-2">
                  {index > 0 && (
                    <ChevronRight size={13} aria-hidden="true" className="shrink-0 text-text-subtle" />
                  )}
                  {crumb.href ? (
                    <Link href={crumb.href} className="min-w-0 text-primary underline underline-offset-2 hover:text-primary-dark">{crumb.label}</Link>
                  ) : (
                    <span aria-current="page" className="min-w-0 font-semibold text-text-heading">{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : pageTitle && (
          <>
            <ChevronRight size={13} style={{ color: 'var(--color-text-subtle)', flex: 'none' }} />
            <span style={{ color: 'var(--color-text-heading)', fontWeight: 600 }}>{pageTitle}</span>
          </>
        )}
      </div>
      <div className={isSsbj ? 'flex shrink-0 items-center' : 'flex items-center'} style={{ gap: '4px' }}>
        <button type="button" className="gt-iconbtn" title="最新データに更新" onClick={handleRefresh}>
          <RefreshCw
            size={17}
            strokeWidth={1.8}
            style={{ transform: `rotate(${spin}deg)`, transition: 'transform .5s cubic-bezier(.2,.7,.2,1)' }}
          />
        </button>
        <NotificationBell refreshToken={refreshToken} />
      </div>
    </header>
  );
};

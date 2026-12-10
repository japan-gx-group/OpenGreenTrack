// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { click, focusElement, render, type RenderResult } from '@/lib/testing/render';
import { SSBJ_REPORT_CONTENTS } from '@/features/ssbj/utils/reportContents';
import { AppTopBar } from '../AppTopBar.client';

vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/hooks/useCurrentUser', () => ({ useCurrentUser: () => ({ profile: { organizationName: 'テスト組織' } }) }));
vi.mock('@/hooks/useAppRefresh', () => ({ useAppRefresh: () => ({ refreshToken: 0, requestRefresh: vi.fn() }) }));
vi.mock('../NotificationBell.client', () => ({ NotificationBell: () => null }));

const reportPath = '/ssbj/5b1f0000-1111-4000-8000-000000000001';
let pathname: string;
let rendered: RenderResult;

const mount = (path: string) => {
  pathname = path;
  rendered = render(<AppTopBar />);
  return rendered.container.querySelector('nav[aria-label="パンくず"]');
};

const links = (breadcrumb: Element) => Array.from(breadcrumb.querySelectorAll('a'), link => [link.textContent, link.getAttribute('href')]);

const expectCurrent = (breadcrumb: Element, label: string) => {
  const current = breadcrumb.querySelectorAll('[aria-current="page"]');
  expect(current).toHaveLength(1);
  expect(current[0].textContent).toBe(label);
  expect(current[0].closest('a, button')).toBeNull();
  expect(breadcrumb.querySelector('button, [role="menu"], [aria-haspopup]')).toBeNull();
};

afterEach(() => {
  rendered?.unmount();
  vi.resetAllMocks();
});

it('上位階層を直接選べ、移動先が現在地になる', () => {
  const breadcrumb = mount(`${reportPath}/narratives`)!;
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj'], ['レポート詳細', reportPath]]);
  expectCurrent(breadcrumb, SSBJ_REPORT_CONTENTS.find(content => content.path === 'narratives')!.label);
  // 狭い画面でも階層を隠さず、折り返す。
  expect(breadcrumb.querySelector('ol')?.classList.contains('flex-wrap')).toBe(true);
  expect(breadcrumb.querySelectorAll('a.hidden, li.hidden')).toHaveLength(0);
  // 組織名は画面の階層ではなく、現在の組織を示す表示。
  expect(rendered.container.textContent).toContain('テスト組織');
  expect(breadcrumb.textContent).not.toContain('テスト組織');

  const follow = (href: string) => {
    const link = breadcrumb.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;
    focusElement(link);
    expect(document.activeElement).toBe(link);
    window.addEventListener('click', event => {
      event.preventDefault();
      pathname = link.getAttribute('href')!;
    }, { once: true });
    click(link);
    rendered.rerender(<AppTopBar />);
  };

  follow(reportPath);
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj']]);
  expectCurrent(breadcrumb, 'レポート詳細');

  follow('/ssbj');
  expect(links(breadcrumb)).toEqual([]);
  expectCurrent(breadcrumb, 'SSBJレポート');
});

it('印刷用の別タブにはパンくずも上位階層のリンクも描画しない', () => {
  expect(mount(`${reportPath}/preview/print`)).toBeNull();
  expect(rendered.container.querySelector('header a, header [aria-current="page"]')).toBeNull();
});

it('SSBJ の権限は一覧へのリンクを表示する', () => {
  const breadcrumb = mount('/ssbj/roles')!;
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj']]);
  expectCurrent(breadcrumb, 'SSBJ の権限');
});

it.each([
  [`${reportPath}/preview`, 'プレビュー'],
  [`${reportPath}/versions`, '保存履歴と出力'],
])('%s でも上位階層だけをリンクにし、別タブを提示しない', (path, label) => {
  const breadcrumb = mount(path)!;
  expect(links(breadcrumb)).toEqual([['SSBJレポート', '/ssbj'], ['レポート詳細', reportPath]]);
  expectCurrent(breadcrumb, label);
});

it.each([
  ['/locations/example', '拠点詳細'],
  ['/dashboard', 'ダッシュボード'],
  ['/settings/company', '企業・メンバー設定'],
])('%s では従来どおり組織名と画面名だけを表示する', (path, title) => {
  expect(mount(path)).toBeNull();
  const label = rendered.container.querySelector('header > div')!;
  expect(label.textContent).toBe(`テスト組織${title}`);
  expect(label.querySelector('a, button, nav, ol, [aria-current]')).toBeNull();
  expect(label.querySelector('svg')).not.toBeNull();
});

describe('SSBJ の画面での固定', () => {
  const header = () => rendered.container.querySelector('header')!;

  it.each(['/ssbj', `${reportPath}/narratives`, '/ssbj/roles'])('%s では md 以上で上に固定し、背景を塗る（下の線は今のまま）', path => {
    mount(path);
    expect(header().classList).toContain('md:sticky');
    expect(header().classList).toContain('md:top-0');
    expect(header().classList).toContain('bg-bg-main');
    expect(header().classList).toContain('header');
    // 固定した高さを、タブと中の sticky に渡す（jsdom では固定されないので 0px）。
    expect(document.documentElement.style.getPropertyValue('--ssbj-sticky-top')).toBe('0px');
  });

  it('印刷ビューと SSBJ 以外の画面では固定せず、高さも渡さない', () => {
    for (const path of [`${reportPath}/preview/print`, '/dashboard']) {
      mount(path);
      expect(Array.from(header().classList).some(name => name.includes('sticky')), path).toBe(false);
      expect(document.documentElement.style.getPropertyValue('--ssbj-sticky-top'), path).toBe('');
      rendered.unmount();
    }
  });

  it('SSBJ の画面から離れたら、渡した高さを消す', () => {
    mount(`${reportPath}/risks`);
    expect(document.documentElement.style.getPropertyValue('--ssbj-sticky-top')).toBe('0px');
    pathname = '/dashboard';
    rendered.rerender(<AppTopBar />);
    expect(document.documentElement.style.getPropertyValue('--ssbj-sticky-top')).toBe('');
  });
});

it('未知のSSBJ子画面は従来の画面名に戻し、存在しないリンクを出さない', () => {
  const breadcrumb = mount(`${reportPath}/unknown`)!;
  expect(links(breadcrumb)).toEqual([]);
  expectCurrent(breadcrumb, 'SSBJレポート詳細');
});

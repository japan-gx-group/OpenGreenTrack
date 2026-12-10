// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';
import { SSBJ_REPORT_CONTENTS, SSBJ_REPORT_OVERVIEW_INTRO, ssbjTabIntro } from '../../utils/reportContents';
import { SsbjTabIntro } from '../SsbjTabIntro';

// タブの頭に出す説明: 概要を含む全部のタブに、「このタブで記入すること」「先に要るもの」（無ければ出さない）「終わったら」の
// 同じ形の説明があることを検証する。

let rendered: RenderResult | null = null;
afterEach(() => { rendered?.unmount(); rendered = null; });

const ALL_PATHS = ['', ...SSBJ_REPORT_CONTENTS.map(content => content.path)];

describe('SsbjTabIntro', () => {
  it('概要を含む全部のタブに、記入すること・終わったらの文がある', () => {
    expect(ALL_PATHS).toHaveLength(10);
    for (const path of ALL_PATHS) {
      const intro = ssbjTabIntro(path);
      expect(intro?.task, path).toBeTruthy();
      expect(intro?.next, path).toBeTruthy();
    }
    expect(ssbjTabIntro('')).toBe(SSBJ_REPORT_OVERVIEW_INTRO);
  });

  it('3 つの欄を同じ形で出し、先に要るものが無いタブでは、その欄を出さない', () => {
    for (const path of ALL_PATHS) {
      const intro = ssbjTabIntro(path)!;
      rendered = render(<SsbjTabIntro path={path} />);
      const text = rendered.container.querySelector('[data-testid="ssbj-tab-intro"]')?.textContent ?? '';
      expect(text, path).toContain(`このタブで記入すること${intro.task}`);
      expect(text, path).toContain(`終わったら${intro.next}`);
      if (intro.prerequisite) expect(text, path).toContain(`先に要るもの${intro.prerequisite}`);
      else expect(text, path).not.toContain('先に要るもの');
      rendered.unmount();
      rendered = null;
    }
  });

  it('外部算定値のタブには、先に根拠文書が要ることを出す', () => {
    rendered = render(<SsbjTabIntro path="external" />);
    expect(rendered.container.textContent).toContain('先に要るもの根拠のタブで、算定の資料を根拠文書として登録しておきます');
  });

  it('知らない画面では何も出さない', () => {
    rendered = render(<SsbjTabIntro path="unknown" />);
    expect(rendered.container.innerHTML).toBe('');
  });
});

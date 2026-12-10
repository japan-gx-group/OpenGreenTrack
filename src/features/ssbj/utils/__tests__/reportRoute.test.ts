import { describe, expect, it } from 'vitest';
import { isSsbjPrintPath, ssbjReportRoute } from '../reportRoute';

// レイアウトの下の選択中のセグメントから、今いる画面と印刷ビューかを決める。

describe('ssbjReportRoute', () => {
  it('詳細画面は空のパス、ほかの画面は 1 段目のパス', () => {
    expect(ssbjReportRoute([])).toEqual({ current: '', isPrint: false });
    expect(ssbjReportRoute(['__PAGE__'])).toEqual({ current: '', isPrint: false });
    expect(ssbjReportRoute(['narratives'])).toEqual({ current: 'narratives', isPrint: false });
    expect(ssbjReportRoute(['history', '__PAGE__'])).toEqual({ current: 'history', isPrint: false });
  });

  it('プレビューの印刷ビューを見分ける（ルートグループは除く）', () => {
    expect(ssbjReportRoute(['preview'])).toEqual({ current: 'preview', isPrint: false });
    expect(ssbjReportRoute(['preview', 'print'])).toEqual({ current: 'preview', isPrint: true });
    expect(ssbjReportRoute(['(group)', 'preview', 'print', '__PAGE__?{}'])).toEqual({ current: 'preview', isPrint: true });
  });
});

describe('isSsbjPrintPath', () => {
  it('URL のパスから、プレビューの印刷ビューだけを見分ける', () => {
    expect(isSsbjPrintPath('/ssbj/5b1f0000-0000-4000-8000-000000000001/preview/print')).toBe(true);
    expect(isSsbjPrintPath('/ssbj/5b1f0000-0000-4000-8000-000000000001/preview/print/')).toBe(true);
    expect(isSsbjPrintPath('/ssbj/5b1f0000-0000-4000-8000-000000000001/preview')).toBe(false);
    expect(isSsbjPrintPath('/ssbj/5b1f0000-0000-4000-8000-000000000001/narratives')).toBe(false);
    expect(isSsbjPrintPath('/ssbj')).toBe(false);
    expect(isSsbjPrintPath('/reports/print')).toBe(false);
  });
});

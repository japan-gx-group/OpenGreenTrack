// @vitest-environment jsdom
import React, { act, useImperativeHandle, type Ref } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, type RenderResult } from '@/lib/testing/render';

// 証跡一式（R2-33）の出力を、画面から使うフック（useSsbjAuditTrailExport）を通して確かめる。
// 操作履歴は、PostgREST と同じく 1 リクエスト最大 1,000 件しか返さない偽の DB から読む（auditLogService は本物）。
// 出力処理が、版に絞った作成・承認の記録と、全件のページングを使っていることを、出力されたシートで確かめる
// （取得の関数を画面の操作履歴と同じ最新 1,000 件の読み込みに戻すと落ちる）。
type Row = {
  id: number; reportId: string; actorUserId: string | null; action: string; targetType: string;
  targetId: string | null; changedColumns: string[] | null; details: Record<string, unknown>; createdAt: string;
};
const MAX_ROWS = 1000;
const db = vi.hoisted(() => ({ rows: [] as Row[] }));

const query = () => {
  const filters: [string, string][] = [];
  let ascending = true;
  let range: [number, number] = [0, Number.MAX_SAFE_INTEGER];
  let limit = Number.MAX_SAFE_INTEGER;
  const valueOf = (row: Row, column: string): unknown => {
    const json = column.match(/^(\w+)->>(\w+)$/);
    if (json) {
      const value = (row[json[1] as keyof Row] as Record<string, unknown> | null)?.[json[2]];
      return value === undefined || value === null ? null : String(value);
    }
    return row[column as keyof Row];
  };
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => { filters.push([column, value]); return builder; },
    order: (_column: string, options: { ascending: boolean }) => { ascending = options.ascending; return builder; },
    range: (from: number, to: number) => { range = [from, to]; return builder; },
    limit: (count: number) => { limit = count; return builder; },
    then: (resolve: (result: { data: Row[]; error: null }) => unknown) => {
      const matched = db.rows
        .filter(row => filters.every(([column, value]) => valueOf(row, column) === value))
        .sort((a, b) => (ascending ? a.id - b.id : b.id - a.id));
      const [from, to] = range;
      const size = Math.min(to + 1 - from, limit, MAX_ROWS);
      return Promise.resolve({ data: matched.slice(from, from + size), error: null }).then(resolve);
    },
  };
  return builder;
};
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ from: () => query() }) }));

vi.mock('../../services/auditLogService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/auditLogService')>()),
  recordSsbjExport: vi.fn(async () => undefined),
}));
vi.mock('../../services/auditTrailService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/auditTrailService')>()),
  getSsbjAuditTrailDetails: vi.fn(async () => ({ details: [], scope3Direct: [], factors: [] })),
}));
vi.mock('../../services/versionExportService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/versionExportService')>()),
  getSsbjCsvVersion: vi.fn(),
}));
vi.mock('../../services/memberService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../services/memberService')>()),
  listSsbjMembers: vi.fn(async () => []),
  getCurrentSsbjUserId: vi.fn(async () => 'user-1'),
}));
vi.mock('../../services/versionXlsx', () => ({
  buildSsbjWorkbook: vi.fn(async () => ({})),
  downloadSsbjWorkbook: vi.fn(async () => undefined),
}));

import { fictionalSnapshot } from '../../__fixtures__/fictionalReport';
import { getSsbjCsvVersion } from '../../services/versionExportService';
import { buildSsbjWorkbook } from '../../services/versionXlsx';
import { useSsbjAuditTrailExport } from '../useSsbjAuditTrailExport';

const REPORT = 'report-1';
const VERSION = 'version-3';
let nextId = 1;
const log = (overrides: Partial<Row>): Row => ({
  id: nextId++, reportId: REPORT, actorUserId: 'user-1', action: 'update', targetType: 'narrative',
  targetId: 'narrative-1', changedColumns: ['body'], details: {}, createdAt: '2025-06-01T00:00:00Z', ...overrides,
});

type Controller = ReturnType<typeof useSsbjAuditTrailExport>;
const Harness = ({ approvedVersionId, controllerRef }: { approvedVersionId: string | null; controllerRef: Ref<Controller> }) => {
  const controller = useSsbjAuditTrailExport(REPORT, approvedVersionId);
  useImperativeHandle(controllerRef, () => controller);
  return null;
};

let rendered: RenderResult | null = null;
afterEach(() => {
  rendered?.unmount();
  rendered = null;
  db.rows = [];
  nextId = 1;
  vi.clearAllMocks();
});

const settle = async () => {
  for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); });
};

const exportVersion = async (approvedVersionId: string | null) => {
  vi.mocked(getSsbjCsvVersion).mockResolvedValue({
    id: VERSION, reportId: REPORT, versionNumber: 3, createdAt: '2025-06-05T00:00:00Z', snapshot: fictionalSnapshot,
  } as Awaited<ReturnType<typeof getSsbjCsvVersion>>);
  const ref = React.createRef<Controller>();
  rendered = render(<Harness approvedVersionId={approvedVersionId} controllerRef={ref} />);
  act(() => { ref.current!.open(VERSION); });
  await settle();
  const approvalInDialog = ref.current!.approval;
  let exported = false;
  await act(async () => { exported = await ref.current!.exportTrail(); });
  expect(exported).toBe(true);
  const sheets = vi.mocked(buildSsbjWorkbook).mock.calls.at(-1)![0];
  return {
    approvalInDialog,
    summary: sheets.find(sheet => sheet.name === 'サマリ')!.rows,
    audit: sheets.find(sheet => sheet.name === '操作履歴')!.rows,
  };
};

describe('useSsbjAuditTrailExport（証跡一式の出力）', () => {
  it('承認後に操作履歴が 1,000 件以上増えても、出力した操作履歴に版の作成・承認の記録とすべての操作が入る', async () => {
    db.rows.push(
      log({ action: 'version_create', targetType: 'version', targetId: VERSION, details: { versionNumber: 3 } }),
      log({ action: 'status_change', targetType: 'report', targetId: REPORT, actorUserId: 'approver-1',
        details: { operation: 'approve', from: 'in_review', to: 'approved', versionId: VERSION, versionNumber: 3 } }),
    );
    for (let index = 0; index < 1200; index += 1) db.rows.push(log({ createdAt: '2025-07-01T00:00:00Z' }));

    const { approvalInDialog, summary, audit } = await exportVersion(VERSION);
    expect(approvalInDialog).toBe('current');
    expect(summary).toContainEqual(['保存版', '版 3（承認した版）', VERSION]);
    const sectionStart = audit.findIndex(row => row[0] === '版 3 の作成・承認の記録');
    expect(audit.slice(sectionStart + 2, sectionStart + 4).map(row => row[5])).toEqual([VERSION, REPORT]);
    expect(audit).not.toContainEqual(['（この版は承認されていません）']);
    expect(audit).toContainEqual(['件数', '1202']);
  });

  it('承認した後に作成中に戻した版は、確認とサマリの両方で「承認した版（現在の承認版ではない）」にする', async () => {
    db.rows.push(
      log({ action: 'version_create', targetType: 'version', targetId: VERSION, details: { versionNumber: 3 } }),
      log({ action: 'status_change', targetType: 'report', targetId: REPORT, actorUserId: 'approver-1',
        details: { operation: 'approve', from: 'in_review', to: 'approved', versionId: VERSION, versionNumber: 3 } }),
      log({ action: 'status_change', targetType: 'report', targetId: REPORT, actorUserId: 'admin-1',
        details: { operation: 'reopen', from: 'approved', to: 'draft', reason: '数値の見直し' } }),
    );

    const { approvalInDialog, summary, audit } = await exportVersion(null);
    expect(approvalInDialog).toBe('past');
    expect(summary).toContainEqual(['保存版', '版 3（承認した版（現在の承認版ではない））', VERSION]);
    expect(audit).not.toContainEqual(['（この版は承認されていません）']);
  });

  it('承認したことの無い版は「承認していない版」にする', async () => {
    db.rows.push(log({ action: 'version_create', targetType: 'version', targetId: VERSION, details: { versionNumber: 3 } }));
    const { approvalInDialog, summary } = await exportVersion(null);
    expect(approvalInDialog).toBe('none');
    expect(summary).toContainEqual(['保存版', '版 3（承認していない版）', VERSION]);
  });
});

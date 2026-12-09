// 拠点の書き込み（CSVインポートの一括登録・更新）で返る PostgREST / Postgres のエラーを、
// 行エラー欄にそのまま出せる日本語へ変換することを保証する。
// 英語の文面ではなく error.code で判定するので、ライブラリ更新で文面が変わっても結果は変わらない。
import { describe, expect, it } from 'vitest';
import { toLocationWriteErrorMessage } from '../locationWriteError';

const NO_ROWS = { code: 'PGRST116', message: 'Cannot coerce the result to a single JSON object' };

describe('toLocationWriteErrorMessage', () => {
  it('更新で対象が0件（PGRST116）のとき、削除された可能性と再読み込みを案内する', () => {
    expect(toLocationWriteErrorMessage(NO_ROWS, 'update')).toBe(
      '更新対象の拠点が見つかりません。取込の確認後に削除された可能性があります。一覧を再読み込みし、プレビューを確認してから取り込み直してください',
    );
  });

  it('登録で PGRST116 が返ったとき、削除の案内はせず詳細つきの登録失敗として返す', () => {
    // insert で対象が消えることはない。削除の案内は誤りになる。
    expect(toLocationWriteErrorMessage(NO_ROWS, 'create')).toBe(
      '拠点の登録に失敗しました（詳細: Cannot coerce the result to a single JSON object）',
    );
  });

  it.each([
    ['PGRST301', 'JWT could not be decoded'],
    ['PGRST303', 'JWT expired'],
  ])('ログイン切れを表すコード（%s）のとき、再ログインを案内する', (code, message) => {
    expect(toLocationWriteErrorMessage({ code, message }, 'update')).toBe(
      'ログイン情報が確認できませんでした。再度ログインしてから取り込み直してください',
    );
  });

  // 42501 はセッション切れ（anon）でも、ログイン中の RLS 不一致でも返る。どちらにも当てはまる案内を出す。
  it.each([
    ['create', 'セッション切れ', 'permission denied for table locations'],
    ['update', 'セッション切れ', 'permission denied for table locations'],
    ['create', 'RLS 不一致', 'new row violates row-level security policy for table "locations"'],
    ['update', 'RLS 不一致', 'new row violates row-level security policy for table "locations"'],
  ] as const)('42501（%s・%s）のとき、再ログインと、解消しない場合の管理者への問い合わせを案内する', (action, _cause, message) => {
    expect(toLocationWriteErrorMessage({ code: '42501', message }, action)).toBe(
      '書き込みの権限が確認できませんでした。再度ログインしてから取り込み直してください。解消しない場合は、組織の管理者にお問い合わせください',
    );
  });

  it.each([
    ['create', '拠点の登録に失敗しました（詳細: connection failure）'],
    ['update', '拠点の更新に失敗しました（詳細: connection failure）'],
  ] as const)('未知のコードのとき、%s の失敗として元のメッセージを詳細に添える', (action, expected) => {
    expect(toLocationWriteErrorMessage({ code: '08006', message: 'connection failure' }, action)).toBe(
      expected,
    );
  });

  it('エラーが null のとき、詳細を付けずに定型文を返す', () => {
    expect(toLocationWriteErrorMessage(null, 'create')).toBe('拠点の登録に失敗しました');
  });

  it('メッセージが空のとき、「詳細: 」だけの空の括弧を付けずに定型文を返す', () => {
    expect(toLocationWriteErrorMessage({ code: '', message: '' }, 'update')).toBe('拠点の更新に失敗しました');
  });
});

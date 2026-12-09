// 閲覧者（読み取り専用のロール）の書き込みが、ブラウザ経路で止められたかの確かめ方。
//
// サーバ（service_role の Route Handler）は src/lib/authz.ts の requireWrite で 403 にし、WRITE_FORBIDDEN_MESSAGE を返す。
// ブラウザから Supabase へ直接書く経路は RLS（current_user_can_edit() を使う restrictive ポリシー）が止める。
// ただし RLS の USING で止められた update / delete はエラーにならず 0 件で返り、insert / upsert は 42501 で失敗する。
// どちらも画面からは「見つかりません」「保存に失敗しました」や、成功したように見えてしまう。
// 書き込みが通らなかったときに throwIfWriteForbidden を呼び、今も書けるかを DB に聞いて、書けなければ権限の文言にする。

import { createClient } from '@/lib/supabase/client';
import { WRITE_FORBIDDEN_MESSAGE } from '@/lib/writeForbiddenMessage';

/**
 * DB の current_user_can_edit() が false なら true を返す。
 * 確かめられないとき（エラー・通信の失敗）は false を返す（呼び出し元の案内のままにする）。
 * 書き込みの前ではなく失敗したときだけ呼ぶので、成功した保存に問い合わせは増えない。
 */
export const isWriteForbidden = async (): Promise<boolean> => {
  try {
    const { data, error } = await createClient().rpc('current_user_can_edit');
    return !error && data === false;
  } catch {
    return false;
  }
};

/**
 * 書き込み（update / delete が 0 件、または insert / upsert の失敗）のあとに呼ぶ。
 * 書けないと確かめられたら WRITE_FORBIDDEN_MESSAGE の Error を投げ、それ以外は何もしない。
 */
export const throwIfWriteForbidden = async (): Promise<void> => {
  if (await isWriteForbidden()) throw new Error(WRITE_FORBIDDEN_MESSAGE);
};

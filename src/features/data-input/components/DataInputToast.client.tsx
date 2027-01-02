'use client';

// データ入力画面のトースト。保存や算定の結果を複数行で出すため、画面下からスライドインして
// 長め（10 秒）に表示し、消える直前にフェードアウトする。表示の制御は useToast が持つ。
// 共有の Toast 部品（右上・短時間）とは見た目が違うため別に持つ。
// 成功と失敗はアイコンの形と色で区別し、失敗は alert として読み上げる。
// 中身ごと差し込んだ live region は読み上げられないことがあるため、status と alert の領域は常に置き、
// トーストはその中へ出し入れする。

import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { ToastState } from '@/hooks/useToast';

export const DATA_INPUT_TOAST_VISIBLE_MS = 10000;
const TOAST_FADE_OUT_MS = 300;
const TOAST_FADE_OUT_DELAY_SECONDS = (DATA_INPUT_TOAST_VISIBLE_MS - TOAST_FADE_OUT_MS) / 1000;
const DATA_INPUT_TOAST_ANIMATION = [
  'slideInUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
  `fadeOutToast 0.3s ease-out ${TOAST_FADE_OUT_DELAY_SECONDS}s forwards`,
].join(', ');

export const DataInputToast = ({ toast }: { toast: ToastState }) => {
  const isError = toast?.type === 'error';
  const content = toast?.message ? (
    <div
      className="toast"
      style={{
        alignItems: 'flex-start',
        animation: DATA_INPUT_TOAST_ANIMATION,
        maxWidth: 'min(720px, calc(100vw - 2rem))',
      }}
    >
      {isError ? (
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-danger" />
      ) : (
        <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-primary" />
      )}
      <span className="min-w-0 whitespace-pre-line break-words">{toast.message}</span>
    </div>
  ) : null;

  return (
    <div className="toast-container">
      <div role="status" aria-live="polite" aria-atomic="true">
        {isError ? null : content}
      </div>
      <div role="alert" aria-atomic="true">
        {isError ? content : null}
      </div>
    </div>
  );
};

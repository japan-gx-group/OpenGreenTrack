'use client';

// ヘッダーのベルに出すお知らせの読み込みと既読の基準を持つフック。
// ベルは layout に置かれていて画面を移ってもマウントし直されないため、自分で読み直さないと
// 算定・取込の完了や失敗に、更新ボタンを押すか再読み込みするまで気づけない。
// そこで、表示中のタブでは一定間隔で読み直し、裏に回ったタブでは止め、表に戻ったらすぐ読み直す。
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getNotifications,
  getReadMarker,
  setReadMarker,
  type AppNotification,
} from '../services/notificationService';

/** 表示中のタブでお知らせを読み直す間隔。 */
export const NOTIFICATION_POLL_INTERVAL_MS = 60_000;

const isTabVisible = () => document.visibilityState === 'visible';

export const useNotifications = (refreshToken: number) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [readMarker, setReadMarkerState] = useState<string | null>(null);
  // 読み込みは重なり得る（更新ボタンと間隔の読み直しなど）。反映済みの読み込みより後に始めた読み込みの
  // 結果だけを反映し、遅れて返ってきた古い結果で新しい表示を上書きしないための通し番号。
  // 「最後に始めた読み込み」だけに絞ると、それが失敗したときに先に成功した新しい結果まで捨ててしまう。
  // アンマウント後に返ってきた結果の setState は React が無視するため、別の判定は持たない。
  const startedRequestRef = useRef(0);
  const appliedRequestRef = useRef(0);

  const load = useCallback(() => {
    const requestId = ++startedRequestRef.current;
    getNotifications()
      .then(items => {
        if (requestId < appliedRequestRef.current) return;
        appliedRequestRef.current = requestId;
        setNotifications(items);
        // localStorage は SSR では読めないため、取得完了後（クライアント）に既読基準を取り込む。
        // お知らせが0件のうちは未読数も0なので、この時点まで読まなくても表示は変わらない。
        // 読み直すたびに取り込むことで、別のタブでベルを開いた分も未読数に反映される。
        // 既読の基準は進むだけなので、新しいほうを採る。localStorage が使えない・保存に失敗した環境で、
        // ベルを開いて既読にした分が読み直しのたびに未読へ戻らないようにするため。
        const stored = getReadMarker();
        setReadMarkerState(previous =>
          stored !== null && (previous === null || stored > previous) ? stored : previous,
        );
      })
      .catch(() => {
        // お知らせが取れなくても画面本体には影響しないため、直前の表示のまま黙って続行する。
      });
  }, []);

  // 初回のマウント時と、更新ボタン（refreshToken の変化）で読み直す。
  useEffect(() => {
    load();
  }, [load, refreshToken]);

  // 表示中のタブだけ一定間隔で読み直す。裏のタブで読み続けても誰も見ないうえ、
  // 開きっぱなしのタブの数だけ DB への問い合わせが増えるため。
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      timer = setInterval(() => {
        load();
      }, NOTIFICATION_POLL_INTERVAL_MS);
    };
    const stop = () => {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
    };
    const handleVisibilityChange = () => {
      if (isTabVisible()) {
        // 裏にいた間に起きた完了・失敗を、次の間隔を待たずに見せる。
        // 間隔は表に戻った時点から数え直す（表示中のまま重ねて届いても二重に走らせない）。
        stop();
        load();
        start();
      } else {
        stop();
      }
    };

    if (isTabVisible()) start();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [load]);

  /** ベルを開いた時点を既読の基準にする（個別の既読管理は持たない）。 */
  const markRead = useCallback((occurredAt: string) => {
    setReadMarker(occurredAt);
    setReadMarkerState(occurredAt);
  }, []);

  return { notifications, readMarker, markRead };
};

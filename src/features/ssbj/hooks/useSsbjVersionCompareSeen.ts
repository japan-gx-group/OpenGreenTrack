'use client';

// 保存履歴の「版を比べる」で、項目ごとに付ける「見た」の印を、このブラウザの localStorage に残す。
// 比べる版の組ごとに分けて持つ（キーは `ssbj:version-compare-seen:<reportId>:<前の版の id>:<後の版の id>`、値は見た項目の change.key の配列）。
// 比べる版の組が決まったら読み込み、付け外しするたびに書く。どちらかの ID が null の間は読まない。
// 残るのはその人のその PC のブラウザだけで、DB には残さない（自分の確認の目印で、ほかの人と共有するものではないため）。
// 読み書きできない環境（プライベートブラウズなど）では、ブラウザに残さず、画面を開いている間だけの印として持つ。
// 今の差分に無いキーも消さずに持つ（内部メモの変化を隠している間に見えない項目の印を残すため）。数えるのは呼び出し元で、今の差分にあるものだけ。

import { useCallback, useMemo, useState } from 'react';

const STORAGE_KEY_PREFIX = 'ssbj:version-compare-seen';
const NOTHING_SEEN: ReadonlySet<string> = new Set();

/** localStorage のキー。前の版・後の版は、版番号の小さい順に並べた後の ID。 */
export const ssbjVersionCompareSeenStorageKey = (reportId: string, fromId: string, toId: string): string =>
  `${STORAGE_KEY_PREFIX}:${reportId}:${fromId}:${toId}`;

const readSeen = (storageKey: string): ReadonlySet<string> => {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return NOTHING_SEEN;
    const parsed: unknown = JSON.parse(raw);
    // 形の違う値（手で書き換えたなど）は、印が無いものとして扱う。
    if (!Array.isArray(parsed)) return NOTHING_SEEN;
    return new Set(parsed.filter((key): key is string => typeof key === 'string'));
  } catch {
    return NOTHING_SEEN;
  }
};

const writeSeen = (storageKey: string, keys: ReadonlySet<string>) => {
  try {
    if (keys.size === 0) window.localStorage.removeItem(storageKey);
    else window.localStorage.setItem(storageKey, JSON.stringify([...keys]));
  } catch {
    // 書けなくても画面の中の印は変える（ブラウザには残らない）。
  }
};

export const useSsbjVersionCompareSeen = (reportId: string | null, fromId: string | null, toId: string | null) => {
  const storageKey = reportId && fromId && toId ? ssbjVersionCompareSeenStorageKey(reportId, fromId, toId) : null;
  // 最後に付け外しした組の印。ブラウザに書けなかったときも、画面を開いている間はこれで数える。
  // 別の組を選んだら、その組の印をブラウザから読む。
  const [changed, setChanged] = useState<{ storageKey: string; keys: ReadonlySet<string> } | null>(null);

  const seenKeys = useMemo(() => {
    if (!storageKey) return NOTHING_SEEN;
    return changed?.storageKey === storageKey ? changed.keys : readSeen(storageKey);
  }, [storageKey, changed]);

  const update = useCallback((keys: ReadonlySet<string>) => {
    if (!storageKey) return;
    writeSeen(storageKey, keys);
    setChanged({ storageKey, keys });
  }, [storageKey]);

  /** 項目 1 つの「見た」を付ける・外す。 */
  const setSeen = useCallback((key: string, seen: boolean) => {
    const next = new Set(seenKeys);
    if (seen) next.add(key);
    else next.delete(key);
    update(next);
  }, [seenKeys, update]);

  /** この組の「見た」をすべて外す（ブラウザの記録も消す）。 */
  const clearSeen = useCallback(() => update(NOTHING_SEEN), [update]);

  return { seenKeys, setSeen, clearSeen };
};

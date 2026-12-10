'use client';

// SSBJ の「機能を調べる」（虫眼鏡）。レポートの中の画面ではタブの行の右端（SsbjReportTabs）、SSBJ レポートの一覧では見出しの右に置く。
// 押すとダイアログ（shadcn の Dialog）を開き、入力に合わせて機能の候補を最大 6 件出す（入力が空なら「よく使う機能」）。
// 候補を押す（または ↑↓ で選んで Enter）と、その画面へ移り（router.push）、画面の中の場所があればそこまでスクロールする
// （utils/featureAnchor.ts）。機能の一覧と探し方は utils/featureGuide.ts（AI は使わない）。
// 一覧から開いたとき（レポートを選んでいない）は、レポートの中の機能を「レポートを開いてから」と出して移らない。
// 閲覧者（workingAccess = false）には、閲覧者が見られる画面の機能だけを出す。
// useRouter はダイアログを開いている間だけ使う（中身はダイアログを開いたときにだけ描く）。

import { useId, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { focusSsbjFeatureAnchor } from '../utils/featureAnchor';
import { searchSsbjFeatures, ssbjFeatureHref, ssbjFeatureLocation, type SsbjFeature } from '../utils/featureGuide';

interface SsbjFeatureSearchProps {
  /** 開いているレポート。一覧から開いたときは null（レポートの中の機能へは移れない）。 */
  reportId: string | null;
  /** 作業中の内容を見られるか。false（閲覧者・ロールが分からない間）は、閲覧者に出す機能だけを出す。 */
  workingAccess: boolean;
}

const SearchPanel = ({ reportId, workingAccess, onDone }: SsbjFeatureSearchProps & { onDone: () => void }) => {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState('');
  // 選んでいる候補（-1 は先頭の移れる候補）。入力を変えたら先頭に戻す。
  const [active, setActive] = useState(-1);

  const results = searchSsbjFeatures(query, { workingAccess, inReport: reportId !== null });
  const available = (feature: SsbjFeature) => ssbjFeatureHref(feature, reportId) !== null;
  const firstAvailable = results.findIndex(available);
  const activeIndex = active >= 0 && active < results.length && available(results[active]) ? active : firstAvailable;
  const optionId = (feature: SsbjFeature) => `${listId}-${feature.id}`;

  const select = (feature: SsbjFeature) => {
    const href = ssbjFeatureHref(feature, reportId);
    if (!href) return;
    onDone();
    if (feature.anchor) focusSsbjFeatureAnchor(href, feature.anchor);
    router.push(href);
  };

  /** 移れる候補だけを、上下に 1 つずつ選ぶ（端では反対の端へ回る）。 */
  const move = (step: 1 | -1) => {
    if (firstAvailable < 0) return;
    let index = activeIndex;
    for (let count = 0; count < results.length; count += 1) {
      index = (index + step + results.length) % results.length;
      if (available(results[index])) {
        setActive(index);
        return;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Enter') {
      // かな漢字変換の確定の Enter では移らない。
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      const feature = results[activeIndex];
      if (feature) select(feature);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>機能を調べる</DialogTitle>
        <DialogDescription>
          名前の一部や、やりたいこと（差分、PDF など）で探せます。押すと、その場所へ移ります。
        </DialogDescription>
      </DialogHeader>
      <Input
        role="combobox"
        aria-label="調べたい機能"
        aria-expanded={results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? optionId(results[activeIndex]) : undefined}
        placeholder="調べたい機能を入力してください（例：版を比べる）"
        value={query}
        onChange={event => {
          setQuery(event.target.value);
          setActive(-1);
        }}
        onKeyDown={handleKeyDown}
      />
      <div className="flex flex-col gap-2">
        <p className="m-0 text-xs font-semibold text-text-muted">{query.trim() ? '候補' : 'よく使う機能'}</p>
        {results.length === 0 ? (
          <p role="status" className="m-0 text-sm text-text-muted">
            見つかりませんでした。別の言葉（例：比較、出力、承認）で試してください。
          </p>
        ) : (
          <ul id={listId} role="listbox" aria-label="機能の候補" className="m-0 flex list-none flex-col gap-1.5 p-0">
            {results.map((feature, index) => {
              const canMove = available(feature);
              return (
                <li
                  key={feature.id}
                  id={optionId(feature)}
                  role="option"
                  aria-selected={index === activeIndex}
                  aria-disabled={canMove ? undefined : true}
                  data-testid="ssbj-feature-option"
                  className={cn(
                    'flex flex-col gap-0.5 rounded-md border px-3 py-2',
                    index === activeIndex ? 'border-primary bg-primary-bg' : 'border-border',
                    canMove ? 'cursor-pointer hover:bg-muted' : 'cursor-default opacity-70',
                  )}
                  onMouseEnter={() => { if (canMove) setActive(index); }}
                  onClick={() => select(feature)}
                >
                  <span className="text-sm font-semibold">{feature.name}</span>
                  <span className="text-xs text-text-muted">{feature.description}</span>
                  <span className="text-xs text-primary">
                    {ssbjFeatureLocation(feature)}
                    {!canMove && '（レポートを開いてから使えます）'}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
};

export const SsbjFeatureSearch = ({ reportId, workingAccess }: SsbjFeatureSearchProps) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="機能を調べる"
        data-testid="ssbj-feature-search-button"
        onClick={() => setOpen(true)}
      >
        <Search aria-hidden="true" size={14} />
        <span className="hidden sm:inline">機能を調べる</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="ssbj-feature-search" className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <SearchPanel reportId={reportId} workingAccess={workingAccess} onDone={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
};

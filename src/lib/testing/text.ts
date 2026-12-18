// 要素の文字を「画面に見える文字」と「読み上げられる文字」に分けて取り出すテスト用の関数。
// textContent は両方を混ぜて返すため、見た目を変えずに読み上げだけを足す変更（.sr-only・aria-hidden）を
// 確かめるときに使う。Testing Library は入れていないため、ここで最小限だけ持つ。

const textWithout = (element: Element, hiddenSelector: string): string => {
  const clone = element.cloneNode(true) as Element;
  clone.querySelectorAll(hiddenSelector).forEach(hidden => hidden.remove());
  return clone.textContent ?? '';
};

/** 画面に見える文字（読み上げ専用の .sr-only を除く）。 */
export const visibleText = (element: Element): string => textWithout(element, '.sr-only');

/** 読み上げられる文字（aria-hidden="true" の装飾を除く）。 */
export const spokenText = (element: Element): string => textWithout(element, '[aria-hidden="true"]');

// 閲覧者（読み取り専用のロール）の書き込みを止めたときの案内。
// サーバ専用の authz.ts（requireWrite）とブラウザ用の writePermission.ts の両方が使うため、
// どちらの実行環境の依存も持たないこのファイルに置く。

export const WRITE_FORBIDDEN_MESSAGE = '閲覧者は閲覧のみ可能です。編集はできません';

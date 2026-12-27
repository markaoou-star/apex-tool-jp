// 「根拠・出典」ページへの画面遷移ヘルパー。
// 設定画面の推奨値の近くから、該当項目のアンカーへ飛ぶために使う。
let pendingAnchor: string | null = null;

/** 出典ページへ遷移し、指定アンカー（要素 id）へスクロールする */
export function navigateToSources(anchor: string) {
  pendingAnchor = anchor;
  window.dispatchEvent(new CustomEvent("apex-goto-sources"));
}

/** SourcesPage がマウント時に消費する保留中アンカー */
export function consumePendingAnchor(): string | null {
  const a = pendingAnchor;
  pendingAnchor = null;
  return a;
}

/** 任意のタブへ遷移する（App が "apex-goto-tab" イベントで受け取る） */
export function navigateToTab(tab: string) {
  window.dispatchEvent(new CustomEvent("apex-goto-tab", { detail: tab }));
}

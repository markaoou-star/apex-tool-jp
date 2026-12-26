import { useEffect } from "react";
import { SOURCE_SECTIONS } from "../data/recommendation_sources";
import { consumePendingAnchor } from "../lib/nav";

export default function SourcesPage() {
  // 設定画面などから飛んできた場合は、該当項目までスクロールする
  useEffect(() => {
    const anchor = consumePendingAnchor();
    if (anchor) {
      const el = document.getElementById(anchor);
      if (el) {
        el.scrollIntoView({ block: "start" });
        el.classList.add("source-highlight");
        window.setTimeout(() => el.classList.remove("source-highlight"), 2400);
      }
    }
  }, []);

  return (
    <div className="page">
      <h2>根拠・出典</h2>
      <p className="desc">
        このアプリが提示する推奨値について、根拠とした出典を項目ごとにまとめています。
        出典の間で値が割れているものや、裏取りできていないものは「未確認」と明示しています。
        推奨値は絶対の正解ではなく、出典ごとの流派がある前提で読んでください。
        URL はテキスト表示です（アプリ内ブラウザで開くと画面が離れてしまうため、
        必要な場合はブラウザへコピーしてください）。
      </p>
      {SOURCE_SECTIONS.map((section) => (
        <div key={section.title}>
          <h3>{section.title}</h3>
          {section.entries.map((e) => (
            <div className="source-entry" id={e.id} key={e.id}>
              <div className="vc-head">
                <strong>{e.item}</strong>
                {e.unconfirmed && <span className="badge-warn">未確認</span>}
              </div>
              <p className="desc">{e.recommendation}</p>
              {e.sources.length > 0 ? (
                <ul className="source-list">
                  {e.sources.map((s, i) => (
                    <li key={i}>
                      {s.name}
                      {s.url && <span className="source-url">{s.url}</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="desc">出典: 確認できる公開資料は見つかりませんでした。</p>
              )}
              {e.note && <p className="desc">備考: {e.note}</p>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

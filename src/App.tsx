import { useEffect, useState } from "react";
import LaunchOptionsPage from "./pages/LaunchOptionsPage";
import ColorPage from "./pages/ColorPage";
import SettingsPage from "./pages/SettingsPage";
import BindsPage from "./pages/BindsPage";
import TrackerPage from "./pages/TrackerPage";
import R5Page from "./pages/R5Page";
import AlgsPage from "./pages/AlgsPage";
import SourcesPage from "./pages/SourcesPage";
import SoundPage from "./pages/SoundPage";
import UpdaterPanel from "./components/UpdaterPanel";

type TabId = "launch" | "color" | "settings" | "binds" | "sound" | "sources" | "tracker" | "r5" | "algs";

const TABS: { id: TabId; label: string }[] = [
  { id: "launch", label: "起動オプション" },
  { id: "color", label: "色調" },
  { id: "settings", label: "設定（videoconfig）" },
  { id: "binds", label: "バインド" },
  { id: "sound", label: "サウンド" },
  { id: "sources", label: "根拠・出典" },
  { id: "tracker", label: "戦績" },
  { id: "r5", label: "R5" },
  { id: "algs", label: "ALGS" },
];

export default function App() {
  const [tab, setTab] = useState<TabId>("launch");

  // 設定画面の「出典を見る」から飛んでくる遷移イベント
  useEffect(() => {
    const handler = () => setTab("sources");
    window.addEventListener("apex-goto-sources", handler);
    return () => window.removeEventListener("apex-goto-sources", handler);
  }, []);

  // 各ページからのタブ遷移イベント（例：起動オプション → R5）
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (TABS.some((t) => t.id === detail)) setTab(detail as TabId);
    };
    window.addEventListener("apex-goto-tab", handler);
    return () => window.removeEventListener("apex-goto-tab", handler);
  }, []);

  return (
    <div className="app">
      <aside className="sidebar">
        <h1 className="logo">ApexToolJP</h1>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "nav-item active" : "nav-item"}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <UpdaterPanel />
        <p className="sidebar-note">
          v0.10.0: 起動オプション＋色調＋videoconfig編集＋バインド編集（カタログ全件化・pad対応）＋サウンド（ゲーム内音量のファイル編集）＋R5設定同期＋起動オプションの本家⇔R5統一が実働。自動アップデートに対応しています。推奨値の根拠は「根拠・出典」タブにまとめています。他の機能は順次追加予定です。
          書き込みはすべてバックアップ付き。本家 Apex フォルダへの書き込みは行いません。
        </p>
      </aside>
      <main className="main">
        {tab === "launch" && <LaunchOptionsPage />}
        {tab === "color" && <ColorPage />}
        {tab === "settings" && <SettingsPage />}
        {tab === "binds" && <BindsPage />}
        {tab === "sound" && <SoundPage />}
        {tab === "sources" && <SourcesPage />}
        {tab === "tracker" && <TrackerPage />}
        {tab === "r5" && <R5Page />}
        {tab === "algs" && <AlgsPage />}
      </main>
    </div>
  );
}

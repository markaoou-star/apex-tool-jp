import { useCallback, useEffect, useRef, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";

type Status =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  | { kind: "available"; update: Update }
  | { kind: "downloading"; downloaded: number; total: number | null }
  | { kind: "ready" }
  | { kind: "error"; message: string };

/**
 * 自動アップデート欄（サイドバー下部）。
 * 起動時に1回自動チェックし、「アップデートを確認」ボタンでも手動チェックできる。
 * 新しい版があれば内容を表示し、「ダウンロードして再起動」で適用する。
 */
export default function UpdaterPanel() {
  const [currentVersion, setCurrentVersion] = useState<string>("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const checkedOnce = useRef(false);

  useEffect(() => {
    getVersion()
      .then(setCurrentVersion)
      .catch(() => setCurrentVersion(""));
  }, []);

  const doCheck = useCallback(async () => {
    setStatus({ kind: "checking" });
    try {
      const update = await check();
      if (update) {
        setStatus({ kind: "available", update });
      } else {
        setStatus({ kind: "upToDate" });
      }
    } catch (e) {
      setStatus({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, []);

  // 起動時に自動チェック（1回だけ）
  useEffect(() => {
    if (checkedOnce.current) return;
    checkedOnce.current = true;
    void doCheck();
  }, [doCheck]);

  const doInstall = useCallback(async (update: Update) => {
    let downloaded = 0;
    let total: number | null = null;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
          setStatus({ kind: "downloading", downloaded: 0, total });
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          setStatus({ kind: "downloading", downloaded, total });
        } else if (event.event === "Finished") {
          setStatus({ kind: "ready" });
        }
      });
      setStatus({ kind: "ready" });
      await relaunch();
    } catch (e) {
      setStatus({
        kind: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, []);

  return (
    <div className="updater-panel">
      <div className="updater-head">
        <span className="updater-title">アップデート</span>
        {currentVersion && <span className="updater-version">現在の版: v{currentVersion}</span>}
      </div>

      {status.kind === "idle" && <p className="updater-msg">未確認です。</p>}
      {status.kind === "checking" && <p className="updater-msg">確認中…</p>}
      {status.kind === "upToDate" && (
        <p className="updater-msg">最新の版を使っています。</p>
      )}
      {status.kind === "error" && (
        <p className="updater-msg updater-error">確認に失敗しました: {status.message}</p>
      )}
      {status.kind === "downloading" && (
        <p className="updater-msg">
          ダウンロード中…
          {status.total
            ? ` ${Math.min(100, Math.round((status.downloaded / status.total) * 100))}%`
            : ""}
        </p>
      )}
      {status.kind === "ready" && <p className="updater-msg">再起動しています…</p>}

      {status.kind === "available" && (
        <div className="updater-available">
          <p className="updater-msg">
            新しい版 <strong>v{status.update.version}</strong> があります。
          </p>
          {status.update.body && (
            <pre className="updater-notes">{status.update.body}</pre>
          )}
          <button
            className="updater-install"
            onClick={() => void doInstall(status.update)}
          >
            ダウンロードして再起動
          </button>
        </div>
      )}

      <button
        className="updater-check"
        onClick={() => void doCheck()}
        disabled={status.kind === "checking" || status.kind === "downloading"}
      >
        アップデートを確認
      </button>
    </div>
  );
}

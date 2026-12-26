import { useCallback, useEffect, useState } from "react";
import {
  steamApplyPreset,
  steamDeletePreset,
  steamGetLaunchOptions,
  steamListBackups,
  steamListPresets,
  steamRestoreBackup,
  steamSavePreset,
  steamSetLaunchOptions,
  type BackupInfo,
  type Preset,
} from "../lib/api";

export default function LaunchOptionsPage() {
  const [configPath, setConfigPath] = useState("");
  const [current, setCurrent] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presets, setPresets] = useState<Preset[]>([]);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const info = await steamGetLaunchOptions();
      setConfigPath(info.path);
      setCurrent(info.options);
      setDraft(info.options ?? "");
      setPresets(await steamListPresets());
      setBackups(await steamListBackups());
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (fn: () => Promise<string>) => {
    setError("");
    setStatus("");
    try {
      setStatus(await fn());
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="page">
      <h2>起動オプション</h2>
      <p className="desc">
        Steam の Apex Legends（AppID 1172470）の起動オプションを編集します。
        書き込み前には必ずバックアップを作成します。
        <br />
        対象ファイル: <code>{configPath || "（未検出）"}</code>
      </p>

      <h3>現在の起動オプション</h3>
      <pre className="current-box">{current ?? "（未設定）"}</pre>

      <h3>編集して適用</h3>
      <textarea
        className="options-editor"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={3}
        placeholder="例: +fps_max 180 -novid"
      />
      <div className="row">
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              const bak = await steamSetLaunchOptions(draft);
              return `適用しました（バックアップ: ${bak}）`;
            })
          }
        >
          この内容で適用
        </button>
        <input
          type="text"
          value={presetName}
          onChange={(e) => setPresetName(e.target.value)}
          placeholder="プリセット名"
        />
        <button
          onClick={() =>
            run(async () => {
              const p = await steamSavePreset(presetName, draft);
              setPresetName("");
              return `プリセット「${p.name}」を保存しました`;
            })
          }
        >
          プリセットとして保存
        </button>
      </div>

      <h3>プリセット</h3>
      {presets.length === 0 && <p className="desc">プリセットはありません。</p>}
      <ul className="preset-list">
        {presets.map((p) => (
          <li key={p.id} className="preset-item">
            <div className="preset-head">
              <strong>{p.name}</strong>
              {p.builtin && <span className="badge">初期</span>}
              <span className="spacer" />
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    const bak = await steamApplyPreset(p.id);
                    return `プリセット「${p.name}」を適用しました（バックアップ: ${bak}）`;
                  })
                }
              >
                適用
              </button>
              <button
                onClick={() => {
                  setDraft(p.options);
                  setPresetName(p.builtin ? "" : p.name);
                }}
              >
                編集欄へ読み込み
              </button>
              {!p.builtin && (
                <button
                  onClick={() =>
                    run(async () => {
                      await steamDeletePreset(p.id);
                      return `プリセット「${p.name}」を削除しました`;
                    })
                  }
                >
                  削除
                </button>
              )}
            </div>
            <code className="preset-options">{p.options}</code>
          </li>
        ))}
      </ul>

      <h3>バックアップ</h3>
      {backups.length === 0 && (
        <p className="desc">バックアップはまだありません（適用時に自動作成されます）。</p>
      )}
      <ul className="backup-list">
        {backups.map((b) => (
          <li key={b.path} className="row">
            <span>
              {new Date(b.modified_unix * 1000).toLocaleString("ja-JP")} — {b.file_name}
            </span>
            <button
              onClick={() =>
                run(async () => {
                  const safety = await steamRestoreBackup(b.path);
                  return `復元しました（復元前の状態もバックアップ済み: ${safety}）`;
                })
              }
            >
              この状態に復元
            </button>
          </li>
        ))}
      </ul>

      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

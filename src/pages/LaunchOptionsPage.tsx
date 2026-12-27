import { useCallback, useEffect, useMemo, useState } from "react";
import {
  r5LaunchApply,
  r5LaunchGetState,
  steamApplyPreset,
  steamDeletePreset,
  steamGetLaunchOptions,
  steamIsRunning,
  steamLaunch,
  steamListBackups,
  steamListPresets,
  steamRestoreBackup,
  steamSavePreset,
  steamSetLaunchOptions,
  steamShutdown,
  syncGetState,
  type BackupInfo,
  type Preset,
  type R5LaunchState,
} from "../lib/api";
import {
  LAUNCH_CATALOG,
  buildLaunchOptions,
  fovSliderEquivalent,
  parseLaunchOptions,
  type BuilderState,
} from "../lib/launchCatalog";
import { navigateToSources, navigateToTab } from "../lib/nav";

const GROUPS = ["起動・基本", "数値指定", "視認性・負荷軽減"];

export default function LaunchOptionsPage() {
  const [configPath, setConfigPath] = useState("");
  const [current, setCurrent] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presets, setPresets] = useState<Preset[]>([]);
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [steamRunning, setSteamRunning] = useState(false);
  const [needRestart, setNeedRestart] = useState(false);

  // ---------- R5 起動オプション統一 ----------
  const [r5Root, setR5Root] = useState(
    () => localStorage.getItem("apex-r5-root") ?? "C:\\R5Reloaded",
  );
  const [r5State, setR5State] = useState<R5LaunchState | null>(null);
  const [r5Status, setR5Status] = useState("");
  const [r5Error, setR5Error] = useState("");
  const [bindDiff, setBindDiff] = useState<{
    changed: number;
    onlyApex: number;
    onlyR5: number;
  } | null>(null);

  const loadR5 = useCallback(
    async (root: string, steamOptions: string) => {
      setR5Error("");
      try {
        setR5State(await r5LaunchGetState(root, steamOptions));
      } catch (e) {
        setR5State(null);
        setR5Error(String(e));
      }
      // バインド差分（設定同期の状態からバインド行だけを数える）
      try {
        const sync = await syncGetState();
        const settings = sync.files.find((f) => f.id === "settings");
        if (settings) {
          const isBind = (key: string) =>
            key.startsWith("bind_US_standard") ||
            key.startsWith("bind_held_US_standard");
          setBindDiff({
            changed: settings.changed.filter((d) => isBind(d.key)).length,
            onlyApex: settings.only_apex.filter((k) => isBind(k.key)).length,
            onlyR5: settings.only_r5.filter((k) => isBind(k.key)).length,
          });
        }
      } catch {
        setBindDiff(null);
      }
    },
    [],
  );

  useEffect(() => {
    if (current !== null) void loadR5(r5Root, current);
    // r5Root の変更時は「読み込む」ボタンで再取得する（入力途中の連続取得を避ける）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, loadR5]);

  /** R5（S3世代）で効果が未検証の単位かどうか（カタログ外 or 本家でも未確認） */
  const r5Unverified = (unit: string): boolean => {
    const code = unit.split(/\s+/)[0];
    const item = LAUNCH_CATALOG.find((i) => i.code === code);
    return !item || !item.verified;
  };

  const applyR5 = async () => {
    if (current === null) return;
    setR5Error("");
    setR5Status("");
    if (
      !window.confirm(
        "Steam に適用済みの起動オプションを正として、R5 の startup_client_retail.cfg へ同期します。\n必須行（-noserverdll / -fnf / -showdevmenu / -playlistfile）は保持され、書き込み前にバックアップを作成します。\n同期しますか？",
      )
    ) {
      return;
    }
    try {
      const r = await r5LaunchApply(r5Root, current);
      setR5State(r.state);
      setR5Status(
        `R5 へ同期しました（追加 ${r.added} 件／削除 ${r.removed} 件` +
          (r.added_required > 0 ? `／必須行を ${r.added_required} 件補完` : "") +
          (r.backup_path ? `）。バックアップ: ${r.backup_path}` : "）"),
      );
    } catch (e) {
      setR5Error(String(e));
    }
  };

  const refresh = useCallback(async () => {
    setError("");
    try {
      const info = await steamGetLaunchOptions();
      setConfigPath(info.path);
      setCurrent(info.options);
      setDraft(info.options ?? "");
      setPresets(await steamListPresets());
      setBackups(await steamListBackups());
      setSteamRunning(await steamIsRunning());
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

  // localconfig.vdf へ書き込む操作用。Steam 起動中は Steam がファイルを
  // メモリに保持していて外部編集が反映されない（終了時に上書きされる）ため、
  // 確認のうえ Steam を終了してから書き込む。終了できない場合は書き込まない。
  const guardedRun = async (fn: () => Promise<string>) => {
    setError("");
    setStatus("");
    try {
      if (steamRunning) {
        const ok = window.confirm(
          "Steamが起動中です。\n起動中に書き込むと、Steam終了時に上書きされてゲームへ反映されません。\nSteamを終了してから適用しますか？",
        );
        if (!ok) {
          setError(
            "適用をキャンセルしました。Steamを終了してから適用してください。",
          );
          return;
        }
        setStatus("Steamの終了を待っています…");
        await steamShutdown();
        setSteamRunning(false);
        const msg = await fn();
        setNeedRestart(true);
        setStatus(`${msg}（Steamを終了してから適用しました）`);
      } else {
        setStatus(await fn());
      }
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  };

  // ---------- ビルダー（文字列と双方向同期） ----------
  const builder = useMemo(() => parseLaunchOptions(draft), [draft]);

  const applyBuilder = (next: BuilderState) => {
    setDraft(buildLaunchOptions(next));
  };

  const toggleSwitch = (code: string, on: boolean) => {
    applyBuilder({ ...builder, switches: { ...builder.switches, [code]: on } });
  };

  const setNumberEnabled = (code: string, on: boolean, defaultValue?: number) => {
    const numbers = { ...builder.numbers };
    if (on && (numbers[code] === undefined || numbers[code] === "")) {
      numbers[code] = defaultValue !== undefined ? String(defaultValue) : "";
    }
    applyBuilder({
      ...builder,
      numbersEnabled: { ...builder.numbersEnabled, [code]: on },
      numbers,
    });
  };

  const setNumberValue = (code: string, value: string) => {
    applyBuilder({
      ...builder,
      numbersEnabled: { ...builder.numbersEnabled, [code]: true },
      numbers: { ...builder.numbers, [code]: value },
    });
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
      {steamRunning && (
        <div className="placeholder">
          注意：Steamが起動中です。Steam はこの設定ファイルをメモリに保持するため、
          起動中に適用しても Steam 終了時に上書きされ、ゲームに反映されません。
          適用ボタンを押すと、確認のうえ「Steamを終了して適用」できます。
        </div>
      )}

      <h3>現在の起動オプション</h3>
      <pre className="current-box">{current ?? "（未設定）"}</pre>

      <h3>ビルダー（選ぶだけで文字列を作れます）</h3>
      <p className="desc">
        項目を選ぶと下の編集欄の文字列が自動で組み立てられます。編集欄を手で書き換えると、
        ビルダー側にも可能な範囲で反映されます。カタログに無いコードは消えずに末尾へ保持されます。
      </p>
      {GROUPS.map((group) => (
        <div key={group}>
          <h4 className="builder-group">{group}</h4>
          {LAUNCH_CATALOG.filter((i) => i.group === group).map((item) => {
            const isNumber = item.kind === "number";
            const enabled = isNumber
              ? !!builder.numbersEnabled[item.code]
              : !!builder.switches[item.code];
            const numVal = builder.numbers[item.code] ?? "";
            const numParsed = Number(numVal);
            return (
              <div key={item.code} className="builder-item">
                <div className="builder-head">
                  <label className="builder-check">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => {
                        if (isNumber) {
                          setNumberEnabled(item.code, e.target.checked, item.defaultValue);
                        } else {
                          toggleSwitch(item.code, e.target.checked);
                        }
                      }}
                    />
                    <strong>{item.name}</strong>
                  </label>
                  <code className="vc-key">
                    {item.code}
                    {item.emitValue !== undefined ? ` ${item.emitValue}` : ""}
                  </code>
                  {!item.verified && <span className="badge">効果は未確認あり</span>}
                </div>
                <p className="desc builder-desc">{item.description}</p>
                {isNumber && (
                  <div className="row builder-numrow">
                    <input
                      type="number"
                      className="vc-input"
                      min={item.min}
                      max={item.max}
                      step={item.step}
                      value={numVal}
                      disabled={!enabled}
                      onChange={(e) => setNumberValue(item.code, e.target.value)}
                    />
                    <span className="desc">
                      {item.unit}（範囲 {item.min}〜{item.max}）
                    </span>
                    {item.code === "+cl_fovScale" &&
                      enabled &&
                      numVal !== "" &&
                      !Number.isNaN(numParsed) && (
                        <span className="desc">
                          → ゲーム内スライダー換算 FOV 約 {fovSliderEquivalent(numParsed)}
                        </span>
                      )}
                  </div>
                )}
                {item.effectNote && <p className="desc builder-desc">※ {item.effectNote}</p>}
                <p className="desc builder-desc">
                  <button
                    className="link-button"
                    onClick={() => navigateToSources(`lo-${item.code}`)}
                  >
                    出典を見る
                  </button>
                </p>
              </div>
            );
          })}
        </div>
      ))}
      {builder.extras.length > 0 && (
        <p className="desc">
          カタログ外のコード（そのまま保持されます）: <code>{builder.extras.join(" ")}</code>
        </p>
      )}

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
            guardedRun(async () => {
              const bak = await steamSetLaunchOptions(draft);
              return `適用しました（バックアップ: ${bak}）`;
            })
          }
        >
          {steamRunning ? "Steamを終了して適用" : "この内容で適用"}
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
                  guardedRun(async () => {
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
                guardedRun(async () => {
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

      <h3>R5 起動オプション統一（本家 ⇔ R5Reloaded）</h3>
      <p className="desc">
        Steam に<strong>適用済み</strong>の起動オプションを正として、R5Reloaded の
        起動パラメータファイル（platform\cfg\system\startup_client_retail.cfg、
        1行1パラメータ形式）へ同期します。R5 の必須行
        （-noserverdll / -fnf / -showdevmenu / -playlistfile）は同期後も必ず保持されます。
        編集中の内容を R5 へ反映したい場合は、先に上の「適用」で Steam へ適用してください。
      </p>
      <div className="row">
        <label className="desc">
          R5 フォルダ:{" "}
          <input
            type="text"
            className="vc-input"
            style={{ width: "320px" }}
            value={r5Root}
            onChange={(e) => {
              setR5Root(e.target.value);
              localStorage.setItem("apex-r5-root", e.target.value);
            }}
          />
        </label>
        <button onClick={() => current !== null && void loadR5(r5Root, current)}>
          読み込む
        </button>
      </div>
      {r5Error && <p className="error">{r5Error}</p>}
      {r5State && (
        <>
          <div className="current-box">
            対象ファイル: {r5State.file_path}（{r5State.file_exists ? "あり" : "なし"}）
            {"\n"}必須行: {r5State.required_present.length} 行あり
            {r5State.required_missing.length > 0 &&
              `／ ${r5State.required_missing.length} 行不足（同期時に補われます）`}
            {"\n"}Steam 側（正）: {r5State.steam_units.length} 件 ／ R5 側の現行:{" "}
            {r5State.current_units.length} 件 ／ 同期済み: {r5State.in_sync.length}{" "}
            件 ／ 追加予定: {r5State.to_add.length} 件 ／ 削除予定:{" "}
            {r5State.to_remove.length} 件
          </div>
          <p className="desc">
            「R5で未検証」は、S3 世代の R5 ビルドで効果が確認できていない項目です
            （本家でも効果未確認のものと、カタログ外のコード）。R5
            が知らないコマンドは無視される想定ですが、動作は保証されません。
          </p>
          {r5State.to_add.length > 0 && (
            <>
              <h4 className="builder-group">R5 へ追加される項目</h4>
              <ul className="preset-list">
                {r5State.to_add.map((u) => (
                  <li key={`add-${u}`} className="row">
                    <code>{u}</code>
                    {r5Unverified(u) && <span className="badge">R5で未検証</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {r5State.to_remove.length > 0 && (
            <>
              <h4 className="builder-group">R5 から削除される項目（Steam 側に無いもの）</h4>
              <ul className="preset-list">
                {r5State.to_remove.map((u) => (
                  <li key={`del-${u}`} className="row">
                    <code>{u}</code>
                    {r5Unverified(u) && <span className="badge">R5で未検証</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {r5State.in_sync.length > 0 && (
            <>
              <h4 className="builder-group">同期済みの項目</h4>
              <ul className="preset-list">
                {r5State.in_sync.map((u) => (
                  <li key={`sync-${u}`} className="row">
                    <code>{u}</code>
                    {r5Unverified(u) && <span className="badge">R5で未検証</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="row">
            <button
              className="primary"
              disabled={
                r5State.to_add.length === 0 &&
                r5State.to_remove.length === 0 &&
                r5State.required_missing.length === 0
              }
              onClick={() => void applyR5()}
            >
              R5へ同期（バックアップ付き）
            </button>
          </div>
        </>
      )}
      {r5Status && <p className="status">{r5Status}</p>}

      <h3>バインドの本家 ⇔ R5 差分</h3>
      <p className="desc">
        {bindDiff
          ? `settings.cfg のバインドは、値が違うもの ${bindDiff.changed} 件／本家のみ ${bindDiff.onlyApex} 件／R5のみ ${bindDiff.onlyR5} 件です。`
          : "読み込み中、または設定フォルダが見つかりません。"}
        バインドの同期そのものは「R5」タブの設定同期に含まれています
        （settings.cfg が同期対象です）。
      </p>
      <div className="row">
        <button onClick={() => navigateToTab("r5")}>R5タブで設定同期を開く</button>
      </div>

      {needRestart && !steamRunning && (
        <div className="row">
          <span className="desc">適用のために Steam を終了しました。</span>
          <button
            onClick={async () => {
              setError("");
              try {
                await steamLaunch();
                setNeedRestart(false);
                setSteamRunning(true);
                setStatus("Steamを起動しました");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Steamを再起動
          </button>
        </div>
      )}

      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  syncApply,
  syncGetState,
  type SyncApplyResult,
  type SyncState,
} from "../lib/api";

function fmtTime(unix: number | null): string {
  if (unix === null) return "―";
  return new Date(unix * 1000).toLocaleString("ja-JP");
}

export default function R5Page() {
  const [state, setState] = useState<SyncState | null>(null);
  const [direction, setDirection] = useState("to_r5");
  const [result, setResult] = useState<SyncApplyResult | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setError("");
    try {
      setState(await syncGetState());
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const totalChanged =
    state?.files.reduce((n, f) => n + f.changed.length, 0) ?? 0;
  // バインドだけの差分件数（settings.cfg の差分のうち bind 行のみを数える）
  const settingsFile = state?.files.find((f) => f.id === "settings");
  const isBindKey = (key: string) =>
    key.startsWith("bind_US_standard") ||
    key.startsWith("bind_held_US_standard");
  const bindChanged =
    settingsFile?.changed.filter((d) => isBindKey(d.key)).length ?? 0;
  const bindOnlyApex =
    settingsFile?.only_apex.filter((k) => isBindKey(k.key)).length ?? 0;
  const bindOnlyR5 =
    settingsFile?.only_r5.filter((k) => isBindKey(k.key)).length ?? 0;
  const srcLabel = direction === "to_r5" ? "本家" : "R5";
  const dstLabel = direction === "to_r5" ? "R5" : "本家";

  const apply = async () => {
    if (!state) return;
    setError("");
    setStatus("");
    setResult(null);
    if (
      state.game_running &&
      !window.confirm(
        "r5apex.exe が起動中です。起動中に書き換えると、ゲーム終了時に上書きされる可能性があります。\n両方のゲームを閉じてから実行するのが安全です。それでも同期しますか？",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      let r: SyncApplyResult;
      try {
        r = await syncApply(direction, false);
      } catch (e) {
        const msg = String(e);
        if (!msg.includes("READONLY:")) throw e;
        const ok = window.confirm(
          `${msg.replace("READONLY: ", "")}\n読み取り専用を一時的に解除して書き込みますか？\n（書き込み後は読み取り専用を元の状態に戻します）`,
        );
        if (!ok) {
          setStatus("同期をキャンセルしました。");
          return;
        }
        r = await syncApply(direction, true);
      }
      setResult(r);
      setStatus(`同期が完了しました（合計 ${r.total_changed} キー）。`);
      await load();
    } catch (e) {
      setError(String(e).replace("READONLY: ", ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h2>R5（設定同期）</h2>
      <p className="desc">
        本家 Apex と R5Reloaded（fnf ビルド）の設定ファイル
        （settings.cfg / videoconfig.txt / profile.cfg）を同期します。
        アカウントが別でも、対象はローカル設定ファイルなので揃えられます。
      </p>
      <div className="placeholder">
        注意：
        <ul>
          <li>実行は <strong>本家・R5 の両方を閉じた状態</strong> で行ってください（起動中だと終了時にゲーム側が上書きします）。</li>
          <li>同期は <strong>両側に存在するキーの値だけ</strong> をコピーするキー単位マージです。世代差で片側にしかない設定は、追加も削除もされず「対象外」として数だけ表示します。</li>
          <li>書き込み先ファイルは事前に必ずバックアップします。読み取り専用の場合は確認のうえ一時解除し、書き込み後に元の状態へ戻します。</li>
        </ul>
      </div>

      {state && (
        <div className="current-box">
          本家: {state.apex_root}（{state.apex_found ? "あり" : "なし"}）
          {"\n"}R5　: {state.r5_root}（{state.r5_found ? "あり" : "なし"}）
        </div>
      )}
      {state?.game_running && (
        <p className="error">
          r5apex.exe が起動中です（本家・R5 共通のプロセス名のため区別はしません）。
          両方のゲームを閉じてから同期してください。
        </p>
      )}

      {state && (
        <>
          <h3>ファイル別の状態</h3>
          <table>
            <thead>
              <tr>
                <th>ファイル</th>
                <th>本家の更新日時</th>
                <th>R5 の更新日時</th>
                <th>値が違うキー</th>
                <th>片側のみ（対象外）</th>
              </tr>
            </thead>
            <tbody>
              {state.files.map((f) => (
                <tr key={f.id}>
                  <td>{f.label}</td>
                  <td>
                    {f.apex_exists ? fmtTime(f.apex_modified_unix) : "なし"}
                    {f.apex_readonly && <span className="badge">読み取り専用</span>}
                  </td>
                  <td>
                    {f.r5_exists ? fmtTime(f.r5_modified_unix) : "なし"}
                    {f.r5_readonly && <span className="badge">読み取り専用</span>}
                  </td>
                  <td>{f.changed.length} 件</td>
                  <td>
                    本家のみ {f.only_apex.length} 件 ／ R5のみ {f.only_r5.length} 件
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>バインド（settings.cfg）の差分</h3>
          <div className="current-box">
            値が違うバインド: {bindChanged} 件 ／ 本家のみのバインド:{" "}
            {bindOnlyApex} 件 ／ R5のみのバインド: {bindOnlyR5} 件
            {"\n"}バインドは settings.cfg の一部として、下の同期で一緒に揃います
            （片側のみのバインドはキー単位マージの対象外です）。
            値が違うバインドは下の「差分一覧」の settings.cfg に表示されます。
          </div>

          <h3>同期の方向</h3>
          <div className="row">
            <label className="desc">
              <input
                type="radio"
                name="sync-direction"
                checked={direction === "to_r5"}
                onChange={() => setDirection("to_r5")}
              />{" "}
              本家 → R5（本家の設定を R5 へ写す）
            </label>
            <label className="desc">
              <input
                type="radio"
                name="sync-direction"
                checked={direction === "to_apex"}
                onChange={() => setDirection("to_apex")}
              />{" "}
              R5 → 本家（R5 の設定を本家へ写す）
            </label>
          </div>

          <h3>
            差分一覧（{srcLabel} の値 → {dstLabel} の現在の値）
          </h3>
          {totalChanged === 0 && (
            <div className="placeholder">
              値が違うキーはありません（共通キーはすべて一致しています）。
            </div>
          )}
          {state.files
            .filter((f) => f.changed.length > 0)
            .map((f) => (
              <div key={f.id}>
                <h4>{f.label}</h4>
                <table>
                  <thead>
                    <tr>
                      <th>キー</th>
                      <th>{srcLabel} の値（コピー元）</th>
                      <th>{dstLabel} の現在の値（上書きされます）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.changed.map((d) => (
                      <tr key={d.key}>
                        <td>{d.key}</td>
                        <td>
                          {direction === "to_r5" ? d.apex_value : d.r5_value}
                        </td>
                        <td>
                          {direction === "to_r5" ? d.r5_value : d.apex_value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}

          {state.files
            .filter((f) => f.only_apex.length > 0 || f.only_r5.length > 0)
            .map((f) => (
              <details key={`only-${f.id}`}>
                <summary>
                  {f.label}：対象外のキー（片側のみ）― 本家のみ{" "}
                  {f.only_apex.length} 件 ／ R5のみ {f.only_r5.length} 件
                </summary>
                {f.only_apex.length > 0 && (
                  <>
                    <p className="desc">本家にのみ存在（同期されません）</p>
                    <table>
                      <tbody>
                        {f.only_apex.map((k) => (
                          <tr key={k.key}>
                            <td>{k.key}</td>
                            <td>{k.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
                {f.only_r5.length > 0 && (
                  <>
                    <p className="desc">R5 にのみ存在（同期されません）</p>
                    <table>
                      <tbody>
                        {f.only_r5.map((k) => (
                          <tr key={k.key}>
                            <td>{k.key}</td>
                            <td>{k.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </details>
            ))}

          <div className="row">
            <button
              className="primary"
              disabled={busy || totalChanged === 0}
              onClick={() => void apply()}
            >
              {srcLabel} → {dstLabel} へ同期する（{totalChanged} キー、
              バックアップ付き）
            </button>
            <button onClick={() => void load()}>再読み込み</button>
          </div>
        </>
      )}

      {result && (
        <div className="current-box">
          {result.files
            .map(
              (f) =>
                `${f.label}: ${f.message}` +
                (f.backup_path ? `\n　バックアップ: ${f.backup_path}` : ""),
            )
            .join("\n")}
        </div>
      )}
      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

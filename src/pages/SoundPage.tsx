import { useEffect, useState } from "react";
import {
  gvGetState,
  gvSetVolumes,
  type GameVolumeState,
} from "../lib/api";

const FILE_LABEL: Record<string, string> = {
  videoconfig: "videoconfig.txt",
  profile: "profile.cfg",
  settings: "settings.cfg",
};

export default function SoundPage() {
  const [target, setTarget] = useState("apex");
  const [state, setState] = useState<GameVolumeState | null>(null);
  const [pct, setPct] = useState<Record<string, number>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const applyState = (s: GameVolumeState) => {
    setState(s);
    const init: Record<string, number> = {};
    for (const e of s.entries) {
      if (e.value !== null) init[e.key] = Math.round(e.value * 100);
    }
    setPct(init);
  };

  const load = async (t: string) => {
    setError("");
    try {
      applyState(await gvGetState(t));
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void load(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const visible = state?.entries.filter((e) => e.value !== null) ?? [];

  const save = async () => {
    if (!state) return;
    setError("");
    setStatus("");
    if (
      state.game_running &&
      !window.confirm(
        "Apex / R5 が起動中です。起動中に書き換えると、ゲーム終了時に上書きされて消える可能性があります。\nそれでも保存しますか？",
      )
    ) {
      return;
    }
    const values: Record<string, number> = {};
    for (const e of visible) {
      values[e.key] = (pct[e.key] ?? 0) / 100;
    }
    try {
      let result;
      try {
        result = await gvSetVolumes(target, values, false);
      } catch (e) {
        const msg = String(e);
        if (!msg.includes("READONLY:")) throw e;
        const ok = window.confirm(
          "対象ファイルが読み取り専用になっています。\n読み取り専用を一時的に解除して書き込みますか？\n（書き込み後は読み取り専用を元の状態に戻すので、コンフィグ保護は崩れません）",
        );
        if (!ok) {
          setStatus("保存をキャンセルしました。");
          return;
        }
        result = await gvSetVolumes(target, values, true);
      }
      applyState(result.state);
      const parts: string[] = [];
      parts.push(
        result.changed_keys.length > 0
          ? `${result.changed_keys.length} 件の音量を保存しました（${result.changed_keys.join(", ")}）。`
          : "変更はありませんでした。",
      );
      if (result.backups.length > 0) {
        parts.push(`バックアップ: ${result.backups.join(" ／ ")}`);
      }
      if (result.skipped_keys.length > 0) {
        parts.push(
          `ファイル内にキーが無かったため対象外: ${result.skipped_keys.join(", ")}`,
        );
      }
      setStatus(parts.join("\n"));
    } catch (e) {
      setError(String(e).replace("READONLY: ", ""));
    }
  };

  return (
    <div className="page">
      <h2>サウンド（ゲーム内音量）</h2>
      <p className="desc">
        Apex のゲーム内音量を、設定ファイル（videoconfig.txt / profile.cfg /
        settings.cfg）から直接書き換えます。マスターボリュームは videoconfig.txt
        の setting.sound_volume に保存されているため、一覧の先頭に表示します。
        コンフィグ保護のためにファイルを読み取り専用にしていると、ゲーム内で
        変えた音量は次回起動時にリセットされてしまいますが、ファイル側の値を
        書き換えれば保護したまま音量だけ変えられます。
      </p>
      <div className="placeholder">
        注意：
        <ul>
          <li>変更は <strong>ゲームを閉じた状態</strong> で行ってください（起動中だと終了時にゲーム側が上書きする可能性があります）。</li>
          <li>読み取り専用のファイルは、確認のうえ一時的に解除して書き込み、<strong>保存後に読み取り専用を元の状態に戻します</strong>（コンフィグ保護は崩れません）。</li>
          <li>書き込み前には必ずバックアップを作成します。</li>
          <li>ファイル内に存在しないキーは表示されません（追加もされません）。</li>
        </ul>
      </div>

      <div className="row">
        <label className="desc">
          <input
            type="radio"
            name="gv-target"
            checked={target === "apex"}
            onChange={() => setTarget("apex")}
          />{" "}
          本家 Apex
        </label>
        <label className="desc">
          <input
            type="radio"
            name="gv-target"
            checked={target === "r5"}
            onChange={() => setTarget("r5")}
          />{" "}
          R5（Apex_fnf）
        </label>
        <button onClick={() => void load(target)}>再読み込み</button>
      </div>

      {state && (
        <div className="current-box">
          videoconfig.txt: {state.videoconfig_path}
          {"\n"}　状態: {state.videoconfig_exists ? "あり" : "なし"} ／ 読み取り専用:{" "}
          {state.videoconfig_readonly ? "ON" : "OFF"}
          {"\n"}profile.cfg: {state.profile_path}
          {"\n"}　状態: {state.profile_exists ? "あり" : "なし"} ／ 読み取り専用:{" "}
          {state.profile_readonly ? "ON" : "OFF"}
          {"\n"}settings.cfg: {state.settings_path}
          {"\n"}　状態: {state.settings_exists ? "あり" : "なし"} ／ 読み取り専用:{" "}
          {state.settings_readonly ? "ON" : "OFF"}
        </div>
      )}
      {state?.game_running && (
        <p className="error">
          Apex / R5 が起動中です。閉じてから変更してください（起動中の書き換えは
          ゲーム終了時に上書きされる可能性があります）。
        </p>
      )}

      {state && visible.length === 0 && (
        <div className="placeholder">
          編集できる音量キーが見つかりませんでした。対象のゲームを一度起動すると
          設定ファイルとキーが作成されます。
        </div>
      )}

      {visible.map((e) => (
        <div className="slider-block" key={e.key}>
          <label>
            {e.label}: <strong>{pct[e.key] ?? 0}</strong> %
            <span className="badge">
              {FILE_LABEL[e.file] ?? e.file} ／ {e.key}
            </span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={pct[e.key] ?? 0}
            onChange={(ev) =>
              setPct((prev) => ({ ...prev, [e.key]: Number(ev.target.value) }))
            }
          />
        </div>
      ))}

      {state && visible.length > 0 && (
        <div className="row">
          <button className="primary" onClick={() => void save()}>
            ファイルへ保存（バックアップ付き）
          </button>
        </div>
      )}

      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

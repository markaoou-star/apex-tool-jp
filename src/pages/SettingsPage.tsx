import { useEffect, useState } from "react";
import {
  vcApplySettings,
  vcBackup,
  vcRead,
  vcSetReadonly,
  type VideoConfigInfo,
} from "../lib/api";
import { navigateToSources } from "../lib/nav";

// research/videoconfig-keys.md の項目表に基づくメタ情報。
// キーは videoconfig.txt 内の表記（"setting." 付き）。
interface KeyMeta {
  key: string;
  label: string;
  desc: string;
  risk: string;
  recommended?: string;
  editable: boolean;
  lockReason?: string;
}

const KEY_METAS: KeyMeta[] = [
  {
    key: "setting.particle_cpu_level",
    label: "パーティクル詳細（CPU）",
    desc: "CPU側パーティクル（エフェクト）処理の詳細度。0で最小化しCPU負荷を下げます。",
    risk: "低リスク。エフェクトの見た目が簡素になるだけです。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.cl_particle_fallback_base",
    label: "パーティクル フォールバック基準",
    desc: "パーティクル表示数のフォールバック基準値。小さいほどエフェクトが間引かれます。",
    risk: "出典により推奨値が大きく割れています（3 / 9 / -1 等）。下げすぎると必要なエフェクト（グレ・戦術等）まで見えにくくなる可能性があります。",
    recommended: "3",
    editable: true,
  },
  {
    key: "setting.cl_particle_fallback_multiplier",
    label: "パーティクル フォールバック倍率",
    desc: "パーティクル量を絞る倍率版のパラメータです。",
    risk: "出典により推奨値が割れています（2 / 9 / -1 等）。基準値と同じ注意が必要です。",
    recommended: "2",
    editable: true,
  },
  {
    key: "setting.cl_ragdoll_maxcount",
    label: "ラグドール最大数",
    desc: "物理演算で倒れる死体（ラグドール）の最大数。0で死体を即消去し、CPU負荷と視覚的ノイズを減らします。",
    risk: "低リスク。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.cl_ragdoll_self_collision",
    label: "ラグドール自己衝突",
    desc: "ラグドール同士の衝突判定。0で無効化し負荷を軽減します。",
    risk: "低リスク。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.cl_gib_allow",
    label: "肉片（gib）表現",
    desc: "死体から飛散する肉片表現の許可。0で無効化します。",
    risk: "低リスク。表現が地味になるだけです。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.shadow_enable",
    label: "影 全体",
    desc: "影全体の有効/無効。0で影を完全に切り、FPS向上幅が大きい項目とされます。",
    risk: "影が消えると敵の影での察知ができなくなります（暗所の視認性は上がるという評価も）。競技系では0が主流です。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.shadow_depth_dimen_min",
    label: "影深度マップ最小寸法",
    desc: "影深度マップの最小寸法。影系の補助パラメータです。",
    risk: "shadow_enable が 0 の場合は実質無関係とみられます（未確認）。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.shadow_depth_upres_factor_max",
    label: "影深度マップ高解像度化係数上限",
    desc: "影深度マップの高解像度化係数の上限です。",
    risk: "shadow_enable が 0 の場合は実質無関係とみられます（未確認）。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.shadow_maxdynamic",
    label: "動的シャドウ最大数",
    desc: "動的シャドウの最大数です。",
    risk: "shadow系とセットで扱うのが通例です。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.csm_enabled",
    label: "カスケードシャドウマップ（CSM）",
    desc: "遠景までの影（CSM）の有効/無効。0で無効化します。",
    risk: "shadow系とセットで切るのが通例です。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.csm_coverage",
    label: "CSM カバー範囲",
    desc: "CSMのカバー範囲です。",
    risk: "単体変更の意味は薄いとされます（未確認）。",
    editable: true,
  },
  {
    key: "setting.csm_cascade_res",
    label: "CSM カスケード解像度",
    desc: "CSMカスケードの解像度です。",
    risk: "出典で推奨値が相違します（0 / 64 / 512）。単体変更の意味は薄いとされます。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.ssao_enabled",
    label: "SSAO（隅の陰影）",
    desc: "画面空間アンビエントオクルージョン。0で無効化しGPU負荷を軽減します。※ガイド等で言われる ssao_quality というキーは実在せず、正しくは ssao_enabled です。",
    risk: "低リスク。立体感はやや減ります。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.ssao_downsample",
    label: "SSAO ダウンサンプル率",
    desc: "SSAOのダウンサンプル率。大きいほど粗く軽くなります。",
    risk: "ssao_enabled が 0 なら実質無関係です（未確認）。",
    recommended: "3",
    editable: true,
  },
  {
    key: "setting.volumetric_lighting",
    label: "体積照明（ゴッドレイ）",
    desc: "光の筋・ゴッドレイ等の体積照明。0で無効化します。",
    risk: "低リスク。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.mat_picmip",
    label: "テクスチャ解像度の下げ幅",
    desc: "大きいほどテクスチャが粗く軽くなります（0 = 最高品質側）。",
    risk: "上げすぎると視認性が落ちます。競技でも1〜2程度までが無難とされます。",
    recommended: "1",
    editable: true,
  },
  {
    key: "setting.r_lod_switch_scale",
    label: "LOD 切替距離の倍率",
    desc: "モデルが低ポリゴン版へ切り替わる距離の倍率。小さいほど手前から低品質モデルになります。",
    risk: "下げすぎると敵モデル等の見た目が早く粗くなります。0.6未満が効くかどうか自体が未確認です。",
    recommended: "0.6",
    editable: true,
  },
  {
    key: "setting.r_decals",
    label: "デカール（弾痕・焦げ跡）",
    desc: "弾痕・焦げ跡等のデカール描画。0で無効化します。",
    risk: "低リスク。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.r_createmodeldecals",
    label: "モデル上デカールの生成",
    desc: "モデル上に付くデカール（着弾痕等）の生成。0で無効化します。",
    risk: "低リスク。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.mat_mip_linear",
    label: "ミップマップ フィルタ方式",
    desc: "ミップマップのフィルタ方式です。",
    risk: "低リスク（詳細は未確認）。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.dvs_enable",
    label: "動的解像度スケーリング（DVS）",
    desc: "動的解像度スケーリングの有効/無効です。",
    risk: "解像度が変動すると視認性が不安定になるため、0固定が通例です。",
    recommended: "0",
    editable: true,
  },
  {
    key: "setting.dvs_supersample_enable",
    label: "DVS スーパーサンプル",
    desc: "DVSのスーパーサンプルです。",
    risk: "dvs_enable とセットで扱うのが通例です。",
    recommended: "0",
    editable: true,
  },
  // ---- ここから表示のみ（ロック） ----
  {
    key: "setting.stream_memory",
    label: "テクスチャストリーミング予算",
    desc: "テクスチャストリーミング予算（VRAM割り当て）。ゲーム内「テクスチャストリーミング割り当て」に対応します。",
    risk: "値の単位・解釈が出典で大きく割れており、誤るとテクスチャ読み込み不全やスタッターの原因になります。",
    editable: false,
    lockReason:
      "触らない項目：単位解釈が情報源で一致せず、既存の NIS＋テクスチャ割り当て構成を壊す恐れがあるため表示のみです。変更はゲーム内設定から行ってください。",
  },
  {
    key: "setting.defaultres",
    label: "起動時解像度（幅）",
    desc: "起動時解像度の幅です。",
    risk: "実解像度と食い違うと表示が崩れます。NIS等のスケーリング構成とも競合します。",
    editable: false,
    lockReason: "触らない項目：解像度系は一致確認のみとし、表示のみです。",
  },
  {
    key: "setting.defaultresheight",
    label: "起動時解像度（高さ）",
    desc: "起動時解像度の高さです。",
    risk: "実解像度と食い違うと表示が崩れます。NIS等のスケーリング構成とも競合します。",
    editable: false,
    lockReason: "触らない項目：解像度系は一致確認のみとし、表示のみです。",
  },
  {
    key: "setting.gamma",
    label: "ガンマ（明るさ）",
    desc: "videoconfig 側のガンマ値です。",
    risk: "明るさに触る項目です。",
    editable: false,
    lockReason:
      "変更対象外：明るさ・色調の調整は「色調」タブで扱うため、ここでは表示のみです。",
  },
  {
    key: "setting.fadeDistScale",
    label: "フェード距離倍率",
    desc: "オブジェクトのフェード距離倍率です。",
    risk: "触らないのが通例とされます。",
    editable: false,
    lockReason: "触らない項目：各ガイドで現状維持が通例のため表示のみです。",
  },
  {
    key: "setting.configversion",
    label: "設定ファイル バージョン",
    desc: "設定ファイルのバージョン管理値です。",
    risk: "ゲーム側の互換管理用です。",
    editable: false,
    lockReason: "触らない項目：ゲーム側の互換管理用のため表示のみです。",
  },
];

const META_KEYS = new Set(KEY_METAS.map((m) => m.key));

export default function SettingsPage() {
  const [info, setInfo] = useState<VideoConfigInfo | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [makeReadonly, setMakeReadonly] = useState(true);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setError("");
    try {
      const v = await vcRead();
      setInfo(v);
      const init: Record<string, string> = {};
      for (const m of KEY_METAS) {
        if (m.editable) init[m.key] = v.settings[m.key] ?? "";
      }
      setEdits(init);
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const applyChanges = async () => {
    if (!info) return;
    const patch: Record<string, string> = {};
    for (const m of KEY_METAS) {
      if (!m.editable) continue;
      const v = (edits[m.key] ?? "").trim();
      if (v !== "" && v !== (info.settings[m.key] ?? "")) {
        patch[m.key] = v;
      }
    }
    if (Object.keys(patch).length === 0) {
      setError("変更された項目がありません。");
      return;
    }
    setError("");
    setStatus("");
    try {
      const v = await vcApplySettings(patch, makeReadonly);
      setInfo(v);
      const init: Record<string, string> = {};
      for (const m of KEY_METAS) {
        if (m.editable) init[m.key] = v.settings[m.key] ?? "";
      }
      setEdits(init);
      setStatus(
        `適用しました（${Object.keys(patch).length}項目）。書き込み前にバックアップを作成済みです。`,
      );
    } catch (e) {
      setError(String(e));
    }
  };

  const otherKeys = info
    ? Object.keys(info.settings).filter((k) => !META_KEYS.has(k))
    : [];

  return (
    <div className="page">
      <h2>設定（videoconfig）</h2>
      <p className="desc">
        Apex の videoconfig.txt を編集します。書き込み前には必ずバックアップを作成します。
        編集後は読み取り専用にしないと、ゲーム起動時に上書きされて戻る場合があります（その間はゲーム内の映像設定変更が保存されなくなります）。
      </p>

      {info && (
        <div className="current-box">
          対象ファイル: {info.path}
          {"\n"}状態: {info.exists ? "あり" : "なし"} ／ 読み取り専用:{" "}
          {info.readonly ? "ON" : "OFF"}
        </div>
      )}
      {info && !info.exists && (
        <div className="placeholder">
          videoconfig.txt が見つかりません。Apex を一度起動すると作成されます。
        </div>
      )}

      {info?.exists && (
        <>
          <div className="row">
            <button
              onClick={async () => {
                setError("");
                setStatus("");
                try {
                  await vcSetReadonly(!info.readonly);
                  setStatus(
                    `読み取り専用を ${!info.readonly ? "ON" : "OFF"} にしました。`,
                  );
                  await load();
                } catch (e) {
                  setError(String(e));
                }
              }}
            >
              読み取り専用を{info.readonly ? "解除" : "付ける"}
            </button>
            <button
              onClick={async () => {
                setError("");
                setStatus("");
                try {
                  const p = await vcBackup();
                  setStatus(`バックアップを作成しました: ${p}`);
                } catch (e) {
                  setError(String(e));
                }
              }}
            >
              今すぐバックアップ
            </button>
            <button onClick={() => void load()}>再読み込み</button>
          </div>

          <h3>編集できる項目</h3>
          {KEY_METAS.filter((m) => m.editable).map((m) => (
            <div className="vc-item" key={m.key}>
              <div className="vc-head">
                <strong>{m.label}</strong>
                <span className="vc-key">{m.key}</span>
                <span className="spacer" />
                <span className="desc">
                  現在値: {info.settings[m.key] ?? "（未設定）"}
                </span>
              </div>
              <p className="desc">{m.desc}</p>
              <p className="desc">注意: {m.risk}</p>
              <div className="row">
                <input
                  type="text"
                  inputMode="decimal"
                  className="vc-input"
                  value={edits[m.key] ?? ""}
                  placeholder={info.settings[m.key] ?? "値を入力"}
                  onChange={(e) =>
                    setEdits((prev) => ({ ...prev, [m.key]: e.target.value }))
                  }
                />
                {m.recommended !== undefined && (
                  <button
                    onClick={() =>
                      setEdits((prev) => ({
                        ...prev,
                        [m.key]: m.recommended as string,
                      }))
                    }
                  >
                    推奨値 {m.recommended} をセット
                  </button>
                )}
                {m.recommended !== undefined && (
                  <button
                    className="link-button"
                    onClick={() =>
                      navigateToSources(`vc-${m.key.replace("setting.", "")}`)
                    }
                  >
                    出典を見る
                  </button>
                )}
              </div>
            </div>
          ))}

          <h3>表示のみの項目（ロック）</h3>
          {KEY_METAS.filter((m) => !m.editable).map((m) => (
            <div className="vc-item locked" key={m.key}>
              <div className="vc-head">
                <strong>{m.label}</strong>
                <span className="vc-key">{m.key}</span>
                <span className="spacer" />
                <span className="desc">
                  現在値: {info.settings[m.key] ?? "（未設定）"}
                </span>
              </div>
              <p className="desc">{m.desc}</p>
              <p className="desc">ロック理由: {m.lockReason}</p>
            </div>
          ))}

          {otherKeys.length > 0 && (
            <>
              <h3>その他の項目（表示のみ）</h3>
              <table>
                <tbody>
                  {otherKeys.map((k) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{info.settings[k]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <div className="row apply-bar">
            <label className="desc">
              <input
                type="checkbox"
                checked={makeReadonly}
                onChange={(e) => setMakeReadonly(e.target.checked)}
              />{" "}
              適用後に読み取り専用にする（ゲーム側の上書き防止・推奨）
            </label>
            <button className="primary" onClick={() => void applyChanges()}>
              変更を適用（バックアップ付き）
            </button>
          </div>
        </>
      )}

      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

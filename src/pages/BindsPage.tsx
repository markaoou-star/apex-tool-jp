import { useEffect, useRef, useState } from "react";
import {
  bindsBackup,
  bindsGetState,
  bindsRemoveBind,
  bindsSetBind,
  bindsSetReadonly,
  type BindEntry,
  type BindsState,
} from "../lib/api";
import {
  BIND_COMMANDS,
  BIND_GROUPS,
  BIND_KEYS_MOUSE,
  BIND_KEYS_PAD,
} from "../data/binds_catalog";
import {
  keyboardEventToCfgKey,
  mouseButtonToCfgKey,
  wheelDirectionToCfgKey,
} from "../lib/keyCapture";

const CATALOG_BY_LOWER = new Map(
  BIND_COMMANDS.map((c) => [c.command.toLowerCase(), c.command]),
);

/** コマンド文字列を "; " 区切りの配列にする */
function splitCommands(text: string): string[] {
  return text
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** 手打ち文字列からカタログ一致分（正規表記）を抽出する */
function catalogSelection(text: string): string[] {
  return splitCommands(text)
    .map((c) => CATALOG_BY_LOWER.get(c.toLowerCase()))
    .filter((c): c is string => c !== undefined);
}

interface Preset {
  name: string;
  desc: string;
  /** 表示グループ（「基本」「キャラコン」など） */
  group: string;
  /** キーが固定のバインド（「適用」でそのまま書き込む） */
  binds?: { kind: string; key: string; commands: string }[];
  /** キーをユーザーが選ぶバインド（編集エリアへ読み込んでから適用する） */
  selectable?: { kind: string; commands: string };
}

const PRESETS: Preset[] = [
  {
    name: "Shiftにスプリント＋歩き",
    desc: "Apex Movement Wiki 掲載の例です。オートスプリント使用時に、Shift で歩きに切り替えてスプリント中の射撃遅延を回避する用途で紹介されています。",
    group: "基本",
    binds: [{ kind: "standard", key: "LSHIFT", commands: "+speed; +walk" }],
  },
  {
    name: "Fキー：タップと長押しの使い分け",
    desc: "押した時（bind_US_standard）と長押し（bind_held_US_standard）を同じキーに分けて割り当てる例です。タップ側に通常インタラクト、長押し側に長押しインタラクトを置きます。",
    group: "基本",
    binds: [
      { kind: "standard", key: "F", commands: "+use" },
      { kind: "held", key: "F", commands: "+use_long" },
    ],
  },
  {
    name: "スーパーグライド（1キー）",
    desc: "スプリントでマントルし、最後の0.15秒で押します。ジャンプ→1フレーム後しゃがみの順で入力を送ります（Apex Movement Wiki 準拠。ゲーム設定のスプリント制御は「押す」が前提です）。",
    group: "キャラコン",
    selectable: { kind: "standard", commands: "+jump; +duck" },
  },
  {
    name: "ジップライン・スーパージャンプ",
    desc: "ジップに掴まるタイミングで押します（インタラクト＋離脱ジャンプ）。コヨーテタイム中の2回目のジャンプは、ホイールのジャンプで足してください（Apex Movement Wiki 準拠）。",
    group: "キャラコン",
    selectable: { kind: "standard", commands: "+use; +jump" },
  },
  {
    name: "タップストレイフ／バニーホップ（ホイール上）",
    desc: "ホイール上に前進＋ジャンプを送ります。タップストレイフのラーチ入力とバニーホップに使います。",
    group: "キャラコン",
    binds: [
      { kind: "standard", key: "MWHEELUP", commands: "+forward; +jump" },
    ],
  },
  {
    name: "バニーホップ（ホイール下）",
    desc: "ホイール下にジャンプ＋前進を送ります。バニーホップの連続入力に使います。",
    group: "キャラコン",
    binds: [
      { kind: "standard", key: "MWHEELDOWN", commands: "+jump; +forward" },
    ],
  },
  {
    name: "Wで前進＋スプリント",
    desc: "W を押している間だけ前進＋スプリントします。常時スプリントOFFでも W で走れるようになります。",
    group: "キャラコン",
    binds: [{ kind: "standard", key: "w", commands: "+forward; +speed" }],
  },
];

/** プリセットの表示グループ（定義順） */
const PRESET_GROUPS: string[] = [...new Set(PRESETS.map((p) => p.group))];

export default function BindsPage() {
  const [state, setState] = useState<BindsState | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  // エディタ
  const [editingLine, setEditingLine] = useState<number | null>(null);
  const [kind, setKind] = useState("standard");
  const [keyName, setKeyName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [manualText, setManualText] = useState("");
  const [makeReadonly, setMakeReadonly] = useState(false);

  // 「押して選択」モード（最初に押した物理キー／マウスボタンを取り込む）
  const [capturing, setCapturing] = useState(false);
  const [captureNote, setCaptureNote] = useState("");

  // 編集エリアへのスクロール／フォーカス用
  const editorRef = useRef<HTMLDivElement>(null);
  const keyInputRef = useRef<HTMLInputElement>(null);

  // キー側チップのグループ開閉（セッション内のみ保持）
  const [keyGroupOpen, setKeyGroupOpen] = useState({ mnk: true, pad: true });
  // コマンド側カタログのグループ開閉（未設定グループは開いた状態）
  const [cmdGroupOpen, setCmdGroupOpen] = useState<Record<string, boolean>>(
    {},
  );

  useEffect(() => {
    if (!capturing) return;

    const finish = (name: string) => {
      setKeyName(name);
      setCaptureNote(`「${name}」を選択しました。`);
      setCapturing(false);
    };
    const notFound = (what: string) => {
      setCaptureNote(
        `${what} は対応表に無いため自動選択できません。キー欄へ手入力するか、別のキーを押してください。`,
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const name = keyboardEventToCfgKey(e);
      if (name) finish(name);
      else notFound(`キー「${e.key}」`);
    };
    const onMouseDown = (e: MouseEvent) => {
      // キャンセルボタン自身の押下はキャプチャしない（クリックを通す）
      if ((e.target as HTMLElement | null)?.closest?.("[data-capture-cancel]")) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const name = mouseButtonToCfgKey(e.button);
      if (name) finish(name);
      else notFound("このマウスボタン");
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const name = wheelDirectionToCfgKey(e.deltaY);
      if (name) finish(name);
    };
    const onContextMenu = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: false });
    window.addEventListener("contextmenu", onContextMenu, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("wheel", onWheel, true);
      window.removeEventListener("contextmenu", onContextMenu, true);
    };
  }, [capturing]);

  const load = async () => {
    setError("");
    try {
      const s = await bindsGetState();
      setState(s);
      setMakeReadonly(s.readonly);
    } catch (e) {
      setError(String(e));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  /** READONLY エラー時は確認ダイアログを出し、force=true で再試行する */
  const withReadonlyRetry = async <T,>(
    fn: (force: boolean) => Promise<T>,
  ): Promise<T> => {
    try {
      return await fn(false);
    } catch (e) {
      const msg = String(e);
      if (msg.includes("READONLY:")) {
        const ok = window.confirm(
          "settings.cfg が読み取り専用になっています。\n読み取り専用を解除して書き込みますか？\n（書き込み後の読み取り専用は、下のチェックボックスの設定に従います）",
        );
        if (ok) return await fn(true);
        throw new Error("書き込みをキャンセルしました。");
      }
      throw e;
    }
  };

  const startEdit = (entry: BindEntry) => {
    setEditingLine(entry.line_index);
    setKind(entry.kind);
    setKeyName(entry.key);
    setManualText(entry.commands);
    setSelected(catalogSelection(entry.commands));
    setStatus("");
    setError("");
    // 一覧の下の方からでも、編集エリアまでスクロールして戻り、
    // キー入力欄へフォーカスを移してそのまま編集を続けられるようにする
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      keyInputRef.current?.focus();
      keyInputRef.current?.select();
    });
  };

  const resetEditor = () => {
    setEditingLine(null);
    setKind("standard");
    setKeyName("");
    setSelected([]);
    setManualText("");
    setCapturing(false);
    setCaptureNote("");
  };

  const toggleCatalog = (command: string, checked: boolean) => {
    const next = checked
      ? [...selected, command]
      : selected.filter((c) => c !== command);
    setSelected(next);
    // カタログ外コマンド（手打ち分）は末尾に保持する
    const extras = splitCommands(manualText).filter(
      (c) => !CATALOG_BY_LOWER.has(c.toLowerCase()),
    );
    setManualText([...next, ...extras].join("; "));
  };

  const onManualChange = (text: string) => {
    setManualText(text);
    setSelected(catalogSelection(text));
  };

  const save = async () => {
    setError("");
    setStatus("");
    if (keyName.trim() === "") {
      setError("キーを入力してください。");
      return;
    }
    if (manualText.trim() === "") {
      setError("コマンドを選ぶか、手打ち欄に入力してください。");
      return;
    }
    try {
      const [next] = await withReadonlyRetry((force) =>
        bindsSetBind({
          kind,
          key: keyName.trim(),
          commands: manualText.trim(),
          lineIndex: editingLine,
          makeReadonly,
          force,
        }),
      );
      setState(next);
      setMakeReadonly(next.readonly);
      setStatus(
        `保存しました: ${kind === "held" ? "長押し" : "押した時"} ／ ${keyName.trim()} → ${manualText.trim()}（書き込み前にバックアップを作成済みです）`,
      );
      resetEditor();
    } catch (e) {
      setError(String(e).replace("READONLY: ", ""));
    }
  };

  /** キーを選ぶプリセット：コマンドを編集エリアへ読み込み、キー選択へ誘導する。
   *  書き込み自体は通常の「バインドを追加」ボタン（既存の保存経路）で行う。 */
  const loadSelectablePreset = (preset: Preset) => {
    if (!preset.selectable) return;
    setEditingLine(null);
    setKind(preset.selectable.kind);
    setKeyName("");
    setManualText(preset.selectable.commands);
    setSelected(catalogSelection(preset.selectable.commands));
    setStatus(
      `プリセット「${preset.name}」を編集エリアに読み込みました。キーを選んで（チップ／「押して選択」／手入力）から「バインドを追加」を押してください。`,
    );
    setError("");
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      keyInputRef.current?.focus();
    });
  };

  const remove = async (entry: BindEntry) => {
    if (
      !window.confirm(
        `このバインドを削除しますか？\n${entry.kind === "held" ? "長押し" : "押した時"} ／ ${entry.key} → ${entry.commands}`,
      )
    ) {
      return;
    }
    setError("");
    setStatus("");
    try {
      const [next] = await withReadonlyRetry((force) =>
        bindsRemoveBind(entry.line_index, makeReadonly, force),
      );
      setState(next);
      setMakeReadonly(next.readonly);
      setStatus("バインドを削除しました（書き込み前にバックアップを作成済みです）。");
      if (editingLine === entry.line_index) resetEditor();
    } catch (e) {
      setError(String(e).replace("READONLY: ", ""));
    }
  };

  const applyPreset = async (preset: Preset) => {
    const binds = preset.binds ?? [];
    if (
      !window.confirm(
        `プリセット「${preset.name}」を適用しますか？\n${binds
          .map(
            (b) =>
              `${b.kind === "held" ? "長押し" : "押した時"} ／ ${b.key} → ${b.commands}`,
          )
          .join("\n")}\n（同じ種別・キーの既存バインドがある場合は上書きされます）`,
      )
    ) {
      return;
    }
    setError("");
    setStatus("");
    try {
      let last: BindsState | null = null;
      for (const b of binds) {
        const [next] = await withReadonlyRetry((force) =>
          bindsSetBind({ ...b, makeReadonly, force }),
        );
        last = next;
      }
      if (last) {
        setState(last);
        setMakeReadonly(last.readonly);
      }
      setStatus(`プリセット「${preset.name}」を適用しました。`);
    } catch (e) {
      setError(String(e).replace("READONLY: ", ""));
    }
  };

  return (
    <div className="page">
      <h2>バインド編集（settings.cfg）</h2>
      <p className="desc">
        Apex の settings.cfg にあるキー割り当てを編集します。1つのキーに複数の動作を
        「+speed; +walk」のように複合で割り当てることができます。書き込み前には必ず
        バックアップを作成します。
      </p>
      <div className="placeholder">
        注意：
        <ul>
          <li>編集は <strong>Apex を閉じた状態</strong> で行ってください（起動中だと終了時にゲーム側が上書きします）。</li>
          <li>読み取り専用にするとゲーム側の上書きを防げますが、その間は<strong>ゲーム内で変更したキー設定などが保存されなくなります</strong>。</li>
          <li>適用後は<strong>射撃場で必ず動作を確認</strong>してください。</li>
          <li>カタログに無いコマンド（裏取りできていないもの）は手打ち欄から自由に入力できます。</li>
        </ul>
      </div>

      {state && (
        <div className="current-box">
          対象ファイル: {state.path}
          {"\n"}状態: {state.exists ? "あり" : "なし"} ／ 読み取り専用:{" "}
          {state.readonly ? "ON" : "OFF"} ／ バインド数: {state.binds.length}
        </div>
      )}
      {state && !state.exists && (
        <div className="placeholder">
          settings.cfg が見つかりません。Apex を一度起動すると作成されます。
        </div>
      )}

      {state?.exists && (
        <>
          <div className="row">
            <button
              onClick={async () => {
                setError("");
                setStatus("");
                try {
                  await bindsSetReadonly(!state.readonly);
                  setStatus(
                    `読み取り専用を ${!state.readonly ? "ON" : "OFF"} にしました。`,
                  );
                  await load();
                } catch (e) {
                  setError(String(e));
                }
              }}
            >
              読み取り専用を{state.readonly ? "解除" : "付ける"}
            </button>
            <button
              onClick={async () => {
                setError("");
                setStatus("");
                try {
                  const p = await bindsBackup();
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

          <h3>プリセット</h3>
          {PRESET_GROUPS.map((g) => (
            <div key={g}>
              <h4 className="preset-group-title">{g}</h4>
              <div className="preset-list">
                {PRESETS.filter((p) => p.group === g).map((p) => (
                  <div className="preset-item" key={p.name}>
                    <div className="preset-head">
                      <strong>{p.name}</strong>
                      <span className="spacer" />
                      {p.selectable ? (
                        <button onClick={() => loadSelectablePreset(p)}>
                          キーを選んで読み込む
                        </button>
                      ) : (
                        <button onClick={() => void applyPreset(p)}>適用</button>
                      )}
                    </div>
                    <p className="desc">{p.desc}</p>
                    {(p.binds ?? []).map((b) => (
                      <p className="preset-options" key={`${b.kind}-${b.key}`}>
                        {b.kind === "held" ? "長押し" : "押した時"} ／ {b.key} →{" "}
                        {b.commands}
                      </p>
                    ))}
                    {p.selectable && (
                      <p className="preset-options">
                        {p.selectable.kind === "held" ? "長押し" : "押した時"} ／
                        （キーを選択） → {p.selectable.commands}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          <h3>{editingLine !== null ? "バインドを編集" : "バインドを追加"}</h3>
          <div className="vc-item" ref={editorRef}>
            <div className="row">
              <label className="desc">
                種別:{" "}
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                >
                  <option value="standard">押した時（bind_US_standard）</option>
                  <option value="held">長押し（bind_held_US_standard）</option>
                </select>
              </label>
              <label className="desc">
                キー:{" "}
                <input
                  type="text"
                  className="vc-input"
                  ref={keyInputRef}
                  value={keyName}
                  placeholder="例: LSHIFT / MOUSE5 / F"
                  onChange={(e) => setKeyName(e.target.value)}
                />
              </label>
              <button
                onClick={() => {
                  setCaptureNote("");
                  setCapturing(true);
                }}
                disabled={capturing}
              >
                押して選択
              </button>
              {editingLine !== null && (
                <button onClick={resetEditor}>編集をやめる</button>
              )}
            </div>
            {capturing && (
              <div className="capture-box">
                <p>
                  <strong>入力待ち中…</strong>{" "}
                  キーボードのキーかマウスボタンを押してください。最初に押したものがキーとして選択されます（ホイールの上下も判定します）。
                </p>
                {captureNote && <p className="error">{captureNote}</p>}
                <button
                  data-capture-cancel
                  onClick={() => {
                    setCapturing(false);
                    setCaptureNote("");
                  }}
                >
                  キャンセル
                </button>
              </div>
            )}
            {!capturing && captureNote && <p className="status">{captureNote}</p>}
            <p className="desc">
              キーはグループごとに開閉できます。チップを選ぶとキー欄へそのまま入ります：
            </p>
            <div className="key-group">
              <button
                className="group-toggle"
                onClick={() =>
                  setKeyGroupOpen((s) => ({ ...s, mnk: !s.mnk }))
                }
              >
                {keyGroupOpen.mnk ? "▼" : "▶"} MnK（マウス）
              </button>
              {keyGroupOpen.mnk && (
                <div className="row">
                  {BIND_KEYS_MOUSE.map((k) => (
                    <button
                      key={k.key}
                      onClick={() => setKeyName(k.key)}
                      title={k.key}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="key-group">
              <button
                className="group-toggle"
                onClick={() =>
                  setKeyGroupOpen((s) => ({ ...s, pad: !s.pad }))
                }
              >
                {keyGroupOpen.pad ? "▼" : "▶"} PAD（コントローラー）
              </button>
              {keyGroupOpen.pad && (
                <div className="row">
                  {BIND_KEYS_PAD.map((k) => (
                    <button
                      key={k.key}
                      onClick={() => setKeyName(k.key)}
                      title={k.key}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="desc">
              動作をカタログから選ぶと、下の文字列に「; 」区切りで結合されます（手打ちでも編集できます）。
              pad の動作をキーボードで出すには、「pad アビリティ」の +ability N をキーに割り当ててください。
            </p>
            <div>
              {BIND_GROUPS.map((group) => {
                const open = cmdGroupOpen[group] !== false;
                return (
                  <div key={group}>
                    <h4 className="builder-group">
                      <button
                        className="group-toggle"
                        onClick={() =>
                          setCmdGroupOpen((s) => ({ ...s, [group]: !open }))
                        }
                      >
                        {open ? "▼" : "▶"} {group}
                      </button>
                    </h4>
                    {open &&
                      BIND_COMMANDS.filter((c) => c.group === group).map(
                        (c) => (
                          <label className="builder-check" key={c.command}>
                            <input
                              type="checkbox"
                              checked={selected.includes(c.command)}
                              onChange={(e) =>
                                toggleCatalog(c.command, e.target.checked)
                              }
                            />{" "}
                            {c.label}（{c.command}）
                          </label>
                        ),
                      )}
                  </div>
                );
              })}
            </div>
            <div className="row">
              <input
                type="text"
                className="vc-input"
                style={{ flex: 1 }}
                value={manualText}
                placeholder="例: +speed; +walk"
                onChange={(e) => onManualChange(e.target.value)}
              />
            </div>
            <div className="row apply-bar">
              <label className="desc">
                <input
                  type="checkbox"
                  checked={makeReadonly}
                  onChange={(e) => setMakeReadonly(e.target.checked)}
                />{" "}
                保存後に読み取り専用にする（ゲーム側の上書き防止）
              </label>
              <button className="primary" onClick={() => void save()}>
                {editingLine !== null ? "このバインドを保存" : "バインドを追加"}
                （バックアップ付き）
              </button>
            </div>
          </div>

          <h3>現在のバインド一覧</h3>
          <table>
            <thead>
              <tr>
                <th>種別</th>
                <th>キー</th>
                <th>コマンド</th>
                <th>スロット</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.binds.map((b) => (
                <tr key={b.line_index}>
                  <td>{b.kind === "held" ? "長押し" : "押した時"}</td>
                  <td>{b.key}</td>
                  <td>{b.commands}</td>
                  <td>{b.slot ?? ""}</td>
                  <td>
                    <button onClick={() => startEdit(b)}>編集</button>{" "}
                    <button onClick={() => void remove(b)}>削除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {status && <p className="status">{status}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

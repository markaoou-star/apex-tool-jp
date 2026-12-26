import { useEffect, useState } from "react";
import {
  colorApply,
  colorGetState,
  colorRestoreOriginal,
  type ColorState,
} from "../lib/api";
import ScreenshotPreview from "../components/ScreenshotPreview";

export default function ColorPage() {
  const [state, setState] = useState<ColorState | null>(null);
  // 編集中の値（スライダー）。システムへは「システムに適用」を押すまで反映しない。
  const [vibrance, setVibrance] = useState(50);
  const [gamma, setGamma] = useState(1.0);
  const [error, setError] = useState("");
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    colorGetState()
      .then((s) => {
        setState(s);
        setVibrance(s.current.digital_vibrance);
        setGamma(s.current.gamma);
      })
      .catch((e) => setError(String(e)));
  }, []);

  // 適用済みの値と編集中の値が異なるか（「未適用の変更」表示用）
  const dirty =
    state !== null &&
    (vibrance !== state.current.digital_vibrance ||
      Math.abs(gamma - state.current.gamma) > 0.001);

  const applyToSystem = async () => {
    setError("");
    setApplying(true);
    try {
      const s = await colorApply(vibrance, gamma);
      setState(s);
      setVibrance(s.current.digital_vibrance);
      setGamma(s.current.gamma);
    } catch (e) {
      setError(String(e));
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="page">
      <h2>色調</h2>
      <p className="desc">
        デジタルバイブランスと Gamma を調整します。スライダーを動かしても
        システムへはまだ適用されず、下のプレビュー（適用後イメージ）だけに反映されます。
        「システムに適用」を押した時にだけ、実際の画面へ反映されます。
        調整するかは任意です。「元に戻す」かアプリ終了時に、元の値へ自動で復元されます。
      </p>
      {state && !state.nvapi_available && (
        <div className="placeholder">
          デジタルバイブランスは利用できません
          {state.nvapi_error ? `（${state.nvapi_error}）` : ""}
          。Gamma はガンマランプ経由のため、このまま調整できます。
        </div>
      )}
      {state?.apply_error && <p className="error">{state.apply_error}</p>}

      <div className="slider-block">
        <label>
          デジタルバイブランス: <strong>{vibrance}</strong>（0〜100、既定 50）
        </label>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={vibrance}
          onChange={(e) => setVibrance(Number(e.target.value))}
        />
      </div>

      <div className="slider-block">
        <label>
          Gamma: <strong>{gamma.toFixed(2)}</strong>（0.50〜2.00、既定 1.00）
        </label>
        <input
          type="range"
          min={0.5}
          max={2.0}
          step={0.01}
          value={gamma}
          onChange={(e) => setGamma(Number(e.target.value))}
        />
      </div>

      <div className="row">
        <button onClick={() => void applyToSystem()} disabled={applying || !dirty}>
          システムに適用
        </button>
        <button
          onClick={async () => {
            setError("");
            try {
              const s = await colorRestoreOriginal();
              setState(s);
              setVibrance(s.current.digital_vibrance);
              setGamma(s.current.gamma);
            } catch (e) {
              setError(String(e));
            }
          }}
        >
          元に戻す
        </button>
        {dirty && <span className="desc">未適用の変更があります</span>}
        {state && !dirty && (
          <span className="desc">
            適用中: バイブランス {state.current.digital_vibrance} / Gamma{" "}
            {state.current.gamma.toFixed(2)}
          </span>
        )}
        {state?.original && (
          <span className="desc">
            元の値: バイブランス {state.original.digital_vibrance} / Gamma{" "}
            {state.original.gamma.toFixed(2)}
          </span>
        )}
      </div>

      <h3>スクリーンショットでプレビュー</h3>
      <p className="desc">
        Apex のスクショを読み込むと、編集中のスライダーの値（バイブランス / Gamma）を
        適用したらどう見えるかを、その場で見本表示します。元画像は常に無加工で表示され、
        実画面へも適用されません。
      </p>
      <ScreenshotPreview vibrance={vibrance} gamma={gamma} />

      {error && <p className="error">{error}</p>}
    </div>
  );
}

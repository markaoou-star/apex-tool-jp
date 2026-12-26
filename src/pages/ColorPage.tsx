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
  const [vibrance, setVibrance] = useState(50);
  const [gamma, setGamma] = useState(1.0);
  const [error, setError] = useState("");

  useEffect(() => {
    colorGetState()
      .then((s) => {
        setState(s);
        setVibrance(s.current.digital_vibrance);
        setGamma(s.current.gamma);
      })
      .catch((e) => setError(String(e)));
  }, []);

  // スライダーを動かしたら即時適用する（Apex を起動したまま裏で調整する想定）
  const apply = async (v: number, g: number) => {
    setError("");
    try {
      setState(await colorApply(v, g));
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <div className="page">
      <h2>色調</h2>
      <p className="desc">
        デジタルバイブランスと Gamma を調整します。スライダーを動かすと即時適用されます。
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
          onChange={(e) => {
            const v = Number(e.target.value);
            setVibrance(v);
            void apply(v, gamma);
          }}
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
          onChange={(e) => {
            const g = Number(e.target.value);
            setGamma(g);
            void apply(vibrance, g);
          }}
        />
      </div>

      <div className="row">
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
        {state?.original && (
          <span className="desc">
            元の値: バイブランス {state.original.digital_vibrance} / Gamma{" "}
            {state.original.gamma.toFixed(2)}
          </span>
        )}
      </div>

      <h3>スクリーンショットでプレビュー</h3>
      <p className="desc">
        Apex のスクショを読み込むと、上のスライダーの値（バイブランス / Gamma）を
        適用したらどう見えるかを、その場で見本表示します。実画面へは適用されません。
      </p>
      <ScreenshotPreview vibrance={vibrance} gamma={gamma} />

      {error && <p className="error">{error}</p>}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
// デフォルト画像: EA 公式ページで公開されている Apex の試合中スクリーンショット。
// 出典と取得日は research/preview-sample-source.md に記録。
import defaultShotUrl from "../assets/apex-official-wildcard.jpg";

interface Props {
  /** デジタルバイブランス 0〜100（50 が中立） */
  vibrance: number;
  /** Gamma 0.50〜2.00（1.00 が中立） */
  gamma: number;
}

const MAX_W = 1100;
const MAX_H = 700;

/** バイブランス（彩度近似）と Gamma を ImageData に適用する */
function applyEffect(src: ImageData, vibrance: number, gamma: number): ImageData {
  const out = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
  const d = out.data;
  // ガンマ LUT（アプリ本体のガンマランプと同じ out = in^(1/gamma)）
  const lut = new Uint8ClampedArray(256);
  const inv = 1 / gamma;
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.round(255 * Math.pow(i / 255, inv));
  }
  // バイブランス近似: 50 を中立として彩度をスケール（0 でグレースケール、100 で 2 倍）
  const s = vibrance / 50;
  for (let i = 0; i < d.length; i += 4) {
    const r = lut[d[i]];
    const g = lut[d[i + 1]];
    const b = lut[d[i + 2]];
    const avg = (r + g + b) / 3;
    d[i] = avg + (r - avg) * s;
    d[i + 1] = avg + (g - avg) * s;
    d[i + 2] = avg + (b - avg) * s;
  }
  return out;
}

export default function ScreenshotPreview({ vibrance, gamma }: Props) {
  const [source, setSource] = useState<ImageData | null>(null);
  const [sourceName, setSourceName] = useState("");
  const origRef = useRef<HTMLCanvasElement>(null);
  const procRef = useRef<HTMLCanvasElement>(null);

  const loadSourceCanvas = (
    srcImg: HTMLCanvasElement | HTMLImageElement,
    name: string,
  ) => {
    const sw = srcImg instanceof HTMLImageElement ? srcImg.naturalWidth : srcImg.width;
    const sh = srcImg instanceof HTMLImageElement ? srcImg.naturalHeight : srcImg.height;
    const scale = Math.min(1, MAX_W / sw, MAX_H / sh);
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const ctx = tmp.getContext("2d")!;
    ctx.drawImage(srcImg, 0, 0, w, h);
    setSource(ctx.getImageData(0, 0, w, h));
    setSourceName(name);
  };

  const loadDefault = () => {
    const img = new Image();
    img.onload = () =>
      loadSourceCanvas(img, "同梱サンプル（Apex 公式スクリーンショット）");
    img.src = defaultShotUrl;
  };

  useEffect(() => {
    loadDefault();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!source) return;
    const orig = origRef.current;
    if (orig) {
      orig.width = source.width;
      orig.height = source.height;
      orig.getContext("2d")!.putImageData(source, 0, 0);
    }
    const proc = procRef.current;
    if (proc) {
      proc.width = source.width;
      proc.height = source.height;
      proc.getContext("2d")!.putImageData(applyEffect(source, vibrance, gamma), 0, 0);
    }
  }, [source, vibrance, gamma]);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      loadSourceCanvas(img, file.name);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="preview-block">
      <div className="row">
        <label className="file-label">
          Apex のスクショを選ぶ
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: "none" }}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>
        <button onClick={loadDefault}>同梱サンプルに戻す</button>
        <span className="desc">{sourceName}</span>
      </div>
      <div className="preview-pair">
        <figure>
          <canvas ref={origRef} className="preview-canvas" />
          <figcaption>元画像</figcaption>
        </figure>
        <figure>
          <canvas ref={procRef} className="preview-canvas" />
          <figcaption>
            適用後（近似）: バイブランス {vibrance} / Gamma {gamma.toFixed(2)}
          </figcaption>
        </figure>
      </div>
      <p className="desc">
        ※ これは近似シミュレーションです。デジタルバイブランスは彩度の近似変換、
        Gamma はガンマ補正で再現しており、実画面（NVAPI / ガンマランプの実際の効き方）
        と完全には一致しません。色の傾向をつかむための見本として使ってください。
      </p>
    </div>
  );
}

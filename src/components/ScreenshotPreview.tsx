import { useEffect, useRef, useState } from "react";

interface Props {
  /** デジタルバイブランス 0〜100（50 が中立） */
  vibrance: number;
  /** Gamma 0.50〜2.00（1.00 が中立） */
  gamma: number;
}

const MAX_W = 1100;
const MAX_H = 700;

/** 試作用のサンプル画像（色バランスが分かる合成シーン）を生成する */
function makeSampleCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 960;
  c.height = 540;
  const x = c.getContext("2d")!;
  // 空
  const sky = x.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, "#2e6bc4");
  sky.addColorStop(1, "#a8c8ec");
  x.fillStyle = sky;
  x.fillRect(0, 0, 960, 340);
  // 太陽
  x.fillStyle = "#ffd94d";
  x.beginPath();
  x.arc(800, 90, 46, 0, Math.PI * 2);
  x.fill();
  // 遠山
  x.fillStyle = "#5b7fa6";
  x.beginPath();
  x.moveTo(0, 340);
  x.lineTo(220, 180);
  x.lineTo(430, 340);
  x.closePath();
  x.fill();
  x.fillStyle = "#47688c";
  x.beginPath();
  x.moveTo(300, 340);
  x.lineTo(560, 150);
  x.lineTo(820, 340);
  x.closePath();
  x.fill();
  // 地面
  const gnd = x.createLinearGradient(0, 340, 0, 460);
  gnd.addColorStop(0, "#4d8f3a");
  gnd.addColorStop(1, "#2f6123");
  x.fillStyle = gnd;
  x.fillRect(0, 340, 960, 120);
  // 建物っぽいブロック（グレー階調の確認用）
  x.fillStyle = "#8a8f98";
  x.fillRect(90, 260, 90, 90);
  x.fillStyle = "#5c6067";
  x.fillRect(200, 285, 60, 65);
  x.fillStyle = "#c23b2e";
  x.fillRect(700, 290, 70, 60);
  // カラーバー
  const colors = ["#ffffff", "#c0c0c0", "#808080", "#404040", "#000000", "#ff0000", "#00c800", "#0040ff", "#ffe600", "#00c8c8", "#c800c8"];
  const bw = 960 / colors.length;
  colors.forEach((col, i) => {
    x.fillStyle = col;
    x.fillRect(i * bw, 460, bw + 1, 80);
  });
  return c;
}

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

  useEffect(() => {
    loadSourceCanvas(makeSampleCanvas(), "サンプル画像（自動生成）");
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
        <button
          onClick={() => loadSourceCanvas(makeSampleCanvas(), "サンプル画像（自動生成）")}
        >
          サンプル画像に戻す
        </button>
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

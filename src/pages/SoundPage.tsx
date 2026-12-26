import { useEffect, useRef, useState } from "react";
import {
  audioGetState,
  audioSetApexVolume,
  audioSetMasterVolume,
  type AudioState,
} from "../lib/api";
import testToneUrl from "../assets/test-tone.wav";

export default function SoundPage() {
  const [state, setState] = useState<AudioState | null>(null);
  const [master, setMaster] = useState(50);
  const [apex, setApex] = useState(50);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const sync = (s: AudioState) => {
    setState(s);
    if (s.master_volume !== null) setMaster(Math.round(s.master_volume * 100));
    if (s.apex_volume !== null) setApex(Math.round(s.apex_volume * 100));
  };

  useEffect(() => {
    audioGetState()
      .then(sync)
      .catch((e) => setError(String(e)));
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const applyMaster = async (pct: number) => {
    setError("");
    try {
      sync(await audioSetMasterVolume(pct / 100));
    } catch (e) {
      setError(String(e));
    }
  };

  const applyApex = async (pct: number) => {
    setError("");
    try {
      sync(await audioSetApexVolume(pct / 100));
    } catch (e) {
      setError(String(e));
    }
  };

  const toggleTestTone = () => {
    if (!audioRef.current) {
      const el = new Audio(testToneUrl);
      el.loop = true;
      audioRef.current = el;
    }
    const el = audioRef.current;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play()
        .then(() => setPlaying(true))
        .catch((e) => setError(String(e)));
    }
  };

  return (
    <div className="page">
      <h2>サウンド</h2>
      <p className="desc">
        システム全体のマスターボリュームと、Apex のアプリ別音量を調整します。
        テスト音声を鳴らしながら、Apex 内の音（射撃場の銃声や足音など）と
        聞き比べて音量を合わせるのに使ってください。
      </p>

      <div className="slider-block">
        <label>
          マスターボリューム: <strong>{master}</strong>（0〜100）
          {state?.master_muted && <span className="badge">ミュート中</span>}
        </label>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={master}
          onChange={(e) => {
            const v = Number(e.target.value);
            setMaster(v);
            void applyMaster(v);
          }}
        />
      </div>

      <h3>Apex の音量</h3>
      {state && !state.apex_found && (
        <div className="placeholder">
          Apex の音量セッションが見つかりません。Apex が起動していないか、
          まだ音を出していない状態では調整できません。Apex を起動してから
          「再読み込み」を押してください。
        </div>
      )}
      {state?.apex_found && (
        <div className="slider-block">
          <label>
            Apex（{state.apex_process_name}）: <strong>{apex}</strong>（0〜100）
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={apex}
            onChange={(e) => {
              const v = Number(e.target.value);
              setApex(v);
              void applyApex(v);
            }}
          />
        </div>
      )}
      <div className="row">
        <button
          onClick={() =>
            audioGetState()
              .then(sync)
              .catch((e) => setError(String(e)))
          }
        >
          再読み込み
        </button>
      </div>

      <h3>テスト音声</h3>
      <p className="desc">
        基準レベルのピンクノイズ（RMS -14 dBFS、約 -14 LUFS 相当に正規化したテスト音）を
        ループ再生します。再生音はこのアプリから出て、マスターボリュームを通ります。
        Apex の音と交互に聞き比べて、両方のバランスを取ってください。
      </p>
      <div className="row">
        <button className="primary" onClick={toggleTestTone}>
          {playing ? "テスト音声を停止" : "テスト音声を再生"}
        </button>
        {playing && <span className="desc">再生中（ループ）…</span>}
      </div>

      {error && <p className="error">{error}</p>}
    </div>
  );
}

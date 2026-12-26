# 起動オプション カタログ裏取りメモ（v0.4.0）

カタログ（`src/data/launch_options.json`）の各項目について、公開情報で確認できた根拠と、確認できなかった点（未確認）を残す。

## 出典

- Apex Movement Wiki「Launch commands」: https://apexmovement.tech/wiki/articles/Setup & Hardware>Launch commands
  - `+fps_max xxx`「Caps your FPS at this number」
  - `-novid`「Disables the Intro video」
  - `cl_fovScale 1.7`「Launches the game with an FOV of 120」
- EA 公式がドキュメント化している起動オプションは `+fps_max` のみ（例: `+fps_max 200` で 200 FPS 上限）。それ以外は EA 未ドキュメント。
  - https://optimizer.byens-it.dk/en/blog/apex-legends-launch-options-documented
  - https://h1kyhub.com/games/apex-legends/ （「EA documents only two that matter: +fps_max / +mat_no_stretching」）
- FOV 換算（複数 autoexec / 換算ツールで一致）:
  - ゲーム内スライダー値 = 70 × cl_fovScale（4:3 基準水平 FOV）。1.00=70 / 1.27≒90 / 1.55=110（スライダー最大）/ 1.70=120
    - https://pastebin.com/Gvq3F6zX （DEAFPS CONFIG: `1.55 = 110FOV | 1.7 = 120FOV`）
    - https://toolmarble.com/gaming/sensitivity-converter/apex-legends （「real 4:3 horizontal view is 70 times that value」）
  - 16:9 表示での実水平 FOV はさらに広く、1.55 → 約 123.3°（https://playermanual.com/games/apex-legends/maps-and-settings/best-apex-pc-ps5-and-xbox-fps-fov-and-audio-settings/）。1.70 → 約 129°（mouse-sensitivity.com の計算値報告。換算方式依存のため「約」表記に留める）
- `+fps_max 0` で上限解除: https://github.com/240hz/ApexConfigs （「+fps_max set fps 1-300」）、https://levelza.com/guides/apex-legends-best-pc-settings/ （「+fps_max 0 removes the game's internal frame cap」）
- `-high` = プロセス優先度を高に設定: https://games.gg/hi/apex-legends/guides/apex-legends-बसट-सटगसगइड-अधकतम-fps-और-परफरमस/ の起動オプション表。なお近年の DX12 前提ガイドでは「-high は外す」推奨もある（https://innovative-production.jp/en/news/apex-legends-low-latency-visibility-audio-sensitivity-bible 「-high / old DX11 flags: Remove」）。両論を説明文に併記した。
- `-preload`: 事前読み込み。効果は環境依存で、古いシステムではスタッター報告もある: https://github.com/240hz/ApexConfigs （「-preload could cause stutters on some old systems, but will increase performance on others」）
- `+cl_ragdoll_collide 0` = ラグドール衝突計算の削減: games.gg 起動オプション表
- `+r_shadowrendertotexture 0` は視認性系の推奨構成に広く含まれる（例: https://gamesfuze.com/how-to/best-apex-legends-settings-for-season-29-visibility-fps/ ）。影のテクスチャレンダリングを切る cvar という以上の精密な仕様説明は見つからなかったため、説明は一般的な範囲に留めた。
- `mat_vignette_enable "0"` / `cl_muzzleflash_dlight_st "0"` は videoconfig / autoexec の実ダンプに頻出する 0 無効化系 cvar（EA フォーラムの autoexec 実例: https://forums.ea.com/t5/s/tghpe58374/attachments/tghpe58374/apex-legends-general-discussion-en/254768/1/autoexec.txt ほか）。
- `viewmodelShake "0"` / `hud_setting_adsDof "0"` / `dof_enable "0"` / `mat_screen_blur_enabled`（0）も autoexec 実例に頻出する無効化系（Scribd の autoexec ガイド群）。名前からの機能説明（ビューモデル揺れ / ADS 時被写界深度 / 被写界深度 / 画面ブラー）以上の精密仕様は未確認。

## 未確認として明記したもの

- `+mat_motion_blur_percent_of_screen_max`: モーションブラーの強さ（%）という名前通りの解釈は一般的だが、値と実効ブラー量の精密な対応は未確認。
- `+noise_filter_scale`: フィルムグレイン（ノイズ）の強さスケールという解釈は一般的だが、既定値・上限の公式資料は未確認（カタログでは 0.0〜1.0 の範囲とした）。
- `+cl_new_impact_effects`: 着弾エフェクト方式の切替 cvar。0/1 で具体的にどう描画が変わるかの検証記事は見つからなかったため、効果の断定は避けた。
- `-nojoy`: Source 系エンジン共通の「ジョイスティック初期化無効化」。Apex 固有の検証記事は未確認（一般的な Source 系の説明として記載）。
- 数値系の「どれだけ FPS が上がるか」類は一切断定していない（起動オプションは上限や無効化の指定であり、性能向上を保証するものではない）。

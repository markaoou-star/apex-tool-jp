# ApexToolJP

Apex Legends 向けの日本語デスクトップツール（Tauri 2 + React + TypeScript）。
中国製ツール「ApexStudio」（XiaoShuiGuaiLab）の日本語版相当を自作するプロジェクトです。

- アプリ名: ApexToolJP / 識別子: `jp.muse.apextool`
- 対象 OS: Windows 10 / 11
- **v0.6.0 は「起動オプション（カタログ＋ビルダー付き）」「色調（スクショプレビュー付き）」「設定（videoconfig）」「根拠・出典」「サウンド」が実働**し、他の機能は順次アップデートで追加していきます。
- **v0.7.0 で自動アップデートに対応**しました（Tauri 公式アップデーター）。起動時に自動で新しい版を確認し、サイドバー下部の「アップデート」欄から「ダウンロードして再起動」でそのまま更新できます（アンインストール不要）。更新の配布元は GitHub Releases（`releases/latest/download/latest.json`）で、署名検証付きです。※ v0.7.0 への更新だけは従来どおり手動インストールが最後の1回必要です。

## 機能一覧

| 機能 | 状態 |
| --- | --- |
| 起動オプション（Steam localconfig.vdf の読み書き・プリセット・バックアップ復元） | **搭載（v0.1.0・実働。v0.4.0 でカタログ＋ビルダー追加）** |
| 色調（デジタルバイブランス / Gamma） | **搭載（v0.2.0・実働。NVAPI + ガンマランプで即時反映。v0.5.0 でスクショプレビューのデフォルト画像を Apex 公式スクショに差し替え）** |
| 設定（videoconfig.txt 編集・読み取り専用管理） | **搭載（v0.3.0・実働）** |
| 根拠・出典（推奨値すべての出典一覧） | **搭載（v0.5.0）** |
| サウンド（ゲーム内音量のファイル編集） | **搭載（v0.9.0。profile.cfg / settings.cfg の sound_volume_* を直接編集。Windows 音量セクションは v0.9.0 で削除）** |
| 自動アップデート（GitHub Releases 連携・署名検証付き） | **搭載（v0.7.0）** |
| 戦績トラッカー（ALS API + SQLite） | 今後追加予定（モジュール骨格あり） |
| R5（本家 Apex ⇔ R5Reloaded 設定同期 / R5Reloaded 用 cfg 書き込み、本家フォルダへの書き込みガード付き） | **設定同期を搭載（v0.9.0）** |
| ALGS データ | 今後追加予定 |

### 起動オプション（v0.1.0）

- Steam の `userdata\<アカウントID>\config\localconfig.vdf` を自動検出し、Apex（AppID 1172470）の `LaunchOptions` を読み書きします。
- 書き込み前には必ず、同じフォルダへ `localconfig.vdf.bak-YYYYMMDD-HHMMSS` のバックアップを作成します。画面からバックアップの一覧と復元（復元前の状態も自動バックアップ）ができます。
- プリセットは `%APPDATA%\ApexToolJP\launch_presets.json` に保存され、初回起動時に次の2件が入ります。
  - 「現行設定」: `+cl_ragdoll_collide 0 -nojoy r_shadowrendertotexture 0 -preload +cl_fovScale 1.70 +fps_max 180`
  - 「現行＋視認性系」: 現行設定に視認性系10項目（`-novid`、`+viewmodelShake 0`、`+hud_setting_adsDof 0`、`+dof_enable 0`、`+mat_screen_blur_enabled 0`、`+mat_motion_blur_percent_of_screen_max 0`、`+mat_vignette_enable 0`、`+noise_filter_scale 0`、`+cl_muzzleflash_dlight_st 0`、`+cl_new_impact_effects 0`）を足した結合版
- **Steam 起動中は適用できません（v0.8.0 で導線を追加）**: Steam は localconfig.vdf をメモリに保持するため、Steam 起動中に外部から書き込んでも無視され、Steam 終了時にメモリ側の内容で上書きされてゲームに反映されません。v0.8.0 からは、Steam 起動中は画面に警告が出て、適用ボタンを押すと確認のうえ「Steamを終了して適用」できます（`steam.exe -shutdown` で正常終了を依頼し、終了を確認してから書き込みます。終了できない場合は書き込まず理由を表示します）。適用後は画面のボタンから Steam を再起動できます。
- バックアップ名は `localconfig.vdf.bak-YYYYMMDD-HHMMSS` です。旧版で作られた `localconfig.txt.bak-*` も復元一覧の対象に含まれます。
- **ビルダー（v0.4.0）**: 主要な起動オプションをカタログ化し（`src/data/launch_options.json`）、チェックボックスと数値入力で選ぶだけで文字列を組み立てられます。各コードには「何がどうなるか」の説明と、数値項目には「値を変えるとどれだけ変化するか」を常時表示します。手打ち編集とビルダーは双方向に同期し、カタログに無いコードは消さずに末尾へ保持されます。数値効果の根拠と未確認事項は `research/launch-options-catalog.md` にまとめています。

### 色調（デジタルバイブランス / Gamma）

- 使うかどうかは任意です。スライダーを動かしてもシステムへは適用されず、プレビュー（適用後イメージ）にだけ反映されます。「システムに適用」ボタンを押した時だけ `color_apply` コマンドで実画面へ反映され、初回適用時に元の値を `%APPDATA%\ApexToolJP\color.json` に保存し、「元に戻す」操作とアプリ終了時に自動復元します。適用済みの値と編集中の値が異なる場合は「未適用の変更があります」と表示されます。
- **v0.6.1 で Gamma（ガンマランプ）書き込みを堅牢化**しました: 失敗時は `GetLastError` の値をエラー文に含めます。書き込み経路は第1経路＝`GetDC(NULL)`、失敗したら第2経路＝プライマリディスプレイのデバイス名で `CreateDCW` した DC へ再試行し、両方失敗した場合は両方のエラーコードを表示します。書き込み前にはランプの単調増加・範囲も検証して丸めます。
- トラブルシュート: ガンマランプが効かない／設定に失敗する場合は、NVIDIA コントロールパネルの「デスクトップ カラーの設定」が「NVIDIA 設定を使用」になっているとガンマランプが効かない／失敗することがあります。その場合は「他のプログラムがカラー設定を制御」側に切り替えてからお試しください。
- 実装（v0.2.0）: デジタルバイブランスは `nvapi64.dll` を動的ロードし、`NvAPI_GetDVCInfoEx` / `SetDVCLevelEx` で先頭の NVIDIA ディスプレイへ適用します（レベル範囲はデバイス値で 0〜100% に換算）。Gamma は Win32 の `SetDeviceGammaRamp` でプライマリディスプレイのガンマランプを書き換えます。元の DVC 生レベルとガンマランプは初回適用時にそのまま保存され、復元時は正確に書き戻されます。
- **v0.4.0 で色調 NVAPI の不具合を修正**しました: ①構造体バージョンフィールドの組み立てが逆だった問題（MAKE_NVAPI_VERSION の正しい並びへ）、②GetDVCInfoEx の関数 ID が実働実装と違っていた問題、③呼び出し引数（OutputId）が欠けていた問題、④構造体のフィールド順。あわせて、バイブランスと Gamma を項目ごとに適用するよう分離し、NVAPI が使えない環境でも Gamma だけは調整できるようにしました。バイブランスが使えない場合は、失敗した段階（DLL読み込み／初期化／関数取得／DVC読み取り）と status 値を画面に表示します。照合の記録は `research/nvapi-dvc-verification.md`。

### スクリーンショットプレビュー（色調タブ内、v0.4.0 先行搭載 / v0.5.0 完成）

- 色調タブで、スクショ画像に現在のバイブランス／Gamma を近似適用した見本を並べて表示します（Canvas 処理、実画面へは適用されません）。近似シミュレーションであり実画面と完全一致はしない旨を画面にも明記しています。
- デフォルト画像は EA 公式ページで公開されている Apex の試合中スクリーンショット（シーズン26 Wildcard）を同梱しています（出典・取得日は `research/preview-sample-source.md`）。自分のスクショへの差し替えも可能です。画質（videoconfig）設定は画像で再現できないため、プレビュー対象は色調のみです。

### 根拠・出典（v0.5.0）

- アプリが提示する推奨値すべて（videoconfig 推奨値、起動オプションの数値効果、その他の基準値）について、出典名と URL を項目ごとに列挙する専用タブです。出典で値が割れているもの・裏取りできていないものは「未確認」と明示しています。各設定画面の推奨値の横にある「出典を見る」から該当項目へ直接飛べます。調査の原典は `research/videoconfig-keys.md` と `research/launch-options-catalog.md` です。

### サウンド（ゲーム内音量のファイル編集、v0.9.0）

- 対象は profile.cfg の `sound_volume_sfx`（効果音）/ `sound_volume_dialogue`（セリフ）/ `sound_volume_music_game`（ゲーム内音楽）/ `sound_volume_music_lobby`（ロビー音楽）/ `sound_volume_sfx_observer`（観戦時の効果音）と、settings.cfg の `sound_volume_voice`（ボイスチャット音量）。本家 Apex と R5（Apex_fnf）を切り替えて編集できます。
- コンフィグ保護でファイルを読み取り専用にしていると、ゲーム内で変えた音量が次回起動時にリセットされてしまうため、ファイル側の値を直接書き換えるための機能です。マスター音量のキーは両ファイルに存在しない（Apex のマスターは Windows のアプリ別音量と連動）ため対象外です。
- 書き込み前には必ずバックアップを作成します。読み取り専用のファイルは黙って解除せず確認ダイアログを出し、一時解除して書き込んだ後は**読み取り専用属性を元の状態に戻します**。ファイル内に存在しないキーは表示されず、追加もされません。
- v0.6.0 で搭載した Windows 音量セクション（マスターボリューム / Apex アプリ別音量 / テスト音声）は、本人の決定により v0.9.0 で画面・バックエンドとも削除しました。

### R5 設定同期（v0.9.0）

- 本家（`Saved Games\Respawn\Apex`）と R5（`Saved Games\Respawn\Apex_fnf`）の settings.cfg / videoconfig.txt / profile.cfg を、方向（本家→R5 / R5→本家）を選んで同期します。
- 世代の違うビルド同士のため、同期は「両側に存在するキーの値だけを写すキー単位マージ」です。片側にしかないキーは追加も削除もせず、対象外として件数と一覧を表示します。settings.cfg は bind 行を（種別＋キー＋スロット番号）で識別し、コマンド文字列を値として扱います。
- 書き込み先は事前に必ずバックアップし、読み取り専用の扱いは音量編集と同じ（確認→一時解除→書き込み後に元へ復元）です。r5apex.exe 起動中は警告を出します。

### レイアウト（v0.5.0）

- サイドバーは画面に固定され、スクロールするのはメインコンテンツ側だけになりました。どのスクロール位置からでもタブ切替ができます。狭い幅（720px 以下）ではサイドバーが細くなります。

### 設定（videoconfig.txt 編集、v0.3.0）

- 対象は `%USERPROFILE%\Saved Games\Respawn\Apex\local\videoconfig.txt`。項目ごとに現在値・効果・リスクを表示し、安全な項目（particle 系、ragdoll、gib、shadow 系、csm、ssao、volumetric、mat_picmip、LOD 等）は画面から編集できます。ファイル内に無い項目は VideoConfig ブロックへ自動で追記されます。
- `stream_memory` と解像度系（`defaultres` 等）、`gamma`、`configversion` 等は「触らない」分類として**表示のみ（ロック理由を明記）**にしています。項目の根拠は `research/videoconfig-keys.md` の表です。なおガイド等で言われる `ssao_quality` は実在せず、正しくは `ssao_enabled` です。
- 書き込み前には必ず `videoconfig.txt.bak-YYYYMMDD-HHMMSS` のバックアップを作成します。読み取り専用の付け外しも画面から行えます（編集後は読み取り専用にしないとゲーム起動時に上書きされて戻る場合があります）。

#### 設計メモ: Apex を起動したまま調整するための小型パネル

Apex の実画面を見ながら色合わせできるよう、色調画面には次の「小型調整パネルモード」を追加する設計にします（未実装・設計のみ）。

- **別ウィンドウ方式**: Tauri の2つ目の WebviewWindow（ラベル `color-panel`）として実装する。本体ウィンドウとは独立に開閉でき、`alwaysOnTop: true`、`decorations: false`（枠なし）、サイズは幅 320 × 高さ 180 程度の固定小型、`resizable: false`、`skipTaskbar: true` とする。
- **中身**: バイブランスと Gamma の2スライダー＋数値表示＋「元に戻す」ボタンだけに絞る。状態は本体と同じ `color_apply` / `color_restore_original` コマンドを共有し、両ウィンドウで値がずれないよう適用結果（`ColorState`）をイベントで同期する。
- **表示位置**: 前回位置を保存して再表示時に復元する。マルチモニターでは Apex を表示しているモニター側に出す。
- **制約**: Apex が「排他的フルスクリーン」の場合、最前面ウィンドウでもゲーム画面の下に隠れることがある。その場合は Apex 側を「ボーダーレスウィンドウ / ウィンドウ化フルスクリーン」にすると重ねて表示できる（README と画面内の両方で案内する）。
- **代替案**: 別ウィンドウを作らず、本体をコンパクト表示に切り替えて最前面化する方式も可能。ただしゲーム中に本体を小さくすると他タブへのアクセス性が落ちるため、別ウィンドウ方式を本命とする。

## ビルド手順

### 前提

- Node.js 20 以上
- Rust（stable、rustup 推奨）
- Windows: Microsoft C++ Build Tools と WebView2 ランタイム（Windows 11 は標準搭載）

### ローカル開発

```powershell
npm install
npm run tauri dev
```

### ローカルでインストーラーを作る

```powershell
npm install
npm run tauri build
# 生成物: src-tauri\target\release\bundle\nsis\ApexToolJP_0.3.0_x64-setup.exe
```

### GitHub Actions で作る

`.github/workflows/build.yml` が `windows-latest` で Tauri をビルドし、NSIS インストーラーをアーティファクトとして保存します。

- 手動実行: Actions タブ → 「Windows ビルド」→ Run workflow
- タグ `v*` を push した場合も自動実行されます
- 生成物は実行結果の Artifacts（`ApexToolJP-windows-installer`）からダウンロードできます

## 構成

```
apex-tool-ja/
├─ index.html / vite.config.ts / tsconfig.json
├─ src/                        # フロント（React + TypeScript）
│  ├─ App.tsx                  # サイドバー + タブ遷移
│  ├─ lib/api.ts               # Tauri コマンドの型付きラッパー
│  └─ pages/
│     ├─ LaunchOptionsPage.tsx # 起動オプション（v0.1.0 実働）
│     ├─ ColorPage.tsx         # 色調（スライダーはプレビューのみ・適用ボタンでシステム反映）
│     ├─ SettingsPage.tsx      # 設定（videoconfig）※実働
│     ├─ TrackerPage.tsx       # 戦績 ※プレースホルダ
│     ├─ R5Page.tsx            # R5 設定同期（v0.9.0 実働）
│     └─ AlgsPage.tsx          # ALGS ※プレースホルダ
├─ src-tauri/                  # ネイティブ側（Rust）
│  ├─ tauri.conf.json          # アプリ設定（NSIS / 日本語インストーラー）
│  ├─ Cargo.toml
│  └─ src/
│     ├─ lib.rs                # コマンド登録 + 終了時の色調復元フック
│     ├─ steam.rs              # 起動オプション読み書き・プリセット・バックアップ
│     ├─ color.rs              # 色調（NVAPI DVC + ガンマランプで実適用、保存・復元あり）
│     ├─ videoconfig.rs        # videoconfig 読み書き・バックアップ・読み取り専用管理
│     ├─ tracker.rs            # ALS API クライアント + SQLite 保存
│     ├─ gamevolume.rs         # ゲーム内音量のファイル編集（profile.cfg / settings.cfg）
│     └─ r5.rs                 # R5 cfg 書き込み + 本家 Apex フォルダ書き込み拒否ガード + 本家⇔R5 設定同期
└─ .github/workflows/build.yml # Windows インストーラーの CI ビルド
```

## 安全設計

- ファイルへの書き込みは、対象が何であれ**必ず事前バックアップ**を取ります。
- R5 の cfg 書き込みは、本家 Apex Legends のインストールフォルダと判定したパスを明示的に拒否します。
- 色調はアプリ終了時に元の値へ自動復元されます。
- ゲームプロセスへの注入・メモリ読み書きは行いません。

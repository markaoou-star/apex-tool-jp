# Apex Legends videoconfig.txt 設定項目リスト

調査日：2026-12-26
ファイルの場所：`%USERPROFILE%\Saved Games\Respawn\Apex\local\videoconfig.txt`

## 前提（全情報源で共通）

- 編集後はファイルのプロパティで **読み取り専用** にしないと、ゲーム起動時に上書きされて戻る。
- 読み取り専用にしている間は、ゲーム内の映像設定変更が保存されなくなる。
- 変更前に必ずバックアップを取る。
- 「既定値」は環境（GPU自動判定）で変わるため、下表は「ゲーム内設定の標準相当として各種ガイドに現れる値」。厳密な工場出荷既定値の公式資料は存在しないため、断定できないものは **未確認** とした。
- 値の流派は情報源ごとにかなり違う（例：cl_particle_fallback_base は 3 / 9 / -1 / -999999 とバラバラ）。「推奨値」は出典ごとに併記し、単一の正解として扱わない。

## 項目表

凡例：リスク欄の「触らない」は、解像度・メモリ割り当て等、環境依存で壊れやすい／本人の既存構成（NIS等）と競合し得るもの。

| 項目名 | 既定値（目安） | 効果 | 推奨例（出典別） | リスク・注意 |
|---|---|---|---|---|
| `particle_cpu_level` | 2（未確認：エフェクト詳細「高」相当とされる） | CPU側パーティクル（エフェクト）処理の詳細度。0で最小化しCPU負荷を下げる | 0（ほぼ全ガイド共通） | 低リスク。エフェクトの見た目が簡素になるだけ |
| `cl_particle_fallback_base` | 未確認 | パーティクル表示数のフォールバック基準値。小さいほどエフェクトが間引かれる | 3（GamerTagZero）／9（Steamガイド）／-1（EAフォーラム投稿）／-999999（同フォーラム別投稿）と情報源で大きく相違 | 過度に下げると必要なエフェクト（グレ・戦術等）まで見えにくくなる可能性。出典が割れているので採用値は要検証 |
| `cl_particle_fallback_multiplier` | 未確認 | 上記の倍率版。同様にパーティクル量を絞る | 2（GamerTagZero）／9（Steamガイド）／-1、-999999（EAフォーラム）と相違 | 同上 |
| `cl_ragdoll_maxcount` | 未確認（ゲーム内「ラグドール」相当） | 死体のラグドール（物理演算で倒れる死体）の最大数。0で死体を即消去しCPU負荷と視覚的ノイズを減らす | 0（全ガイド共通） | 低リスク |
| `cl_ragdoll_self_collision` | 1（未確認） | ラグドール同士の自己衝突判定。0で無効化し負荷軽減 | 0（Steamガイド、GamerTagZero） | 低リスク |
| `cl_gib_allow` | 1（未確認） | 死体から飛散する肉片（gib）表現の許可。0で無効化 | 0（全ガイド共通） | 低リスク。表現が地味になるだけ |
| `shadow_enable` | 1（未確認） | 影全体の有効/無効。0で影を完全に切り、FPS向上幅が大きい項目とされる | 0（全ガイド共通） | 影が消えると敵の影での察知ができなくなる（逆に暗所の視認性は上がるという評価も）。競技系では0が主流 |
| `shadow_depth_dimen_min` | 未確認 | 影深度マップの最小寸法。影系の補助パラメータ | 0（Steamガイド、GamerTagZero） | shadow_enable 0 の場合は実質無関係とみられる（未確認） |
| `shadow_depth_upres_factor_max` | 未確認 | 影深度マップの高解像度化係数の上限 | 0（Steamガイド、GamerTagZero） | 同上 |
| `shadow_maxdynamic` | 未確認 | 動的シャドウの最大数 | 0（Steamガイド、GamerTagZero） | 同上 |
| `csm_enabled` | 1（未確認） | カスケードシャドウマップ（遠景までの影）の有効/無効 | 0（Steamガイド、GamerTagZero） | shadow系とセットで切るのが通例 |
| `csm_coverage` | 未確認 | CSMのカバー範囲 | 0〜1（出典で相違） | 単体変更の意味は薄い（未確認） |
| `csm_cascade_res` | 未確認 | CSMカスケードの解像度 | 0（Steamガイド）／64、512（他出典）と相違 | 同上 |
| `ssao_enabled` ※ | 1（未確認） | SSAO（画面空間アンビエントオクルージョン＝隅の陰影）。0で無効化しGPU負荷軽減 | 0（全ガイド共通） | 低リスク。立体感はやや減る |
| `ssao_downsample` | 未確認 | SSAOのダウンサンプル率（大きいほど粗く軽い） | 3（GamerTagZero、EAフォーラム）／9（Steamガイド） | ssao_enabled 0 なら実質無関係（未確認） |
| `volumetric_lighting` | 1（未確認） | 体積照明（光の筋・ゴッドレイ）。0で無効化 | 0（全ガイド共通） | 低リスク |
| `mat_picmip` | 0（未確認） | テクスチャ解像度の下げ幅。大きいほどテクスチャが粗く（ポテト画質に）軽くなる。0=最高品質側 | 1（Steamガイド）／2（GamerTagZero）／4（EAフォーラム、ただし「画質を残すなら触るな」と併記） | **上げすぎると視認性が落ちる**。競技でも1〜2程度までが無難という範囲感 |
| `stream_memory` | 環境依存（未確認） | テクスチャストリーミング予算（VRAM割り当て）。ゲーム内「テクスチャストリーミング割り当て」に対応 | 0＝予算オフ（GamerTagZero。ただしポッピング/スタッター時はVRAM相当値に戻すよう併記）／16000（Steamガイド）／200000（EAフォーラム）と単位・値とも出典で大きく相違 | **触らない方がよい筆頭**。値の単位解釈が情報源で一致せず、誤るとテクスチャ読み込み不全やスタッターの原因になる。既存構成（NIS＋6GB割り当て等）を壊す恐れ |
| `r_lod_switch_scale` | 1.000000（未確認） | モデルのLOD（低ポリゴン版）へ切り替わる距離の倍率。小さいほど手前から低品質モデルになる | 0.3（Steamガイド、EAフォーラム）／0.6（GamerTagZero。同サイトは「エンジン側で最低0.6に制限される」と主張するが単一出典のため未確認） | 下げすぎると敵モデル等の見た目が早く粗くなる。0.6未満が効くかどうか自体が未確認 |
| `fadeDistScale` | 1.000000 | オブジェクトのフェード距離倍率 | 1.000000のまま（各ガイド） | 触らないのが通例 |
| `r_decals` | 1（未確認） | 弾痕・焦げ跡等のデカール描画。0で無効化 | 0（Steamガイド、GamerTagZero） | 低リスク |
| `r_createmodeldecals` | 1（未確認） | モデル上に付くデカール（着弾痕等）の生成。0で無効化 | 0（Steamガイド、GamerTagZero） | 低リスク |
| `mat_forceaniso` | 未確認 | 異方性フィルタリングの強制値 | 0〜1（出典で相違） | テクスチャの斜め方向の見え方に影響。大きなリスクはないが効果も限定的（未確認） |
| `mat_mip_linear` | 未確認 | ミップマップのフィルタ方式 | 0（各ガイド） | 低リスク（詳細未確認） |
| `mat_antialias_mode` | 未確認 | アンチエイリアス方式（ゲーム内設定対応） | 0（各ガイド＝TSAAオフ相当） | ジャギーが増える。視認性とのトレードオフは好み次第 |
| `mat_vsync_mode` | 未確認 | VSync方式 | 0（各ガイド） | ゲーム内設定・ドライバ設定と競合し得る。単体で触るよりゲーム内設定優先 |
| `mat_backbuffer_count` | 未確認 | バックバッファ数（入力遅延に関係） | 0〜1（出典で相違） | 値の意味の裏取りが弱い（未確認）。触るなら要検証 |
| `dvs_enable` | 未確認 | 動的解像度スケーリング（DVS）の有効/無効 | 0（Steamガイド、GamerTagZero） | 解像度が変動すると視認性が不安定になるため0固定が通例 |
| `dvs_supersample_enable` | 未確認 | DVSのスーパーサンプル | 0（Steamガイド、GamerTagZero） | 同上 |
| `defaultres` / `defaultresheight` | モニター解像度 | 起動時解像度 | 自分のモニター値に一致させる（1920×1080、2560×1440等） | **触らない（一致確認のみ）**。実解像度と食い違うと表示が崩れる。NIS等のスケーリング構成とも競合 |
| `fullscreen` / `nowindowborder` | 未確認 | フルスクリーン/ボーダーレス切替 | fullscreen 1 / nowindowborder 0（各ガイド） | ゲーム内設定で足りる |
| `gamma` | 1.000000 | ガンマ（明るさ） | 1.000000のまま（GamerTagZero） | 明るさに触る項目。本人の方針（輝度・色調系は触らない）により変更対象外とする |
| `configversion` | 7（現行ファイル例） | 設定ファイルのバージョン管理値 | 変更しない | **触らない**。ゲーム側の互換管理用 |

※ `ssao_quality` について：タスク指定で挙がっていた項目名だが、実際の videoconfig.txt や今回確認した全ガイドに現れるのは **`ssao_enabled`** と **`ssao_downsample`** であり、`ssao_quality` というキーは確認できなかった（X投稿等で使われている表記の可能性はあるが **未確認**）。ツール実装では `ssao_enabled` を正とする。

## 本人の既存方針との整合メモ

- 過去に「意味がある系」として提示済み：particle_cpu_level 0、cl_particle_fallback_base 3、cl_particle_fallback_multiplier 2、cl_ragdoll_maxcount 0、cl_gib_allow 0、shadow_enable 0、volumetric_lighting 0、ssao系 0 → 本表の各ガイド推奨とも概ね一致（fallback系の数値だけ出典のばらつきが大きい）。
- 触らない指定済み：解像度系（defaultres等）と stream_memory → 本表でも「触らない」に分類した。

## 出典

- Steam Community ガイド「An in-depth optimization guide for Apex Legends」（2022年頃で更新停止の自己申告あり）：https://steamcommunity.com/sharedfiles/filedetails/?id=2864269798
- GamerTagZero「Apex Legends Videoconfig File Location & Best FPS Settings」：https://gamertagzero.com/apex-legends-how-to-get-maximum-fps-fps-boost-guide/
- EA公式フォーラム（ユーザー投稿、参考扱い）：
  - https://forums.ea.com/discussions/apex-legends-technical-issues-en/pc-apex-legends-stutteringhitching---fps-dropframetime-spike/5235128/replies/5235159
  - https://forums.ea.com/discussions/apex-legends-technical-issues-en/apex-legends-using-way-too-much-cpu---stutter--framedrops/5254315/replies/5254428

注記：Apex Movement Wiki はムーブメント技術専門で videoconfig の網羅的な解説は今回確認できなかったため、本表の出典には含めていない。各「既定値」は公式資料ではなくガイド類の記載ベースであり、未確認表記を付けた。

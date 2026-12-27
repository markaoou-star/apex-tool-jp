// 推奨値の根拠・出典データ。
// 内容は research/videoconfig-keys.md と research/launch-options-catalog.md の
// 調査記録に基づく。裏取りできていないものは unconfirmed=true で明示する。

export interface SourceRef {
  name: string;
  url?: string;
}

export interface SourceEntry {
  /** アンカー用 id（vc-<キー名> / lo-<コード> / other-<名前>） */
  id: string;
  item: string;
  recommendation: string;
  sources: SourceRef[];
  note?: string;
  unconfirmed?: boolean;
}

export interface SourceSection {
  title: string;
  entries: SourceEntry[];
}

const STEAM_GUIDE: SourceRef = {
  name: "Steam Community ガイド「An in-depth optimization guide for Apex Legends」",
  url: "https://steamcommunity.com/sharedfiles/filedetails/?id=2864269798",
};
const GTZ: SourceRef = {
  name: "GamerTagZero「Apex Legends Videoconfig File Location & Best FPS Settings」",
  url: "https://gamertagzero.com/apex-legends-how-to-get-maximum-fps-fps-boost-guide/",
};
const EA_FORUM_1: SourceRef = {
  name: "EA 公式フォーラム（ユーザー投稿）: スタッター／FPS低下スレッド",
  url: "https://forums.ea.com/discussions/apex-legends-technical-issues-en/pc-apex-legends-stutteringhitching---fps-dropframetime-spike/5235128/replies/5235159",
};
const EA_FORUM_2: SourceRef = {
  name: "EA 公式フォーラム（ユーザー投稿）: CPU 使用率／スタッタースレッド",
  url: "https://forums.ea.com/discussions/apex-legends-technical-issues-en/apex-legends-using-way-too-much-cpu---stutter--framedrops/5254315/replies/5254428",
};
const MOVEMENT_WIKI: SourceRef = {
  name: "Apex Movement Wiki「Launch commands」",
  url: "https://apexmovement.tech/wiki/articles/Setup & Hardware>Launch commands",
};

export const SOURCE_SECTIONS: SourceSection[] = [
  {
    title: "設定（videoconfig）の推奨値",
    entries: [
      {
        id: "vc-particle_cpu_level",
        item: "particle_cpu_level（パーティクル詳細 CPU）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
        note: "ほぼ全ガイドで共通の推奨。既定値（2 とされる）は未確認。",
      },
      {
        id: "vc-cl_particle_fallback_base",
        item: "cl_particle_fallback_base（フォールバック基準）",
        recommendation: "推奨値 3（GamerTagZero の値）",
        sources: [GTZ, STEAM_GUIDE, EA_FORUM_1, EA_FORUM_2],
        note: "出典で大きく相違: 3（GamerTagZero）／9（Steamガイド）／-1・-999999（EAフォーラム）。採用値は要検証。",
        unconfirmed: true,
      },
      {
        id: "vc-cl_particle_fallback_multiplier",
        item: "cl_particle_fallback_multiplier（フォールバック倍率）",
        recommendation: "推奨値 2（GamerTagZero の値）",
        sources: [GTZ, STEAM_GUIDE, EA_FORUM_1, EA_FORUM_2],
        note: "出典で相違: 2（GamerTagZero）／9（Steamガイド）／-1・-999999（EAフォーラム）。",
        unconfirmed: true,
      },
      {
        id: "vc-cl_ragdoll_maxcount",
        item: "cl_ragdoll_maxcount（ラグドール最大数）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_1],
        note: "全ガイド共通。",
      },
      {
        id: "vc-cl_ragdoll_self_collision",
        item: "cl_ragdoll_self_collision（ラグドール自己衝突）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-cl_gib_allow",
        item: "cl_gib_allow（肉片表現）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_1],
        note: "全ガイド共通。",
      },
      {
        id: "vc-shadow_enable",
        item: "shadow_enable（影 全体）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_1],
        note: "全ガイド共通。影が消えると敵の影での察知はできなくなる点は各ガイドでも言及。",
      },
      {
        id: "vc-shadow_depth_dimen_min",
        item: "shadow_depth_dimen_min（影深度マップ最小寸法）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
        note: "shadow_enable が 0 の場合は実質無関係とみられる（未確認）。",
        unconfirmed: true,
      },
      {
        id: "vc-shadow_depth_upres_factor_max",
        item: "shadow_depth_upres_factor_max（影深度マップ高解像度化係数上限）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
        note: "shadow_enable が 0 の場合は実質無関係とみられる（未確認）。",
        unconfirmed: true,
      },
      {
        id: "vc-shadow_maxdynamic",
        item: "shadow_maxdynamic（動的シャドウ最大数）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-csm_enabled",
        item: "csm_enabled（カスケードシャドウマップ）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-csm_cascade_res",
        item: "csm_cascade_res（CSM カスケード解像度）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
        note: "出典で相違（0／64／512）。単体変更の意味は薄いとされる。",
        unconfirmed: true,
      },
      {
        id: "vc-ssao_enabled",
        item: "ssao_enabled（SSAO）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_1],
        note: "全ガイド共通。なお「ssao_quality」というキーは実在が確認できず、実在するのは ssao_enabled / ssao_downsample。",
      },
      {
        id: "vc-ssao_downsample",
        item: "ssao_downsample（SSAO ダウンサンプル率）",
        recommendation: "推奨値 3",
        sources: [GTZ, EA_FORUM_1, STEAM_GUIDE],
        note: "3（GamerTagZero・EAフォーラム）／9（Steamガイド）。ssao_enabled が 0 なら実質無関係（未確認）。",
        unconfirmed: true,
      },
      {
        id: "vc-volumetric_lighting",
        item: "volumetric_lighting（体積照明）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_1],
        note: "全ガイド共通。",
      },
      {
        id: "vc-mat_picmip",
        item: "mat_picmip（テクスチャ解像度の下げ幅）",
        recommendation: "推奨値 1",
        sources: [STEAM_GUIDE, GTZ, EA_FORUM_2],
        note: "1（Steamガイド）／2（GamerTagZero）／4（EAフォーラム、ただし「画質を残すなら触るな」と併記）。上げすぎると視認性が落ちる。",
      },
      {
        id: "vc-r_lod_switch_scale",
        item: "r_lod_switch_scale（LOD 切替距離の倍率）",
        recommendation: "推奨値 0.6",
        sources: [GTZ, STEAM_GUIDE, EA_FORUM_1],
        note: "0.6（GamerTagZero）／0.3（Steamガイド・EAフォーラム）。「エンジン側で最低 0.6 に制限される」は GamerTagZero の単一出典の主張で未確認。",
        unconfirmed: true,
      },
      {
        id: "vc-r_decals",
        item: "r_decals（デカール）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-r_createmodeldecals",
        item: "r_createmodeldecals（モデル上デカールの生成）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-mat_mip_linear",
        item: "mat_mip_linear（ミップマップ フィルタ方式）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
        note: "詳細な仕様は未確認。",
        unconfirmed: true,
      },
      {
        id: "vc-dvs_enable",
        item: "dvs_enable（動的解像度スケーリング）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-dvs_supersample_enable",
        item: "dvs_supersample_enable（DVS スーパーサンプル）",
        recommendation: "推奨値 0",
        sources: [STEAM_GUIDE, GTZ],
      },
      {
        id: "vc-stream_memory",
        item: "stream_memory（テクスチャストリーミング予算）",
        recommendation: "触らない（表示のみ）",
        sources: [GTZ, STEAM_GUIDE, EA_FORUM_2],
        note: "値の単位・解釈が出典で大きく割れる（0／16000／200000）。誤るとテクスチャ読み込み不全やスタッターの原因になるため、アプリではロックしている。",
        unconfirmed: true,
      },
      {
        id: "vc-defaultres",
        item: "defaultres / defaultresheight / gamma / fadeDistScale / configversion",
        recommendation: "触らない（表示のみ・現状維持）",
        sources: [STEAM_GUIDE, GTZ],
        note: "解像度系は実解像度との一致確認のみ。gamma は色調タブで扱う。configversion はゲーム側の互換管理用。",
      },
      {
        id: "vc-sound_volume",
        item: "sound_volume（マスターボリューム）",
        recommendation: "推奨値なし（ゲーム内マスター音量そのもの）",
        sources: [
          { name: "本人の実機 videoconfig.txt で確認（サウンド画面の音量編集対象）" },
        ],
        note: "ゲーム内設定のマスターボリュームはこのキーに保存される（実機の現在値 0.089286）。videoconfig.txt を読み取り専用で保護しているとゲーム内変更が次回起動でリセットされるため、サウンド画面からファイル側で書き換える。",
      },
    ],
  },
  {
    title: "起動オプションの数値効果・推奨",
    entries: [
      {
        id: "lo-+fps_max",
        item: "+fps_max（FPS 上限）",
        recommendation: "値は 1 刻みで上限 fps が変わる。0 で上限なし",
        sources: [
          {
            name: "EA 公式がドキュメント化している起動オプションは実質 +fps_max のみ（まとめ記事）",
            url: "https://optimizer.byens-it.dk/en/blog/apex-legends-launch-options-documented",
          },
          MOVEMENT_WIKI,
          {
            name: "240hz/ApexConfigs（+fps_max 0 で上限解除の記載）",
            url: "https://github.com/240hz/ApexConfigs",
          },
          {
            name: "LevelZero「Apex Legends Best PC Settings」（+fps_max 0 removes the game's internal frame cap）",
            url: "https://levelza.com/guides/apex-legends-best-pc-settings/",
          },
        ],
        note: "上限を決めるだけで性能そのものは上がらない。G-SYNC 等ではリフレッシュレートより少し下が定石とされる。",
      },
      {
        id: "lo-+cl_fovScale",
        item: "+cl_fovScale（視野角の倍率）",
        recommendation: "ゲーム内スライダー換算 FOV ≒ 70 × 倍率（1.55=110 / 1.70=120）",
        sources: [
          MOVEMENT_WIKI,
          {
            name: "DEAFPS CONFIG（1.55 = 110FOV | 1.7 = 120FOV）",
            url: "https://pastebin.com/Gvq3F6zX",
          },
          {
            name: "ToolMarble 換算ツール（real 4:3 horizontal view is 70 times that value）",
            url: "https://toolmarble.com/gaming/sensitivity-converter/apex-legends",
          },
          {
            name: "PlayerManual（16:9 実水平 FOV: 1.55 で約 123.3°）",
            url: "https://playermanual.com/games/apex-legends/maps-and-settings/best-apex-pc-ps5-and-xbox-fps-fov-and-audio-settings/",
          },
          { name: "mouse-sensitivity.com の計算値報告（1.70 で約 129°。換算方式依存のため「約」表記）" },
        ],
      },
      {
        id: "lo--novid",
        item: "-novid（イントロ動画スキップ）",
        recommendation: "—",
        sources: [MOVEMENT_WIKI],
      },
      {
        id: "lo--preload",
        item: "-preload（事前読み込み）",
        recommendation: "—",
        sources: [
          {
            name: "240hz/ApexConfigs（古いシステムではスタッター報告あり）",
            url: "https://github.com/240hz/ApexConfigs",
          },
        ],
        note: "効果は環境依存。",
      },
      {
        id: "lo--high",
        item: "-high（プロセス優先度「高」）",
        recommendation: "—（両論あり）",
        sources: [
          { name: "games.gg の起動オプション表（優先度を高にする指定）" },
          {
            name: "innovative-production.jp の DX12 前提ガイド（-high は外す推奨）",
            url: "https://innovative-production.jp/en/news/apex-legends-low-latency-visibility-audio-sensitivity-bible",
          },
        ],
        note: "近年の DX12 前提ガイドでは「外す」推奨もあり、両論を併記している。",
      },
      {
        id: "lo-+cl_ragdoll_collide",
        item: "+cl_ragdoll_collide 0（ラグドール衝突を切る）",
        recommendation: "値 0",
        sources: [{ name: "games.gg の起動オプション表" }],
      },
      {
        id: "lo-r_shadowrendertotexture",
        item: "r_shadowrendertotexture 0（影のテクスチャレンダリングを切る）",
        recommendation: "値 0",
        sources: [
          {
            name: "GamesFuze「Best Apex Legends Settings for Season 29」等の視認性系推奨構成",
            url: "https://gamesfuze.com/how-to/best-apex-legends-settings-for-season-29-visibility-fps/",
          },
        ],
        note: "視認性系の推奨構成に広く含まれるが、精密な仕様説明は未確認。先頭記号なしの cvar 形式。",
        unconfirmed: true,
      },
      {
        id: "lo-+mat_vignette_enable",
        item: "+mat_vignette_enable 0 / +cl_muzzleflash_dlight_st 0",
        recommendation: "値 0",
        sources: [
          {
            name: "EA 公式フォーラムの autoexec 実例（0 無効化系 cvar の実ダンプ）",
            url: "https://forums.ea.com/t5/s/tghpe58374/attachments/tghpe58374/apex-legends-general-discussion-en/254768/1/autoexec.txt",
          },
        ],
      },
      {
        id: "lo-+viewmodelShake",
        item: "+viewmodelShake 0 / +hud_setting_adsDof 0 / +dof_enable 0 / +mat_screen_blur_enabled 0",
        recommendation: "値 0",
        sources: [{ name: "Scribd の autoexec ガイド群（実例に頻出する無効化系）" }],
        note: "名前からの機能説明以上の精密仕様は未確認。",
        unconfirmed: true,
      },
      {
        id: "lo-+mat_motion_blur_percent_of_screen_max",
        item: "+mat_motion_blur_percent_of_screen_max（モーションブラーの強さ）",
        recommendation: "値 0 で無効",
        sources: [],
        note: "値と実効ブラー量の精密な対応は未確認。",
        unconfirmed: true,
      },
      {
        id: "lo-+noise_filter_scale",
        item: "+noise_filter_scale（フィルムグレインの強さ）",
        recommendation: "値 0 で無効（範囲は 0.0〜1.0 とした）",
        sources: [],
        note: "既定値・上限の公式資料は未確認。",
        unconfirmed: true,
      },
      {
        id: "lo-+cl_new_impact_effects",
        item: "+cl_new_impact_effects（着弾エフェクト方式）",
        recommendation: "値 0",
        sources: [],
        note: "0/1 で描画が具体的にどう変わるかの検証記事は見つからなかった。効果は断定しない。",
        unconfirmed: true,
      },
      {
        id: "lo--w",
        item: "-w / -h（起動時解像度）",
        recommendation: "値がそのまま描画解像度のピクセル数になる",
        sources: [],
        note: "解像度指定そのもので、効果は値の定義どおり。ゲーム内設定で解像度を選ぶ場合は不要。",
      },
      {
        id: "lo--nojoy",
        item: "-nojoy（ジョイスティック初期化を無効化）",
        recommendation: "—",
        sources: [],
        note: "Source 系エンジン共通の一般的な説明。Apex 固有の検証記事は未確認。",
        unconfirmed: true,
      },
    ],
  },
  {
    title: "その他の推奨値・基準",
    entries: [
      {
        id: "other-color-defaults",
        item: "色調の既定値（バイブランス 50 / Gamma 1.00）",
        recommendation: "バイブランス 50 が NVIDIA コントロールパネルの既定相当",
        sources: [{ name: "NVIDIA コントロールパネルのデジタルバイブランス既定（50）" }],
        note: "アプリのスライダー範囲（0〜100）も同パネル準拠。",
      },
      {
        id: "other-nvapi-dvc",
        item: "色調 NVAPI（DVC）の関数 ID・構造体",
        recommendation: "—",
        sources: [{ name: "実働実装 ApexStudio の nvapi_dvc.rs / NvAPIWrapper の dual-path 実装（照合記録は research/nvapi-dvc-verification.md）" }],
        note: "DVC Ex 系は NVIDIA 公開ヘッダーに無い非公開系。実機での最終確認は未実施。",
        unconfirmed: true,
      },
    ],
  },
];

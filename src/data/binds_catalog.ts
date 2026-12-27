// バインド用コマンド／キーのカタログ。
// 収録基準：実在を確認できたものだけ（裏取りの詳細は research/binds-catalog.md）。
// 主な正本は次の3点の突き合わせ：
//   (a) config_default_pc.cfg（デフォルトバインド一覧、カテゴリと英語説明つき）
//   (b) 利用者本人の現行 settings.cfg に実在するコマンド群
//   (c) 公開されている実 settings.cfg ダンプ（240hz/ApexConfigs 等）
// 注意：後退は +back ではなく +backward、武器切替は +weaponCycle（キャメルケース）、
// ウルトは +offhand2 ではなく +offhand4 が実ダンプでの表記。
// +scriptCommand1 / 6 / 7 は実在するが用途の裏取りが取れていないため収録しない
// （手打ち欄から自由入力できる）。

export interface BindCommandMeta {
  command: string;
  label: string;
  desc: string;
  group: string;
}

/** +ability の番号とデフォルト pad ボタンの対応 */
export const ABILITY_BUTTONS: { index: number; key: string; label: string }[] = [
  { index: 0, key: "A_BUTTON", label: "Aボタン" },
  { index: 1, key: "B_BUTTON", label: "Bボタン" },
  { index: 2, key: "X_BUTTON", label: "Xボタン" },
  { index: 3, key: "Y_BUTTON", label: "Yボタン" },
  { index: 4, key: "L_TRIGGER", label: "LT（L_TRIGGER）" },
  { index: 5, key: "R_TRIGGER", label: "RT（R_TRIGGER）" },
  { index: 6, key: "L_SHOULDER", label: "LB（L_SHOULDER）" },
  { index: 7, key: "R_SHOULDER", label: "RB（R_SHOULDER）" },
  { index: 8, key: "STICK1", label: "左スティック押し込み（STICK1）" },
  { index: 9, key: "STICK2", label: "右スティック押し込み（STICK2）" },
  { index: 10, key: "UP", label: "十字キー上（UP）" },
  { index: 11, key: "DOWN", label: "十字キー下（DOWN）" },
  { index: 12, key: "LEFT", label: "十字キー左（LEFT）" },
  { index: 13, key: "RIGHT", label: "十字キー右（RIGHT）" },
  { index: 14, key: "BACK", label: "BACKボタン" },
];

export const BIND_GROUPS = [
  "移動",
  "戦闘",
  "コミュニケーション",
  "メニュー",
  "ユーティリティ",
  "観戦",
  "pad アビリティ（押した時）",
  "pad アビリティ（長押し）",
] as const;

export const BIND_COMMANDS: BindCommandMeta[] = [
  // ---------- 移動（config_default_pc.cfg の MOVEMENT） ----------
  { command: "+forward", label: "前進", desc: "前に移動します。", group: "移動" },
  { command: "+backward", label: "後退", desc: "後ろに移動します（+back ではありません）。", group: "移動" },
  { command: "+moveleft", label: "左移動", desc: "左に移動します。", group: "移動" },
  { command: "+moveright", label: "右移動", desc: "右に移動します。", group: "移動" },
  { command: "+jump", label: "ジャンプ", desc: "ジャンプします。ホイール割り当てでバニーホップ等にも使われます。", group: "移動" },
  { command: "+speed", label: "スプリント", desc: "スプリントします。config_default_pc.cfg では LSHIFT の「Active sprint」がこのコマンドです。", group: "移動" },
  { command: "+walk", label: "歩き", desc: "歩き移動。オートスプリント使用時に Shift へ割り当てる例が Movement Wiki に掲載されています。", group: "移動" },
  { command: "+duck", label: "しゃがみ", desc: "しゃがみ／スライディング（ホールド系）です。", group: "移動" },
  { command: "+toggle_duck", label: "しゃがみ（トグル）", desc: "押すたびにしゃがみ状態を切り替えます。デフォルトは C キーです。", group: "移動" },
  {
    command: "+dodge",
    label: "移動アビリティ",
    desc: "レジェンドの移動系アビリティ専用バインドです。対象：アッシュのダッシュ、スパローの二段ジャンプ、ヴァルキリーのジェットパック、ライフラインの滑空、ジャンプパッドの二段ジャンプ、マントルブースト。ゲーム内で L キーへ割り当てた際に settings.cfg へ「+dodge」と書き出されることを実機で確認済みです。",
    group: "移動",
  },
  { command: "+use", label: "インタラクト", desc: "拾う／開ける／蘇生などのインタラクトです。", group: "移動" },
  { command: "+use_long", label: "インタラクト（長押し系）", desc: "長押しインタラクト側のコマンド。実例では +use と複合で使われています。", group: "移動" },
  { command: "+use_alt", label: "代替インタラクト", desc: "状況依存の代替インタラクトです。デフォルトは X キー（Alt-interact）です。", group: "移動" },

  // ---------- 戦闘（COMBAT） ----------
  { command: "+attack", label: "攻撃", desc: "射撃します。", group: "戦闘" },
  { command: "+melee", label: "格闘", desc: "格闘攻撃をします。", group: "戦闘" },
  { command: "+reload", label: "リロード", desc: "武器をリロードします。", group: "戦闘" },
  { command: "+zoom", label: "ADS（照準）", desc: "照準を覗きます（ホールド系）。本人の設定では MOUSE2 がこのコマンドです。", group: "戦闘" },
  { command: "+toggle_zoom", label: "ADS（トグル）", desc: "押すたびに ADS を切り替えます。config_default_pc.cfg では MOUSE2 がこのコマンドです。", group: "戦闘" },
  { command: "+weaponCycle", label: "武器切替", desc: "武器1⇔武器2を切り替えます（実表記はキャメルケースです。config_default_pc.cfg 側は小文字の +weaponcycle 表記）。", group: "戦闘" },
  { command: "weaponSelectPrimary0", label: "武器スロット1を選択", desc: "デフォルトは 1 キー（Select primary slot 0）。", group: "戦闘" },
  { command: "weaponSelectPrimary1", label: "武器スロット2を選択", desc: "デフォルトは 2 キー（Select primary slot 1）。", group: "戦闘" },
  { command: "weaponSelectPrimary2", label: "武器スロット3を選択", desc: "デフォルトは 3 キー（Select primary slot 2）。本人の設定では MWHEELDOWN に割り当てられています。", group: "戦闘" },
  { command: "weaponSelectOrdnance", label: "グレネード選択／切替", desc: "グレネード類の選択・切替です。デフォルトは G キー（Select/cycle ordnance）。", group: "戦闘" },
  { command: "+strafe", label: "グレネードホイール（長押し）", desc: "デフォルトでは G キーの長押し（bind_held）でグレネードホイールを開きます（Ordnance wheel (hold)）。", group: "戦闘" },
  { command: "+offhand1", label: "戦術アビリティ", desc: "戦術アビリティ（デフォルト Q）です。", group: "戦闘" },
  { command: "+offhand4", label: "アルティメット", desc: "アルティメット（デフォルト Z）です。実ダンプで確認した表記はこちらです。", group: "戦闘" },
  { command: "+scriptCommand4", label: "スマート回復", desc: "状況に応じた回復アイテムを自動で選んで使います。デフォルトは 4 キー（タップ）。config_default_pc.cfg の注記は「Smart heal」。", group: "戦闘" },
  { command: "+scriptCommand2", label: "回復ホイール（長押し）", desc: "デフォルトでは 4 キーの長押し（bind_held）で回復ホイールを開きます（Medpack wheel (hold)）。", group: "戦闘" },
  { command: "use_consumable HEALTH_SMALL", label: "注射器を使う", desc: "注射器をすぐ使います。デフォルトは 5 キー（Quick-use medpack (syringe)）。", group: "戦闘" },
  { command: "use_consumable HEALTH_LARGE", label: "医療キットを使う", desc: "医療キットをすぐ使います。デフォルトは 6 キー（Quick-use medpack (med kit)）。", group: "戦闘" },
  { command: "use_consumable SHIELD_SMALL", label: "シールドセルを使う", desc: "シールドセルをすぐ使います。デフォルトは 7 キー（Quick-use medpack (shield cell)）。", group: "戦闘" },
  { command: "use_consumable SHIELD_LARGE", label: "シールドバッテリーを使う", desc: "シールドバッテリーをすぐ使います。デフォルトは 8 キー（Quick-use medpack (shield battery)）。", group: "戦闘" },
  { command: "use_consumable PHOENIX_KIT", label: "フェニックスキットを使う", desc: "フェニックスキットをすぐ使います。デフォルトは 9 キー（Quick-use medpack (phoenix kit)）。", group: "戦闘" },
  { command: "+scriptCommand3", label: "射撃モード切替", desc: "単発／バースト／フルオートを切り替えます。デフォルトは B キー（Cycle fire-mode）。", group: "戦闘" },
  { command: "+scriptCommand5", label: "ガンシールド切替（ジブラルタル）", desc: "デフォルトは H キー。config_default_pc.cfg の注記は「Only used for Gibraltar's gun shield」（ジブラルタルのガンシールド専用）。", group: "戦闘" },

  // ---------- コミュニケーション（COMMS） ----------
  { command: "+ping", label: "ピン", desc: "タップでピン、長押しでピンホイールです。デフォルトは MOUSE3（Ping (tap or hold)）。", group: "コミュニケーション" },
  { command: "ping_specific_type ENEMY", label: "敵ピン", desc: "敵ピン専用の指定です。デフォルトは F キー（Ping enemy）。", group: "コミュニケーション" },
  { command: "+pushtotalk", label: "プッシュトゥトーク", desc: "押している間だけボイスチャットを送信します。デフォルトは T キー（Push-to-talk）。", group: "コミュニケーション" },
  { command: "say_team", label: "チームチャット", desc: "チームテキストチャットを開きます。デフォルトは ENTER（Team text chat）。", group: "コミュニケーション" },
  { command: "chat_wheel", label: "クイックチャットホイール", desc: "デフォルトは F1（Quick-chat）。本人の設定では B キーに割り当てられています。", group: "コミュニケーション" },

  // ---------- メニュー（MENUS） ----------
  { command: "toggle_inventory", label: "インベントリ", desc: "インベントリの表示を切り替えます。デフォルトは TAB（Toggle inventory）。", group: "メニュー" },
  { command: "toggle_map", label: "マップ", desc: "マップの表示を切り替えます。デフォルトは M（Toggle map）。", group: "メニュー" },
  { command: "ingamemenu_activate", label: "システムメニュー", desc: "システムメニューを開きます。デフォルトは ESCAPE（Toggle system menu）。", group: "メニュー" },

  // ---------- ユーティリティ（UTILITY） ----------
  { command: "weapon_inspect", label: "武器を見る", desc: "武器のインスペクト（鑑賞）モーションです。デフォルトは N（Inspect weapon）。", group: "ユーティリティ" },
  { command: "screenshot", label: "スクリーンショット", desc: "ゲーム内スクリーンショットを撮ります。本人の設定では F11 に割り当てられています。", group: "ユーティリティ" },
  { command: "jpeg", label: "スクリーンショット（jpeg）", desc: "jpeg 形式でスクリーンショットを撮ります。デフォルトは F12（Take screenshot）。", group: "ユーティリティ" },

  // ---------- 観戦（本人の settings.cfg に実在） ----------
  { command: "in_spec_teamplayer1", label: "観戦：味方プレイヤー1", desc: "観戦時に味方プレイヤー1へ切り替えます。本人の設定では J キーです。", group: "観戦" },
  { command: "in_spec_teamplayer2", label: "観戦：味方プレイヤー2", desc: "観戦時に味方プレイヤー2へ切り替えます。本人の設定では K キーです。", group: "観戦" },
  { command: "in_spec_prev", label: "観戦：前のプレイヤー", desc: "本人の設定では KP_DOWNARROW です。", group: "観戦" },
  { command: "in_spec_next", label: "観戦：次のプレイヤー", desc: "本人の設定では KP_UPARROW です。", group: "観戦" },
  { command: "in_spec_prev_team", label: "観戦：前のチーム", desc: "本人の設定では KP_LEFTARROW です。", group: "観戦" },
  { command: "in_spec_next_team", label: "観戦：次のチーム", desc: "本人の設定では KP_RIGHTARROW です。", group: "観戦" },
  { command: "in_spec_mode", label: "観戦：モード切替", desc: "観戦カメラのモードを切り替えます。本人の設定では KP_5 です。", group: "観戦" },
  { command: "in_spec_kill_leader", label: "観戦：キルリーダー", desc: "キルリーダーを追います。本人の設定では KP_END です。", group: "観戦" },
  { command: "in_spec_closest_enemy", label: "観戦：最寄りの敵", desc: "本人の設定では KP_PGDN です。", group: "観戦" },
  { command: "in_spec_closest_player", label: "観戦：最寄りのプレイヤー", desc: "本人の設定では KP_PGUP です。", group: "観戦" },
  { command: "in_spec_last_attacker", label: "観戦：最後の攻撃者", desc: "本人の設定では KP_HOME です。", group: "観戦" },
  { command: "in_spec_chasecam_zoom_in", label: "観戦：チェイスカム ズームイン", desc: "本人の設定では KP_PLUS です。", group: "観戦" },
  { command: "in_spec_chasecam_zoom_out", label: "観戦：チェイスカム ズームアウト", desc: "本人の設定では KP_MINUS です。", group: "観戦" },
  { command: "in_spec_toggle_ui", label: "観戦：UI表示切替", desc: "本人の設定では KP_DEL です。", group: "観戦" },
  { command: "in_spec_toggle_obituary", label: "観戦：戦況表示切替", desc: "本人の設定では INS です。", group: "観戦" },
  { command: "toggle_observer_player_tags", label: "観戦：プレイヤータグ表示切替", desc: "本人の設定では KP_SLASH です。", group: "観戦" },
  { command: "toggle_observer_highlight", label: "観戦：ハイライト表示切替", desc: "本人の設定では KP_MULTIPLY です。", group: "観戦" },
  { command: "toggle_observer_ring_survey", label: "観戦：リング表示切替", desc: "本人の設定では = キーです。", group: "観戦" },
  { command: "miles_insert_bug_marker", label: "バグマーカー挿入（開発用）", desc: "サウンド（Miles）系の開発用マーカーです。通常プレイでは使いません。本人の設定では F8 に割り当てられています。", group: "観戦" },

  // ---------- pad アビリティ ----------
  // pad ボタンは settings.cfg 上では +ability N（押した時）／+ability_held N（長押し）
  // という汎用アビリティ枠に割り当てられている。デフォルトのボタン対応は
  // A=0、B=1、X=2、Y=3、LT=4、RT=5、LB=6、RB=7、STICK1=8、STICK2=9、
  // UP=10、DOWN=11、LEFT=12、RIGHT=13、BACK=14（本人の settings.cfg で確認）。
  // キーボードのキーに +ability N を割り当てると、その pad ボタンの動作を
  // キーから出すことができる。
  // 監査上の例外：+ability_held 14 は収録しない。本人の settings.cfg では
  // BACK の長押しが say_team に割り当てられており、ダンプ／config_default／
  // settings のいずれでも +ability_held 14 の実在を確認できないため
  // （詳細は research/binds-catalog.md の監査節）。手打ち欄からは入力できる。
  ...ABILITY_BUTTONS.map(
    (b): BindCommandMeta => ({
      command: `+ability ${b.index}`,
      label: `アビリティ枠 ${b.index}（デフォルト：${b.label}）`,
      desc: `pad 用アビリティ枠（押した時）。デフォルト配置では ${b.label} に割り当てられています。キーボードのキーに割り当てると、その pad ボタンの動作をキーから出せます。`,
      group: "pad アビリティ（押した時）",
    }),
  ),
  ...ABILITY_BUTTONS.filter((b) => b.index !== 14).map(
    (b): BindCommandMeta => ({
      command: `+ability_held ${b.index}`,
      label: `アビリティ枠 ${b.index} 長押し（デフォルト：${b.label}）`,
      desc: `pad 用アビリティ枠（長押し）。デフォルト配置では ${b.label} の長押しに割り当てられています。種別「長押し（bind_held_US_standard）」で使います。`,
      group: "pad アビリティ（長押し）",
    }),
  ),
];

export interface BindKeyMeta {
  key: string;
  label: string;
  /** キーの分類（例：「マウス」）。キー選択チップのグルーピング用。 */
  group?: string;
}

/** キー側カタログ（pad ボタン名）。キー入力欄へそのまま入る名前。 */
export const BIND_KEYS_PAD: BindKeyMeta[] = [
  { key: "A_BUTTON", label: "Aボタン" },
  { key: "B_BUTTON", label: "Bボタン" },
  { key: "X_BUTTON", label: "Xボタン" },
  { key: "Y_BUTTON", label: "Yボタン" },
  { key: "L_SHOULDER", label: "LB" },
  { key: "R_SHOULDER", label: "RB" },
  { key: "L_TRIGGER", label: "LT" },
  { key: "R_TRIGGER", label: "RT" },
  { key: "STICK1", label: "左スティック押し込み" },
  { key: "STICK2", label: "右スティック押し込み" },
  { key: "BACK", label: "BACK" },
  { key: "START", label: "START" },
  { key: "UP", label: "十字キー上" },
  { key: "DOWN", label: "十字キー下" },
  { key: "LEFT", label: "十字キー左" },
  { key: "RIGHT", label: "十字キー右" },
];

/** キー側カタログ（マウス系）。いずれも本人の settings.cfg／実ダンプ／
 *  config_default_pc.cfg で実在を確認済みのキー名のみ（MOUSE6 以降は
 *  裏取りできていないため収録しない）。 */
export const BIND_KEYS_MOUSE: BindKeyMeta[] = [
  { key: "MOUSE1", label: "左ボタン（MOUSE1）", group: "マウス" },
  { key: "MOUSE2", label: "右ボタン（MOUSE2）", group: "マウス" },
  { key: "MOUSE3", label: "中央ボタン／ホイールクリック（MOUSE3）", group: "マウス" },
  { key: "MOUSE4", label: "サイドボタン手前（MOUSE4）", group: "マウス" },
  { key: "MOUSE5", label: "サイドボタン奥（MOUSE5）", group: "マウス" },
  { key: "MWHEELUP", label: "ホイール上（MWHEELUP）", group: "マウス" },
  { key: "MWHEELDOWN", label: "ホイール下（MWHEELDOWN）", group: "マウス" },
];

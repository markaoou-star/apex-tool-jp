// バインド用コマンドのカタログ。
// 収録基準：公開されている実 settings.cfg / config 例で実在を確認できたものだけ。
// 裏取りの詳細は research/binds-catalog.md を参照。
// 注意：後退は +back ではなく +backward、武器切替は +weaponCycle（キャメルケース）、
// ウルトは +offhand2 ではなく +offhand4 が実ダンプでの表記。

export interface BindCommandMeta {
  command: string;
  label: string;
  desc: string;
}

export const BIND_COMMANDS: BindCommandMeta[] = [
  { command: "+forward", label: "前進", desc: "前に移動します。" },
  { command: "+backward", label: "後退", desc: "後ろに移動します。" },
  { command: "+moveleft", label: "左移動", desc: "左に移動します。" },
  { command: "+moveright", label: "右移動", desc: "右に移動します。" },
  { command: "+jump", label: "ジャンプ", desc: "ジャンプします。ホイール割り当てでバニーホップ等にも使われます。" },
  { command: "+duck", label: "しゃがみ", desc: "しゃがみ／スライディング（ホールド系）です。" },
  { command: "+speed", label: "スプリント", desc: "スプリントします。" },
  { command: "+walk", label: "歩き", desc: "歩き移動。オートスプリント使用時に Shift へ割り当てる例が Movement Wiki に掲載されています。" },
  { command: "+use", label: "インタラクト", desc: "拾う／開ける／蘇生などのインタラクトです。" },
  { command: "+use_long", label: "インタラクト（長押し系）", desc: "長押しインタラクト側のコマンド。実例では +use と複合で使われています。" },
  { command: "+reload", label: "リロード", desc: "武器をリロードします。" },
  { command: "+attack", label: "攻撃", desc: "射撃します。" },
  { command: "+zoom", label: "ADS（照準）", desc: "照準を覗きます。" },
  { command: "+weaponCycle", label: "武器切替", desc: "武器1⇔武器2を切り替えます（実表記はキャメルケースです）。" },
  { command: "+melee", label: "格闘", desc: "格闘攻撃をします。" },
  { command: "+offhand1", label: "戦術アビリティ", desc: "戦術アビリティ（デフォルト Q）です。" },
  { command: "+offhand4", label: "アルティメット", desc: "アルティメット（デフォルト Z）です。実ダンプで確認した表記はこちらです。" },
];

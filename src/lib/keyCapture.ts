// 「キーを押して選択」モード用の変換表。
// ブラウザの KeyboardEvent / MouseEvent / WheelEvent から、Apex の
// settings.cfg で使うキー名（LSHIFT、SPACE、MOUSE4、MWHEELUP 等）へ変換する。
// 変換できないものは null を返し、UI 側で「対応表に無いので手入力を」と案内する。

/** マウスボタン番号（MouseEvent.button）→ cfg キー名 */
export function mouseButtonToCfgKey(button: number): string | null {
  switch (button) {
    case 0:
      return "MOUSE1"; // 左
    case 1:
      return "MOUSE3"; // 中央（ホイールクリック）
    case 2:
      return "MOUSE2"; // 右
    case 3:
      return "MOUSE4"; // サイド手前（戻る）
    case 4:
      return "MOUSE5"; // サイド奥（進む）
    default:
      return null;
  }
}

/** ホイールの方向（WheelEvent.deltaY）→ cfg キー名 */
export function wheelDirectionToCfgKey(deltaY: number): string | null {
  if (deltaY < 0) return "MWHEELUP";
  if (deltaY > 0) return "MWHEELDOWN";
  return null;
}

/** event.code → cfg キー名（固定対応分） */
const CODE_TO_CFG: Record<string, string> = {
  Space: "SPACE",
  Enter: "ENTER",
  Tab: "TAB",
  Escape: "ESCAPE",
  ShiftLeft: "LSHIFT",
  ShiftRight: "RSHIFT",
  ControlLeft: "LCTRL",
  ControlRight: "RCTRL",
  AltLeft: "LALT",
  AltRight: "RALT",
  Insert: "INS",
  Delete: "DEL",
  Home: "HOME",
  End: "END",
  PageUp: "PGUP",
  PageDown: "PGDN",
  // キーボードの矢印キー。pad の十字キー（UP/DOWN/LEFT/RIGHT）とは別物。
  ArrowUp: "UPARROW",
  ArrowDown: "DOWNARROW",
  ArrowLeft: "LEFTARROW",
  ArrowRight: "RIGHTARROW",
  Backspace: "BACKSPACE",
  CapsLock: "CAPSLOCK",
  // 記号キーは US 配列前提で文字そのものを使う（「=」は本人の settings.cfg で実例あり）
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
  // テンキーの演算子類（NumLock 状態によらず e.key が安定しているもの）
  NumpadDivide: "KP_SLASH",
  NumpadMultiply: "KP_MULTIPLY",
  NumpadSubtract: "KP_MINUS",
  NumpadAdd: "KP_PLUS",
  // テンキーの「.」は NumLock ON で "."、OFF で Delete。どちらも KP_DEL 扱い。
  NumpadDecimal: "KP_DEL",
};

/** テンキー数字（NumLock OFF 時）の e.key → cfg キー名。
 *  NumLock ON 時は数字として入力されるが、その cfg 表記は裏取りできて
 *  いないため変換しない（null を返して手入力に誘導する）。 */
const NUMPAD_NAV_TO_CFG: Record<string, string> = {
  End: "KP_END", // Numpad1
  ArrowDown: "KP_DOWNARROW", // Numpad2
  PageDown: "KP_PGDN", // Numpad3
  ArrowLeft: "KP_LEFTARROW", // Numpad4
  Clear: "KP_5", // Numpad5
  ArrowRight: "KP_RIGHTARROW", // Numpad6
  Home: "KP_HOME", // Numpad7
  ArrowUp: "KP_UPARROW", // Numpad8
  PageUp: "KP_PGUP", // Numpad9
};

/** キーボードイベント → cfg キー名。変換できなければ null。 */
export function keyboardEventToCfgKey(e: KeyboardEvent): string | null {
  const code = e.code;
  const fixed = CODE_TO_CFG[code];
  if (fixed) return fixed;

  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];

  const digit = /^Digit([0-9])$/.exec(code);
  if (digit) return digit[1];

  const fn = /^F([1-9]|1[0-2])$/.exec(code);
  if (fn) return code; // F1〜F12

  if (/^Numpad[0-9]$/.test(code)) {
    return NUMPAD_NAV_TO_CFG[e.key] ?? null;
  }

  return null;
}

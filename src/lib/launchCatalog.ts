import catalogJson from "../data/launch_options.json";

export interface CatalogItem {
  code: string;
  name: string;
  kind: "switch" | "number";
  group: string;
  description: string;
  /** switch で、コードの後に固定値を伴う場合（例: "+viewmodelShake 0"） */
  emitValue?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number;
  effectNote?: string;
  verified: boolean;
}

export const LAUNCH_CATALOG: CatalogItem[] = catalogJson.items as CatalogItem[];

export interface BuilderState {
  /** switch の有効/無効（code -> on） */
  switches: Record<string, boolean>;
  /** number の有効/無効（code -> on） */
  numbersEnabled: Record<string, boolean>;
  /** number の値（code -> 文字列のまま保持） */
  numbers: Record<string, string>;
  /** カタログに無いトークン列（そのまま末尾に保持する） */
  extras: string[];
}

function tokenize(s: string): string[] {
  return s.split(/\s+/).filter((t) => t.length > 0);
}

const byCode = new Map(LAUNCH_CATALOG.map((i) => [i.code, i]));

/** 起動オプション文字列をビルダー状態へ分解する。解釈できない部分は extras に残す。 */
export function parseLaunchOptions(s: string): BuilderState {
  const tokens = tokenize(s);
  const state: BuilderState = {
    switches: {},
    numbersEnabled: {},
    numbers: {},
    extras: [],
  };
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    const item = byCode.get(tok);
    if (!item) {
      state.extras.push(tok);
      i += 1;
      continue;
    }
    if (item.kind === "switch") {
      if (item.emitValue !== undefined) {
        // 値トークンを伴うスイッチ: 次トークンが数値なら消費する
        if (i + 1 < tokens.length && /^-?[\d.]+$/.test(tokens[i + 1])) {
          state.switches[item.code] = tokens[i + 1] === item.emitValue;
          if (!state.switches[item.code]) {
            // 想定外の値（例: 1）だった場合は extras に残して情報を落とさない
            state.extras.push(tok, tokens[i + 1]);
            delete state.switches[item.code];
          }
          i += 2;
        } else {
          state.switches[item.code] = true;
          i += 1;
        }
      } else {
        state.switches[item.code] = true;
        i += 1;
      }
    } else {
      // number: 次トークンが数値なら値として取り込む
      if (i + 1 < tokens.length && /^-?[\d.]+$/.test(tokens[i + 1])) {
        state.numbersEnabled[item.code] = true;
        state.numbers[item.code] = tokens[i + 1];
        i += 2;
      } else {
        state.extras.push(tok);
        i += 1;
      }
    }
  }
  return state;
}

/** ビルダー状態から起動オプション文字列を生成する。 */
export function buildLaunchOptions(state: BuilderState): string {
  const parts: string[] = [];
  for (const item of LAUNCH_CATALOG) {
    if (item.kind === "switch") {
      if (state.switches[item.code]) {
        parts.push(item.code);
        if (item.emitValue !== undefined) parts.push(item.emitValue);
      }
    } else if (state.numbersEnabled[item.code]) {
      const v = state.numbers[item.code];
      if (v !== undefined && v !== "") parts.push(item.code, v);
    }
  }
  parts.push(...state.extras);
  return parts.join(" ");
}

/** +cl_fovScale の値から、ゲーム内スライダー換算 FOV を返す（70 × 倍率）。 */
export function fovSliderEquivalent(scale: number): number {
  return Math.round(70 * scale);
}

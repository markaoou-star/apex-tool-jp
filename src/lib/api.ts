import { invoke } from "@tauri-apps/api/core";

// ---------- videoconfig（今後追加予定） ----------
export interface VideoConfigInfo {
  path: string;
  exists: boolean;
  readonly: boolean;
  content: string;
  settings: Record<string, string>;
}

export const vcRead = (path?: string) =>
  invoke<VideoConfigInfo>("vc_read", { path: path ?? null });
export const vcWrite = (content: string, makeReadonly: boolean, path?: string) =>
  invoke<string>("vc_write", { path: path ?? null, content, makeReadonly });
export const vcApplySettings = (
  patch: Record<string, string>,
  makeReadonly: boolean,
  path?: string,
) =>
  invoke<VideoConfigInfo>("vc_apply_settings", {
    path: path ?? null,
    patch,
    makeReadonly,
  });
export const vcSetReadonly = (flag: boolean, path?: string) =>
  invoke<void>("vc_set_readonly", { path: path ?? null, flag });
export const vcBackup = (path?: string) =>
  invoke<string>("vc_backup", { path: path ?? null });

// ---------- バインド編集（settings.cfg） ----------
export interface BindEntry {
  /** "standard"（押した時） | "held"（長押し） */
  kind: string;
  key: string;
  commands: string;
  slot: number | null;
  line_index: number;
}

export interface BindsState {
  path: string;
  exists: boolean;
  readonly: boolean;
  binds: BindEntry[];
}

export const bindsGetState = (path?: string) =>
  invoke<BindsState>("binds_get_state", { path: path ?? null });
export const bindsSetBind = (
  args: {
    kind: string;
    key: string;
    commands: string;
    slot?: number | null;
    lineIndex?: number | null;
    makeReadonly: boolean;
    force: boolean;
  },
  path?: string,
) =>
  invoke<[BindsState, string]>("binds_set_bind", {
    path: path ?? null,
    kind: args.kind,
    key: args.key,
    commands: args.commands,
    slot: args.slot ?? null,
    lineIndex: args.lineIndex ?? null,
    makeReadonly: args.makeReadonly,
    force: args.force,
  });
export const bindsRemoveBind = (
  lineIndex: number,
  makeReadonly: boolean,
  force: boolean,
  path?: string,
) =>
  invoke<[BindsState, string]>("binds_remove_bind", {
    path: path ?? null,
    lineIndex,
    makeReadonly,
    force,
  });
export const bindsSetReadonly = (flag: boolean, path?: string) =>
  invoke<void>("binds_set_readonly", { path: path ?? null, flag });
export const bindsBackup = (path?: string) =>
  invoke<string>("binds_backup", { path: path ?? null });

// ---------- Steam 起動オプション（v0.1.0 の中核機能） ----------
export interface LaunchOptionsInfo {
  path: string;
  options: string | null;
}

export interface BackupInfo {
  path: string;
  file_name: string;
  modified_unix: number;
}

export interface Preset {
  id: string;
  name: string;
  options: string;
  builtin: boolean;
}

export const steamFindLocalconfig = (steamRoot?: string) =>
  invoke<string>("steam_find_localconfig", { steamRoot: steamRoot ?? null });
export const steamGetLaunchOptions = (steamRoot?: string) =>
  invoke<LaunchOptionsInfo>("steam_get_launch_options", {
    steamRoot: steamRoot ?? null,
  });
export const steamSetLaunchOptions = (value: string, steamRoot?: string) =>
  invoke<string>("steam_set_launch_options", {
    steamRoot: steamRoot ?? null,
    value,
  });
export const steamIsRunning = () => invoke<boolean>("steam_is_running");
export const steamShutdown = (steamRoot?: string) =>
  invoke<void>("steam_shutdown", { steamRoot: steamRoot ?? null });
export const steamLaunch = (steamRoot?: string) =>
  invoke<void>("steam_launch", { steamRoot: steamRoot ?? null });
export const steamListBackups = (steamRoot?: string) =>
  invoke<BackupInfo[]>("steam_list_backups", { steamRoot: steamRoot ?? null });
export const steamRestoreBackup = (backupPath: string, steamRoot?: string) =>
  invoke<string>("steam_restore_backup", {
    steamRoot: steamRoot ?? null,
    backupPath,
  });
export const steamListPresets = () => invoke<Preset[]>("steam_list_presets");
export const steamSavePreset = (name: string, options: string) =>
  invoke<Preset>("steam_save_preset", { name, options });
export const steamDeletePreset = (id: string) =>
  invoke<void>("steam_delete_preset", { id });
export const steamApplyPreset = (id: string, steamRoot?: string) =>
  invoke<string>("steam_apply_preset", {
    steamRoot: steamRoot ?? null,
    id,
  });

// ---------- 色調（デジタルバイブランス / Gamma） ----------
export interface ColorSettings {
  digital_vibrance: number;
  gamma: number;
}

export interface ColorState {
  current: ColorSettings;
  original: ColorSettings | null;
  nvapi_available: boolean;
  /** NVAPI が使えない理由（失敗した段階と status を含む）。Gamma は別経路で調整可能 */
  nvapi_error: string | null;
  /** 直近の適用で失敗した項目のメッセージ */
  apply_error: string | null;
  stub_mode: boolean;
}

export const colorGetState = () => invoke<ColorState>("color_get_state");
export const colorApply = (digitalVibrance: number, gamma: number) =>
  invoke<ColorState>("color_apply", { digitalVibrance, gamma });
export const colorRestoreOriginal = () =>
  invoke<ColorState>("color_restore_original");

// ---------- ゲーム内音量（profile.cfg / settings.cfg のファイル編集） ----------
export interface GameVolumeEntry {
  key: string;
  label: string;
  /** "videoconfig" | "profile" | "settings" */
  file: string;
  /** ファイル内にキーが存在し数値として読めた場合のみ数値、それ以外は null（UIに出さない） */
  value: number | null;
}

export interface GameVolumeState {
  target: string;
  videoconfig_path: string;
  profile_path: string;
  settings_path: string;
  videoconfig_exists: boolean;
  profile_exists: boolean;
  settings_exists: boolean;
  videoconfig_readonly: boolean;
  profile_readonly: boolean;
  settings_readonly: boolean;
  game_running: boolean;
  entries: GameVolumeEntry[];
}

export interface GvApplyResult {
  state: GameVolumeState;
  backups: string[];
  changed_keys: string[];
  skipped_keys: string[];
}

export const gvGetState = (target: string) =>
  invoke<GameVolumeState>("gv_get_state", { target });
export const gvSetVolumes = (
  target: string,
  values: Record<string, number>,
  force: boolean,
) => invoke<GvApplyResult>("gv_set_volumes", { target, values, force });

// ---------- 戦績トラッカー（今後追加予定） ----------
export interface Snapshot {
  id: number;
  taken_at: number;
  player: string;
  platform: string;
  rank_score: number | null;
  rank_name: string | null;
  level: number | null;
  kills: number | null;
}

export const trackerFetchSnapshot = (
  apiKey: string,
  player: string,
  platform: string,
) => invoke<Snapshot>("tracker_fetch_snapshot", { apiKey, player, platform });
export const trackerListSnapshots = (player: string, limit = 100) =>
  invoke<Snapshot[]>("tracker_list_snapshots", { player, limit });

// ---------- R5Reloaded（今後追加予定） ----------
export interface R5Info {
  ok: boolean;
  message: string;
  cfg_dir: string | null;
}

export const r5CheckInstall = (root: string) =>
  invoke<R5Info>("r5_check_install", { root });
export const r5ListCfg = (root: string) =>
  invoke<string[]>("r5_list_cfg", { root });
export const r5ReadCfg = (root: string, name: string) =>
  invoke<string>("r5_read_cfg", { root, name });
export const r5WriteCfg = (root: string, name: string, content: string) =>
  invoke<string>("r5_write_cfg", { root, name, content });

// ---------- 設定同期（本家 Apex ⇔ R5Reloaded） ----------
export interface SyncKeyDiff {
  key: string;
  apex_value: string;
  r5_value: string;
}

export interface SyncOnlyKey {
  key: string;
  value: string;
}

export interface SyncFileDiff {
  id: string;
  label: string;
  apex_path: string;
  r5_path: string;
  apex_exists: boolean;
  r5_exists: boolean;
  apex_modified_unix: number | null;
  r5_modified_unix: number | null;
  apex_readonly: boolean;
  r5_readonly: boolean;
  changed: SyncKeyDiff[];
  only_apex: SyncOnlyKey[];
  only_r5: SyncOnlyKey[];
  same_count: number;
}

export interface SyncState {
  apex_root: string;
  r5_root: string;
  apex_found: boolean;
  r5_found: boolean;
  game_running: boolean;
  files: SyncFileDiff[];
}

export interface SyncFileResult {
  id: string;
  label: string;
  changed_keys: number;
  backup_path: string;
  skipped: boolean;
  message: string;
}

export interface SyncApplyResult {
  direction: string;
  game_running: boolean;
  total_changed: number;
  files: SyncFileResult[];
}

export const syncGetState = () => invoke<SyncState>("sync_get_state");
export const syncApply = (direction: string, force: boolean) =>
  invoke<SyncApplyResult>("sync_apply", { direction, force });

// ---------- 起動オプション統一（Steam ⇔ R5 startup cfg） ----------
export interface R5LaunchState {
  root: string;
  file_path: string;
  file_exists: boolean;
  required_present: string[];
  required_missing: string[];
  current_units: string[];
  steam_units: string[];
  in_sync: string[];
  to_add: string[];
  to_remove: string[];
}

export interface R5LaunchApplyResult {
  backup_path: string;
  added: number;
  removed: number;
  added_required: number;
  state: R5LaunchState;
}

export const r5LaunchGetState = (root: string, steamOptions: string) =>
  invoke<R5LaunchState>("r5_launch_get_state", {
    root: root.trim() === "" ? null : root,
    steamOptions,
  });
export const r5LaunchApply = (root: string, steamOptions: string) =>
  invoke<R5LaunchApplyResult>("r5_launch_apply", {
    root: root.trim() === "" ? null : root,
    steamOptions,
  });

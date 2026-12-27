//! Steam の起動オプション読み書き + プリセット管理モジュール（v0.1.0 の中核機能）
//!
//! 対象: `<Steam>\userdata\<アカウントID>\config\localconfig.vdf`
//! Apex Legends（AppID 1172470）の `"LaunchOptions"` を読み書きする。
//! - 書き込み前には必ずタイムスタンプ付きバックアップを取る
//! - バックアップの一覧表示と復元に対応
//! - プリセットはアプリのデータフォルダ（`%APPDATA%\ApexToolJP\launch_presets.json`）
//!   に JSON で保存し、初回起動時に初期プリセット2件を投入する

use serde::{Deserialize, Serialize};
use std::fs;
use std::ops::Range;
use std::path::{Path, PathBuf};

/// Apex Legends の Steam AppID
const APEX_APP_ID: &str = "1172470";

/// 初期プリセット1: ユーザーの現行文字列（2026-12-25 時点）
const PRESET_CURRENT: &str =
    "+cl_ragdoll_collide 0 -nojoy r_shadowrendertotexture 0 -preload +cl_fovScale 1.70 +fps_max 180";

/// 初期プリセット2: 現行＋視認性系10項目の結合版
/// （-novid / viewmodelShake 0 / ADS被写界深度オフ / dof・モーションブラー・ビネット無効 /
///   ノイズフィルター 0 / マズルフラッシュ光源オフ / 新インパクトエフェクト オフ）
const PRESET_VISIBILITY: &str = "+cl_ragdoll_collide 0 -nojoy r_shadowrendertotexture 0 -preload \
-novid +viewmodelShake 0 +hud_setting_adsDof 0 +dof_enable 0 +mat_screen_blur_enabled 0 \
+mat_motion_blur_percent_of_screen_max 0 +mat_vignette_enable 0 +noise_filter_scale 0 \
+cl_muzzleflash_dlight_st 0 +cl_new_impact_effects 0 +cl_fovScale 1.70 +fps_max 180";

#[derive(Serialize)]
pub struct LaunchOptionsInfo {
    /// localconfig.vdf のフルパス
    pub path: String,
    /// 現在の起動オプション（未設定なら None）
    pub options: Option<String>,
}

#[derive(Serialize)]
pub struct BackupInfo {
    /// バックアップファイルのフルパス
    pub path: String,
    /// ファイル名
    pub file_name: String,
    /// 最終更新時刻（UNIX 秒）
    pub modified_unix: i64,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub options: String,
    /// 初期同梱プリセット（削除不可）
    pub builtin: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct PresetStore {
    presets: Vec<Preset>,
}

// ---------- パス解決 ----------

/// Steam ルートの候補（既定のインストール先）
fn default_steam_roots() -> Vec<PathBuf> {
    vec![
        PathBuf::from(r"C:\Program Files (x86)\Steam"),
        PathBuf::from(r"C:\Program Files\Steam"),
    ]
}

/// userdata 配下から localconfig.vdf を探す
fn find_localconfig(steam_root: &Option<String>) -> Result<PathBuf, String> {
    let roots: Vec<PathBuf> = match steam_root {
        Some(s) if !s.trim().is_empty() => vec![PathBuf::from(s)],
        _ => default_steam_roots(),
    };
    for root in &roots {
        let userdata = root.join("userdata");
        if !userdata.is_dir() {
            continue;
        }
        // 複数アカウントがある場合は localconfig.vdf の更新が一番新しいものを選ぶ
        let mut best: Option<(PathBuf, std::time::SystemTime)> = None;
        if let Ok(entries) = fs::read_dir(&userdata) {
            for entry in entries.flatten() {
                let candidate = entry.path().join("config").join("localconfig.vdf");
                if candidate.exists() {
                    let modified = fs::metadata(&candidate)
                        .and_then(|m| m.modified())
                        .unwrap_or(std::time::SystemTime::UNIX_EPOCH);
                    if best.as_ref().map(|(_, t)| modified > *t).unwrap_or(true) {
                        best = Some((candidate, modified));
                    }
                }
            }
        }
        if let Some((path, _)) = best {
            return Ok(path);
        }
    }
    Err("localconfig.vdf が見つかりません（Steam のインストール先を確認してください）".to_string())
}

// ---------- バックアップ ----------

/// localconfig.vdf を日時付きでバックアップし、バックアップ先パスを返す。
/// 名前は `localconfig.vdf.bak-YYYYMMDD-HHMMSS`（復元一覧の接頭辞と一致させる）。
/// ※旧版は videoconfig 共通関数で `localconfig.txt.bak-*` になっていた不具合の修正。
fn backup_localconfig(path: &Path) -> Result<PathBuf, String> {
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "localconfig.vdf".to_string());
    let bak = path.with_file_name(format!("{name}.bak-{ts}"));
    fs::copy(path, &bak).map_err(|e| format!("バックアップに失敗しました: {e}"))?;
    Ok(bak)
}

/// バックアップファイル名かどうか（新接頭辞 `localconfig.vdf.bak-` と
/// 旧接頭辞 `localconfig.txt.bak-` の両方を対象にする）
fn is_backup_name(name: &str) -> bool {
    name.starts_with("localconfig.vdf.bak-") || name.starts_with("localconfig.txt.bak-")
}

// ---------- LaunchOptions の読み書き ----------

/// `{` の位置（open_idx）から対応する `}` までの範囲を返す。引用符の中の括弧は無視する
fn brace_block_range(content: &str, open_idx: usize) -> Option<Range<usize>> {
    let bytes = content.as_bytes();
    if bytes.get(open_idx) != Some(&b'{') {
        return None;
    }
    let mut depth: i32 = 0;
    let mut in_str = false;
    let mut i = open_idx;
    while i < bytes.len() {
        let c = bytes[i];
        if in_str {
            if c == b'\\' {
                i += 2;
                continue;
            }
            if c == b'"' {
                in_str = false;
            }
        } else {
            match c {
                b'"' => in_str = true,
                b'{' => depth += 1,
                b'}' => {
                    depth -= 1;
                    if depth == 0 {
                        return Some(open_idx..i + 1);
                    }
                }
                _ => {}
            }
        }
        i += 1;
    }
    None
}

/// range の中で `"key"` の子ブロックを探し、（キーの開始位置, ブロック範囲）を返す
fn find_child_block(content: &str, range: Range<usize>, key: &str) -> Option<(usize, Range<usize>)> {
    let pat = format!("\"{key}\"");
    let rel = content[range.clone()].find(&pat)?;
    let key_abs = range.start + rel;
    let after = &content[key_abs + pat.len()..];
    let rel_brace = after.find('{')?;
    let open_abs = key_abs + pat.len() + rel_brace;
    let block = brace_block_range(content, open_abs)?;
    Some((key_abs, block))
}

/// UserLocalConfigStore → Software → Valve → Steam → apps と辿り、
/// apps 範囲内にある Apex（1172470）ブロックの（キー位置, ブロック範囲）を返す。
/// ファイル内の最初の出現位置から探す旧方式では、apps 外の同名出現
/// （別セクションのエントリ等）に引きずられるため、セクションを辿る。
fn find_app_block(content: &str) -> Option<(usize, Range<usize>)> {
    let mut range = 0..content.len();
    for key in ["UserLocalConfigStore", "Software", "Valve", "Steam", "apps"] {
        let (_, block) = find_child_block(content, range.clone(), key)?;
        range = block;
    }
    find_child_block(content, range, APEX_APP_ID)
}

/// range の中で `"LaunchOptions"` の値と、その値のバイト範囲を返す
fn locate_in_range(content: &str, range: Range<usize>) -> Option<(String, Range<usize>)> {
    let opt_key = "\"LaunchOptions\"";
    let key_rel = content[range.clone()].find(opt_key)?;
    let after_key = &content[range.start + key_rel + opt_key.len()..];
    let q1 = after_key.find('"')?;
    let value_start = q1 + 1;
    let after_value = &after_key[value_start..];
    let q2 = after_value.find('"')?;
    let abs_start = range.start + key_rel + opt_key.len() + value_start;
    Some((after_value[..q2].to_string(), abs_start..abs_start + q2))
}

/// Apex ブロック内の `"LaunchOptions"` の値と、その値のバイト範囲を返す
fn locate_launch_options(content: &str) -> Option<(String, Range<usize>)> {
    // セクション対応の探索を優先し、辿れない場合は従来方式にフォールバックする
    if let Some((_, block)) = find_app_block(content) {
        if let Some(found) = locate_in_range(content, block) {
            return Some(found);
        }
    }
    let app_key = format!("\"{APEX_APP_ID}\"");
    let app_idx = content.find(&app_key)?;
    locate_in_range(content, app_idx..content.len())
}

/// LaunchOptions が無い場合に、Apex ブロックの `{` の直後へ行を挿入する
fn insert_launch_options(content: &str, value: &str) -> Result<String, String> {
    // セクション対応でブロック開始ブレースの位置を求める（失敗時は従来方式）
    let brace_abs = match find_app_block(content) {
        Some((_, block)) => block.start,
        None => {
            let app_key = format!("\"{APEX_APP_ID}\"");
            let app_idx = content
                .find(&app_key)
                .ok_or("localconfig.vdf 内に Apex（1172470）の項目が見つかりません")?;
            let rest = &content[app_idx..];
            let brace_idx = rest
                .find('{')
                .ok_or("Apex ブロックの開始ブレースが見つかりません")?;
            app_idx + brace_idx
        }
    };
    // `{` のある行の末尾（改行位置）の後ろに挿入する
    let after_brace = &content[brace_abs..];
    let line_end = after_brace.find('\n').unwrap_or(after_brace.len());
    let insert_at = brace_abs + line_end + 1;
    let line = format!("\t\t\t\"LaunchOptions\"\t\t\"{value}\"\n");
    let mut out = String::with_capacity(content.len() + line.len());
    out.push_str(&content[..insert_at]);
    out.push_str(&line);
    out.push_str(&content[insert_at..]);
    Ok(out)
}

/// 実際に書き込む共通処理（バックアップ → 差し替え/挿入 → 保存）。バックアップ先を返す
fn write_launch_options(path: &Path, value: &str) -> Result<PathBuf, String> {
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    let backup = backup_localconfig(path)?;
    let new_content = match locate_launch_options(&content) {
        Some((_, range)) => {
            let mut out = String::with_capacity(content.len() + value.len());
            out.push_str(&content[..range.start]);
            out.push_str(value);
            out.push_str(&content[range.end..]);
            out
        }
        None => insert_launch_options(&content, value)?,
    };
    fs::write(path, new_content).map_err(|e| format!("書き込みに失敗しました: {e}"))?;
    Ok(backup)
}

// ---------- Steam プロセス ----------

/// steam.exe が起動中かどうか（Windows のみ。Steam は localconfig.vdf を
/// メモリに保持するため、起動中の外部編集は無視／終了時に上書きされる）
#[cfg(windows)]
fn steam_process_running() -> bool {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    unsafe {
        let snap = match CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) {
            Ok(h) => h,
            Err(_) => return false,
        };
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut found = false;
        if Process32FirstW(snap, &mut entry).is_ok() {
            loop {
                let len = entry
                    .szExeFile
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(entry.szExeFile.len());
                let name = String::from_utf16_lossy(&entry.szExeFile[..len]);
                if name.eq_ignore_ascii_case("steam.exe") {
                    found = true;
                    break;
                }
                if Process32NextW(snap, &mut entry).is_err() {
                    break;
                }
            }
        }
        let _ = CloseHandle(snap);
        found
    }
}

#[cfg(not(windows))]
fn steam_process_running() -> bool {
    false
}

/// steam.exe のパスを解決する（localconfig.vdf の場所から Steam ルートを逆算）
fn steam_exe_path(steam_root: &Option<String>) -> Result<PathBuf, String> {
    if let Ok(lc) = find_localconfig(steam_root) {
        // <Steam>\userdata\<ID>\config\localconfig.vdf → 4階層上が Steam ルート
        if let Some(root) = lc.ancestors().nth(4) {
            let exe = root.join("steam.exe");
            if exe.exists() {
                return Ok(exe);
            }
        }
    }
    let roots: Vec<PathBuf> = match steam_root {
        Some(s) if !s.trim().is_empty() => vec![PathBuf::from(s)],
        _ => default_steam_roots(),
    };
    for root in roots {
        let exe = root.join("steam.exe");
        if exe.exists() {
            return Ok(exe);
        }
    }
    Err("steam.exe が見つかりません（Steam のインストール先を確認してください）".to_string())
}

// ---------- プリセット保存 ----------

fn presets_path() -> Result<PathBuf, String> {
    let mut dir = dirs::data_dir().ok_or("データフォルダが取得できません")?;
    dir.push("ApexToolJP");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    dir.push("launch_presets.json");
    Ok(dir)
}

fn default_presets() -> Vec<Preset> {
    vec![
        Preset {
            id: "builtin-current".to_string(),
            name: "現行設定".to_string(),
            options: PRESET_CURRENT.to_string(),
            builtin: true,
        },
        Preset {
            id: "builtin-visibility".to_string(),
            name: "現行＋視認性系".to_string(),
            options: PRESET_VISIBILITY.to_string(),
            builtin: true,
        },
    ]
}

fn load_presets() -> Result<PresetStore, String> {
    let path = presets_path()?;
    if !path.exists() {
        let store = PresetStore {
            presets: default_presets(),
        };
        save_presets(&store)?;
        return Ok(store);
    }
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| format!("プリセットファイルの解析に失敗しました: {e}"))
}

fn save_presets(store: &PresetStore) -> Result<(), String> {
    let path = presets_path()?;
    let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| format!("プリセットの保存に失敗しました: {e}"))
}

// ---------- Tauri コマンド: 読み書き ----------

/// localconfig.vdf の場所を返す
#[tauri::command]
pub fn steam_find_localconfig(steam_root: Option<String>) -> Result<String, String> {
    Ok(find_localconfig(&steam_root)?.to_string_lossy().to_string())
}

/// 現在の起動オプションを読み取る
#[tauri::command]
pub fn steam_get_launch_options(steam_root: Option<String>) -> Result<LaunchOptionsInfo, String> {
    let path = find_localconfig(&steam_root)?;
    let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let options = locate_launch_options(&content).map(|(v, _)| v);
    Ok(LaunchOptionsInfo {
        path: path.to_string_lossy().to_string(),
        options,
    })
}

/// 起動オプションを書き込む（バックアップ先パスを返す）
#[tauri::command]
pub fn steam_set_launch_options(
    steam_root: Option<String>,
    value: String,
) -> Result<String, String> {
    let path = find_localconfig(&steam_root)?;
    let backup = write_launch_options(&path, &value)?;
    Ok(backup.to_string_lossy().to_string())
}

/// Steam（steam.exe）が起動中かどうかを返す
#[tauri::command]
pub fn steam_is_running() -> bool {
    steam_process_running()
}

/// Steam に正常終了を依頼し（steam.exe -shutdown）、終了を確認できるまで待つ。
/// 終了できない場合はエラーを返し、呼び出し側は書き込みを行わない。
#[tauri::command]
pub fn steam_shutdown(steam_root: Option<String>) -> Result<(), String> {
    if !steam_process_running() {
        return Ok(());
    }
    let exe = steam_exe_path(&steam_root)?;
    std::process::Command::new(&exe)
        .arg("-shutdown")
        .spawn()
        .map_err(|e| format!("Steam の終了依頼に失敗しました: {e}"))?;
    // 最大30秒、0.5秒間隔で終了を確認する
    for _ in 0..60 {
        if !steam_process_running() {
            return Ok(());
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
    Err("Steam が終了しませんでした（30秒待機しました）。Steam を手動で終了してから適用してください".to_string())
}

/// Steam を起動する
#[tauri::command]
pub fn steam_launch(steam_root: Option<String>) -> Result<(), String> {
    let exe = steam_exe_path(&steam_root)?;
    std::process::Command::new(&exe)
        .spawn()
        .map_err(|e| format!("Steam の起動に失敗しました: {e}"))?;
    Ok(())
}

// ---------- Tauri コマンド: バックアップ ----------

/// localconfig.vdf と同じフォルダにあるバックアップを新しい順に返す
/// （新接頭辞 `localconfig.vdf.bak-*` と旧接頭辞 `localconfig.txt.bak-*` の両方）
#[tauri::command]
pub fn steam_list_backups(steam_root: Option<String>) -> Result<Vec<BackupInfo>, String> {
    let path = find_localconfig(&steam_root)?;
    let dir = path.parent().ok_or("フォルダが特定できません")?;
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if is_backup_name(&name) {
                let modified_unix = entry
                    .metadata()
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(std::time::SystemTime::UNIX_EPOCH).ok())
                    .map(|d| d.as_secs() as i64)
                    .unwrap_or(0);
                out.push(BackupInfo {
                    path: entry.path().to_string_lossy().to_string(),
                    file_name: name,
                    modified_unix,
                });
            }
        }
    }
    out.sort_by(|a, b| b.modified_unix.cmp(&a.modified_unix));
    Ok(out)
}

/// バックアップから localconfig.vdf を復元する（復元前の現行状態もバックアップする）
#[tauri::command]
pub fn steam_restore_backup(
    steam_root: Option<String>,
    backup_path: String,
) -> Result<String, String> {
    let target = find_localconfig(&steam_root)?;
    let backup = PathBuf::from(&backup_path);
    // 復元元は localconfig.vdf と同じフォルダのバックアップファイルだけに限定する
    // （新接頭辞 `localconfig.vdf.bak-` と旧接頭辞 `localconfig.txt.bak-` の両方可）
    if backup.parent() != target.parent()
        || !backup
            .file_name()
            .map(|n| is_backup_name(&n.to_string_lossy()))
            .unwrap_or(false)
    {
        return Err("復元元として指定できるのは localconfig.vdf のバックアップだけです".to_string());
    }
    if !backup.exists() {
        return Err("バックアップファイルが見つかりません".to_string());
    }
    let safety = backup_localconfig(&target)?;
    fs::copy(&backup, &target).map_err(|e| format!("復元に失敗しました: {e}"))?;
    Ok(safety.to_string_lossy().to_string())
}

// ---------- Tauri コマンド: プリセット ----------

/// プリセット一覧を返す（初回は初期プリセット2件を自動投入）
#[tauri::command]
pub fn steam_list_presets() -> Result<Vec<Preset>, String> {
    Ok(load_presets()?.presets)
}

/// プリセットを保存する（同名のユーザー製プリセットがあれば上書き、新規なら追加）
#[tauri::command]
pub fn steam_save_preset(name: String, options: String) -> Result<Preset, String> {
    let name = name.trim().to_string();
    if name.is_empty() {
        return Err("プリセット名を入力してください".to_string());
    }
    let mut store = load_presets()?;
    if let Some(existing) = store.presets.iter_mut().find(|p| p.name == name) {
        if existing.builtin {
            return Err("初期プリセットは上書きできません。別の名前で保存してください".to_string());
        }
        existing.options = options;
        return Ok(existing.clone());
    }
    let preset = Preset {
        id: format!("user-{}", chrono::Local::now().timestamp_millis()),
        name,
        options,
        builtin: false,
    };
    store.presets.push(preset.clone());
    save_presets(&store)?;
    Ok(preset)
}

/// プリセットを削除する（初期プリセットは削除不可）
#[tauri::command]
pub fn steam_delete_preset(id: String) -> Result<(), String> {
    let mut store = load_presets()?;
    let idx = store
        .presets
        .iter()
        .position(|p| p.id == id)
        .ok_or("プリセットが見つかりません")?;
    if store.presets[idx].builtin {
        return Err("初期プリセットは削除できません".to_string());
    }
    store.presets.remove(idx);
    save_presets(&store)
}

/// プリセットを Apex の起動オプションへ適用する（バックアップ先パスを返す）
#[tauri::command]
pub fn steam_apply_preset(steam_root: Option<String>, id: String) -> Result<String, String> {
    let store = load_presets()?;
    let preset = store
        .presets
        .iter()
        .find(|p| p.id == id)
        .ok_or("プリセットが見つかりません")?;
    let path = find_localconfig(&steam_root)?;
    let backup = write_launch_options(&path, &preset.options)?;
    Ok(backup.to_string_lossy().to_string())
}

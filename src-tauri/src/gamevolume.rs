//! ゲーム内音量のファイル編集モジュール
//!
//! 対象キー（本人の実機ファイルで裏取り済み）:
//! - videoconfig.txt: setting.sound_volume（マスターボリューム）
//! - profile.cfg: sound_volume_sfx / sound_volume_dialogue /
//!   sound_volume_music_game / sound_volume_music_lobby / sound_volume_sfx_observer
//! - settings.cfg: sound_volume_voice
//!
//! 目的: コンフィグ保護でファイルを読み取り専用にしていると、ゲーム内で
//! 変えた音量が次回起動時にリセットされてしまう。それをファイル側から
//! 書き換えることで解消する。
//! 安全策（バインド編集と同じ扱い）:
//! - 書き込み前は必ずバックアップ（`<ファイル名>.bak-YYYYMMDD-HHMMSS`）
//! - 読み取り専用のファイルは黙って解除せず `READONLY:` エラーを返し、
//!   UI で確認を取ってから force=true で再送する
//! - 書き込み後は読み取り専用属性を元の状態に戻す（保護を外したままにしない）
//! - ファイル内に存在しないキーは追加しない（UI にも出さない）

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use crate::r5::{apex_settings_root, r5_settings_root, r5apex_running};

#[derive(Clone, Copy, PartialEq)]
enum FileId {
    Videoconfig,
    Profile,
    Settings,
}

struct KeyDef {
    key: &'static str,
    label: &'static str,
    file: FileId,
}

const KEY_DEFS: &[KeyDef] = &[
    KeyDef {
        key: "setting.sound_volume",
        label: "マスターボリューム",
        file: FileId::Videoconfig,
    },
    KeyDef {
        key: "sound_volume_sfx",
        label: "効果音",
        file: FileId::Profile,
    },
    KeyDef {
        key: "sound_volume_dialogue",
        label: "セリフ",
        file: FileId::Profile,
    },
    KeyDef {
        key: "sound_volume_music_game",
        label: "ゲーム内音楽",
        file: FileId::Profile,
    },
    KeyDef {
        key: "sound_volume_music_lobby",
        label: "ロビー音楽",
        file: FileId::Profile,
    },
    KeyDef {
        key: "sound_volume_sfx_observer",
        label: "観戦時の効果音",
        file: FileId::Profile,
    },
    KeyDef {
        key: "sound_volume_voice",
        label: "ボイスチャット音量",
        file: FileId::Settings,
    },
];

#[derive(Serialize, Clone)]
pub struct GameVolumeEntry {
    pub key: String,
    pub label: String,
    /// "videoconfig" | "profile" | "settings"
    pub file: String,
    /// ファイル内にキーが存在し、数値として読めた場合のみ Some
    pub value: Option<f64>,
}

#[derive(Serialize)]
pub struct GameVolumeState {
    /// "apex" | "r5"
    pub target: String,
    pub videoconfig_path: String,
    pub profile_path: String,
    pub settings_path: String,
    pub videoconfig_exists: bool,
    pub profile_exists: bool,
    pub settings_exists: bool,
    pub videoconfig_readonly: bool,
    pub profile_readonly: bool,
    pub settings_readonly: bool,
    pub game_running: bool,
    pub entries: Vec<GameVolumeEntry>,
}

#[derive(Serialize)]
pub struct GvApplyResult {
    pub state: GameVolumeState,
    pub backups: Vec<String>,
    pub changed_keys: Vec<String>,
    /// ファイル内にキーが無く、書き込めなかったキー
    pub skipped_keys: Vec<String>,
}

fn target_root(target: &str) -> Result<PathBuf, String> {
    match target {
        "apex" => Ok(apex_settings_root()),
        "r5" => Ok(r5_settings_root()),
        _ => Err(format!("不明な対象です: {target}")),
    }
}

fn file_paths(root: &Path, file: FileId) -> PathBuf {
    match file {
        FileId::Videoconfig => root.join("local").join("videoconfig.txt"),
        FileId::Profile => root.join("profile").join("profile.cfg"),
        FileId::Settings => root.join("local").join("settings.cfg"),
    }
}

fn file_label(file: FileId) -> &'static str {
    match file {
        FileId::Videoconfig => "videoconfig",
        FileId::Profile => "profile",
        FileId::Settings => "settings",
    }
}

fn file_display_name(file: FileId) -> &'static str {
    match file {
        FileId::Videoconfig => "videoconfig.txt",
        FileId::Profile => "profile.cfg",
        FileId::Settings => "settings.cfg",
    }
}

fn is_readonly(path: &Path) -> bool {
    fs::metadata(path)
        .map(|m| m.permissions().readonly())
        .unwrap_or(false)
}

fn set_readonly(path: &Path, flag: bool) -> Result<(), String> {
    let mut perm = fs::metadata(path)
        .map_err(|e| e.to_string())?
        .permissions();
    perm.set_readonly(flag);
    fs::set_permissions(path, perm).map_err(|e| e.to_string())
}

fn backup_file(path: &Path) -> Result<PathBuf, String> {
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    let bak = path.with_file_name(format!("{name}.bak-{ts}"));
    fs::copy(path, &bak).map_err(|e| format!("バックアップに失敗しました: {e}"))?;
    Ok(bak)
}

/// 行頭が `key` で始まり、その直後が空白で、引用符つきの値が続く行を探し、
/// （値文字列, 値の開始バイト, 値の終了バイト）を返す。
/// `sound_volume_sfx` と `sound_volume_sfx_observer` のような前方一致の
/// 取り違えは、キー直後の空白チェックで防ぐ。
fn find_key_span(line: &str, key: &str) -> Option<(String, usize, usize)> {
    let lead = line.len() - line.trim_start().len();
    let t = &line[lead..];
    if !t.starts_with(key) {
        return None;
    }
    let after_key = &t[key.len()..];
    if !after_key
        .chars()
        .next()
        .map(|c| c.is_whitespace())
        .unwrap_or(false)
    {
        return None;
    }
    let q1 = after_key.find('"')?;
    let rest = &after_key[q1 + 1..];
    let q2 = rest.find('"')?;
    let start = lead + key.len() + q1 + 1;
    Some((rest[..q2].to_string(), start, start + q2))
}

/// videoconfig.txt 形式（`"\t\"setting.xxx\"\t\t\"value\""`）の行を探し、
/// （値文字列, 値の開始バイト, 値の終了バイト）を返す。
/// キーは引用符で囲まれているため、`setting.sound_volume` と将来の類似キーとの
/// 前方一致の取り違えは、閉じ引用符＋直後の空白チェックで防ぐ。
fn find_videoconfig_span(line: &str, key: &str) -> Option<(String, usize, usize)> {
    let lead = line.len() - line.trim_start().len();
    let t = &line[lead..];
    let quoted = format!("\"{key}\"");
    if !t.starts_with(&quoted) {
        return None;
    }
    let after_key = &t[quoted.len()..];
    if !after_key
        .chars()
        .next()
        .map(|c| c.is_whitespace())
        .unwrap_or(false)
    {
        return None;
    }
    let q1 = after_key.find('"')?;
    let rest = &after_key[q1 + 1..];
    let q2 = rest.find('"')?;
    let start = lead + quoted.len() + q1 + 1;
    Some((rest[..q2].to_string(), start, start + q2))
}

fn find_span(file: FileId, line: &str, key: &str) -> Option<(String, usize, usize)> {
    match file {
        FileId::Videoconfig => find_videoconfig_span(line, key),
        _ => find_key_span(line, key),
    }
}

fn read_value(content: &str, file: FileId, key: &str) -> Option<f64> {
    for line in content.lines() {
        if let Some((raw, _, _)) = find_span(file, line, key) {
            return raw.trim().parse::<f64>().ok();
        }
    }
    None
}

/// profile.cfg の表記（小数6桁）に合わせる
fn format_profile_value(v: f64) -> String {
    format!("{v:.6}")
}

/// settings.cfg の sound_volume_voice の表記（"1" のような整数表記もあり）に合わせ、
/// 小数6桁から末尾の 0 を落とす
fn format_voice_value(v: f64) -> String {
    let s = format!("{v:.6}");
    let trimmed = s.trim_end_matches('0').trim_end_matches('.');
    if trimmed.is_empty() || trimmed == "-" {
        "0".to_string()
    } else {
        trimmed.to_string()
    }
}

fn format_value(file: FileId, v: f64) -> String {
    match file {
        // videoconfig.txt の小数も gamma 等と同じ小数6桁表記（例 "0.089286"）
        FileId::Videoconfig => format_profile_value(v),
        FileId::Profile => format_profile_value(v),
        FileId::Settings => format_voice_value(v),
    }
}

fn read_state(target: &str) -> Result<GameVolumeState, String> {
    let root = target_root(target)?;
    let videoconfig_path = file_paths(&root, FileId::Videoconfig);
    let profile_path = file_paths(&root, FileId::Profile);
    let settings_path = file_paths(&root, FileId::Settings);
    let read_opt = |path: &Path| -> Result<Option<String>, String> {
        if path.exists() {
            Ok(Some(fs::read_to_string(path).map_err(|e| e.to_string())?))
        } else {
            Ok(None)
        }
    };
    let videoconfig_content = read_opt(&videoconfig_path)?;
    let profile_content = read_opt(&profile_path)?;
    let settings_content = read_opt(&settings_path)?;
    let entries = KEY_DEFS
        .iter()
        .map(|def| {
            let content = match def.file {
                FileId::Videoconfig => &videoconfig_content,
                FileId::Profile => &profile_content,
                FileId::Settings => &settings_content,
            };
            GameVolumeEntry {
                key: def.key.to_string(),
                label: def.label.to_string(),
                file: file_label(def.file).to_string(),
                value: content
                    .as_ref()
                    .and_then(|c| read_value(c, def.file, def.key)),
            }
        })
        .collect();
    Ok(GameVolumeState {
        target: target.to_string(),
        videoconfig_exists: videoconfig_path.exists(),
        profile_exists: profile_path.exists(),
        settings_exists: settings_path.exists(),
        videoconfig_readonly: videoconfig_path.exists() && is_readonly(&videoconfig_path),
        profile_readonly: profile_path.exists() && is_readonly(&profile_path),
        settings_readonly: settings_path.exists() && is_readonly(&settings_path),
        game_running: r5apex_running(),
        videoconfig_path: videoconfig_path.to_string_lossy().to_string(),
        profile_path: profile_path.to_string_lossy().to_string(),
        settings_path: settings_path.to_string_lossy().to_string(),
        entries,
    })
}

/// 内容へ1キー分の値を差し替えた新内容を返す（キーが無ければ None）
fn replace_value(content: &str, file: FileId, key: &str, new_value: &str) -> Option<String> {
    let mut out: Vec<String> = Vec::new();
    let mut done = false;
    for line in content.lines() {
        if !done {
            if let Some((_, start, end)) = find_span(file, line, key) {
                let mut newline = String::with_capacity(line.len() + new_value.len());
                newline.push_str(&line[..start]);
                newline.push_str(new_value);
                newline.push_str(&line[end..]);
                out.push(newline);
                done = true;
                continue;
            }
        }
        out.push(line.to_string());
    }
    if !done {
        return None;
    }
    let mut s = out.join("\n");
    s.push('\n');
    Some(s)
}

// ---------- Tauri コマンド ----------

/// ゲーム内音量の現在値（ファイルから）を返す
#[tauri::command]
pub fn gv_get_state(target: String) -> Result<GameVolumeState, String> {
    read_state(&target)
}

/// ゲーム内音量をファイルへ書き込む。
/// 対象ファイルが読み取り専用で force=false の場合は何も書かず `READONLY:` エラーを返す。
/// force=true の場合は一時的に解除して書き、書き込み後に元の属性へ戻す。
#[tauri::command]
pub fn gv_set_volumes(
    target: String,
    values: BTreeMap<String, f64>,
    force: bool,
) -> Result<GvApplyResult, String> {
    let root = target_root(&target)?;

    // 変更計画（ファイル単位）
    struct FilePlan {
        path: PathBuf,
        new_content: String,
        changed: Vec<String>,
    }
    let mut plans: Vec<FilePlan> = Vec::new();
    let mut skipped_keys: Vec<String> = Vec::new();
    let mut readonly_blocked: Vec<&str> = Vec::new();

    for file in [FileId::Videoconfig, FileId::Profile, FileId::Settings] {
        // このファイル宛てのリクエストだけを集める
        let requested: Vec<(&KeyDef, f64)> = KEY_DEFS
            .iter()
            .filter(|def| def.file == file)
            .filter_map(|def| values.get(def.key).map(|v| (def, *v)))
            .collect();
        if requested.is_empty() {
            continue;
        }
        let path = file_paths(&root, file);
        if !path.exists() {
            skipped_keys.extend(requested.iter().map(|(def, _)| def.key.to_string()));
            continue;
        }
        let content = fs::read_to_string(&path).map_err(|e| e.to_string())?;
        let mut new_content = content.clone();
        let mut changed: Vec<String> = Vec::new();
        for (def, v) in &requested {
            let clamped = v.clamp(0.0, 1.0);
            match replace_value(&new_content, file, def.key, &format_value(file, clamped)) {
                Some(next) => {
                    if next != new_content {
                        changed.push(def.key.to_string());
                    }
                    new_content = next;
                }
                None => skipped_keys.push(def.key.to_string()),
            }
        }
        if !changed.is_empty() {
            if is_readonly(&path) && !force {
                readonly_blocked.push(file_display_name(file));
            }
            plans.push(FilePlan {
                path,
                new_content,
                changed,
            });
        }
    }
    if !readonly_blocked.is_empty() {
        return Err(format!(
            "READONLY: 次のファイルが読み取り専用です: {}",
            readonly_blocked.join("、")
        ));
    }

    let mut backups: Vec<String> = Vec::new();
    let mut changed_keys: Vec<String> = Vec::new();
    for plan in plans {
        let backup = backup_file(&plan.path)?;
        backups.push(backup.to_string_lossy().to_string());
        let was_readonly = is_readonly(&plan.path);
        if was_readonly {
            set_readonly(&plan.path, false)?;
        }
        let write_result = fs::write(&plan.path, &plan.new_content);
        // 読み取り専用属性は成功・失敗にかかわらず元の状態へ戻す
        if was_readonly {
            let _ = set_readonly(&plan.path, true);
        }
        write_result.map_err(|e| format!("書き込みに失敗しました: {e}"))?;
        changed_keys.extend(plan.changed);
    }

    Ok(GvApplyResult {
        state: read_state(&target)?,
        backups,
        changed_keys,
        skipped_keys,
    })
}

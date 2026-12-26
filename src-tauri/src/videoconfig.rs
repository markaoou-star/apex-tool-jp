//! videoconfig.txt の読み書きモジュール
//!
//! 対象: `%USERPROFILE%\Saved Games\Respawn\Apex\local\videoconfig.txt`
//! - 読み込みと `"setting.xxx" "value"` 形式のパース
//! - 書き込み前の自動バックアップ（`videoconfig.txt.bak-YYYYMMDD-HHMMSS`）
//! - 読み取り専用属性の管理（ゲーム側の上書き防止用）

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize)]
pub struct VideoConfigInfo {
    /// 対象ファイルのフルパス
    pub path: String,
    /// ファイルが存在するか
    pub exists: bool,
    /// 読み取り専用属性が付いているか
    pub readonly: bool,
    /// ファイル全体のテキスト
    pub content: String,
    /// パース済みの設定値（キー: `"setting.xxx"` の中身）
    pub settings: BTreeMap<String, String>,
}

/// videoconfig.txt の標準パス
pub fn default_videoconfig_path() -> PathBuf {
    let mut p = dirs::home_dir().unwrap_or_default();
    p.push("Saved Games");
    p.push("Respawn");
    p.push("Apex");
    p.push("local");
    p.push("videoconfig.txt");
    p
}

fn resolve_path(path: &Option<String>) -> PathBuf {
    match path {
        Some(s) if !s.trim().is_empty() => PathBuf::from(s),
        _ => default_videoconfig_path(),
    }
}

/// `"setting.xxx"\t\t"value"` 形式の行をパースして Map 化する
fn parse_settings(content: &str) -> BTreeMap<String, String> {
    let mut map = BTreeMap::new();
    for line in content.lines() {
        let parts: Vec<&str> = line.split('"').collect();
        // ["\t", "setting.xxx", "\t\t", "value", ""]
        if parts.len() >= 4 && parts[1].starts_with("setting.") {
            map.insert(parts[1].to_string(), parts[3].to_string());
        }
    }
    map
}

/// 既存行の値を差し替えた新しい内容を返す。
/// ファイル内に存在しないキーは、"VideoConfig" ブロックの閉じ括弧の直前へ
/// `\t"setting.xxx"\t\t"value"` 形式で追記する。
fn apply_patch(content: &str, patch: &BTreeMap<String, String>) -> String {
    let mut rest: BTreeMap<String, String> = patch.clone();
    let mut out: Vec<String> = Vec::new();
    for line in content.lines() {
        let parts: Vec<&str> = line.split('"').collect();
        if parts.len() >= 4 && parts[1].starts_with("setting.") {
            if let Some(value) = rest.remove(parts[1]) {
                let indent: String = line
                    .chars()
                    .take_while(|c| *c == '\t' || *c == ' ')
                    .collect();
                out.push(format!("{}\"{}\"\t\t\"{}\"", indent, parts[1], value));
                continue;
            }
        }
        out.push(line.to_string());
    }
    if !rest.is_empty() {
        let additions: Vec<String> = rest
            .iter()
            .map(|(k, v)| format!("\t\"{k}\"\t\t\"{v}\""))
            .collect();
        // 最後の単独 "}" 行（ブロック終端）の直前に差し込む。無ければ末尾へ追加。
        match out.iter().rposition(|l| l.trim() == "}") {
            Some(pos) => {
                for (i, line) in additions.into_iter().enumerate() {
                    out.insert(pos + i, line);
                }
            }
            None => out.extend(additions),
        }
    }
    let mut s = out.join("\n");
    s.push('\n');
    s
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

/// ファイルを日時付きでバックアップし、バックアップ先パスを返す（他モジュール共用）
pub fn backup_file(path: &Path) -> Result<PathBuf, String> {
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let bak = path.with_extension(format!("txt.bak-{ts}"));
    fs::copy(path, &bak).map_err(|e| format!("バックアップに失敗しました: {e}"))?;
    Ok(bak)
}

fn read_info(path: &Path) -> Result<VideoConfigInfo, String> {
    if !path.exists() {
        return Ok(VideoConfigInfo {
            path: path.to_string_lossy().to_string(),
            exists: false,
            readonly: false,
            content: String::new(),
            settings: BTreeMap::new(),
        });
    }
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    Ok(VideoConfigInfo {
        path: path.to_string_lossy().to_string(),
        exists: true,
        readonly: is_readonly(path),
        settings: parse_settings(&content),
        content,
    })
}

/// 書き込み共通処理: バックアップ → 読み取り専用を一時解除 → 書き込み → 属性を反映
fn write_content(path: &Path, content: &str, make_readonly: bool) -> Result<String, String> {
    let mut backup_path = String::new();
    if path.exists() {
        backup_path = backup_file(path)?.to_string_lossy().to_string();
        if is_readonly(path) {
            set_readonly(path, false)?;
        }
    } else if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(path, content).map_err(|e| format!("書き込みに失敗しました: {e}"))?;
    if make_readonly {
        set_readonly(path, true)?;
    }
    Ok(backup_path)
}

// ---------- Tauri コマンド ----------

/// videoconfig.txt を読み込む（path 省略時は標準パス）
#[tauri::command]
pub fn vc_read(path: Option<String>) -> Result<VideoConfigInfo, String> {
    read_info(&resolve_path(&path))
}

/// videoconfig.txt の内容を丸ごと書き込む（バックアップ先パスを返す）
#[tauri::command]
pub fn vc_write(
    path: Option<String>,
    content: String,
    make_readonly: bool,
) -> Result<String, String> {
    write_content(&resolve_path(&path), &content, make_readonly)
}

/// 指定キーだけを差し替えて書き込み、書き込み後の情報を返す
#[tauri::command]
pub fn vc_apply_settings(
    path: Option<String>,
    patch: BTreeMap<String, String>,
    make_readonly: bool,
) -> Result<VideoConfigInfo, String> {
    let p = resolve_path(&path);
    let info = read_info(&p)?;
    if !info.exists {
        return Err("videoconfig.txt が見つかりません".to_string());
    }
    let new_content = apply_patch(&info.content, &patch);
    write_content(&p, &new_content, make_readonly)?;
    read_info(&p)
}

/// 読み取り専用属性だけを変更する
#[tauri::command]
pub fn vc_set_readonly(path: Option<String>, flag: bool) -> Result<(), String> {
    let p = resolve_path(&path);
    if !p.exists() {
        return Err("videoconfig.txt が見つかりません".to_string());
    }
    set_readonly(&p, flag)
}

/// 手動バックアップ（バックアップ先パスを返す）
#[tauri::command]
pub fn vc_backup(path: Option<String>) -> Result<String, String> {
    let p = resolve_path(&path);
    if !p.exists() {
        return Err("videoconfig.txt が見つかりません".to_string());
    }
    Ok(backup_file(&p)?.to_string_lossy().to_string())
}

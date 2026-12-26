//! R5Reloaded 用 cfg 書き込みモジュール
//!
//! 安全ガード:
//! - 本家 Apex Legends のインストールフォルダへの書き込みは明示的に拒否する。
//! - 書き込み先は R5 の目印（`r5apex.exe` または `platform` フォルダ）がある
//!   フォルダ配下の `platform\cfg` のみに限定する。
//! - 書き込み前には必ずバックアップを取る。

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

use crate::videoconfig::backup_file;

/// 本家 Apex と判定するパス断片（小文字・スラッシュ統一後に照合）
const FORBIDDEN_MARKERS: &[&str] = &[
    "steamapps/common/apex legends",
    "origin games/apex",
    "ea games/apex",
    "steamapps/common/apex_legends",
];

#[derive(Serialize)]
pub struct R5Info {
    /// ガードを通過したか（= R5 フォルダとして書き込み可能か）
    pub ok: bool,
    /// 判定メッセージ
    pub message: String,
    /// cfg フォルダのパス（判定 OK の場合）
    pub cfg_dir: Option<String>,
}

fn normalize(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/").to_lowercase()
}

/// R5 ルートフォルダの検証（本家 Apex なら Err）
pub fn guard_r5_root(root: &Path) -> Result<(), String> {
    let n = normalize(root);
    for marker in FORBIDDEN_MARKERS {
        if n.contains(marker) {
            return Err(
                "本家 Apex Legends のフォルダが指定されています。安全のため書き込みを拒否しました。"
                    .to_string(),
            );
        }
    }
    if !(root.join("r5apex.exe").exists() || root.join("platform").is_dir()) {
        return Err(
            "R5Reloaded のフォルダとして認識できません（r5apex.exe / platform フォルダが見つかりません）"
                .to_string(),
        );
    }
    Ok(())
}

/// cfg ファイル名の検証（パストラバーサル防止: 区切り文字と `..` を禁止）
fn validate_cfg_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
    {
        return Err("cfg ファイル名が不正です".to_string());
    }
    Ok(if trimmed.ends_with(".cfg") {
        trimmed.to_string()
    } else {
        format!("{trimmed}.cfg")
    })
}

fn cfg_dir(root: &Path) -> PathBuf {
    root.join("platform").join("cfg")
}

// ---------- Tauri コマンド ----------

/// 指定フォルダが R5Reloaded かどうかを判定する
#[tauri::command]
pub fn r5_check_install(root: String) -> R5Info {
    let path = PathBuf::from(&root);
    match guard_r5_root(&path) {
        Ok(()) => R5Info {
            ok: true,
            message: "R5Reloaded のフォルダとして認識しました".to_string(),
            cfg_dir: Some(cfg_dir(&path).to_string_lossy().to_string()),
        },
        Err(e) => R5Info {
            ok: false,
            message: e,
            cfg_dir: None,
        },
    }
}

/// cfg フォルダ内の一覧を返す
#[tauri::command]
pub fn r5_list_cfg(root: String) -> Result<Vec<String>, String> {
    let path = PathBuf::from(&root);
    guard_r5_root(&path)?;
    let dir = cfg_dir(&path);
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut names = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| e.to_string())?.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.ends_with(".cfg") {
            names.push(name);
        }
    }
    names.sort();
    Ok(names)
}

/// cfg を読み込む
#[tauri::command]
pub fn r5_read_cfg(root: String, name: String) -> Result<String, String> {
    let path = PathBuf::from(&root);
    guard_r5_root(&path)?;
    let file = cfg_dir(&path).join(validate_cfg_name(&name)?);
    fs::read_to_string(&file).map_err(|e| format!("読み込みに失敗しました: {e}"))
}

/// cfg を書き込む（バックアップ先パスを返す）
#[tauri::command]
pub fn r5_write_cfg(root: String, name: String, content: String) -> Result<String, String> {
    let path = PathBuf::from(&root);
    guard_r5_root(&path)?;
    let dir = cfg_dir(&path);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(validate_cfg_name(&name)?);
    let mut backup_path = String::new();
    if file.exists() {
        backup_path = backup_file(&file)?.to_string_lossy().to_string();
    }
    fs::write(&file, content).map_err(|e| format!("書き込みに失敗しました: {e}"))?;
    Ok(backup_path)
}

//! settings.cfg のバインド編集モジュール
//!
//! 対象: `%USERPROFILE%\Saved Games\Respawn\Apex\local\settings.cfg`
//! - `bind_US_standard` / `bind_held_US_standard` 行のパースと一覧化
//! - 指定キーのコマンド文字列の書き換え・追加・削除（複合コマンド `+a; +b` 対応）
//! - 書き込み前の自動バックアップ（`settings.cfg.bak-YYYYMMDD-HHMMSS`）
//! - 読み取り専用属性の管理（ゲーム側の上書き防止用）
//! - ファイルが読み取り専用の場合は黙って解除せず、UI 側で扱えるよう
//!   `READONLY:` 接頭辞のエラーを返し、UI が確認のうえ force=true で再送する

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone)]
pub struct BindEntry {
    /// "standard"（押した時）または "held"（長押し）
    pub kind: String,
    /// キー名（例: "LSHIFT", "MOUSE5", "w"）
    pub key: String,
    /// コマンド文字列（複合の場合は "; " 区切り）
    pub commands: String,
    /// 行末のスロット番号（無い場合は None）
    pub slot: Option<i64>,
    /// ファイル内の行番号（0始まり）。編集・削除の特定に使う
    pub line_index: usize,
}

#[derive(Serialize)]
pub struct BindsState {
    /// 対象ファイルのフルパス
    pub path: String,
    /// ファイルが存在するか
    pub exists: bool,
    /// 読み取り専用属性が付いているか
    pub readonly: bool,
    /// パース済みバインド一覧
    pub binds: Vec<BindEntry>,
}

/// settings.cfg の標準パス
pub fn default_settings_path() -> PathBuf {
    let mut p = dirs::home_dir().unwrap_or_default();
    p.push("Saved Games");
    p.push("Respawn");
    p.push("Apex");
    p.push("local");
    p.push("settings.cfg");
    p
}

fn resolve_path(path: &Option<String>) -> PathBuf {
    match path {
        Some(s) if !s.trim().is_empty() => PathBuf::from(s),
        _ => default_settings_path(),
    }
}

const KIND_STANDARD: &str = "bind_US_standard";
const KIND_HELD: &str = "bind_held_US_standard";

fn kind_prefix(kind: &str) -> Result<&'static str, String> {
    match kind {
        "standard" => Ok(KIND_STANDARD),
        "held" => Ok(KIND_HELD),
        _ => Err(format!("不明なバインド種別です: {kind}")),
    }
}

/// 1行がバインド行なら BindEntry を返す。
/// 形式: `bind_US_standard "KEY" "cmd1; cmd2" SLOT [// コメント]`
/// （r5.rs の設定同期でも使うため pub(crate)）
pub(crate) fn parse_bind_line(line: &str, line_index: usize) -> Option<BindEntry> {
    let t = line.trim_start();
    // bind_held_ を先に判定する（bind_US_standard の前方一致と取り違えないため）
    let (kind, rest) = if let Some(r) = t.strip_prefix(KIND_HELD) {
        ("held", r)
    } else if let Some(r) = t.strip_prefix(KIND_STANDARD) {
        ("standard", r)
    } else {
        return None;
    };
    let parts: Vec<&str> = rest.split('"').collect();
    // [" ", "KEY", " ", "commands", " SLOT // comment"]
    if parts.len() < 4 {
        return None;
    }
    let key = parts[1].to_string();
    let commands = parts[3].to_string();
    let slot = if parts.len() >= 5 {
        // コメント部を除き、最初の数値トークンをスロットとみなす
        let tail = parts[4].split("//").next().unwrap_or("");
        tail.split_whitespace()
            .next()
            .and_then(|tok| tok.parse::<i64>().ok())
    } else {
        None
    };
    Some(BindEntry {
        kind: kind.to_string(),
        key,
        commands,
        slot,
        line_index,
    })
}

fn parse_binds(content: &str) -> Vec<BindEntry> {
    content
        .lines()
        .enumerate()
        .filter_map(|(i, line)| parse_bind_line(line, i))
        .collect()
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

/// settings.cfg を日時付きでバックアップし、バックアップ先パスを返す
fn backup_settings(path: &Path) -> Result<PathBuf, String> {
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "settings.cfg".to_string());
    let bak = path.with_file_name(format!("{name}.bak-{ts}"));
    fs::copy(path, &bak).map_err(|e| format!("バックアップに失敗しました: {e}"))?;
    Ok(bak)
}

fn read_state(path: &Path) -> Result<BindsState, String> {
    if !path.exists() {
        return Ok(BindsState {
            path: path.to_string_lossy().to_string(),
            exists: false,
            readonly: false,
            binds: Vec::new(),
        });
    }
    let content = fs::read_to_string(path).map_err(|e| e.to_string())?;
    Ok(BindsState {
        path: path.to_string_lossy().to_string(),
        exists: true,
        readonly: is_readonly(path),
        binds: parse_binds(&content),
    })
}

/// 書き込み共通処理。
/// 読み取り専用で force=false の場合は `READONLY:` 接頭辞のエラーを返し、
/// UI 側で「解除して書くか」を確認できるようにする。
/// force=true の場合は読み取り専用を一時解除して書き、make_readonly に従って属性を戻す。
fn write_lines(
    path: &Path,
    lines: &[String],
    make_readonly: bool,
    force: bool,
) -> Result<String, String> {
    if !path.exists() {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(path, lines.join("\n") + "\n")
            .map_err(|e| format!("書き込みに失敗しました: {e}"))?;
        if make_readonly {
            set_readonly(path, true)?;
        }
        return Ok(String::new());
    }
    let was_readonly = is_readonly(path);
    if was_readonly && !force {
        return Err(
            "READONLY: settings.cfg が読み取り専用になっています。解除して書き込むか確認してください。"
                .to_string(),
        );
    }
    let backup = backup_settings(path)?;
    if was_readonly {
        set_readonly(path, false)?;
    }
    let result = fs::write(path, lines.join("\n") + "\n");
    if let Err(e) = result {
        // 書き込みに失敗したら属性だけは元に戻す
        if was_readonly {
            let _ = set_readonly(path, true);
        }
        return Err(format!("書き込みに失敗しました: {e}"));
    }
    if make_readonly {
        set_readonly(path, true)?;
    }
    Ok(backup.to_string_lossy().to_string())
}

fn validate_key_commands(key: &str, commands: &str) -> Result<(), String> {
    if key.trim().is_empty() {
        return Err("キーが空です".to_string());
    }
    if commands.trim().is_empty() {
        return Err("コマンドが空です".to_string());
    }
    for (name, v) in [("キー", key), ("コマンド", commands)] {
        if v.contains('"') || v.contains('\n') || v.contains('\r') {
            return Err(format!("{name}に引用符や改行は使えません"));
        }
    }
    Ok(())
}

// ---------- Tauri コマンド ----------

/// settings.cfg のバインド状態（パス・存在・読み取り専用・一覧）を返す
#[tauri::command]
pub fn binds_get_state(path: Option<String>) -> Result<BindsState, String> {
    read_state(&resolve_path(&path))
}

/// バインドを設定する。
/// line_index が指す行が同じ種別のバインド行なら、その行のコマンドを差し替える。
/// 無ければ 種別＋キー（＋slot 指定時はスロットも）で既存行を探し、
/// 見つからなければ末尾へ新規行を追加する。
/// 戻り値: (書き込み後の状態, バックアップ先パス)
#[tauri::command]
pub fn binds_set_bind(
    path: Option<String>,
    kind: String,
    key: String,
    commands: String,
    slot: Option<i64>,
    line_index: Option<usize>,
    make_readonly: bool,
    force: bool,
) -> Result<(BindsState, String), String> {
    let prefix = kind_prefix(&kind)?;
    validate_key_commands(&key, &commands)?;
    let p = resolve_path(&path);
    let content = if p.exists() {
        fs::read_to_string(&p).map_err(|e| e.to_string())?
    } else {
        String::new()
    };
    let mut lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();

    let fmt_line = |slot: Option<i64>| -> String {
        match slot {
            Some(s) => format!("{prefix} \"{key}\" \"{commands}\" {s}"),
            None => format!("{prefix} \"{key}\" \"{commands}\""),
        }
    };

    // 差し替え先を探す
    let mut target: Option<usize> = None;
    if let Some(idx) = line_index {
        if let Some(entry) = lines.get(idx).and_then(|l| parse_bind_line(l, idx)) {
            if entry.kind == kind {
                target = Some(idx);
            }
        }
    }
    if target.is_none() {
        for (i, line) in lines.iter().enumerate() {
            if let Some(entry) = parse_bind_line(line, i) {
                if entry.kind == kind
                    && entry.key.eq_ignore_ascii_case(key.trim())
                    && (slot.is_none() || entry.slot == slot)
                {
                    target = Some(i);
                    break;
                }
            }
        }
    }

    match target {
        Some(idx) => {
            // 既存行のスロットは保持する（slot 指定がある場合だけ差し替える）
            let existing_slot = parse_bind_line(&lines[idx], idx).and_then(|e| e.slot);
            let use_slot = slot.or(existing_slot);
            lines[idx] = match use_slot {
                Some(s) => format!("{prefix} \"{key}\" \"{commands}\" {s}"),
                None => format!("{prefix} \"{key}\" \"{commands}\""),
            };
        }
        None => {
            lines.push(fmt_line(slot.or(Some(0))));
        }
    }

    let backup = write_lines(&p, &lines, make_readonly, force)?;
    Ok((read_state(&p)?, backup))
}

/// line_index のバインド行を削除する。
/// 戻り値: (書き込み後の状態, バックアップ先パス)
#[tauri::command]
pub fn binds_remove_bind(
    path: Option<String>,
    line_index: usize,
    make_readonly: bool,
    force: bool,
) -> Result<(BindsState, String), String> {
    let p = resolve_path(&path);
    if !p.exists() {
        return Err("settings.cfg が見つかりません".to_string());
    }
    let content = fs::read_to_string(&p).map_err(|e| e.to_string())?;
    let mut lines: Vec<String> = content.lines().map(|l| l.to_string()).collect();
    match lines.get(line_index).and_then(|l| parse_bind_line(l, line_index)) {
        Some(_) => {
            lines.remove(line_index);
        }
        None => return Err("指定された行はバインド行ではありません".to_string()),
    }
    let backup = write_lines(&p, &lines, make_readonly, force)?;
    Ok((read_state(&p)?, backup))
}

/// 読み取り専用属性だけを変更する
#[tauri::command]
pub fn binds_set_readonly(path: Option<String>, flag: bool) -> Result<(), String> {
    let p = resolve_path(&path);
    if !p.exists() {
        return Err("settings.cfg が見つかりません".to_string());
    }
    set_readonly(&p, flag)
}

/// 手動バックアップ（バックアップ先パスを返す）
#[tauri::command]
pub fn binds_backup(path: Option<String>) -> Result<String, String> {
    let p = resolve_path(&path);
    if !p.exists() {
        return Err("settings.cfg が見つかりません".to_string());
    }
    Ok(backup_settings(&p)?.to_string_lossy().to_string())
}

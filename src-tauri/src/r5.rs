//! R5Reloaded 用 cfg 書き込みモジュール
//!
//! 安全ガード:
//! - 本家 Apex Legends のインストールフォルダへの書き込みは明示的に拒否する。
//! - 書き込み先は R5 の目印（`r5apex.exe` または `platform` フォルダ）がある
//!   フォルダ配下の `platform\cfg` のみに限定する。
//! - 書き込み前には必ずバックアップを取る。

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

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

// ---------- 設定同期（本家 Apex ⇔ R5Reloaded） ----------
//
// 本家: %USERPROFILE%\Saved Games\Respawn\Apex\{local,profile}
// R5  : %USERPROFILE%\Saved Games\Respawn\Apex_fnf\{local,profile}（fnf ビルド）
// 対象は settings.cfg / videoconfig.txt / profile.cfg の3ファイル。
// 世代の違うビルド同士なので、同期は「両側に存在するキーの値だけを
// コピー元からコピー先へ写すキー単位マージ」とし、片側にしかないキーは
// 追加も削除もしない。
// 書き込み前のバックアップ必須。読み取り専用のファイルは黙って解除せず
// `READONLY:` エラーを返し（UI で確認 → force=true で再送）、書き込み後は
// 読み取り専用属性を元の状態に戻す（コンフィグ保護を崩さないため）。

/// 本家 Apex の設定ルート（Saved Games\Respawn\Apex）
pub(crate) fn apex_settings_root() -> PathBuf {
    let mut p = dirs::home_dir().unwrap_or_default();
    p.push("Saved Games");
    p.push("Respawn");
    p.push("Apex");
    p
}

/// R5Reloaded（fnf ビルド）の設定ルート（Saved Games\Respawn\Apex_fnf）
pub(crate) fn r5_settings_root() -> PathBuf {
    let mut p = dirs::home_dir().unwrap_or_default();
    p.push("Saved Games");
    p.push("Respawn");
    p.push("Apex_fnf");
    p
}

#[derive(Clone, Copy, PartialEq)]
enum SyncKind {
    /// settings.cfg（bind 行＋その他コマンド行）
    Settings,
    /// videoconfig.txt / profile.cfg（"key" "value" ペア）
    Kv,
}

struct SyncFileSpec {
    id: &'static str,
    label: &'static str,
    rel: [&'static str; 2],
    kind: SyncKind,
}

static SYNC_FILES: &[SyncFileSpec] = &[
    SyncFileSpec {
        id: "settings",
        label: "settings.cfg（キーバインド等）",
        rel: ["local", "settings.cfg"],
        kind: SyncKind::Settings,
    },
    SyncFileSpec {
        id: "videoconfig",
        label: "videoconfig.txt（映像設定）",
        rel: ["local", "videoconfig.txt"],
        kind: SyncKind::Kv,
    },
    SyncFileSpec {
        id: "profile",
        label: "profile.cfg（ゲームプレイ・感度等）",
        rel: ["profile", "profile.cfg"],
        kind: SyncKind::Kv,
    },
];

#[derive(Serialize, Clone)]
pub struct SyncKeyDiff {
    /// 表示用キー名
    pub key: String,
    pub apex_value: String,
    pub r5_value: String,
}

#[derive(Serialize, Clone)]
pub struct SyncOnlyKey {
    pub key: String,
    pub value: String,
}

#[derive(Serialize)]
pub struct SyncFileDiff {
    pub id: String,
    pub label: String,
    pub apex_path: String,
    pub r5_path: String,
    pub apex_exists: bool,
    pub r5_exists: bool,
    pub apex_modified_unix: Option<i64>,
    pub r5_modified_unix: Option<i64>,
    pub apex_readonly: bool,
    pub r5_readonly: bool,
    /// 両側にあって値が違うキー
    pub changed: Vec<SyncKeyDiff>,
    /// 本家にしかないキー（同期対象外）
    pub only_apex: Vec<SyncOnlyKey>,
    /// R5 にしかないキー（同期対象外）
    pub only_r5: Vec<SyncOnlyKey>,
    /// 両側にあって値が同じキーの数
    pub same_count: usize,
}

#[derive(Serialize)]
pub struct SyncState {
    pub apex_root: String,
    pub r5_root: String,
    pub apex_found: bool,
    pub r5_found: bool,
    /// r5apex.exe 起動中か（本家・R5 共通のプロセス名のため区別しない）
    pub game_running: bool,
    pub files: Vec<SyncFileDiff>,
}

#[derive(Serialize)]
pub struct SyncFileResult {
    pub id: String,
    pub label: String,
    pub changed_keys: usize,
    pub backup_path: String,
    pub skipped: bool,
    pub message: String,
}

#[derive(Serialize)]
pub struct SyncApplyResult {
    pub direction: String,
    pub game_running: bool,
    pub total_changed: usize,
    pub files: Vec<SyncFileResult>,
}

/// パース済みの1エントリ（値の差し替えに使う行内バイト範囲つき）
struct FileEntry {
    /// 同一性キー（bind: "bind:種別:キー:スロット" / その他: "kv:キー名"）
    identity: String,
    display: String,
    value: String,
    value_start: usize,
    value_end: usize,
}

/// `"key" "value"` 形式、または `key "value"` / `key value` 形式の行をパースする。
/// コメント行・括弧だけの行・値のない行は None。
fn parse_kv_line(line: &str) -> Option<FileEntry> {
    let lead = line.len() - line.trim_start().len();
    let t = &line[lead..];
    if t.is_empty() || t.starts_with('/') || t == "{" || t == "}" {
        return None;
    }
    if t.starts_with('"') {
        // 引用符始まり: "key" "value"
        let quotes: Vec<usize> = t.match_indices('"').map(|(i, _)| i).collect();
        if quotes.len() < 4 {
            return None;
        }
        let key = &t[quotes[0] + 1..quotes[1]];
        if key.is_empty() || key.contains(char::is_whitespace) {
            return None;
        }
        return Some(FileEntry {
            identity: format!("kv:{key}"),
            display: key.to_string(),
            value: t[quotes[2] + 1..quotes[3]].to_string(),
            value_start: lead + quotes[2] + 1,
            value_end: lead + quotes[3],
        });
    }
    // 裸キー始まり: key "value" または key value
    let key_end = t.find(char::is_whitespace).unwrap_or(t.len());
    let key = &t[..key_end];
    if key.is_empty() || key.contains('{') || key.contains('}') || key.contains('"') {
        return None;
    }
    let rest = &t[key_end..];
    let rest_lead = rest.len() - rest.trim_start().len();
    let rest_t = &rest[rest_lead..];
    if rest_t.is_empty() {
        return None;
    }
    if let Some(q1) = rest_t.find('"') {
        let after = &rest_t[q1 + 1..];
        let q2 = after.find('"')?;
        let vstart = lead + key_end + rest_lead + q1 + 1;
        return Some(FileEntry {
            identity: format!("kv:{key}"),
            display: key.to_string(),
            value: after[..q2].to_string(),
            value_start: vstart,
            value_end: vstart + q2,
        });
    }
    let tok_end = rest_t.find(char::is_whitespace).unwrap_or(rest_t.len());
    let vstart = lead + key_end + rest_lead;
    Some(FileEntry {
        identity: format!("kv:{key}"),
        display: key.to_string(),
        value: rest_t[..tok_end].to_string(),
        value_start: vstart,
        value_end: vstart + tok_end,
    })
}

/// settings.cfg の1行をパースする（bind 行は種別＋キー＋スロットで識別し、
/// コマンド文字列を値とする。それ以外はキー名で識別できる行のみ対象）
fn parse_settings_line(line: &str) -> Option<FileEntry> {
    if let Some(b) = crate::binds::parse_bind_line(line, 0) {
        let quotes: Vec<usize> = line.match_indices('"').map(|(i, _)| i).collect();
        if quotes.len() < 4 {
            return None;
        }
        let prefix = if b.kind == "held" {
            "bind_held_US_standard"
        } else {
            "bind_US_standard"
        };
        let slot_disp = b
            .slot
            .map(|s| format!(" スロット{s}"))
            .unwrap_or_default();
        return Some(FileEntry {
            identity: format!(
                "bind:{}:{}:{}",
                b.kind,
                b.key.to_uppercase(),
                b.slot.map(|s| s.to_string()).unwrap_or_default()
            ),
            display: format!("{prefix} \"{}\"{}", b.key, slot_disp),
            value: b.commands,
            value_start: quotes[2] + 1,
            value_end: quotes[3],
        });
    }
    parse_kv_line(line)
}

fn parse_entries(content: &str, kind: SyncKind) -> Vec<FileEntry> {
    content
        .lines()
        .filter_map(|line| match kind {
            SyncKind::Settings => parse_settings_line(line),
            SyncKind::Kv => parse_kv_line(line),
        })
        .collect()
}

/// identity → エントリ（重複時は後勝ち）
fn entries_map<'a>(entries: &'a [FileEntry]) -> BTreeMap<String, &'a FileEntry> {
    let mut m = BTreeMap::new();
    for e in entries {
        m.insert(e.identity.clone(), e);
    }
    m
}

fn file_modified_unix(path: &Path) -> Option<i64> {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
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

/// 同期用バックアップ（`<ファイル名>.bak-YYYYMMDD-HHMMSS`、binds.rs と同じ命名）
fn backup_sync_file(path: &Path) -> Result<PathBuf, String> {
    let ts = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "config".to_string());
    let bak = path.with_file_name(format!("{name}.bak-{ts}"));
    fs::copy(path, &bak).map_err(|e| format!("バックアップに失敗しました: {e}"))?;
    Ok(bak)
}

fn build_diff(spec: &SyncFileSpec, apex_root: &Path, r5_root: &Path) -> SyncFileDiff {
    let apex_path = apex_root.join(spec.rel[0]).join(spec.rel[1]);
    let r5_path = r5_root.join(spec.rel[0]).join(spec.rel[1]);
    let apex_exists = apex_path.exists();
    let r5_exists = r5_path.exists();
    let mut diff = SyncFileDiff {
        id: spec.id.to_string(),
        label: spec.label.to_string(),
        apex_path: apex_path.to_string_lossy().to_string(),
        r5_path: r5_path.to_string_lossy().to_string(),
        apex_exists,
        r5_exists,
        apex_modified_unix: if apex_exists {
            file_modified_unix(&apex_path)
        } else {
            None
        },
        r5_modified_unix: if r5_exists {
            file_modified_unix(&r5_path)
        } else {
            None
        },
        apex_readonly: apex_exists && is_readonly(&apex_path),
        r5_readonly: r5_exists && is_readonly(&r5_path),
        changed: Vec::new(),
        only_apex: Vec::new(),
        only_r5: Vec::new(),
        same_count: 0,
    };
    if !apex_exists || !r5_exists {
        return diff;
    }
    let (Ok(apex_content), Ok(r5_content)) = (
        fs::read_to_string(&apex_path),
        fs::read_to_string(&r5_path),
    ) else {
        return diff;
    };
    let apex_entries = parse_entries(&apex_content, spec.kind);
    let r5_entries = parse_entries(&r5_content, spec.kind);
    let apex_map = entries_map(&apex_entries);
    let r5_map = entries_map(&r5_entries);
    for (identity, ae) in &apex_map {
        match r5_map.get(identity) {
            Some(re) => {
                if ae.value != re.value {
                    diff.changed.push(SyncKeyDiff {
                        key: ae.display.clone(),
                        apex_value: ae.value.clone(),
                        r5_value: re.value.clone(),
                    });
                } else {
                    diff.same_count += 1;
                }
            }
            None => diff.only_apex.push(SyncOnlyKey {
                key: ae.display.clone(),
                value: ae.value.clone(),
            }),
        }
    }
    for (identity, re) in &r5_map {
        if !apex_map.contains_key(identity) {
            diff.only_r5.push(SyncOnlyKey {
                key: re.display.clone(),
                value: re.value.clone(),
            });
        }
    }
    diff
}

/// ターゲット内容へソースの値をキー単位でマージした新内容と、変更キー数を返す
fn merge_content(
    target_content: &str,
    kind: SyncKind,
    source_values: &BTreeMap<String, String>,
) -> (String, usize) {
    let mut changed_ids: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut out: Vec<String> = Vec::new();
    for line in target_content.lines() {
        let entry = match kind {
            SyncKind::Settings => parse_settings_line(line),
            SyncKind::Kv => parse_kv_line(line),
        };
        match entry {
            Some(e) => {
                if let Some(src) = source_values.get(&e.identity) {
                    if *src != e.value {
                        let mut newline = String::with_capacity(line.len() + src.len());
                        newline.push_str(&line[..e.value_start]);
                        newline.push_str(src);
                        newline.push_str(&line[e.value_end..]);
                        out.push(newline);
                        changed_ids.insert(e.identity);
                        continue;
                    }
                }
                out.push(line.to_string());
            }
            None => out.push(line.to_string()),
        }
    }
    let mut s = out.join("\n");
    s.push('\n');
    (s, changed_ids.len())
}

/// 指定プロセスが起動中かどうか（steam.rs と同じ ToolHelp スナップショット方式）
#[cfg(windows)]
fn process_running(exe_name: &str) -> bool {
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
                if name.eq_ignore_ascii_case(exe_name) {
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
fn process_running(_exe_name: &str) -> bool {
    false
}

/// r5apex.exe（本家・R5 共通のプロセス名）が起動中か
pub(crate) fn r5apex_running() -> bool {
    process_running("r5apex.exe")
}

// ---------- Tauri コマンド（設定同期） ----------

/// 両側のパス・存在・更新日時・差分を返す
#[tauri::command]
pub fn sync_get_state() -> SyncState {
    let apex_root = apex_settings_root();
    let r5_root = r5_settings_root();
    SyncState {
        apex_found: apex_root.is_dir(),
        r5_found: r5_root.is_dir(),
        game_running: r5apex_running(),
        files: SYNC_FILES
            .iter()
            .map(|spec| build_diff(spec, &apex_root, &r5_root))
            .collect(),
        apex_root: apex_root.to_string_lossy().to_string(),
        r5_root: r5_root.to_string_lossy().to_string(),
    }
}

/// キー単位マージで同期する。direction は "to_r5"（本家→R5）か "to_apex"（R5→本家）。
/// 書き込み先が読み取り専用で force=false の場合は何も書かず `READONLY:` エラーを返す。
/// force=true の場合は一時的に解除して書き、書き込み後に元の属性へ戻す。
#[tauri::command]
pub fn sync_apply(direction: String, force: bool) -> Result<SyncApplyResult, String> {
    let (src_root, dst_root) = match direction.as_str() {
        "to_r5" => (apex_settings_root(), r5_settings_root()),
        "to_apex" => (r5_settings_root(), apex_settings_root()),
        _ => return Err(format!("不明な同期方向です: {direction}")),
    };
    let running = r5apex_running();

    struct Plan {
        spec: &'static SyncFileSpec,
        dst_path: PathBuf,
        new_content: String,
        changed: usize,
        skip_message: Option<String>,
    }

    // まず全ファイル分の計画を立て、読み取り専用で止まる場合は書き込み前に返す
    let mut plans: Vec<Plan> = Vec::new();
    let mut readonly_blocked: Vec<&str> = Vec::new();
    for spec in SYNC_FILES {
        let src_path = src_root.join(spec.rel[0]).join(spec.rel[1]);
        let dst_path = dst_root.join(spec.rel[0]).join(spec.rel[1]);
        if !src_path.exists() {
            plans.push(Plan {
                spec,
                dst_path,
                new_content: String::new(),
                changed: 0,
                skip_message: Some("コピー元ファイルが見つかりません".to_string()),
            });
            continue;
        }
        if !dst_path.exists() {
            plans.push(Plan {
                spec,
                dst_path,
                new_content: String::new(),
                changed: 0,
                skip_message: Some(
                    "コピー先ファイルが見つかりません（ファイル自体は作成しません）".to_string(),
                ),
            });
            continue;
        }
        let src_content = fs::read_to_string(&src_path)
            .map_err(|e| format!("{} の読み込みに失敗しました: {e}", spec.label))?;
        let dst_content = fs::read_to_string(&dst_path)
            .map_err(|e| format!("{} の読み込みに失敗しました: {e}", spec.label))?;
        let source_values: BTreeMap<String, String> =
            entries_map(&parse_entries(&src_content, spec.kind))
                .into_iter()
                .map(|(k, e)| (k, e.value.clone()))
                .collect();
        let (new_content, changed) = merge_content(&dst_content, spec.kind, &source_values);
        if changed > 0 && is_readonly(&dst_path) && !force {
            readonly_blocked.push(spec.label);
        }
        plans.push(Plan {
            spec,
            dst_path,
            new_content,
            changed,
            skip_message: None,
        });
    }
    if !readonly_blocked.is_empty() {
        return Err(format!(
            "READONLY: 次のファイルが読み取り専用です: {}",
            readonly_blocked.join("、")
        ));
    }

    let mut results: Vec<SyncFileResult> = Vec::new();
    let mut total = 0usize;
    for plan in plans {
        if let Some(msg) = plan.skip_message {
            results.push(SyncFileResult {
                id: plan.spec.id.to_string(),
                label: plan.spec.label.to_string(),
                changed_keys: 0,
                backup_path: String::new(),
                skipped: true,
                message: msg,
            });
            continue;
        }
        if plan.changed == 0 {
            results.push(SyncFileResult {
                id: plan.spec.id.to_string(),
                label: plan.spec.label.to_string(),
                changed_keys: 0,
                backup_path: String::new(),
                skipped: false,
                message: "差分はありません".to_string(),
            });
            continue;
        }
        let backup = backup_sync_file(&plan.dst_path)?;
        let was_readonly = is_readonly(&plan.dst_path);
        if was_readonly {
            set_readonly(&plan.dst_path, false)?;
        }
        let write_result = fs::write(&plan.dst_path, &plan.new_content);
        // 読み取り専用属性は成功・失敗にかかわらず元の状態へ戻す
        if was_readonly {
            let _ = set_readonly(&plan.dst_path, true);
        }
        write_result.map_err(|e| format!("{} の書き込みに失敗しました: {e}", plan.spec.label))?;
        total += plan.changed;
        results.push(SyncFileResult {
            id: plan.spec.id.to_string(),
            label: plan.spec.label.to_string(),
            changed_keys: plan.changed,
            backup_path: backup.to_string_lossy().to_string(),
            skipped: false,
            message: format!("{} キーを同期しました", plan.changed),
        });
    }
    Ok(SyncApplyResult {
        direction,
        game_running: running,
        total_changed: total,
        files: results,
    })
}

// ---------- 起動オプション統一（Steam ⇔ R5 startup_client_retail.cfg） ----------
//
// R5 の起動パラメータは <R5ルート>\platform\cfg\system\startup_client_retail.cfg
// に1行1パラメータで書く方式（r5sdk README で確認）。
// 次の4行は R5 の動作に必須なので、同期後も必ず保持する：
//   -noserverdll / -fnf / -showdevmenu / -playlistfile "playlists_r5_patch.txt"
// 正は Steam 側の起動オプション文字列とし、R5 側は必須行を保持したまま
// 共通オプションを行形式で揃える。書き込み前は必ずバックアップする
// （命名は設定同期と同じ `<ファイル名>.bak-YYYYMMDD-HHMMSS`）。

/// 必須行（照合用フラグ, 不足時に補う標準形）
const REQUIRED_STARTUP_LINES: &[(&str, &str)] = &[
    ("-noserverdll", "-noserverdll"),
    ("-fnf", "-fnf"),
    ("-showdevmenu", "-showdevmenu"),
    ("-playlistfile", "-playlistfile \"playlists_r5_patch.txt\""),
];

#[derive(Serialize)]
pub struct R5LaunchState {
    /// 解決した R5 ルート
    pub root: String,
    pub file_path: String,
    pub file_exists: bool,
    /// 現在ファイルに在る必須行（そのままの表記）
    pub required_present: Vec<String>,
    /// 不足している必須行（同期時に補われる標準形）
    pub required_missing: Vec<String>,
    /// 現在ファイルの必須行以外（オプション行）
    pub current_units: Vec<String>,
    /// Steam 側文字列をパラメータ単位に分解したもの
    pub steam_units: Vec<String>,
    /// 両側にあるもの
    pub in_sync: Vec<String>,
    /// Steam にあって R5 に無いもの（同期で追加）
    pub to_add: Vec<String>,
    /// R5 にあって Steam に無いもの（同期で削除）
    pub to_remove: Vec<String>,
}

#[derive(Serialize)]
pub struct R5LaunchApplyResult {
    pub backup_path: String,
    pub added: usize,
    pub removed: usize,
    pub added_required: usize,
    pub state: R5LaunchState,
}

fn default_r5_root() -> PathBuf {
    PathBuf::from("C:\\R5Reloaded")
}

fn resolve_r5_root(root: Option<String>) -> Result<PathBuf, String> {
    let p = match root {
        Some(r) if !r.trim().is_empty() => PathBuf::from(r.trim()),
        _ => default_r5_root(),
    };
    guard_r5_root(&p)?;
    Ok(p)
}

fn startup_cfg_path(root: &Path) -> PathBuf {
    root.join("platform")
        .join("cfg")
        .join("system")
        .join("startup_client_retail.cfg")
}

/// ダブルクォート内を壊さない起動オプション文字列のトークン分割
fn tokenize_launch_options(s: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut cur = String::new();
    let mut in_quotes = false;
    for ch in s.chars() {
        if ch == '"' {
            in_quotes = !in_quotes;
            cur.push(ch);
        } else if ch.is_whitespace() && !in_quotes {
            if !cur.is_empty() {
                tokens.push(std::mem::take(&mut cur));
            }
        } else {
            cur.push(ch);
        }
    }
    if !cur.is_empty() {
        tokens.push(cur);
    }
    tokens
}

/// 起動オプション文字列を「1パラメータ＝1単位」に分解する。
/// `+` / `-` で始まるトークンが新しい単位の開始で、それ以外のトークンは
/// 直前の単位の値として付ける（例: `+fps_max 180`、`-playlistfile "x.txt"`）。
fn split_launch_units(s: &str) -> Vec<String> {
    let mut units: Vec<String> = Vec::new();
    for tok in tokenize_launch_options(s) {
        if tok.starts_with('+') || tok.starts_with('-') || units.is_empty() {
            units.push(tok);
        } else if let Some(last) = units.last_mut() {
            last.push(' ');
            last.push_str(&tok);
        }
    }
    units
        .into_iter()
        .map(|u| u.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|u| !u.is_empty())
        .collect()
}

fn first_token(line: &str) -> String {
    tokenize_launch_options(line)
        .first()
        .cloned()
        .unwrap_or_default()
}

fn is_required_line(line: &str) -> bool {
    let ft = first_token(line).to_lowercase();
    REQUIRED_STARTUP_LINES.iter().any(|(flag, _)| *flag == ft)
}

fn build_launch_state(root: &Path, steam_options: &str) -> Result<R5LaunchState, String> {
    let file = startup_cfg_path(root);
    let file_exists = file.exists();
    let mut required_present: Vec<String> = Vec::new();
    let mut current_units: Vec<String> = Vec::new();
    if file_exists {
        let content =
            fs::read_to_string(&file).map_err(|e| format!("読み込みに失敗しました: {e}"))?;
        for raw in content.lines() {
            let line = raw.trim();
            if line.is_empty() || line.starts_with("//") || line.starts_with('#') {
                continue;
            }
            if is_required_line(line) {
                required_present.push(line.to_string());
            } else {
                // 1行1パラメータ形式なので行そのものが1単位
                current_units.push(line.split_whitespace().collect::<Vec<_>>().join(" "));
            }
        }
    }
    let mut required_missing: Vec<String> = Vec::new();
    for (flag, canonical) in REQUIRED_STARTUP_LINES {
        let present = required_present
            .iter()
            .any(|l| first_token(l).eq_ignore_ascii_case(flag));
        if !present {
            required_missing.push(canonical.to_string());
        }
    }
    let steam_units = split_launch_units(steam_options);
    let in_sync: Vec<String> = steam_units
        .iter()
        .filter(|u| current_units.contains(u))
        .cloned()
        .collect();
    let to_add: Vec<String> = steam_units
        .iter()
        .filter(|u| !current_units.contains(u))
        .cloned()
        .collect();
    let to_remove: Vec<String> = current_units
        .iter()
        .filter(|u| !steam_units.contains(u))
        .cloned()
        .collect();
    Ok(R5LaunchState {
        root: root.to_string_lossy().to_string(),
        file_path: file.to_string_lossy().to_string(),
        file_exists,
        required_present,
        required_missing,
        current_units,
        steam_units,
        in_sync,
        to_add,
        to_remove,
    })
}

/// R5 起動オプションの現状と、Steam 側文字列との差分を返す
#[tauri::command]
pub fn r5_launch_get_state(
    root: Option<String>,
    steam_options: String,
) -> Result<R5LaunchState, String> {
    let root = resolve_r5_root(root)?;
    build_launch_state(&root, &steam_options)
}

/// Steam 側の起動オプションを正として R5 の startup cfg へ同期する。
/// 必須行は保持し（不足分は標準形で補う）、書き込み前に必ずバックアップする。
#[tauri::command]
pub fn r5_launch_apply(
    root: Option<String>,
    steam_options: String,
) -> Result<R5LaunchApplyResult, String> {
    let root = resolve_r5_root(root)?;
    let before = build_launch_state(&root, &steam_options)?;
    let file = startup_cfg_path(&root);

    // 必須行ブロック：在る行は表記そのまま、無い行は標準形で補う
    let mut lines: Vec<String> = Vec::new();
    for (flag, canonical) in REQUIRED_STARTUP_LINES {
        match before
            .required_present
            .iter()
            .find(|l| first_token(l).eq_ignore_ascii_case(flag))
        {
            Some(existing) => lines.push(existing.clone()),
            None => lines.push(canonical.to_string()),
        }
    }
    lines.extend(before.steam_units.iter().cloned());
    let mut content = lines.join("\n");
    content.push('\n');

    let mut backup_path = String::new();
    if file.exists() {
        backup_path = backup_sync_file(&file)?.to_string_lossy().to_string();
    } else if let Some(parent) = file.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs::write(&file, content).map_err(|e| format!("書き込みに失敗しました: {e}"))?;

    let state = build_launch_state(&root, &steam_options)?;
    Ok(R5LaunchApplyResult {
        backup_path,
        added: before.to_add.len(),
        removed: before.to_remove.len(),
        added_required: before.required_missing.len(),
        state,
    })
}

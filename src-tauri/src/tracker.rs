//! 戦績トラッカー: ALS API（api.mozambiquehe.re）クライアント + SQLite 保存
//!
//! - プレイヤー名とプラットフォームから戦績を取得し、スナップショットとして
//!   ローカル SQLite（`%APPDATA%\ApexToolJP\tracker.db`）に蓄積する。
//! - API キーは利用者自身が ALS（apexlegendsstatus.com）で無料取得したものを使う。
//!   TODO: API キーの保存は OS の資格情報ストア等、安全な場所へ移す。

use rusqlite::Connection;
use serde::Serialize;
use std::path::PathBuf;

const ALS_API_BASE: &str = "https://api.mozambiquehe.re/bridge";

#[derive(Serialize)]
pub struct Snapshot {
    pub id: i64,
    /// 取得時刻（UNIX 秒）
    pub taken_at: i64,
    pub player: String,
    pub platform: String,
    /// ランクスコア（RP / AP）
    pub rank_score: Option<i64>,
    /// ランク名（例: Diamond 2）
    pub rank_name: Option<String>,
    /// アカウントレベル
    pub level: Option<i64>,
    /// 累計キル数（取得できた場合）
    pub kills: Option<i64>,
}

/// SQLite ファイルの保存先
fn db_path() -> Result<PathBuf, String> {
    let mut dir = dirs::data_dir().ok_or("データフォルダが取得できません")?;
    dir.push("ApexToolJP");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    dir.push("tracker.db");
    Ok(dir)
}

fn open_db() -> Result<Connection, String> {
    let conn = Connection::open(db_path()?).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS snapshots (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            taken_at   INTEGER NOT NULL,
            player     TEXT NOT NULL,
            platform   TEXT NOT NULL,
            rank_score INTEGER,
            rank_name  TEXT,
            level      INTEGER,
            kills      INTEGER
        );",
    )
    .map_err(|e| e.to_string())?;
    Ok(conn)
}

// ---------- Tauri コマンド ----------

/// DB ファイルのパスを返す（画面表示・デバッグ用）
#[tauri::command]
pub fn tracker_db_path() -> Result<String, String> {
    Ok(db_path()?.to_string_lossy().to_string())
}

/// ALS API から現在の戦績を取得してスナップショットを保存し、保存内容を返す
#[tauri::command]
pub async fn tracker_fetch_snapshot(
    api_key: String,
    player: String,
    platform: String,
) -> Result<Snapshot, String> {
    let url = format!(
        "{ALS_API_BASE}?auth={api_key}&player={player}&platform={platform}",
        // TODO: player 名の URL エンコード（現状は英数字前提）
    );
    let resp = reqwest::get(&url)
        .await
        .map_err(|e| format!("ALS API への接続に失敗しました: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("ALS API がエラーを返しました: {}", resp.status()));
    }
    let json: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| format!("レスポンスの解析に失敗しました: {e}"))?;

    // ALS API: global.rank.rankScore / global.rank.rankName+rankDiv / global.level
    let global = &json["global"];
    let rank_score = global["rank"]["rankScore"].as_i64();
    let rank_name = match (
        global["rank"]["rankName"].as_str(),
        global["rank"]["rankDiv"].as_i64(),
    ) {
        (Some(name), Some(div)) => Some(format!("{name} {div}")),
        (Some(name), None) => Some(name.to_string()),
        _ => None,
    };
    let level = global["level"].as_i64();
    // TODO: 累計キル数は total.kills.value 等、レスポンス構造の確定後に取得する
    let kills: Option<i64> = None;

    let taken_at = chrono::Utc::now().timestamp();
    let conn = open_db()?;
    conn.execute(
        "INSERT INTO snapshots (taken_at, player, platform, rank_score, rank_name, level, kills)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![taken_at, player, platform, rank_score, rank_name, level, kills],
    )
    .map_err(|e| e.to_string())?;

    Ok(Snapshot {
        id: conn.last_insert_rowid(),
        taken_at,
        player,
        platform,
        rank_score,
        rank_name,
        level,
        kills,
    })
}

/// 保存済みスナップショットを新しい順に返す
#[tauri::command]
pub fn tracker_list_snapshots(
    player: String,
    limit: i64,
) -> Result<Vec<Snapshot>, String> {
    let conn = open_db()?;
    let mut stmt = conn
        .prepare(
            "SELECT id, taken_at, player, platform, rank_score, rank_name, level, kills
             FROM snapshots WHERE player = ?1 ORDER BY taken_at DESC LIMIT ?2",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(rusqlite::params![player, limit], |row| {
            Ok(Snapshot {
                id: row.get(0)?,
                taken_at: row.get(1)?,
                player: row.get(2)?,
                platform: row.get(3)?,
                rank_score: row.get(4)?,
                rank_name: row.get(5)?,
                level: row.get(6)?,
                kills: row.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

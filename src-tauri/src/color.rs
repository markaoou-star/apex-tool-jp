//! 色調調整モジュール（デジタルバイブランス / Gamma）
//!
//! 設計:
//! - 実デバイス操作は NVAPI ラッパー経由で行う想定。
//!   デジタルバイブランスは NVAPI の DVC（Digital Vibrance Control、
//!   `NvAPI_NVIDIA_SetDVCLevel` / `NvAPI_NVIDIA_GetDVCLevel` 系）、
//!   Gamma は NVAPI のディスプレイ設定、または Win32 の
//!   `SetDeviceGammaRamp` によるガンマランプ書き換えを想定する。
//! - 現在の実装はスタブ: 値の管理・保存・復元の流れは実装済みで、
//!   実デバイスへの適用部分だけが TODO（`nvapi_apply` / `nvapi_get_current`）。
//! - 初回適用時に「元の値」を `%APPDATA%\ApexToolJP\color.json` へ保存し、
//!   「元に戻す」操作とアプリ終了時（lib.rs の ExitRequested フック）に復元する。

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

/// デジタルバイブランスの範囲（NVIDIA コントロールパネル準拠: 0〜100、既定 50）
pub const VIBRANCE_MIN: i32 = 0;
pub const VIBRANCE_MAX: i32 = 100;
/// Gamma の範囲（既定 1.0）
pub const GAMMA_MIN: f32 = 0.3;
pub const GAMMA_MAX: f32 = 3.0;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq)]
pub struct ColorSettings {
    /// デジタルバイブランス（0〜100、既定 50）
    pub digital_vibrance: i32,
    /// Gamma（既定 1.0）
    pub gamma: f32,
}

impl Default for ColorSettings {
    fn default() -> Self {
        Self {
            digital_vibrance: 50,
            gamma: 1.0,
        }
    }
}

impl ColorSettings {
    fn clamped(mut self) -> Self {
        self.digital_vibrance = self.digital_vibrance.clamp(VIBRANCE_MIN, VIBRANCE_MAX);
        self.gamma = self.gamma.clamp(GAMMA_MIN, GAMMA_MAX);
        self
    }
}

#[derive(Serialize)]
pub struct ColorState {
    /// 現在適用中（として管理している）値
    pub current: ColorSettings,
    /// 復元用の元の値（未適用なら None）
    pub original: Option<ColorSettings>,
    /// NVAPI が利用可能か（スタブ期間中は false）
    pub nvapi_available: bool,
    /// スタブ動作中か（true の間は実デバイスへは反映されない）
    pub stub_mode: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct ColorStore {
    current: ColorSettings,
    original: Option<ColorSettings>,
}

// ---------- 保存 ----------

fn color_store_path() -> Result<PathBuf, String> {
    let mut dir = dirs::data_dir().ok_or("データフォルダが取得できません")?;
    dir.push("ApexToolJP");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    dir.push("color.json");
    Ok(dir)
}

fn load_store() -> ColorStore {
    let Ok(path) = color_store_path() else {
        return ColorStore::default();
    };
    if !path.exists() {
        return ColorStore::default();
    }
    fs::read_to_string(&path)
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default()
}

fn save_store(store: &ColorStore) -> Result<(), String> {
    let path = color_store_path()?;
    let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    fs::write(&path, text).map_err(|e| format!("色調設定の保存に失敗しました: {e}"))
}

fn to_state(store: &ColorStore) -> ColorState {
    ColorState {
        current: store.current,
        original: store.original,
        nvapi_available: false, // TODO: NVAPI 初期化に成功したら true にする
        stub_mode: true,        // TODO: 実適用が入ったら false にする
    }
}

// ---------- NVAPI スタブ（TODO: 実装） ----------

/// デバイスの現在値を取得する
/// TODO: NVAPI ラッパー（nvapi クレート等）で
///       `NvAPI_NVIDIA_GetDVCLevel` と現在のガンマランプから実値を読む。
fn nvapi_get_current() -> ColorSettings {
    // スタブ: NVIDIA 既定値を返す
    ColorSettings::default()
}

/// デバイスへ値を適用する
/// TODO: デジタルバイブランスは `NvAPI_NVIDIA_SetDVCLevel`、
///       Gamma はガンマランプ（`SetDeviceGammaRamp`）または NVAPI 経由で適用する。
///       対象ディスプレイ（Apex を表示しているモニター）の選択もここで行う。
fn nvapi_apply(_settings: &ColorSettings) -> Result<(), String> {
    // スタブ: 実デバイスへは何もしない
    Ok(())
}

// ---------- Tauri コマンド ----------

/// 現在の色調状態を返す
#[tauri::command]
pub fn color_get_state() -> ColorState {
    to_state(&load_store())
}

/// 色調を即時適用する（スライダーの onChange から呼ばれる想定）
/// 初回適用時に元の値を保存する。
#[tauri::command]
pub fn color_apply(digital_vibrance: i32, gamma: f32) -> Result<ColorState, String> {
    let mut store = load_store();
    if store.original.is_none() {
        store.original = Some(nvapi_get_current());
    }
    let next = ColorSettings {
        digital_vibrance,
        gamma,
    }
    .clamped();
    nvapi_apply(&next)?;
    store.current = next;
    save_store(&store)?;
    Ok(to_state(&store))
}

/// 元の値へ復元する
#[tauri::command]
pub fn color_restore_original() -> Result<ColorState, String> {
    let mut store = load_store();
    if let Some(original) = store.original.take() {
        nvapi_apply(&original)?;
        store.current = original;
        save_store(&store)?;
    }
    Ok(to_state(&store))
}

/// アプリ終了時に呼ばれる復元処理（lib.rs の RunEvent::ExitRequested から）
pub fn restore_on_exit() {
    let mut store = load_store();
    if let Some(original) = store.original.take() {
        // 終了時は失敗しても処理を止めない
        let _ = nvapi_apply(&original);
        store.current = original;
        let _ = save_store(&store);
    }
}

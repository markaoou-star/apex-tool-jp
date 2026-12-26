//! 色調調整モジュール（デジタルバイブランス / Gamma）
//!
//! 実装（v0.2.0 で実働化）:
//! - デジタルバイブランス: `nvapi64.dll` を libloading で動的ロードし、
//!   `nvapi_QueryInterface` 経由で関数アドレスを取得して
//!   `NvAPI_Initialize` → `NvAPI_EnumNvidiaDisplayHandle` →
//!   `NvAPI_NVIDIA_GetDVCInfoEx` / `NvAPI_NVIDIA_SetDVCLevelEx` を呼ぶ。
//!   DVC のレベル範囲（min〜max）はデバイスから取得した値で 0〜100% に換算する。
//!   NVAPI が使えない環境（非 NVIDIA 等）ではエラーを返し、アプリは落とさない。
//! - Gamma: Win32 の `GetDeviceGammaRamp` / `SetDeviceGammaRamp` で
//!   プライマリディスプレイのガンマランプを書き換える。
//!   元のランプは初回適用時にそのまま保存し、復元時はそれを書き戻す（完全復元）。
//! - 初回適用時に「元の値」を `%APPDATA%\ApexToolJP\color.json` へ保存し、
//!   「元に戻す」操作とアプリ終了時（lib.rs の ExitRequested フック）に復元する。

use serde::{Deserialize, Serialize};
use std::ffi::c_void;
use std::fs;
use std::path::PathBuf;
use std::sync::OnceLock;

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
    /// NVAPI が利用可能か（NVIDIA GPU + ドライバが必要）
    pub nvapi_available: bool,
    /// スタブ動作中か（実実装になったため常に false）
    pub stub_mode: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct ColorStore {
    current: ColorSettings,
    original: Option<ColorSettings>,
    /// 初回適用時に読み取った元のガンマランプ（RGB 各 256 段 = 768 要素）。
    /// 復元時はこのランプをそのまま書き戻す。
    #[serde(default)]
    original_ramp: Option<Vec<u16>>,
    /// 初回適用時に読み取った元の DVC 生レベル（%換算を介さず正確に復元するため）
    #[serde(default)]
    original_dvc_level: Option<i32>,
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
        nvapi_available: nvapi().is_some(),
        stub_mode: false,
    }
}

// ---------- NVAPI（デジタルバイブランス） ----------

// nvapi_QueryInterface へ渡す関数 ID
const NVAPI_INITIALIZE_ID: u32 = 0x0150_E828;
const NVAPI_ENUM_DISPLAY_HANDLE_ID: u32 = 0x9ABD_D40D;
const NVAPI_GET_DVC_INFO_EX_ID: u32 = 0x0A48_241B;
const NVAPI_SET_DVC_LEVEL_EX_ID: u32 = 0x4A82_C2B1;

type QueryInterfaceFn = unsafe extern "C" fn(u32) -> *mut c_void;
type InitializeFn = unsafe extern "C" fn() -> i32;
type EnumDisplayHandleFn = unsafe extern "C" fn(u32, *mut *mut c_void) -> i32;
type GetDvcInfoExFn = unsafe extern "C" fn(*mut c_void, *mut NvDvcInfoEx) -> i32;
type SetDvcLevelExFn = unsafe extern "C" fn(*mut c_void, *const NvDvcInfoEx) -> i32;

/// NV_DVC_INFO_EX（nvapi.h）
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct NvDvcInfoEx {
    version: u32,
    current_level: i32,
    default_level: i32,
    min_level: i32,
    max_level: i32,
}

impl NvDvcInfoEx {
    fn new() -> Self {
        Self {
            // MAKE_NVAPI_VERSION(sizeof(NV_DVC_INFO_EX), 1)
            version: ((std::mem::size_of::<Self>() as u32) << 16) | 1,
            ..Default::default()
        }
    }
}

/// 解決済みの NVAPI 関数アドレス（生ポインタを usize で保持する）
struct NvApi {
    enum_display: usize,
    get_dvc: usize,
    set_dvc: usize,
}

// SAFETY: 保持するのは DLL 内の関数アドレスのみで、参照先はプロセス終了まで有効
// （Library を forget してアンロードを防ぐ）。
unsafe impl Send for NvApi {}
unsafe impl Sync for NvApi {}

static NVAPI: OnceLock<Option<NvApi>> = OnceLock::new();

fn nvapi() -> Option<&'static NvApi> {
    NVAPI.get_or_init(|| unsafe { load_nvapi().ok() }).as_ref()
}

unsafe fn load_nvapi() -> Result<NvApi, String> {
    let lib = libloading::Library::new("nvapi64.dll")
        .map_err(|e| format!("nvapi64.dll を読み込めませんでした: {e}"))?;
    let query: QueryInterfaceFn = *lib
        .get::<QueryInterfaceFn>(b"nvapi_QueryInterface")
        .map_err(|e| format!("nvapi_QueryInterface が見つかりません: {e}"))?;

    let init_ptr = query(NVAPI_INITIALIZE_ID);
    if init_ptr.is_null() {
        return Err("NvAPI_Initialize が取得できませんでした".to_string());
    }
    let initialize: InitializeFn = std::mem::transmute(init_ptr);
    let status = initialize();
    if status != 0 {
        return Err(format!("NvAPI_Initialize が失敗しました (status={status})"));
    }

    let enum_ptr = query(NVAPI_ENUM_DISPLAY_HANDLE_ID);
    let get_ptr = query(NVAPI_GET_DVC_INFO_EX_ID);
    let set_ptr = query(NVAPI_SET_DVC_LEVEL_EX_ID);
    if enum_ptr.is_null() || get_ptr.is_null() || set_ptr.is_null() {
        return Err("NVAPI の DVC 関数が取得できませんでした".to_string());
    }

    // DLL はプロセス終了まで読み込んだままにする（関数アドレスの寿命保証）
    std::mem::forget(lib);
    Ok(NvApi {
        enum_display: enum_ptr as usize,
        get_dvc: get_ptr as usize,
        set_dvc: set_ptr as usize,
    })
}

fn primary_display_handle(api: &NvApi) -> Result<*mut c_void, String> {
    let f: EnumDisplayHandleFn = unsafe { std::mem::transmute(api.enum_display) };
    let mut handle: *mut c_void = std::ptr::null_mut();
    let status = unsafe { f(0, &mut handle) };
    if status != 0 || handle.is_null() {
        return Err(format!(
            "NVIDIA ディスプレイが見つかりません (status={status})"
        ));
    }
    Ok(handle)
}

/// 現在の表示（先頭の NVIDIA ディスプレイ）の DVC 情報を取得する
fn dvc_read_info() -> Result<NvDvcInfoEx, String> {
    let api = nvapi()
        .ok_or("NVAPI が利用できません（NVIDIA GPU とドライバが必要です）".to_string())?;
    let handle = primary_display_handle(api)?;
    let f: GetDvcInfoExFn = unsafe { std::mem::transmute(api.get_dvc) };
    let mut info = NvDvcInfoEx::new();
    let status = unsafe { f(handle, &mut info) };
    if status != 0 {
        return Err(format!("DVC 情報の取得に失敗しました (status={status})"));
    }
    Ok(info)
}

/// DVC の生レベルを直接設定する（Get で取得した構造体を書き換えて Set する既知の手順）
fn dvc_write_level(level: i32) -> Result<(), String> {
    let api = nvapi()
        .ok_or("NVAPI が利用できません（NVIDIA GPU とドライバが必要です）".to_string())?;
    let handle = primary_display_handle(api)?;
    let mut info = dvc_read_info()?;
    info.current_level = level.clamp(info.min_level, info.max_level);
    let f: SetDvcLevelExFn = unsafe { std::mem::transmute(api.set_dvc) };
    let status = unsafe { f(handle, &info) };
    if status != 0 {
        return Err(format!("DVC の設定に失敗しました (status={status})"));
    }
    Ok(())
}

/// DVC 生レベル → 0〜100% 換算
fn level_to_percent(info: &NvDvcInfoEx) -> i32 {
    let range = (info.max_level - info.min_level).max(1) as f32;
    (((info.current_level - info.min_level) as f32 / range) * 100.0)
        .round()
        .clamp(0.0, 100.0) as i32
}

/// 0〜100% → DVC 生レベル換算
fn percent_to_level(percent: i32, info: &NvDvcInfoEx) -> i32 {
    let range = (info.max_level - info.min_level).max(1) as f32;
    info.min_level + ((percent.clamp(0, 100) as f32 / 100.0) * range).round() as i32
}

// ---------- Gamma（Win32 ガンマランプ） ----------

/// ガンマ値からランプ（RGB 各 256 段）を生成する。
/// ランプは out = in^(1/gamma) で作る（gamma を上げると中間調が明るくなる）。
fn build_gamma_ramp(gamma: f32) -> Vec<u16> {
    let mut ramp = vec![0u16; 768];
    let exp = 1.0 / gamma as f64;
    for i in 0..256 {
        let v = ((i as f64 / 255.0).powf(exp) * 65535.0)
            .round()
            .clamp(0.0, 65535.0) as u16;
        ramp[i] = v;
        ramp[256 + i] = v;
        ramp[512 + i] = v;
    }
    ramp
}

/// 現在のランプ（緑チャンネル）から実効ガンマを推定する（表示・元の値記録用）
fn estimate_gamma(ramp: &[u16]) -> f32 {
    if ramp.len() < 768 {
        return 1.0;
    }
    let mut acc = 0.0f64;
    let mut n = 0usize;
    for &i in &[64usize, 128, 192] {
        let input = i as f64 / 255.0;
        let output = ramp[256 + i] as f64 / 65535.0;
        if output > 0.001 && output < 0.999 {
            acc += input.ln() / output.ln();
            n += 1;
        }
    }
    if n == 0 {
        1.0
    } else {
        (acc / n as f64) as f32
    }
}

// Win32 ガンマランプ API（user32 / gdi32 を直接宣言する。
// windows クレート 0.58 では当該関数が Gdi モジュールに含まれないため FFI で持つ）
#[cfg(windows)]
#[link(name = "user32")]
extern "system" {
    fn GetDC(hwnd: *mut c_void) -> *mut c_void;
    fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
}

#[cfg(windows)]
#[link(name = "gdi32")]
extern "system" {
    fn GetDeviceGammaRamp(hdc: *mut c_void, ramp: *mut c_void) -> i32;
    fn SetDeviceGammaRamp(hdc: *mut c_void, ramp: *const c_void) -> i32;
}

#[cfg(windows)]
fn gamma_ramp_read() -> Result<Vec<u16>, String> {
    unsafe {
        let hdc = GetDC(std::ptr::null_mut());
        if hdc.is_null() {
            return Err("ディスプレイの DC が取得できませんでした".to_string());
        }
        let mut ramp = vec![0u16; 768];
        let ok = GetDeviceGammaRamp(hdc, ramp.as_mut_ptr() as *mut c_void);
        ReleaseDC(std::ptr::null_mut(), hdc);
        if ok == 0 {
            return Err("ガンマランプの取得に失敗しました".to_string());
        }
        Ok(ramp)
    }
}

#[cfg(not(windows))]
fn gamma_ramp_read() -> Result<Vec<u16>, String> {
    Err("この OS ではガンマランプを操作できません".to_string())
}

#[cfg(windows)]
fn gamma_ramp_write(ramp: &[u16]) -> Result<(), String> {
    if ramp.len() != 768 {
        return Err("ガンマランプの形式が不正です".to_string());
    }
    unsafe {
        let hdc = GetDC(std::ptr::null_mut());
        if hdc.is_null() {
            return Err("ディスプレイの DC が取得できませんでした".to_string());
        }
        let ok = SetDeviceGammaRamp(hdc, ramp.as_ptr() as *const c_void);
        ReleaseDC(std::ptr::null_mut(), hdc);
        if ok == 0 {
            return Err("ガンマランプの設定に失敗しました".to_string());
        }
        Ok(())
    }
}

#[cfg(not(windows))]
fn gamma_ramp_write(_ramp: &[u16]) -> Result<(), String> {
    Err("この OS ではガンマランプを操作できません".to_string())
}

// ---------- デバイス入出力 ----------

/// デバイスの現在値を取得する（取得できない項目は既定値にフォールバック）
fn nvapi_get_current() -> ColorSettings {
    let digital_vibrance = dvc_read_info()
        .map(|info| level_to_percent(&info))
        .unwrap_or(50);
    let gamma = gamma_ramp_read()
        .map(|ramp| estimate_gamma(&ramp))
        .unwrap_or(1.0);
    ColorSettings {
        digital_vibrance,
        gamma,
    }
    .clamped()
}

/// デバイスへ値を適用する。
/// DVC（NVAPI）が使えない環境では、ガンマに触る前にエラーを返す。
fn nvapi_apply(settings: &ColorSettings) -> Result<(), String> {
    let info = dvc_read_info()?;
    dvc_write_level(percent_to_level(settings.digital_vibrance, &info))?;
    gamma_ramp_write(&build_gamma_ramp(settings.gamma))?;
    Ok(())
}

/// 保存済みの「元の値」をデバイスへ書き戻す（DVC・ガンマ両方を試み、最初のエラーを返す）
fn apply_original(store: &ColorStore) -> Result<(), String> {
    let original = store
        .original
        .ok_or("元の値が保存されていません".to_string())?;
    let mut first_err: Option<String> = None;

    // DVC: 生レベルが残っていればそれを、無ければ % から換算して復元
    let dvc_res = match store.original_dvc_level {
        Some(level) => dvc_write_level(level),
        None => dvc_read_info()
            .and_then(|info| dvc_write_level(percent_to_level(original.digital_vibrance, &info))),
    };
    if let Err(e) = dvc_res {
        first_err = Some(e);
    }

    // Gamma: 元のランプが残っていればそのまま、無ければ元の gamma 値から再生成
    let gamma_res = match &store.original_ramp {
        Some(ramp) => gamma_ramp_write(ramp),
        None => gamma_ramp_write(&build_gamma_ramp(original.gamma)),
    };
    if let Err(e) = gamma_res {
        if first_err.is_none() {
            first_err = Some(e);
        }
    }

    first_err.map_or(Ok(()), Err)
}

// ---------- Tauri コマンド ----------

/// 現在の色調状態を返す
#[tauri::command]
pub fn color_get_state() -> ColorState {
    to_state(&load_store())
}

/// 色調を即時適用する（スライダーの onChange から呼ばれる想定）
/// 初回適用時に元の値（DVC 生レベルとガンマランプを含む）を保存する。
#[tauri::command]
pub fn color_apply(digital_vibrance: i32, gamma: f32) -> Result<ColorState, String> {
    let mut store = load_store();
    if store.original.is_none() {
        store.original = Some(nvapi_get_current());
        store.original_ramp = gamma_ramp_read().ok();
        store.original_dvc_level = dvc_read_info().ok().map(|info| info.current_level);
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
    if store.original.is_some() {
        apply_original(&store)?;
        store.current = store.original.take().unwrap();
        store.original_ramp = None;
        store.original_dvc_level = None;
        save_store(&store)?;
    }
    Ok(to_state(&store))
}

/// アプリ終了時に呼ばれる復元処理（lib.rs の RunEvent::ExitRequested から）
pub fn restore_on_exit() {
    let mut store = load_store();
    if store.original.is_some() {
        // 終了時は失敗しても処理を止めない
        let _ = apply_original(&store);
        store.current = store.original.take().unwrap();
        store.original_ramp = None;
        store.original_dvc_level = None;
        let _ = save_store(&store);
    }
}

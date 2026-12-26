//! 色調調整モジュール（デジタルバイブランス / Gamma）
//!
//! 実装（v0.2.0 で実働化）:
//! - デジタルバイブランス: `nvapi64.dll` を libloading で動的ロードし、
//!   `nvapi_QueryInterface` 経由で関数アドレスを取得して
//!   `NvAPI_Initialize` → `NvAPI_EnumNvidiaDisplayHandle` →
//!   `NvAPI_GetDVCInfoEx` / `NvAPI_SetDVCLevelEx` を呼ぶ。
//!   DVC Ex 系は公開ヘッダーに無い非公開インターフェースで、関数 ID・
//!   引数（DisplayHandle, OutputId, *info）・構造体レイアウトは
//!   実働実装（ApexStudio の nvapi_dvc.rs、NvAPIWrapper の dual-path 実装）と
//!   照合した値を使う。照合の記録は research/nvapi-dvc-verification.md。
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
    /// NVAPI が使えない場合、その理由（失敗した段階と status 値を含む）。
    /// Gamma は NVAPI と無関係に調整できるため、これはバイブランス側の情報。
    pub nvapi_error: Option<String>,
    /// 直近の適用で失敗した項目のメッセージ（成功時は None）。
    /// バイブランスと Gamma は項目ごとに適用するので、片方の失敗は
    /// もう片方を巻き込まない。
    pub apply_error: Option<String>,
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
    to_state_with_error(store, None)
}

fn to_state_with_error(store: &ColorStore, apply_error: Option<String>) -> ColorState {
    let (nvapi_available, nvapi_error) = match nvapi() {
        Ok(_) => (true, None),
        Err(e) => (false, Some(e)),
    };
    ColorState {
        current: store.current,
        original: store.original,
        nvapi_available,
        nvapi_error,
        apply_error,
        stub_mode: false,
    }
}

// ---------- NVAPI（デジタルバイブランス） ----------

// nvapi_QueryInterface へ渡す関数 ID。
// 照合記録: research/nvapi-dvc-verification.md
// - Initialize / EnumNvidiaDisplayHandle は公開情報で複数一致。
// - GetDVCInfoEx は旧値 0x0A48241B が実働実装と一致せず、
//   ApexStudio（実働）の 0x0E45002D を採用。SetDVCLevelEx は一致。
const NVAPI_INITIALIZE_ID: u32 = 0x0150_E828;
const NVAPI_ENUM_DISPLAY_HANDLE_ID: u32 = 0x9ABD_D40D;
const NVAPI_GET_DVC_INFO_EX_ID: u32 = 0x0E45_002D;
const NVAPI_SET_DVC_LEVEL_EX_ID: u32 = 0x4A82_C2B1;

type QueryInterfaceFn = unsafe extern "C" fn(u32) -> *mut c_void;
type InitializeFn = unsafe extern "C" fn() -> i32;
type EnumDisplayHandleFn = unsafe extern "C" fn(u32, *mut *mut c_void) -> i32;
// DVC Ex 系は (DisplayHandle, OutputId, *info) の3引数
// （NvAPIWrapper の DisplayApi.GetDVCInfoEx(OutputId 版) と
//   ApexStudio の GetDvcInfoExFn が一致）。OutputId は 0 を渡す。
type GetDvcInfoExFn = unsafe extern "C" fn(*mut c_void, u32, *mut NvDvcInfoEx) -> i32;
type SetDvcLevelExFn = unsafe extern "C" fn(*mut c_void, u32, *mut NvDvcInfoEx) -> i32;

/// NV_DISPLAY_DVC_INFO_EX（非公開ヘッダー由来）。
/// フィールド順は実働実装（ApexStudio の NvDisplayDvcInfoEx）と一致させる:
/// version / current / min / max / default。
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct NvDvcInfoEx {
    version: u32,
    current_level: i32,
    min_level: i32,
    max_level: i32,
    default_level: i32,
}

impl NvDvcInfoEx {
    fn new() -> Self {
        Self {
            // MAKE_NVAPI_VERSION(sizeof, 1) = sizeof | (1 << 16)
            // （下位16bitがサイズ、上位16bitがバージョン。旧コードは逆だった）
            version: (std::mem::size_of::<Self>() as u32) | (1u32 << 16),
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

/// ロード結果は失敗理由ごと保持する（UI に「どの段階で失敗したか」を出すため）
static NVAPI: OnceLock<Result<NvApi, String>> = OnceLock::new();

fn nvapi() -> Result<&'static NvApi, String> {
    NVAPI
        .get_or_init(|| unsafe { load_nvapi() })
        .as_ref()
        .map_err(|e| e.clone())
}

unsafe fn load_nvapi() -> Result<NvApi, String> {
    let lib = libloading::Library::new("nvapi64.dll")
        .map_err(|e| format!("DLL読み込み失敗: nvapi64.dll を読み込めませんでした: {e}"))?;
    let query: QueryInterfaceFn = *lib
        .get::<QueryInterfaceFn>(b"nvapi_QueryInterface")
        .map_err(|e| format!("関数取得失敗: nvapi_QueryInterface が見つかりません: {e}"))?;

    let init_ptr = query(NVAPI_INITIALIZE_ID);
    if init_ptr.is_null() {
        return Err("関数取得失敗: NvAPI_Initialize が取得できませんでした".to_string());
    }
    let initialize: InitializeFn = std::mem::transmute(init_ptr);
    let status = initialize();
    if status != 0 {
        return Err(format!(
            "初期化失敗: NvAPI_Initialize が失敗しました (status={status})"
        ));
    }

    let enum_ptr = query(NVAPI_ENUM_DISPLAY_HANDLE_ID);
    let get_ptr = query(NVAPI_GET_DVC_INFO_EX_ID);
    let set_ptr = query(NVAPI_SET_DVC_LEVEL_EX_ID);
    if enum_ptr.is_null() || get_ptr.is_null() || set_ptr.is_null() {
        return Err(format!(
            "関数取得失敗: NVAPI の DVC 関数が取得できませんでした (enum={}, get={}, set={})",
            !enum_ptr.is_null(),
            !get_ptr.is_null(),
            !set_ptr.is_null()
        ));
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
    let api = nvapi().map_err(|e| format!("NVAPI が利用できません: {e}"))?;
    let handle = primary_display_handle(api)?;
    let f: GetDvcInfoExFn = unsafe { std::mem::transmute(api.get_dvc) };
    let mut info = NvDvcInfoEx::new();
    let status = unsafe { f(handle, 0, &mut info) };
    if status != 0 {
        return Err(format!(
            "DVC読み取り失敗: DVC 情報の取得に失敗しました (status={status})"
        ));
    }
    Ok(info)
}

/// DVC の生レベルを直接設定する（Get で取得した構造体を書き換えて Set する既知の手順）
fn dvc_write_level(level: i32) -> Result<(), String> {
    let api = nvapi().map_err(|e| format!("NVAPI が利用できません: {e}"))?;
    let handle = primary_display_handle(api)?;
    let get: GetDvcInfoExFn = unsafe { std::mem::transmute(api.get_dvc) };
    let mut info = NvDvcInfoEx::new();
    let status = unsafe { get(handle, 0, &mut info) };
    if status != 0 {
        return Err(format!(
            "DVC読み取り失敗: DVC 情報の取得に失敗しました (status={status})"
        ));
    }
    info.current_level = level.clamp(info.min_level, info.max_level);
    let set: SetDvcLevelExFn = unsafe { std::mem::transmute(api.set_dvc) };
    let status = unsafe { set(handle, 0, &mut info) };
    if status != 0 {
        return Err(format!("DVC の設定に失敗しました (status={status})"));
    }
    Ok(())
}

/// DVC 生レベル → 0〜100% 換算。
/// 50% = ドライバの default_level を基準に、min/default/max の区間ごとに
/// 線形換算する（ApexStudio の map_saturation_to_dvc と同じ考え方。
/// 旧来の min〜max 全体への線形換算は default が中央でないドライバでずれる）。
fn level_to_percent(info: &NvDvcInfoEx) -> i32 {
    let cur = info.current_level;
    let def = info.default_level.clamp(info.min_level, info.max_level);
    let pct = if cur >= def {
        let range = (info.max_level - def).max(1) as f32;
        50.0 + ((cur - def) as f32 / range) * 50.0
    } else {
        let range = (def - info.min_level).max(1) as f32;
        50.0 - ((def - cur) as f32 / range) * 50.0
    };
    pct.round().clamp(0.0, 100.0) as i32
}

/// 0〜100% → DVC 生レベル換算（level_to_percent の逆）
fn percent_to_level(percent: i32, info: &NvDvcInfoEx) -> i32 {
    let p = percent.clamp(0, 100) as f32;
    let def = info.default_level.clamp(info.min_level, info.max_level);
    let level = if p >= 50.0 {
        let range = (info.max_level - def).max(0) as f32;
        def as f32 + range * ((p - 50.0) / 50.0)
    } else {
        let range = (def - info.min_level).max(0) as f32;
        def as f32 - range * ((50.0 - p) / 50.0)
    };
    (level.round() as i32).clamp(info.min_level, info.max_level)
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

// Win32 ガンマランプ API（user32 / gdi32 / kernel32 を直接宣言する。
// windows クレート 0.58 では当該関数が Gdi モジュールに含まれないため FFI で持つ）
#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn GetLastError() -> u32;
}

#[cfg(windows)]
#[link(name = "user32")]
extern "system" {
    fn GetDC(hwnd: *mut c_void) -> *mut c_void;
    fn ReleaseDC(hwnd: *mut c_void, hdc: *mut c_void) -> i32;
    fn EnumDisplayDevicesW(
        lp_device: *const u16,
        i_dev_num: u32,
        lp_display_device: *mut DisplayDeviceW,
        dw_flags: u32,
    ) -> i32;
    fn CreateDCW(
        lpsz_driver: *const u16,
        lpsz_device: *const u16,
        lpsz_output: *const u16,
        lp_init_data: *const c_void,
    ) -> *mut c_void;
}

#[cfg(windows)]
#[link(name = "gdi32")]
extern "system" {
    fn GetDeviceGammaRamp(hdc: *mut c_void, ramp: *mut c_void) -> i32;
    fn SetDeviceGammaRamp(hdc: *mut c_void, ramp: *const c_void) -> i32;
    fn DeleteDC(hdc: *mut c_void) -> i32;
}

/// DISPLAY_DEVICEW（user32 の EnumDisplayDevicesW 用）
#[cfg(windows)]
#[repr(C)]
struct DisplayDeviceW {
    cb: u32,
    device_name: [u16; 32],
    device_string: [u16; 128],
    state_flags: u32,
    device_id: [u16; 128],
    device_key: [u16; 128],
}

#[cfg(windows)]
const DISPLAY_DEVICE_ATTACHED_TO_DESKTOP: u32 = 0x1;
#[cfg(windows)]
const DISPLAY_DEVICE_PRIMARY_DEVICE: u32 = 0x4;

/// プライマリディスプレイのデバイス名（例: `\\.\DISPLAY1`、NUL 終端込み）を返す。
/// プライマリが見つからなければ、デスクトップに接続された最初のディスプレイを返す。
#[cfg(windows)]
fn primary_display_device_name() -> Option<Vec<u16>> {
    unsafe {
        let mut fallback: Option<Vec<u16>> = None;
        for i in 0..16u32 {
            let mut dd = DisplayDeviceW {
                cb: std::mem::size_of::<DisplayDeviceW>() as u32,
                device_name: [0; 32],
                device_string: [0; 128],
                state_flags: 0,
                device_id: [0; 128],
                device_key: [0; 128],
            };
            if EnumDisplayDevicesW(std::ptr::null(), i, &mut dd, 0) == 0 {
                break;
            }
            if dd.state_flags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP == 0 {
                continue;
            }
            if dd.state_flags & DISPLAY_DEVICE_PRIMARY_DEVICE != 0 {
                return Some(dd.device_name.to_vec());
            }
            if fallback.is_none() {
                fallback = Some(dd.device_name.to_vec());
            }
        }
        fallback
    }
}

/// ランプを検証し、各チャンネルが単調非減少・範囲内（u16 のため 0..=65535）に
/// 収まるよう丸めたコピーを返す。SetDeviceGammaRamp は単調でないランプを
/// 弾くことがあるため、書き込み前に必ず通す。
fn sanitize_ramp(ramp: &[u16]) -> Vec<u16> {
    let mut out = ramp.to_vec();
    for ch in 0..3 {
        let base = ch * 256;
        for i in 1..256 {
            if out[base + i] < out[base + i - 1] {
                out[base + i] = out[base + i - 1];
            }
        }
    }
    out
}

#[cfg(windows)]
fn gamma_ramp_read() -> Result<Vec<u16>, String> {
    unsafe {
        let hdc = GetDC(std::ptr::null_mut());
        if hdc.is_null() {
            let e = GetLastError();
            return Err(format!(
                "ディスプレイの DC が取得できませんでした (GetLastError={e})"
            ));
        }
        let mut ramp = vec![0u16; 768];
        let ok = GetDeviceGammaRamp(hdc, ramp.as_mut_ptr() as *mut c_void);
        let err = if ok == 0 { GetLastError() } else { 0 };
        ReleaseDC(std::ptr::null_mut(), hdc);
        if ok == 0 {
            return Err(format!(
                "ガンマランプの取得に失敗しました (GetLastError={err})"
            ));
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
    let ramp = sanitize_ramp(ramp);
    unsafe {
        // 第1経路: GetDC(NULL)（画面全体の DC）経由
        let hdc = GetDC(std::ptr::null_mut());
        if hdc.is_null() {
            let e = GetLastError();
            return Err(format!(
                "ディスプレイの DC が取得できませんでした (GetLastError={e})"
            ));
        }
        let ok = SetDeviceGammaRamp(hdc, ramp.as_ptr() as *const c_void);
        let err1 = if ok == 0 { GetLastError() } else { 0 };
        ReleaseDC(std::ptr::null_mut(), hdc);
        if ok != 0 {
            return Ok(());
        }
        // 第2経路: プライマリディスプレイのデバイス名で CreateDCW した DC 経由。
        // GetDC(NULL) だとマルチモニタ環境等でランプが効かない/失敗する場合がある。
        match primary_display_device_name() {
            Some(name) => {
                let driver: Vec<u16> = "DISPLAY\0".encode_utf16().collect();
                let dc2 = CreateDCW(
                    driver.as_ptr(),
                    name.as_ptr(),
                    std::ptr::null(),
                    std::ptr::null(),
                );
                if dc2.is_null() {
                    let e2 = GetLastError();
                    return Err(format!(
                        "ガンマランプの設定に失敗しました（第1経路 GetDC: GetLastError={err1} / 第2経路 CreateDCW: DC の取得に失敗 GetLastError={e2}）"
                    ));
                }
                let ok2 = SetDeviceGammaRamp(dc2, ramp.as_ptr() as *const c_void);
                let err2 = if ok2 == 0 { GetLastError() } else { 0 };
                DeleteDC(dc2);
                if ok2 != 0 {
                    return Ok(());
                }
                Err(format!(
                    "ガンマランプの設定に失敗しました（第1経路 GetDC: GetLastError={err1} / 第2経路 CreateDCW: GetLastError={err2}）"
                ))
            }
            None => Err(format!(
                "ガンマランプの設定に失敗しました（第1経路 GetDC: GetLastError={err1} / 第2経路: プライマリディスプレイが見つかりません）"
            )),
        }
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

/// デバイスへ値を適用する。バイブランス（NVAPI）と Gamma（ガンマランプ）は
/// 項目ごとに独立して適用し、片方の失敗でもう片方を巻き込まない。
/// 戻り値は失敗した項目のメッセージ一覧（空なら全成功）。
fn nvapi_apply(settings: &ColorSettings) -> Vec<String> {
    let mut errors = Vec::new();
    match dvc_read_info()
        .and_then(|info| dvc_write_level(percent_to_level(settings.digital_vibrance, &info)))
    {
        Ok(()) => {}
        Err(e) => errors.push(format!("デジタルバイブランス: {e}")),
    }
    if let Err(e) = gamma_ramp_write(&build_gamma_ramp(settings.gamma)) {
        errors.push(format!("Gamma: {e}"));
    }
    errors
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

/// 色調をシステムへ適用する（色調画面の「システムに適用」ボタンから呼ばれる。
/// スライダー操作だけでは呼ばれず、プレビューにのみ反映される）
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
    // 項目ごとに適用する。片方が失敗しても、成功した側は適用済みとして扱い、
    // 失敗内容は apply_error で UI に返す（全体を Err にはしない）。
    let errors = nvapi_apply(&next);
    store.current = next;
    save_store(&store)?;
    let apply_error = if errors.is_empty() {
        None
    } else {
        Some(errors.join(" / "))
    };
    Ok(to_state_with_error(&store, apply_error))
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

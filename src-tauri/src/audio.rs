//! サウンド: Windows Core Audio API による音量取得・設定。
//!
//! - システム全体のマスターボリューム（既定の再生デバイス）
//! - Apex（r5apex.exe / r5apex_dx12.exe）のアプリ別音量セッション
//!
//! テスト音声の再生自体はフロント側（WebAudio / HTMLAudio）で行い、
//! 再生音はこのモジュールで設定するマスターボリュームを通る。

use serde::Serialize;
use windows::core::{Interface, PWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDeviceEnumerator,
    ISimpleAudioVolume, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT, PROCESS_QUERY_LIMITED_INFORMATION,
};

const APEX_PROCESS_NAMES: [&str; 2] = ["r5apex.exe", "r5apex_dx12.exe"];

#[derive(Debug, Clone, Serialize)]
pub struct AudioState {
    /// マスターボリューム 0.0〜1.0（取得できなければ None）
    pub master_volume: Option<f32>,
    pub master_muted: bool,
    /// Apex の音量セッションが見つかったか
    pub apex_found: bool,
    /// Apex セッションの音量 0.0〜1.0
    pub apex_volume: Option<f32>,
    pub apex_process_name: Option<String>,
}

fn init_com() {
    unsafe {
        // 既に別モードで初期化済みでもエラーにしない
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

fn endpoint_volume() -> Result<IAudioEndpointVolume, String> {
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("オーディオデバイス列挙の初期化に失敗: {e}"))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| format!("既定の再生デバイスが取得できません: {e}"))?;
        device
            .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
            .map_err(|e| format!("エンドポイント音量の取得に失敗: {e}"))
    }
}

fn process_image_name(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let result = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_FORMAT(0),
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        );
        let _ = CloseHandle(handle);
        result.ok()?;
        Some(String::from_utf16_lossy(&buf[..len as usize]))
    }
}

/// Apex の音量セッションを探す。見つかれば (ISimpleAudioVolume, プロセス名)。
fn find_apex_session() -> Result<Option<(ISimpleAudioVolume, String)>, String> {
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("オーディオデバイス列挙の初期化に失敗: {e}"))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| format!("既定の再生デバイスが取得できません: {e}"))?;
        let manager = device
            .Activate::<IAudioSessionManager2>(CLSCTX_ALL, None)
            .map_err(|e| format!("セッション管理の取得に失敗: {e}"))?;
        let sessions = manager
            .GetSessionEnumerator()
            .map_err(|e| format!("セッション列挙に失敗: {e}"))?;
        let count = sessions
            .GetCount()
            .map_err(|e| format!("セッション数の取得に失敗: {e}"))?;
        for i in 0..count {
            let control = match sessions.GetSession(i) {
                Ok(c) => c,
                Err(_) => continue,
            };
            let control2: IAudioSessionControl2 = match control.cast() {
                Ok(c) => c,
                Err(_) => continue,
            };
            let pid = control2.GetProcessId().unwrap_or(0);
            if pid == 0 {
                continue;
            }
            if let Some(path) = process_image_name(pid) {
                let file_name = path.rsplit(['\\', '/']).next().unwrap_or("").to_string();
                if APEX_PROCESS_NAMES
                    .iter()
                    .any(|n| file_name.eq_ignore_ascii_case(n))
                {
                    let volume: ISimpleAudioVolume = control
                        .cast()
                        .map_err(|e| format!("セッション音量の取得に失敗: {e}"))?;
                    return Ok(Some((volume, file_name)));
                }
            }
        }
        Ok(None)
    }
}

fn collect_state() -> Result<AudioState, String> {
    init_com();
    let ev = endpoint_volume()?;
    let (master_volume, master_muted) = unsafe {
        (
            ev.GetMasterVolumeLevelScalar().ok(),
            ev.GetMute().map(|b| b.as_bool()).unwrap_or(false),
        )
    };
    let (apex_found, apex_volume, apex_process_name) = match find_apex_session()? {
        Some((vol, name)) => {
            let v = unsafe { vol.GetMasterVolume().ok() };
            (true, v, Some(name))
        }
        None => (false, None, None),
    };
    Ok(AudioState {
        master_volume,
        master_muted,
        apex_found,
        apex_volume,
        apex_process_name,
    })
}

#[tauri::command]
pub fn audio_get_state() -> Result<AudioState, String> {
    collect_state()
}

#[tauri::command]
pub fn audio_set_master_volume(volume: f32) -> Result<AudioState, String> {
    init_com();
    let v = volume.clamp(0.0, 1.0);
    let ev = endpoint_volume()?;
    unsafe {
        ev.SetMasterVolumeLevelScalar(v, std::ptr::null())
            .map_err(|e| format!("マスターボリュームの設定に失敗: {e}"))?;
        if v > 0.0 {
            // 音量を上げたらミュートは解除する（Windows の音量ミキサーと同じ挙動）
            let _ = ev.SetMute(false, std::ptr::null());
        }
    }
    collect_state()
}

#[tauri::command]
pub fn audio_set_apex_volume(volume: f32) -> Result<AudioState, String> {
    init_com();
    let v = volume.clamp(0.0, 1.0);
    match find_apex_session()? {
        Some((vol, _)) => unsafe {
            vol.SetMasterVolume(v, std::ptr::null())
                .map_err(|e| format!("Apex 音量の設定に失敗: {e}"))?;
        },
        None => {
            return Err(
                "Apex の音量セッションが見つかりません。Apex が起動していないか、まだ音を出していない可能性があります。"
                    .to_string(),
            )
        }
    }
    collect_state()
}

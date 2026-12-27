mod binds;
mod color;
mod gamevolume;
mod r5;
mod steam;
mod tracker;
mod videoconfig;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            // videoconfig（設定タブ）— 今後追加予定
            videoconfig::vc_read,
            videoconfig::vc_write,
            videoconfig::vc_apply_settings,
            videoconfig::vc_set_readonly,
            videoconfig::vc_backup,
            // バインド編集（settings.cfg）
            binds::binds_get_state,
            binds::binds_set_bind,
            binds::binds_remove_bind,
            binds::binds_set_readonly,
            binds::binds_backup,
            // Steam 起動オプション（v0.1.0 の中核機能）
            steam::steam_find_localconfig,
            steam::steam_get_launch_options,
            steam::steam_set_launch_options,
            steam::steam_is_running,
            steam::steam_shutdown,
            steam::steam_launch,
            steam::steam_list_backups,
            steam::steam_restore_backup,
            steam::steam_list_presets,
            steam::steam_save_preset,
            steam::steam_delete_preset,
            steam::steam_apply_preset,
            // 色調（デジタルバイブランス / Gamma）
            color::color_get_state,
            color::color_apply,
            color::color_restore_original,
            // ゲーム内音量（profile.cfg / settings.cfg のファイル編集）
            gamevolume::gv_get_state,
            gamevolume::gv_set_volumes,
            // 戦績トラッカー — 今後追加予定
            tracker::tracker_db_path,
            tracker::tracker_fetch_snapshot,
            tracker::tracker_list_snapshots,
            // R5Reloaded cfg 書き込み
            r5::r5_check_install,
            r5::r5_list_cfg,
            r5::r5_read_cfg,
            r5::r5_write_cfg,
            // 設定同期（本家 Apex ⇔ R5Reloaded）
            r5::sync_get_state,
            r5::sync_apply,
            // 起動オプション統一（Steam ⇔ R5 startup cfg）
            r5::r5_launch_get_state,
            r5::r5_launch_apply,
            // TODO: ALGS データ取得コマンド（als.rs として分離予定）
        ])
        .build(tauri::generate_context!())
        .expect("ApexToolJP の起動に失敗しました");

    app.run(|_app_handle, event| {
        // 終了時に色調を元の値へ復元する
        if let tauri::RunEvent::ExitRequested { .. } = event {
            color::restore_on_exit();
        }
    });
}

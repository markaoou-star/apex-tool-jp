// Windows でリリースビルド時にコンソールウィンドウを表示しない
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    apex_tool_jp_lib::run()
}

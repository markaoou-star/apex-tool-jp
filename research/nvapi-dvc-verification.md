# NVAPI DVC 関数 ID・シグネチャ照合記録（2026-12-26）

実機で「ドライバが入っているのに NVAPI が利用できないと弾かれる」が発生し、
color.rs の DVC 呼び出しを公開情報・実働実装と照合した結果。

| 項目 | 旧コード | 照合結果（採用値） | 根拠 |
|---|---|---|---|
| NvAPI_Initialize ID | 0x0150E828 | 0x0150E828（一致） | 複数の公開ソースで一致 |
| NvAPI_EnumNvidiaDisplayHandle ID | 0x9ABDD40D | 0x9ABDD40D（一致） | 複数の公開ソースで一致 |
| NvAPI_GetDVCInfoEx ID | 0x0A48241B | **0x0E45002D（変更）** | 実働実装 ApexStudio の `src-tauri/src/nvapi_dvc.rs` が 0x0E45002D を使用。旧値は公開情報で裏付けが取れなかった |
| NvAPI_SetDVCLevelEx ID | 0x4A82C2B1 | 0x4A82C2B1（一致） | ApexStudio の実働実装と一致 |
| Get/SetDVCLevelEx の引数 | (handle, *info) の2引数 | **(handle, OutputId=0, *info) の3引数（変更）** | NvAPIWrapper の DisplayApi は DisplayHandle 版と OutputId 版の両シグネチャを持ち、DVCInformation が両方を試す dual-path 実装。ApexStudio も3引数で OutputId=0 を渡す |
| 構造体 NV_DISPLAY_DVC_INFO_EX のフィールド順 | version, current, default, min, max | **version, current, min, max, default（変更）** | ApexStudio の NvDisplayDvcInfoEx と一致させる |
| version フィールド | (size << 16) \| 1 | **size \| (1 << 16)（変更）** | nvapi.h の MAKE_NVAPI_VERSION(structure, version) = sizeof \| (version << 16)。旧コードは逆で、構造体バージョン不一致（NVAPI_INCOMPATIBLE_STRUCT_VERSION=-9 想定）になっていた |
| レベル換算 | min〜max 全体へ線形 | 50% = default_level 基準の区間別線形（変更） | ApexStudio の map_saturation_to_dvc と同方式。default が範囲中央でないドライバでも 50% がドライバ既定と一致する |

備考:
- DVC Ex 系は NVIDIA の公開ヘッダー（Release 580 の nvapi.h）には含まれない非公開系で、
  NvAPIWrapper では PrivateDisplayDVCInfoEx として扱われる。公式ドキュメントでの直接照合は不可能だった。
- GetDVCInfoEx の ID は Web 検索では独立した裏付けが得られず、実働実装（ApexStudio）への
  依存が残る。実機での最終確認は未実施（2026-12-26 時点）。

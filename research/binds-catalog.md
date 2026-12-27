# バインド コマンド カタログ裏取り（v0.8.0 → v0.10.0 で全件化）

対象：`settings.cfg` の `bind_US_standard` / `bind_held_US_standard` 行で使うコマンド名。
アプリの「バインド」タブのカタログは、ここで実在を確認できたものだけを載せる。
確認できないものはカタログに入れず、自由入力で対応する。

---

# v0.12.0 キャラコン用プリセット追加（2026-12-27）

バインド画面のプリセットに「キャラコン」グループを新設し、5件を追加した。
コマンドの組み合わせと意味は Apex Movement Wiki（apexmovement.tech）で裏取りした。

## 採用したプリセットと裏取り

| プリセット | バインド | 裏取り |
|---|---|---|
| スーパーグライド（1キー） | 任意キーに `+jump; +duck` | Wiki「Superglide」：スプリントでマントルし、最後の0.15秒で `Jump` → 1フレーム → `Crouch`。コマンドの並び（ジャンプ→しゃがみ）は Wiki の入力順と一致 |
| ジップライン・スーパージャンプ | 任意キーに `+use; +jump` | Wiki「Superjump Variations」：入力は `Interact` → ジャンプ。下記「Wiki との差異」参照 |
| タップストレイフ／バニーホップ（ホイール上） | `MWHEELUP` に `+forward; +jump` | Wiki「Universal tips for practicing movement」が前進のホイール割り当てを推奨（タップストレイフのラーチ入力） |
| バニーホップ（ホイール下） | `MWHEELDOWN` に `+jump; +forward` | `MWHEELDOWN` の `+jump` は config_default_pc.cfg／実ダンプで確認済み（v0.11.0 監査） |
| Wで前進＋スプリント | `w` に `+forward; +speed` | `+speed` が実在のスプリントコマンド（v0.11.0 監査で確定）。本人が 2026-12-27 に実際に採用した組み合わせ |

## Wiki との差異・注意（アプリの説明文にも反映）

- **スーパーグライド**：Wiki は「ジャンプの1フレーム後にしゃがみ」という
  2入力のタイミングを要求する。バインド文字列は同一フレーム内で
  記載順に実行されるため、このプリセットは「順序を Wiki どおりに
  1キーで送る近似」であり、成否はマントルのタイミングに依存する。
  また Wiki はスプリント制御（Sprint Control）を「押す（Press）」に
  しないと歩き扱いになると明記しているため、説明文に前提として入れた。
- **ジップライン・スーパージャンプ**：Wiki の入力列は
  `Interact` → `Jump`（離脱）→ `Jump`（コヨーテタイム中）の2回ジャンプで、
  MnK ではスクロールホイールのジャンプが推奨されている。
  プリセットの `+use; +jump` が1キーで送るのはインタラクト＋1回目の
  ジャンプまでで、2回目のジャンプはホイールのジャンプ（上記プリセット
  3・4）と組み合わせる前提とした。ジャンプ2回分を1文字列で再現する
  バインドは裏取りできないため作らない。

## 見送り：fps_max を切り替える練習用バインド

- Movement Wiki に、スーパーグライド練習用に fps_max を切り替える
  バインドの記載は確認できなかった（Wiki「Launch commands」の
  `+fps_max` は起動オプションとして上限を設定する用途のみ）。
- 流通している fps 連動型のスーパーグライドCFG（fps_max を落として
  exec を連鎖させる形式）は Wiki 以外の出所であり、移動コマンドの
  連鎖CFGは Respawn が 2024 年にブロック／禁止対象とした経緯がある。
  確実な裏取りが取れないため、v0.12.0 では収録しない。

---

# v0.11.0 でのキー選択改善（2026-12-27）

## 訂正：`+sprint` をカタログから除外

- ゲームクライアントのコマンドダンプ（240hz/ApexConfigs の `cvar.txt`）を
  統括が確認したところ、`+speed`、`+walk`、`+dodge` はあるが **`+sprint` は
  存在しない**。v0.10.0 で誤って収録していたため、v0.11.0 で除外した。
- 本人の settings.cfg の W 行には `+forward; +sprint` と複合で入っているが、
  エンジン側は存在しないコマンドとして無視している（スプリントの実体は
  `+speed`）。本人のファイル自体は変更しない。ツールで当該バインドを編集する
  場合、`+sprint` はカタログ外コマンドとして手打ち欄に保持される。

## キー側カタログにマウス系を追加（カテゴリ「マウス」）

いずれも実在を確認済みのキー名のみ。MOUSE6 以降は裏取りできていないため収録しない。

| キー名 | 確認元 |
|---|---|
| `MOUSE1` | 出典1の実ダンプ（`+attack`）／本人の settings.cfg |
| `MOUSE2` | 出典1（`+zoom`）／(a) config_default_pc.cfg（`+toggle_zoom`） |
| `MOUSE3` | (a)（`+ping`）／出典1（`+offhand1`） |
| `MOUSE4` | 出典1（`+melee`）／本人の settings.cfg |
| `MOUSE5` | 本人の settings.cfg（`toggle_inventory`） |
| `MWHEELUP` / `MWHEELDOWN` | (a)（`+weaponcycle`）／出典1（`+jump` = MWHEELDOWN 等） |

## 「押して選択」モード（キー押下キャプチャ）

- キー選択を開くと入力待ちになり、最初に押した物理キー／マウスボタンを
  取り込んで cfg 表記へ変換する（変換表は `src/lib/keyCapture.ts`）。
- マウスは MouseEvent.button（0=MOUSE1、1=MOUSE3、2=MOUSE2、3=MOUSE4、
  4=MOUSE5）、ホイールは deltaY の符号（上=MWHEELUP、下=MWHEELDOWN）。
- キーボードは event.code を正とし、修飾キーは左右を区別する
  （ShiftLeft=LSHIFT 等）。テンキーは NumLock OFF 時の e.key
  （End=KP_END 等、(b) で実在確認済みの KP_* 名）でのみ変換し、
  NumLock ON の数字は cfg 表記が裏取りできていないため変換せず手入力へ誘導する。
- キーボードの矢印キーは pad 十字キー（UP/DOWN/LEFT/RIGHT）と混同しないよう
  Source 系の UPARROW/DOWNARROW/LEFTARROW/RIGHTARROW とする。
- 変換表に無いキーは、その旨を表示して手入力へ誘導する（キャプチャは継続し、
  キャンセルボタンでも抜けられる）。

## チップ／カタログのグループ開閉

- キー側チップを「MnK（マウス）」「PAD（コントローラー）」の2グループに
  分け、各グループを開閉できるようにした（状態はセッション内のみ保持）。
- コマンド側カタログのグループ見出しも同様に開閉できるようにした。

---

# カタログ監査（v0.11.0、2026-12-27）

カタログ全エントリを、正本3点と機械照合した記録。

## 正本

1. **cvar ダンプ**：240hz/ApexConfigs の `cvar.txt` に載る "+" コマンド全64件
   （実在コマンドの母集団。ただし旧版由来で、現行コマンドが欠ける場合がある）
2. **config_default_pc.cfg**（本人の実機 R5 フォルダのもの、v0.10.0 の (a) と同一）
3. **本人の現行 settings.cfg**（2026-12-27 取得、`+dodge` 行を含む版）

食い違う場合は現行ファイル（2・3）を優先する。

## 照合結果サマリ

- カタログ 95件 → **94件**（幽霊1件を削除、下記）
- ダンプ64件 → 収録 25件／除外 39件（理由別は下記）
- 非 "+" コマンド（weaponSelect 系、use_consumable、toggle_ 系、in_spec 系、
  say_team 等）は全件、config_default か現行 settings のどちらかに実在を確認

## 幽霊コマンドの削除（1件）

- **`+ability_held 14`**：本人の settings.cfg では BACK の長押しが
  `say_team` に割り当てられており、ダンプ／config_default／settings の
  いずれでも `+ability_held 14` の実在を確認できなかった。基準
  （根拠が無いものは削除、+sprint の前例）によりカタログから除外した。
  手打ち欄からは引き続き入力できる。なお `+ability_held 0`〜`13` は
  本人の settings.cfg に実在するため収録を継続する。

## 根拠の内訳（監査後の94件）

| 根拠 | 件数 | 内容 |
|---|---|---|
| ダンプ＋config_default＋settings | 20 | +forward、+moveleft、+moveright、+jump、+speed、+duck、+toggle_duck、+use、+attack、+melee、+reload、+weaponCycle、+strafe、+offhand1、+offhand4、+scriptCommand2、+scriptCommand3、+scriptCommand4、+ping、+pushtotalk |
| ダンプ＋config_default | 1 | +toggle_zoom |
| ダンプ＋settings | 2 | +dodge、+zoom |
| ダンプ（基コマンド）＋settings | 15 | +ability 0〜14 |
| ダンプのみ | 1 | +walk（Movement Wiki のバインド例でも確認） |
| config_default＋settings | 13 | +backward、+use_long、+use_alt、+scriptCommand5、weaponSelectPrimary2、weaponSelectOrdnance、say_team、chat_wheel、toggle_inventory、toggle_map、ingamemenu_activate、weapon_inspect、jpeg |
| config_default のみ | 8 | weaponSelectPrimary0、weaponSelectPrimary1、use_consumable 5種、ping_specific_type ENEMY |
| settings のみ | 34 | screenshot、in_spec 系15件、toggle_observer 系3件、miles_insert_bug_marker、+ability_held 0〜13（14件） |

ダンプに無いが現行ファイルの根拠で収録しているもの（現行優先の原則）：
`+backward`（ダンプの +back は旧表記）、`+use_long`、`+use_alt`、
`+scriptCommand5`、`+ability_held 0`〜`13`。

## 除外リスト（ダンプ64件中39件、理由別）

- **カメラ操作系（9件）**：+camdistance、+camin、+cammousemove、+camout、
  +campitchdown、+campitchup、+camyawleft、+camyawright、+commandermousemove
  ― フリーカメラ／開発用カメラの操作で通常プレイの割り当て対象ではなく、
  現行ファイルにも実例がない。
- **開発・デバッグ系（9件）**：+break、+graph、+mat_texture_list、+posedebug、
  +vgui_drawtree、+csm_rot_x_neg、+csm_rot_x_plus、+csm_rot_y_neg、+csm_rot_y_plus
  ― デバッグ表示・シャドウマップ（CSM）調整用。
- **レガシー系（8件）**：+klook、+left、+right、+lookup、+lookdown、+moveup、
  +movedown、+voicerecord ― 旧 Source 系の視点回転・上下移動・音声録音。
  現行ではマウス視点と +pushtotalk に置き換わり、現行ファイルに実例がない。
- **旧表記（1件）**：+back ― 現行ファイルでの後退は +backward（収録済み）。
- **用途の裏取りが取れない（12件）**：+offhand0、+offhand2、+offhand3、
  +scriptCommand1、+pause_menu、+remote_view、+score、+showscores、
  +displayFullscreenMap、+useAndReload、+variableScopeToggle、+weapon_discard
  ― ダンプに名前はあるが config_default／現行 settings に実例が無く、
  動作の確証が取れない。個別注記：+variableScopeToggle は Steam ガイドに
  使用例があるが現行ファイルに実例が無く見送り。+displayFullscreenMap は
  マップ表示系とみられるが現行の実例は toggle_map のみ。

## 現行ファイルにあるがカタログ未収録のもの

- **+scriptCommand6**（本人の LALT）／**+scriptCommand7**（本人の F2）：
  settings.cfg に実在するがダンプに無く、用途を注記した資料が無いため
  不採用（従来どおり。手打ちで対応可能）。
- **+sprint**：settings.cfg の W 行に複合で書かれているがダンプに無く
  実在しない（v0.11.0 の訂正節を参照）。

---

# v0.10.0 での全件化（2026-12-27）

カタログを「デフォルト動作の全件＋pad」へ拡張した。正本は次の3点の突き合わせ。

## 出典（v0.10.0）

- **(a) `C:\R5Reloaded\cfg\config_default_pc.cfg`**（本人の実機から取得した
  デフォルトバインド一覧。カテゴリ MOVEMENT／COMBAT／COMMS／MENUS／UTILITY と
  英語説明コメントつき）
- **(b) 本人の現行 `settings.cfg`**（本人の実機、2026-12-27 取得。
  `bind_US_standard "l" "+dodge" 0` の行を含む）
- **(c) v0.8.0 で裏取り済みの17コマンド**（下記「カタログ採用」節）

## (a) config_default_pc.cfg から採用したもの

| コマンド | デフォルト | (a) の注記 |
|---|---|---|
| `+toggle_duck` | C | Toggle duck (additional) |
| `+use_alt` | X | Alt-interact |
| `+toggle_zoom` | MOUSE2 | Toggle ADS（本人の設定では `+zoom` を使用。両方収録） |
| `+weaponcycle` | MWHEELUP/DOWN | Cycle weapon（小文字表記。現行版ダンプの `+weaponCycle` と両方実在し、カタログは `+weaponCycle` を正として注記） |
| `weaponSelectPrimary0/1/2` | 1/2/3 | Select primary slot 0/1/2 |
| `weaponSelectOrdnance` | G | Select/cycle ordnance |
| `+strafe` | G 長押し（bind_held） | Ordnance wheel (hold) |
| `+scriptCommand4` | 4 タップ | Smart heal |
| `+scriptCommand2` | 4 長押し（bind_held） | Medpack wheel (hold) |
| `use_consumable HEALTH_SMALL` | 5 | Quick-use medpack (syringe) |
| `use_consumable HEALTH_LARGE` | 6 | Quick-use medpack (med kit) |
| `use_consumable SHIELD_SMALL` | 7 | Quick-use medpack (shield cell) |
| `use_consumable SHIELD_LARGE` | 8 | Quick-use medpack (shield battery) |
| `use_consumable PHOENIX_KIT` | 9 | Quick-use medpack (phoenix kit) |
| `+scriptCommand3` | B | Cycle fire-mode |
| `+scriptCommand5` | H | Only used for Gibraltar's gun shield |
| `+ping` | MOUSE3 | Ping (tap or hold) |
| `ping_specific_type ENEMY` | F | Ping enemy |
| `+pushtotalk` | T | Push-to-talk |
| `say_team` | ENTER | Team text chat |
| `chat_wheel` | F1 | Quick-chat |
| `toggle_inventory` | TAB | Toggle inventory |
| `toggle_map` | M | Toggle map |
| `weapon_inspect` | N | Inspect weapon |
| `ingamemenu_activate` | ESCAPE | Toggle system menu |
| `jpeg` | F12 | Take screenshot |

(a) でコメントアウトされていた開発用（`toggleconsole`、`screenshotDevNet*`）は
出荷対象外のため収録しない。

## (b) 本人の settings.cfg から採用したもの

- **`+dodge`（移動アビリティ）**：ゲーム内で L キーへ割り当てたところ
  `bind_US_standard "l" "+dodge" 0` と書き出されたことを実機で確認（統括確認済み）。
  対象はアッシュのダッシュ、スパローの二段ジャンプ、ヴァルキリーのジェットパック、
  ライフラインの滑空、ジャンプパッドの二段ジャンプ、マントルブースト。
- **`+sprint`**：W キーの `+forward; +sprint` 複合に実在。(a) のスプリントは
  `+speed` 表記で、両方収録した。
- **観戦系**：`in_spec_teamplayer1/2`、`in_spec_prev/next`、`in_spec_prev_team/next_team`、
  `in_spec_mode`、`in_spec_kill_leader`、`in_spec_closest_enemy/closest_player`、
  `in_spec_last_attacker`、`in_spec_chasecam_zoom_in/out`、`in_spec_toggle_ui`、
  `in_spec_toggle_obituary`、`toggle_observer_player_tags`、
  `toggle_observer_highlight`、`toggle_observer_ring_survey`、
  `miles_insert_bug_marker`（開発用マーカー、本人の設定では F8）。
- **`screenshot`**：本人の設定では F11。
- **pad**：`+ability 0`〜`+ability 14` と `+ability_held 0`〜`+ability_held 14` の全枠。
  デフォルトのボタン対応は (b) の割り当てから確定：
  A=0、B=1、X=2、Y=3、LT（L_TRIGGER）=4、RT（R_TRIGGER）=5、LB（L_SHOULDER）=6、
  RB（R_SHOULDER）=7、STICK1=8、STICK2=9、UP=10、DOWN=11、LEFT=12、RIGHT=13、BACK=14。
  キー側カタログには pad ボタン名（A_BUTTON 等16種）も収録した。これにより
  「キーボードのキーに pad ボタンの動作（+ability N）を割り当てる」編集ができる。

## v0.10.0 でも不採用（自由入力のみ）

- **`+scriptCommand1` / `+scriptCommand6` / `+scriptCommand7`**：(b) や yak の
  ダンプに実在する（本人の設定では LALT=+scriptCommand6、F2=+scriptCommand7）が、
  用途を注記した資料が見つからず裏取りできていないため収録しない。

---

# v0.8.0 時点の裏取り（下記は当時の記録）

## 出典

1. **240hz/ApexConfigs の settings.cfg**（GitHub、master ブランチ、実ファイルのダンプ）
   https://github.com/240hz/ApexConfigs/blob/master/settings.cfg
2. **yak-apex-legends-autoexec の settings.cfg**（GitHub、実ファイルのダンプ）
   https://github.com/yak-was-here/yak-apex-legends-autoexec/blob/master/settings.cfg
3. **Apex Movement Wiki「Launch commands」「Best Settings for Movement」**
   https://apexmovement.tech （`bind_US_standard "LSHIFT" "+speed; +walk"` の掲載）
4. **Steam ガイド「HELPFUL Keybinds to SHIFT WALK and HEAL FASTER」**
   https://steamcommunity.com/sharedfiles/filedetails/?id=2836524346
   （`bind_US_standard "LSHIFT" "+walk; +variableScopeToggle" 0` の掲載）
5. 実 settings.cfg ダンプの注釈付き転載（Pastebin 47AQCN0Z 等、複数で一致）
   `bind_US_standard "q" "+offhand1" 0 // Tactical ability`
   `bind_US_standard "z" "+offhand4" 0 // Ultimate ability`

## カタログ採用（実在確認済み）

| コマンド | 意味 | 確認元 |
|---|---|---|
| `+forward` | 前進 | 1（"w"） |
| `+backward` | 後退 | 1（"s"）。**`+back` ではない** |
| `+moveleft` | 左移動 | 1（"a"） |
| `+moveright` | 右移動 | 1（"d"） |
| `+jump` | ジャンプ | 1（"SPACE" / "MWHEELDOWN"） |
| `+duck` | しゃがみ | 1（"LCTRL"） |
| `+speed` | スプリント | 1（"LSHIFT"、"+speed; +forward"）／3 |
| `+walk` | 歩き | 3／4（"+speed; +walk"） |
| `+use` | インタラクト | 1（"f"、"+use; +use_long"） |
| `+use_long` | インタラクト（長押し系） | 1（"f" の複合に含まれる） |
| `+reload` | リロード | 1（"r"） |
| `+attack` | 攻撃 | 1（"MOUSE1"） |
| `+zoom` | ADS（照準） | 1（"MOUSE2"） |
| `+weaponCycle` | 武器切替 | 1（"9"）。**キャメルケースが実表記**（小文字版の実例は未確認） |
| `+melee` | 格闘 | 1（"MOUSE4"） |
| `+offhand1` | 戦術アビリティ | 1（"MOUSE3"）／5（"q" = Tactical） |
| `+offhand4` | アルティメット | 5（"z" = Ultimate、複数ダンプで一致） |

## カタログ不採用（自由入力のみ）

- **`+offhand2`（ウルト想定）**：ゲーム内変数リスト等にコマンド自体の存在は見えるが、
  実際の settings.cfg ダンプでウルトに割り当てられているのは `+offhand4` であり、
  `+offhand2` がウルトであることは裏取りできなかった。よってカタログには入れない。
- **`+back`**：後退の実表記は `+backward`（上記）。
- 上記以外の scriptCommand 系・トグル系コマンドも、用途の裏取りが取れていないため
  カタログ外とし、自由入力欄で対応する。

## 書式メモ

- 行形式：`bind_US_standard "KEY" "cmd1; cmd2" SLOT`（SLOT は行末の数値 0/1/2…、
  同じ動作への複数キー割り当てのスロット番号）
- `bind_held_US_standard` は長押し用バインド。
- 複合コマンドは `; ` 区切りで1つのキーに複数動作を割り当てられる（出典1の
  `"+use; +use_long"`、出典3の `"+speed; +walk"` が実例）。

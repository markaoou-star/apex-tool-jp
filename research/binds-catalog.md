# バインド コマンド カタログ裏取り（v0.8.0）

対象：`settings.cfg` の `bind_US_standard` / `bind_held_US_standard` 行で使うコマンド名。
アプリの「バインド」タブのカタログは、ここで実在を確認できたものだけを載せる。
確認できないものはカタログに入れず、自由入力で対応する。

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

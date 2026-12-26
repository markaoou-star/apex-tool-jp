# ALS API（Apex Legends Status / Mozambique HeRe）調査

調査日：2026-12-26
主出典：公式APIポータル https://apexlegendsapi.com/ （同内容を https://api.apexlegendsstatus.com 側ドキュメントでも確認）

## 概要

- 非公式（UNOFFICIAL）の Apex Legends API。プレイヤー統計のほか、マップローテーション、プレデター境界、サーバーステータス等を提供する。保証・稼働率の約束なし（ポータル明記）。
- ベースURLについて：旧ドメイン `https://api.mozambiquehe.re` が長く使われてきたが、現行ポータルのサンプルは新ドメイン **`https://api.apexlegendsstatus.com`** を使用している。実装では新ドメインを正とし、旧ドメインは互換確認用に留めるのが安全（旧ドメインが現役かは未確認）。

## 認証（APIキー）

- APIキー必須。開発者ポータル（apexlegendsapi.com の "My API Access" / developer portal）で登録して取得する。
- 1プロジェクト・1人につき1キーのみ（違反するとキー削除の可能性、ポータル明記）。フェアユース規則あり。
- キーの渡し方は2通り：
  - GETパラメータ：`?auth=YOUR_API_KEY`
  - ヘッダー：`Authorization: YOUR_API_KEY`
- キー作成後、**Discordアカウント連携をしないとAPIが使えない**（ポータル明記）。
- 料金：基本無料（ポータル・旧READMEとも無料APIとして案内）。ただしマッチ履歴系の一部は制限あり（下記）。有料プランの明示は今回確認した範囲ではなし（未確認：寄付者向け特典等の詳細）。

## レート制限

- ポータルに2つの表記がある（併記する）：
  - 「キー作成直後（Discord連携後）は **8リクエスト/秒**、Discordでチケットを開けば引き上げ可」
  - 「全API合計で **5クエリ/秒**、引き上げは例外ケースのみ」
  - → 実装では安全側の **5 req/s** を上限として設計するのが無難。
- 現在の使用レートはレスポンスヘッダー `X-Current-Rate` で確認できる。
- エラー `429` = レート制限到達。

## 戦績トラッカーに必要なエンドポイント

### 1. プレイヤー統計 `/bridge`（名前指定）

```
GET https://api.apexlegendsstatus.com/bridge?auth=YOUR_API_KEY&player=PLAYER_NAME&platform=PLATFORM
```

- `player`（必須）：プレイヤー名。**PC版はSteam表示名ではなく、紐付いたOrigin（EA）アカウント名を使う**（ポータル明記）。
- `platform`（必須）：`PC` / `PS4`（PS5含む） / `X1`。モバイル非対応。
- 任意パラメータ：`version`（1/2/4/5、現行デフォルトは5。他はサポート終了寄り）、`enableClubsBeta`、`skipRank`（ランク情報を返さない）、`merge`、`removeMerged`。
- 複数人同時検索も可（旧ドキュメント：`player=PlayerA,PlayerB` カンマ区切り、同プラットフォームのみ）。

### 2. プレイヤー統計 `/bridge`（UID指定）

```
GET https://api.apexlegendsstatus.com/bridge?auth=YOUR_API_KEY&uid=PLAYER_UID&platform=PLATFORM
```

- 名前変更の影響を受けないため、**同じプレイヤーを繰り返し追う場合はUID指定が推奨**（ポータル明記）。トラッカー用途はこちらが本命。
- `platform` は `PC` / `PS4` / `X1` / `SWITCH`（UID指定時のみSwitch対応の表記あり）。

### 3. 名前→UID変換 `/nametouid`

- Pythonラッパー（apex-legends-api）等に `nametouid` メソッドが存在し、名前＋プラットフォームからUIDを返す専用エンドポイントの存在が知られている。
- ただし **現行ポータル（apexlegendsapi.com）の本文には `/nametouid` の明記を確認できなかった**。また `/bridge` の名前検索レスポンス自体に `global.uid` が含まれるため、トラッカー実装では「初回は名前で `/bridge` → レスポンスの `global.uid` を保存し、以後はUID指定」で代替できる。専用エンドポイントの現行仕様は **未確認**（キー取得後に実地確認すること）。

### 4. プレデター境界 `/predator`

```
GET https://api.apexlegendsstatus.com/predator?auth=YOUR_API_KEY
```

- 各プラットフォームのプレデター到達に必要なRP/APと、マスター人数を返す。ランク表示の目安（あと何RPでプレデター等）に使える。

### 5. その他の補助エンドポイント

| エンドポイント | 内容 |
|---|---|
| `GET /maprotation?auth=...&version=2` | 現在・次のマップローテーション（version=2で全モード分。省略時はBRのみ） |
| `GET /servers?auth=...` | サーバーステータス（表示時は apexlegendsstatus.com へのリンク/出典表示が必要） |
| `GET /games?auth=...&uid=...` | マッチ履歴（下記の制限あり） |
| `GET /leaderboard?auth=...&legend=...&key=...&platform=...` | 統計別トップ500（新規ユーザーは利用不可とポータルに明記） |
| `GET /news?auth=...&lang=en-us` | 公式ニュース（GitHubドキュメントより） |

### マッチ履歴の制限（重要）

- 「New」マッチ履歴API：ホワイトリスト制で **新規ユーザーは現在利用不可**。無料だが追跡は5ユニークプレイヤー/時間まで。利用には4分ごとに `/bridge` リクエストを送ってデータを貯める方式。
- 「Lite」版：無料。1キーにつき1プレイヤーだけ自動追跡され `/games` で取得可能。Discord連携＋ポータルの "Match history overview" で対象プレイヤーを設定。スロットに限りあり、7日間アクセスしないと登録解除。24時間に1回だけプレイヤー変更可。優先度が低く試合の取りこぼしがあり得る。
- 「Legacy」版：新規ユーザーは利用不可。
- → 自作トラッカーの現実解：**`/bridge` を定期ポーリングして `global.rank.rankScore`（RP）の時系列をローカル保存する**方式なら履歴APIに依存せずRP推移グラフが作れる。

## `/bridge` レスポンスの主要フィールド

現行（v5系）の大枠は旧v2ドキュメント＋各種ラッパーの型定義から確認できた範囲で以下。細部の完全なフィールド一覧は現行ポータル本文に掲載がなく、**キー取得後に実レスポンスで要確認**。

- `global`
  - `name`：プレイヤー名
  - `uid`：UID（数値）
  - `platform`：プラットフォーム
  - `level` / `levelPrestige` / `toNextLevelPercent`：レベル関連
  - `rank`：`rankScore`（＝RP）, `rankName`（例：Diamond）, `rankDiv`（ディビジョン）, `rankImg`（ランク画像URL）ほかアリーナ用 `arena` フィールド
  - `battlepass.level`：バトルパスレベル
- `realtime`：`isOnline`, `isInGame`, `lobbyState`, `canJoin`, `partyFull`, `selectedLegend`（在席・プレイ中状態）
- `legends.selected`：選択中レジェンドの情報と画像アセット（`ImgAssets.icon` 等）、装備中トラッカー
- `legends.all.<レジェンド名>`：レジェンド別トラッカー値（キル数等。バナーに掲示しているトラッカーのみ返る仕様に注意）
- `total`：全レジェンド合計のトラッカー（例：`total.kills.value` 形式、または旧形式では平坦な数値。バージョンで形式が異なるため実装時に実物確認が必要）

注意（旧README明記）：Respawn側の制限により、返るのは原則「バナーに表示しているトラッカー」のデータ。表示していない統計は取得できない。

## エラーコード（ポータル掲載）

| コード | 意味 |
|---|---|
| 400 | 数分待って再試行 |
| 403 | 認証失敗／不明なAPIキー |
| 404 | プレイヤーが見つからない |
| 405 | 外部APIエラー |
| 410 | 不明なプラットフォーム指定 |
| 429 | レート制限到達 |
| 500 | 内部エラー |

## 出典

- 公式APIポータル：https://apexlegendsapi.com/
- 旧公式ドキュメント（GitHub）：https://github.com/HugoDerave/ApexLegendsAPI/blob/master/README_old.md
- ニュースAPI補足：https://github.com/hugoderave/apexlegendsapi/blob/HEAD/news-api.md
- PythonラッパーのAPIリファレンス（nametouid等の存在確認）：https://apex-legends-api.readthedocs.io/en/latest/al_api.html

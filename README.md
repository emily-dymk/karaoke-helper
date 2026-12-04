# カラオケ選曲相棒 (Karaoke Helper)

カラオケ滞在中の「次なに歌おう？」という迷う時間をゼロにし、声のコンディションや場の流れに合わせて最適な1曲をリアルタイムに提案する、セルフホスト型PWA（Progressive Web App）です。

## 主な機能

* **4つの選曲モードによるリアルタイム・レコメンド**
  * **流れ (`flow`)**: 直前に歌った曲の盛り上がり度やジャンルとスムーズに繋ぎつつ、歌いやすさ（★評価）が高い曲を優先選出。
  * **喉休め (`rest`)**: 音域が低く（`vocalRangeLevel <= 2`）、落ち着いた楽曲を選んで声帯の回復をサポート。
  * **盛上げ (`hype`)**: 盛り上がり度が高く（`energyLevel >= 4`）、過去の「手応え（最高！）」が多い勝負曲を優先。
  * **久々 (`nostalgia`)**: 30日以上歌っていない曲や未歌唱の新曲を掘り起こしてマンネリを防止。
* **直近重視の学習アルゴリズム（指数減衰加重平均）**
  * 歌唱直後にタップで記録した「歌いやすさ（★1〜5）」「手応え（3段階）」「喉の負荷」を指数減衰加重平均（$\alpha = 0.6$）で集計。
  * キーを変更して再挑戦した際は、過去の異なるキーでの評価の重みを自動的に半減させ、最新の調整結果を即座に選曲へ反映します。
* **インテリジェントな推奨キー提案**
  * 前回の「キー感触（低すぎた / ちょうど / 高すぎた）」の記録から、次回選曲時に `-1` / `+1` の推奨キーを自動計算して提示します。
* **マルチソースな楽曲管理**
  * **iTunes Search API 連携**: アプリ内からオンライン検索してワンタップでレパートリー追加。
  * **ローカル音源一括インポート**: 手持ちの音楽ライブラリ（FLAC / MP3 / M4A 等）のメタデータから一括登録が可能（`Instrumental` や `Off Vocal` の自動除外フィルタ付き）。
  * **スマートフォン最適化UI**: 検索絞り込み、2段階確認付きの単体・一括削除、過去のセトリ履歴閲覧に対応。

## 技術スタック

* **Frontend**: React 18, TypeScript, Tailwind CSS, Vite (`vite-plugin-pwa`), Lucide Icons
* **Backend**: Node.js, Hono, Drizzle ORM
* **Database**: SQLite (`better-sqlite3` / WALモード)
* **Infrastructure**: Docker, Docker Compose

## セットアップ手順（Docker）

### 1. 前提条件
* Docker および Docker Compose がインストールされていること
* Git がインストールされていること

### 2. インストールと起動

```bash
# リポジトリをクローン
git clone https://github.com/<your-username>/karaoke-helper.git
cd karaoke-helper

# SQLiteデータベース保存用ディレクトリを作成
mkdir -p data

# コンテナをビルドしてバックグラウンド起動
docker compose up -d --build
```

起動後、ブラウザで `http://<サーバーのIPアドレス>:3000` にアクセスすると利用できます。

### 3. スマートフォンからPWAとして利用する（HTTPS化）

iOS / Android で「ホーム画面に追加」してフルスクリーンアプリ（PWA）として動作させるには、HTTPSでのアクセスが必要です。**Tailscale Serve** や **Cloudflare Tunnel**、リバースプロキシ（Caddy / Nginx）と組み合わせるのがおすすめです。

**Tailscale Serve を利用する例:**
```bash
sudo tailscale serve --bg 3000
```
発行された `https://<マシン名>.<tailnet名>.ts.net` にスマホのブラウザからアクセスし、「ホーム画面に追加」を実行してください。

## ローカル音源からの一括インポート（任意）

サーバー内に保存されている音楽ファイル（FLAC / MP3 / M4A / OGG / OPUS / WAV）のメタデータ（曲名・アーティスト名）を読み取り、データベースへ一括登録するスクリプトを同梱しています。タイトルに `Instrumental` / `Off Vocal` / `カラオケ` 等が含まれるトラックは自動的に除外されます。

```bash
docker compose run --rm \
  -v /path/to/your/music:/music:ro \
  -v $(pwd)/scripts:/app/scripts:ro \
  karaoke-helper sh -c "npm install --no-save music-metadata && node /app/scripts/import-local-music.mjs /music /app/data/karaoke.db"
```

## データのバックアップと移行

すべてのデータ（楽曲マスタ・セッション・歌唱履歴）は `./data/karaoke.db` に保存されています。稼働中に安全なバックアップを取得する場合は、以下のコマンドを実行してください。

```bash
docker compose exec karaoke-helper node -e '
const Database = require("better-sqlite3");
const db = new Database("/app/data/karaoke.db");
db.backup("/app/data/backup.db").then(() => console.log("Backup completed: ./data/backup.db"));
'
```

## ライセンス

MIT License

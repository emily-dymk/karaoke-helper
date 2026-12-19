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
* **楽曲管理 & ジャンル自動判定**
  * **iTunes Search API 連携**: アプリ内からオンライン検索してワンタップでレパートリー追加。ジャンル情報およびアーティスト名・曲名からのボカロ曲自動判定・既存曲のジャンル補完更新に対応。
  * **スマートフォン最適化UI**: 検索絞り込み、2段階確認付きの単体・一括削除、過去のセトリ履歴閲覧に対応。

## 技術スタック

* **Frontend**: React 18, TypeScript, Tailwind CSS, Vite (`vite-plugin-pwa`), Lucide Icons
* **Backend**: Node.js, Hono, Drizzle ORM
* **Database**: SQLite (`better-sqlite3` / WALモード)
* **Infrastructure**: Docker, Docker Compose, GitHub Actions (GHCR)

## クイックスタート（Docker Compose）

GitHub Container Registry (GHCR) にビルド済みの Docker イメージ（`linux/amd64` / `linux/arm64` 対応）が公開されているため、リポジトリをクローンして手元でビルドする必要はありません。Raspberry Pi 4 などの ARM64 環境でもそのまま高速に起動できます。

### 1. 作業ディレクトリの作成

```bash
mkdir -p karaoke-helper/data
cd karaoke-helper
```

### 2. `docker-compose.yml` の作成

以下の内容で `docker-compose.yml` を作成します。

```yaml
services:
  karaoke-helper:
    image: ghcr.io/emily-dymk/karaoke-helper:latest
    container_name: karaoke-helper
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - ./data:/app/data
    environment:
      - NODE_ENV=production
      - DB_PATH=/app/data/karaoke.db
      - TZ=Asia/Tokyo
```

> **注意**: このアプリには認証機能がありません。Tailscale 内など信頼できるネットワークでの利用を前提としており、Cloudflare Tunnel 等でインターネットに公開する場合は、別途アクセス制限（Cloudflare Access / Basic認証など）を設定してください。

### 3. コンテナの起動

```bash
docker compose up -d
```

起動後、ブラウザで `http://<サーバーのIPアドレス>:3000` にアクセスすると利用できます。

*(※もしパッケージが非公開設定になっている場合は、事前に `docker login ghcr.io` を実行してください。)*

## スマートフォンからPWAとして利用する（HTTPS化）

iOS / Android で「ホーム画面に追加」してフルスクリーンアプリ（PWA）として動作させるには、HTTPSでのアクセスが必要です。**Tailscale Serve** や **Cloudflare Tunnel**、リバースプロキシ（Caddy / Nginx）と組み合わせるのがおすすめです。

**Tailscale Serve を利用する例:**

```bash
sudo tailscale serve --bg 3000
```

発行された `https://<マシン名>.<tailnet名>.ts.net` にスマホのブラウザからアクセスし、「ホーム画面に追加」を実行してください。

## データのバックアップと移行

すべてのデータ（楽曲マスタ・セッション・歌唱履歴）は `./data/karaoke.db` に保存されています。稼働中に安全なバックアップを取得する場合は、以下のコマンドを実行してください。

```bash
docker compose exec karaoke-helper node -e '
const Database = require("better-sqlite3");
const db = new Database("/app/data/karaoke.db");
db.backup("/app/data/backup.db").then(() => console.log("Backup completed: ./data/backup.db"));
'
```

## 開発者向け情報（ソースからのビルド・ローカル開発）

ソースコードを改変してローカル環境で開発・テストを行う場合は、リポジトリをクローンして起動します。

```bash
git clone https://github.com/emily-dymk/karaoke-helper.git
cd karaoke-helper
npm install

# SQLiteデータベースの初期化（初回のみ）
mkdir -p data
npm run db:push

# 開発サーバー起動（フロントエンド: 5173 / バックエンド: 3000）
npm run dev
```

ローカル環境で Docker イメージを直接ビルドする場合は、同梱の `Dockerfile` を利用して `docker build -t karaoke-helper .` を実行してください。

## ライセンス

MIT License
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import Database from 'better-sqlite3';

// 対象ディレクトリとDBパス（ホスト側・コンテナ側どちらでも動くよう引数/環境変数対応）
const MUSIC_DIR = process.argv[2] || '/mnt/ssd/share/music';
const DB_PATH = process.argv[3] || '/mnt/ssd/karaoke-helper/data/karaoke.db';
const TARGET_EXTS = new Set(['.flac', '.mp3', '.m4a', '.ogg', '.opus', '.wav']);

// 既存の import.ts と完全一致する正規化関数
function createNormalizedKey(title, artist) {
  const normalize = (str) =>
    str
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, '')
      .trim();

  return `${normalize(title)}::${normalize(artist)}`;
}

// ディレクトリを再帰的に走査して音楽ファイル一覧を取得
async function walkDir(dir) {
  let results = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    // 隠しファイルやシステムフォルダはスキップ
    if (entry.name.startsWith('.')) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(await walkDir(fullPath));
    } else if (TARGET_EXTS.has(path.extname(entry.name).toLowerCase())) {
      results.push(fullPath);
    }
  }
  return results;
}

async function main() {
  console.log(`音源スキャン開始: ${MUSIC_DIR}`);
  const files = await walkDir(MUSIC_DIR);
  console.log(`対象ファイル数: ${files.length} 件`);

  const db = new Database(DB_PATH);
  // WALモードのロック競合を緩和
  db.pragma('busy_timeout = 5000');

  const insertStmt = db.prepare(`
    INSERT INTO songs (title, artist, normalized_key, default_key, created_at)
    VALUES (?, ?, ?, 0, ?)
    ON CONFLICT(normalized_key) DO NOTHING
  `);

  const records = [];
  let parseErrors = 0;
  let skippedNoMeta = 0;

  for (const file of files) {
    try {
      const metadata = await parseFile(file, { skipCovers: true });
      let title = metadata.common.title?.trim() || '';
      let artist = metadata.common.artist?.trim() || metadata.common.albumartist?.trim() || '';

      // メタデータ欠損時のフォールバック（ファイル名が「アーティスト - 曲名」形式なら分割）
      if (!title || !artist) {
        const baseName = path.basename(file, path.extname(file));
        const parts = baseName.split(/\s+-\s+/);
        if (parts.length >= 2) {
          if (!artist) artist = parts[0].trim();
          if (!title) title = parts.slice(1).join(' - ').trim();
        }
      }

      if (!title || !artist) {
        skippedNoMeta++;
        continue;
      }

      records.push({
        title,
        artist,
        normalizedKey: createNormalizedKey(title, artist),
      });
    } catch (err) {
      parseErrors++;
    }
  }

  // 一括トランザクションで高速インサート
  let addedCount = 0;
  let duplicateCount = 0;
  const nowSec = Math.floor(Date.now() / 1000);

  const insertMany = db.transaction((items) => {
    for (const item of items) {
      const info = insertStmt.run(item.title, item.artist, item.normalizedKey, nowSec);
      if (info.changes > 0) {
        addedCount++;
      } else {
        duplicateCount++;
      }
    }
  });

  insertMany(records);
  db.close();

  console.log('-----------------------------------------');
  console.log(`インポート完了:`);
  console.log(`  新規登録      : ${addedCount} 曲`);
  console.log(`  重複スキップ  : ${duplicateCount} 曲`);
  console.log(`  タグ不足除外  : ${skippedNoMeta} 件`);
  console.log(`  読込エラー    : ${parseErrors} 件`);
  console.log('-----------------------------------------');
}

main().catch((err) => {
  console.error('致命的なエラー:', err);
  process.exit(1);
});

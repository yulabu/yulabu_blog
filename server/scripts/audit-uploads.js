// 只读上传目录审计：将 UPLOAD_DIR 的磁盘文件与 image 表逐项对账并输出分类报告
// 只检查不清理：绝不删除、移动文件或写数据库，供人工决定后续如何处理

require('../bootstrap');
const fs = require('fs').promises;
const path = require('path');
const { sequelize } = require('@config/database');
const { Image } = require('@models');
const { UPLOAD_DIR, TMP_DIR } = require('@config/image');

// 每类样例最多展示条数，避免大目录刷屏
const SAMPLE_LIMIT = 20;

// 布局约定：YYYY/MM（月份 01-12）；.tmp 由 TMP_DIR 单独处理
const YEAR_DIR_RE = /^\d{4}$/;
const MONTH_DIR_RE = /^(0[1-9]|1[0-2])$/;
// 正式文件名：<时间戳>-<随机后缀>.webp，缩略图多一段 .thumb
const VALID_REL_RE = /^\d{4}\/(?:0[1-9]|1[0-2])\/\d{13}-[a-z0-9]{1,8}(?:\.thumb)?\.webp$/;

function toPosixRel(segments) {
  return segments.join('/');
}

function sortStrings(list) {
  return [...list].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// image 表里存的是相对 uploads 的 key；统一正斜杠并去掉多余前导斜杠再与磁盘相对路径比对
function normalizeDbPath(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\\/g, '/').replace(/^(?:\.\/|\/)+/, '');
}

async function readdirSorted(dirAbs) {
  try {
    const entries = await fs.readdir(dirAbs, { withFileTypes: true });
    return entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  } catch (err) {
    throw new Error(`无法读取目录 ${dirAbs}: ${err.message}`);
  }
}

// 扫描上传根目录（只读）：拆分正式布局文件、历史遗留目录与 .tmp 残留
async function scanUploadDir() {
  let rootStat;
  try {
    rootStat = await fs.stat(UPLOAD_DIR);
  } catch (err) {
    throw new Error(`上传目录不可用: ${UPLOAD_DIR}（${err.message}）`);
  }
  if (!rootStat.isDirectory()) {
    throw new Error(`上传路径不是目录: ${UPLOAD_DIR}`);
  }

  const tmpRel = path.relative(UPLOAD_DIR, TMP_DIR).split(path.sep).join('/');
  const files = [];
  const legacyDirs = [];
  const tmpFiles = [];

  async function collectFiles(dirAbs, segments, target) {
    const entries = await readdirSorted(dirAbs);
    for (const entry of entries) {
      const nextSegments = [...segments, entry.name];
      const abs = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        await collectFiles(abs, nextSegments, target);
      } else {
        target.push(toPosixRel(nextSegments));
      }
    }
  }

  async function walkExpected(dirAbs, segments, depth) {
    const entries = await readdirSorted(dirAbs);
    for (const entry of entries) {
      const nextSegments = [...segments, entry.name];
      const rel = toPosixRel(nextSegments);
      const abs = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        if (depth === 0 && rel === tmpRel) {
          await collectFiles(abs, nextSegments, tmpFiles);
        } else if (depth === 0 && YEAR_DIR_RE.test(entry.name)) {
          await walkExpected(abs, nextSegments, 1);
        } else if (depth === 1 && MONTH_DIR_RE.test(entry.name)) {
          await walkExpected(abs, nextSegments, 2);
        } else {
          legacyDirs.push(rel);
          await collectFiles(abs, nextSegments, files);
        }
      } else {
        files.push(rel);
      }
    }
  }

  await walkExpected(UPLOAD_DIR, [], 0);

  return {
    files: sortStrings(files),
    legacyDirs: sortStrings(legacyDirs),
    tmpFiles: sortStrings(tmpFiles)
  };
}

// 审计入口：只读扫描目录与 image 表，返回分类结果（不做任何写操作）
async function auditUploads() {
  const disk = await scanUploadDir();

  const rows = await Image.findAll({
    attributes: ['image_id', 'storage_path', 'thumb_path'],
    order: [['image_id', 'ASC']],
    raw: true
  });

  const trackedPaths = new Set();
  for (const row of rows) {
    for (const value of [row.storage_path, row.thumb_path]) {
      const key = normalizeDbPath(value);
      if (key) trackedPaths.add(key);
    }
  }

  const diskFileSet = new Set(disk.files);
  const unexpectedFiles = [];
  const untrackedFiles = [];
  let trackedLayoutFileCount = 0;

  for (const rel of disk.files) {
    if (!VALID_REL_RE.test(rel)) {
      unexpectedFiles.push(rel);
      continue;
    }
    if (trackedPaths.has(rel)) {
      trackedLayoutFileCount += 1;
    } else {
      untrackedFiles.push(rel);
    }
  }

  const missingFiles = [];
  const missingRowIds = new Set();
  for (const row of rows) {
    const imageId = Number(row.image_id);
    const storagePath = normalizeDbPath(row.storage_path);
    if (!storagePath || !diskFileSet.has(storagePath)) {
      missingFiles.push({ imageId, kind: 'original', path: storagePath });
      missingRowIds.add(imageId);
    }
    const thumbPath = normalizeDbPath(row.thumb_path);
    if (thumbPath && !diskFileSet.has(thumbPath)) {
      missingFiles.push({ imageId, kind: 'thumb', path: thumbPath });
      missingRowIds.add(imageId);
    }
  }
  missingFiles.sort((a, b) => {
    if (a.imageId !== b.imageId) return a.imageId - b.imageId;
    if (a.kind !== b.kind) return a.kind === 'original' ? -1 : 1;
    return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
  });

  const missingOriginalCount = missingFiles.filter((item) => item.kind === 'original').length;
  const missingThumbCount = missingFiles.length - missingOriginalCount;

  return {
    uploadDir: UPLOAD_DIR,
    tmpDir: TMP_DIR,
    summary: {
      diskFileCount: disk.files.length,
      tmpFileCount: disk.tmpFiles.length,
      totalDiskFileCount: disk.files.length + disk.tmpFiles.length,
      imageRowCount: rows.length,
      trackedLayoutFileCount,
      unexpectedFileCount: unexpectedFiles.length,
      legacyDirCount: disk.legacyDirs.length,
      untrackedFileCount: untrackedFiles.length,
      missingFileCount: missingFiles.length,
      missingOriginalCount,
      missingThumbCount,
      missingRowCount: missingRowIds.size
    },
    unexpectedFiles: sortStrings(unexpectedFiles),
    legacyDirs: disk.legacyDirs,
    untrackedFiles: sortStrings(untrackedFiles),
    missingFiles,
    tmpFiles: disk.tmpFiles
  };
}

function printSamples(items, formatItem) {
  if (items.length === 0) {
    console.log('  （无）');
    return;
  }
  for (const item of items.slice(0, SAMPLE_LIMIT)) {
    console.log(`  - ${formatItem(item)}`);
  }
  if (items.length > SAMPLE_LIMIT) {
    console.log(`  ... 其余 ${items.length - SAMPLE_LIMIT} 条未列出`);
  }
}

function printReport(report) {
  const s = report.summary;
  console.log('[audit-uploads] 只读审计完成（未删除或修改任何文件，未写入数据库）');
  console.log(`上传目录: ${report.uploadDir}`);
  console.log(`.tmp 目录: ${report.tmpDir}`);
  console.log('');
  console.log('== 汇总 ==');
  console.log(`磁盘文件总数（不含 .tmp）: ${s.diskFileCount}`);
  console.log(`.tmp 残留文件: ${s.tmpFileCount}`);
  console.log(`磁盘文件合计: ${s.totalDiskFileCount}`);
  console.log(`image 表记录: ${s.imageRowCount}`);
  console.log(`布局合法且有记录: ${s.trackedLayoutFileCount}`);
  console.log(`异常布局/后缀文件: ${s.unexpectedFileCount}`);
  console.log(`历史遗留目录: ${s.legacyDirCount}`);
  console.log(`磁盘有但库中无记录: ${s.untrackedFileCount}`);
  console.log(`库中有但磁盘缺文件: ${s.missingFileCount}（涉及 ${s.missingRowCount} 条记录；原图缺失 ${s.missingOriginalCount}，缩略图缺失 ${s.missingThumbCount}）`);
  console.log('');
  console.log(`== 异常布局/后缀文件（${report.unexpectedFiles.length}）==`);
  printSamples(report.unexpectedFiles, (item) => item);
  console.log('');
  console.log(`== 历史遗留目录（${report.legacyDirs.length}）==`);
  printSamples(report.legacyDirs, (item) => item);
  console.log('');
  console.log(`== 磁盘有但库中无记录（${report.untrackedFiles.length}）==`);
  printSamples(report.untrackedFiles, (item) => item);
  console.log('');
  console.log(`== 库中有但磁盘缺文件（${report.missingFiles.length}）==`);
  printSamples(
    report.missingFiles,
    (item) => `image #${item.imageId} ${item.kind === 'original' ? '原图缺失' : '缩略图缺失'}: ${item.path || '<空>'}`
  );
  console.log('');
  console.log(`== .tmp 残留文件（${report.tmpFiles.length}）==`);
  printSamples(report.tmpFiles, (item) => item);
}

if (require.main === module) {
  (async () => {
    try {
      await sequelize.authenticate();
      const report = await auditUploads();
      printReport(report);
      await sequelize.close();
    } catch (e) {
      console.error('[audit-uploads] 失败:', e.message);
      process.exit(1);
    }
  })();
}

module.exports = auditUploads;

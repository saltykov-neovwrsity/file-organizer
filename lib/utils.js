import fs from 'fs/promises';
import path from 'path';

export const LARGE_FILE_THRESHOLD = 10 * 1024 * 1024;

export const categories = {
  Documents: ['.pdf', '.docx', '.doc', '.txt', '.md', '.xlsx', '.xls', '.pptx', '.ppt', '.csv'],
  Images: ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp'],
  Archives: ['.zip', '.rar', '.tar', '.gz', '.7z'],
  Code: ['.js', '.mjs', '.cjs', '.ts', '.py', '.java', '.cpp', '.c', '.html', '.css', '.scss', '.json'],
  Videos: ['.mp4', '.avi', '.mkv', '.mov', '.webm'],
  Other: []
};

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function drawProgressBar(current, total, width = 20) {
  const safeTotal = total || 1;
  const percentage = Math.min(current / safeTotal, 1);
  const filled = Math.round(percentage * width);
  const bar = '█'.repeat(filled) + '░'.repeat(width - filled);
  return `${bar} ${current}/${total}`;
}

export function getFileCategory(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }

  return 'Other';
}

export function getExtension(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext || '(other)';
}

export function daysBetween(date) {
  return Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24));
}

export async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function getUniqueTargetPath(targetDir, fileName) {
  const parsed = path.parse(fileName);
  let candidate = path.join(targetDir, fileName);
  let counter = 1;

  while (await pathExists(candidate)) {
    candidate = path.join(targetDir, `${parsed.name}(${counter})${parsed.ext}`);
    counter += 1;
  }

  return candidate;
}

export function handleFsError(error, target) {
  if (error.code === 'ENOENT') {
    console.error(`❌ Error: Path not found: ${target}`);
  } else if (error.code === 'EACCES') {
    console.error(`❌ Error: Permission denied: ${target}`);
  } else {
    console.error(`❌ Unexpected error: ${error.message}`);
  }
}

export async function collectFilesRecursive(directory) {
  const collected = [];

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        collected.push(fullPath);
      }
    }
  }

  await walk(directory);
  return collected;
}

export async function countFilesRecursive(directory) {
  let total = 0;

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        total += 1;
      }
    }
  }

  await walk(directory);
  return total;
}
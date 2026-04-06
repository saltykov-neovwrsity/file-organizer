import { EventEmitter } from 'events';
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import { pipeline } from 'stream/promises';
import {
  categories,
  LARGE_FILE_THRESHOLD,
  collectFilesRecursive,
  countFilesRecursive,
  getFileCategory,
  getUniqueTargetPath
} from './utils.js';

export class Organizer extends EventEmitter {
  async organize(sourceDir, outputDir) {
    this.emit('organize-start', { sourceDir, outputDir });

    for (const category of Object.keys(categories)) {
      await fsPromises.mkdir(path.join(outputDir, category), { recursive: true });
      this.emit('directory-created', { category, path: path.join(outputDir, category) });
    }

    const totalFiles = await countFilesRecursive(sourceDir);
    const filePaths = await collectFilesRecursive(sourceDir);

    const summary = {
      totalCopied: 0,
      totalSize: 0,
      byCategory: {
        Documents: 0,
        Images: 0,
        Archives: 0,
        Code: 0,
        Videos: 0,
        Other: 0
      }
    };

    let processed = 0;

    for (const filePath of filePaths) {
      try {
        const stats = await fsPromises.stat(filePath);
        const category = getFileCategory(filePath);
        const fileName = path.basename(filePath);
        const categoryDir = path.join(outputDir, category);
        const targetPath = await getUniqueTargetPath(categoryDir, fileName);

        this.emit('copy-start', {
          processed: processed + 1,
          total: totalFiles,
          source: filePath,
          target: targetPath,
          size: stats.size,
          category
        });

        if (stats.size >= LARGE_FILE_THRESHOLD) {
          await pipeline(
            fs.createReadStream(filePath),
            fs.createWriteStream(targetPath)
          );
        } else {
          await fsPromises.copyFile(filePath, targetPath);
        }

        processed += 1;
        summary.totalCopied += 1;
        summary.totalSize += stats.size;
        summary.byCategory[category] += 1;

        this.emit('copy-complete', {
          processed,
          total: totalFiles,
          source: filePath,
          target: targetPath,
          size: stats.size,
          category
        });
      } catch (error) {
        processed += 1;
        this.emit('copy-error', {
          processed,
          total: totalFiles,
          source: filePath,
          error
        });
      }
    }

    this.emit('organize-complete', summary);
    return summary;
  }
}
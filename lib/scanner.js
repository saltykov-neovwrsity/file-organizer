import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';
import { collectFilesRecursive, countFilesRecursive, getExtension, daysBetween } from './utils.js';

export class Scanner extends EventEmitter {
  async scan(directory) {
    this.emit('scan-start', { directory });

    const totalFiles = await countFilesRecursive(directory);
    const filePaths = await collectFilesRecursive(directory);

    const statistics = {
      totalFiles: 0,
      totalSize: 0,
      byType: new Map(),
      age: {
        last7Days: 0,
        last30Days: 0,
        olderThan90Days: 0
      },
      largestFiles: [],
      oldestFile: null
    };

    let processed = 0;

    for (const filePath of filePaths) {
      const stats = await fs.stat(filePath);
      const ext = getExtension(filePath);
      const ageInDays = daysBetween(stats.mtime);

      statistics.totalFiles += 1;
      statistics.totalSize += stats.size;

      const currentType = statistics.byType.get(ext) || { count: 0, totalSize: 0 };
      currentType.count += 1;
      currentType.totalSize += stats.size;
      statistics.byType.set(ext, currentType);

      if (ageInDays <= 7) statistics.age.last7Days += 1;
      if (ageInDays <= 30) statistics.age.last30Days += 1;
      if (ageInDays > 90) statistics.age.olderThan90Days += 1;

      statistics.largestFiles.push({
        path: filePath,
        name: path.basename(filePath),
        size: stats.size
      });

      statistics.largestFiles.sort((a, b) => b.size - a.size);
      statistics.largestFiles = statistics.largestFiles.slice(0, 3);

      if (!statistics.oldestFile || stats.mtime < statistics.oldestFile.mtime) {
        statistics.oldestFile = {
          path: filePath,
          name: path.basename(filePath),
          mtime: stats.mtime
        };
      }

      processed += 1;
      this.emit('file-found', {
        processed,
        total: totalFiles,
        file: {
          path: filePath,
          size: stats.size,
          mtime: stats.mtime
        }
      });
    }

    this.emit('scan-complete', statistics);
    return statistics;
  }
}
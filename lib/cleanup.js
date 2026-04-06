import { EventEmitter } from 'events';
import fs from 'fs/promises';
import path from 'path';
import { collectFilesRecursive, daysBetween } from './utils.js';

export class Cleanup extends EventEmitter {
  async run(directory, olderThanDays, confirm = false) {
    this.emit('cleanup-start', { directory, olderThanDays, confirm });

    const filePaths = await collectFilesRecursive(directory);
    const filesToDelete = [];

    for (const filePath of filePaths) {
      const stats = await fs.stat(filePath);
      const ageInDays = daysBetween(stats.mtime);

      if (ageInDays > olderThanDays) {
        const fileData = {
          path: filePath,
          name: path.basename(filePath),
          size: stats.size,
          mtime: stats.mtime,
          ageInDays
        };

        filesToDelete.push(fileData);
        this.emit('file-found', fileData);
      }
    }

    let deletedCount = 0;
    let freedSpace = 0;

    if (confirm) {
      for (const file of filesToDelete) {
        try {
          await fs.unlink(file.path);
          deletedCount += 1;
          freedSpace += file.size;
          this.emit('file-deleted', {
            deletedCount,
            total: filesToDelete.length,
            file
          });
        } catch (error) {
          this.emit('delete-error', { file, error });
        }
      }
    }

    const result = {
      filesToDelete,
      totalFiles: filesToDelete.length,
      totalSize: filesToDelete.reduce((sum, file) => sum + file.size, 0),
      deletedCount,
      freedSpace,
      confirm
    };

    this.emit('cleanup-complete', result);
    return result;
  }
}
import { EventEmitter } from 'events';
import fs from 'fs';
import fsPromises from 'fs/promises';
import crypto from 'crypto';
import { collectFilesRecursive, countFilesRecursive } from './utils.js';

function calculateHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);

    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export class DuplicateFinder extends EventEmitter {
  async find(directory) {
    this.emit('search-start', { directory });

    const totalFiles = await countFilesRecursive(directory);
    const filePaths = await collectFilesRecursive(directory);
    const hashMap = new Map();
    let processed = 0;

    for (const filePath of filePaths) {
      const stats = await fsPromises.stat(filePath);
      const hash = await calculateHash(filePath);

      const group = hashMap.get(hash) || [];
      group.push({ path: filePath, size: stats.size });
      hashMap.set(hash, group);

      processed += 1;
      this.emit('file-processed', {
        processed,
        total: totalFiles,
        path: filePath,
        hash
      });
    }

    const duplicates = [];
    let totalWasted = 0;

    for (const [hash, files] of hashMap.entries()) {
      if (files.length > 1) {
        const fileSize = files[0].size;
        const wastedSpace = fileSize * (files.length - 1);
        totalWasted += wastedSpace;

        duplicates.push({
          hash,
          files,
          fileSize,
          wastedSpace
        });
      }
    }

    this.emit('duplicates-found', { duplicates, totalWasted });
    return { duplicates, totalWasted };
  }
}
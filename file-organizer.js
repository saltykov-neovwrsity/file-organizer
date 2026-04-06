#!/usr/bin/env node
import { Command } from 'commander';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { Scanner } from './lib/scanner.js';
import { DuplicateFinder } from './lib/duplicates.js';
import { Organizer } from './lib/organizer.js';
import { Cleanup } from './lib/cleanup.js';
import { formatSize, drawProgressBar, handleFsError, daysBetween } from './lib/utils.js';

async function ensureDirectoryExists(directory) {
  try {
    const stats = await fs.stat(directory);
    if (!stats.isDirectory()) {
      console.error(`❌ Error: Not a directory: ${directory}`);
      process.exit(1);
    }
  } catch (error) {
    handleFsError(error, directory);
    process.exit(1);
  }
}

function buildProgram() {
  const program = new Command();

  program
    .name('file-organizer')
    .description('CLI tool to scan, find duplicates, organize and cleanup files')
    .version('1.0.0');

  program
    .command('scan <directory>')
    .description('Scan directory and show detailed statistics')
    .action(async (directory) => {
      const resolvedDirectory = path.resolve(directory);
      await ensureDirectoryExists(resolvedDirectory);

      const scanner = new Scanner();

      scanner.on('scan-start', ({ directory }) => {
        console.log(`📂 Scanning: ${directory}`);
      });

      scanner.on('file-found', ({ processed, total }) => {
        process.stdout.write(`
Processing... ${drawProgressBar(processed, total)} files`);
      });

      scanner.on('scan-complete', (stats) => {
        console.log('');
        console.log('📊 Scan Results:');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`Total files: ${stats.totalFiles}`);
        console.log(`Total size: ${formatSize(stats.totalSize)}`);

        console.log('By File Type:');
        const sortedTypes = [...stats.byType.entries()].sort((a, b) => b[1].count - a[1].count);
        for (const [ext, data] of sortedTypes) {
          console.log(`  ${ext.padEnd(8)} ${String(data.count).padStart(4)} files   ${formatSize(data.totalSize)}`);
        }

        console.log('File Age:');
        console.log(`  Last 7 days:    ${stats.age.last7Days} files`);
        console.log(`  Last 30 days:   ${stats.age.last30Days} files`);
        console.log(`  Older than 90:  ${stats.age.olderThan90Days} files`);

        console.log('Largest files:');
        stats.largestFiles.forEach((file, index) => {
          console.log(`  ${index + 1}. ${file.name}    ${formatSize(file.size)}`);
        });

        if (stats.oldestFile) {
          console.log(`
Oldest file: ${stats.oldestFile.name} (modified ${daysBetween(stats.oldestFile.mtime)} days ago)`);
        }
      });

      try {
        await scanner.scan(resolvedDirectory);
      } catch (error) {
        handleFsError(error, resolvedDirectory);
        process.exit(1);
      }
    });

  program
    .command('duplicates <directory>')
    .description('Find duplicate files by SHA-256 hash')
    .action(async (directory) => {
      const resolvedDirectory = path.resolve(directory);
      await ensureDirectoryExists(resolvedDirectory);

      const finder = new DuplicateFinder();

      finder.on('search-start', ({ directory }) => {
        console.log(`🔍 Searching for duplicates in: ${directory}`);
      });

      finder.on('file-processed', ({ processed, total }) => {
        process.stdout.write(`
Calculating hashes... ${drawProgressBar(processed, total)} files`);
      });

      finder.on('duplicates-found', ({ duplicates, totalWasted }) => {
        console.log('');
        if (duplicates.length === 0) {
          console.log('✅ No duplicates found.');
          return;
        }

        console.log(`Found ${duplicates.length} duplicate groups (${formatSize(totalWasted)} wasted):`);

        duplicates.forEach((group, index) => {
          console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
          console.log(`Group ${index + 1} (${group.files.length} copies, ${formatSize(group.fileSize)} each):`);
          console.log(`  SHA-256: ${group.hash.slice(0, 16)}...`);
          console.log('');

          group.files.forEach((file) => {
            console.log(`  📄 ${file.path}`);
          });

          console.log(`
  Wasted space: ${formatSize(group.wastedSpace)}`);
        });

        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`💾 Total wasted space: ${formatSize(totalWasted)}`);
      });

      try {
        await finder.find(resolvedDirectory);
      } catch (error) {
        handleFsError(error, resolvedDirectory);
        process.exit(1);
      }
    });

  program
    .command('organize <source-directory>')
    .description('Copy and sort files into category folders')
    .requiredOption('--output <target-directory>', 'Target directory for organized files')
    .action(async (sourceDirectory, options) => {
      const resolvedSource = path.resolve(sourceDirectory);
      const resolvedOutput = path.resolve(options.output);
      await ensureDirectoryExists(resolvedSource);

      const organizer = new Organizer();

      organizer.on('organize-start', ({ sourceDir, outputDir }) => {
        console.log(`📦 Organizing: ${sourceDir}`);
        console.log(`Target: ${outputDir}`);
        console.log('Creating folders...');
      });

      organizer.on('directory-created', ({ category }) => {
        console.log(`  ✓ ${category}/`);
      });

      organizer.on('copy-start', ({ processed, total }) => {
        process.stdout.write(`
Copying files... ${drawProgressBar(processed, total)}`);
      });

      organizer.on('copy-error', ({ source, error }) => {
        console.log(`
⚠️ Failed to copy ${source}: ${error.message}`);
      });

      organizer.on('organize-complete', (summary) => {
        console.log('✅ Organization complete!');
        console.log('Summary:');
        for (const [category, count] of Object.entries(summary.byCategory)) {
          console.log(`  ${category.padEnd(10)} ${String(count).padStart(4)} files → ${path.join(resolvedOutput, category)}/`);
        }
        console.log(`
Total copied: ${summary.totalCopied} files (${formatSize(summary.totalSize)})`);
      });

      try {
        await organizer.organize(resolvedSource, resolvedOutput);
      } catch (error) {
        handleFsError(error, resolvedSource);
        process.exit(1);
      }
    });

  program
    .command('cleanup <directory>')
    .description('Find and optionally delete files older than N days')
    .requiredOption('--older-than <days>', 'Age threshold in days', (value) => Number.parseInt(value, 10))
    .option('--confirm', 'Actually delete files instead of dry run', false)
    .action(async (directory, options) => {
      const resolvedDirectory = path.resolve(directory);
      await ensureDirectoryExists(resolvedDirectory);

      if (Number.isNaN(options.olderThan)) {
        console.error('❌ Error: --older-than must be a valid number');
        process.exit(1);
      }

      const cleanup = new Cleanup();

      cleanup.on('cleanup-start', ({ directory, olderThanDays }) => {
        console.log(`🧹 Cleanup: ${directory}`);
        console.log(`Looking for files older than ${olderThanDays} days...
`);
      });

      cleanup.on('cleanup-complete', (result) => {
        console.log(`Found ${result.totalFiles} files to delete:
`);
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

        result.filesToDelete.slice(0, 10).forEach((file) => {
          console.log(file.name);
          console.log(`  Size: ${formatSize(file.size)}`);
          console.log(`  Modified: ${file.ageInDays} days ago (${file.mtime.toISOString().slice(0, 10)})
`);
        });

        if (result.filesToDelete.length > 10) {
          console.log(`... (${result.filesToDelete.length - 10} more files)`);
        }

        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        console.log(`
Total: ${result.totalFiles} files (${formatSize(result.totalSize)})`);

        if (!result.confirm) {
          console.log('⚠️ DRY RUN MODE: No files were deleted.');
          console.log('To actually delete these files, run with --confirm flag.');
        } else {
          console.log('✅ Cleanup complete!');
          console.log(`Deleted: ${result.deletedCount} files (${formatSize(result.freedSpace)} freed)`);
        }
      });

      cleanup.on('file-deleted', ({ deletedCount, total }) => {
        process.stdout.write(`
Deleting... ${drawProgressBar(deletedCount, total)}`);
      });

      cleanup.on('delete-error', ({ file, error }) => {
        console.log(`
⚠️ Failed to delete ${file.path}: ${error.message}`);
      });

      try {
        await cleanup.run(resolvedDirectory, options.olderThan, options.confirm);
      } catch (error) {
        handleFsError(error, resolvedDirectory);
        process.exit(1);
      }
    });

  return program;
}

async function run(argv) {
  const program = buildProgram();
  await program.parseAsync(argv);
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  await run(process.argv);
}
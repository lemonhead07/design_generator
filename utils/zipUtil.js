const archiver = require('archiver');
const fs = require('fs');
const path = require('path');

const GENERATED_DIR = path.join(__dirname, '..', 'generated');
const ZIPS_DIR = path.join(__dirname, '..', 'zips');

/**
 * Ensure the zips directory exists
 */
async function ensureZipsDir() {
  try {
    await fs.promises.access(ZIPS_DIR);
  } catch (error) {
    await fs.promises.mkdir(ZIPS_DIR, { recursive: true });
    console.log('Created zips directory');
  }
}

/**
 * Create a zip file for a batch
 */
async function createBatchZip(batchId) {
  await ensureZipsDir();

  const batchDir = path.join(GENERATED_DIR, batchId);
  const zipPath = path.join(ZIPS_DIR, `${batchId}.zip`);

  // Check if batch exists
  try {
    await fs.promises.access(batchDir);
  } catch (error) {
    console.error(`Batch directory not found: ${batchId}`);
    return null;
  }

  // If zip already exists, return it
  try {
    await fs.promises.access(zipPath);
    console.log(`Zip already exists: ${zipPath}`);
    return zipPath;
  } catch (error) {
    // Zip doesn't exist, create it
  }

  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', {
      zlib: { level: 9 } // Maximum compression
    });

    output.on('close', () => {
      console.log(`Zip created: ${zipPath} (${archive.pointer()} bytes)`);
      resolve(zipPath);
    });

    output.on('error', (err) => {
      console.error('Output stream error:', err);
      reject(err);
    });

    archive.on('error', (err) => {
      console.error('Archive error:', err);
      reject(err);
    });

    archive.on('warning', (err) => {
      if (err.code === 'ENOENT') {
        console.warn('Archive warning:', err);
      } else {
        reject(err);
      }
    });

    // Pipe archive data to the file
    archive.pipe(output);

    // Add all files from the batch directory
    archive.directory(batchDir, false);

    // Finalize the archive
    archive.finalize();
  });
}

/**
 * Delete old zip files (cleanup)
 */
async function cleanupOldZips(maxAgeMs = 24 * 60 * 60 * 1000) { // 24 hours default
  await ensureZipsDir();

  try {
    const files = await fs.promises.readdir(ZIPS_DIR);
    const now = Date.now();
    let deletedCount = 0;

    for (const file of files) {
      if (file.endsWith('.zip')) {
        const filePath = path.join(ZIPS_DIR, file);
        const stats = await fs.promises.stat(filePath);
        const age = now - stats.mtimeMs;

        if (age > maxAgeMs) {
          await fs.promises.unlink(filePath);
          deletedCount++;
          console.log(`Deleted old zip: ${file}`);
        }
      }
    }

    if (deletedCount > 0) {
      console.log(`Cleaned up ${deletedCount} old zip files`);
    }

    return deletedCount;
  } catch (error) {
    console.error('Error cleaning up old zips:', error);
    return 0;
  }
}

module.exports = {
  createBatchZip,
  cleanupOldZips,
  ensureZipsDir
};

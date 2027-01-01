const fs = require('fs');
const path = require('path');

const PDF_SIGNATURE = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // "%PDF-"

/**
 * Verifies that a file begins with the PDF magic-byte signature "%PDF-".
 */
async function isValidPdfSignature(filePath) {
  let handle = null;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const buffer = Buffer.alloc(5);
    const { bytesRead } = await handle.read(buffer, 0, 5, 0);
    if (bytesRead < 5) return false;
    return buffer.equals(PDF_SIGNATURE);
  } catch {
    return false;
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
}

/**
 * Safely delete a file if it exists inside an expected base directory.
 */
async function safeDeleteFile(filePath, allowedBaseDir) {
  if (!filePath) return;
  try {
    const resolvedTarget = path.resolve(filePath);
    if (allowedBaseDir) {
      const resolvedBase = path.resolve(allowedBaseDir);
      if (!resolvedTarget.startsWith(resolvedBase + path.sep) && resolvedTarget !== resolvedBase) {
        return;
      }
    }
    await fs.promises.unlink(resolvedTarget);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('[FileCleanup] Failed to remove file:', err.message);
    }
  }
}

/**
 * Sanitize original filename strictly for display metadata only.
 */
function sanitizeOriginalFilename(name) {
  if (!name || typeof name !== 'string') return 'resume.pdf';
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  const trimmed = base.slice(0, 100);
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

module.exports = {
  isValidPdfSignature,
  safeDeleteFile,
  sanitizeOriginalFilename,
};

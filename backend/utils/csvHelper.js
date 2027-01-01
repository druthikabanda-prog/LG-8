/**
 * Escape a cell value according to RFC 4180 and protect against CSV formula injection.
 */
function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '""';
  }
  let str = String(value);

  // Neutralize spreadsheet formula injection characters
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // Normalize newlines
  str = str.replace(/\r?\n/g, ' ');

  // Escape double quotes and wrap cell in quotes
  return `"${str.replace(/"/g, '""')}"`;
}

function toCsvRow(values) {
  return `${values.map(escapeCsvCell).join(',')}\n`;
}

module.exports = {
  escapeCsvCell,
  toCsvRow,
};

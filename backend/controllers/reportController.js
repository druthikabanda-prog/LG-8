const { getPlacementSummary, getPublicOverviewMetrics, createCandidatesCsvStream } = require('../services/reportService');
const { sendSuccess, asyncHandler } = require('../utils/apiResponse');
const { APPLICATION_STATUSES } = require('../utils/constants');
const { logActivity } = require('../services/activityLogger');

/**
 * GET /api/reports/summary
 * Returns comprehensive MongoDB + SQLite placement metrics.
 */
const getSummary = asyncHandler(async (_req, res) => {
  const summary = await getPlacementSummary();
  return sendSuccess(res, 200, 'Placement report summary generated.', summary);
});

/**
 * GET /api/reports/public-overview
 * Non-sensitive lightweight aggregate counters for the landing portal page.
 */
const getPublicOverview = asyncHandler(async (_req, res) => {
  const metrics = await getPublicOverviewMetrics();
  return sendSuccess(res, 200, 'Public placement highlights retrieved.', metrics);
});

/**
 * GET /api/reports/export
 * Streams CSV report using Node.js Readable stream piped directly to HTTP response.
 */
const exportCsvReport = asyncHandler(async (req, res) => {
  const rawStatus = String(req.query.status || 'selected').toLowerCase();
  const statusFilter =
    rawStatus === 'all' || APPLICATION_STATUSES.includes(rawStatus) ? rawStatus : 'selected';

  const timestamp = new Date().toISOString().slice(0, 10);
  const filename = `placement_${statusFilter}_candidates_${timestamp}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  await logActivity({
    actor: req.user,
    actionType: 'REPORT_EXPORTED',
    entityType: 'Report',
    description: `Exported CSV report (${statusFilter} candidates): ${filename}`,
  });

  const csvStream = createCandidatesCsvStream(statusFilter);
  res.on('close', () => {
    if (!csvStream.destroyed) {
      csvStream.destroy();
    }
  });
  csvStream.on('error', (err) => {
    console.error('[CSVStreamError]', err.message);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to export CSV report.' });
    } else {
      res.destroy();
    }
  });

  csvStream.pipe(res);
});

module.exports = {
  getSummary,
  getPublicOverview,
  exportCsvReport,
};

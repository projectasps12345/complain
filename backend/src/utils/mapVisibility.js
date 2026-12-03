const RESOLVED_MAP_RETENTION_MONTHS = 3;
const RESOLVED_STATUSES = new Set(['resolved', 'closed']);

/**
 * Computes the calendar cutoff date N months before referenceDate,
 * clamping end-of-month dates (e.g., May 31 -> Feb 28/29 instead of Mar 3).
 */
function getMonthsAgoCutoff(months, referenceDate = new Date()) {
  const cutoff = new Date(referenceDate.getTime());
  const originalDay = cutoff.getDate();
  cutoff.setMonth(cutoff.getMonth() - months);
  if (cutoff.getDate() !== originalDay) {
    cutoff.setDate(0);
  }
  return cutoff;
}

/**
 * Returns true when a complaint has been Resolved/Closed for at least
 * 3 calendar months and should no longer be displayed on map/heatmap layers.
 */
function isResolvedExpiredForMap(complaint, referenceDate = new Date()) {
  if (!complaint) return false;
  const status = String(complaint.status || '').trim().toLowerCase();
  if (!RESOLVED_STATUSES.has(status)) return false;

  const rawTimestamp = complaint.resolved_at || complaint.updated_at || complaint.created_at;
  if (!rawTimestamp) return false;

  const resolvedDate = new Date(rawTimestamp);
  if (Number.isNaN(resolvedDate.getTime())) return false;

  const cutoff = getMonthsAgoCutoff(RESOLVED_MAP_RETENTION_MONTHS, referenceDate);
  return resolvedDate.getTime() <= cutoff.getTime();
}

/**
 * Excludes complaints that were resolved 3+ months ago from map/heatmap views
 * while preserving the underlying complaint records in dashboards and feeds.
 */
function filterActiveMapComplaints(complaints = [], referenceDate = new Date()) {
  return complaints.filter((complaint) => !isResolvedExpiredForMap(complaint, referenceDate));
}

module.exports = {
  RESOLVED_MAP_RETENTION_MONTHS,
  isResolvedExpiredForMap,
  filterActiveMapComplaints
};

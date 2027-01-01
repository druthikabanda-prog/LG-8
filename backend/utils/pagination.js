function buildPagination(query, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function buildSort(sortParam, allowedFieldsMap, defaultSort = { createdAt: -1 }) {
  if (!sortParam || typeof sortParam !== 'string') {
    return defaultSort;
  }

  const parts = sortParam.split(',').map((s) => s.trim()).filter(Boolean);
  const sortObj = {};

  for (const part of parts) {
    const isDesc = part.startsWith('-');
    const rawKey = isDesc ? part.slice(1) : part;
    const mappedField = allowedFieldsMap[rawKey];
    if (mappedField) {
      sortObj[mappedField] = isDesc ? -1 : 1;
    }
  }

  return Object.keys(sortObj).length > 0 ? sortObj : defaultSort;
}

function paginationMeta(total, page, limit) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    total,
    page,
    limit,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  buildPagination,
  buildSort,
  paginationMeta,
  escapeRegex,
};

const metricsStore = {
  totalRequests: 0,
  cacheHits: [],
  cacheMisses: [],
  invalidations: 0
};

function nsToMs(ns) {
  return Number(ns) / 1_000_000;
}

function summarizeLatencies(samples) {
  if (samples.length === 0) {
    return { count: 0, avgMs: 0, minMs: 0, maxMs: 0 };
  }
  const sum = samples.reduce((acc, val) => acc + val, 0);
  return {
    count: samples.length,
    avgMs: Number((sum / samples.length).toFixed(3)),
    minMs: Number(Math.min(...samples).toFixed(3)),
    maxMs: Number(Math.max(...samples).toFixed(3))
  };
}

function profilerMiddleware(req, res, next) {
  const startNs = process.hrtime.bigint();

  req.perf = {
    startNs,
    dbMs: 0,
    cacheStatus: 'BYPASS',
    recordDb(durationMs) {
      this.dbMs += durationMs;
    },
    setCache(status) {
      this.cacheStatus = status;
    }
  };

  const originalEnd = res.end;
  res.end = function profiledEnd(...args) {
    const elapsedMs = nsToMs(process.hrtime.bigint() - startNs);
    const roundedMs = Number(elapsedMs.toFixed(3));

    if (!res.headersSent) {
      res.setHeader('X-Response-Time', `${roundedMs}ms`);
      if (req.perf.dbMs > 0) {
        res.setHeader('X-DB-Time', `${req.perf.dbMs.toFixed(3)}ms`);
      }
    }

    metricsStore.totalRequests += 1;
    if (req.perf.cacheStatus === 'HIT') {
      metricsStore.cacheHits.push(roundedMs);
    } else if (req.perf.cacheStatus === 'MISS') {
      metricsStore.cacheMisses.push(roundedMs);
    } else if (req.perf.cacheStatus === 'INVALIDATED') {
      metricsStore.invalidations += 1;
    }

    return originalEnd.apply(this, args);
  };

  next();
}

function getPerformanceMetrics() {
  const hitStats = summarizeLatencies(metricsStore.cacheHits);
  const missStats = summarizeLatencies(metricsStore.cacheMisses);
  const latencyReductionPercent =
    missStats.avgMs > 0 && hitStats.count > 0
      ? Number((((missStats.avgMs - hitStats.avgMs) / missStats.avgMs) * 100).toFixed(2))
      : 0;

  return {
    totalRequests: metricsStore.totalRequests,
    invalidations: metricsStore.invalidations,
    cacheHit: hitStats,
    cacheMiss: missStats,
    latencyReductionPercent
  };
}

function resetPerformanceMetrics() {
  metricsStore.totalRequests = 0;
  metricsStore.cacheHits = [];
  metricsStore.cacheMisses = [];
  metricsStore.invalidations = 0;
}

module.exports = {
  profilerMiddleware,
  getPerformanceMetrics,
  resetPerformanceMetrics,
  nsToMs
};

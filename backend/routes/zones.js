const express = require('express');
const InventoryModel = require('../models/inventoryModel');
const {
  INVENTORY_CACHE_TTL_SECONDS,
  getCache,
  setCache,
  getZonesCacheKey
} = require('../config/redis');
const { nsToMs } = require('../middleware/profiler');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const cacheKey = getZonesCacheKey();
    const cached = await getCache(cacheKey);
    if (cached !== null) {
      req.perf?.setCache('HIT');
      res.setHeader('X-Cache', 'HIT');
      return res.json({ data: cached });
    }

    req.perf?.setCache('MISS');
    const dbStartNs = process.hrtime.bigint();
    const zones = await InventoryModel.findAllZones();
    req.perf?.recordDb(nsToMs(process.hrtime.bigint() - dbStartNs));

    await setCache(cacheKey, zones, INVENTORY_CACHE_TTL_SECONDS);
    res.setHeader('X-Cache', 'MISS');
    res.setHeader('X-Cache-TTL', String(INVENTORY_CACHE_TTL_SECONDS));
    return res.json({ data: zones });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

const zones = [
  { zone_id: 1, zone_code: 'ZONE-A', zone_name: 'North Logistics Zone', region: 'North', is_active: true },
  { zone_id: 2, zone_code: 'ZONE-B', zone_name: 'Central Fulfillment Zone', region: 'Central', is_active: true },
  { zone_id: 3, zone_code: 'ZONE-C', zone_name: 'South Distribution Zone', region: 'South', is_active: true }
];

const branches = [
  { branch_id: 1, zone_id: 1, branch_code: 'BR-N01', branch_name: 'North Hub Alpha', is_active: true },
  { branch_id: 2, zone_id: 1, branch_code: 'BR-N02', branch_name: 'North Hub Beta', is_active: true },
  { branch_id: 3, zone_id: 2, branch_code: 'BR-C01', branch_name: 'Central Core Hub', is_active: true },
  { branch_id: 4, zone_id: 2, branch_code: 'BR-C02', branch_name: 'Central Annex', is_active: true },
  { branch_id: 5, zone_id: 3, branch_code: 'BR-S01', branch_name: 'South Port Depot', is_active: true },
  { branch_id: 6, zone_id: 3, branch_code: 'BR-S02', branch_name: 'South Express Node', is_active: true }
];

const inventoryItems = [
  { item_id: 1, branch_id: 1, sku: 'SX-101', item_name: 'Thermal Scanner Unit', category: 'Hardware', quantity: 140, reorder_level: 25, unit_cost: 129.99 },
  { item_id: 2, branch_id: 1, sku: 'SX-102', item_name: 'RFID Tag Pack (100x)', category: 'Supplies', quantity: 420, reorder_level: 50, unit_cost: 24.50 },
  { item_id: 3, branch_id: 2, sku: 'SX-101', item_name: 'Thermal Scanner Unit', category: 'Hardware', quantity: 95, reorder_level: 25, unit_cost: 129.99 },
  { item_id: 4, branch_id: 3, sku: 'SX-201', item_name: 'Edge Gateway Router', category: 'Networking', quantity: 64, reorder_level: 15, unit_cost: 249.00 },
  { item_id: 5, branch_id: 4, sku: 'SX-202', item_name: 'Smart Shelf Sensor', category: 'IoT', quantity: 310, reorder_level: 40, unit_cost: 45.00 },
  { item_id: 6, branch_id: 5, sku: 'SX-301', item_name: 'Cold-Chain Probe', category: 'Sensors', quantity: 185, reorder_level: 30, unit_cost: 79.50 },
  { item_id: 7, branch_id: 6, sku: 'SX-302', item_name: 'Pallet Barcode Printer', category: 'Hardware', quantity: 52, reorder_level: 10, unit_cost: 315.00 }
];

const simulateDbDelay = () => new Promise((resolve) => setTimeout(resolve, 15));

async function findAllZonesMock() {
  await simulateDbDelay();
  return zones.map((z) => {
    const zoneBranches = branches.filter((b) => b.zone_id === z.zone_id && b.is_active);
    const branchIds = new Set(zoneBranches.map((b) => b.branch_id));
    const totalUnits = inventoryItems
      .filter((item) => branchIds.has(item.branch_id))
      .reduce((sum, item) => sum + item.quantity, 0);
    return {
      ...z,
      branch_count: zoneBranches.length,
      total_units: totalUnits
    };
  });
}

async function findInventoryMock(zoneId = null) {
  await simulateDbDelay();
  return inventoryItems
    .map((item) => {
      const branch = branches.find((b) => b.branch_id === item.branch_id);
      const zone = zones.find((z) => z.zone_id === branch.zone_id);
      return {
        ...item,
        updated_at: new Date().toISOString(),
        branch_code: branch.branch_code,
        branch_name: branch.branch_name,
        zone_id: zone.zone_id,
        zone_code: zone.zone_code,
        zone_name: zone.zone_name
      };
    })
    .filter((row) => zoneId === null || row.zone_id === zoneId);
}

async function processBatchUpdateMock({ batchId, sourceNode, updates }) {
  await simulateDbDelay();
  const processed = [];
  const affectedZoneIds = new Set();

  for (const { itemId, deltaQuantity } of updates) {
    const item = inventoryItems.find((entry) => entry.item_id === itemId);
    if (!item) {
      const err = new Error(`Inventory item ${itemId} not found.`);
      err.statusCode = 404;
      throw err;
    }
    const nextQuantity = item.quantity + deltaQuantity;
    if (nextQuantity < 0) {
      const err = new Error(`Insufficient stock for item ${itemId}.`);
      err.statusCode = 409;
      throw err;
    }
    const branch = branches.find((b) => b.branch_id === item.branch_id);
    const previousQuantity = item.quantity;
    item.quantity = nextQuantity;
    affectedZoneIds.add(branch.zone_id);
    processed.push({
      itemId,
      previousQuantity,
      newQuantity: nextQuantity,
      deltaQuantity
    });
  }

  return {
    batchId,
    sourceNode,
    processedCount: processed.length,
    affectedZoneIds: Array.from(affectedZoneIds),
    items: processed
  };
}

module.exports = {
  findAllZonesMock,
  findInventoryMock,
  processBatchUpdateMock
};

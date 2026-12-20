const zoneFilter = document.getElementById('zoneFilter');
const zonesGrid = document.getElementById('zonesGrid');
const inventoryBody = document.getElementById('inventoryBody');
const refreshBtn = document.getElementById('refreshBtn');
const batchBtn = document.getElementById('batchBtn');
const statusBanner = document.getElementById('statusBanner');

async function loadZones() {
  const res = await fetch('/api/zones');
  const payload = await res.json();
  const zones = payload.data || [];

  zonesGrid.innerHTML = zones
    .map(
      (z) => `
      <div class="zone-card">
        <span>${z.zone_code} · ${z.region}</span>
        <strong>${z.zone_name}</strong>
        <span>Branches: ${z.branch_count} | Units: ${z.total_units}</span>
      </div>`
    )
    .join('');

  const current = zoneFilter.value;
  zoneFilter.innerHTML = '<option value="">All 3 Physical Zones</option>';
  zones.forEach((z) => {
    const opt = document.createElement('option');
    opt.value = String(z.zone_id);
    opt.textContent = `${z.zone_code} — ${z.zone_name}`;
    zoneFilter.appendChild(opt);
  });
  zoneFilter.value = current;
}

async function loadInventory() {
  const zoneId = zoneFilter.value;
  const url = zoneId ? `/api/inventory/zone/${zoneId}` : '/api/inventory';
  const res = await fetch(url);
  const cacheHeader = res.headers.get('X-Cache') || 'BYPASS';
  const timeHeader = res.headers.get('X-Response-Time') || '';
  const payload = await res.json();
  const items = payload.data || [];

  document.getElementById('lastCacheStatus').textContent = `${cacheHeader} (${timeHeader})`;

  inventoryBody.innerHTML = items
    .map((item) => {
      const lowClass = item.quantity <= item.reorder_level ? 'low-stock' : '';
      return `
        <tr>
          <td>${item.zone_code}</td>
          <td>${item.branch_code}</td>
          <td>${item.sku}</td>
          <td>${item.item_name}</td>
          <td>${item.category}</td>
          <td class="${lowClass}">${item.quantity}</td>
          <td>${item.reorder_level}</td>
          <td>$${Number(item.unit_cost).toFixed(2)}</td>
        </tr>`;
    })
    .join('');

  await loadMetrics();
}

async function loadMetrics() {
  const res = await fetch('/api/metrics');
  const { metrics } = await res.json();
  document.getElementById('cacheHits').textContent = metrics.cacheHit.count;
  document.getElementById('cacheMisses').textContent = metrics.cacheMiss.count;
  document.getElementById('hitAvg').textContent = `${metrics.cacheHit.avgMs} ms`;
  document.getElementById('missAvg').textContent = `${metrics.cacheMiss.avgMs} ms`;
  document.getElementById('reductionPct').textContent = `${metrics.latencyReductionPercent}%`;
}

async function simulateBatch() {
  const batchId = `BATCH-${Date.now()}`;
  const res = await fetch('/api/inventory/batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      batchId,
      sourceNode: 'ZONE-SIMULATOR',
      updates: [{ itemId: 1, deltaQuantity: 5 }]
    })
  });
  const body = await res.json();
  if (res.ok) {
    statusBanner.textContent = `Batch ${body.data.batchId} committed; cache invalidated.`;
    await loadZones();
    await loadInventory();
  } else {
    statusBanner.textContent = `Batch error: ${body.error}`;
  }
}

zoneFilter.addEventListener('change', loadInventory);
refreshBtn.addEventListener('click', loadInventory);
batchBtn.addEventListener('click', simulateBatch);

Promise.all([loadZones(), loadInventory()]).catch((err) => {
  statusBanner.textContent = `Error loading System X data: ${err.message}`;
});

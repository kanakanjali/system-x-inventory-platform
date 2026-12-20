# System X - Multi-Zone Inventory & Cache-Aside Platform

An end-to-end, three-tier inventory management platform built with synthetic multi-branch data across three physical zones (`ZONE-A`, `ZONE-B`, `ZONE-C`).

- **Live Deployment:** https://system-x-inventory-platform.onrender.com/
- **Executive Summary:** [EXECUTIVE_SUMMARY.md](./EXECUTIVE_SUMMARY.md)

## Architecture

- **Database (`database/`):** Normalized MySQL schema ([schema.sql](./database/schema.sql)) and synthetic seed data ([seed.sql](./database/seed.sql)) for `zones`, `branches`, `inventory_items`, and `batch_updates`.
- **Backend (`backend/`):** Node.js + Express API with parameterized `mysql2` queries, strict CORS origin isolation, Redis Cache-Aside (`300s` TTL), transactional batch updates (`FOR UPDATE`), and nanosecond latency profiling (`process.hrtime.bigint()`).
- **Frontend (`frontend/`):** Responsive, accessible HTML/CSS/JS operations dashboard displaying zone summaries, branch inventory, live latency metrics, and a batch-update simulator.

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Database and Redis connection health check |
| `GET` | `/api/zones` | List all 3 synthetic physical zones (Cache-Aside) |
| `GET` | `/api/inventory` | List branch inventory, optional `?zoneId=` (Cache-Aside) |
| `GET` | `/api/inventory/zone/:zoneId` | List inventory for a specific zone (Cache-Aside) |
| `POST` | `/api/inventory/batch` | Transactional async batch stock update + cache invalidation |
| `GET` | `/api/metrics` | Live Cache Hit vs. Cache Miss latency statistics |

## Running Locally

### Synthetic Mock Mode (No MySQL/Redis Required)
```powershell
cd backend
npm install
$env:USE_MOCK_DB="true"
npm start
```
Open `http://localhost:4100`.

### Full MySQL + Redis Mode
1. Load `database/schema.sql` and `database/seed.sql` into MySQL.
2. Copy `backend/.env.example` to `backend/.env` and configure `DB_*` and `REDIS_URL`.
3. Run `npm start` inside `backend/`.

## Testing & Benchmarks

```powershell
cd backend
npm run test:coverage
node scripts/benchmarkSystemX.js
```

- **Automated Tests:** 2/2 Jest suites passed (12/12 tests) with **95.19% statement coverage** and **96.15% function coverage**.
- **Concurrent Batch & Cache Benchmark:** 25/25 concurrent batch updates succeeded; Cache-Aside reduced average read latency from **29.881 ms** (Cache Miss) to **0.618 ms** (Cache Hit) - a **97.93%** latency reduction.

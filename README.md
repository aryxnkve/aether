# Project AETHER — Autonomous Constellation Manager

A high-performance orbital debris tracking and conjunction avoidance system for mega-constellations in Low Earth Orbit.

## Architecture

```
AETHER/
├── orbit_engine.c       # C physics engine — RK4 + J2 + Octree collision detection
├── Makefile             # gcc -O3 -shared -fPIC
├── physics.py           # ctypes wrapper for orbit_engine.so
├── optimizer.py         # RTN frame delta-v optimizer
├── main.py              # FastAPI REST backend
├── models.py            # Pydantic payload schemas
├── logger.py            # JSON maneuver logger
├── ground_stations.csv  # LOS validation network
├── Dockerfile           # ubuntu:22.04 build container
├── requirements.txt
└── frontend/            # React + Vite + Canvas dashboard
    ├── src/
    │   ├── App.jsx          # View router (Live Track / Conjunctions / Telemetry / Maneuvers)
    │   └── OrbitalCanvas.jsx # HTML5 Canvas orbital renderer (60 FPS)
    └── index.html
```

## Backend Features

- **RK4 Integrator** — 4th-order numerical integration with J₂ Earth-oblateness perturbations
- **Octree Spatial Index** — O(N log N) collision detection, 0.100 km threshold
- **Physics Constraints** — Tsiolkovsky rocket equation (Isp=300s), 600s thruster cooldown, 10s command latency
- **Ground Station LOS** — GMST-corrected ECI line-of-sight validation

## Frontend Features

- Equirectangular orbital map with real-time canvas rendering
- Satellite spacecraft icons with solar panels drawn via Canvas 2D API
- Jagged debris shard polygons with pulsing CDM collision rings
- 4-view navigation: Live Track, Conjunctions, Telemetry, Maneuvers

## Running

### Backend (Docker)

```bash
docker build -t aether-manager .
docker run -d -p 8000:8000 aether-manager
```

API available at `http://localhost:8000/docs`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Dashboard at `http://localhost:5173`

### Inject Test Data

```bash
python test_endpoints.py
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/telemetry` | Ingest state vectors |
| `POST` | `/api/simulate/step` | Advance physics by N seconds |
| `POST` | `/api/maneuver/schedule` | Schedule a delta-v burn |
| `GET` | `/api/visualization/snapshot` | Live positions + active CDMs |

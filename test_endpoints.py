import requests
import math
import random

BASE = "http://localhost:8000/api"
MU = 398600.4418
RE = 6378.137

random.seed(99)

def eci_circular(lat_deg, lon_deg, alt_km):
    lat = math.radians(lat_deg)
    lon = math.radians(lon_deg)
    r = RE + alt_km
    x = r * math.cos(lat) * math.cos(lon)
    y = r * math.cos(lat) * math.sin(lon)
    z = r * math.sin(lat)
    v_mag = math.sqrt(MU / r)
    vx = -v_mag * math.sin(lon)
    vy =  v_mag * math.cos(lon)
    vz =  v_mag * math.sin(lat) * 0.15
    return x, y, z, vx, vy, vz

SAT_X, SAT_Y, SAT_Z = 4487.478, -2032.024, 4831.058
SAT_VX, SAT_VY, SAT_VZ = -1.3043, 6.8649, 3.0616

objects = [
    {
        "id": "SAT-Alpha-04",
        "type": "SATELLITE",
        "r": {"x": SAT_X, "y": SAT_Y, "z": SAT_Z},
        "v": {"x": SAT_VX, "y": SAT_VY, "z": SAT_VZ}
    },
    {
        "id": "DEB-99421",
        "type": "DEBRIS",
        "r": {"x": SAT_X + 0.05, "y": SAT_Y + 0.05, "z": SAT_Z + 0.05},
        "v": {"x": SAT_VX + 0.000013, "y": SAT_VY + 0.000001, "z": SAT_VZ - 0.000002}
    },
]

local_debris = [
    ("DEB-COSMOS-R1",   12.5,  8.3,  -6.1),
    ("DEB-FENGYUN-A2",  -9.8, 15.2,   4.7),
    ("DEB-IRIDIUM-F1",  22.1, -5.4,  18.9),
    ("DEB-ARIANE-B3",  -18.7,-12.0,   9.3),
    ("DEB-SL16-K4",      6.4, 20.8, -14.2),
]
for name, dx, dy, dz in local_debris:
    dvx = random.uniform(-0.0001, 0.0001)
    dvy = random.uniform(-0.0001, 0.0001)
    dvz = random.uniform(-0.0001, 0.0001)
    objects.append({
        "id": name,
        "type": "DEBRIS",
        "r": {"x": SAT_X+dx, "y": SAT_Y+dy, "z": SAT_Z+dz},
        "v": {"x": SAT_VX+dvx, "y": SAT_VY+dvy, "z": SAT_VZ+dvz}
    })

global_debris = [
    ("DEB-COSMOS-954",   62.5,  45.0,  420),
    ("DEB-COSMOS-1408",  70.0, 130.0,  480),
    ("DEB-FENGYUN-1C",   28.5,  98.7,  855),
    ("DEB-IRIDIUM-33",   86.0, -75.2,  785),
    ("DEB-ENVISAT-R1",   98.4,  22.3,  800),
    ("DEB-DELTA-II-A",   28.5,-100.3,  580),
    ("DEB-ATLAS-V-01",   36.2,  51.8,  650),
    ("DEB-PROTON-M01",   51.6,  37.5,  410),
    ("DEB-SOYUZ-FG01",   51.6,  95.2,  430),
    ("DEB-ARIANE-5A1",    5.2,  -52.7, 690),
    ("DEB-SL-8-R1",      65.8, 162.4,  995),
    ("DEB-SL-16-01",     67.2, -22.8,  850),
    ("DEB-GLONASS-01",   64.8, 112.0,  800),
    ("DEB-GLONASS-02",   64.8, -68.0,  795),
    ("DEB-MOLNIYA-R1",   63.5,  85.5, 1200),
    ("DEB-NOAA-16-01",   99.0, -145.0, 850),
    ("DEB-SPOT-2-R1",    98.7,  10.4,  830),
    ("DEB-RADARSAT-R1",  98.6, -90.2,  800),
    ("DEB-ERS-2-R1",     98.5,  15.3,  785),
    ("DEB-TERRA-01",     98.2, -122.5, 705),
    ("DEB-AQUA-01",      98.0,  -98.3, 705),
    ("DEB-LANDSAT-R1",   98.2,  43.7,  710),
    ("DEB-JASON-R1",     66.0, -155.2, 1336),
    ("DEB-ICESat-R1",    94.0,  78.4,  600),
    ("DEB-TLE-UNKNOWN1", 51.6, -172.4, 420),
    ("DEB-TLE-UNKNOWN2", 45.0,  -25.0, 560),
    ("DEB-TLE-UNKNOWN3",  -5.0,  70.0, 610),
    ("DEB-TLE-UNKNOWN4", -30.0, 140.0, 680),
    ("DEB-TLE-UNKNOWN5",  20.0, -60.0, 730),
    ("DEB-TLE-UNKNOWN6", -55.0, -80.0, 550),
    ("DEB-TLE-UNKNOWN7",  10.0, 175.0, 490),
    ("DEB-TLE-UNKNOWN8", -40.0,  30.0, 620),
    ("DEB-TLE-UNKNOWN9",  75.0, -50.0, 900),
    ("DEB-TLE-UNKNWN10", -15.0, -130.0,450),
    ("DEB-TLE-UNKNWN11",  55.0,  60.0, 800),
    ("DEB-TLE-UNKNWN12",  -60.0, 100.0,700),
]

for name, lat, lon, alt in global_debris:
    x, y, z, vx, vy, vz = eci_circular(lat, lon, alt)
    dvx = random.uniform(-0.03, 0.03)
    dvy = random.uniform(-0.03, 0.03)
    dvz = random.uniform(-0.01, 0.01)
    objects.append({
        "id": name,
        "type": "DEBRIS",
        "r": {"x": round(x,3), "y": round(y,3), "z": round(z,3)},
        "v": {"x": round(vx+dvx,5), "y": round(vy+dvy,5), "z": round(vz+dvz,5)}
    })

sat_count = sum(1 for o in objects if o['type'] == 'SATELLITE')
deb_count = sum(1 for o in objects if o['type'] == 'DEBRIS')
print(f"Injecting {len(objects)} objects: {sat_count} satellites, {deb_count} debris across global LEO...")

res = requests.post(f"{BASE}/telemetry", json={"timestamp": "2026-03-12T08:00:00.000Z", "objects": objects})
print(f"[/api/telemetry] {res.json()}")

print("\nStepping 10s...")
res = requests.post(f"{BASE}/simulate/step", json={"step_seconds": 10})
step = res.json()
print(f"[/api/simulate/step] CDMs: {step['collisions_detected']} | Time: {step['new_timestamp']}")

res = requests.get(f"{BASE}/visualization/snapshot")
snap = res.json()
print(f"\nSnapshot: {len(snap['data'])} objects | CDMs: {snap['collisions']}")

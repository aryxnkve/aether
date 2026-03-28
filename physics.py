import ctypes
import os
import math
from datetime import datetime
import csv
from typing import List, Tuple

class State(ctypes.Structure):
    _fields_ = [
        ("x", ctypes.c_double),
        ("y", ctypes.c_double),
        ("z", ctypes.c_double),
        ("vx", ctypes.c_double),
        ("vy", ctypes.c_double),
        ("vz", ctypes.c_double)
    ]

class CollisionPair(ctypes.Structure):
    _fields_ = [
        ("sat_idx", ctypes.c_int),
        ("deb_idx", ctypes.c_int)
    ]

lib_path = os.path.join(os.path.dirname(__file__), "orbit_engine.so")
lib = None
if os.path.exists(lib_path):
    lib = ctypes.CDLL(lib_path)
    lib.advance_and_detect.argtypes = [
        ctypes.POINTER(State),
        ctypes.c_int,
        ctypes.c_double,
        ctypes.POINTER(ctypes.c_int),
        ctypes.POINTER(ctypes.c_int)
    ]
    lib.advance_and_detect.restype = None

class GroundStation:
    def __init__(self, sys_id: str, name: str, lat: float, lon: float, alt: float, min_el: float):
        self.sys_id = sys_id
        self.name = name
        self.lat = math.radians(lat)
        self.lon = math.radians(lon)
        self.alt = alt / 1000.0
        self.min_el = math.radians(min_el)

def load_ground_stations(filepath: str) -> List[GroundStation]:
    stations = []
    with open(filepath, 'r') as f:
        reader = csv.reader(f)
        next(reader)
        for row in reader:
            stations.append(GroundStation(row[0], row[1], float(row[2]), float(row[3]), float(row[4]), float(row[5])))
    return stations

def get_gmst(dt: datetime) -> float:
    j2000 = datetime(2000, 1, 1, 12, 0, 0)
    delta_days = (dt - j2000).total_seconds() / 86400.0
    return math.fmod(4.89496121 + 6.30038809898489 * delta_days, 2 * math.pi)

def get_station_eci(station: GroundStation, dt: datetime) -> Tuple[float, float, float]:
    re = 6378.137
    f = 1 / 298.257223563
    e2 = 2 * f - f * f
    n = re / math.sqrt(1 - e2 * math.sin(station.lat) ** 2)
    x_ecef = (n + station.alt) * math.cos(station.lat) * math.cos(station.lon)
    y_ecef = (n + station.alt) * math.cos(station.lat) * math.sin(station.lon)
    z_ecef = (n * (1 - e2) + station.alt) * math.sin(station.lat)
    gmst = get_gmst(dt)
    x_eci = x_ecef * math.cos(gmst) - y_ecef * math.sin(gmst)
    y_eci = x_ecef * math.sin(gmst) + y_ecef * math.cos(gmst)
    z_eci = z_ecef
    return (x_eci, y_eci, z_eci)

def check_los(sat_x: float, sat_y: float, sat_z: float, station: GroundStation, dt: datetime) -> bool:
    gx, gy, gz = get_station_eci(station, dt)
    rx = sat_x - gx
    ry = sat_y - gy
    rz = sat_z - gz
    r_mag = math.sqrt(rx*rx + ry*ry + rz*rz)
    g_mag = math.sqrt(gx*gx + gy*gy + gz*gz)
    dot = rx * gx + ry * gy + rz * gz
    cos_theta = dot / (r_mag * g_mag)
    elevation = math.asin(cos_theta)
    return elevation >= station.min_el

def calculate_mass_used(delta_v: float, current_mass: float) -> float:
    isp = 300.0
    g0 = 9.80665
    return current_mass * (1.0 - math.exp(-abs(delta_v) / (isp * g0)))

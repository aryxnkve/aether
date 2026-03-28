import math
from typing import Tuple

def cross_product(ax: float, ay: float, az: float, bx: float, by: float, bz: float) -> Tuple[float, float, float]:
    return (ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)

def normalize(x: float, y: float, z: float) -> Tuple[float, float, float]:
    mag = math.sqrt(x*x + y*y + z*z)
    if mag == 0:
        return (0.0, 0.0, 0.0)
    return (x/mag, y/mag, z/mag)

def get_transverse_vector(rx: float, ry: float, rz: float, vx: float, vy: float, vz: float) -> Tuple[float, float, float]:
    rR_x, rR_y, rR_z = normalize(rx, ry, rz)
    nx, ny, nz = cross_product(rx, ry, rz, vx, vy, vz)
    nN_x, nN_y, nN_z = normalize(nx, ny, nz)
    return cross_product(nN_x, nN_y, nN_z, rR_x, rR_y, rR_z)

def calculate_evasion_dv(vx: float, vy: float, vz: float, magnitude: float) -> Tuple[float, float, float]:
    mag = math.sqrt(vx*vx + vy*vy + vz*vz)
    return (vx / mag * magnitude, vy / mag * magnitude, vz / mag * magnitude)

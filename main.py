import os
from fastapi import FastAPI, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from typing import Dict, List, Optional
import ctypes
from datetime import datetime, timedelta
import math

from models import TelemetryPayload, StepPayload, ManeuverSchedule, ManeuverBurn
from physics import State, lib, load_ground_stations, CollisionPair, calculate_mass_used, check_los
from optimizer import get_transverse_vector, calculate_evasion_dv
from logger import log_maneuver

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

stations = load_ground_stations("ground_stations.csv")

simulation_time = datetime.utcnow()
satellites: Dict[str, State] = {}
debris: Dict[str, State] = {}
satellite_masses: Dict[str, float] = {}
scheduled_maneuvers: List[dict] = []
cooldowns: Dict[str, datetime] = {}
active_cdms = 0

def iso_to_dt(iso_str: str) -> datetime:
    try:
        return datetime.strptime(iso_str.replace("Z", ""), "%Y-%m-%dT%H:%M:%S.%f")
    except ValueError:
        return datetime.strptime(iso_str.replace("Z", ""), "%Y-%m-%dT%H:%M:%S")

def dt_to_iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

@app.post("/api/telemetry")
async def ingest_telemetry(payload: TelemetryPayload):
    global simulation_time, satellites, debris, active_cdms, satellite_masses
    simulation_time = iso_to_dt(payload.timestamp)
    satellites.clear()
    debris.clear()
    
    for obj in payload.objects:
        s = State(obj.r.x, obj.r.y, obj.r.z, obj.v.x, obj.v.y, obj.v.z)
        if obj.type == "SATELLITE":
            satellites[obj.id] = s
            if obj.id not in satellite_masses:
                satellite_masses[obj.id] = 550.0
        else:
            debris[obj.id] = s
            
    return {"status": "ACK", "processed_count": len(payload.objects), "active_cdm_warnings": active_cdms}

@app.post("/api/maneuver/schedule")
async def schedule_maneuver(payload: ManeuverSchedule):
    global scheduled_maneuvers, satellite_masses, cooldowns
    
    sat_id = payload.satelliteId
    current_mass = satellite_masses.get(sat_id, 550.0)
    has_los = False
    
    if sat_id in satellites:
        sat = satellites[sat_id]
        for station in stations:
            if check_los(sat.x, sat.y, sat.z, station, simulation_time):
                has_los = True
                break
                
    if not has_los:
        return {"status": "REJECTED_LOS", "validation": {"ground_station_los": False, "sufficient_fuel": False, "projected_mass_remaining_kg": current_mass}}

    simul_mass = current_mass
    for burn in payload.maneuver_sequence:
        b_time = iso_to_dt(burn.burnTime)
        if b_time < simulation_time + timedelta(seconds=10):
            return {"status": "REJECTED_LATENCY", "validation": {"ground_station_los": True, "sufficient_fuel": False, "projected_mass_remaining_kg": current_mass}}
            
        if sat_id in cooldowns and b_time < cooldowns[sat_id] + timedelta(seconds=600):
            return {"status": "REJECTED_COOLDOWN", "validation": {"ground_station_los": True, "sufficient_fuel": False, "projected_mass_remaining_kg": current_mass}}
            
        dv_mag = math.sqrt(burn.deltaV_vector.x**2 + burn.deltaV_vector.y**2 + burn.deltaV_vector.z**2)
        if dv_mag > 0.015:
            return {"status": "REJECTED_THRUST_LIMIT", "validation": {"ground_station_los": True, "sufficient_fuel": False, "projected_mass_remaining_kg": current_mass}}
            
        used = calculate_mass_used(dv_mag * 1000.0, simul_mass)
        simul_mass -= used
        cooldowns[sat_id] = b_time
        
        if simul_mass < 500.0:
            return {"status": "REJECTED_FUEL", "validation": {"ground_station_los": True, "sufficient_fuel": False, "projected_mass_remaining_kg": simul_mass}}

    for burn in payload.maneuver_sequence:
        scheduled_maneuvers.append({
            "satelliteId": sat_id,
            "burn": burn,
            "executed": False
        })
        
    return {
        "status": "SCHEDULED",
        "validation": {
            "ground_station_los": True,
            "sufficient_fuel": True,
            "projected_mass_remaining_kg": simul_mass
        }
    }

def apply_burn(sat_id: str, burn: ManeuverBurn):
    global satellites, satellite_masses
    if sat_id in satellites:
        s = satellites[sat_id]
        s.vx += burn.deltaV_vector.x
        s.vy += burn.deltaV_vector.y
        s.vz += burn.deltaV_vector.z
        
        dv_mag = math.sqrt(burn.deltaV_vector.x**2 + burn.deltaV_vector.y**2 + burn.deltaV_vector.z**2)
        used = calculate_mass_used(dv_mag * 1000.0, satellite_masses[sat_id])
        satellite_masses[sat_id] -= used
        
        log_maneuver(sat_id, burn.burn_id, iso_to_dt(burn.burnTime), burn.deltaV_vector.x, burn.deltaV_vector.y, burn.deltaV_vector.z, used, satellite_masses[sat_id])

active_colliding_ids = set()

def execute_physics_step(dt: float):
    global satellites, debris, active_cdms, active_colliding_ids
    if not satellites and not debris:
        return
        
    sat_keys = list(satellites.keys())
    deb_keys = list(debris.keys())
    total_objs = len(sat_keys) + len(deb_keys)
    
    state_arr = (State * total_objs)()
    idx = 0
    for k in sat_keys:
        state_arr[idx] = satellites[k]
        idx += 1
    for k in deb_keys:
        state_arr[idx] = debris[k]
        idx += 1
        
    out_colls = (ctypes.c_int * (total_objs * 2))()
    out_count = ctypes.c_int(total_objs * 2)
    
    lib.advance_and_detect(state_arr, total_objs, dt, out_colls, ctypes.byref(out_count))
    
    idx = 0
    for k in sat_keys:
        satellites[k] = state_arr[idx]
        idx += 1
    for k in deb_keys:
        debris[k] = state_arr[idx]
        idx += 1
        
    active_cdms = out_count.value // 2
    active_colliding_ids.clear()
    
    all_keys = sat_keys + deb_keys
    for i in range(out_count.value):
        active_colliding_ids.add(all_keys[out_colls[i]])

@app.post("/api/simulate/step")
async def step_simulation(payload: StepPayload):
    global simulation_time, scheduled_maneuvers, active_cdms
    
    step_dt = 10.0
    total_time = payload.step_seconds
    current_offset = 0.0
    collisions_detected = 0
    maneuvers_executed = 0
    
    while current_offset < total_time:
        dt = min(step_dt, total_time - current_offset)
        
        for m in scheduled_maneuvers:
            if not m["executed"]:
                b_time = iso_to_dt(m["burn"].burnTime)
                if simulation_time <= b_time < simulation_time + timedelta(seconds=dt):
                    apply_burn(m["satelliteId"], m["burn"])
                    m["executed"] = True
                    maneuvers_executed += 1
        
        if lib:
            execute_physics_step(dt)
            collisions_detected += active_cdms
            
        simulation_time += timedelta(seconds=dt)
        current_offset += dt
        
    scheduled_maneuvers = [m for m in scheduled_maneuvers if not m["executed"]]
        
    return {
        "status": "STEP_COMPLETE",
        "new_timestamp": dt_to_iso(simulation_time),
        "collisions_detected": collisions_detected,
        "maneuvers_executed": maneuvers_executed
    }

@app.get("/api/visualization/snapshot")
async def get_snapshot():
    result = []
    for k, v in satellites.items():
        result.append((k, "SATELLITE", v.x, v.y, v.z, v.vx, v.vy, v.vz))
    for k, v in debris.items():
        result.append((k, "DEBRIS", v.x, v.y, v.z, v.vx, v.vy, v.vz))
    return {"data": result, "collisions": list(active_colliding_ids)}

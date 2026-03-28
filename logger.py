import json
import os
from datetime import datetime

LOG_FILE = "maneuver_log.json"

def log_maneuver(sat_id: str, burn_id: str, timestamp: datetime, dx: float, dy: float, dz: float, mass_used: float, new_mass: float):
    if not os.path.exists(LOG_FILE):
        with open(LOG_FILE, "w") as f:
            json.dump([], f)
    
    with open(LOG_FILE, "r") as f:
        data = json.load(f)
        
    data.append({
        "satelliteId": sat_id,
        "burn_id": burn_id,
        "burnTime": timestamp.isoformat() + "Z",
        "deltaV_vector": {"x": dx, "y": dy, "z": dz},
        "mass_expended_kg": mass_used,
        "new_mass_kg": new_mass
    })
    
    with open(LOG_FILE, "w") as f:
        json.dump(data, f, indent=4)

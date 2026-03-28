from pydantic import BaseModel
from typing import List, Optional

class Vector3D(BaseModel):
    x: float
    y: float
    z: float

class ObjectData(BaseModel):
    id: str
    type: str
    r: Vector3D
    v: Vector3D

class TelemetryPayload(BaseModel):
    timestamp: str
    objects: List[ObjectData]

class ManeuverBurn(BaseModel):
    burn_id: str
    burnTime: str
    deltaV_vector: Vector3D

class ManeuverSchedule(BaseModel):
    satelliteId: str
    maneuver_sequence: List[ManeuverBurn]

class StepPayload(BaseModel):
    step_seconds: float

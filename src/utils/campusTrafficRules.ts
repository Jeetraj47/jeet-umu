import { LightingMode } from '../data/campusData';

export interface CampusTrafficRules {
  /** Whether buses may drive on interior college roads beyond Bus Parking (always false). */
  allowBusesOnInteriorRoads: boolean;
  /** Whether campus shuttle may enter Bus Parking from the highway. */
  allowBusAtParkingShuttle: boolean;
  /** Whether cars and motorbikes are permitted to run inside campus roads. */
  allowCarsAndBikesInsideCampus: boolean;
  /** Whether bicycles (cycles) and walking students are active inside campus. */
  allowCyclesAndWalkers: boolean;
  /** Whether students actively play sports on the Cricket Ground (at night they rest in hostels). */
  allowActiveSportsPlay: boolean;
}

/**
 * Pure traffic & campus activity policy:
 * - Buses are restricted strictly to the Bus Parking yard (never interior college roads).
 * - Inside the college during Day & Dusk: cars, motorbikes, bicycles, and walkers are allowed.
 * - During Night: NO buses or cars/motorbikes run inside the college; ONLY bicycles and walking
 *   students move around campus, and playing students finish and return to their hostels.
 */
export function getCampusTrafficRules(isNight: boolean): CampusTrafficRules {
  if (isNight) {
    return {
      allowBusesOnInteriorRoads: false,
      allowBusAtParkingShuttle: false,
      allowCarsAndBikesInsideCampus: false,
      allowCyclesAndWalkers: true,
      allowActiveSportsPlay: false,
    };
  }
  return {
    allowBusesOnInteriorRoads: false,
    allowBusAtParkingShuttle: true,
    allowCarsAndBikesInsideCampus: true,
    allowCyclesAndWalkers: true,
    allowActiveSportsPlay: true,
  };
}

export function getCampusTrafficRulesForMode(mode: LightingMode): CampusTrafficRules {
  return getCampusTrafficRules(mode === 'night');
}

export type PlayerLifecyclePhase =
  | 'playing'
  | 'tired'
  | 'returning_to_hostel'
  | 'resting_in_hostel'
  | 'walking_to_ground';

/**
 * Advances a student sports player's realistic human lifecycle:
 * playing -> tired (catching breath, hands on knees) -> returning_to_hostel -> resting_in_hostel -> walking_to_ground.
 * At night, players transition out of play through tired -> returning_to_hostel and remain resting in hostels.
 */
export function nextPlayerPhase(
  current: PlayerLifecyclePhase,
  isNight: boolean
): PlayerLifecyclePhase {
  switch (current) {
    case 'playing':
      return 'tired';
    case 'tired':
      return 'returning_to_hostel';
    case 'returning_to_hostel':
      return 'resting_in_hostel';
    case 'resting_in_hostel':
      return isNight ? 'resting_in_hostel' : 'walking_to_ground';
    case 'walking_to_ground':
      return isNight ? 'returning_to_hostel' : 'playing';
  }
}

export interface RoadVehicleSnapshot {
  id: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  desiredSpeed: number;
  currentSpeed: number;
  halfLength: number;
  active: boolean;
}

/**
 * Enforces orderly campus road rules & strict NO-OVERTAKING discipline:
 * Any car, motorbike, bicycle, or shuttle approaching a slower or stopped vehicle ahead
 * in the same direction & lane corridor smoothly slows to match its speed and holds
 * a safe bumper-to-bumper following distance — never overtaking or passing through.
 */
export function computeNoOvertakeSpeed(
  self: RoadVehicleSnapshot,
  others: readonly RoadVehicleSnapshot[],
  stopGap = 3.2,
  followGap = 14.5,
  corridorHalfWidth = 3.6
): number {
  let allowedSpeed = self.desiredSpeed;

  for (let i = 0; i < others.length; i++) {
    const other = others[i];
    if (!other.active || other.id === self.id) continue;

    // Only enforce following against traffic heading in the same general direction
    const headingDot = self.dirX * other.dirX + self.dirZ * other.dirZ;
    if (headingDot < 0.42) continue;

    const dx = other.x - self.x;
    const dz = other.z - self.z;

    // Forward projection along self heading & perpendicular lateral offset
    const along = dx * self.dirX + dz * self.dirZ;
    if (along <= 0.1) continue;

    const lateral = Math.abs(dx * -self.dirZ + dz * self.dirX);
    if (lateral > corridorHalfWidth) continue;

    const bumperGap = along - self.halfLength - other.halfLength;
    if (bumperGap <= stopGap) {
      return 0;
    }

    if (bumperGap < followGap) {
      const t = (bumperGap - stopGap) / Math.max(0.001, followGap - stopGap);
      // Match lead vehicle speed as gap closes so faster vehicles trail orderly without overtaking
      const leadCap = Math.min(self.desiredSpeed, other.currentSpeed * (0.72 + 0.28 * t));
      const blended = leadCap + (self.desiredSpeed - leadCap) * (t * t);
      if (blended < allowedSpeed) {
        allowedSpeed = blended;
      }
    }
  }

  return Math.max(0, allowedSpeed);
}


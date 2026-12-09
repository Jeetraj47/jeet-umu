import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILDINGS, DEFAULT_CUSTOM_MARKERS, PX_FROM_WX, PY_FROM_WZ, WX, WZ } from '../data/campusData';
import { computeCampusRoute, sampleRouteAtProgress } from './pathfinding';
import { searchCampusDirectory, validateMarkerInput } from './search';
import { getRanchiEnvironment } from './ranchiTime';
import {
  computeNoOvertakeSpeed,
  getCampusTrafficRules,
  nextPlayerPhase,
  RoadVehicleSnapshot,
} from './campusTrafficRules';

test('coordinate conversions round-trip accurately', () => {
  const wx = WX(545);
  const wz = WZ(585);
  assert.ok(Math.abs(PX_FROM_WX(wx) - 545) < 0.0001);
  assert.ok(Math.abs(PY_FROM_WZ(wz) - 585) < 0.0001);
});

test('Dijkstra route connects Main Gate to Central Library along roads', () => {
  const route = computeCampusRoute('gate', 'library');
  assert.ok(route, 'route should be found');
  assert.equal(route.fromId, 'gate');
  assert.equal(route.toId, 'library');
  assert.ok(route.points.length >= 4, 'route should traverse intermediate road nodes');
  assert.ok(route.totalDistanceMeters > 100 && route.totalDistanceMeters < 600);
  assert.ok(route.estimatedMinutes >= 2);
  assert.equal(route.steps[route.steps.length - 1].instruction, 'Arrive at Central Library');
});

test('Dijkstra route connects every building to Dassam Block', () => {
  for (const b of BUILDINGS) {
    if (b.id === 'dassam') continue;
    const route = computeCampusRoute(b.id, 'dassam');
    assert.ok(route, `route from ${b.id} to dassam should exist`);
    assert.ok(route.totalDistanceMeters > 0);
  }
});

test('route connects a custom marker to a building and samples smoothly', () => {
  const marker = DEFAULT_CUSTOM_MARKERS[0];
  const route = computeCampusRoute(marker.id, 'baitarni', DEFAULT_CUSTOM_MARKERS);
  assert.ok(route, 'route from custom marker should resolve');
  const startPos = sampleRouteAtProgress(route.points, 0);
  const midPos = sampleRouteAtProgress(route.points, 0.5);
  const endPos = sampleRouteAtProgress(route.points, 1);
  assert.ok(Math.hypot(startPos.x - route.points[0].x, startPos.z - route.points[0].z) < 0.01);
  assert.ok(Math.hypot(endPos.x - route.points[route.points.length - 1].x, endPos.z - route.points[route.points.length - 1].z) < 0.01);
  assert.ok(Number.isFinite(midPos.x) && Number.isFinite(midPos.z) && Number.isFinite(midPos.yaw));
});

test('classroom and facility search finds room codes and lab names accurately', () => {
  const byCode = searchCampusDirectory('B-102');
  assert.ok(byCode.length > 0);
  assert.equal(byCode[0].kind, 'classroom');
  assert.equal(byCode[0].code, 'B-102');
  assert.equal(byCode[0].buildingId, 'baitarni');

  const byFacility = searchCampusDirectory('Anatomy');
  assert.ok(byFacility.some((r) => r.buildingId === 'amanat' && r.title.includes('Anatomy')));

  const byMarker = searchCampusDirectory('Freshers', DEFAULT_CUSTOM_MARKERS);
  assert.ok(byMarker.some((r) => r.kind === 'marker' && r.title.includes('Freshers')));
});

test('marker input validation blocks invalid names and out-of-bounds coordinates', () => {
  const badTitle = validateMarkerInput({ title: 'A', worldX: 0, worldZ: 0 });
  assert.equal(badTitle.ok, false);

  const badCoord = validateMarkerInput({ title: 'Valid Spot', worldX: 9999, worldZ: 0 });
  assert.equal(badCoord.ok, false);

  const valid = validateMarkerInput({
    title: '  <b>Library Bench</b>  ',
    category: 'study',
    description: 'Shaded bench near steps',
    worldX: 10,
    worldZ: -20,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.title, 'bLibrary Bench/b');
    assert.equal(valid.data.category, 'study');
  }
});

test('Indian time zone (IST) and Ranchi Jharkhand seasons resolve accurately', () => {
  // 06:00 IST on Mar 10 -> Dawn (golden) + Spring
  const springDawn = getRanchiEnvironment(new Date('2026-03-10T00:30:00Z'));
  assert.equal(springDawn.lightingMode, 'golden');
  assert.equal(springDawn.season, 'spring');
  assert.equal(springDawn.istTimeLabel, '06:00 IST');

  // 13:15 IST on May 15 -> Day + Summer
  const summerDay = getRanchiEnvironment(new Date('2026-05-15T07:45:00Z'));
  assert.equal(summerDay.lightingMode, 'day');
  assert.equal(summerDay.season, 'summer');
  assert.equal(summerDay.istTimeLabel, '13:15 IST');

  // 17:45 IST on Aug 02 -> Dusk (golden) + Monsoon
  const monsoonDusk = getRanchiEnvironment(new Date('2026-08-02T12:15:00Z'));
  assert.equal(monsoonDusk.lightingMode, 'golden');
  assert.equal(monsoonDusk.season, 'monsoon');
  assert.equal(monsoonDusk.istTimeLabel, '17:45 IST');

  // 21:30 IST on Dec 15 -> Night + Winter
  const winterNight = getRanchiEnvironment(new Date('2026-12-15T16:00:00Z'));
  assert.equal(winterNight.lightingMode, 'night');
  assert.equal(winterNight.season, 'winter');
  assert.equal(winterNight.istTimeLabel, '21:30 IST');
});

test('campus traffic rules restrict buses to parking and disallow cars/buses inside campus at night', () => {
  const dayRules = getCampusTrafficRules(false);
  assert.equal(dayRules.allowBusesOnInteriorRoads, false);
  assert.equal(dayRules.allowBusAtParkingShuttle, true);
  assert.equal(dayRules.allowCarsAndBikesInsideCampus, true);
  assert.equal(dayRules.allowCyclesAndWalkers, true);

  const nightRules = getCampusTrafficRules(true);
  assert.equal(nightRules.allowBusesOnInteriorRoads, false);
  assert.equal(nightRules.allowBusAtParkingShuttle, false);
  assert.equal(nightRules.allowCarsAndBikesInsideCampus, false);
  assert.equal(nightRules.allowCyclesAndWalkers, true);
  assert.equal(nightRules.allowActiveSportsPlay, false);
});

test('sports player fatigue lifecycle transitions realistically from play to tired to hostel rest', () => {
  assert.equal(nextPlayerPhase('playing', false), 'tired');
  assert.equal(nextPlayerPhase('tired', false), 'returning_to_hostel');
  assert.equal(nextPlayerPhase('returning_to_hostel', false), 'resting_in_hostel');
  assert.equal(nextPlayerPhase('resting_in_hostel', false), 'walking_to_ground');
  assert.equal(nextPlayerPhase('walking_to_ground', false), 'playing');
  // At night, players stay resting inside their hostels
  assert.equal(nextPlayerPhase('resting_in_hostel', true), 'resting_in_hostel');
  assert.equal(nextPlayerPhase('walking_to_ground', true), 'returning_to_hostel');
});

test('no-overtaking traffic rule slows and stops faster cars behind slower cycles in same lane', () => {
  const car: RoadVehicleSnapshot = {
    id: 1,
    x: 0,
    z: 0,
    dirX: 1,
    dirZ: 0,
    desiredSpeed: 11.4,
    currentSpeed: 11.4,
    halfLength: 2.5,
    active: true,
  };
  const cycleAheadClose: RoadVehicleSnapshot = {
    id: 2,
    x: 9.0, // bumper gap = 9 - 2.5 - 1.1 = 5.4m (inside followGap)
    z: 0.4,
    dirX: 1,
    dirZ: 0,
    desiredSpeed: 5.5,
    currentSpeed: 5.5,
    halfLength: 1.1,
    active: true,
  };
  const slowed = computeNoOvertakeSpeed(car, [car, cycleAheadClose]);
  assert.ok(slowed < car.desiredSpeed, 'car must slow down behind slower cycle');
  assert.ok(slowed <= cycleAheadClose.currentSpeed + 1.5, 'car must not overtake slower cycle');

  // Very close vehicle -> complete stop (0 m/s)
  const veryClose: RoadVehicleSnapshot = { ...cycleAheadClose, x: 6.2 }; // gap = 2.6m < stopGap 3.2m
  assert.equal(computeNoOvertakeSpeed(car, [car, veryClose]), 0);

  // Opposite-direction oncoming vehicle in other lane should NOT block travel
  const oncoming: RoadVehicleSnapshot = {
    id: 3,
    x: 8.0,
    z: -2.4,
    dirX: -1,
    dirZ: 0,
    desiredSpeed: 10,
    currentSpeed: 10,
    halfLength: 2.5,
    active: true,
  };
  assert.equal(computeNoOvertakeSpeed(car, [car, oncoming]), car.desiredSpeed);
});


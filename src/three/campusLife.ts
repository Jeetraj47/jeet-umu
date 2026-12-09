import * as THREE from 'three';
import { HIGHWAY_PATH, LightingMode, WX, WZ } from '../data/campusData';
import { MainGateRig } from './buildings';
import { createRadialGlowTexture } from './textures';
import { createRealisticUMUBus } from './umuBus';
import { createRealisticIndianCar, IndianCarModel } from './indianCars';
import {
  computeNoOvertakeSpeed,
  getCampusTrafficRulesForMode,
  nextPlayerPhase,
  PlayerLifecyclePhase,
  RoadVehicleSnapshot,
} from '../utils/campusTrafficRules';

export interface ArticulatedHumanRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
}

interface WalkingStudent {
  rig: ArticulatedHumanRig;
  curve: THREE.CatmullRomCurve3;
  length: number;
  speedMps: number;
  progress: number;
  direction: 1 | -1;
  stridePhase: number;
  yaw: number;
}

type VehicleZone = 'campus' | 'bus_parking' | 'highway';

interface MovingVehicle {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  curve: THREE.CatmullRomCurve3;
  length: number;
  speedMps: number;
  currentSpeed: number;
  halfLength: number;
  progress: number;
  loop: boolean;
  direction: 1 | -1;
  yaw: number;
  laneOffset: number;
  crossesGate: boolean;
  zone: VehicleZone;
}

interface MovingBicycle {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  riderTorso: THREE.Group;
  wheelRadius: number;
  curve: THREE.CatmullRomCurve3;
  length: number;
  speedMps: number;
  currentSpeed: number;
  progress: number;
  direction: 1 | -1;
  pedalPhase: number;
  yaw: number;
  laneOffset: number;
}

interface SportsPlayer {
  rig: ArticulatedHumanRig;
  playPos: THREE.Vector3;
  playYaw: number;
  playRole: 'catchA' | 'catchB' | 'fielder';
  hostelCurve: THREE.CatmullRomCurve3;
  hostelLength: number;
  phase: PlayerLifecyclePhase;
  timer: number;
  progress: number;
  stridePhase: number;
  yaw: number;
  seed: number;
}

type BikePhase = 'ride_in' | 'walk_to_gate' | 'inside_building' | 'walk_to_bike' | 'ride_out';

interface BikeCommuter {
  bikeRoot: THREE.Group;
  bikeChassis: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  seatedRider: THREE.Group;
  walkingRig: ArticulatedHumanRig;
  rideCurve: THREE.CatmullRomCurve3;
  rideLength: number;
  walkCurve: THREE.CatmullRomCurve3;
  walkLength: number;
  parkYaw: number;
  rideSpeedMps: number;
  currentRideSpeed: number;
  walkSpeedMps: number;
  phase: BikePhase;
  progress: number;
  timer: number;
  stridePhase: number;
  yaw: number;
  crossesGate: boolean;
}

type EnjoyRole = 'chat' | 'wave' | 'clap' | 'guitar' | 'cheer' | 'catchA' | 'catchB' | 'workout';

interface EnjoyingPerson {
  rig: ArticulatedHumanRig;
  role: EnjoyRole;
  phase: number;
  baseY: number;
  baseYaw: number;
}

interface FlyingBall {
  mesh: THREE.Mesh;
  a: THREE.Vector3;
  b: THREE.Vector3;
  phase: number;
  arcHeight?: number;
  alwaysActiveDay?: boolean;
}

export interface CampusLifeSystem {
  update: (
    dt: number,
    elapsed: number,
    nightFactor: number,
    lightingMode: LightingMode,
    reducedMotion: boolean
  ) => void;
  dispose: () => void;
}

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function createCampusLifeSystem(
  scene: THREE.Scene,
  anisotropy: number,
  isSoftwareGl: boolean,
  mainGate: MainGateRig
): CampusLifeSystem {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];
  const headlightBeams: THREE.Mesh[] = [];

  const beamTex = createRadialGlowTexture('#FFF4CC', anisotropy);
  textures.push(beamTex);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // ==================== SHARED HUMAN GEOMETRIES & PALETTES ====================
  const headGeo = trackGeo(new THREE.SphereGeometry(0.22, 10, 8));
  const hairGeo = trackGeo(new THREE.SphereGeometry(0.235, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58));
  const helmetGeo = trackGeo(new THREE.SphereGeometry(0.265, 10, 8));
  const visorGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.14));
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.085, 0.12, 8));
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.62, 0.25));
  const pelvisGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.18, 0.24));
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.058, 0.54, 8));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.058, 7, 6));
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.076, 0.44, 8));
  const shinGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.058, 0.42, 8));
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.26));
  const backpackGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.46, 0.19));
  const bagPocketGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.22, 0.08));
  const strapGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.52, 0.28));
  const cupGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.13, 8));
  const notebookGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.04, 0.3));
  const guitarBodyGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.25, 0.11, 10));
  const guitarNeckGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.65, 0.04));

  const skinMats = [0xe8be9e, 0xd8a37f, 0xc38a65, 0xf0ccb0, 0xb47b56].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }))
  );
  const hairMats = [0x1b1918, 0x2c221d, 0x3b2a20, 0x16161a].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }))
  );
  const shirtMats = [
    0x2563eb, 0xdc2626, 0x059669, 0xd97706, 0x7c3aed,
    0x0284c7, 0xe11d48, 0x0f766e, 0xf59e0b, 0x334155,
    0xec4899, 0x4f46e5, 0xf8fafc,
  ].map((c) => trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.74 })));
  const pantsMats = [0x1e293b, 0x334155, 0x1e3a5f, 0x3f3f46, 0x57534e].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 }))
  );
  const shoeMats = [0xf8fafc, 0x18181b, 0x7c2d12, 0x1d4ed8].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }))
  );
  const bagMats = [0x0f172a, 0x991b1b, 0x166534, 0x1e40af, 0x92400e, 0x312e81].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.74 }))
  );
  const bagAccentMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 }));
  const helmetMats = [0x111827, 0xdc2626, 0x0284c7, 0xf8fafc].map((c) =>
    trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.35 }))
  );
  const cupMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.7 }));

  const addDetailedBackpack = (parent: THREE.Group, variantIdx: number) => {
    const bMat = bagMats[variantIdx % bagMats.length];
    const bag = new THREE.Mesh(backpackGeo, bMat);
    bag.position.set(0, 0.41, -0.21);
    bag.castShadow = true;
    parent.add(bag);

    const pocket = new THREE.Mesh(bagPocketGeo, bagAccentMat);
    pocket.position.set(0, 0.32, -0.31);
    parent.add(pocket);

    // Shoulder straps wrapping cleanly over student's shoulders
    [-0.14, 0.14].forEach((sx) => {
      const strap = new THREE.Mesh(strapGeo, bagAccentMat);
      strap.position.set(sx, 0.46, -0.02);
      parent.add(strap);
    });
  };

  const createArticulatedHuman = (
    variantIdx: number,
    options?: {
      withBackpack?: boolean;
      withCup?: boolean;
      withNotebook?: boolean;
      withGuitar?: boolean;
      scale?: number;
    }
  ): ArticulatedHumanRig => {
    const scale = options?.scale ?? 1.48;
    const root = new THREE.Group();
    root.scale.setScalar(scale);

    const skin = skinMats[variantIdx % skinMats.length];
    const hair = hairMats[(variantIdx * 3) % hairMats.length];
    const shirt = shirtMats[(variantIdx * 5) % shirtMats.length];
    const pants = pantsMats[(variantIdx * 2) % pantsMats.length];
    const shoe = shoeMats[(variantIdx * 7) % shoeMats.length];

    const body = new THREE.Group();
    body.position.y = 0.92;
    root.add(body);

    const pelvis = new THREE.Mesh(pelvisGeo, pants);
    pelvis.position.y = 0.02;
    pelvis.castShadow = true;
    body.add(pelvis);

    const torso = new THREE.Mesh(torsoGeo, shirt);
    torso.position.y = 0.4;
    torso.castShadow = true;
    body.add(torso);

    if (options?.withBackpack) {
      addDetailedBackpack(body, variantIdx);
    }

    // Head & Hair
    const head = new THREE.Group();
    head.position.set(0, 0.76, 0);
    body.add(head);

    const neck = new THREE.Mesh(neckGeo, skin);
    neck.position.y = 0.02;
    head.add(neck);

    const skull = new THREE.Mesh(headGeo, skin);
    skull.position.y = 0.22;
    skull.castShadow = true;
    head.add(skull);

    const hairCap = new THREE.Mesh(hairGeo, hair);
    hairCap.position.y = 0.24;
    hairCap.rotation.x = -0.18;
    head.add(hairCap);

    // Arms pivoting at shoulders
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.3, 0.65, 0);
      body.add(shoulder);

      const armMesh = new THREE.Mesh(upperArmGeo, shirt);
      armMesh.position.y = -0.25;
      armMesh.castShadow = true;
      shoulder.add(armMesh);

      const hand = new THREE.Mesh(handGeo, skin);
      hand.position.y = -0.54;
      shoulder.add(hand);
      return shoulder;
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    if (options?.withCup) {
      const cup = new THREE.Mesh(cupGeo, cupMat);
      cup.position.set(0, -0.56, 0.09);
      rightArm.add(cup);
    }
    if (options?.withNotebook) {
      const nb = new THREE.Mesh(notebookGeo, bagMats[(variantIdx + 1) % bagMats.length]);
      nb.position.set(0.06, -0.52, 0.12);
      nb.rotation.z = 0.35;
      leftArm.add(nb);
    }
    if (options?.withGuitar) {
      const gGroup = new THREE.Group();
      gGroup.position.set(0.02, 0.28, 0.2);
      gGroup.rotation.z = -0.42;
      const gBody = new THREE.Mesh(guitarBodyGeo, woodMat);
      gBody.rotation.x = Math.PI / 2;
      gBody.position.set(-0.14, 0, 0);
      const gNeck = new THREE.Mesh(guitarNeckGeo, darkWoodMat);
      gNeck.rotation.z = Math.PI / 2;
      gNeck.position.set(0.28, 0.04, 0);
      gGroup.add(gBody, gNeck);
      body.add(gGroup);
    }

    // Legs pivoting at hips with knee hinge
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, 0.9, 0);
      root.add(hip);

      const thigh = new THREE.Mesh(thighGeo, pants);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.y = -0.44;
      hip.add(knee);

      const shin = new THREE.Mesh(shinGeo, pants);
      shin.position.y = -0.21;
      shin.castShadow = true;
      knee.add(shin);

      const shoeMesh = new THREE.Mesh(shoeGeo, shoe);
      shoeMesh.position.set(0, -0.42, 0.05);
      knee.add(shoeMesh);

      return { hip, knee };
    };

    const left = buildLeg(-1);
    const right = buildLeg(1);

    scene.add(root);
    return {
      root,
      body,
      head,
      leftArm,
      rightArm,
      leftLeg: left.hip,
      rightLeg: right.hip,
      leftKnee: left.knee,
      rightKnee: right.knee,
    };
  };

  const applyWalkingPose = (rig: ArticulatedHumanRig, stridePhase: number, elapsed: number) => {
    const s = Math.sin(stridePhase);
    const c = Math.cos(stridePhase);

    rig.leftLeg.rotation.x = s * 0.56;
    rig.rightLeg.rotation.x = -s * 0.56;
    rig.leftKnee.rotation.x = Math.max(0, -c) * 0.68;
    rig.rightKnee.rotation.x = Math.max(0, c) * 0.68;

    rig.leftArm.rotation.x = -s * 0.54;
    rig.rightArm.rotation.x = s * 0.54;
    rig.leftArm.rotation.z = 0.07;
    rig.rightArm.rotation.z = -0.07;

    rig.body.position.y = 0.92 + Math.abs(c) * 0.055;
    rig.body.rotation.x = 0.06;
    rig.body.rotation.y = -s * 0.09;
    rig.head.rotation.y = Math.sin(elapsed * 0.9 + stridePhase * 0.15) * 0.12;
  };

  // ==================== 1. REALISTIC WALKING STUDENTS ON BOTH ROADSIDE FOOTPATHS (ALL WITH BACKPACKS) ====================
  const walkers: WalkingStudent[] = [];

  // Each route specifies its underlying road width (px) so students walk dead-center on BOTH left & right paved stone footpaths
  const walkerRoutesPx: Array<{ roadWidthPx: number; pts: Array<[number, number]> }> = [
    // Main Campus Boulevard dual footpaths (w = 9 -> sidewalk center ±6.95 px ≈ ±4.52 m)
    { roadWidthPx: 9, pts: [[168, 456], [280, 418], [400, 380], [455, 352]] },
    // Hostel, Open Gym & Central Library dual footpaths (w = 6 -> ±5.45 px ≈ ±3.54 m)
    { roadWidthPx: 6, pts: [[488, 330], [458, 314], [418, 276], [386, 228], [364, 186]] },
    // Nescafe to Dassam Central Spine dual footpaths (w = 7 -> ±5.95 px ≈ ±3.87 m)
    { roadWidthPx: 7, pts: [[504, 346], [520, 368], [528, 430], [546, 495], [588, 520]] },
    // Dassam along Cricket Ground & 3-Floor Workshop to Koel Cafeteria dual footpaths (w = 7)
    { roadWidthPx: 7, pts: [[588, 520], [608, 570], [638, 632], [692, 658]] },
    // Koel Cafeteria & East Shade Lawn to Baitarni & Damodar dual footpaths (w = 5 -> ±4.95 px ≈ ±3.22 m)
    { roadWidthPx: 5, pts: [[692, 658], [744, 678], [800, 660], [834, 618]] },
    // Damodar & shifted Amanat promenade dual footpaths (w = 5)
    { roadWidthPx: 5, pts: [[834, 618], [850, 558], [900, 490], [924, 428]] },
    // Cricket Ground west perimeter path
    { roadWidthPx: 4, pts: [[616, 570], [646, 544], [678, 514]] },
  ];

  const studentsPerRoute = 3;
  let studentCounter = 0;

  walkerRoutesPx.forEach(({ roadWidthPx, pts }, rIdx) => {
    const sidewalkCenterM = (roadWidthPx * 0.5 + 2.45) * 0.65;
    for (let j = 0; j < studentsPerRoute; j++) {
      // Alternate cleanly between left & right paved stone footpaths with slight natural lateral spread
      const sideSign = j % 2 === 0 ? 1 : -1;
      const sideOffset = sideSign * (sidewalkCenterM + (j >= 2 ? 0.35 : -0.25));
      const vecs = pts.map(([px, py], pIdx) => {
        const next = pts[Math.min(pts.length - 1, pIdx + 1)];
        const prev = pts[Math.max(0, pIdx - 1)];
        const dx = next[0] - prev[0];
        const dy = next[1] - prev[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        return new THREE.Vector3(WX(px) + nx * sideOffset, 0.05, WZ(py) + ny * sideOffset);
      });
      const curve = new THREE.CatmullRomCurve3(vecs);
      const length = curve.getLength();
      const rig = createArticulatedHuman(studentCounter, {
        withBackpack: true,
        withNotebook: studentCounter % 3 === 0,
        scale: 1.44 + (studentCounter % 3) * 0.08,
      });

      const startT = ((rIdx * 0.19 + j * 0.34) % 0.92) + 0.04;
      const dir: 1 | -1 = j % 2 === 0 ? 1 : -1;
      const p0 = curve.getPointAt(startT);
      const tan = curve.getTangentAt(startT).multiplyScalar(dir);
      const yaw = Math.atan2(tan.x, tan.z);
      rig.root.position.copy(p0);
      rig.root.rotation.y = yaw;

      walkers.push({
        rig,
        curve,
        length,
        speedMps: 2.35 + (studentCounter % 4) * 0.36,
        progress: startT,
        direction: dir,
        stridePhase: studentCounter * 1.7,
        yaw,
      });
      studentCounter++;
    }
  });

  // ==================== 2. REALISTIC MOVING CARS, SHUTTLE & GATE ENTRY/EXIT ====================
  const vehicles: MovingVehicle[] = [];

  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.35, 10));
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.37, 0.36, 0.08));

  const bikeTireGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.16, 12));
  bikeTireGeo.rotateZ(Math.PI / 2);
  const bikeRimGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 10));
  bikeRimGeo.rotateZ(Math.PI / 2);

  const tireMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88 }));
  const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.78 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.65 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.65, metalness: 0.25 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 }));

  const createWheelAssembly = (radiusScale = 1): THREE.Group => {
    const wg = new THREE.Group();
    wg.scale.setScalar(radiusScale);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spokeA = new THREE.Mesh(spokeGeo, rimMat);
    const spokeB = new THREE.Mesh(spokeGeo, rimMat);
    spokeB.rotation.x = Math.PI / 2;
    wg.add(tire, rim, spokeA, spokeB);
    return wg;
  };

  const makeLightMaterials = () => {
    const hl = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfefce8,
        emissive: new THREE.Color(0xfef08a),
        emissiveIntensity: 0.2,
        roughness: 0.18,
      })
    );
    const tl = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x991b1b,
        emissive: new THREE.Color(0xef4444),
        emissiveIntensity: 0.25,
        roughness: 0.22,
      })
    );
    headlightMats.push(hl);
    taillightMats.push(tl);
    return { hl, tl };
  };

  const addHeadlightBeam = (parent: THREE.Group, zFront: number, width: number, length: number) => {
    const geo = trackGeo(new THREE.PlaneGeometry(width, length));
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const beam = new THREE.Mesh(geo, mat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.14, zFront + length * 0.42);
    parent.add(beam);
    headlightBeams.push(beam);
  };

  const assetPool = { geometries, materials, textures };

  const createIndianCarVehicle = (model: IndianCarModel, paintHex?: number) => {
    const built = createRealisticIndianCar(assetPool, anisotropy, model, {
      paintHex,
      scale: 1.0,
    });
    built.headlightMats.forEach((m) => headlightMats.push(m));
    built.taillightMats.forEach((m) => taillightMats.push(m));
    addHeadlightBeam(built.root, built.frontZ, 4.9, 13);
    scene.add(built.root);
    return {
      root: built.root,
      chassis: built.chassis,
      wheels: built.wheels,
      wheelRadius: built.wheelRadius,
    };
  };

  const createCampusShuttle = () => {
    const built = createRealisticUMUBus(assetPool, anisotropy, {
      plateNumber: 'JH 01 AL 1509',
      routeCode: 'E5',
      openDoor: false,
      scale: 1.02,
    });
    built.headlightMats.forEach((m) => headlightMats.push(m));
    built.taillightMats.forEach((m) => taillightMats.push(m));
    addHeadlightBeam(built.root, 4.9, 6.4, 17);
    scene.add(built.root);
    return {
      root: built.root,
      chassis: built.chassis,
      wheels: built.wheels,
      wheelRadius: built.wheelRadius,
    };
  };

  const addMovingVehicle = (
    built: { root: THREE.Group; chassis: THREE.Group; wheels: THREE.Object3D[]; wheelRadius: number },
    roadPointsPx: [number, number][],
    speedMps: number,
    startProgress: number,
    loop: boolean,
    direction: 1 | -1,
    laneOffset: number,
    crossesGate: boolean,
    zone: VehicleZone
  ) => {
    const curve = new THREE.CatmullRomCurve3(
      roadPointsPx.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py)))
    );
    const length = curve.getLength();
    const p0 = curve.getPointAt(startProgress);
    const tan = curve.getTangentAt(startProgress).multiplyScalar(direction);
    const yaw = Math.atan2(tan.x, tan.z);
    built.root.position.copy(p0);
    built.root.rotation.y = yaw;
    vehicles.push({
      ...built,
      curve,
      length,
      speedMps,
      currentSpeed: speedMps,
      halfLength: zone === 'bus_parking' ? 5.6 : 2.6,
      progress: startProgress,
      loop,
      direction,
      yaw,
      laneOffset,
      crossesGate,
      zone,
    });
  };

  // 1) Authentic UMU Tata Starbus Shuttle: ONLY enters from Highway -> Main Gate -> Bus Parking bay (NEVER drives on interior college roads!)
  const busParkingOnlyRoute: [number, number][] = [
    [28, 340],
    [88, 445],
    [108, 488],
    [134, 474],
    [152, 465], // Main Gate portal center
    [172, 446],
    [194, 424],
    [232, 400], // Bus Parking apron bay only!
  ];
  addMovingVehicle(createCampusShuttle(), busParkingOnlyRoute, 9.2, 0.72, false, -1, 0.8, true, 'bus_parking');

  // 2) Black Mahindra Thar entering Main Gate -> Boulevard -> Hostel Road (Day/Dusk only; off-road at night)
  const tharCampusRoute: [number, number][] = [
    [198, 660],
    [131, 555],
    [108, 488],
    [134, 474],
    [152, 465], // Main Gate portal center
    [174, 454],
    [280, 418],
    [400, 380],
    [455, 352],
    [497, 336],
    [458, 314],
    [418, 276],
    [386, 228],
  ];
  addMovingVehicle(createIndianCarVehicle('thar', 0x15171c), tharCampusRoute, 11.0, 0.54, false, -1, 1.25, true, 'campus');

  // 3) Abyss Black Hyundai i20 N Line (red accents) entering Main Gate -> Boulevard -> Dassam Plaza (Day/Dusk only)
  const i20CampusRoute: [number, number][] = [
    [-34, 235],
    [28, 340],
    [88, 445],
    [108, 488],
    [134, 474],
    [152, 465], // Main Gate portal center
    [174, 454],
    [280, 418],
    [400, 380],
    [455, 352],
    [497, 336],
    [520, 368],
    [528, 430],
    [546, 495],
  ];
  addMovingVehicle(createIndianCarVehicle('i20', 0x181a20), i20CampusRoute, 11.4, 0.74, false, 1, 1.2, true, 'campus');

  // 4) Black Mahindra Scorpio-N cruising East Academic Promenade (Day/Dusk only)
  addMovingVehicle(
    createIndianCarVehicle('scorpio', 0x161920),
    [
      [497, 336], [520, 368], [528, 430], [546, 495], [588, 520],
      [608, 570], [638, 632], [692, 658], [744, 678], [800, 660], [834, 618], [850, 558], [900, 490],
    ],
    10.4,
    0.72,
    false,
    -1,
    1.2,
    false,
    'campus'
  );

  // 5) Outside Ranchi–Purulia Highway Traffic (outside campus walls: Scorpio-N, i20 N Line, Thar, Creta)
  addMovingVehicle(createIndianCarVehicle('scorpio', 0x161920), HIGHWAY_PATH, 21.0, 0.18, true, 1, 2.4, false, 'highway');
  addMovingVehicle(createIndianCarVehicle('i20', 0x181a20), HIGHWAY_PATH, 19.5, 0.64, true, 1, 2.4, false, 'highway');
  addMovingVehicle(createIndianCarVehicle('creta', 0xf1f5f9), HIGHWAY_PATH, 22.0, 0.82, true, -1, 2.4, false, 'highway');
  if (!isSoftwareGl) {
    addMovingVehicle(createIndianCarVehicle('thar', 0x991b1b), HIGHWAY_PATH, 18.8, 0.35, true, -1, 2.4, false, 'highway');
  }

  // ==================== 2B. STUDENT BICYCLES (CYCLES — ALLOWED INSIDE CAMPUS DAY & NIGHT!) ====================
  const cyclists: MovingBicycle[] = [];

  const cycleWheelGeo = trackGeo(new THREE.TorusGeometry(0.36, 0.045, 7, 16));
  cycleWheelGeo.rotateY(Math.PI / 2);
  const cycleSpokeGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.66, 0.03));

  const createRealisticBicycle = (frameHex: number, riderVariantIdx: number) => {
    const root = new THREE.Group();
    const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: frameHex, roughness: 0.3, metalness: 0.55 }));
    const { hl, tl } = makeLightMaterials();

    const wheelRadius = 0.36;
    const wheels: THREE.Object3D[] = [];
    for (const wz of [0.62, -0.62]) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(cycleWheelGeo, tireMat);
      const spA = new THREE.Mesh(cycleSpokeGeo, chromeMat);
      const spB = new THREE.Mesh(cycleSpokeGeo, chromeMat);
      spB.rotation.x = Math.PI / 2;
      wg.add(tire, spA, spB);
      wg.position.set(0, wheelRadius, wz);
      root.add(wg);
      wheels.push(wg);
    }

    // Classic diamond bicycle tubular steel frame
    const topTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6)), frameMat);
    topTube.rotation.x = Math.PI / 2;
    topTube.position.set(0, 0.86, 0.06);
    root.add(topTube);

    const downTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 6)), frameMat);
    downTube.rotation.x = 0.85;
    downTube.position.set(0, 0.62, 0.14);
    root.add(downTube);

    const seatTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.68, 6)), frameMat);
    seatTube.rotation.x = -0.22;
    seatTube.position.set(0, 0.68, -0.22);
    root.add(seatTube);

    const rearStay = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6)), frameMat);
    rearStay.rotation.x = 0.65;
    rearStay.position.set(0, 0.62, -0.44);
    root.add(rearStay);

    // Front fork + handlebars + bright front LED bicycle lamp
    const fork = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6)), frameMat);
    fork.rotation.x = -0.26;
    fork.position.set(0, 0.68, 0.52);
    root.add(fork);

    const handlebar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6)), trimMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.04, 0.44);
    root.add(handlebar);

    const saddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.07, 0.28)), trimMat);
    saddle.position.set(0, 1.02, -0.26);
    root.add(saddle);

    const frontLamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.07, 8, 6)), hl);
    frontLamp.position.set(0, 0.96, 0.56);
    root.add(frontLamp);
    addHeadlightBeam(root, 0.56, 2.2, 6.2);

    const rearReflector = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.06)), tl);
    rearReflector.position.set(0, 0.78, -0.68);
    root.add(rearReflector);

    // Seated Student Cyclist with Backpack & Articulated Pedaling Legs
    const rider = new THREE.Group();
    rider.scale.setScalar(1.36);
    rider.position.set(0, 0.98, -0.22);
    root.add(rider);

    const skin = skinMats[riderVariantIdx % skinMats.length];
    const hair = hairMats[(riderVariantIdx * 3) % hairMats.length];
    const shirt = shirtMats[(riderVariantIdx * 5) % shirtMats.length];
    const pants = pantsMats[(riderVariantIdx * 2) % pantsMats.length];

    const riderTorso = new THREE.Group();
    riderTorso.rotation.x = 0.34;
    rider.add(riderTorso);

    const chest = new THREE.Mesh(torsoGeo, shirt);
    chest.position.y = 0.34;
    chest.castShadow = true;
    riderTorso.add(chest);
    addDetailedBackpack(riderTorso, riderVariantIdx);

    const head = new THREE.Mesh(headGeo, skin);
    head.position.set(0, 0.82, 0.04);
    riderTorso.add(head);
    const hairCap = new THREE.Mesh(hairGeo, hair);
    hairCap.position.set(0, 0.84, 0.03);
    riderTorso.add(hairCap);

    // Arms reaching forward to handlebars
    [-1, 1].forEach((s) => {
      const arm = new THREE.Mesh(upperArmGeo, shirt);
      arm.position.set(s * 0.24, 0.44, 0.24);
      arm.rotation.x = -1.18;
      riderTorso.add(arm);
    });

    // Articulated pedaling legs
    const buildPedalLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.14, 0.02, 0.04);
      rider.add(hip);
      const thigh = new THREE.Mesh(thighGeo, pants);
      thigh.position.y = -0.2;
      hip.add(thigh);
      const shin = new THREE.Mesh(shinGeo, pants);
      shin.position.set(0, -0.52, -0.04);
      hip.add(shin);
      return hip;
    };

    const leftLeg = buildPedalLeg(-1);
    const rightLeg = buildPedalLeg(1);

    scene.add(root);
    return { root, wheels, leftLeg, rightLeg, riderTorso, wheelRadius };
  };

  const addCampusBicycle = (
    frameHex: number,
    variantIdx: number,
    ptsPx: [number, number][],
    speedMps: number,
    startProgress: number,
    direction: 1 | -1,
    laneOffset: number
  ) => {
    const built = createRealisticBicycle(frameHex, variantIdx);
    const curve = new THREE.CatmullRomCurve3(ptsPx.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py))));
    const length = curve.getLength();
    const p0 = curve.getPointAt(startProgress);
    const tan = curve.getTangentAt(startProgress).multiplyScalar(direction);
    const yaw = Math.atan2(tan.x, tan.z);
    built.root.position.copy(p0);
    built.root.rotation.y = yaw;
    cyclists.push({
      ...built,
      curve,
      length,
      speedMps,
      currentSpeed: speedMps,
      progress: startProgress,
      direction,
      pedalPhase: variantIdx * 1.5,
      yaw,
      laneOffset,
    });
  };

  // 4 Campus Student Bicycles riding cleanly inside campus (active in Day, Dusk, AND Night!)
  addCampusBicycle(0x0284c7, 3, [[185, 450], [280, 418], [400, 380], [455, 352], [497, 336], [458, 314], [418, 276], [386, 228]], 6.2, 0.22, 1, 1.5);
  addCampusBicycle(0xdc2626, 7, [[497, 336], [520, 368], [528, 430], [546, 495], [588, 520], [608, 570], [638, 632], [692, 658]], 5.8, 0.64, -1, 1.45);
  addCampusBicycle(0x059669, 12, [[692, 658], [744, 678], [800, 660], [834, 618], [850, 558], [900, 490]], 5.6, 0.35, 1, 1.4);
  addCampusBicycle(0xf59e0b, 19, [[364, 186], [386, 228], [418, 276], [458, 314], [497, 336], [455, 352], [400, 380], [280, 418]], 6.0, 0.78, -1, 1.45);

  // ==================== 3. STUDENT MOTORBIKES (RIDE -> PARK -> DISMOUNT -> WALK TO BUILDING GATE) ====================
  const bikeCommuters: BikeCommuter[] = [];

  const createRealisticMotorbike = (paintHex: number, riderVariantIdx: number) => {
    const bikeRoot = new THREE.Group();
    const bikeChassis = new THREE.Group();
    bikeRoot.add(bikeChassis);

    const paintMat = trackMat(
      new THREE.MeshStandardMaterial({ color: paintHex, roughness: 0.24, metalness: 0.45 })
    );
    const { hl, tl } = makeLightMaterials();

    // Two spoked wheels
    const wheelRadius = 0.36;
    const wheels: THREE.Object3D[] = [];
    for (const wz of [0.82, -0.82]) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(bikeTireGeo, tireMat);
      const rim = new THREE.Mesh(bikeRimGeo, chromeMat);
      const sp = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.52, 0.05)), chromeMat);
      wg.add(tire, rim, sp);
      wg.position.set(0, wheelRadius, wz);
      bikeChassis.add(wg);
      wheels.push(wg);
    }

    // Engine & lower frame
    const engine = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.68)), trimMat);
    engine.position.set(0, 0.48, -0.04);
    engine.castShadow = true;
    bikeChassis.add(engine);

    // Chrome exhaust pipe
    const exhaust = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 8)), chromeMat);
    exhaust.rotation.x = Math.PI / 2 - 0.14;
    exhaust.position.set(0.26, 0.38, -0.56);
    bikeChassis.add(exhaust);

    // Sculpted fuel tank & body fairing
    const tank = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.72)), paintMat);
    tank.position.set(0, 0.88, 0.24);
    tank.castShadow = true;
    bikeChassis.add(tank);

    // Stepped rider seat & tail cowl
    const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.16, 0.88)), trimMat);
    seat.position.set(0, 0.84, -0.46);
    bikeChassis.add(seat);

    const tailCowl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.16, 0.32)), paintMat);
    tailCowl.position.set(0, 0.86, -0.92);
    bikeChassis.add(tailCowl);

    // Front forks & wide handlebars
    [-0.14, 0.14].forEach((fx) => {
      const fork = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 6)), chromeMat);
      fork.position.set(fx, 0.76, 0.68);
      fork.rotation.x = -0.32;
      bikeChassis.add(fork);
    });
    const handlebar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 8)), trimMat);
    handlebar.rotation.z = Math.PI / 2;
    handlebar.position.set(0, 1.16, 0.56);
    bikeChassis.add(handlebar);

    // Headlight & taillight
    const hMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.2, 0.16)), hl);
    hMesh.position.set(0, 0.98, 0.86);
    bikeChassis.add(hMesh);
    const tMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.12, 0.08)), tl);
    tMesh.position.set(0, 0.86, -1.08);
    bikeChassis.add(tMesh);

    // Kickstand strut
    const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6)), trimMat);
    stand.position.set(-0.22, 0.2, -0.1);
    stand.rotation.z = 0.35;
    bikeChassis.add(stand);

    // Seated Student Rider with Helmet & Backpack
    const seatedRider = new THREE.Group();
    seatedRider.scale.setScalar(1.36);
    seatedRider.position.set(0, 0.84, -0.22);
    bikeChassis.add(seatedRider);

    const shirt = shirtMats[(riderVariantIdx * 5) % shirtMats.length];
    const pants = pantsMats[(riderVariantIdx * 2) % pantsMats.length];
    const helmet = helmetMats[riderVariantIdx % helmetMats.length];

    const riderTorso = new THREE.Group();
    riderTorso.rotation.x = 0.24; // Slight sporty forward lean
    seatedRider.add(riderTorso);

    const rChest = new THREE.Mesh(torsoGeo, shirt);
    rChest.position.y = 0.34;
    rChest.castShadow = true;
    riderTorso.add(rChest);

    // Student backpack on rider's back
    addDetailedBackpack(riderTorso, riderVariantIdx);

    // Helmeted head with dark visor
    const rHelmet = new THREE.Mesh(helmetGeo, helmet);
    rHelmet.position.set(0, 0.86, 0.04);
    rHelmet.castShadow = true;
    riderTorso.add(rHelmet);

    const rVisor = new THREE.Mesh(visorGeo, glassMat);
    rVisor.position.set(0, 0.85, 0.24);
    riderTorso.add(rVisor);

    // Arms reaching forward to handlebars
    [-1, 1].forEach((s) => {
      const arm = new THREE.Mesh(upperArmGeo, shirt);
      arm.position.set(s * 0.25, 0.42, 0.25);
      arm.rotation.x = -1.15;
      riderTorso.add(arm);

      // Bent legs straddling motorbike
      const leg = new THREE.Mesh(thighGeo, pants);
      leg.position.set(s * 0.22, -0.14, 0.14);
      leg.rotation.x = -0.65;
      seatedRider.add(leg);
    });

    scene.add(bikeRoot);
    return { bikeRoot, bikeChassis, wheels, wheelRadius, seatedRider };
  };

  const addBikeCommuter = (config: {
    paintHex: number;
    variantIdx: number;
    ridePtsPx: [number, number][];
    walkPtsPx: [number, number][];
    rideSpeedMps: number;
    initialPhase: BikePhase;
    initialProgress: number;
    crossesGate: boolean;
  }) => {
    const built = createRealisticMotorbike(config.paintHex, config.variantIdx);
    const rideCurve = new THREE.CatmullRomCurve3(
      config.ridePtsPx.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py)))
    );
    const walkCurve = new THREE.CatmullRomCurve3(
      config.walkPtsPx.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py)))
    );
    const rideLength = rideCurve.getLength();
    const walkLength = walkCurve.getLength();

    const endTan = rideCurve.getTangentAt(1);
    const parkYaw = Math.atan2(endTan.x, endTan.z);

    // Matching walking student (same outfit & college backpack!) who dismounts from the parked bike
    const walkingRig = createArticulatedHuman(config.variantIdx, {
      withBackpack: true,
      withNotebook: config.variantIdx % 2 === 0,
      scale: 1.48,
    });

    const commuter: BikeCommuter = {
      ...built,
      walkingRig,
      rideCurve,
      rideLength,
      walkCurve,
      walkLength,
      parkYaw,
      rideSpeedMps: config.rideSpeedMps,
      currentRideSpeed: config.rideSpeedMps,
      walkSpeedMps: 2.8,
      phase: config.initialPhase,
      progress: config.initialProgress,
      timer: 0,
      stridePhase: config.variantIdx * 1.3,
      yaw: parkYaw,
      crossesGate: config.crossesGate,
    };

    // Place immediately at initial phase so first frame is clean
    const parkPt = rideCurve.getPointAt(1);
    if (config.initialPhase === 'ride_in' || config.initialPhase === 'ride_out') {
      const p = rideCurve.getPointAt(config.initialProgress);
      const tan = rideCurve.getTangentAt(config.initialProgress).multiplyScalar(config.initialPhase === 'ride_in' ? 1 : -1);
      commuter.yaw = Math.atan2(tan.x, tan.z);
      commuter.bikeRoot.position.copy(p);
      commuter.bikeRoot.rotation.y = commuter.yaw;
      commuter.seatedRider.visible = true;
      commuter.walkingRig.root.visible = false;
    } else {
      commuter.bikeRoot.position.copy(parkPt);
      commuter.bikeRoot.rotation.y = parkYaw;
      commuter.bikeChassis.rotation.z = 0.14;
      commuter.seatedRider.visible = false;
      const wp = walkCurve.getPointAt(config.initialProgress);
      const wt = walkCurve.getTangentAt(config.initialProgress);
      commuter.walkingRig.root.position.copy(wp);
      commuter.walkingRig.root.rotation.y = Math.atan2(wt.x, wt.z);
      commuter.walkingRig.root.visible = config.initialPhase !== 'inside_building';
    }

    bikeCommuters.push(commuter);
  };

  // Bike Commuter 1: Enters from shifted Highway -> Main Gate -> Parks in Central Parking -> Walks to shifted Dassam Gate!
  addBikeCommuter({
    paintHex: 0xdc2626,
    variantIdx: 11,
    ridePtsPx: [
      [88, 445],
      [108, 488],
      [134, 474],
      [152, 465], // Main Gate
      [174, 454],
      [280, 418],
      [400, 380],
      [452, 396],
      [472, 408], // Open bay in Central Parking
    ],
    walkPtsPx: [
      [476, 408],
      [506, 402],
      [524, 434],
      [540, 498],
      [534, 542], // Shifted Dassam Block Nescafe-facing entrance gate!
    ],
    rideSpeedMps: 11.8,
    initialPhase: 'ride_in',
    initialProgress: 0.24,
    crossesGate: true,
  });

  // Bike Commuter 2: Rides along Boulevard -> Parks at Central Parking Bay 2 -> Walks into Central Library Portico!
  addBikeCommuter({
    paintHex: 0x0284c7,
    variantIdx: 14,
    ridePtsPx: [
      [174, 454],
      [280, 418],
      [400, 380],
      [460, 398],
      [482, 408], // Open bay 2 in Central Parking
    ],
    walkPtsPx: [
      [485, 405],
      [496, 368],
      [496, 336],
      [458, 314],
      [418, 276],
      [420, 248], // Central Library entrance portico!
    ],
    rideSpeedMps: 11.0,
    initialPhase: 'walk_to_gate',
    initialProgress: 0.28,
    crossesGate: false,
  });

  // Bike Commuter 3: Rides Central Spine -> Parks beside shifted Dassam North Plaza -> Walks straight into Dassam Gate!
  addBikeCommuter({
    paintHex: 0x0f766e,
    variantIdx: 18,
    ridePtsPx: [
      [400, 380],
      [497, 336],
      [520, 368],
      [528, 430],
      [546, 495],
      [570, 522], // Dassam forecourt bike bay
    ],
    walkPtsPx: [
      [564, 526],
      [548, 534],
      [532, 546], // Shifted Dassam Block entrance doors!
    ],
    rideSpeedMps: 10.6,
    initialPhase: 'ride_in',
    initialProgress: 0.65,
    crossesGate: false,
  });

  // ==================== 4. LIVELY GROUPS OF PEOPLE ENJOYING CAMPUS ====================
  const enjoyers: EnjoyingPerson[] = [];
  const flyingBalls: FlyingBall[] = [];

  const spawnSocialCircle = (
    centerPx: number,
    centerPy: number,
    radiusM: number,
    members: Array<{ role: EnjoyRole; angle: number; withCup?: boolean; withGuitar?: boolean; withNotebook?: boolean }>,
    seedOffset: number
  ) => {
    const cx = WX(centerPx);
    const cz = WZ(centerPy);
    members.forEach((m, idx) => {
      const px = cx + Math.cos(m.angle) * radiusM;
      const pz = cz + Math.sin(m.angle) * radiusM;
      const rig = createArticulatedHuman(seedOffset + idx, {
        withCup: m.withCup,
        withGuitar: m.withGuitar,
        withNotebook: m.withNotebook,
        withBackpack: idx % 2 === 0 && !m.withGuitar,
        scale: 1.48 + (idx % 2) * 0.07,
      });
      const baseYaw = Math.atan2(cx - px, cz - pz);
      rig.root.position.set(px, 0, pz);
      rig.root.rotation.y = baseYaw;
      enjoyers.push({
        rig,
        role: m.role,
        phase: seedOffset * 0.9 + idx * 1.4,
        baseY: 0,
        baseYaw,
      });
    });
  };

  // Group 1: Nescafe Kiosk Right-Side Coffee & Hangout Circle (right in front of rotated Nescafe counter!)
  spawnSocialCircle(
    501,
    364,
    2.2,
    [
      { role: 'chat', angle: 0.2, withCup: true },
      { role: 'wave', angle: 1.85, withCup: true },
      { role: 'clap', angle: 3.4 },
      { role: 'chat', angle: 4.9, withCup: true },
    ],
    2
  );

  // Group 1B: Students celebrating & taking selfies right in front of shifted-forward & left "I ❤️ UMU"!
  spawnSocialCircle(
    514,
    344,
    2.1,
    [
      { role: 'wave', angle: 0.6 },
      { role: 'cheer', angle: 2.6 },
      { role: 'chat', angle: 4.5, withCup: true },
    ],
    6
  );

  // Group 1C: Students exercising & stretching in the Open Gym straight across from Gomti Hostel!
  spawnSocialCircle(
    432,
    324,
    3.6,
    [
      { role: 'workout', angle: 0.4 },
      { role: 'workout', angle: 2.5 },
      { role: 'workout', angle: 4.6 },
    ],
    44
  );

  // Group 2: Koel Cafeteria Acoustic Music & Jam Session
  spawnSocialCircle(
    678,
    676,
    2.8,
    [
      { role: 'guitar', angle: 0.4, withGuitar: true },
      { role: 'clap', angle: 2.0 },
      { role: 'cheer', angle: 3.5 },
      { role: 'clap', angle: 5.0, withCup: true },
    ],
    9
  );

  // Group 2B: Students relaxing & chatting under the shade trees at the East Green Lawn beside Koel Cafeteria
  spawnSocialCircle(
    748,
    713,
    2.6,
    [
      { role: 'chat', angle: 0.4, withCup: true },
      { role: 'wave', angle: 2.5, withNotebook: true },
      { role: 'chat', angle: 4.4 },
    ],
    27
  );

  // Group 3: Shifted Dassam Block Nescafe-Facing Entrance Plaza Hangout
  spawnSocialCircle(
    546,
    536,
    2.7,
    [
      { role: 'chat', angle: 0.5, withNotebook: true },
      { role: 'wave', angle: 2.1 },
      { role: 'chat', angle: 3.7 },
      { role: 'clap', angle: 5.2, withNotebook: true },
    ],
    15
  );

  // Group 4: Central Library Colonnade Study & Conversation Circle
  spawnSocialCircle(
    426,
    252,
    2.4,
    [
      { role: 'chat', angle: 0.3, withNotebook: true },
      { role: 'chat', angle: 2.4, withNotebook: true },
      { role: 'wave', angle: 4.5 },
    ],
    22
  );

  // Group 5: Damodar–Baitarni–Amanat Green Courtyard Lawn Hangout
  spawnSocialCircle(
    838,
    546,
    3.0,
    [
      { role: 'cheer', angle: 0.1 },
      { role: 'clap', angle: 1.7 },
      { role: 'chat', angle: 3.2 },
      { role: 'wave', angle: 4.8 },
    ],
    28
  );

  // Group 5B: Active Campus Students on the New Outdoor Basketball, Volleyball & Badminton Courts
  spawnSocialCircle(
    626,
    482,
    4.6,
    [
      { role: 'workout', angle: 0.5 },
      { role: 'cheer', angle: 2.3 },
      { role: 'workout', angle: 4.1 },
    ],
    48
  );
  {
    // Animated Volleyball rally across the center net (North <-> South of Volleyball Court at 592, 477, yaw 0.22)
    const vbA = new THREE.Vector3(WX(590.5), 0.22, WZ(470.2));
    const vbB = new THREE.Vector3(WX(593.5), 0.22, WZ(483.8));
    const vbBallGeo = trackGeo(new THREE.SphereGeometry(0.24, 10, 8));
    const vbBallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 }));
    const vbBall = new THREE.Mesh(vbBallGeo, vbBallMat);
    vbBall.castShadow = true;
    scene.add(vbBall);
    flyingBalls.push({
      mesh: vbBall,
      a: vbA.clone().setY(2.15),
      b: vbB.clone().setY(2.15),
      phase: 0.65,
      arcHeight: 3.1,
      alwaysActiveDay: true,
    });
    spawnSocialCircle(
      590.5,
      470.2,
      1.4,
      [{ role: 'cheer', angle: 0.22 }],
      52
    );
    spawnSocialCircle(
      593.5,
      483.8,
      1.4,
      [{ role: 'cheer', angle: Math.PI + 0.22 }],
      53
    );

    // Animated Badminton shuttlecock rally across the vertical court center net (North <-> South of Badminton Court at 624, 519, yaw -0.06)
    const bdA = new THREE.Vector3(WX(624.4), 0.22, WZ(512.1));
    const bdB = new THREE.Vector3(WX(623.6), 0.22, WZ(525.9));
    const shuttleGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.26, 8));
    const shuttleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    const shuttleMesh = new THREE.Mesh(shuttleGeo, shuttleMat);
    scene.add(shuttleMesh);
    flyingBalls.push({
      mesh: shuttleMesh,
      a: bdA.clone().setY(1.85),
      b: bdB.clone().setY(1.85),
      phase: 1.35,
      arcHeight: 2.1,
      alwaysActiveDay: true,
    });
    spawnSocialCircle(
      624.4,
      512.1,
      1.1,
      [{ role: 'workout', angle: -0.06 }],
      55
    );
    spawnSocialCircle(
      623.6,
      525.9,
      1.1,
      [{ role: 'workout', angle: Math.PI - 0.06 }],
      56
    );
  }

  // Group 6: Lifelike Cricket Ground Players Who Play -> Get Visibly Tired -> Walk Back to Gomti & Hundru Hostels!
  const sportsPlayers: SportsPlayer[] = [];
  {
    const aPos = new THREE.Vector3(WX(706), 0, WZ(566));
    const bPos = new THREE.Vector3(WX(742), 0, WZ(586));
    const yawA = Math.atan2(bPos.x - aPos.x, bPos.z - aPos.z);
    const yawB = Math.atan2(aPos.x - bPos.x, aPos.z - bPos.z);

    const ballGeo = trackGeo(new THREE.SphereGeometry(0.32, 10, 8));
    const ballMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    scene.add(ballMesh);
    flyingBalls.push({
      mesh: ballMesh,
      a: aPos.clone().setY(2.2),
      b: bPos.clone().setY(2.2),
      phase: 0,
    });

    const gomtiReturnPts: [number, number][] = [
      [646, 574], [608, 570], [588, 520], [546, 495], [528, 430], [520, 368], [497, 336], [472, 298],
    ];
    const hundruReturnPts: [number, number][] = [
      [646, 574], [608, 570], [588, 520], [546, 495], [528, 430], [520, 368], [497, 336], [458, 314], [418, 276], [386, 228], [364, 170],
    ];

    const playerSpecs: Array<{
      variant: number;
      playPx: [number, number];
      playYaw: number;
      playRole: 'catchA' | 'catchB' | 'fielder';
      hostelPts: [number, number][];
      initialPhase: PlayerLifecyclePhase;
      initialTimer: number;
      initialProgress: number;
    }> = [
      { variant: 35, playPx: [706, 566], playYaw: yawA, playRole: 'catchA', hostelPts: gomtiReturnPts, initialPhase: 'playing', initialTimer: 12, initialProgress: 0 },
      { variant: 36, playPx: [742, 586], playYaw: yawB, playRole: 'catchB', hostelPts: gomtiReturnPts, initialPhase: 'playing', initialTimer: 12, initialProgress: 0 },
      { variant: 40, playPx: [692, 596], playYaw: 0.75, playRole: 'fielder', hostelPts: gomtiReturnPts, initialPhase: 'playing', initialTimer: 10, initialProgress: 0 },
      { variant: 41, playPx: [730, 548], playYaw: 2.6, playRole: 'fielder', hostelPts: hundruReturnPts, initialPhase: 'tired', initialTimer: 4.5, initialProgress: 0 },
      { variant: 42, playPx: [682, 578], playYaw: 1.1, playRole: 'fielder', hostelPts: hundruReturnPts, initialPhase: 'returning_to_hostel', initialTimer: 0, initialProgress: 0.25 },
    ];

    playerSpecs.forEach((spec, idx) => {
      const rig = createArticulatedHuman(spec.variant, { scale: 1.5 });
      const playPos = new THREE.Vector3(WX(spec.playPx[0]), 0, WZ(spec.playPx[1]));
      const curvePts = [playPos.clone(), ...spec.hostelPts.map(([px, py]) => new THREE.Vector3(WX(px), 0, WZ(py)))];
      const hostelCurve = new THREE.CatmullRomCurve3(curvePts);
      const hostelLength = hostelCurve.getLength();

      if (spec.initialPhase === 'returning_to_hostel') {
        const pt = hostelCurve.getPointAt(spec.initialProgress);
        rig.root.position.copy(pt);
      } else {
        rig.root.position.copy(playPos);
      }
      rig.root.rotation.y = spec.playYaw;

      sportsPlayers.push({
        rig,
        playPos,
        playYaw: spec.playYaw,
        playRole: spec.playRole,
        hostelCurve,
        hostelLength,
        phase: spec.initialPhase,
        timer: spec.initialTimer,
        progress: spec.initialProgress,
        stridePhase: idx * 1.3,
        yaw: spec.playYaw,
        seed: idx * 1.7,
      });
    });
  }

  // ==================== ANIMATION UPDATE LOOP (ZERO GC) ====================
  const _pos = new THREE.Vector3();
  const _tan = new THREE.Vector3();
  const _side = new THREE.Vector3();
  const _toGate = new THREE.Vector3();
  const roadSnapshots: RoadVehicleSnapshot[] = [];
  let gateOpenAmount = 0;

  const update = (
    dt: number,
    elapsed: number,
    nightFactor: number,
    lightingMode: LightingMode,
    reducedMotion: boolean
  ) => {
    const hlIntensity = 0.2 + nightFactor * 2.8;
    const tlIntensity = 0.25 + nightFactor * 2.1;
    for (const m of headlightMats) m.emissiveIntensity = hlIntensity;
    for (const m of taillightMats) m.emissiveIntensity = tlIntensity;
    for (const b of headlightBeams) {
      (b.material as THREE.MeshBasicMaterial).opacity = nightFactor * 0.34;
    }

    const isNight = lightingMode === 'night';
    const trafficRules = getCampusTrafficRulesForMode(lightingMode);

    // Always enforce night-time vehicle visibility immediately (even under reducedMotion)
    for (const v of vehicles) {
      const allowed =
        v.zone === 'highway'
          ? true
          : v.zone === 'bus_parking'
          ? trafficRules.allowBusAtParkingShuttle
          : trafficRules.allowCarsAndBikesInsideCampus;
      v.root.visible = allowed;
    }

    if (reducedMotion) {
      if (!trafficRules.allowCarsAndBikesInsideCampus) {
        for (const bc of bikeCommuters) {
          bc.rideCurve.getPointAt(1, _pos);
          bc.bikeRoot.visible = true;
          bc.bikeRoot.position.set(_pos.x, 0, _pos.z);
          bc.bikeRoot.rotation.y = bc.parkYaw;
          bc.bikeChassis.rotation.z = 0.15;
          bc.seatedRider.visible = false;
          bc.walkingRig.root.visible = false;
        }
      }
      return;
    }

    // 1) Realistic Human Walking Animation (Students with Backpacks — Active Day, Dusk & Night!)
    for (const w of walkers) {
      const distStep = w.speedMps * dt;
      w.progress += (distStep / Math.max(1, w.length)) * w.direction;
      if (w.progress >= 0.99) {
        w.progress = 0.99;
        w.direction = -1;
      } else if (w.progress <= 0.01) {
        w.progress = 0.01;
        w.direction = 1;
      }

      w.curve.getPointAt(w.progress, _pos);
      w.curve.getTangentAt(w.progress, _tan).multiplyScalar(w.direction);
      const targetYaw = Math.atan2(_tan.x, _tan.z);
      w.yaw = lerpAngle(w.yaw, targetYaw, Math.min(1, dt * 8));

      w.rig.root.position.set(_pos.x, 0, _pos.z);
      w.rig.root.rotation.y = w.yaw;

      w.stridePhase += distStep * 2.65;
      applyWalkingPose(w.rig, w.stridePhase, elapsed);
    }

    // Pre-allocated zero-GC road actor snapshot table for strict no-overtaking lane rules
    const totalRoadSlots = cyclists.length + vehicles.length + bikeCommuters.length;
    while (roadSnapshots.length < totalRoadSlots) {
      roadSnapshots.push({
        id: roadSnapshots.length,
        x: 0,
        z: 0,
        dirX: 0,
        dirZ: 1,
        desiredSpeed: 0,
        currentSpeed: 0,
        halfLength: 1.2,
        active: false,
      });
    }

    let slotIdx = 0;
    for (let i = 0; i < cyclists.length; i++) {
      const cy = cyclists[i];
      const snap = roadSnapshots[slotIdx++];
      snap.active = trafficRules.allowCyclesAndWalkers;
      snap.x = cy.root.position.x;
      snap.z = cy.root.position.z;
      cy.curve.getTangentAt(cy.progress, _tan).multiplyScalar(cy.direction).normalize();
      snap.dirX = _tan.x;
      snap.dirZ = _tan.z;
      snap.desiredSpeed = cy.speedMps;
      snap.currentSpeed = cy.currentSpeed;
      snap.halfLength = 1.15;
    }
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const snap = roadSnapshots[slotIdx++];
      snap.active = v.root.visible;
      snap.x = v.root.position.x;
      snap.z = v.root.position.z;
      v.curve.getTangentAt(v.progress, _tan).multiplyScalar(v.direction).normalize();
      snap.dirX = _tan.x;
      snap.dirZ = _tan.z;
      snap.desiredSpeed = v.speedMps;
      snap.currentSpeed = v.currentSpeed;
      snap.halfLength = v.halfLength;
    }
    for (let i = 0; i < bikeCommuters.length; i++) {
      const bc = bikeCommuters[i];
      const snap = roadSnapshots[slotIdx++];
      const riding =
        trafficRules.allowCarsAndBikesInsideCampus &&
        (bc.phase === 'ride_in' || bc.phase === 'ride_out');
      snap.active = riding;
      snap.x = bc.bikeRoot.position.x;
      snap.z = bc.bikeRoot.position.z;
      if (riding) {
        bc.rideCurve
          .getTangentAt(bc.progress, _tan)
          .multiplyScalar(bc.phase === 'ride_in' ? 1 : -1)
          .normalize();
        snap.dirX = _tan.x;
        snap.dirZ = _tan.z;
      } else {
        snap.dirX = 0;
        snap.dirZ = 1;
      }
      snap.desiredSpeed = bc.rideSpeedMps;
      snap.currentSpeed = bc.currentRideSpeed;
      snap.halfLength = 1.35;
    }

    // 1B) Student Bicycles (Cycles — Active Inside Campus Day, Dusk & Night! Never overtake ahead vehicles)
    for (let i = 0; i < cyclists.length; i++) {
      const cy = cyclists[i];
      cy.root.visible = trafficRules.allowCyclesAndWalkers;
      if (!cy.root.visible) continue;

      const safeSpeed = computeNoOvertakeSpeed(roadSnapshots[i], roadSnapshots);
      cy.currentSpeed += (safeSpeed - cy.currentSpeed) * Math.min(1, dt * 6);
      const distStep = cy.currentSpeed * dt;
      cy.progress += (distStep / Math.max(1, cy.length)) * cy.direction;
      if (cy.progress >= 0.985) {
        cy.progress = 0.985;
        cy.direction = -1;
      } else if (cy.progress <= 0.015) {
        cy.progress = 0.015;
        cy.direction = 1;
      }

      cy.curve.getPointAt(cy.progress, _pos);
      cy.curve.getTangentAt(cy.progress, _tan).multiplyScalar(cy.direction).normalize();
      _side.set(_tan.z, 0, -_tan.x).multiplyScalar(cy.laneOffset);
      cy.root.position.set(_pos.x + _side.x, 0, _pos.z + _side.z);

      const targetYaw = Math.atan2(_tan.x, _tan.z);
      cy.yaw = lerpAngle(cy.yaw, targetYaw, Math.min(1, dt * 9));
      cy.root.rotation.y = cy.yaw;

      const wheelSpin = distStep / cy.wheelRadius;
      for (const w of cy.wheels) w.rotation.x += wheelSpin;

      // Realistic circular pedaling leg motion & subtle upper-body cadence sway
      cy.pedalPhase += distStep * 2.4;
      cy.leftLeg.rotation.x = -0.55 + Math.sin(cy.pedalPhase) * 0.42;
      cy.rightLeg.rotation.x = -0.55 - Math.sin(cy.pedalPhase) * 0.42;
      cy.riderTorso.rotation.z = Math.sin(cy.pedalPhase) * 0.045;
    }

    // 2) Detect Approaching / Passing Vehicles for Automatic Main Gate Controller
    const gatePos = mainGate.worldPos;
    let vehicleNearGate = false;

    const checkGateApproach = (pos: THREE.Vector3, dir: THREE.Vector3, crossesGate: boolean): number => {
      if (!crossesGate) return 1;
      const dx = gatePos.x - pos.x;
      const dz = gatePos.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 30) {
        vehicleNearGate = true;
      }
      if (dist > 4.5 && dist < 15.5) {
        _toGate.set(dx / dist, 0, dz / dist);
        const approaching = dir.x * _toGate.x + dir.z * _toGate.z > 0.25;
        if (approaching && gateOpenAmount < 0.72) {
          return Math.max(0.04, (gateOpenAmount - 0.22) * 1.4);
        }
      }
      return 1;
    };

    // 3) Realistic Indian Cars & Bus Parking Shuttle (Zero cars/buses inside college at Night! Strict No-Overtaking!)
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const allowed =
        v.zone === 'highway'
          ? true
          : v.zone === 'bus_parking'
          ? trafficRules.allowBusAtParkingShuttle
          : trafficRules.allowCarsAndBikesInsideCampus;

      v.root.visible = allowed;
      if (!allowed) continue;

      v.curve.getTangentAt(v.progress, _tan).multiplyScalar(v.direction).normalize();
      const gateSpeedMult = checkGateApproach(v.root.position, _tan, v.crossesGate);
      const noOvertakeSpeed = computeNoOvertakeSpeed(roadSnapshots[cyclists.length + i], roadSnapshots);
      const targetSpeed = Math.min(v.speedMps * gateSpeedMult, noOvertakeSpeed);
      v.currentSpeed += (targetSpeed - v.currentSpeed) * Math.min(1, dt * 5.5);
      const distStep = v.currentSpeed * dt;
      v.progress += (distStep / Math.max(1, v.length)) * v.direction;

      if (v.loop) {
        if (v.progress > 1) v.progress -= 1;
        if (v.progress < 0) v.progress += 1;
      } else {
        if (v.progress >= 0.985) {
          v.progress = 0.985;
          v.direction = -1;
        } else if (v.progress <= 0.015) {
          v.progress = 0.015;
          v.direction = 1;
        }
      }

      v.curve.getPointAt(v.progress, _pos);
      v.curve.getTangentAt(v.progress, _tan).multiplyScalar(v.direction).normalize();
      _side.set(_tan.z, 0, -_tan.x).multiplyScalar(v.laneOffset);
      v.root.position.set(_pos.x + _side.x, 0, _pos.z + _side.z);

      const targetYaw = Math.atan2(_tan.x, _tan.z);
      v.yaw = lerpAngle(v.yaw, targetYaw, Math.min(1, dt * 7.5));
      v.root.rotation.y = v.yaw;

      const moveFactor = v.speedMps > 0 ? v.currentSpeed / v.speedMps : 0;
      v.chassis.position.y = Math.sin(elapsed * 12 + v.speedMps) * 0.02 * moveFactor;
      v.chassis.rotation.z = Math.sin(elapsed * 3.2 + v.laneOffset) * 0.01 * moveFactor;

      const wheelSpin = distStep / v.wheelRadius;
      for (const w of v.wheels) {
        w.rotation.x += wheelSpin;
      }
    }

    // 4) Student Motorbike Commuters (Day/Dusk: Ride -> Park -> Walk into Building Gate; Night: Neatly Parked! Strict No-Overtaking!)
    for (let bi = 0; bi < bikeCommuters.length; bi++) {
      const bc = bikeCommuters[bi];
      const bikeSnap = roadSnapshots[cyclists.length + vehicles.length + bi];
      if (!trafficRules.allowCarsAndBikesInsideCampus) {
        // At night, motorbikes stay quietly parked in their bays (no motor vehicles running on campus roads)
        bc.rideCurve.getPointAt(1, _pos);
        bc.bikeRoot.visible = true;
        bc.bikeRoot.position.set(_pos.x, 0, _pos.z);
        bc.bikeRoot.rotation.y = bc.parkYaw;
        bc.bikeChassis.rotation.z = 0.15;
        bc.seatedRider.visible = false;
        bc.walkingRig.root.visible = false;
        continue;
      }

      bc.bikeRoot.visible = true;
      if (bc.phase === 'ride_in') {
        bc.seatedRider.visible = true;
        bc.walkingRig.root.visible = false;
        bc.bikeChassis.rotation.z += (0 - bc.bikeChassis.rotation.z) * Math.min(1, dt * 8);

        bc.rideCurve.getTangentAt(bc.progress, _tan).normalize();
        const gateMult = checkGateApproach(bc.bikeRoot.position, _tan, bc.crossesGate);
        const parkEase = bc.progress > 0.88 ? Math.max(0.28, (1 - bc.progress) / 0.12) : 1;
        const noOvertakeSpeed = computeNoOvertakeSpeed(bikeSnap, roadSnapshots);
        const targetSpeed = Math.min(bc.rideSpeedMps * gateMult * parkEase, noOvertakeSpeed);
        bc.currentRideSpeed += (targetSpeed - bc.currentRideSpeed) * Math.min(1, dt * 6);
        const distStep = bc.currentRideSpeed * dt;
        bc.progress = Math.min(1, bc.progress + distStep / Math.max(1, bc.rideLength));

        bc.rideCurve.getPointAt(bc.progress, _pos);
        bc.rideCurve.getTangentAt(bc.progress, _tan).normalize();
        const laneBlend = bc.progress > 0.84 ? Math.max(0, (1 - bc.progress) / 0.16) : 1;
        _side.set(_tan.z, 0, -_tan.x).multiplyScalar(1.15 * laneBlend);
        bc.bikeRoot.position.set(_pos.x + _side.x, 0, _pos.z + _side.z);
        const targetYaw = Math.atan2(_tan.x, _tan.z);
        bc.yaw = lerpAngle(bc.yaw, targetYaw, Math.min(1, dt * 9));
        bc.bikeRoot.rotation.y = bc.yaw;

        const spin = distStep / bc.wheelRadius;
        for (const w of bc.wheels) w.rotation.x += spin;

        if (bc.progress >= 0.998) {
          bc.phase = 'walk_to_gate';
          bc.progress = 0;
          bc.seatedRider.visible = false;
          bc.walkingRig.root.visible = true;
          bc.walkCurve.getPointAt(0, _pos);
          bc.walkingRig.root.position.set(_pos.x, 0, _pos.z);
        }
      } else if (bc.phase === 'walk_to_gate') {
        bc.seatedRider.visible = false;
        bc.walkingRig.root.visible = true;
        bc.bikeChassis.rotation.z += (0.15 - bc.bikeChassis.rotation.z) * Math.min(1, dt * 6);

        const distStep = bc.walkSpeedMps * dt;
        bc.progress = Math.min(1, bc.progress + distStep / Math.max(1, bc.walkLength));
        bc.walkCurve.getPointAt(bc.progress, _pos);
        bc.walkCurve.getTangentAt(bc.progress, _tan).normalize();
        bc.walkingRig.root.position.set(_pos.x, 0, _pos.z);
        bc.walkingRig.root.rotation.y = lerpAngle(
          bc.walkingRig.root.rotation.y,
          Math.atan2(_tan.x, _tan.z),
          Math.min(1, dt * 8)
        );
        bc.stridePhase += distStep * 2.65;
        applyWalkingPose(bc.walkingRig, bc.stridePhase, elapsed);

        if (bc.progress >= 0.995) {
          bc.phase = 'inside_building';
          bc.timer = 4.8;
          bc.walkingRig.root.visible = false;
        }
      } else if (bc.phase === 'inside_building') {
        bc.seatedRider.visible = false;
        bc.walkingRig.root.visible = false;
        bc.bikeChassis.rotation.z = 0.15;
        bc.timer -= dt;
        if (bc.timer <= 0) {
          bc.phase = 'walk_to_bike';
          bc.progress = 1;
          bc.walkingRig.root.visible = true;
        }
      } else if (bc.phase === 'walk_to_bike') {
        bc.seatedRider.visible = false;
        bc.walkingRig.root.visible = true;
        bc.bikeChassis.rotation.z = 0.15;

        const distStep = bc.walkSpeedMps * dt;
        bc.progress = Math.max(0, bc.progress - distStep / Math.max(1, bc.walkLength));
        bc.walkCurve.getPointAt(bc.progress, _pos);
        bc.walkCurve.getTangentAt(bc.progress, _tan).multiplyScalar(-1).normalize();
        bc.walkingRig.root.position.set(_pos.x, 0, _pos.z);
        bc.walkingRig.root.rotation.y = lerpAngle(
          bc.walkingRig.root.rotation.y,
          Math.atan2(_tan.x, _tan.z),
          Math.min(1, dt * 8)
        );
        bc.stridePhase += distStep * 2.65;
        applyWalkingPose(bc.walkingRig, bc.stridePhase, elapsed);

        if (bc.progress <= 0.005) {
          bc.phase = 'ride_out';
          bc.progress = 1;
          bc.walkingRig.root.visible = false;
          bc.seatedRider.visible = true;
        }
      } else if (bc.phase === 'ride_out') {
        bc.seatedRider.visible = true;
        bc.walkingRig.root.visible = false;
        bc.bikeChassis.rotation.z += (0 - bc.bikeChassis.rotation.z) * Math.min(1, dt * 8);

        bc.rideCurve.getTangentAt(bc.progress, _tan).multiplyScalar(-1).normalize();
        const gateMult = checkGateApproach(bc.bikeRoot.position, _tan, bc.crossesGate);
        const noOvertakeSpeed = computeNoOvertakeSpeed(bikeSnap, roadSnapshots);
        const targetSpeed = Math.min(bc.rideSpeedMps * gateMult, noOvertakeSpeed);
        bc.currentRideSpeed += (targetSpeed - bc.currentRideSpeed) * Math.min(1, dt * 6);
        const distStep = bc.currentRideSpeed * dt;
        bc.progress = Math.max(0, bc.progress - distStep / Math.max(1, bc.rideLength));

        bc.rideCurve.getPointAt(bc.progress, _pos);
        bc.rideCurve.getTangentAt(bc.progress, _tan).multiplyScalar(-1).normalize();
        const laneBlend = bc.progress > 0.84 ? Math.max(0, (1 - bc.progress) / 0.16) : 1;
        _side.set(_tan.z, 0, -_tan.x).multiplyScalar(1.15 * laneBlend);
        bc.bikeRoot.position.set(_pos.x + _side.x, 0, _pos.z + _side.z);
        const targetYaw = Math.atan2(_tan.x, _tan.z);
        bc.yaw = lerpAngle(bc.yaw, targetYaw, Math.min(1, dt * 9));
        bc.bikeRoot.rotation.y = bc.yaw;

        const spin = distStep / bc.wheelRadius;
        for (const w of bc.wheels) w.rotation.x += spin;

        if (bc.progress <= 0.005) {
          bc.phase = 'ride_in';
          bc.progress = 0.01;
        }
      }
    }

    // 5) Smooth Automatic Main Gate Swing Animation (Opens Before Vehicle Enters, Stays Closed at Night!)
    const targetGate = vehicleNearGate ? 1 : 0;
    const gateSpeed = targetGate > gateOpenAmount ? 1.15 : 0.72;
    if (gateOpenAmount < targetGate) {
      gateOpenAmount = Math.min(1, gateOpenAmount + dt * gateSpeed);
    } else if (gateOpenAmount > targetGate) {
      gateOpenAmount = Math.max(0, gateOpenAmount - dt * gateSpeed);
    }
    const easedGate = smoothstep01(gateOpenAmount);
    mainGate.leftLeaf.rotation.y = easedGate * 1.44;
    mainGate.rightLeaf.rotation.y = -easedGate * 1.44;

    if (gateOpenAmount > 0.65) {
      mainGate.indicatorMat.color.setHex(0x22c55e);
      mainGate.indicatorMat.emissive.setHex(0x22c55e);
    } else if (gateOpenAmount > 0.06) {
      mainGate.indicatorMat.color.setHex(0xf59e0b);
      mainGate.indicatorMat.emissive.setHex(0xf59e0b);
    } else {
      mainGate.indicatorMat.color.setHex(0xef4444);
      mainGate.indicatorMat.emissive.setHex(0xef4444);
    }

    // 6) Groups of People Enjoying Campus Life
    for (const p of enjoyers) {
      const t = elapsed + p.phase;
      const { rig } = p;

      rig.leftLeg.rotation.x = 0.04;
      rig.rightLeg.rotation.x = -0.04;
      rig.leftKnee.rotation.x = 0;
      rig.rightKnee.rotation.x = 0;
      rig.body.rotation.x = 0;

      if (p.role === 'chat') {
        rig.body.position.y = 0.92 + Math.sin(t * 2.4) * 0.02;
        rig.body.rotation.y = Math.sin(t * 1.1) * 0.14;
        rig.head.rotation.x = Math.sin(t * 3.1) * 0.14;
        rig.head.rotation.y = Math.sin(t * 1.5) * 0.22;
        rig.rightArm.rotation.x = -0.75 + Math.sin(t * 3.6) * 0.28;
        rig.rightArm.rotation.z = -0.18;
        rig.leftArm.rotation.x = -0.22 + Math.cos(t * 2.4) * 0.16;
        rig.leftArm.rotation.z = 0.1;
      } else if (p.role === 'wave') {
        rig.body.position.y = 0.92 + Math.abs(Math.sin(t * 3.0)) * 0.04;
        rig.body.rotation.y = Math.sin(t * 1.4) * 0.12;
        rig.head.rotation.y = Math.sin(t * 2.0) * 0.18;
        rig.rightArm.rotation.x = -2.45;
        rig.rightArm.rotation.z = -0.35 + Math.sin(t * 7.5) * 0.38;
        rig.leftArm.rotation.x = -0.18;
        rig.leftArm.rotation.z = 0.14;
      } else if (p.role === 'clap') {
        const beat = Math.abs(Math.sin(t * 5.2));
        rig.body.position.y = 0.92 + beat * 0.05;
        rig.head.rotation.x = Math.sin(t * 5.2) * 0.12;
        rig.leftArm.rotation.x = -1.1;
        rig.rightArm.rotation.x = -1.1;
        rig.leftArm.rotation.z = -0.25 + beat * 0.28;
        rig.rightArm.rotation.z = 0.25 - beat * 0.28;
      } else if (p.role === 'guitar') {
        rig.body.position.y = 0.92 + Math.sin(t * 3.8) * 0.03;
        rig.body.rotation.z = Math.sin(t * 1.9) * 0.07;
        rig.head.rotation.x = Math.sin(t * 3.8) * 0.14;
        rig.leftArm.rotation.x = -0.95;
        rig.leftArm.rotation.z = -0.28;
        rig.rightArm.rotation.x = -0.85 + Math.sin(t * 11) * 0.24;
        rig.rightArm.rotation.z = 0.22;
      } else if (p.role === 'cheer') {
        const hop = Math.max(0, Math.sin(t * 4.4));
        rig.root.position.y = p.baseY + hop * 0.26;
        rig.body.position.y = 0.92;
        rig.leftArm.rotation.x = -2.55 + Math.sin(t * 6) * 0.2;
        rig.rightArm.rotation.x = -2.55 - Math.sin(t * 6) * 0.2;
        rig.leftArm.rotation.z = 0.28;
        rig.rightArm.rotation.z = -0.28;
        rig.head.rotation.x = -0.15;
      } else if (p.role === 'workout') {
        const rep = Math.sin(t * 3.4);
        const kneeBend = Math.max(0, -rep) * 0.52;
        rig.body.position.y = 0.92 - kneeBend * 0.24;
        rig.leftLeg.rotation.x = rep * 0.42;
        rig.rightLeg.rotation.x = -rep * 0.42;
        rig.leftKnee.rotation.x = kneeBend;
        rig.rightKnee.rotation.x = kneeBend;
        rig.leftArm.rotation.x = -1.65 - rep * 0.75;
        rig.rightArm.rotation.x = -1.65 + rep * 0.75;
        rig.leftArm.rotation.z = 0.22;
        rig.rightArm.rotation.z = -0.22;
        rig.head.rotation.x = Math.sin(t * 3.4) * 0.08;
      }
    }

    // 7) Lifelike Student Sports Players: Play -> Get Tired (Catch Breath / Wipe Sweat) -> Walk Tiredly Back to Hostels!
    let catchPairPlaying = false;
    let catchAPlaying = false;
    let catchBPlaying = false;

    for (const sp of sportsPlayers) {
      const { rig } = sp;
      const t = elapsed + sp.seed;

      // At night, active players immediately wind down into tired -> returning_to_hostel -> resting
      if (!trafficRules.allowActiveSportsPlay && sp.phase === 'playing') {
        sp.phase = 'tired';
        sp.timer = 2.6;
      }

      if (sp.phase === 'playing') {
        rig.root.visible = true;
        rig.root.position.copy(sp.playPos);
        rig.root.rotation.y = sp.playYaw;
        rig.body.rotation.x = 0.05;
        rig.leftKnee.rotation.x = 0.1;
        rig.rightKnee.rotation.x = 0.1;

        if (sp.playRole === 'catchA' || sp.playRole === 'catchB') {
          if (sp.playRole === 'catchA') catchAPlaying = true;
          if (sp.playRole === 'catchB') catchBPlaying = true;
          const cycle = (elapsed * 0.45) % 2;
          const isThrowing = sp.playRole === 'catchA' ? cycle < 0.25 : cycle >= 1 && cycle < 1.25;
          const isCatching = sp.playRole === 'catchA' ? cycle > 1.75 : cycle > 0.75 && cycle < 1;
          rig.body.position.y = 0.92 + Math.abs(Math.sin(elapsed * 3.8)) * 0.05;
          rig.leftLeg.rotation.x = Math.sin(elapsed * 3.8) * 0.14;
          rig.rightLeg.rotation.x = -Math.sin(elapsed * 3.8) * 0.14;
          if (isThrowing) {
            rig.rightArm.rotation.x = -2.4 + (cycle % 1) * 6.0;
            rig.leftArm.rotation.x = -0.4;
          } else if (isCatching) {
            rig.rightArm.rotation.x = -1.35;
            rig.leftArm.rotation.x = -1.35;
          } else {
            rig.rightArm.rotation.x = -0.45 + Math.sin(elapsed * 2.5) * 0.18;
            rig.leftArm.rotation.x = -0.45 - Math.sin(elapsed * 2.5) * 0.18;
          }
        } else {
          // Active jogging/fielding agility stance on the Cricket Ground
          const jog = Math.sin(t * 4.8);
          rig.root.position.x = sp.playPos.x + Math.sin(t * 0.9) * 2.4;
          rig.root.position.z = sp.playPos.z + Math.cos(t * 0.9) * 1.8;
          rig.body.position.y = 0.92 + Math.abs(jog) * 0.08;
          rig.leftLeg.rotation.x = jog * 0.55;
          rig.rightLeg.rotation.x = -jog * 0.55;
          rig.leftArm.rotation.x = -jog * 0.65 - 0.35;
          rig.rightArm.rotation.x = jog * 0.65 - 0.35;
        }

        sp.timer -= dt;
        if (sp.timer <= 0) {
          sp.phase = nextPlayerPhase('playing', isNight);
          sp.timer = 5.5;
        }
      } else if (sp.phase === 'tired') {
        // Authentic human exhaustion: bent forward, hands on knees, heavy chest breathing & forehead sweat wipe!
        rig.root.visible = true;
        const breath = Math.sin(t * 4.8);
        rig.body.position.y = 0.8 + breath * 0.035;
        rig.body.rotation.x = 0.46 + breath * 0.05;
        rig.body.rotation.y = Math.sin(t * 0.8) * 0.08;
        rig.head.rotation.x = 0.22 + breath * 0.06;
        rig.leftLeg.rotation.x = -0.24;
        rig.rightLeg.rotation.x = -0.24;
        rig.leftKnee.rotation.x = 0.42;
        rig.rightKnee.rotation.x = 0.42;
        // Left hand braced on knee; right arm alternates resting on knee & wiping sweat off forehead
        rig.leftArm.rotation.x = -0.58;
        rig.leftArm.rotation.z = 0.12;
        const wipingSweat = Math.sin(t * 1.4) > 0.25;
        rig.rightArm.rotation.x = wipingSweat ? -2.25 + Math.sin(t * 6.5) * 0.15 : -0.58;
        rig.rightArm.rotation.z = wipingSweat ? -0.35 : -0.12;

        sp.timer -= dt;
        if (sp.timer <= 0) {
          sp.phase = nextPlayerPhase('tired', isNight);
          sp.progress = 0.01;
        }
      } else if (sp.phase === 'returning_to_hostel') {
        // Slow, relaxed tired walk off the Cricket Ground back to Gomti / Hundru Hostels!
        rig.root.visible = true;
        const distStep = 1.85 * dt; // Slower tired pace
        sp.progress = Math.min(1, sp.progress + distStep / Math.max(1, sp.hostelLength));
        sp.hostelCurve.getPointAt(sp.progress, _pos);
        sp.hostelCurve.getTangentAt(sp.progress, _tan).normalize();
        rig.root.position.set(_pos.x, 0, _pos.z);
        sp.yaw = lerpAngle(sp.yaw, Math.atan2(_tan.x, _tan.z), Math.min(1, dt * 7));
        rig.root.rotation.y = sp.yaw;

        sp.stridePhase += distStep * 2.15;
        applyWalkingPose(rig, sp.stridePhase, elapsed);
        // Slightly slouched fatigued posture while heading back to hostel
        rig.body.rotation.x = 0.18;
        rig.head.rotation.x = 0.14;
        rig.leftArm.rotation.x *= 0.55;
        rig.rightArm.rotation.x *= 0.55;

        if (sp.progress >= 0.992) {
          sp.phase = nextPlayerPhase('returning_to_hostel', isNight);
          sp.timer = 6.5;
          rig.root.visible = false;
        }
      } else if (sp.phase === 'resting_in_hostel') {
        rig.root.visible = false;
        sp.timer -= dt;
        if (sp.timer <= 0 && !isNight) {
          sp.phase = nextPlayerPhase('resting_in_hostel', isNight);
          sp.progress = 0.99;
          rig.root.visible = true;
        }
      } else if (sp.phase === 'walking_to_ground') {
        if (isNight) {
          sp.phase = nextPlayerPhase('walking_to_ground', true);
          continue;
        }
        rig.root.visible = true;
        const distStep = 2.6 * dt;
        sp.progress = Math.max(0, sp.progress - distStep / Math.max(1, sp.hostelLength));
        sp.hostelCurve.getPointAt(sp.progress, _pos);
        sp.hostelCurve.getTangentAt(sp.progress, _tan).multiplyScalar(-1).normalize();
        rig.root.position.set(_pos.x, 0, _pos.z);
        sp.yaw = lerpAngle(sp.yaw, Math.atan2(_tan.x, _tan.z), Math.min(1, dt * 8));
        rig.root.rotation.y = sp.yaw;

        sp.stridePhase += distStep * 2.65;
        applyWalkingPose(rig, sp.stridePhase, elapsed);

        if (sp.progress <= 0.008) {
          sp.phase = nextPlayerPhase('walking_to_ground', isNight);
          sp.timer = 14 + sp.seed;
        }
      }
    }

    catchPairPlaying = catchAPlaying && catchBPlaying;

    // Parabolic Tossed Balls (Cricket catchers + Volleyball & Badminton court rallies)
    for (const ball of flyingBalls) {
      const visible = ball.alwaysActiveDay ? trafficRules.allowActiveSportsPlay : catchPairPlaying;
      ball.mesh.visible = visible;
      if (!visible) continue;
      const cycle = (elapsed * 0.45 + ball.phase) % 2;
      const forward = cycle <= 1;
      const t = forward ? cycle : 2 - cycle;
      ball.mesh.position.lerpVectors(ball.a, ball.b, t);
      ball.mesh.position.y += Math.sin(t * Math.PI) * (ball.arcHeight ?? 5.8);
      ball.mesh.rotation.x += dt * 7;
      ball.mesh.rotation.z += dt * 5;
    }
  };

  const dispose = () => {
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  };

  return { update, dispose };
}

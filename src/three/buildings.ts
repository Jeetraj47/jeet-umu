import * as THREE from 'three';
import {
  CAMPUS_BOUND,
  CAMPUS_POND,
  CAMPUS_ROADS,
  WX,
  WZ,
} from '../data/campusData';
import {
  FacadeStyle,
  FacadeTextureLibrary,
  createBadmintonCourtTexture,
  createBasketballCourtTexture,
  createRadialGlowTexture,
  createSignTexture,
  createSportsNetTexture,
  createVolleyballCourtTexture,
} from './textures';
import { createRealisticUMUBus } from './umuBus';
import { createRealisticIndianCar, IndianCarModel } from './indianCars';

export interface BuildingLightTarget {
  buildingId: string;
  facadeMaterials: THREE.MeshStandardMaterial[];
  signMaterials: THREE.MeshStandardMaterial[];
  lampGlowMeshes: THREE.Mesh[];
  spillPlanes: THREE.Mesh[];
  accentLight?: THREE.PointLight;
}

export interface MainGateRig {
  leftLeaf: THREE.Group;
  rightLeaf: THREE.Group;
  worldPos: THREE.Vector3;
  indicatorMat: THREE.MeshStandardMaterial;
}

export interface BuiltCampusAssets {
  pickables: THREE.Object3D[];
  buildingLights: Map<string, BuildingLightTarget>;
  streetLampHeads: THREE.MeshStandardMaterial[];
  streetLampSpills: THREE.Mesh[];
  vehicleHeadlights: THREE.MeshStandardMaterial[];
  foliageMesh: THREE.InstancedMesh;
  foliageBaseSeeds: number[];
  pondMesh: THREE.Mesh;
  flagMesh: THREE.Mesh;
  mainGate: MainGateRig;
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[]; textures: THREE.Texture[] };
}

export function buildCampusArchitecture(
  scene: THREE.Scene,
  facadeLib: FacadeTextureLibrary,
  anisotropy: number,
  isSoftwareGl: boolean
): BuiltCampusAssets {
  const pickables: THREE.Object3D[] = [];
  const buildingLights = new Map<string, BuildingLightTarget>();
  const streetLampHeads: THREE.MeshStandardMaterial[] = [];
  const streetLampSpills: THREE.Mesh[] = [];
  const vehicleHeadlights: THREE.MeshStandardMaterial[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const warmGlowTex = createRadialGlowTexture('#FFD48A', anisotropy);
  textures.push(warmGlowTex);

  const ensureLightTarget = (id: string): BuildingLightTarget => {
    let t = buildingLights.get(id);
    if (!t) {
      t = {
        buildingId: id,
        facadeMaterials: [],
        signMaterials: [],
        lampGlowMeshes: [],
        spillPlanes: [],
      };
      buildingLights.set(id, t);
    }
    return t;
  };

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const sharedMats = new Map<string, THREE.MeshStandardMaterial>();
  const stdMat = (color: number, roughness = 0.82, metalness = 0.05): THREE.MeshStandardMaterial => {
    const key = `${color}_${roughness}_${metalness}`;
    let m = sharedMats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      sharedMats.set(key, m);
      materials.push(m);
    }
    return m;
  };

  const add = (mesh: THREE.Mesh, g: THREE.Group, id: string | null) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    if (id) {
      mesh.userData.buildingId = id;
      pickables.push(mesh);
    }
    return mesh;
  };

  const box = (
    g: THREE.Group,
    id: string | null,
    w: number,
    h: number,
    d: number,
    c: number | THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    roughness = 0.8,
    metalness = 0.05
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geometries.push(geo);
    const m = new THREE.Mesh(
      geo,
      typeof c === 'number' ? stdMat(c, roughness, metalness) : c
    );
    m.position.set(x, y, z);
    return add(m, g, id);
  };

  const cyl = (
    g: THREE.Group,
    id: string | null,
    r: number,
    h: number,
    c: number | THREE.Material,
    x: number,
    y: number,
    z: number,
    seg = 14,
    roughness = 0.72,
    metalness = 0.1
  ) => {
    const geo = new THREE.CylinderGeometry(r, r, h, seg);
    geometries.push(geo);
    const m = new THREE.Mesh(geo, typeof c === 'number' ? stdMat(c, roughness, metalness) : c);
    m.position.set(x, y, z);
    return add(m, g, id);
  };

  const facadeMatForBuilding = (
    id: string,
    style: FacadeStyle,
    w: number,
    h: number,
    fh: number
  ): THREE.MeshStandardMaterial => {
    const bundle = facadeLib.get(style, w, h, fh);
    const isGlazed = style === 'blue' || style === 'green';
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bundle.albedo,
      roughnessMap: bundle.roughness,
      roughness: isGlazed ? 0.32 : 0.85,
      metalness: isGlazed ? 0.28 : 0.06,
      emissive: new THREE.Color(0xffdfa6),
      emissiveMap: bundle.emissive,
      emissiveIntensity: 0,
    });
    materials.push(mat);
    ensureLightTarget(id).facadeMaterials.push(mat);
    return mat;
  };

  const relief = (
    g: THREE.Group,
    style: FacadeStyle,
    w: number,
    h: number,
    d: number,
    x: number,
    z: number,
    y0: number,
    fh: number
  ) => {
    const list: Array<[number, number, number, number, number, number]> = [];
    const faces: Array<[number, number, number, number]> = [
      [w, 0, d / 2, 0],
      [w, 0, -d / 2, 0],
      [d, w / 2, 0, 1],
      [d, -w / 2, 0, 1],
    ];
    const put = (
      side: number,
      ox: number,
      oz: number,
      u: number,
      y: number,
      len: number,
      th: number,
      out: number
    ) => {
      const sx = Math.sign(ox);
      const sz = Math.sign(oz);
      list.push(
        side
          ? [x + ox + (sx * out) / 2, y, z + u, out, th, len]
          : [x + u, y, z + oz + (sz * out) / 2, len, th, out]
      );
    };

    faces.forEach(([W, ox, oz, side]) => {
      const floors = Math.round(h / fh);
      if (style === 'dassam') {
        const n = Math.max(1, Math.round(W / 9));
        const bw = W / n;
        for (let i = 0; i <= n; i++) put(side, ox, oz, -W / 2 + i * bw, y0 + h / 2, 0.7, h, 0.7);
        for (let f = 1; f < floors; f++) put(side, ox, oz, 0, y0 + f * fh, W, 0.24, 0.36);
        return;
      }
      if (style === 'amanat') {
        const n = Math.max(1, Math.round(W / 4.8));
        const bw = W / n;
        for (let i = 0; i <= n; i++) put(side, ox, oz, -W / 2 + i * bw, y0 + h / 2, 0.35, h, 0.55);
        for (let f = 1; f < floors; f++) put(side, ox, oz, 0, y0 + f * fh, W + 0.4, 0.3, 0.55);
        return;
      }
      const cfg = {
        cream: [3.6, 0.44, 0.8, 1],
        hostel: [4, 0.5, 0.8, 0.9],
        koel: [4.5, 0.44, 0.7, 1],
      }[style as 'cream' | 'hostel' | 'koel'];
      if (!cfg) return;
      const [bay, frac, lo, hi] = cfg;
      const n = Math.max(1, Math.round(W / bay));
      const bw = W / n;
      for (let f = 0; f < floors; f++) {
        for (let i = 0; i < n; i++) {
          const u = -W / 2 + (i + 0.5) * bw;
          put(side, ox, oz, u, y0 + (f + 1) * fh - hi + 0.25, bw * frac + 0.5, 0.2, 0.7);
          put(side, ox, oz, u, y0 + f * fh + lo - 0.1, bw * frac + 0.3, 0.16, 0.35);
        }
        if (f) put(side, ox, oz, 0, y0 + f * fh, W + 0.3, 0.25, 0.28);
      }
      put(side, ox, oz, 0, y0 + 0.45, W + 0.2, 0.9, 0.3);
    });

    if (list.length === 0) return;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geometries.push(geo);
    const col =
      style === 'dassam'
        ? 0xf7f8f5
        : style === 'amanat'
        ? 0xe8f0ef
        : style === 'hostel'
        ? 0xdcd6ca
        : 0xf5ecd9;
    const im = new THREE.InstancedMesh(geo, stdMat(col, 0.78, 0.04), list.length);
    const dummy = new THREE.Object3D();
    list.forEach(([a, b, c, sx, sy, sz], i) => {
      dummy.position.set(a, b, c);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  };

  const block = (
    g: THREE.Group,
    id: string,
    style: FacadeStyle,
    w: number,
    h: number,
    d: number,
    x: number,
    z: number,
    y0 = 0,
    fh = 3.6,
    roof = 0xc9c2b4
  ) => {
    const a = facadeMatForBuilding(id, style, d, h, fh);
    const b = facadeMatForBuilding(id, style, w, h, fh);
    const t = stdMat(roof, 0.92, 0.02);
    box(g, id, w, h, d, [a, a, t, t, b, b], x, y0 + h / 2, z);
    relief(g, style, w, h, d, x, z, y0, fh);
  };

  const parapet = (
    g: THREE.Group,
    id: string,
    w: number,
    d: number,
    x: number,
    y: number,
    z: number,
    c: number
  ) => {
    [
      [w + 0.6, 0.95, x, z + d / 2],
      [w + 0.6, 0.95, x, z - d / 2],
    ].forEach(([a, h, px, pz]) => box(g, id, a, h, 0.6, c, px, y + h / 2, pz));
    [x - w / 2, x + w / 2].forEach((px) => box(g, id, 0.6, 0.95, d, c, px, y + 0.475, z));
  };

  const sign = (
    g: THREE.Group,
    id: string | null,
    text: string,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: string,
    bg?: string
  ) => {
    const tex = createSignTexture(text, w, h, color, anisotropy, bg);
    textures.push(tex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.35,
      transparent: !bg,
      roughness: 0.45,
      metalness: 0.08,
      emissive: new THREE.Color(bg ? 0xffe8cc : color),
      emissiveMap: tex,
      emissiveIntensity: 0,
    });
    materials.push(mat);
    if (id) ensureLightTarget(id).signMaterials.push(mat);
    const geo = new THREE.PlaneGeometry(w, h);
    geometries.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  const gable = (
    g: THREE.Group,
    id: string | null,
    w: number,
    d: number,
    rise: number,
    c: number,
    x: number,
    y: number,
    z: number
  ) => {
    const shape = new THREE.Shape([
      new THREE.Vector2(-d / 2, 0),
      new THREE.Vector2(d / 2, 0),
      new THREE.Vector2(0, rise),
    ]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2);
    geo.rotateY(Math.PI / 2);
    geometries.push(geo);
    const m = new THREE.Mesh(geo, stdMat(c, 0.72, 0.08));
    m.position.set(x, y, z);
    return add(m, g, id);
  };

  const addSpillGlow = (g: THREE.Group, id: string, x: number, z: number, radius: number) => {
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    geometries.push(geo);
    const mat = new THREE.MeshBasicMaterial({
      map: warmGlowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    materials.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.14, z);
    g.add(m);
    ensureLightTarget(id).spillPlanes.push(m);
    return m;
  };

  const addEntranceFixture = (g: THREE.Group, id: string, x: number, y: number, z: number, radius = 0.55) => {
    const geo = new THREE.SphereGeometry(radius, 10, 10);
    geometries.push(geo);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: new THREE.Color(0xffcc70),
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    materials.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    ensureLightTarget(id).lampGlowMeshes.push(m);
    return m;
  };

  const rooftop = (g: THREE.Group, id: string, x: number, y: number, z: number, w: number, d: number) => {
    box(g, id, 5, 2.8, 4, 0xd9d3c6, x - w * 0.22, y + 1.4, z - d * 0.15);
    box(g, id, 5.6, 0.35, 4.6, 0xb9b2a3, x - w * 0.22, y + 2.95, z - d * 0.15);
    for (let i = 0; i < 3; i++) {
      const tx = x + w * 0.1 + i * 3.2;
      const tz = z - d * 0.22;
      box(g, id, 2.4, 0.5, 2.4, 0x8d867a, tx, y + 0.25, tz);
      cyl(g, id, 1.15, 2.1, 0x26282b, tx, y + 1.55, tz, 12, 0.4, 0.2);
    }
    for (let i = 0; i < 4; i++) {
      box(g, id, 1.6, 0.85, 1.1, 0xbfc3c6, x - w * 0.3 + i * 2.6, y + 0.425, z + d * 0.24, 0.5, 0.35);
    }
  };

  const groupAt = (px: number, py: number, yaw = 0) => {
    const g = new THREE.Group();
    g.position.set(WX(px), 0, WZ(py));
    g.rotation.y = yaw;
    scene.add(g);
    return g;
  };

  // ==================== 1. DASSAM BLOCK (ADMINISTRATION — SHIFTED BACKWARD FOR OPEN PLAZA) ====================
  {
    const g = groupAt(526, 608, -1.62);
    const id = 'dassam';
    block(g, id, 'dassam', 68, 23, 22, 0, 0);
    parapet(g, id, 68, 22, 0, 23, 0, 0xe9ebe8);
    [-31, -8, 12, 31].forEach((x) => block(g, id, 'dassam', 8, 25.5, 24, x, 0));
    // Nescafe-facing entrance gate, cobalt glass stairwell tower, portico & steps (local -X faces North toward Nescafe Plaza)
    block(g, id, 'blue', 3, 23, 11, -36.4, 0, 4);
    box(g, id, 4.4, 1.2, 13, 0xf4f5f2, -36.4, 27.4, 0);
    box(g, id, 7.5, 0.9, 15, 0xf4f5f2, -38.8, 8, 0);
    [-6, -2, 2, 6].forEach((z) => cyl(g, id, 0.45, 8, 0xf4f5f2, -41.9, 4, z, 12, 0.55));
    block(g, id, 'blue', 1, 6, 11, -35.6, 0);
    block(g, id, 'dassam', 20, 23, 26, 24, -22);
    parapet(g, id, 20, 26, 24, 23, -22, 0xe9ebe8);
    rooftop(g, id, 8, 23, 0, 36, 20);
    rooftop(g, id, 24, 23, -24, 18, 22);
    [0, 1, 2].forEach((i) => box(g, id, 4 - i, 0.3, 17 - i * 1.4, 0xbdbab2, -43.4 + i * 0.5, 0.15 + i * 0.3, 0));
    [-3, 0, 3].forEach((z) => box(g, id, 0.25, 4, 2.4, 0x33566b, -38.1, 2.9, z, 0.2, 0.3));
    const dassamSign = sign(g, id, 'DASSAM BLOCK', 14.6, 2.2, -42.65, 9.55, 0, '#1B3FA0', '#F5F6F2');
    dassamSign.rotation.y = -Math.PI / 2;
    addEntranceFixture(g, id, -41.8, 7.3, -4, 0.45);
    addEntranceFixture(g, id, -41.8, 7.3, 4, 0.45);
    addSpillGlow(g, id, -43, 0, 24);

    const pt = new THREE.PointLight(0xffcf82, 0, 95, 1.6);
    pt.position.set(-45, 12, 0);
    g.add(pt);
    ensureLightTarget(id).accentLight = pt;
  }

  // ==================== 2. DAMODAR & BAITARNI COMPLEX (SMOOTH '(' CURVED FRONT & BACK CRESCENT) ====================
  {
    const g = groupAt(910, 608, -1.98);
    const white = 0xf7f1e4;
    const cream = 0xe9dcc8;
    const bandColor = 0xf5ecd9;
    const roofColor = 0xc9c2b4;

    // Concentric circular arc centered behind the building at local (0, -R)
    // Creates a graceful '(' curve from the front side (center bows forward toward Cricket Ground, both ends sweep back!)
    const R = 104;
    const arcPt = (alpha: number, r: number): [number, number] => [r * Math.sin(alpha), r * Math.cos(alpha) - R];

    // Extrudes an annular curved sector in local XZ with y in [y0, y0 + height]
    // In ExtrudeGeometry XY -> rotateX(-PI/2) maps (u, v) to (u, y, -v), so v = -z = R - r*cos(alpha)
    const makeAnnularShape = (aStart: number, aEnd: number, rInner: number, rOuter: number, segs = 24) => {
      const sh = new THREE.Shape();
      for (let i = 0; i <= segs; i++) {
        const a = aStart + ((aEnd - aStart) * i) / segs;
        const x = rOuter * Math.sin(a);
        const v = R - rOuter * Math.cos(a);
        if (i === 0) sh.moveTo(x, v);
        else sh.lineTo(x, v);
      }
      for (let i = segs; i >= 0; i--) {
        const a = aStart + ((aEnd - aStart) * i) / segs;
        const x = rInner * Math.sin(a);
        const v = R - rInner * Math.cos(a);
        sh.lineTo(x, v);
      }
      sh.closePath();
      return sh;
    };

    const extrudeSector = (
      id: string | null,
      aStart: number,
      aEnd: number,
      rInner: number,
      rOuter: number,
      height: number,
      y0: number,
      mat: THREE.Material | THREE.Material[],
      segs = 24
    ) => {
      const geo = new THREE.ExtrudeGeometry(makeAnnularShape(aStart, aEnd, rInner, rOuter, segs), {
        depth: height,
        bevelEnabled: false,
      });
      geo.rotateX(-Math.PI / 2);
      geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y0;
      return add(mesh, g, id);
    };

    const wallMat = stdMat(cream, 0.82, 0.05);
    const roofMat = stdMat(roofColor, 0.92, 0.02);
    const whiteMat = stdMat(white, 0.78, 0.05);
    const bandMat = stdMat(bandColor, 0.78, 0.04);

    // Helper: builds a neoclassical curved arc wing with smooth '(' curved front (rOuter) & back (rInner) facades
    const buildCurvedArcWing = (
      id: string,
      aStart: number,
      aEnd: number,
      rBack: number,
      rFront: number,
      h: number,
      fh: number,
      skipFrontGroundFloor = false
    ) => {
      // Main smooth curved front-and-back architectural hull
      extrudeSector(id, aStart, aEnd, rBack, rFront, h, 0, [roofMat, wallMat], 22);

      // Crisp curved white parapet walls along BOTH front & back arcs + end caps
      extrudeSector(id, aStart, aEnd, rFront - 0.45, rFront + 0.3, 0.95, h, whiteMat, 22);
      extrudeSector(id, aStart, aEnd, rBack - 0.3, rBack + 0.45, 0.95, h, whiteMat, 22);
      extrudeSector(id, aStart, aStart + 0.009, rBack - 0.3, rFront + 0.3, 0.95, h, whiteMat, 2);
      extrudeSector(id, aEnd - 0.009, aEnd, rBack - 0.3, rFront + 0.3, 0.95, h, whiteMat, 2);

      // Continuous curved horizontal floor-slab stringcourses wrapping smoothly around front & back
      const floors = Math.max(1, Math.round(h / fh));
      for (let f = 1; f < floors; f++) {
        extrudeSector(id, aStart, aEnd, rFront - 0.15, rFront + 0.32, 0.28, f * fh - 0.14, bandMat, 22);
        extrudeSector(id, aStart, aEnd, rBack - 0.32, rBack + 0.15, 0.28, f * fh - 0.14, bandMat, 22);
      }
      // Ground plinth molding band
      extrudeSector(id, aStart, aEnd, rFront - 0.12, rFront + 0.28, 0.85, 0, bandMat, 22);
      extrudeSector(id, aStart, aEnd, rBack - 0.28, rBack + 0.12, 0.85, 0, bandMat, 22);

      // Glazed windows & neoclassical vertical pilasters aligned radially along BOTH curved front & curved back
      const winMat = new THREE.MeshStandardMaterial({
        color: 0x264357,
        roughness: 0.26,
        metalness: 0.34,
        emissive: new THREE.Color(0xffdfa6),
        emissiveIntensity: 0,
      });
      materials.push(winMat);
      ensureLightTarget(id).facadeMaterials.push(winMat);

      const arcSpanMeters = Math.abs(aEnd - aStart) * ((rBack + rFront) * 0.5);
      const bayCount = Math.max(4, Math.round(arcSpanMeters / 4.2));
      const pilGeo = new THREE.BoxGeometry(0.46, h - 0.4, 0.58);
      const winGeo = new THREE.BoxGeometry(2.1, fh * 0.52, 0.26);
      const chhajjaGeo = new THREE.BoxGeometry(2.45, 0.2, 0.65);
      geometries.push(pilGeo, winGeo, chhajjaGeo);

      for (let i = 0; i <= bayCount; i++) {
        const a = aStart + ((aEnd - aStart) * i) / bayCount;
        // Pilasters on front (rFront) & back (rBack) curved facades
        if (i > 0 && i < bayCount) {
          const [fx, fz] = arcPt(a, rFront + 0.1);
          const pFront = new THREE.Mesh(pilGeo, bandMat);
          pFront.position.set(fx, h / 2, fz);
          pFront.rotation.y = a;
          add(pFront, g, id);

          const [bx, bz] = arcPt(a, rBack - 0.1);
          const pBack = new THREE.Mesh(pilGeo, bandMat);
          pBack.position.set(bx, h / 2, bz);
          pBack.rotation.y = a;
          add(pBack, g, id);
        }

        if (i < bayCount) {
          const am = aStart + ((aEnd - aStart) * (i + 0.5)) / bayCount;
          const [fx, fz] = arcPt(am, rFront + 0.14);
          const [fcx, fcz] = arcPt(am, rFront + 0.34);
          const [bx, bz] = arcPt(am, rBack - 0.14);
          const [bcx, bcz] = arcPt(am, rBack - 0.34);

          for (let f = 0; f < floors; f++) {
            const wy = (f + 0.56) * fh;
            const chy = (f + 0.85) * fh;
            // Curved FRONT windows + sunshade lintels
            if (!(skipFrontGroundFloor && f <= 1)) {
              const wf = new THREE.Mesh(winGeo, winMat);
              wf.position.set(fx, wy, fz);
              wf.rotation.y = am;
              add(wf, g, id);

              const cf = new THREE.Mesh(chhajjaGeo, bandMat);
              cf.position.set(fcx, chy, fcz);
              cf.rotation.y = am;
              add(cf, g, id);
            }
            // Curved BACK windows + sunshade lintels
            const wb = new THREE.Mesh(winGeo, winMat);
            wb.position.set(bx, wy, bz);
            wb.rotation.y = am;
            add(wb, g, id);

            const cb = new THREE.Mesh(chhajjaGeo, bandMat);
            cb.position.set(bcx, chy, bcz);
            cb.rotation.y = am;
            add(cb, g, id);
          }
        }
      }
    };

    // ---- 1) SYMMETRICAL DAMODAR (LEFT) & BAITARNI (RIGHT) CURVED WINGS WITH SHARED MIDDLE GATE ----
    // Central connector core right behind the shared middle entrance rotunda (α ∈ [-0.075, +0.075])
    buildCurvedArcWing('damodar', -0.075, 0.005, R - 10.5, R + 10.5, 21, 3.6, false);
    buildCurvedArcWing('baitarni', -0.005, 0.075, R - 10.5, R + 10.5, 21, 3.6, false);

    // Damodar side (left / north): inner colonnade wing + taller end pavilion (exact mirror of Baitarni side!)
    buildCurvedArcWing('damodar', -0.285, -0.065, R - 10.5, R + 10, 21, 3.6, true);
    buildCurvedArcWing('damodar', -0.44, -0.28, R - 11.5, R + 12, 22.4, 3.6, false);

    // Baitarni side (right / south): inner colonnade wing + taller end pavilion
    buildCurvedArcWing('baitarni', 0.065, 0.285, R - 10.5, R + 10, 21, 3.6, true);
    buildCurvedArcWing('baitarni', 0.28, 0.44, R - 11.5, R + 12, 22.4, 3.6, false);

    // ---- 2) SHARED MIDDLE MAIN ENTRANCE GATE (ROTUNDA + 5-COLUMN PORTICO AT α = 0) ----
    const centerGate = new THREE.Group();
    const [gpx, gpz] = arcPt(0, R + 10.5);
    centerGate.position.set(gpx, 0, gpz);
    centerGate.rotation.y = 0;
    g.add(centerGate);

    const bayGeo = new THREE.CylinderGeometry(8, 8, 22.4, 24, 1, false, -Math.PI / 2, Math.PI);
    geometries.push(bayGeo);
    const bay = new THREE.Mesh(bayGeo, wallMat);
    bay.position.set(0, 11.2, 0.5);
    bay.scale.z = 0.46;
    add(bay, centerGate, 'damodar');
    [-4, 0, 4].forEach((x, i) => block(centerGate, 'damodar', 'green', 2.4, 12.2, 0.5, x, i === 1 ? 4.2 : 3.8, 8));
    cyl(centerGate, 'damodar', 8.6, 1.6, white, 0, 23.0, 0.5, 24).scale.z = 0.5;
    box(centerGate, 'damodar', 18.4, 1.4, 9.2, white, 0, 8, 6.2);
    [-8, -4, 0, 4, 8].forEach((x) => {
      cyl(centerGate, 'damodar', 0.6, 8, white, x, 4, 10.1);
      box(centerGate, 'damodar', 1.7, 0.5, 1.7, white, x, 7.1, 10.1);
      box(centerGate, 'damodar', 1.7, 0.5, 1.7, white, x, 0.55, 10.1);
    });
    [0, 1, 2].forEach((i) =>
      box(centerGate, 'damodar', 20.4 - i * 1.6, 0.3, 5.2 - i * 1.4, 0xcfc6b4, 0, 0.15 + i * 0.3, 12.3 - i * 0.7)
    );
    addEntranceFixture(centerGate, 'damodar', -4, 7.1, 10.1, 0.45);
    addEntranceFixture(centerGate, 'baitarni', 4, 7.1, 10.1, 0.45);
    addSpillGlow(centerGate, 'damodar', 0, 11.8, 28);

    // ---- 3) MATCHING CURVED COLONNADE PILLARS & EMERALD LOBBIES ON BOTH DAMODAR & BAITARNI SIDES ----
    const buildSideColonnade = (id: 'damodar' | 'baitarni', signSide: -1 | 1) => {
      const a0 = signSide === -1 ? -0.285 : 0.065;
      const a1 = signSide === -1 ? -0.065 : 0.285;
      const lobbyMat = new THREE.MeshStandardMaterial({
        color: 0x1b4d47,
        roughness: 0.24,
        metalness: 0.35,
        emissive: new THREE.Color(0xffdfa6),
        emissiveIntensity: 0,
      });
      materials.push(lobbyMat);
      ensureLightTarget(id).facadeMaterials.push(lobbyMat);

      // Curved emerald-glazed ground-floor lobby wall
      extrudeSector(id, a0, a1, R + 9.8, R + 10.4, 7.4, 0, lobbyMat, 14);
      // Curved shaded colonnade verandah roof slab
      extrudeSector(id, a0 - 0.004, a1 + 0.004, R + 9.8, R + 13.6, 1.0, 7.4, whiteMat, 14);

      // Symmetrical neoclassical white pillars arrayed smoothly along the '(' front curve
      const colCount = 7;
      for (let i = 0; i <= colCount; i++) {
        const a = a0 + 0.012 + ((a1 - a0 - 0.024) * i) / colCount;
        const [cx, cz] = arcPt(a, R + 12.8);
        cyl(g, id, 0.5, 7.5, white, cx, 3.75, cz);
        const cap = box(g, id, 1.4, 0.45, 1.4, white, cx, 7.2, cz);
        cap.rotation.y = a;
        const base = box(g, id, 1.4, 0.45, 1.4, white, cx, 0.5, cz);
        base.rotation.y = a;
      }

      // Colonnade lighting fixtures & spill glow on both sides
      const midA = (a0 + a1) * 0.5;
      for (const offset of [-0.055, 0.055]) {
        const [lx, lz] = arcPt(midA + offset, R + 12.8);
        addEntranceFixture(g, id, lx, 7.05, lz, 0.4);
      }
      const [sgx, sgz] = arcPt(midA, R + 16.5);
      addSpillGlow(g, id, sgx, sgz, 26);

      // Rooftop utility units on inner wing & end pavilion
      const [rx1, rz1] = arcPt(midA, R);
      rooftop(g, id, rx1, 21, rz1, 18, 12);
      const endA = signSide * 0.36;
      const [rx2, rz2] = arcPt(endA, R);
      rooftop(g, id, rx2, 22.4, rz2, 16, 14);
    };

    buildSideColonnade('damodar', -1);
    buildSideColonnade('baitarni', 1);

    // Symmetrical rooftop signage on BOTH end pavilions facing outward along '(' front curve
    const damSignAngle = -0.36;
    const [dsx, dsz] = arcPt(damSignAngle, R + 12.4);
    const damSign = sign(g, 'damodar', 'DAMODAR', 15, 2.6, dsx, 25.2, dsz, '#C4202B');
    damSign.rotation.y = damSignAngle;

    const baiSignAngle = 0.36;
    const [bsx, bsz] = arcPt(baiSignAngle, R + 12.4);
    const baiSign = sign(g, 'baitarni', 'BAITARNI', 15, 2.6, bsx, 25.2, bsz, '#C4202B');
    baiSign.rotation.y = baiSignAngle;

    // Smooth concentric '(' curved stone forecourt walkway hugging the entire symmetrical front curve
    extrudeSector(null, -0.45, 0.45, R + 13.0, R + 22.8, 0.28, 0.02, stdMat(0xd8d0c0, 0.88, 0.03), 28);

    const pt = new THREE.PointLight(0xffcf82, 0, 110, 1.55);
    const [ptx, ptz] = arcPt(0, R + 21);
    pt.position.set(ptx, 12, ptz);
    g.add(pt);
    ensureLightTarget('baitarni').accentLight = pt;
  }

  // ==================== 3. KOEL CAFETERIA (3 FLOORS) & CENTRAL MESS (3 FLOORS) ====================
  {
    const g = groupAt(675, 694, 2.76);
    const id = 'koel';
    // 3-storey main dining & cafeteria building (3 × 4.2m = 12.6m)
    block(g, id, 'koel', 32, 12.6, 12.4, 0, -2.5, 0, 4.2);
    // Floor slab cornice bands between Floors 1-2 & 2-3
    [4.2, 8.4].forEach((fy) => {
      box(g, id, 32.8, 0.36, 13.2, 0xf3ead6, 0, fy, -2.5);
    });
    // Shaded 2nd & 3rd floor front dining verandah balconies with crisp railings
    [4.2, 8.4].forEach((fy) => {
      box(g, id, 28, 0.34, 3.2, 0xe8dec9, 1, fy, 4.8);
      box(g, id, 28, 0.14, 0.14, 0x2f6fb0, 1, fy + 1.15, 6.25, 0.4, 0.5);
      for (let rx = -12; rx <= 14; rx += 3.25) {
        box(g, id, 0.14, 1.1, 0.14, 0x2f6fb0, rx, fy + 0.62, 6.25, 0.4, 0.5);
      }
    });
    // Pitched slate roof with warm terracotta eaves fascia on top of 3rd floor
    gable(g, id, 33.2, 13.8, 2.4, 0x8a8f93, 0, 12.6, -2.5);
    box(g, id, 33.6, 0.52, 14.2, 0xb5603f, 0, 12.6, -2.5);
    // Ground-floor double-door entrance arcade & shaded front food-court wing
    block(g, id, 'doors', 18, 4.2, 6, 5, 5.4, 0, 4.2, 0xd9ccb0);
    box(g, id, 20, 0.85, 7.4, 0xf3ead6, 5, 4.55, 5.8);
    [0, 0.35, 0.7].forEach((y, i) => box(g, id, 18 - i, 0.35, 4 - i * 1.2, 0x6f7276, 5, y + 0.17, 10.0 - i * 0.6));
    block(g, id, 'koel', 9, 4.2, 5, -9, 5.0, 0, 4.2);
    // Cafeteria front canopy sign + elevated rooftop KOEL sign
    sign(g, id, 'CAFETERIA', 12, 1.9, 3, 6.0, 9.6, '#C4202B');
    [7, 12.4].forEach((x) => box(g, id, 0.25, 4.2, 0.25, 0x222222, x, 14.4, 1.8, 0.4, 0.6));
    sign(g, id, 'KOEL', 8, 2.8, 9.7, 16.5, 2.0, '#C4202B');
    // Exterior 3-floor steel access staircase along right flank (tucked cleanly inside walkway clearance)
    for (let i = 0; i < 18; i++) {
      const floorSeg = i < 9 ? 0 : 1;
      const stepInSeg = i % 9;
      const sy = floorSeg * 4.2 + stepInSeg * 0.46 + 0.2;
      const sz = floorSeg === 0 ? 6.5 - stepInSeg * 1.05 : -2.5 + stepInSeg * 0.95;
      box(g, id, 2.6, 0.24, 0.9, 0x6f7276, 17.6, sy, sz);
      box(g, id, 0.14, 1.1, 0.14, 0x2f6fb0, 18.8, sy + 0.65, sz, 0.4, 0.5);
    }
    [4.2, 8.4].forEach((ly) => {
      box(g, id, 3.6, 0.3, 4.6, 0x6f7276, 17.5, ly, -3.2);
      [-0.9, -5.3].forEach((z) => box(g, id, 0.28, ly, 0.28, 0x4c5a66, 19.0, ly / 2, z));
    });
    // Ground-floor glass pergola mullions
    [-3, 0.2, 3.4, 6.6, 9.8, 13].forEach((x) => box(g, id, 0.16, 3.4, 0.16, 0xf8f7f2, x, 2.5, 8.5));
    box(g, id, 18, 0.16, 0.16, 0xf8f7f2, 5, 3.85, 8.5);
    addEntranceFixture(g, id, 1, 4.25, 9.2, 0.38);
    addEntranceFixture(g, id, 9, 4.25, 9.2, 0.38);
    addSpillGlow(g, id, 4, 10.5, 22);
  }

  // ==================== 3B. EAST SHADE LAWN & STUDENT BENCHES (OPEN GREEN SPACE BESIDE KOEL CAFETERIA) ====================
  {
    const g = groupAt(748, 713, 2.98);

    // Subtle stone garden border framing an open green relaxation lawn
    box(g, null, 25.0, 0.12, 16.0, 0xd8d0be, 0, 0.06, 0);
    box(g, null, 23.6, 0.14, 14.6, 0x679447, 0, 0.09, 0, 0.94, 0.01);

    // Central circular paved stone garden seating hub with gentle cross footpaths
    cyl(g, null, 4.4, 0.16, 0xe2d9c6, 0, 0.1, 0, 20, 0.88, 0.02);
    box(g, null, 23.6, 0.15, 2.0, 0xe2d9c6, 0, 0.095, 0, 0.88, 0.02);
    box(g, null, 2.0, 0.15, 14.6, 0xe2d9c6, 0, 0.095, 0, 0.88, 0.02);

    // 4 Warm Teak-Wood & Dark-Iron Campus Benches arranged around the garden hub
    const teakMat = stdMat(0x8b5a2b, 0.72, 0.04);
    const ironMat = stdMat(0x27313d, 0.42, 0.62);
    const benchConfigs: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0, z: -5.2, rotY: 0 },
      { x: 0, z: 5.2, rotY: Math.PI },
      { x: -6.2, z: 0, rotY: Math.PI / 2 },
      { x: 6.2, z: 0, rotY: -Math.PI / 2 },
    ];
    benchConfigs.forEach(({ x, z, rotY }) => {
      const bg = new THREE.Group();
      bg.position.set(x, 0.16, z);
      bg.rotation.y = rotY;
      g.add(bg);
      // Bench seat planks
      box(bg, null, 2.7, 0.1, 0.62, teakMat, 0, 0.56, 0.04);
      // Angled backrest
      const back = box(bg, null, 2.7, 0.48, 0.09, teakMat, 0, 0.92, -0.26);
      back.rotation.x = -0.18;
      // Cast-iron legs & armrests
      [-1.08, 1.08].forEach((lx) => {
        box(bg, null, 0.1, 0.56, 0.54, ironMat, lx, 0.28, 0.02);
        box(bg, null, 0.1, 0.46, 0.08, ironMat, lx, 0.78, -0.24);
      });
    });

    // 4 Multi-Tier Shade Trees with trunks and lush rounded foliage canopies
    const trunkBrown = stdMat(0x6b4f35, 0.88, 0.02);
    const canopyLight = stdMat(0x4f843a, 0.84, 0.02);
    const canopyDeep = stdMat(0x3a6b2d, 0.86, 0.02);
    const shadeTrees: Array<[number, number, number]> = [
      [-8.8, -4.6, 1.08],
      [8.6, -4.4, 0.96],
      [-8.4, 4.8, 1.02],
      [8.8, 4.6, 1.12],
    ];
    shadeTrees.forEach(([tx, tz, sc], idx) => {
      cyl(g, null, 0.34 * sc, 3.2 * sc, trunkBrown, tx, 1.6 * sc, tz, 8);
      const crownA = new THREE.Mesh(new THREE.DodecahedronGeometry(2.55 * sc, 1), idx % 2 === 0 ? canopyLight : canopyDeep);
      geometries.push(crownA.geometry);
      crownA.position.set(tx, 4.3 * sc, tz);
      crownA.scale.set(1.12, 0.88, 1.1);
      add(crownA, g, null);

      const crownB = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75 * sc, 1), idx % 2 === 0 ? canopyDeep : canopyLight);
      geometries.push(crownB.geometry);
      crownB.position.set(tx + 0.85 * sc, 5.1 * sc, tz - 0.5 * sc);
      add(crownB, g, null);
    });

    // Low warm garden bollards along the lawn walkways
    [
      [-3.8, -3.8],
      [3.8, -3.8],
      [-3.8, 3.8],
      [3.8, 3.8],
    ].forEach(([bx, bz]) => {
      cyl(g, null, 0.11, 1.05, ironMat, bx, 0.58, bz, 8);
      box(g, null, 0.24, 0.22, 0.24, 0xfef3c7, bx, 1.15, bz);
    });
  }

  // ==================== 4. MAIN GATE (ANIMATED HINGED AUTOMATIC LEAVES) ====================
  let mainGateRig!: MainGateRig;
  {
    const g = groupAt(152, 465, -1.05);
    const id = 'gate';
    const c = 0xe8d9b8;
    [-1, 1].forEach((s) => {
      block(g, id, 'koel', 7, 10, 7, s * 15, -1, 0, 5, 0xe8d9b8);
      box(g, id, 5, 7, 6, c, s * 20.8, 3.5, -1);
      [11.4, 15.6].forEach((x) => {
        cyl(g, id, 1, 11, 0xf6f1e2, s * x, 5.5, 3.6, 12);
        box(g, id, 2.6, 0.7, 2.6, 0xe8d9b8, s * x, 0.35, 3.6);
      });
      box(g, id, 26, 2.4, 0.8, 0xd9ccaa, s * 36, 1.2, -1);
      for (let x = 24; x < 49; x += 1.6) {
        box(g, id, 0.18, 2.2, 0.18, 0x25262a, s * x, 3.5, -1, 0.35, 0.7);
      }
    });
    box(g, id, 39, 1, 10, 0xf0e6cc, 0, 11.5, 0.5);
    box(g, id, 36, 2.8, 8, c, 0, 13.4, 0.5);
    box(g, id, 38, 0.7, 9, 0xf0e6cc, 0, 15.1, 0.5);
    [-15.6, -11.4, 11.4, 15.6].forEach((x) => {
      box(g, id, 2.5, 0.5, 2.5, 0xf0e6cc, x, 10.75, 3.6);
      cyl(g, id, 1.25, 0.35, 0xf6f1e2, x, 0.9, 3.6);
    });
    [-1, 1].forEach((sd) => {
      box(g, null, 22, 1, 1.4, 0x4f6b37, sd * 32, 0.5, 8);
      box(g, null, 1.4, 1, 12, 0x4f6b37, sd * 21, 0.5, 9);
      box(g, null, 22, 0.15, 11, 0x7f9a52, sd * 32, 0.1, 2.6);
      cyl(g, id, 0.35, 1.4, 0xe3a92b, sd * 9.5, 0.7, 2.4, 8, 0.3, 0.6);
      box(g, id, 7, 0.25, 0.5, 0xb8a981, sd * 15, 5, 2.6);
      addEntranceFixture(g, id, sd * 13.5, 10.6, 4.7, 0.48);
    });
    sign(g, id, 'USHA MARTIN UNIVERSITY', 28, 2.4, 0, 13.4, 4.56, '#1B3FA0', '#E8D9B8');

    // Left & right gate hinge piers (center clear so vehicles drive smoothly through)
    [-9.5, 9.5].forEach((x) => {
      box(g, id, 1.5, 6.2, 1.5, c, x, 3.1, 0);
      box(g, id, 1.85, 0.38, 1.85, 0xf4ecd8, x, 6.35, 0);
    });

    // Gate open/close status indicator beacons on both hinge piers
    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    materials.push(indicatorMat);
    const beaconGeo = new THREE.SphereGeometry(0.32, 10, 8);
    geometries.push(beaconGeo);
    [-9.5, 9.5].forEach((x) => {
      const b = new THREE.Mesh(beaconGeo, indicatorMat);
      b.position.set(x, 6.85, 0);
      g.add(b);
    });

    // Hinged double wrought-iron gate leaves swinging inward into campus (-Z)
    const ironMat = stdMat(0x1b1e24, 0.34, 0.78);
    const brassMat = stdMat(0xd4a238, 0.28, 0.72);
    const buildGateLeaf = (side: -1 | 1): THREE.Group => {
      const leaf = new THREE.Group();
      leaf.position.set(side * 8.7, 0, 0);
      const dir = -side; // Left (-1) extends +X; Right (+1) extends -X
      const leafLen = 8.55;

      // Top, mid, and bottom rails + steel kickplate
      box(leaf, id, leafLen, 0.24, 0.22, ironMat, dir * (leafLen / 2), 4.65, 0);
      box(leaf, id, leafLen, 0.2, 0.2, ironMat, dir * (leafLen / 2), 2.85, 0);
      box(leaf, id, leafLen, 0.24, 0.22, ironMat, dir * (leafLen / 2), 0.95, 0);
      box(leaf, id, leafLen - 0.15, 0.85, 0.12, 0x262a32, dir * (leafLen / 2), 0.55, 0, 0.45, 0.65);

      // Hinge stile and meeting stile
      box(leaf, id, 0.24, 4.9, 0.24, ironMat, dir * 0.12, 2.5, 0);
      box(leaf, id, 0.22, 4.9, 0.22, ironMat, dir * (leafLen - 0.11), 2.5, 0);

      // Vertical wrought-iron pickets with brass spear tips
      const numPickets = 9;
      for (let i = 1; i <= numPickets; i++) {
        const px = dir * (i * (leafLen / (numPickets + 1)));
        const archBoost = Math.sin((i / (numPickets + 1)) * Math.PI) * 0.48;
        const pH = 4.45 + archBoost;
        box(leaf, id, 0.14, pH, 0.14, ironMat, px, pH / 2 + 0.15, 0);
        box(leaf, id, 0.2, 0.26, 0.2, brassMat, px, pH + 0.26, 0);
      }

      // Decorative brass university crest medallion on each leaf
      cyl(leaf, id, 0.62, 0.16, brassMat, dir * (leafLen * 0.52), 3.72, 0, 12).rotation.x = Math.PI / 2;

      g.add(leaf);
      return leaf;
    };

    const leftLeaf = buildGateLeaf(-1);
    const rightLeaf = buildGateLeaf(1);
    mainGateRig = {
      leftLeaf,
      rightLeaf,
      worldPos: new THREE.Vector3(WX(152), 0, WZ(465)),
      indicatorMat,
    };

    addSpillGlow(g, id, 0, 4, 24);
  }

  // ==================== 5. HUNDRU & GOMTI HOSTELS (NEW AUTHENTIC L-WING CHAMFERED CORNER ARCHITECTURE) ====================
  const buildAuthenticHostel = (id: string, px: number, py: number, yaw: number, wingLen: number, label: string) => {
    const g = groupAt(px, py, yaw);
    const wingH = 15.8; // 4 storeys (ground rusticated + 3 upper residential floors)
    const wingD = 9.2;
    const towerCoreH = 16.4; // Central chamfered entrance pavilion rises above wings
    const towerCrownH = 19.8; // Crown height including 3 open square sky-frames & chamfer piers

    const creamMat = stdMat(0xf4efe2, 0.84, 0.02);
    const roofMat = stdMat(0xdad2c3, 0.9, 0.02);
    const tanBaseMat = stdMat(0xdccbb6, 0.86, 0.02);
    const corniceMat = stdMat(0xc5b299, 0.82, 0.04);
    const trimWhiteMat = stdMat(0xfaf7f0, 0.78, 0.03);
    const chhajjaMat = stdMat(0xd2c2ac, 0.84, 0.03);
    const darkMetalMat = stdMat(0x1f2937, 0.35, 0.65);

    // Reflective dark teal-blue glass curtain wall (stairwell strips + atrium entrance matching photo)
    const tealGlassMat = new THREE.MeshStandardMaterial({
      color: 0x1d4d5e,
      emissive: new THREE.Color(0x9bd4e0),
      emissiveIntensity: 0.08,
      roughness: 0.16,
      metalness: 0.58,
    });
    materials.push(tealGlassMat);
    ensureLightTarget(id).facadeMaterials.push(tealGlassMat);

    const lobbyGlassMat = new THREE.MeshStandardMaterial({
      color: 0x163d4b,
      emissive: new THREE.Color(0xffdfa3),
      emissiveIntensity: 0.16,
      roughness: 0.14,
      metalness: 0.52,
    });
    materials.push(lobbyGlassMat);
    ensureLightTarget(id).facadeMaterials.push(lobbyGlassMat);

    const roomWinMat = new THREE.MeshStandardMaterial({
      color: 0x263f4d,
      emissive: new THREE.Color(0xffdfa6),
      emissiveIntensity: 0,
      roughness: 0.24,
      metalness: 0.36,
    });
    materials.push(roomWinMat);
    ensureLightTarget(id).facadeMaterials.push(roomWinMat);

    // Shift entire L-hostel slightly forward along +Z so front portico aligns cleanly with Hostel Road
    const zApex = 9.0;
    const towerW = 11.4;
    const towerD = 8.4;
    const towerFrontZ = zApex + towerD / 2;

    // ---- 1) TWO SYMMETRICAL 4-STOREY L-SHAPED RESIDENTIAL WINGS (42° open V/L-plan, NO old courtyard box!) ----
    const wingAngle = 0.73; // ~42° back-left & back-right -> crisp ~96° architectural L-shape matching photo!
    const winGeo = new THREE.BoxGeometry(2.15, 1.75, 0.24);
    const frameGeo = new THREE.BoxGeometry(2.45, 2.02, 0.2);
    const mullionGeo = new THREE.BoxGeometry(0.1, 1.8, 0.28);
    const chhajjaGeo = new THREE.BoxGeometry(2.72, 0.24, 0.85);
    const apronGeo = new THREE.BoxGeometry(2.2, 0.68, 0.14);
    geometries.push(winGeo, frameGeo, mullionGeo, chhajjaGeo, apronGeo);

    ([-1, 1] as const).forEach((sd) => {
      const wing = new THREE.Group();
      // Anchor each wing cleanly into the rear flank of the central chamfered entrance pavilion, sweeping back-left & back-right (-Z)
      wing.position.set(sd * (towerW / 2 + 1.1), 0, zApex - 0.15);
      wing.rotation.y = sd * wingAngle;
      g.add(wing);

      const cx = sd * (wingLen / 2);
      // Main 4-storey cream stucco wing hull + flat roof slab
      box(wing, id, wingLen, wingH, wingD, creamMat, cx, wingH / 2, 0);
      box(wing, id, wingLen - 0.5, 0.2, wingD - 0.5, roofMat, cx, wingH + 0.05, 0);

      // Warm sandstone-tan rusticated ashlar ground floor cladding + horizontal ashlar grooves
      const gfH = 4.1;
      box(wing, id, wingLen + 0.28, gfH, wingD + 0.28, tanBaseMat, cx, gfH / 2, 0);
      [1.05, 2.1, 3.15].forEach((gy) => {
        box(wing, id, wingLen + 0.34, 0.08, wingD + 0.34, corniceMat, cx, gy, 0);
      });
      // Projecting cornice molding belt separating ground floor from upper cream floors
      box(wing, id, wingLen + 0.65, 0.36, wingD + 0.65, corniceMat, cx, gfH + 0.14, 0);

      // Upper roofline cornice + crisp parapet walls
      box(wing, id, wingLen + 0.7, 0.32, wingD + 0.7, corniceMat, cx, wingH - 0.1, 0);
      box(wing, id, wingLen + 0.25, 0.9, 0.48, creamMat, cx, wingH + 0.45, wingD / 2 - 0.14);
      box(wing, id, wingLen + 0.25, 0.9, 0.48, creamMat, cx, wingH + 0.45, -wingD / 2 + 0.14);
      box(wing, id, 0.48, 0.9, wingD + 0.25, creamMat, sd * (wingLen - 0.14), wingH + 0.45, 0);

      // Raised far-end corner stairwell parapet bulkhead (visible on far right edge of reference photo!)
      box(wing, id, 4.4, 2.6, wingD + 0.15, creamMat, sd * (wingLen - 2.2), wingH + 1.3, 0);
      box(wing, id, 4.75, 0.32, wingD + 0.5, corniceMat, sd * (wingLen - 2.2), wingH + 2.65, 0);

      // 6 uniform residential window bays along BOTH front (+Z) & rear (-Z) wing facades across all 4 floors!
      const bays = 6;
      const startX = sd * 3.1;
      const endX = sd * (wingLen - 2.2);
      for (let i = 0; i < bays; i++) {
        const bx = startX + ((endX - startX) * i) / (bays - 1);
        for (let fl = 0; fl < 4; fl++) {
          const wy = fl === 0 ? 2.15 : 4.2 + (fl - 1) * 3.65 + 1.95;
          ([-1, 1] as const).forEach((faceZ) => {
            const fz = faceZ * (wingD / 2 + 0.08);
            const frm = new THREE.Mesh(frameGeo, trimWhiteMat);
            frm.position.set(bx, wy, fz);
            add(frm, wing, id);

            const wGlass = new THREE.Mesh(winGeo, roomWinMat);
            wGlass.position.set(bx, wy, fz + faceZ * 0.04);
            add(wGlass, wing, id);

            // 3-pane vertical white mullions
            for (const mx of [-0.36, 0.36]) {
              const mul = new THREE.Mesh(mullionGeo, trimWhiteMat);
              mul.position.set(bx + mx, wy, fz + faceZ * 0.06);
              add(mul, wing, id);
            }

            // Prominent projecting taupe sunshade chhajja over every window (signature rhythm in photo!)
            const ch = new THREE.Mesh(chhajjaGeo, chhajjaMat);
            ch.position.set(bx, wy + 1.12, faceZ * (wingD / 2 + 0.42));
            add(ch, wing, id);

            // Decorative framed sill apron panel on upper floors
            if (fl >= 1) {
              const ap = new THREE.Mesh(apronGeo, corniceMat);
              ap.position.set(bx, wy - 1.38, faceZ * (wingD / 2 + 0.05));
              add(ap, wing, id);
            }
          });
        }
      }

      // Compact rooftop water tanks tucked discreetly behind parapet
      rooftop(wing, id, sd * (wingLen * 0.56), wingH, 0, wingLen * 0.42, wingD * 0.65);
    });

    // ---- 2) TALL CENTRAL 3-BAY CHAMFERED ENTRANCE PAVILION (RISES ABOVE SIDE WINGS) ----
    box(g, id, towerW, towerCoreH, towerD, creamMat, 0, towerCoreH / 2, zApex);
    box(g, id, towerW - 0.5, 0.22, towerD - 0.5, roofMat, 0, towerCoreH + 0.06, zApex);
    // Ground-floor rusticated stone ashlar base on central tower
    box(g, id, towerW + 0.34, 4.3, towerD + 0.24, tanBaseMat, 0, 2.15, zApex);
    [1.08, 2.16, 3.24, 4.28].forEach((gy) => {
      box(g, id, towerW + 0.44, 0.09, towerD + 0.32, corniceMat, 0, gy, zApex);
    });
    // Horizontal cornice band above ground floor
    box(g, id, towerW + 0.68, 0.34, towerD + 0.55, corniceMat, 0, 4.46, zApex);

    // 3 vertical window bays on Floors 2, 3, 4 of the central entrance tower (exact match to photo)
    const bayXs = [-3.55, 0, 3.55];
    for (let fl = 0; fl < 3; fl++) {
      const fy = 5.95 + fl * 3.45;
      bayXs.forEach((bx) => {
        box(g, id, 2.5, 2.02, 0.22, trimWhiteMat, bx, fy + 1.0, towerFrontZ + 0.04);
        box(g, id, 2.16, 1.68, 0.26, roomWinMat, bx, fy + 1.0, towerFrontZ + 0.06);
        [-0.38, 0.38].forEach((mx) => {
          box(g, id, 0.09, 1.72, 0.3, trimWhiteMat, bx + mx, fy + 1.0, towerFrontZ + 0.08);
        });
        // Projecting taupe sunshade chhajja over each center bay window
        box(g, id, 2.74, 0.26, 0.84, chhajjaMat, bx, fy + 2.15, towerFrontZ + 0.38);
        // Framed recessed plaster sill panel underneath
        box(g, id, 2.25, 0.7, 0.14, corniceMat, bx, fy - 0.38, towerFrontZ + 0.04);
      });
    }

    // ---- 3) 3 ICONIC OPEN SQUARE SKY-FRAME PARAPET CUTOUTS AT CROWN OF CENTRAL TOWER ----
    const atticZ = towerFrontZ - 0.38;
    // Top crown beam + projecting taupe cornice cap
    box(g, id, towerW + 0.35, 0.52, 0.88, creamMat, 0, towerCrownH - 0.26, atticZ);
    box(g, id, towerW + 0.82, 0.28, 1.14, corniceMat, 0, towerCrownH + 0.12, atticZ);
    // 4 solid cream vertical piers framing 3 crisp OPEN square sky windows ([ ] [ ] [ ])!
    [-5.25, -1.78, 1.78, 5.25].forEach((pxPier) => {
      box(g, id, 1.1, towerCrownH - towerCoreH, 0.82, creamMat, pxPier, (towerCoreH + towerCrownH) / 2, atticZ);
    });
    // Molded taupe interior sill & lintel trims inside each of the 3 open sky-frame squares
    bayXs.forEach((bx) => {
      box(g, id, 2.58, 0.18, 0.9, corniceMat, bx, towerCoreH + 0.09, atticZ);
      box(g, id, 2.58, 0.18, 0.9, corniceMat, bx, towerCrownH - 0.56, atticZ);
    });

    // ---- 4) LEFT & RIGHT ANGLED CHAMFERED STAIRWELL PIERS WITH FULL-HEIGHT TEAL GLASS STRIPS ----
    ([-1, 1] as const).forEach((sd) => {
      const chamfer = new THREE.Group();
      chamfer.position.set(sd * (towerW / 2 + 1.5), 0, zApex + 1.55);
      chamfer.rotation.y = sd * 0.44;
      g.add(chamfer);

      // Full-height cream stucco chamfered tower rising to exact crown height (19.8m)
      box(chamfer, id, 4.1, towerCrownH, 4.2, creamMat, 0, towerCrownH / 2, 0);
      box(chamfer, id, 4.55, 0.32, 4.65, corniceMat, 0, towerCrownH + 0.12, 0);
      // Rusticated sandstone ground floor on chamfer pier
      box(chamfer, id, 4.3, 4.3, 4.4, tanBaseMat, 0, 2.15, 0);
      box(chamfer, id, 4.52, 0.32, 4.62, corniceMat, 0, 4.46, 0);
      // Signature tall vertical dark teal-blue reflective glass curtain strip!
      box(chamfer, id, 1.55, 13.8, 0.3, tealGlassMat, 0, 12.1, 2.12);
      // Matching lower vertical teal glass window on ground floor
      box(chamfer, id, 1.55, 3.1, 0.3, tealGlassMat, 0, 2.25, 2.22);
      // Crisp horizontal white aluminum mullions across the tall stairwell glass
      for (let my = 6.2; my <= 18.0; my += 2.75) {
        box(chamfer, id, 1.62, 0.11, 0.36, trimWhiteMat, 0, my, 2.14);
      }
      // Signature open awning glass ventilator pane tilted slightly outward on Floor 2 (exact detail from photo!)
      const awning = box(chamfer, id, 1.48, 1.25, 0.12, tealGlassMat, 0, 8.15, 2.38);
      awning.rotation.x = -0.34;
    });

    // ---- 5) GRAND NEOCLASSICAL 4-COLUMN FRONT ENTRANCE PORTICO ----
    const porticoZ = towerFrontZ + 2.35;
    // Tall double-height dark teal-blue reflective glass atrium lobby behind columns
    box(g, id, 5.8, 5.3, 0.38, lobbyGlassMat, 0, 2.65, towerFrontZ + 0.12);
    // Dark charcoal glass mullion grid & automatic glass entry doors
    box(g, id, 6.05, 0.16, 0.46, darkMetalMat, 0, 2.6, towerFrontZ + 0.18);
    [-1.4, 0, 1.4].forEach((dx) => {
      box(g, id, 0.14, 5.3, 0.46, darkMetalMat, dx, 2.65, towerFrontZ + 0.18);
    });
    // Blue university hostel notice board mounted on right ground-floor pier (from photo)
    box(g, id, 1.05, 1.35, 0.12, 0x1d4ed8, 3.95, 2.15, towerFrontZ + 0.24);
    box(g, id, 0.85, 0.72, 0.14, 0xeff6ff, 3.95, 2.2, towerFrontZ + 0.26);

    // Stepped stone portico plinth & approach steps
    box(g, id, 13.0, 0.34, 5.2, 0xded4c3, 0, 0.17, porticoZ);
    box(g, id, 13.7, 0.2, 5.8, 0xc9beaa, 0, 0.08, porticoZ + 0.3);

    // 4 Tall Fluted Cream-White Columns across front of portico (exact spacing from photo!)
    [-5.05, -1.88, 1.88, 5.05].forEach((cx) => {
      box(g, id, 1.28, 0.62, 1.28, trimWhiteMat, cx, 0.62, porticoZ + 1.85);
      cyl(g, id, 0.44, 4.75, trimWhiteMat, cx, 3.25, porticoZ + 1.85, 12);
      box(g, id, 1.25, 0.4, 1.25, trimWhiteMat, cx, 5.68, porticoZ + 1.85);
    });

    // Tiered cream-and-taupe portico cornice slab roof
    box(g, id, 13.0, 0.78, 5.1, creamMat, 0, 6.18, porticoZ + 0.22);
    box(g, id, 13.6, 0.32, 5.6, corniceMat, 0, 6.68, porticoZ + 0.26);
    box(g, id, 14.1, 0.24, 6.0, trimWhiteMat, 0, 6.94, porticoZ + 0.3);

    // ---- 6) BOLD RED FREESTANDING PORTICO LETTERS ("GOMTI" / "HUNDRU") ----
    const letterTex = createSignTexture(label, 9.2, 2.0, '#C81E2B', anisotropy, undefined);
    textures.push(letterTex);
    const letterMat = new THREE.MeshStandardMaterial({
      map: letterTex,
      emissiveMap: letterTex,
      emissive: new THREE.Color(0xff4d5a),
      emissiveIntensity: 0.22,
      transparent: true,
      alphaTest: 0.2,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    materials.push(letterMat);
    ensureLightTarget(id).signMaterials.push(letterMat);
    const signGeo = new THREE.PlaneGeometry(8.4, 1.9);
    geometries.push(signGeo);
    const signMesh = new THREE.Mesh(signGeo, letterMat);
    signMesh.position.set(0, 8.0, porticoZ + 2.45);
    add(signMesh, g, id);
    box(g, id, 7.2, 0.14, 0.16, 0x334155, 0, 7.16, porticoZ + 2.32);

    // Ornamental dwarf palms, trimmed hedges & black vintage lamppost flanking entrance (from photo)
    ([-7.4, 7.4] as const).forEach((pxSide) => {
      cyl(g, null, 0.13, 2.4, 0x7c5c3e, pxSide, 1.2, porticoZ + 2.2, 7);
      const palmCrown = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.75, 7), stdMat(0x4b7d3b, 0.8));
      geometries.push(palmCrown.geometry);
      palmCrown.position.set(pxSide, 2.9, porticoZ + 2.2);
      add(palmCrown, g, null);
      box(g, null, 2.5, 0.8, 1.05, 0x3f6b32, pxSide, 0.4, porticoZ + 1.1);
    });
    // Vintage black lamp post on right side of entrance plaza
    cyl(g, null, 0.08, 4.4, darkMetalMat, 9.2, 2.2, porticoZ + 1.6, 8);
    box(g, null, 0.45, 0.6, 0.45, 0xfef3c7, 9.2, 4.6, porticoZ + 1.6);

    addEntranceFixture(g, id, -3.5, 5.62, porticoZ + 1.4, 0.38);
    addEntranceFixture(g, id, 3.5, 5.62, porticoZ + 1.4, 0.38);
    addSpillGlow(g, id, 0, porticoZ + 3.4, 24);
  };
  buildAuthenticHostel('hundru', 402, 164, -1.42, 22.0, 'HUNDRU');
  buildAuthenticHostel('gomti', 506, 288, -0.80, 22.0, 'GOMTI');

  // ==================== 6. CENTRAL LIBRARY (3 FLOORS, BODY ROTATED LEFT, ENTRY GATE DIRECTION PRESERVED) ====================
  {
    const g = groupAt(439, 236, -1.08);
    const id = 'library';

    // Rotate main 3-storey reading hall & terracotta gable roof 90° to the left while keeping the front entry gate on +Z (-1.08)!
    const bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 0, -1);
    bodyGroup.rotation.y = Math.PI / 2;
    g.add(bodyGroup);

    // 3 matching sandstone floors (3 × 4.6m = 13.8m) with crisp floor cornice stringcourses
    block(bodyGroup, id, 'koel', 34, 13.8, 24, 0, 0, 0, 4.6);
    [4.6, 9.2, 13.8].forEach((fy) => {
      box(bodyGroup, id, 34.8, 0.38, 24.8, 0xf3ead6, 0, fy, 0);
    });
    // Signature pitched terracotta gable roof elevated cleanly atop the 3rd floor
    gable(bodyGroup, id, 37, 27, 6.2, 0xb4503c, 0, 13.8, 0);
    box(bodyGroup, id, 38, 0.35, 0.5, 0x8e3b2d, 0, 20.0, 0);

    // Entry gate portico kept cleanly on the ORIGINAL road-facing direction (+Z of g, yaw = -1.08)
    box(g, id, 18, 0.8, 5, 0xf1e8d4, 0, 6, 17.8);
    for (let x = -8; x <= 8; x += 4) {
      cyl(g, id, 0.45, 6, 0xf6f0e0, x, 3, 19.4);
      box(g, id, 1.2, 0.35, 1.2, 0xf6f0e0, x, 5.5, 19.4);
    }
    [0, 1, 2].forEach((i) => box(g, id, 19 - i, 0.3, 5 - i * 1.3, 0xc9c2b2, 0, 0.15 + i * 0.3, 19.8 - i * 0.6));
    sign(g, id, 'CENTRAL LIBRARY', 15, 1.9, 0, 7.4, 20.4, '#7C2D12', '#F7EFE1');
    addEntranceFixture(g, id, -4, 5.4, 19.4, 0.38);
    addEntranceFixture(g, id, 4, 5.4, 19.4, 0.38);
    addSpillGlow(g, id, 0, 20.5, 22);
  }

  // ==================== 7. AMANAT NURSING & HEALTH BLOCK (ROTATED SLIGHTLY LEFT & SHIFTED SLIGHTLY BACKWARD) ====================
  {
    const g = groupAt(982, 492, -1.72);
    const id = 'amanat';
    block(g, id, 'amanat', 38, 15.2, 20, 0, 0, 0, 3.8, 0xcfd6d4);
    parapet(g, id, 38, 20, 0, 15.2, 0, 0xe8efee);
    // Central teal glass stairwell atrium
    block(g, id, 'blue', 7.4, 16.8, 2.6, 0, 10.6, 0, 3.8, 0xdbe6e5);
    box(g, id, 9.2, 0.9, 3.6, 0xf4f7f6, 0, 17.2, 10.6);
    // Cantilevered ambulance/clinical entrance canopy
    box(g, id, 12, 0.7, 6.2, 0xf2f6f5, 0, 4.6, 13.6);
    [-5.2, 5.2].forEach((x) => cyl(g, id, 0.38, 4.6, 0xe2ebea, x, 2.3, 16.2));
    [0, 1].forEach((i) => box(g, id, 13 - i * 1.2, 0.25, 3.4 - i * 1.1, 0xc8d0ce, 0, 0.125 + i * 0.25, 16.2 - i * 0.5));
    // Rooftop utility housing
    rooftop(g, id, 2, 15.2, 0, 26, 16);
    sign(g, id, 'AMANAT BLOCK', 13, 1.9, 0, 5.9, 16.8, '#0F766E', '#F4F7F6');
    addEntranceFixture(g, id, -3.5, 4.15, 16, 0.38);
    addEntranceFixture(g, id, 3.5, 4.15, 16, 0.38);
    addSpillGlow(g, id, 0, 16, 22);
  }

  // ==================== 8. ENGINEERING WORKSHOP (3 FLOORS, ROAD-FACING WITH SIGNATURE PITCHED ROOF) ====================
  {
    const g = groupAt(620, 665, 2.76);
    const id = 'workshop';
    // 3 matching industrial-academic storeys (3 × 4.2m = 12.6m)
    block(g, id, 'hostel', 26, 12.6, 11, 0, 0, 0, 4.2);
    // Crisp floor cornice bands separating Floors 1, 2, 3
    [4.2, 8.4].forEach((fy) => {
      box(g, id, 26.7, 0.34, 11.7, 0xe8e2d5, 0, fy, 0);
    });
    // Signature pitched metallic-slate gable roof elevated atop 3rd floor
    gable(g, id, 27.2, 12.2, 2.6, 0x8f979d, 0, 12.6, 0);
    box(g, id, 27.6, 0.38, 12.6, 0x5c6670, 0, 12.6, 0);
    // Ground-floor industrial bay doors + protective rain canopy
    [-7.5, 0, 7.5].forEach((x) => box(g, id, 4.0, 3.4, 0.3, 0x475569, x, 1.7, 5.6, 0.5, 0.4));
    box(g, id, 23.6, 0.32, 1.6, 0x64748b, 0, 3.9, 6.2, 0.45, 0.45);
    sign(g, id, 'WORKSHOP', 10.5, 1.7, 0, 4.9, 6.6, '#1E293B', '#E2E8F0');
    addEntranceFixture(g, id, -5, 3.7, 6.6, 0.34);
    addEntranceFixture(g, id, 5, 3.7, 6.6, 0.34);
    addSpillGlow(g, id, 0, 8.2, 18);
  }

  // ==================== 8B. AUTHENTIC TIMBER NESCAFE KIOSK (ROTATED TO RIGHT SIDE) ====================
  {
    const g = groupAt(484, 362, 1.52);
    const id = 'nescafe';

    const makeCanvasTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      draw(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.anisotropy = anisotropy;
      tex.colorSpace = THREE.SRGBColorSpace;
      textures.push(tex);
      return tex;
    };

    // Rich vertical timber wood-plank texture matching photo
    const woodTex = makeCanvasTex(256, 256, (ctx, cw, ch) => {
      const grad = ctx.createLinearGradient(0, 0, cw, 0);
      grad.addColorStop(0, '#5a3116');
      grad.addColorStop(0.5, '#73401d');
      grad.addColorStop(1, '#522c13');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      for (let x = 0; x < cw; x += 22) {
        ctx.fillStyle = 'rgba(26, 12, 4, 0.36)';
        ctx.fillRect(x, 0, 2, ch);
        ctx.fillStyle = 'rgba(180, 112, 54, 0.14)';
        ctx.fillRect(x + 3, 0, 5, ch);
      }
    });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.06 });
    materials.push(woodMat);

    // Raised concrete & white stone plinth platform
    box(g, id, 9.6, 0.52, 6.8, 0xf1f5f9, 0, 0.26, 0.45);
    box(g, id, 9.8, 0.16, 7.0, 0x9ca3af, 0, 0.56, 0.45);

    // Main timber kiosk cabin
    const cabinW = 7.8;
    const cabinH = 3.85;
    const cabinD = 4.8;
    box(g, id, cabinW, cabinH, cabinD, woodMat, 0, 0.62 + cabinH / 2, -0.1);

    // Glowing cafe counter serving window on front-left (matching Maggi/coffee shelves + glass display chiller)
    const counterTex = makeCanvasTex(384, 256, (ctx, cw, ch) => {
      // Warm glowing interior
      const bg = ctx.createLinearGradient(0, 0, 0, ch);
      bg.addColorStop(0, '#2a1d13');
      bg.addColorStop(0.42, '#4a321e');
      bg.addColorStop(0.45, '#f5ead6');
      bg.addColorStop(1, '#b8d4e0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);
      // Stocked yellow Maggi & coffee jar rows on upper shelves
      for (let row = 0; row < 3; row++) {
        const sy = 16 + row * 28;
        ctx.fillStyle = '#1f1712';
        ctx.fillRect(10, sy + 22, cw - 20, 4);
        for (let col = 0; col < 14; col++) {
          ctx.fillStyle = (col + row) % 3 === 0 ? '#dc2626' : '#facc15';
          ctx.fillRect(14 + col * 25, sy, 19, 20);
        }
      }
      // Mid serving opening & counter
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 112, cw, 8);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(12, 120, cw - 24, 52);
      // Lower glass display chiller with snacks
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 170, cw, 8);
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(14, 178, cw - 28, 66);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6'][i % 4];
        ctx.fillRect(24 + i * 54, 196, 36, 22);
      }
    });
    const counterMat = new THREE.MeshStandardMaterial({
      map: counterTex,
      emissiveMap: counterTex,
      emissive: new THREE.Color(0xfff1d6),
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.18,
    });
    materials.push(counterMat);
    ensureLightTarget(id).facadeMaterials.push(counterMat);

    // Black aluminum serving window frame + glass interior
    box(g, id, 4.7, 2.95, 0.26, 0x111827, -1.05, 2.45, cabinD / 2 - 0.05);
    const winPlaneGeo = new THREE.PlaneGeometry(4.35, 2.62);
    geometries.push(winPlaneGeo);
    const winPlane = new THREE.Mesh(winPlaneGeo, counterMat);
    winPlane.position.set(-1.05, 2.45, cabinD / 2 + 0.1);
    add(winPlane, g, id);
    // Metallic vent grille under serving window
    box(g, id, 2.0, 0.34, 0.12, 0xcbd5e1, -1.8, 0.85, cabinD / 2 + 0.02);

    // Iconic circular sky-blue backlit "NESCAFE Freshly brewed coffee" medallion on right wood wall
    const discTex = makeCanvasTex(256, 256, (ctx, cw, ch) => {
      const grad = ctx.createRadialGradient(cw / 2, ch / 2, 14, cw / 2, ch / 2, cw / 2);
      grad.addColorStop(0, '#bfdbfe');
      grad.addColorStop(0.65, '#60a5fa');
      grad.addColorStop(1, '#2563eb');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cw / 2, ch / 2, cw / 2 - 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NESCAFÉ', cw / 2, 110);
      ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Freshly brewed', cw / 2, 148);
      ctx.fillText('coffee', cw / 2, 174);
    });
    const discMat = new THREE.MeshStandardMaterial({
      map: discTex,
      emissiveMap: discTex,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    materials.push(discMat);
    ensureLightTarget(id).signMaterials.push(discMat);
    const medGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.16, 24);
    medGeo.rotateX(Math.PI / 2);
    geometries.push(medGeo);
    const medallion = new THREE.Mesh(medGeo, [stdMat(0xe2e8f0, 0.4), discMat, discMat]);
    medallion.position.set(2.45, 3.05, cabinD / 2 + 0.05);
    add(medallion, g, id);

    // "SELFIE SPOT" plaque beneath medallion
    sign(g, id, 'SELFIE SPOT', 1.25, 0.34, 2.45, 1.98, cabinD / 2 + 0.04, '#f8fafc', '#1e293b');

    // Dark-green right side branding panel ("Let's meet over coffee")
    const sideBrandTex = makeCanvasTex(256, 256, (ctx, cw, ch) => {
      ctx.fillStyle = '#1b4332';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NESCAFÉ', cw / 2, 54);
      ctx.fillStyle = '#facc15';
      ctx.font = 'italic 600 28px Georgia, serif';
      ctx.fillText("Let's meet", cw / 2, 128);
      ctx.fillText('over coffee', cw / 2, 164);
    });
    const sideBrandMat = new THREE.MeshStandardMaterial({ map: sideBrandTex, roughness: 0.6 });
    materials.push(sideBrandMat);
    const sideGeo = new THREE.PlaneGeometry(3.2, 3.2);
    geometries.push(sideGeo);
    const sidePanel = new THREE.Mesh(sideGeo, sideBrandMat);
    sidePanel.rotation.y = Math.PI / 2;
    sidePanel.position.set(cabinW / 2 + 0.05, 2.5, -0.3);
    add(sidePanel, g, id);

    // Overhanging Charcoal-Black Corrugated Hipped Canopy Roof + Crisp White Underside Soffit
    const roofBaseY = 4.52;
    box(g, id, 10.6, 0.16, 7.8, 0xf8fafc, 0, roofBaseY, 0.55); // White soffit overhang
    // Sloped dark charcoal hipped roof pyramid
    const roofGeo = new THREE.ConeGeometry(7.2, 1.85, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.08, 1.0, 0.8);
    geometries.push(roofGeo);
    const roofMat = stdMat(0x1b2128, 0.46, 0.45);
    const roofMesh = new THREE.Mesh(roofGeo, roofMat);
    roofMesh.position.set(0, roofBaseY + 0.98, 0.55);
    add(roofMesh, g, id);
    // Dark metal eave fascia trim
    box(g, id, 10.8, 0.24, 7.95, 0x111827, 0, roofBaseY + 0.12, 0.55);

    // Recessed warm soffit downlights under roof overhang
    [-3.6, -1.2, 1.2, 3.6].forEach((lx) => {
      addEntranceFixture(g, id, lx, roofBaseY - 0.1, 3.55, 0.18);
    });

    // Prominent rooftop "NESCAFÉ" black-and-white fascia signboard with red accent mark
    const topSignTex = makeCanvasTex(512, 140, (ctx, cw, ch) => {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 84px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NESCAFE', cw / 2 - 4, ch / 2 + 6);
      // Iconic red accent dash above E
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(cw * 0.78, 22);
      ctx.lineTo(cw * 0.85, 16);
      ctx.lineTo(cw * 0.82, 44);
      ctx.lineTo(cw * 0.75, 44);
      ctx.closePath();
      ctx.fill();
    });
    const topSignMat = new THREE.MeshStandardMaterial({
      map: topSignTex,
      emissiveMap: topSignTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });
    materials.push(topSignMat);
    ensureLightTarget(id).signMaterials.push(topSignMat);
    const topSignGeo = new THREE.BoxGeometry(4.6, 1.15, 0.24);
    geometries.push(topSignGeo);
    const topSign = new THREE.Mesh(topSignGeo, [
      stdMat(0x0f172a), stdMat(0x0f172a), stdMat(0x0f172a), stdMat(0x0f172a), topSignMat, topSignMat,
    ]);
    topSign.position.set(-0.6, roofBaseY + 0.88, 3.92);
    add(topSign, g, id);

    // Festive Orange & Yellow Marigold Garland (Toran) draped in scalloped swags along front eave!
    const marigoldOrange = stdMat(0xf97316, 0.75);
    const marigoldYellow = stdMat(0xfacc15, 0.75);
    const flowerGeo = new THREE.SphereGeometry(0.18, 7, 6);
    geometries.push(flowerGeo);
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      const xStart = -4.8 + sIdx * 2.4;
      for (let k = 0; k <= 7; k++) {
        const tFrac = k / 7;
        const fx = xStart + tFrac * 2.4;
        const sag = Math.sin(tFrac * Math.PI) * 0.62;
        const fMesh = new THREE.Mesh(flowerGeo, (k + sIdx) % 2 === 0 ? marigoldOrange : marigoldYellow);
        fMesh.position.set(fx, roofBaseY - 0.08 - sag, 4.46);
        g.add(fMesh);
      }
    }

    // Freestanding Black-Framed Promotional Menu Standee on front-left (matches photo)
    const menuTex = makeCanvasTex(192, 320, (ctx, cw, ch) => {
      // Top blue cold coffee panel
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(0, 0, cw, ch * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('CHILL KARO', cw / 2, 46);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(cw / 2 - 22, 68, 44, 68);
      // Bottom yellow Maggi panel
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, ch * 0.5, cw, ch * 0.5);
      ctx.fillStyle = '#b91c1c';
      ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('MASALA', cw / 2, ch * 0.7);
      ctx.fillText('MAGGI', cw / 2, ch * 0.82);
    });
    const menuMat = new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.4 });
    materials.push(menuMat);
    box(g, id, 1.85, 2.75, 0.16, 0x111827, -5.85, 1.65, 3.15);
    const menuPlaneGeo = new THREE.PlaneGeometry(1.62, 2.5);
    geometries.push(menuPlaneGeo);
    const menuPlane = new THREE.Mesh(menuPlaneGeo, menuMat);
    menuPlane.position.set(-5.85, 1.65, 3.25);
    add(menuPlane, g, id);
    [-6.65, -5.05].forEach((sx) => box(g, id, 0.12, 0.5, 0.85, 0x111827, sx, 0.25, 3.15));

    // Potted green palms flanking the kiosk plinth (matches photo)
    [[-4.9, 4.1], [-3.2, 4.1], [3.6, 4.1]].forEach(([pxPot, pzPot]) => {
      cyl(g, null, 0.32, 0.52, 0x374151, pxPot, 0.26, pzPot, 8);
      const bushGeo = new THREE.ConeGeometry(0.72, 1.35, 7);
      geometries.push(bushGeo);
      const bush = new THREE.Mesh(bushGeo, stdMat(0x2f7d32, 0.78));
      bush.position.set(pxPot, 1.15, pzPot);
      add(bush, g, null);
    });

    addSpillGlow(g, id, 0, 4.2, 15);
  }

  // ==================== 8C. "I ❤️ UMU" SELFIE MONUMENT (SLIGHTLY FORWARD & LEFT TOWARD PLAZA) ====================
  {
    const g = groupAt(520, 340, -1.24);
    const id = 'gomti';

    // Two-tier stepped travertine & dark granite selfie plinth
    box(g, id, 15.2, 0.36, 4.4, 0xd6cfc2, 0, 0.18, 0);
    box(g, id, 13.8, 0.52, 3.2, 0x262d38, 0, 0.62, 0);
    box(g, id, 14.0, 0.14, 3.4, 0xe8e2d5, 0, 0.92, 0);

    // Landscaped planter boxes flanking the monument
    [-8.4, 8.4].forEach((pxP) => {
      box(g, null, 1.8, 0.62, 2.2, 0xd6cfc2, pxP, 0.31, 0);
      box(g, null, 1.5, 0.75, 1.8, 0x3b7a38, pxP, 0.85, 0);
    });

    // Architectural crisp white front + UMU navy side depth material so I ❤️ UMU pops cleanly in daylight & night
    const letterWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff4e0),
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.1,
    });
    const letterNavySideMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.32,
      metalness: 0.2,
    });
    materials.push(letterWhiteMat, letterNavySideMat);
    ensureLightTarget(id).signMaterials.push(letterWhiteMat);
    const letterBoxMats = [
      letterNavySideMat,
      letterNavySideMat,
      letterNavySideMat,
      letterNavySideMat,
      letterWhiteMat,
      letterWhiteMat,
    ];

    // Glossy vibrant crimson 3D Heart material with glowing red night luminescence
    const heartRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.42,
      roughness: 0.18,
      metalness: 0.16,
    });
    materials.push(heartRedMat);
    ensureLightTarget(id).signMaterials.push(heartRedMat);

    const baseY = 0.99;
    const letterD = 0.78;
    const stroke = 0.56;
    const letterH = 3.35;

    // Letter "I" at x = -4.95
    box(g, id, 0.66, letterH, letterD, letterBoxMats, -4.95, baseY + letterH / 2, 0);
    box(g, id, 1.72, 0.46, letterD, letterBoxMats, -4.95, baseY + 0.23, 0);
    box(g, id, 1.72, 0.46, letterD, letterBoxMats, -4.95, baseY + letterH - 0.23, 0);

    // True Extruded 3D Heart "❤️" at x = -2.15
    const heartShape = new THREE.Shape();
    heartShape.moveTo(0, -1.3);
    heartShape.bezierCurveTo(0.25, -1.04, 1.62, -0.1, 1.62, 0.82);
    heartShape.bezierCurveTo(1.62, 1.54, 0.98, 1.78, 0.46, 1.58);
    heartShape.bezierCurveTo(0.18, 1.44, 0.04, 1.18, 0, 0.98);
    heartShape.bezierCurveTo(-0.04, 1.18, -0.18, 1.44, -0.46, 1.58);
    heartShape.bezierCurveTo(-0.98, 1.78, -1.62, 1.54, -1.62, 0.82);
    heartShape.bezierCurveTo(-1.62, -0.1, -0.25, -1.04, 0, -1.3);
    const heartGeo = new THREE.ExtrudeGeometry(heartShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.13,
      bevelSize: 0.11,
      bevelSegments: 3,
      curveSegments: 16,
    });
    heartGeo.center();
    geometries.push(heartGeo);
    const heartMesh = new THREE.Mesh(heartGeo, heartRedMat);
    heartMesh.position.set(-2.15, baseY + 1.72, 0);
    add(heartMesh, g, id);

    // Helper for crisp 3D "U"
    const buildLetterU = (cx: number) => {
      box(g, id, stroke, letterH - 0.44, letterD, letterBoxMats, cx - 0.74, baseY + (letterH + 0.44) / 2, 0);
      box(g, id, stroke, letterH - 0.44, letterD, letterBoxMats, cx + 0.74, baseY + (letterH + 0.44) / 2, 0);
      box(g, id, 2.04, 0.56, letterD, letterBoxMats, cx, baseY + 0.28, 0);
    };
    buildLetterU(0.75);

    // Crisp 3D "M" at x = +3.35
    {
      const cx = 3.35;
      box(g, id, stroke, letterH, letterD, letterBoxMats, cx - 1.0, baseY + letterH / 2, 0);
      box(g, id, stroke, letterH, letterD, letterBoxMats, cx + 1.0, baseY + letterH / 2, 0);
      const diagGeo = new THREE.BoxGeometry(0.48, 2.02, letterD);
      geometries.push(diagGeo);
      const diagL = new THREE.Mesh(diagGeo, letterBoxMats);
      diagL.position.set(cx - 0.47, baseY + 2.22, 0);
      diagL.rotation.z = 0.48;
      add(diagL, g, id);
      const diagR = new THREE.Mesh(diagGeo, letterBoxMats);
      diagR.position.set(cx + 0.47, baseY + 2.22, 0);
      diagR.rotation.z = -0.48;
      add(diagR, g, id);
    }

    // Second crisp 3D "U" at x = +5.9
    buildLetterU(5.9);

    // Warm uplighting fixtures along front plinth edge
    [-4.8, -2.15, 0.75, 3.35, 5.9].forEach((ux) => {
      addEntranceFixture(g, id, ux, 1.06, 1.32, 0.16);
    });
    addSpillGlow(g, id, 0, 2.2, 16);
  }

  // ==================== 8D. OPEN GYM FITNESS PARK (STRAIGHT IN FRONT OF GOMTI HOSTEL) ====================
  {
    const g = groupAt(432, 324, 0.52);
    const id = 'opengym';

    const gymYellow = stdMat(0xf59e0b, 0.36, 0.45);
    const gymTeal = stdMat(0x0ea5e9, 0.36, 0.45);
    const gymNavy = stdMat(0x1e293b, 0.42, 0.58);
    const gymSeat = stdMat(0x334155, 0.65, 0.25);
    const gymChrome = stdMat(0xe2e8f0, 0.24, 0.78);

    // Raised curb & rubberized outdoor fitness court pad
    box(g, id, 19.6, 0.26, 13.4, 0xcbd5e1, 0, 0.13, 0);
    box(g, id, 18.4, 0.16, 12.2, 0x3b7a48, 0, 0.28, 0, 0.92, 0.02);

    // Low perimeter fitness railing posts along back & sides
    [-8.8, 0, 8.8].forEach((rx) => {
      cyl(g, id, 0.1, 1.0, gymNavy, rx, 0.75, -5.8, 8);
    });
    box(g, id, 17.8, 0.1, 0.1, gymNavy, 0, 1.15, -5.8);

    // Welcoming "OPEN GYM" steel entrance arch facing Gomti Hostel (+Z)
    [-3.2, 3.2].forEach((ax) => {
      cyl(g, id, 0.16, 3.6, gymNavy, ax, 2.05, 5.7, 10);
    });
    box(g, id, 6.8, 0.22, 0.22, gymNavy, 0, 3.85, 5.7);
    sign(g, id, 'OPEN GYM', 5.8, 1.15, 0, 3.85, 5.86, '#F8FAFC', '#0F766E');

    // Station 1: Twin Air Walker / Cross-Trainer (front-left)
    [-5.8, -3.4].forEach((wx) => {
      cyl(g, id, 0.14, 2.1, gymYellow, wx, 1.35, 1.6, 8);
      box(g, id, 0.9, 0.12, 0.12, gymNavy, wx, 2.25, 1.6);
      [-0.32, 0.32].forEach((px) => {
        cyl(g, id, 0.05, 1.6, gymChrome, wx + px, 1.35, 1.45, 6);
        box(g, id, 0.24, 0.08, 0.48, gymSeat, wx + px, 0.62, 1.45);
      });
    });

    // Station 2: Calisthenics Pull-Up & Parallel Dip Bar Rig (back-center)
    [-2.4, 0, 2.4].forEach((px) => {
      cyl(g, id, 0.11, 3.1, gymTeal, px, 1.82, -2.8, 8);
    });
    box(g, id, 5.0, 0.1, 0.1, gymChrome, 0, 3.25, -2.8);
    box(g, id, 2.4, 0.1, 0.1, gymChrome, 1.2, 2.7, -2.8);
    // Parallel dip bars
    [-0.55, 0.55].forEach((dz) => {
      box(g, id, 2.4, 0.09, 0.09, gymYellow, -1.2, 1.65, -2.8 + dz);
      cyl(g, id, 0.07, 1.35, gymNavy, -2.2, 0.98, -2.8 + dz, 6);
      cyl(g, id, 0.07, 1.35, gymNavy, -0.2, 0.98, -2.8 + dz, 6);
    });

    // Station 3: Seated Double Chest Press & Lat Pull Station (front-right)
    cyl(g, id, 0.18, 2.6, gymTeal, 4.6, 1.55, 1.4, 10);
    [-1.1, 1.1].forEach((sx) => {
      box(g, id, 0.72, 0.12, 0.72, gymSeat, 4.6 + sx, 1.05, 1.4);
      box(g, id, 0.12, 0.85, 0.65, gymSeat, 4.6 + sx * 0.7, 1.52, 1.4);
      cyl(g, id, 0.06, 0.75, gymNavy, 4.6 + sx, 0.68, 1.4, 6);
      box(g, id, 0.78, 0.08, 0.55, gymYellow, 4.6 + sx * 0.65, 2.18, 1.4);
    });

    // Station 4: Decline Sit-Up Bench & Waist Twister (back-right)
    const bench = box(g, id, 2.1, 0.16, 0.78, gymYellow, 5.4, 0.96, -2.8);
    bench.rotation.z = 0.24;
    cyl(g, id, 0.08, 0.95, gymNavy, 4.7, 0.75, -2.8, 6);
    cyl(g, id, 0.08, 0.55, gymNavy, 6.2, 0.55, -2.8, 6);

    // Standing Triple Waist Twister disc station (back-left)
    cyl(g, id, 0.14, 1.85, gymYellow, -6.2, 1.2, -2.6, 8);
    cyl(g, id, 0.85, 0.1, gymTeal, -6.2, 1.55, -2.6, 14);
    [-0.95, 0.95].forEach((tx) => {
      cyl(g, id, 0.42, 0.14, gymSeat, -6.2 + tx, 0.44, -2.6, 12);
    });

    // Warm outdoor park bollards & evening lighting spill
    [-8.4, 8.4].forEach((lx) => {
      cyl(g, id, 0.12, 3.8, 0x334155, lx, 2.1, 5.2, 8);
      addEntranceFixture(g, id, lx, 4.1, 5.2, 0.28);
    });
    addSpillGlow(g, id, 0, 0.8, 18);
  }

  // ==================== 8E. OUTDOOR SPORTS COURTS COMPLEX (WEST OUTSIDE CRICKET GROUND: BASKETBALL, VOLLEYBALL & BADMINTON) ====================
  {
    const curbStoneMat = stdMat(0xcbd5e1, 0.85, 0.04);
    const poleNavyMat = stdMat(0x1e293b, 0.38, 0.62);
    const poleSteelMat = stdMat(0x475569, 0.42, 0.65);
    const benchWoodMat = stdMat(0x9a6b43, 0.78, 0.05);
    const padBlueMat = stdMat(0x1d4ed8, 0.65, 0.12);
    const padYellowMat = stdMat(0xeab308, 0.62, 0.12);
    const hoopOrangeMat = stdMat(0xea580c, 0.32, 0.48);
    const rimWhiteMat = stdMat(0xf8fafc, 0.35, 0.25);
    const antennaRedMat = stdMat(0xdc2626, 0.45, 0.15);
    const glassBackboardMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.52,
      roughness: 0.12,
      metalness: 0.25,
    });
    materials.push(glassBackboardMat);

    const addCourtBench = (parent: THREE.Group, id: string, bx: number, bz: number, rotY: number) => {
      const bg = new THREE.Group();
      bg.position.set(bx, 0.16, bz);
      bg.rotation.y = rotY;
      parent.add(bg);
      box(bg, id, 3.2, 0.11, 0.56, benchWoodMat, 0, 0.52, 0);
      box(bg, id, 3.2, 0.42, 0.09, benchWoodMat, 0, 0.84, -0.24);
      [-1.25, 0, 1.25].forEach((lx) => {
        box(bg, id, 0.09, 0.52, 0.5, poleNavyMat, lx, 0.26, 0);
      });
    };

    const addCourtFloodlight = (parent: THREE.Group, id: string, fx: number, fz: number, h: number, aimX = 0, aimZ = 0) => {
      cyl(parent, id, 0.12, h, poleSteelMat, fx, h / 2, fz, 8);
      const head = box(parent, id, 1.15, 0.42, 0.32, poleNavyMat, fx, h + 0.12, fz);
      head.lookAt(parent.position.x + aimX, h + 0.12, parent.position.z + aimZ);
      addEntranceFixture(parent, id, fx * 0.94, h - 0.08, fz * 0.94, 0.34);
    };

    // ---------- 1) BASKETBALL COURT (VERTICAL, TOP SIDE SLID SLIGHTLY RIGHT, WEST OUTSIDE CRICKET GROUND) ----------
    {
      const g = groupAt(626, 482, -0.06);
      const id = 'basketball';
      const courtW = 15.6;
      const courtL = 24.4;

      // Raised concrete perimeter curb + crisp procedural FIBA acrylic court deck
      box(g, id, courtW + 0.8, 0.24, courtL + 0.8, curbStoneMat, 0, 0.12, 0);
      const bbTex = createBasketballCourtTexture(anisotropy);
      textures.push(bbTex);
      const bbMat = new THREE.MeshStandardMaterial({
        map: bbTex,
        roughness: 0.78,
        metalness: 0.04,
      });
      materials.push(bbMat);
      const bbPlaneGeo = new THREE.PlaneGeometry(courtW, courtL);
      bbPlaneGeo.rotateX(-Math.PI / 2);
      geometries.push(bbPlaneGeo);
      const bbDeck = new THREE.Mesh(bbPlaneGeo, bbMat);
      bbDeck.position.y = 0.255;
      bbDeck.receiveShadow = true;
      add(bbDeck, g, id);

      // Two authentic cantilevered outdoor basketball hoops (North & South baselines)
      const rimGeo = new THREE.TorusGeometry(0.27, 0.036, 8, 18);
      rimGeo.rotateX(Math.PI / 2);
      const netConeGeo = new THREE.CylinderGeometry(0.25, 0.15, 0.48, 10, 1, true);
      geometries.push(rimGeo, netConeGeo);
      const hoopNetMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.85,
        side: THREE.DoubleSide,
        wireframe: true,
      });
      materials.push(hoopNetMat);

      ([-1, 1] as const).forEach((endDir) => {
        const postZ = endDir * (courtL / 2 - 0.55);
        const inward = -endDir;

        // Heavy steel base plate, padded vertical stanchion, & angled cantilevered arm
        box(g, id, 0.65, 0.16, 0.65, poleNavyMat, 0, 0.32, postZ);
        box(g, id, 0.24, 3.6, 0.24, poleNavyMat, 0, 2.05, postZ);
        // Blue protective safety pad around lower stanchion
        box(g, id, 0.36, 1.85, 0.36, padBlueMat, 0, 1.25, postZ);
        // Horizontal + diagonal extension boom projecting over baseline
        box(g, id, 0.18, 0.18, 1.45, poleNavyMat, 0, 3.68, postZ + inward * 0.68);
        const brace = box(g, id, 0.12, 0.12, 1.32, poleNavyMat, 0, 3.24, postZ + inward * 0.52);
        brace.rotation.x = inward * 0.62;

        // Tempered-glass backboard with crisp white aluminum frame & shooter's square
        const boardZ = postZ + inward * 1.38;
        box(g, id, 1.92, 1.18, 0.06, glassBackboardMat, 0, 3.62, boardZ);
        box(g, id, 1.98, 0.08, 0.09, rimWhiteMat, 0, 4.21, boardZ);
        box(g, id, 1.98, 0.08, 0.09, rimWhiteMat, 0, 3.03, boardZ);
        [-0.96, 0.96].forEach((bx) => box(g, id, 0.08, 1.22, 0.09, rimWhiteMat, bx, 3.62, boardZ));
        // Inner shooter's box outline on glass face
        const sqZ = boardZ + inward * 0.04;
        box(g, id, 0.62, 0.05, 0.03, rimWhiteMat, 0, 3.62, sqZ);
        box(g, id, 0.62, 0.05, 0.03, rimWhiteMat, 0, 3.16, sqZ);
        [-0.3, 0.3].forEach((sx) => box(g, id, 0.05, 0.48, 0.03, rimWhiteMat, sx, 3.39, sqZ));

        // Orange steel rim & tapered white mesh net
        const rimZ = boardZ + inward * 0.34;
        const rim = new THREE.Mesh(rimGeo, hoopOrangeMat);
        rim.position.set(0, 3.18, rimZ);
        add(rim, g, id);
        const net = new THREE.Mesh(netConeGeo, hoopNetMat);
        net.position.set(0, 2.92, rimZ);
        add(net, g, id);
      });

      // Courtside team benches along east sideline + basketball rack
      addCourtBench(g, id, courtW / 2 + 1.05, -4.5, -Math.PI / 2);
      addCourtBench(g, id, courtW / 2 + 1.05, 4.5, -Math.PI / 2);
      // Orange basketball resting near center sideline
      const bballGeo = new THREE.SphereGeometry(0.18, 10, 8);
      geometries.push(bballGeo);
      const bball = new THREE.Mesh(bballGeo, hoopOrangeMat);
      bball.position.set(courtW / 2 + 0.95, 0.42, 0);
      add(bball, g, id);

      // 4 slim corner LED sports floodlights
      [[-courtW / 2 - 0.6, -courtL / 2 - 0.4], [courtW / 2 + 0.6, -courtL / 2 - 0.4], [-courtW / 2 - 0.6, courtL / 2 + 0.4], [courtW / 2 + 0.6, courtL / 2 + 0.4]].forEach(([lx, lz]) => {
        addCourtFloodlight(g, id, lx, lz, 6.8, 0, 0);
      });
      addSpillGlow(g, id, 0, 0, 24);
    }

    // ---------- 2) VOLLEYBALL COURT (VERTICAL, DIRECTLY LEFT OF BASKETBALL COURT) ----------
    {
      const g = groupAt(592, 477, 0.22);
      const id = 'volleyball';
      const courtW = 11.4;
      const courtL = 20.6;

      // Raised concrete perimeter curb + crisp procedural FIVB court surface
      box(g, id, courtW + 0.7, 0.22, courtL + 0.7, curbStoneMat, 0, 0.11, 0);
      const vbTex = createVolleyballCourtTexture(anisotropy);
      textures.push(vbTex);
      const vbMat = new THREE.MeshStandardMaterial({
        map: vbTex,
        roughness: 0.84,
        metalness: 0.03,
      });
      materials.push(vbMat);
      const vbPlaneGeo = new THREE.PlaneGeometry(courtW, courtL);
      vbPlaneGeo.rotateX(-Math.PI / 2);
      geometries.push(vbPlaneGeo);
      const vbDeck = new THREE.Mesh(vbPlaneGeo, vbMat);
      vbDeck.position.y = 0.235;
      vbDeck.receiveShadow = true;
      add(vbDeck, g, id);

      // Twin padded steel volleyball net posts at center line (z = 0)
      ([-1, 1] as const).forEach((sx) => {
        const pxPost = sx * 4.95;
        cyl(g, id, 0.075, 2.65, poleNavyMat, pxPost, 1.52, 0, 10);
        // Yellow protective foam padding sleeve around lower post
        cyl(g, id, 0.13, 1.85, padYellowMat, pxPost, 1.15, 0, 10);
        // Tension guy anchor base
        box(g, id, 0.34, 0.12, 0.34, poleSteelMat, pxPost, 0.28, 0);
      });

      // Taut 3D Volleyball Net spanning horizontally across the vertical court (x = -4.9..+4.9, z = 0)
      const vbNetTex = createSportsNetTexture(anisotropy, false);
      vbNetTex.repeat.set(3, 1);
      textures.push(vbNetTex);
      const vbNetMat = new THREE.MeshStandardMaterial({
        map: vbNetTex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.8,
        side: THREE.DoubleSide,
      });
      materials.push(vbNetMat);
      const vbNetGeo = new THREE.PlaneGeometry(9.8, 1.05);
      geometries.push(vbNetGeo);
      const vbNet = new THREE.Mesh(vbNetGeo, vbNetMat);
      vbNet.position.set(0, 2.15, 0);
      add(vbNet, g, id);
      // Crisp white top headband bar for clear visibility from aerial angles
      box(g, id, 9.85, 0.09, 0.05, rimWhiteMat, 0, 2.68, 0);

      // Twin red-and-white fiberglass sideline antennae extending above the net
      ([-4.5, 4.5] as const).forEach((ax) => {
        cyl(g, id, 0.028, 1.75, antennaRedMat, ax, 2.48, 0, 6);
        cyl(g, id, 0.032, 0.42, rimWhiteMat, ax, 3.12, 0, 6);
      });

      // Steel referee / umpire chair beside the west net post
      {
        const rx = -5.65;
        box(g, id, 0.65, 0.08, 0.65, poleNavyMat, rx, 1.48, 0);
        box(g, id, 0.08, 0.85, 0.65, poleNavyMat, rx - 0.3, 1.9, 0);
        [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]].forEach(([lx, lz]) => {
          cyl(g, id, 0.035, 1.45, poleSteelMat, rx + lx, 0.88, lz, 6);
        });
      }

      // Courtside bench on west side + 2 floodlight poles
      addCourtBench(g, id, -courtW / 2 - 0.95, 4.2, Math.PI / 2);
      addCourtFloodlight(g, id, -courtW / 2 - 0.55, -courtL / 2 + 1.5, 6.4, 0, 0);
      addCourtFloodlight(g, id, -courtW / 2 - 0.55, courtL / 2 - 1.5, 6.4, 0, 0);
      addSpillGlow(g, id, 0, 0, 19);
    }

    // ---------- 3) BADMINTON COURT (VERTICAL, TOP SIDE SLID SLIGHTLY RIGHT, ALIGNED DIRECTLY BELOW BASKETBALL COURT) ----------
    {
      const g = groupAt(624, 519, -0.06);
      const id = 'badminton';
      const courtW = 8.4;
      const courtL = 15.6;

      // Raised concrete perimeter curb + crisp procedural vertical BWF emerald badminton court deck
      box(g, id, courtW + 0.7, 0.22, courtL + 0.7, curbStoneMat, 0, 0.11, 0);
      const bdTex = createBadmintonCourtTexture(anisotropy);
      textures.push(bdTex);
      const bdMat = new THREE.MeshStandardMaterial({
        map: bdTex,
        roughness: 0.82,
        metalness: 0.03,
      });
      materials.push(bdMat);
      const bdPlaneGeo = new THREE.PlaneGeometry(courtW, courtL);
      bdPlaneGeo.rotateX(-Math.PI / 2);
      geometries.push(bdPlaneGeo);
      const bdDeck = new THREE.Mesh(bdPlaneGeo, bdMat);
      bdDeck.position.y = 0.235;
      bdDeck.receiveShadow = true;
      add(bdDeck, g, id);

      // Twin slim dark-slate badminton net posts at x = ±3.25m, z = 0 with weighted bases
      ([-1, 1] as const).forEach((sx) => {
        const pxPost = sx * 3.25;
        box(g, id, 0.42, 0.12, 0.42, poleNavyMat, pxPost, 0.28, 0);
        cyl(g, id, 0.045, 1.56, poleNavyMat, pxPost, 1.04, 0, 8);
      });

      // Taut fine-mesh 3D Badminton Net spanning horizontally across the vertical court (x = -3.2..+3.2, z = 0)
      const bdNetTex = createSportsNetTexture(anisotropy, true);
      bdNetTex.repeat.set(3, 1);
      textures.push(bdNetTex);
      const bdNetMat = new THREE.MeshStandardMaterial({
        map: bdNetTex,
        transparent: true,
        alphaTest: 0.15,
        roughness: 0.78,
        side: THREE.DoubleSide,
      });
      materials.push(bdNetMat);
      const bdNetGeo = new THREE.PlaneGeometry(6.4, 0.78);
      geometries.push(bdNetGeo);
      const bdNet = new THREE.Mesh(bdNetGeo, bdNetMat);
      bdNet.position.set(0, 1.38, 0);
      add(bdNet, g, id);
      // Crisp white top tape along net ridge
      box(g, id, 6.45, 0.08, 0.05, rimWhiteMat, 0, 1.77, 0);

      // Courtside bench on west side + 2 evening floodlight poles
      addCourtBench(g, id, -courtW / 2 - 0.95, 0, Math.PI / 2);
      addCourtFloodlight(g, id, -courtW / 2 - 0.45, -courtL / 2 + 1.2, 5.6, 0, 0);
      addCourtFloodlight(g, id, -courtW / 2 - 0.45, courtL / 2 - 1.2, 5.6, 0, 0);
      addSpillGlow(g, id, 0, 0, 17);
    }
  }

  // Cricket Ground: Enlarged oval shifted slightly right + 4 Stadium Floodlight masts (clear of all roads)
  {
    const g = groupAt(724, 571, 0);
    const id = 'ground';
    // Invisible flat click target over enlarged oval
    const discGeo = new THREE.CylinderGeometry(52, 52, 0.25, 28);
    geometries.push(discGeo);
    const discMat = new THREE.MeshBasicMaterial({ visible: false });
    materials.push(discMat);
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = 0.15;
    disc.userData.buildingId = id;
    g.add(disc);
    pickables.push(disc);

    // 4 Stadium Floodlight Towers cleanly placed on open turf apron clear of every campus road
    const towerAngles = [0.36, 2.82, 3.86, 5.60];
    towerAngles.forEach((ang) => {
      const tx = Math.cos(ang) * 55.5;
      const tz = Math.sin(ang) * 55.5;
      cyl(g, id, 0.44, 21, 0x64748b, tx, 10.5, tz, 8, 0.45, 0.65);
      const head = box(g, id, 4.0, 1.9, 1.0, 0x334155, tx, 21.4, tz, 0.4, 0.6);
      head.lookAt(g.position.x, 21.4, g.position.z);
      addEntranceFixture(g, id, tx * 0.96, 21.2, tz * 0.96, 0.88);
    });

    addSpillGlow(g, id, 0, 0, 52);

    const pt = new THREE.PointLight(0xfff1d6, 0, 155, 1.38);
    pt.position.set(0, 25, 0);
    g.add(pt);
    ensureLightTarget(id).accentLight = pt;
  }

  // ==================== 9. REALISTIC UMU TATA STARBUSES, BUS SHED & CENTRAL PARKING ====================
  {
    // Corrugated silver-grey metal Bus Maintenance Shed directly behind parked buses (matches campus photo!)
    const shedG = groupAt(210, 362, 0.14);
    const id = 'buspark';
    const metalMat = stdMat(0xb8c0c8, 0.46, 0.52);
    const metalRoofMat = stdMat(0x9aa4ae, 0.44, 0.56);
    const steelPostMat = stdMat(0x475569, 0.45, 0.65);
    box(shedG, id, 28, 6.2, 10.5, metalMat, 0, 3.1, 0);
    gable(shedG, id, 29.2, 11.4, 2.4, 0x9aa4ae, 0, 6.2, 0);
    // Vertical corrugated siding ribs along shed front & rear
    for (let rx = -13; rx <= 13; rx += 2.6) {
      box(shedG, id, 0.14, 6.1, 0.16, metalRoofMat, rx, 3.05, 5.28);
      box(shedG, id, 0.24, 6.2, 0.24, steelPostMat, rx, 3.1, 5.34);
    }
    addEntranceFixture(shedG, id, -7, 5.6, 5.5, 0.34);
    addEntranceFixture(shedG, id, 7, 5.6, 5.5, 0.34);

    // 4 Authentic Usha Martin University Tata Starbuses parked neatly in Bus Parking Yard
    const busConfigs: Array<{ px: number; py: number; yaw: number; plate: string; route: string; openDoor: boolean }> = [
      { px: 174, py: 404, yaw: 1.38, plate: 'JH 01 AL 1509', route: 'E5', openDoor: true },
      { px: 190, py: 398, yaw: 0.24, plate: 'JH 01 AL 4158', route: 'E2', openDoor: false },
      { px: 206, py: 393, yaw: 0.24, plate: 'JH 01 AL 1512', route: 'E7', openDoor: true },
      { px: 222, py: 388, yaw: 0.24, plate: 'JH 01 AL 1516', route: 'E9', openDoor: false },
    ];
    const assetPool = { geometries, materials, textures };
    busConfigs.forEach((cfg) => {
      const bus = createRealisticUMUBus(assetPool, anisotropy, {
        plateNumber: cfg.plate,
        routeCode: cfg.route,
        openDoor: cfg.openDoor,
        pickId: id,
        pickables,
        scale: 1.02,
      });
      bus.root.position.set(WX(cfg.px), 0, WZ(cfg.py));
      bus.root.rotation.y = cfg.yaw;
      scene.add(bus.root);
      bus.headlightMats.forEach((hm) => vehicleHeadlights.push(hm));
    });
    addSpillGlow(groupAt(198, 398, 0), id, 0, 0, 26);
  }

  // Central Parking: Authentic Indian campus cars (Mahindra Thar, Scorpio-N, Hyundai i20 N Line, Creta)
  {
    const parkedSpecs: Array<{ model: IndianCarModel; paintHex?: number }> = [
      { model: 'thar', paintHex: 0x15171c },
      { model: 'scorpio', paintHex: 0x161920 },
      { model: 'i20', paintHex: 0x181a20 },
      { model: 'creta', paintHex: 0xe8edf2 },
      { model: 'i20', paintHex: 0x1d4ed8 },
      { model: 'thar', paintHex: 0x991b1b },
      { model: 'scorpio', paintHex: 0xf1f5f9 },
      { model: 'creta', paintHex: 0x475569 },
    ];
    const assetPool = { geometries, materials, textures };
    parkedSpecs.forEach((spec, i) => {
      const car = createRealisticIndianCar(assetPool, anisotropy, spec.model, {
        paintHex: spec.paintHex,
        pickId: 'parking',
        pickables,
        scale: 0.98,
      });
      car.root.position.set(
        WX(468 + (i % 4) * 7.2),
        0,
        WZ(387 + Math.floor(i / 4) * 10.5)
      );
      car.root.rotation.y = 0.02 + (i >= 4 ? Math.PI : 0);
      scene.add(car.root);
      car.headlightMats.forEach((hm) => vehicleHeadlights.push(hm));
    });
    addSpillGlow(groupAt(480, 398, 0), 'parking', 0, 0, 18);
  }

  // ==================== 10. SHIMMERING CAMPUS POND & UNIVERSITY FLAGPOLE ====================
  const pondShape = new THREE.Shape(CAMPUS_POND.map(([px, py]) => new THREE.Vector2(WX(px), -WZ(py))));
  const pondGeo = new THREE.ShapeGeometry(pondShape);
  pondGeo.rotateX(-Math.PI / 2);
  geometries.push(pondGeo);
  const pondMat = new THREE.MeshStandardMaterial({
    color: 0x285f6e,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.9,
  });
  materials.push(pondMat);
  const pondMesh = new THREE.Mesh(pondGeo, pondMat);
  pondMesh.position.y = 0.08;
  pondMesh.receiveShadow = true;
  scene.add(pondMesh);

  // Ceremonial Flagpole beside shifted Dassam Block's Nescafe-facing entrance plaza
  const flagGroup = groupAt(552, 544, 0);
  cyl(flagGroup, null, 0.9, 0.6, 0xd6cfc2, 0, 0.3, 0, 12);
  cyl(flagGroup, null, 0.14, 15, 0xe2e8f0, 0, 7.8, 0, 10, 0.25, 0.8);
  const flagGeo = new THREE.PlaneGeometry(4.2, 2.4, 8, 2);
  flagGeo.translate(2.1, 0, 0);
  geometries.push(flagGeo);
  const flagTex = createSignTexture('UMU', 4.2, 2.4, '#FFFFFF', anisotropy, '#1E3A5F');
  textures.push(flagTex);
  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    side: THREE.DoubleSide,
    roughness: 0.7,
  });
  materials.push(flagMat);
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.14, 13.8, 0);
  flagGroup.add(flagMesh);

  // ==================== 11. CAMPUS TREES, VILLAGE COTTAGES & BOULEVARD STREETLAMPS ====================
  const inPoly = (p: [number, number][], a: number, b: number) => {
    let c = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i];
      const [xj, yj] = p[j];
      if ((yi > b) !== (yj > b) && a < ((xj - xi) * (b - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };

  const X0 = -180;
  const Y0 = -120;
  const GW = 1680;
  const GH = 1040;
  const spots: Array<[number, number, number]> = [];
  const FOREST: [number, number][] = [
    [440, -120], [1040, -120], [930, 200], [880, 330], [820, 470],
    [690, 455], [590, 395], [588, 330], [582, 270], [534, 232], [455, 150],
  ];
  const FOREST2: [number, number][] = [[130, -120], [420, -120], [355, 70], [240, 110]];

  const forestBudgets: Array<[[number, number][], number]> = [
    [FOREST, isSoftwareGl ? 720 : 1600],
    [FOREST2, isSoftwareGl ? 180 : 380],
  ];
  forestBudgets.forEach(([poly, n]) => {
    let k = 0;
    let guard = 0;
    while (k < n && guard < n * 15) {
      guard++;
      const a = X0 + rnd() * GW;
      const b = Y0 + rnd() * 640;
      if (inPoly(poly, a, b) && !inPoly(CAMPUS_BOUND, a, b)) {
        spots.push([a, b, 0.8 + rnd() * 0.7]);
        k++;
      }
    }
  });

  const scatterCount = isSoftwareGl ? 260 : 560;
  for (let i = 0; i < scatterCount; i++) {
    const a = X0 + rnd() * GW;
    const b = Y0 + rnd() * GH;
    if (!inPoly(CAMPUS_BOUND, a, b) && !inPoly(CAMPUS_POND, a, b)) {
      spots.push([a, b, 0.65 + rnd() * 0.7]);
    }
  }

  // Avenue trees lining Main Campus Boulevard (starting inside Main Gate)
  CAMPUS_ROADS[0][1].slice(1, 6).forEach(([a, b], i, pts) => {
    if (!i) return;
    const [c, d] = pts[i - 1];
    for (let t = 0.14; t < 1; t += 0.18) {
      const x = c + (a - c) * t;
      const y = d + (b - d) * t;
      spots.push([x - 4, y - 14, 0.72], [x + 4, y + 14, 0.72]);
    }
  });
  // Keep Main Gate, Bus Parking yard, Open Gym & I ❤️ UMU sightlines completely unobstructed
  for (let i = spots.length - 1; i >= 0; i--) {
    const [sx, sy] = spots[i];
    if (
      Math.hypot(sx - 152, sy - 465) < 48 ||
      Math.hypot(sx - 204, sy - 384) < 46 ||
      Math.hypot(sx - 432, sy - 324) < 30 ||
      Math.hypot(sx - 530, sy - 326) < 26
    ) {
      spots.splice(i, 1);
    }
  }

  const crownGeo = new THREE.IcosahedronGeometry(3.4, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 3.2, 6);
  geometries.push(crownGeo, trunkGeo);

  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });
  const trunkMat = stdMat(0x6b533b, 0.92, 0.02);
  materials.push(crownMat);

  const foliageMesh = new THREE.InstancedMesh(crownGeo, crownMat, spots.length);
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const dummy = new THREE.Object3D();
  const foliageBaseSeeds: number[] = [];

  spots.forEach(([a, b, s], i) => {
    const ry = rnd() * Math.PI * 2;
    const sy = s * (0.85 + rnd() * 0.42);
    dummy.position.set(WX(a), 3.9 * s, WZ(b));
    dummy.scale.set(s, sy, s);
    dummy.rotation.set(0, ry, 0);
    dummy.updateMatrix();
    foliageMesh.setMatrixAt(i, dummy.matrix);
    foliageBaseSeeds.push(i % 4);

    dummy.position.set(WX(a), 1.6 * s, WZ(b));
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
  });
  foliageMesh.instanceMatrix.needsUpdate = true;
  trunkMesh.instanceMatrix.needsUpdate = true;
  foliageMesh.computeBoundingSphere();
  trunkMesh.computeBoundingSphere();
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;
  scene.add(foliageMesh, trunkMesh);

  // Surrounding Angara village houses beyond campus walls
  const villageClusters: [number, number][] = [
    [40, 300], [55, 275], [1120, 600], [1150, 620], [1180, 605], [1210, 640], [1140, 660],
    [300, 690], [330, 700], [420, 720], [460, 700], [560, 730], [600, 750], [1290, 330],
    [1310, 460], [800, 740], [870, 750], [230, 580], [1060, 700], [520, 700],
  ];
  villageClusters.forEach(([a, b]) => {
    for (let i = 0; i < 3; i++) {
      const vg = groupAt(a + rnd() * 50 - 25, b + rnd() * 34 - 17, rnd() * 3);
      const w = 6 + rnd() * 5;
      box(vg, null, w, 3.4, 6, [0xe9e2d4, 0xd9c7ae, 0xcfd8dc][i % 3], 0, 1.7, 0);
      gable(vg, null, w + 1, 7, 2, [0x9a5b45, 0x7d8287][i % 2], 0, 3.4, 0);
    }
  });

  // ==================== 11B. INSTANCED 3D STONE FOOTPATH CURBS ALONG BOTH SIDES OF ALL CAMPUS ROADS ====================
  {
    const curbBlocks: Array<{ cx: number; cz: number; len: number; yaw: number }> = [];
    const roadJunctions: [number, number][] = [
      [152, 465],
      [497, 336],
      [692, 658],
      [800, 660],
      [676, 800],
    ];
    const nearJunction = (px: number, py: number) =>
      roadJunctions.some(([jx, jy]) => Math.hypot(px - jx, py - jy) < 11.5);

    CAMPUS_ROADS.slice(0, 4).forEach(([rw, pts]) => {
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1];
        const [bx, by] = pts[i];
        const segPx = Math.hypot(bx - ax, by - ay);
        if (segPx < 6) continue;
        // Skip highway exterior outside Main Gate and south exterior exit beyond boundary
        if ((ax + bx) * 0.5 < 152 || (ay + by) * 0.5 > 792) continue;

        const dirX = (bx - ax) / segPx;
        const dirY = (by - ay) / segPx;
        const nx = -dirY;
        const ny = dirX;
        const yaw = Math.atan2(WX(bx) - WX(ax), WZ(by) - WZ(ay));
        const subCount = Math.max(1, Math.round(segPx / 10));

        for (let s = 0; s < subCount; s++) {
          const t0 = s / subCount;
          const t1 = (s + 1) / subCount;
          const midX = ax + (bx - ax) * ((t0 + t1) * 0.5);
          const midY = ay + (by - ay) * ((t0 + t1) * 0.5);
          if (nearJunction(midX, midY)) continue;

          const subLenM = ((segPx / subCount) * 0.65) - 0.12;
          if (subLenM < 0.8) continue;

          ([-1, 1] as const).forEach((side) => {
            // Inner stone curb separating asphalt road from paved stone footpath
            const innerOff = side * (rw * 0.5 + 0.72);
            const ix = midX + nx * innerOff;
            const iy = midY + ny * innerOff;
            curbBlocks.push({ cx: WX(ix), cz: WZ(iy), len: subLenM, yaw });

            // Subtle outer footpath stone edging
            const outerOff = side * (rw * 0.5 + 4.35);
            const ox = midX + nx * outerOff;
            const oy = midY + ny * outerOff;
            curbBlocks.push({ cx: WX(ox), cz: WZ(oy), len: subLenM, yaw });
          });
        }
      }
    });

    if (curbBlocks.length > 0) {
      const curbGeo = new THREE.BoxGeometry(0.42, 0.22, 1);
      geometries.push(curbGeo);
      const curbMat = stdMat(0xe8e0cf, 0.78, 0.04);
      const curbInst = new THREE.InstancedMesh(curbGeo, curbMat, curbBlocks.length);
      const cDummy = new THREE.Object3D();
      curbBlocks.forEach((cb, idx) => {
        cDummy.position.set(cb.cx, 0.11, cb.cz);
        cDummy.rotation.set(0, cb.yaw, 0);
        cDummy.scale.set(1, 1, cb.len);
        cDummy.updateMatrix();
        curbInst.setMatrixAt(idx, cDummy.matrix);
      });
      curbInst.instanceMatrix.needsUpdate = true;
      curbInst.computeBoundingSphere();
      curbInst.receiveShadow = true;
      scene.add(curbInst);
    }
  }

  // Campus Boulevard Streetlamps (positioned neatly along outer edge of paved footpaths, glow warmly at night!)
  const lampPositions: [number, number][] = [];
  CAMPUS_ROADS.slice(0, 4).forEach(([rw, pts]) => {
    pts.forEach(([a, b], i) => {
      if (!i) return;
      const [c, d] = pts[i - 1];
      const len = Math.hypot(a - c, b - d);
      for (let t = 18; t < len; t += 38) {
        const k = t / len;
        const nx = -(b - d) / len;
        const ny = (a - c) / len;
        lampPositions.push([c + (a - c) * k + nx * (rw / 2 + 5.1), d + (b - d) * k + ny * (rw / 2 + 5.1)]);
      }
    });
  });

  const sharedLampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: new THREE.Color(0xffca6b),
    emissiveIntensity: 0,
    roughness: 0.25,
  });
  materials.push(sharedLampHeadMat);
  streetLampHeads.push(sharedLampHeadMat);

  const lampSpillGeo = new THREE.PlaneGeometry(18, 18);
  geometries.push(lampSpillGeo);
  const lampSpillMat = new THREE.MeshBasicMaterial({
    map: warmGlowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materials.push(lampSpillMat);

  lampPositions
    .filter(([a, b]) => Math.hypot(a - 675, b - 694) > 42 && Math.hypot(a - 550, b - 514) > 22)
    .forEach(([a, b]) => {
      const lg = groupAt(a, b, 0);
      cyl(lg, null, 0.16, 6.2, 0x475569, 0, 3.1, 0, 6, 0.4, 0.7);
      box(lg, null, 1.35, 0.28, 0.55, sharedLampHeadMat, 0, 6.25, 0);
      const spill = new THREE.Mesh(lampSpillGeo, lampSpillMat);
      spill.rotation.x = -Math.PI / 2;
      spill.position.y = 0.12;
      lg.add(spill);
      streetLampSpills.push(spill);
    });

  // ==================== 12. 3D CAMPUS PERIMETER BOUNDARY WALLS & PILLARS ====================
  {
    const wallPanels: Array<{ cx: number; cz: number; len: number; yaw: number }> = [];
    const pillarPoints: Array<{ x: number; z: number }> = [];

    const isGateOpening = (px: number, py: number) =>
      Math.hypot(px - 140, py - 472) < 28 || // Main Gate highway approach
      Math.hypot(px - 676, py - 792) < 16; // South exit roadway near Koel

    const nVerts = CAMPUS_BOUND.length;
    for (let i = 0; i < nVerts; i++) {
      const [ax, ay] = CAMPUS_BOUND[i];
      const [bx, by] = CAMPUS_BOUND[(i + 1) % nVerts];
      const distPx = Math.hypot(bx - ax, by - ay);
      if (distPx < 1) continue;

      // Subdivide every ~18 px (~11.7 m) so gate cutouts and pillar intervals stay crisp
      const steps = Math.max(1, Math.round(distPx / 18));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps;
        const t1 = (s + 1) / steps;
        const p0x = ax + (bx - ax) * t0;
        const p0y = ay + (by - ay) * t0;
        const p1x = ax + (bx - ax) * t1;
        const p1y = ay + (by - ay) * t1;
        const midPx = (p0x + p1x) * 0.5;
        const midPy = (p0y + p1y) * 0.5;

        if (isGateOpening(midPx, midPy)) continue;

        const w0x = WX(p0x);
        const w0z = WZ(p0y);
        const w1x = WX(p1x);
        const w1z = WZ(p1y);
        const segLen = Math.hypot(w1x - w0x, w1z - w0z);
        const yaw = Math.atan2(w1x - w0x, w1z - w0z);

        wallPanels.push({
          cx: (w0x + w1x) * 0.5,
          cz: (w0z + w1z) * 0.5,
          len: segLen + 0.35,
          yaw,
        });

        if (!isGateOpening(p0x, p0y)) {
          pillarPoints.push({ x: w0x, z: w0z });
        }
      }
    }

    const wallGeo = new THREE.BoxGeometry(0.7, 2.5, 1);
    const copingGeo = new THREE.BoxGeometry(0.92, 0.3, 1);
    const pillarGeo = new THREE.BoxGeometry(1.18, 3.25, 1.18);
    const pillarCapGeo = new THREE.BoxGeometry(1.44, 0.32, 1.44);
    geometries.push(wallGeo, copingGeo, pillarGeo, pillarCapGeo);

    const wallMat = stdMat(0xe7ddc7, 0.86, 0.03);
    const copingMat = stdMat(0xd49b2a, 0.72, 0.08);
    const pillarMat = stdMat(0xf3ebda, 0.82, 0.03);

    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallPanels.length);
    const copingInst = new THREE.InstancedMesh(copingGeo, copingMat, wallPanels.length);
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPoints.length);
    const pillarCapInst = new THREE.InstancedMesh(pillarCapGeo, copingMat, pillarPoints.length);

    const mDummy = new THREE.Object3D();
    wallPanels.forEach((seg, idx) => {
      mDummy.position.set(seg.cx, 1.25, seg.cz);
      mDummy.rotation.set(0, seg.yaw, 0);
      mDummy.scale.set(1, 1, seg.len);
      mDummy.updateMatrix();
      wallInst.setMatrixAt(idx, mDummy.matrix);

      mDummy.position.set(seg.cx, 2.65, seg.cz);
      mDummy.updateMatrix();
      copingInst.setMatrixAt(idx, mDummy.matrix);
    });

    pillarPoints.forEach((pt, idx) => {
      mDummy.position.set(pt.x, 1.625, pt.z);
      mDummy.rotation.set(0, 0, 0);
      mDummy.scale.set(1, 1, 1);
      mDummy.updateMatrix();
      pillarInst.setMatrixAt(idx, mDummy.matrix);

      mDummy.position.set(pt.x, 3.38, pt.z);
      mDummy.updateMatrix();
      pillarCapInst.setMatrixAt(idx, mDummy.matrix);
    });

    wallInst.instanceMatrix.needsUpdate = true;
    copingInst.instanceMatrix.needsUpdate = true;
    pillarInst.instanceMatrix.needsUpdate = true;
    pillarCapInst.instanceMatrix.needsUpdate = true;
    wallInst.computeBoundingSphere();
    copingInst.computeBoundingSphere();
    pillarInst.computeBoundingSphere();
    pillarCapInst.computeBoundingSphere();
    wallInst.castShadow = true;
    wallInst.receiveShadow = true;
    pillarInst.castShadow = true;
    pillarInst.receiveShadow = true;

    scene.add(wallInst, copingInst, pillarInst, pillarCapInst);
  }

  return {
    pickables,
    buildingLights,
    streetLampHeads,
    streetLampSpills,
    vehicleHeadlights,
    foliageMesh,
    foliageBaseSeeds,
    pondMesh,
    flagMesh,
    mainGate: mainGateRig,
    disposables: { geometries, materials, textures },
  };
}

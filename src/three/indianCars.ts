import * as THREE from 'three';

export type IndianCarModel = 'thar' | 'scorpio' | 'i20' | 'creta';

export interface BuiltIndianCar {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  frontZ: number;
}

export interface CarAssetPool {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

/**
 * Builds authentic 3D silhouettes of iconic Indian cars matching user references:
 * - 'thar': Mahindra Thar (boxy 3-door SUV, flared wheel arches, 6-slot vertical grille, round LED halo headlights, rugged bumper, rear spare wheel)
 * - 'scorpio': Mahindra Scorpio-N (muscular 7-seater SUV, chrome-tooth 6-slat grille, dual-projector headlights, roof rails, silver skid plate)
 * - 'i20': Hyundai i20 N Line (low sporty hatchback, cascading black grille, red N-Line front lip & side skirts, raked hatch + spoiler)
 * - 'creta': Modern Indian compact SUV / crossover
 * Local +Z is forward, ground is Y = 0.
 */
export function createRealisticIndianCar(
  pool: CarAssetPool,
  anisotropy: number,
  model: IndianCarModel,
  options?: {
    paintHex?: number;
    pickId?: string;
    pickables?: THREE.Object3D[];
    scale?: number;
  }
): BuiltIndianCar {
  const defaultPaint: Record<IndianCarModel, number> = {
    thar: 0x15171c,    // Abyss/Stealth Black Thar
    scorpio: 0x161920, // Napoli Black Scorpio-N
    i20: 0x181a20,     // Abyss Black i20 N Line with red accents
    creta: 0xe8edf2,   // Pearl White Creta
  };
  const paintHex = options?.paintHex ?? defaultPaint[model];
  const pickId = options?.pickId;
  const pickables = options?.pickables;
  const scale = options?.scale ?? 1;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    pool.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    pool.materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    pool.textures.push(t);
    return t;
  };

  const makeTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  };

  const paintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: paintHex,
      roughness: model === 'thar' ? 0.34 : 0.2,
      metalness: model === 'thar' ? 0.38 : 0.56,
    })
  );
  const matteCladMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.82, metalness: 0.14 })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f1a26, roughness: 0.12, metalness: 0.72 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.18, metalness: 0.88 })
  );
  const silverSkidMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.38, metalness: 0.65 })
  );
  const nLineRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.3, metalness: 0.35 })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.9, metalness: 0.04 })
  );
  const alloyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4dbe4, roughness: 0.22, metalness: 0.82 })
  );
  const hlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfef9c3),
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.25,
    })
  );
  const tlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.32,
      roughness: 0.2,
    })
  );

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const chassis = new THREE.Group();
  root.add(chassis);

  const addMesh = (mesh: THREE.Mesh, parent: THREE.Object3D = chassis) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (pickId && pickables) {
      mesh.userData.buildingId = pickId;
      pickables.push(mesh);
    }
    parent.add(mesh);
    return mesh;
  };

  const makeBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = chassis
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    return addMesh(m, parent);
  };

  const createAlloyWheel = (radius: number, width: number, chunky = false, redCaliper = false): THREE.Group => {
    const wg = new THREE.Group();
    const tGeo = trackGeo(new THREE.CylinderGeometry(radius, radius, width, 14));
    tGeo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(tGeo, tireMat);
    tire.castShadow = true;
    wg.add(tire);

    const rRadius = radius * (chunky ? 0.56 : 0.64);
    const rGeo = trackGeo(new THREE.CylinderGeometry(rRadius, rRadius, width + 0.03, 12));
    rGeo.rotateZ(Math.PI / 2);
    wg.add(new THREE.Mesh(rGeo, matteCladMat));

    // 5-spoke machined alloy star face
    const spokeGeo = trackGeo(new THREE.BoxGeometry(width + 0.05, rRadius * 1.72, radius * 0.16));
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(spokeGeo, alloyMat);
      sp.rotation.x = (i * Math.PI) / 3;
      wg.add(sp);
    }
    const capGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.06, 8));
    capGeo.rotateZ(Math.PI / 2);
    wg.add(new THREE.Mesh(capGeo, alloyMat));

    if (redCaliper) {
      const cal = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(width * 0.72, radius * 0.34, radius * 0.24)),
        nLineRedMat
      );
      cal.position.set(0, 0, radius * 0.3);
      wg.add(cal);
    }
    return wg;
  };

  const wheels: THREE.Object3D[] = [];
  let wheelRadius = 0.44;
  let frontZ = 2.4;

  // ==================== 1. MAHINDRA THAR ====================
  if (model === 'thar') {
    wheelRadius = 0.52;
    const len = 4.65;
    const w = 2.18;
    frontZ = len / 2 + 0.18;

    // Front Thar 6-slot grille + round halo LEDs canvas texture
    const grilleTex = makeTex(256, 128, (ctx, cw, ch) => {
      ctx.fillStyle = '#14161b';
      ctx.fillRect(0, 0, cw, ch);
      // 6 vertical slotted intakes
      ctx.fillStyle = '#07080a';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(56 + i * 24, 18, 16, ch - 36);
      }
      // Subtle THAR badge on right slot
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '800 13px sans-serif';
      ctx.fillText('THAR', 158, 46);
      // Round LED halo rings left & right
      for (const hx of [28, cw - 28]) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(hx, ch / 2, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.arc(hx, ch / 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const grilleMat = trackMat(new THREE.MeshStandardMaterial({ map: grilleTex, roughness: 0.35, metalness: 0.3 }));

    // High-clearance muscular lower tub & long flat hood
    makeBox(w - 0.14, 0.88, len - 0.55, paintMat, 0, 0.98, -0.15);
    // Slightly narrower raised flat Jeep-style hood
    makeBox(w - 0.52, 0.42, 1.85, paintMat, 0, 1.48, 1.15);
    // Upright flat front grille fascia
    const grillePlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.68, 0.68)), grilleMat);
    grillePlane.position.set(0, 1.24, 2.09);
    chassis.add(grillePlane);
    // Glowing round Thar LED headlights
    const hlGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12));
    hlGeo.rotateX(Math.PI / 2);
    [-0.66, 0.66].forEach((hx) => {
      const m = new THREE.Mesh(hlGeo, hlMat);
      m.position.set(hx, 1.24, 2.1);
      chassis.add(m);
    });

    // Iconic protruding rugged Thar bumper with silver-grey dual end caps & THAR center plate
    makeBox(w + 0.18, 0.38, 0.44, matteCladMat, 0, 0.72, 2.32);
    [-0.78, 0.78].forEach((bx) => makeBox(0.56, 0.24, 0.48, silverSkidMat, bx, 0.74, 2.34));
    makeBox(0.64, 0.24, 0.48, matteCladMat, 0, 0.74, 2.35);

    // Rear bumper
    makeBox(w + 0.12, 0.34, 0.32, matteCladMat, 0, 0.72, -2.32);

    // Signature boxy 3-door hardtop cabin (steep near-vertical windshield)
    makeBox(w - 0.22, 1.06, 2.52, paintMat, 0, 1.92, -0.82);
    // Windshield & side windows
    const ws = makeBox(w - 0.34, 0.86, 0.12, glassMat, 0, 1.92, 0.44);
    ws.rotation.x = -0.18;
    makeBox(w - 0.18, 0.72, 2.16, glassMat, 0, 1.94, -0.88);
    // Thick B-pillar & hardtop seam
    makeBox(w - 0.14, 0.82, 0.22, paintMat, 0, 1.94, -0.86);

    // Prominent trapezoidal off-road black wheel arch fender flares + side footstep boards
    [-1, 1].forEach((sd) => {
      makeBox(0.24, 0.22, 1.4, matteCladMat, sd * (w / 2 + 0.02), 1.06, 1.38);
      makeBox(0.24, 0.22, 1.35, matteCladMat, sd * (w / 2 + 0.02), 1.06, -1.42);
      // Side running board step
      makeBox(0.26, 0.1, 1.75, matteCladMat, sd * (w / 2 + 0.02), 0.56, -0.04);
      // Tall square side mirrors
      makeBox(0.22, 0.28, 0.16, matteCladMat, sd * (w / 2 + 0.08), 1.66, 0.28);
      // Rectangular rear LED tail lamps
      makeBox(0.18, 0.38, 0.1, tlMat, sd * 0.86, 1.18, -2.28);
    });

    // Iconic tailgate-mounted full-size spare tire on back!
    const spare = createAlloyWheel(wheelRadius * 0.92, 0.34, true, false);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.32, -2.42);
    chassis.add(spare);

    for (const wz of [1.4, -1.42]) {
      for (const wx of [-w * 0.48, w * 0.48]) {
        const wh = createAlloyWheel(wheelRadius, 0.38, true, false);
        wh.position.set(wx, wheelRadius, wz);
        root.add(wh);
        wheels.push(wh);
      }
    }
  }
  // ==================== 2. MAHINDRA SCORPIO-N ====================
  else if (model === 'scorpio') {
    wheelRadius = 0.48;
    const len = 5.25;
    const w = 2.28;
    frontZ = len / 2 + 0.08;

    const scorpioGrilleTex = makeTex(256, 96, (ctx, cw, ch) => {
      ctx.fillStyle = '#111419';
      ctx.fillRect(0, 0, cw, ch);
      // Chrome perimeter frame
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
      // 6 signature chrome vertical teeth slats
      ctx.fillStyle = '#e2e8f0';
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(28 + i * 36, 16, 10, ch - 32);
      }
      // Twin Peaks center emblem
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('M', cw / 2, ch / 2 + 8);
    });
    const sGrilleMat = trackMat(new THREE.MeshStandardMaterial({ map: scorpioGrilleTex, roughness: 0.25, metalness: 0.6 }));

    // Muscular tall 7-seater SUV lower body & sculpted hood
    makeBox(w, 0.96, len, paintMat, 0, 0.94, 0);
    // Slightly raised power-bulge hood
    makeBox(w - 0.36, 0.16, 1.65, paintMat, 0, 1.46, 1.48);
    // Bold chrome-slatted front grille
    const gPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.36, 0.48)), sGrilleMat);
    gPlane.position.set(0, 1.18, len / 2 + 0.02);
    chassis.add(gPlane);
    // Silver lower front & rear skid plates + bumper air dam
    makeBox(w - 0.1, 0.26, 0.26, matteCladMat, 0, 0.62, len / 2 + 0.04);
    makeBox(w - 0.45, 0.14, 0.3, silverSkidMat, 0, 0.48, len / 2 + 0.06);
    makeBox(w - 0.1, 0.28, 0.24, matteCladMat, 0, 0.62, -len / 2 - 0.03);
    makeBox(w - 0.5, 0.14, 0.26, silverSkidMat, 0, 0.48, -len / 2 - 0.05);

    // Tall 3-row SUV greenhouse cabin
    makeBox(w - 0.26, 0.88, 3.18, paintMat, 0, 1.82, -0.58);
    // Swept front windshield
    const ws = makeBox(w - 0.34, 0.84, 0.12, glassMat, 0, 1.76, 1.06);
    ws.rotation.x = -0.52;
    // Continuous side tinted glass with signature silver beltline trim
    makeBox(w - 0.21, 0.64, 2.94, glassMat, 0, 1.84, -0.6);
    makeBox(w - 0.18, 0.05, 2.86, chromeMat, 0, 1.5, -0.56);
    // Sleek silver roof rails on left & right
    [-0.84, 0.84].forEach((rx) => {
      makeBox(0.08, 0.09, 2.65, silverSkidMat, rx, 2.31, -0.58);
    });

    // Side steps, wheel cladding, mirrors, dual-projector headlights & tall vertical Scorpio tail lights
    [-1, 1].forEach((sd) => {
      makeBox(0.14, 0.12, 2.25, silverSkidMat, sd * (w / 2 + 0.03), 0.5, 0);
      makeBox(0.24, 0.16, 0.18, paintMat, sd * (w / 2 + 0.08), 1.52, 0.72);
      // Swept dual-projector LED headlights + lower C-shaped fog lamp bezel
      makeBox(0.42, 0.22, 0.12, hlMat, sd * 0.84, 1.2, len / 2 + 0.02);
      makeBox(0.28, 0.2, 0.1, chromeMat, sd * 0.84, 0.82, len / 2 + 0.04);
      // Tall signature Scorpio vertical rear tail lamps
      makeBox(0.22, 0.78, 0.1, tlMat, sd * 0.92, 1.38, -len / 2 - 0.02);
    });

    for (const wz of [1.56, -1.56]) {
      for (const wx of [-w * 0.48, w * 0.48]) {
        const wh = createAlloyWheel(wheelRadius, 0.34, false, false);
        wh.position.set(wx, wheelRadius, wz);
        root.add(wh);
        wheels.push(wh);
      }
    }
  }
  // ==================== 3. HYUNDAI i20 N LINE ====================
  else if (model === 'i20') {
    wheelRadius = 0.4;
    const len = 4.48;
    const w = 2.08;
    frontZ = len / 2 + 0.06;

    const i20GrilleTex = makeTex(256, 96, (ctx, cw, ch) => {
      ctx.fillStyle = '#0e1015';
      ctx.fillRect(0, 0, cw, ch);
      // Parametric black mesh pattern
      ctx.strokeStyle = '#272c36';
      ctx.lineWidth = 2;
      for (let x = 0; x < cw; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 14, ch);
        ctx.moveTo(x + 14, 0);
        ctx.lineTo(x, ch);
        ctx.stroke();
      }
      // Silver Hyundai emblem
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cw / 2, 26, 22, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Crisp white i20 N Line license plate
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cw / 2 - 48, 52, 96, 26);
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('i20 N Line', cw / 2, 70);
    });
    const i20GrilleMat = trackMat(new THREE.MeshStandardMaterial({ map: i20GrilleTex, roughness: 0.3, metalness: 0.45 }));

    // Low-slung athletic hatchback body
    makeBox(w, 0.68, len, paintMat, 0, 0.72, 0);
    // Gently sloped sporty hood
    const hood = makeBox(w - 0.14, 0.16, 1.38, paintMat, 0, 1.04, 1.46);
    hood.rotation.x = 0.1;

    // Wide cascading parametric front grille
    const gPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.38, 0.42)), i20GrilleMat);
    gPlane.position.set(0, 0.76, len / 2 + 0.02);
    chassis.add(gPlane);

    // Signature Hyundai i20 N Line RED front lip splitter & side skirts (exact match to photo!)
    makeBox(w - 0.24, 0.08, 0.18, nLineRedMat, 0, 0.4, len / 2 + 0.06);
    [-1, 1].forEach((sd) => {
      makeBox(0.08, 0.09, 2.05, nLineRedMat, sd * (w / 2 + 0.02), 0.42, -0.06);
      // Angular swept LED DRL headlights
      makeBox(0.46, 0.16, 0.12, hlMat, sd * 0.78, 0.94, len / 2 + 0.01);
      // Mirrors
      makeBox(0.22, 0.13, 0.16, paintMat, sd * (w / 2 + 0.06), 1.18, 0.62);
      // Sharp Z-shaped rear tail lights
      makeBox(0.48, 0.18, 0.1, tlMat, sd * 0.74, 0.94, -len / 2 - 0.02);
    });
    // Connected red light bar across hatchback rear
    makeBox(w - 0.45, 0.07, 0.08, tlMat, 0, 0.94, -len / 2 - 0.02);

    // Sleek coupe-like hatchback greenhouse + steeply raked windshield & rear hatch spoiler
    makeBox(w - 0.28, 0.64, 2.22, paintMat, 0, 1.35, -0.34);
    const ws = makeBox(w - 0.34, 0.76, 0.1, glassMat, 0, 1.28, 0.88);
    ws.rotation.x = -0.78;
    const rearGlass = makeBox(w - 0.36, 0.62, 0.1, glassMat, 0, 1.3, -1.62);
    rearGlass.rotation.x = 0.62;
    makeBox(w - 0.23, 0.48, 2.04, glassMat, 0, 1.36, -0.34);
    // Sporty roof hatch spoiler
    makeBox(w - 0.32, 0.09, 0.28, paintMat, 0, 1.66, -1.48);

    for (const wz of [1.38, -1.36]) {
      for (const wx of [-w * 0.48, w * 0.48]) {
        const wh = createAlloyWheel(wheelRadius, 0.28, false, true);
        wh.position.set(wx, wheelRadius, wz);
        root.add(wh);
        wheels.push(wh);
      }
    }
  }
  // ==================== 4. CRETA / MODERN COMPACT SUV ====================
  else {
    wheelRadius = 0.44;
    const len = 4.78;
    const w = 2.14;
    frontZ = len / 2 + 0.06;

    makeBox(w, 0.82, len, paintMat, 0, 0.84, 0);
    makeBox(w - 0.14, 0.22, 0.22, matteCladMat, 0, 0.52, len / 2 + 0.03);
    makeBox(w - 0.14, 0.22, 0.22, matteCladMat, 0, 0.52, -len / 2 - 0.03);
    makeBox(w - 0.6, 0.12, 0.26, silverSkidMat, 0, 0.44, len / 2 + 0.05);
    makeBox(w - 0.26, 0.76, 2.66, paintMat, 0, 1.6, -0.38);
    makeBox(w - 0.21, 0.56, 2.48, glassMat, 0, 1.6, -0.38);
    const ws = makeBox(w - 0.32, 0.74, 0.1, glassMat, 0, 1.54, 1.02);
    ws.rotation.x = -0.58;
    makeBox(1.25, 0.38, 0.08, matteCladMat, 0, 0.94, len / 2 + 0.02);

    [-1, 1].forEach((sd) => {
      makeBox(0.22, 0.14, 0.16, paintMat, sd * (w / 2 + 0.06), 1.34, 0.68);
      makeBox(0.42, 0.18, 0.1, hlMat, sd * 0.78, 0.98, len / 2 + 0.02);
      makeBox(0.44, 0.22, 0.1, tlMat, sd * 0.78, 1.02, -len / 2 - 0.02);
    });

    for (const wz of [1.46, -1.46]) {
      for (const wx of [-w * 0.48, w * 0.48]) {
        const wh = createAlloyWheel(wheelRadius, 0.31, false, false);
        wh.position.set(wx, wheelRadius, wz);
        root.add(wh);
        wheels.push(wh);
      }
    }
  }

  return {
    root,
    chassis,
    wheels,
    wheelRadius,
    headlightMats: [hlMat],
    taillightMats: [tlMat],
    frontZ,
  };
}

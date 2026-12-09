import * as THREE from 'three';

export interface BuiltUMUBus {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
}

export interface UMUBusAssetPool {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

/**
 * Builds an authentic Usha Martin University Tata Starbus matching the campus fleet:
 * golden-yellow body, terracotta-brown stripe, "USHA MARTIN UNIVERSITY, JHARKHAND" side banner,
 * curved panoramic windshield with wipers, "TATA" + "ON SCHOOL DUTY" fascia, twin dual round
 * headlights, Jharkhand JH-01 yellow license plate, side window safety grille bars, open boarding
 * doorway with metal steps, and heavy steel-hub bus tires.
 * Local +Z is forward, ground is Y = 0.
 */
export function createRealisticUMUBus(
  pool: UMUBusAssetPool,
  anisotropy: number,
  options?: {
    plateNumber?: string;
    routeCode?: string;
    openDoor?: boolean;
    pickId?: string;
    pickables?: THREE.Object3D[];
    scale?: number;
  }
): BuiltUMUBus {
  const plateNumber = options?.plateNumber ?? 'JH 01 AL 1509';
  const routeCode = options?.routeCode ?? 'E5';
  const openDoor = options?.openDoor ?? false;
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

  const makeCanvasTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
  ): THREE.CanvasTexture => {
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

  // Golden-yellow Tata Starbus paint matching photo
  const yellowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf2c224, roughness: 0.34, metalness: 0.16 })
  );
  const yellowRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf5cc3b, roughness: 0.4, metalness: 0.12 })
  );
  const brownStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e4419, roughness: 0.46, metalness: 0.08 })
  );
  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.62, metalness: 0.28 })
  );
  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x13202c, roughness: 0.14, metalness: 0.65 })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.82 })
  );
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9, metalness: 0.05 })
  );
  const hubMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.52, metalness: 0.58 })
  );
  const stepMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.58, metalness: 0.42 })
  );

  const hlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfefce8,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.18,
      roughness: 0.18,
      metalness: 0.2,
    })
  );
  const tlMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.24,
      roughness: 0.22,
    })
  );

  // Side livery texture: yellow body + terracotta brown stripe + white "USHA MARTIN UNIVERSITY, JHARKHAND" banner + grilled windows
  const sideTex = makeCanvasTex(1024, 320, (ctx, cw, ch) => {
    // Base bus yellow
    ctx.fillStyle = '#f2c224';
    ctx.fillRect(0, 0, cw, ch);

    // Subtle upper roof edge highlight
    ctx.fillStyle = '#f7d659';
    ctx.fillRect(0, 0, cw, 22);

    // Dark tinted passenger window band (y: 28..140)
    ctx.fillStyle = '#131d27';
    ctx.fillRect(28, 28, cw - 56, 114);

    // Sky reflection gradient on upper windows
    const refGrad = ctx.createLinearGradient(0, 28, 0, 142);
    refGrad.addColorStop(0, 'rgba(186, 220, 245, 0.36)');
    refGrad.addColorStop(0.55, 'rgba(30, 50, 68, 0.12)');
    refGrad.addColorStop(1, 'rgba(12, 18, 26, 0.42)');
    ctx.fillStyle = refGrad;
    ctx.fillRect(28, 28, cw - 56, 114);

    // Window vertical mullions (9 bays)
    ctx.fillStyle = '#0e1318';
    const bayCount = 9;
    const bayW = (cw - 56) / bayCount;
    for (let i = 0; i <= bayCount; i++) {
      ctx.fillRect(28 + i * bayW - 3, 26, 6, 118);
    }

    // Iconic metallic safety grille bars across lower half of passenger windows (matches photo)
    ctx.strokeStyle = 'rgba(210, 218, 226, 0.65)';
    ctx.lineWidth = 2.5;
    for (const gy of [96, 112, 128]) {
      ctx.beginPath();
      ctx.moveTo(30, gy);
      ctx.lineTo(cw - 30, gy);
      ctx.stroke();
    }
    // Subtle criss-cross wire mesh highlight
    ctx.strokeStyle = 'rgba(190, 200, 212, 0.32)';
    ctx.lineWidth = 1.5;
    for (let x = 34; x < cw - 34; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 86);
      ctx.lineTo(x + 14, 138);
      ctx.stroke();
    }

    // Black rubber window sill molding
    ctx.fillStyle = '#18181b';
    ctx.fillRect(24, 140, cw - 48, 7);

    // Signature terracotta-brown horizontal university stripe
    ctx.fillStyle = '#8e4419';
    ctx.fillRect(0, 166, cw, 28);

    // Clean white university nameplate banner centered on the stripe
    const bx = 250;
    const bw = 524;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bx, 158, bw, 46);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, 158, bw, 46);

    // Small circular UMU crest on left of white banner
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.arc(bx + 28, 181, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(bx + 28, 181, 6, 0, Math.PI * 2);
    ctx.fill();

    // Banner text matching photo: "USHA MARTIN UNIVERSITY, JHARKHAND"
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('USHA MARTIN UNIVERSITY, JHARKHAND', bx + bw / 2 + 14, 179);
    ctx.fillStyle = '#475569';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ANGARA, RANCHI  •  CAMPUS SHUTTLE FLEET', bx + bw / 2 + 14, 196);

    // Subtle body panel seam lines & lower skirt rub rail
    ctx.strokeStyle = 'rgba(100, 72, 12, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      const sx = i * (cw / 6);
      ctx.beginPath();
      ctx.moveTo(sx, 196);
      ctx.lineTo(sx, ch - 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#d4a318';
    ctx.fillRect(0, ch - 18, cw, 18);
  });

  const sideMat = trackMat(
    new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.36, metalness: 0.14 })
  );

  // Front Tata Starbus fascia texture (windshield + TATA + ON SCHOOL DUTY + grille + JH plate)
  const frontTex = makeCanvasTex(384, 384, (ctx, cw, ch) => {
    // Yellow body shell
    ctx.fillStyle = '#f2c224';
    ctx.fillRect(0, 0, cw, ch);

    // Rounded brow header
    ctx.fillStyle = '#f7d24c';
    ctx.fillRect(0, 0, cw, 26);

    // Black rubber gasket & large panoramic windshield
    ctx.fillStyle = '#11161c';
    ctx.fillRect(22, 26, cw - 44, 168);
    const wsGrad = ctx.createLinearGradient(0, 30, cw, 190);
    wsGrad.addColorStop(0, '#334e68');
    wsGrad.addColorStop(0.35, '#8bb5d6');
    wsGrad.addColorStop(0.6, '#1f3245');
    wsGrad.addColorStop(1, '#101822');
    ctx.fillStyle = wsGrad;
    ctx.fillRect(32, 36, cw - 64, 148);

    // Subtle route badge inside lower windshield ("E5")
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(routeCode, cw / 2 + 26, 174);

    // Dual diagonal windshield wipers
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cw * 0.36, 184);
    ctx.lineTo(cw * 0.16, 128);
    ctx.moveTo(cw * 0.66, 184);
    ctx.lineTo(cw * 0.44, 124);
    ctx.stroke();

    // Black horizontal TATA fascia trim bar under windshield
    ctx.fillStyle = '#1c2026';
    ctx.fillRect(28, 198, cw - 56, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TATA', cw / 2, 215);

    // "ON SCHOOL DUTY" text across yellow nose
    ctx.fillStyle = '#1f2937';
    ctx.font = '800 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ON SCHOOL DUTY', cw / 2, 248);

    // Oval chrome TATA emblem
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cw / 2, 274, 22, 13, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Horizontal black radiator intake slots
    ctx.fillStyle = '#18181b';
    ctx.fillRect(104, 294, cw - 208, 10);
    ctx.fillRect(112, 312, cw - 224, 10);

    // Twin dual round headlight housings (left & right)
    for (const hx of [54, 86, cw - 86, cw - 54]) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(hx, 294, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(hx, 294, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Yellow Jharkhand number plate centered on lower bumper
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cw / 2 - 46, 330, 92, 36);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.strokeRect(cw / 2 - 46, 330, 92, 36);
    ctx.fillStyle = '#111827';
    ctx.font = '800 13px monospace';
    const parts = plateNumber.split(' ');
    ctx.fillText(parts.slice(0, 3).join(' '), cw / 2, 345);
    ctx.fillText(parts[3] ?? '1509', cw / 2, 361);
  });

  const frontMat = trackMat(
    new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.34, metalness: 0.16 })
  );

  // Rear fascia texture (rear emergency window + USHA MARTIN UNIVERSITY + tail cluster)
  const rearTex = makeCanvasTex(384, 384, (ctx, cw, ch) => {
    ctx.fillStyle = '#f2c224';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#131d27';
    ctx.fillRect(36, 42, cw - 72, 118);
    ctx.fillStyle = '#8e4419';
    ctx.fillRect(0, 186, cw, 28);
    ctx.fillStyle = '#111827';
    ctx.textAlign = 'center';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ON SCHOOL DUTY', cw / 2, 248);
    ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('USHA MARTIN UNIVERSITY', cw / 2, 276);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cw / 2 - 44, 326, 88, 34);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cw / 2 - 44, 326, 88, 34);
    ctx.fillStyle = '#111827';
    ctx.font = '800 13px monospace';
    ctx.fillText(plateNumber, cw / 2, 348);
  });

  const rearMat = trackMat(
    new THREE.MeshStandardMaterial({ map: rearTex, roughness: 0.4, metalness: 0.12 })
  );

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  const chassis = new THREE.Group();
  root.add(chassis);

  const registerMesh = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (pickId && pickables) {
      mesh.userData.buildingId = pickId;
      pickables.push(mesh);
    }
    return mesh;
  };

  const busW = 2.68;
  const busH = 2.62;
  const busLen = 9.8;
  const bodyCenterY = 0.62 + busH / 2;

  // Main textured Tata Starbus body shell (BoxGeometry material order: +X, -X, +Y, -Y, +Z front, -Z rear)
  const mainBody = registerMesh(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(busW, busH, busLen)), [
      sideMat,
      sideMat,
      yellowRoofMat,
      darkTrimMat,
      frontMat,
      rearMat,
    ])
  );
  mainBody.position.set(0, bodyCenterY, 0);
  chassis.add(mainBody);

  // Gently crowned roof dome + roof ventilation hatches
  const roofCrown = registerMesh(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(busW - 0.24, 0.22, busLen - 0.35)), yellowRoofMat)
  );
  roofCrown.position.set(0, 0.62 + busH + 0.08, -0.04);
  chassis.add(roofCrown);

  [-2.2, 1.8].forEach((hz) => {
    const hatch = registerMesh(
      new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.1, 0.92)), darkTrimMat)
    );
    hatch.position.set(0, 0.62 + busH + 0.22, hz);
    chassis.add(hatch);
  });

  // Heavy front & rear sculpted bumpers
  const frontBumper = registerMesh(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(busW + 0.08, 0.44, 0.34)), yellowMat)
  );
  frontBumper.position.set(0, 0.78, busLen / 2 + 0.08);
  chassis.add(frontBumper);

  const rearBumper = registerMesh(
    new THREE.Mesh(trackGeo(new THREE.BoxGeometry(busW + 0.08, 0.4, 0.26)), darkTrimMat)
  );
  rearBumper.position.set(0, 0.74, -busLen / 2 - 0.06);
  chassis.add(rearBumper);

  // Twin dual-round glowing headlights on front bumper + rear tail light clusters
  const hlGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10));
  hlGeo.rotateX(Math.PI / 2);
  [-1.02, -0.76, 0.76, 1.02].forEach((hx) => {
    const lamp = new THREE.Mesh(hlGeo, hlMat);
    lamp.position.set(hx, 1.08, busLen / 2 + 0.04);
    chassis.add(lamp);
  });

  const tlGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.26, 0.1));
  [-0.95, 0.95].forEach((tx) => {
    const lamp = new THREE.Mesh(tlGeo, tlMat);
    lamp.position.set(tx, 1.04, -busLen / 2 - 0.04);
    chassis.add(lamp);
  });

  // Front boarding doorway recess + ribbed entry steps on left side (+X) behind front axle
  const doorZ = 2.05;
  const doorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 2.25, 1.08)),
    openDoor ? darkTrimMat : glassMat
  );
  doorFrame.position.set(busW / 2 + 0.01, 1.72, doorZ);
  chassis.add(doorFrame);

  if (openDoor) {
    // Visible metallic entry steps matching parked bus in user photo
    [0.72, 1.02, 1.32].forEach((sy) => {
      const step = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.06, 0.92)), stepMat);
      step.position.set(busW / 2 - 0.04, sy, doorZ);
      chassis.add(step);
    });
  }

  // Side-view bus mirrors mounted on forward stalks
  [-1, 1].forEach((sd) => {
    const stalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.05, 0.05)), darkTrimMat);
    stalk.position.set(sd * (busW / 2 + 0.14), 2.58, busLen / 2 - 0.15);
    chassis.add(stalk);
    const mirror = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.42, 0.2)), darkTrimMat);
    mirror.position.set(sd * (busW / 2 + 0.28), 2.42, busLen / 2 - 0.05);
    chassis.add(mirror);
  });

  // Subtle dark wheel arches + heavy bus tires with dark-grey steel hubs
  const wheelRadius = 0.56;
  const tireGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.36, 14));
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.39, 10));
  hubGeo.rotateZ(Math.PI / 2);
  const lugGeo = trackGeo(new THREE.BoxGeometry(0.41, 0.34, 0.08));

  const wheels: THREE.Object3D[] = [];
  for (const wz of [3.2, -2.8]) {
    for (const wx of [-busW / 2 + 0.04, busW / 2 - 0.04]) {
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      const hub = new THREE.Mesh(hubGeo, hubMat);
      const lugA = new THREE.Mesh(lugGeo, chromeMat);
      const lugB = new THREE.Mesh(lugGeo, chromeMat);
      lugB.rotation.x = Math.PI / 2;
      wg.add(tire, hub, lugA, lugB);
      wg.position.set(wx, wheelRadius, wz);
      root.add(wg);
      wheels.push(wg);
    }
  }

  // Dark undercarriage axle box so bus feels grounded
  const underbody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(busW - 0.45, 0.28, busLen - 1.2)),
    darkTrimMat
  );
  underbody.position.set(0, 0.56, 0);
  chassis.add(underbody);

  // Subtle side brown accent bar relief
  [-1, 1].forEach((sd) => {
    const rail = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.04, 0.08, busLen - 0.4)),
      brownStripeMat
    );
    rail.position.set(sd * (busW / 2 + 0.01), 0.72, 0);
    chassis.add(rail);
  });

  return {
    root,
    chassis,
    wheels,
    wheelRadius,
    headlightMats: [hlMat],
    taillightMats: [tlMat],
  };
}

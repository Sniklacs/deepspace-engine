// ============================================================================
// 3D SPIKE — THE SCENE (Nov 22 2026, 3d-spike crew).
//
// A real Three.js buggy cockpit, built from primitives and painted canvas
// textures for $0, per the brief. This module is loaded ONLY by the
// /spike-cockpit lab route, dynamically, behind ?on=1 — the shipping game
// never imports it and no live surface links here.
//
// Hans's shape, from his approved buggy-cab drawing:
//   - THE WHEEL low-center, a real 3D wheel you drag in a circle to steer.
//   - THE GUN STICK at the right hand: drag to aim, FIRE button on it.
//   - Gauges SPEED / FUEL / HULL as live canvas dials on the dash.
//   - Radar top-left, LIVE — enemies red, neutrals blue (the radar law).
//   - The holo sight stands center-windshield; the whole sight turns red
//     on a target (the sight law, Nov 22).
//   - Green Halo dressing: emerald instrument light everywhere.
// The world: dusk alien ground that rolls under you, rocks, three target
// drones, fog eating the distance, stars as round POINTS — the cheat
// sheet (cockpit rich, world light) applied on purpose.
//
// Performance discipline: renderer pixel ratio capped by spike-logic's
// cappedPixelRatio (ratio ≤ 1.5 AND total ≤ 1.4M backing pixels), no
// shadows, Lambert materials, ~45 draw calls. The FPS ledger is the
// verdict instrument; stats() hands it to the drive.
// ============================================================================

import * as THREE from "three";
import {
  FireControl,
  FpsLedger,
  WHEEL_MAX_RAD,
  cappedPixelRatio,
  newDriveState,
  pointerAngle,
  speedKph,
  stepDrive,
  wheelAngleFromDrag,
  wheelToSteer,
  type DriveState,
} from "./spike-logic";

export interface SpikeStats {
  ready: boolean;
  rendererString: string;
  pixelRatio: number;
  backingWidth: number;
  backingHeight: number;
  backingPixels: number;
  drawCalls: number;
  triangles: number;
  ledger: ReturnType<FpsLedger["summary"]>;
  /** The frame WORK itself (update + render), timed inside the loop —
   *  separates what the scene costs from how often the browser lets
   *  the loop run (headless rigs throttle RAF; a phone does not). */
  work: { updateAvgMs: number; renderAvgMs: number; workP95Ms: number; samples: number };
  drive: { speedKph: number; odometerM: number; shots: number; hits: number; wheelRad: number; auto: boolean };
}

export interface SpikeHandle {
  ready: boolean;
  stats: () => SpikeStats;
  setThrottle: (v: number) => void;
  setBrake: (v: number) => void;
  setWheel: (rad: number) => void;
  setAim: (yawRad: number, pitchRad: number) => void;
  pressFire: () => void;
  releaseFire: () => void;
  startLedger: () => void;
  /** One GL-canvas frame as a data URL (renders once, reads back in the
   *  same task) — the end-of-drive visual when the rig's compositor
   *  cannot spare a surface for a CDP screenshot. */
  snapshot: () => string;
  autoDrive: (seconds: number) => Promise<SpikeStats>;
  dispose: () => void;
}

// ---------------------------------------------------------------------------
// Small deterministic noise for the ground — a pure function of world
// coordinates, so the terrain patch can re-window around the buggy and
// the ground never swims or seams.
// ---------------------------------------------------------------------------
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function groundHeight(x: number, z: number): number {
  return vnoise(x * 0.018, z * 0.018) * 4.2 + vnoise(x * 0.09, z * 0.09) * 0.7 - 2.1;
}

// ---------------------------------------------------------------------------
// DOM helpers — every overlay lives inside the host, nothing escapes.
// ---------------------------------------------------------------------------
function makeEl<K extends keyof HTMLElementTagNameMap>(
  tag: K, css: string, parent: HTMLElement,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.style.cssText = css;
  parent.appendChild(e);
  return e;
}
const NO_TOUCH = "touch-action:none;user-select:none;-webkit-user-select:none;";

export function createSpikeScene(host: HTMLElement): SpikeHandle {
  host.style.position = "fixed";
  host.style.inset = "0";
  host.style.overflow = "hidden";
  host.style.background = "#0a0612";

  // ---- state -------------------------------------------------------------
  let drive: DriveState = newDriveState();
  const fire = new FireControl();
  let ledger = new FpsLedger();
  let wheel = 0; // radians, -WHEEL_MAX_RAD..+WHEEL_MAX_RAD
  let aimYaw = 0, aimPitch = 0;
  let pedalGas = 0, pedalBrake = 0;
  let rigGas: number | null = null, rigBrake: number | null = null;
  let shots = 0, hits = 0;
  let contextLost = false;
  let disposed = false;

  // ---- renderer ----------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const cssW = Math.max(1, host.clientWidth), cssH = Math.max(1, host.clientHeight);
  const cap = cappedPixelRatio(window.devicePixelRatio || 1, cssW, cssH);
  renderer.setPixelRatio(cap.ratio);
  renderer.setSize(cssW, cssH);
  renderer.domElement.style.cssText = "position:absolute;inset:0;display:block;";
  host.appendChild(renderer.domElement);
  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    contextLost = true;
    ledger.noteContextLoss();
  });

  const gl = renderer.getContext();
  let rendererString = "unknown";
  try {
    const ext = gl.getExtension("WEBGL_debug_renderer_info") as
      | { UNMASKED_RENDERER_WEBGL: number }
      | null;
    if (ext) rendererString = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch { /* the ledger stands without the name */ }

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x3a2338, 42, 195);

  // Sky: a painted dusk gradient as the background.
  {
    const c = document.createElement("canvas");
    c.width = 4; c.height = 256;
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#120b2e");
    grad.addColorStop(0.45, "#33204d");
    grad.addColorStop(0.72, "#6e3350");
    grad.addColorStop(0.9, "#b3543f");
    grad.addColorStop(1, "#c96a44");
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
  }

  const camera = new THREE.PerspectiveCamera(70, cssW / cssH, 0.05, 900);
  const buggy = new THREE.Group();
  buggy.rotation.order = "YXZ";
  buggy.add(camera);
  camera.position.set(0, 0, 0);
  scene.add(buggy);
  let cabPitch = 0;

  scene.add(new THREE.HemisphereLight(0x8a7bd8, 0x3a2418, 0.85));
  const sun = new THREE.DirectionalLight(0xff9a5c, 1.1);
  sun.position.set(-40, 26, -60);
  scene.add(sun);
  scene.add(sun.target);

  // Stars — round points from a radial sprite, never square splats.
  {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d")!;
    const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, "rgba(255,255,255,1)");
    rg.addColorStop(0.35, "rgba(210,220,255,0.7)");
    rg.addColorStop(1, "rgba(210,220,255,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
    const sprite = new THREE.CanvasTexture(c);
    const N = 650;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const az = Math.random() * Math.PI * 2;
      const el = Math.random() * Math.PI * 0.46 + 0.04;
      const r = 700;
      pos[i * 3] = Math.cos(el) * Math.sin(az) * r;
      pos[i * 3 + 1] = Math.sin(el) * r;
      pos[i * 3 + 2] = -Math.cos(el) * Math.cos(az) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 2.2, sizeAttenuation: false, map: sprite, transparent: true,
      depthWrite: false, fog: false, color: 0xdfe8ff,
    });
    const stars = new THREE.Points(geo, mat);
    stars.name = "stars";
    scene.add(stars);
    // The dome follows the buggy so the sky never runs out.
    (scene.userData as { stars?: THREE.Points }).stars = stars;
  }

  // ---- terrain -------------------------------------------------------------
  const TER_SIZE = 340, TER_SEG = 108;
  const terGeo = new THREE.PlaneGeometry(TER_SIZE, TER_SIZE, TER_SEG, TER_SEG);
  terGeo.rotateX(-Math.PI / 2);
  const groundCanvas = document.createElement("canvas");
  groundCanvas.width = 512; groundCanvas.height = 512;
  {
    const g = groundCanvas.getContext("2d")!;
    g.fillStyle = "#6b3a2e";
    g.fillRect(0, 0, 512, 512);
    const palette = ["#7d4a33", "#59302a", "#86604a", "#4a2c44", "#75452f", "#5d3644"];
    for (let i = 0; i < 900; i++) {
      g.fillStyle = palette[(Math.random() * palette.length) | 0];
      g.globalAlpha = 0.12 + Math.random() * 0.25;
      const r = 6 + Math.random() * 42;
      g.beginPath();
      g.arc(Math.random() * 512, Math.random() * 512, r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(26, 26);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  const terMat = new THREE.MeshLambertMaterial({ map: groundTex, vertexColors: true });
  const terrain = new THREE.Mesh(terGeo, terMat);
  terrain.frustumCulled = false;
  scene.add(terrain);

  let terOriginX = 0, terOriginZ = 0;
  const terPosAttr = terGeo.getAttribute("position") as THREE.BufferAttribute;
  const terColors = new Float32Array(terPosAttr.count * 3);
  terGeo.setAttribute("color", new THREE.BufferAttribute(terColors, 3));
  const segStep = TER_SIZE / TER_SEG;
  function paintTerrain(ox: number, oz: number): void {
    terOriginX = ox; terOriginZ = oz;
    for (let i = 0; i < terPosAttr.count; i++) {
      const lx = terPosAttr.getX(i), lz = terPosAttr.getZ(i);
      const wx = lx + ox, wz = lz + oz;
      const h = groundHeight(wx, wz);
      terPosAttr.setY(i, h);
      // Paint by height: low ground dark red-brown, high ground dusty mauve.
      const t = Math.min(1, Math.max(0, (h + 2.4) / 5.2));
      terColors[i * 3] = 0.62 + t * 0.38;
      terColors[i * 3 + 1] = 0.55 + t * 0.33;
      terColors[i * 3 + 2] = 0.58 + t * 0.42;
    }
    terPosAttr.needsUpdate = true;
    (terGeo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    terGeo.computeVertexNormals();
    terrain.position.set(ox, 0, oz);
    const tileWorld = TER_SIZE / 26;
    groundTex.offset.set((ox / tileWorld) % 1, (-oz / tileWorld) % 1);
  }
  paintTerrain(0, 0);

  // ---- rocks (instanced, recycled ahead of the buggy) ----------------------
  const ROCK_N = 42;
  const rockMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x74504a }),
    ROCK_N,
  );
  rockMesh.frustumCulled = false;
  scene.add(rockMesh);
  interface Rock { x: number; z: number; s: number; rot: number }
  const rocks: Rock[] = [];
  const dummy = new THREE.Object3D();
  function placeRock(r: Rock): void {
    dummy.position.set(r.x, groundHeight(r.x, r.z) + r.s * 0.25, r.z);
    dummy.rotation.set(0, r.rot, 0);
    dummy.scale.setScalar(r.s);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(rocks.indexOf(r), dummy.matrix);
    rockMesh.instanceMatrix.needsUpdate = true;
  }
  for (let i = 0; i < ROCK_N; i++) {
    const r: Rock = {
      x: (Math.random() - 0.5) * 300, z: (Math.random() - 0.5) * 300,
      s: 0.7 + Math.random() * 2.6, rot: Math.random() * Math.PI * 2,
    };
    if (Math.hypot(r.x, r.z) < 12) r.x += 24; // keep the spawn pad clear
    rocks.push(r);
    placeRock(r);
  }

  // ---- drones ----------------------------------------------------------------
  interface Drone {
    group: THREE.Group;
    anchorX: number; anchorZ: number; phase: number; hp: number; flash: number;
    body: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshLambertMaterial>;
  }
  const drones: Drone[] = [];
  for (let i = 0; i < 3; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.85),
      new THREE.MeshLambertMaterial({ color: 0xff5a3c, emissive: 0x661505 }),
    );
    group.add(body);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.07, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xffa03c }),
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    scene.add(group);
    const d: Drone = {
      group, body,
      anchorX: 26 * (i - 1), anchorZ: -55 - i * 22,
      phase: i * 2.1, hp: 3, flash: 0,
    };
    drones.push(d);
  }

  // ---- the cockpit (bolted to the camera — the MechWarrior cheat) ---------
  const cockpit = new THREE.Group();
  camera.add(cockpit);
  const hullMat = new THREE.MeshLambertMaterial({ color: 0x22392c });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x111a14 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0x39ff9a });

  function box(
    w: number, h: number, d: number, x: number, y: number, z: number,
    mat: THREE.Material, rx = 0, ry = 0, rz = 0,
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    cockpit.add(m);
    return m;
  }
  // Dash console + gauge face.
  box(0.52, 0.20, 0.16, 0, -0.335, -0.82, hullMat, -0.32);
  box(0.56, 0.05, 0.20, 0, -0.235, -0.80, darkMat, -0.32);
  // A-pillars + top bar + roof hint — the armored cab frame.
  box(0.055, 0.78, 0.07, -0.235, 0.16, -0.78, hullMat, -0.1, 0, 0.24);
  box(0.055, 0.78, 0.07, 0.235, 0.16, -0.78, hullMat, -0.1, 0, -0.24);
  box(0.53, 0.06, 0.07, 0, 0.50, -0.80, hullMat);
  box(0.53, 0.04, 0.42, 0, 0.545, -0.55, darkMat);
  // Side cheeks.
  box(0.05, 0.30, 0.5, -0.26, -0.18, -0.62, hullMat, 0, 0.35);
  box(0.05, 0.30, 0.5, 0.26, -0.18, -0.62, hullMat, 0, -0.35);
  // Emerald light strips.
  box(0.012, 0.5, 0.012, -0.205, 0.14, -0.755, glowMat, -0.1, 0, 0.24);
  box(0.012, 0.5, 0.012, 0.205, 0.14, -0.755, glowMat, -0.1, 0, -0.24);
  box(0.40, 0.012, 0.012, 0, -0.245, -0.715, glowMat, -0.32);

  // Gauges — one canvas, three dials, redrawn at ~8 Hz.
  const gaugeCanvas = document.createElement("canvas");
  gaugeCanvas.width = 1024; gaugeCanvas.height = 300;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.44, 0.129),
    new THREE.MeshBasicMaterial({ map: gaugeTex }),
  );
  gaugePlane.position.set(0, -0.315, -0.733);
  gaugePlane.rotation.x = -0.32;
  cockpit.add(gaugePlane);

  function drawDial(
    g: CanvasRenderingContext2D, cx: number, cy: number, r: number,
    frac: number, label: string, value: string,
  ): void {
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    g.beginPath();
    g.arc(cx, cy, r, a0, a1);
    g.strokeStyle = "#123f2a";
    g.lineWidth = 10;
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, r, a0, a0 + (a1 - a0) * Math.min(1, Math.max(0, frac)));
    g.strokeStyle = "#2affa0";
    g.lineWidth = 10;
    g.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (a1 - a0) * (i / 10);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      g.lineTo(cx + Math.cos(a) * (r - 2), cy + Math.sin(a) * (r - 2));
      g.strokeStyle = "#9fe8c4";
      g.lineWidth = 3;
      g.stroke();
    }
    const na = a0 + (a1 - a0) * Math.min(1, Math.max(0, frac));
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(na) * (r - 16), cy + Math.sin(na) * (r - 16));
    g.strokeStyle = "#ffb03a";
    g.lineWidth = 6;
    g.stroke();
    g.fillStyle = "#c9ffe4";
    g.font = "bold 30px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(label, cx, cy - r - 12);
    g.font = "bold 44px system-ui, sans-serif";
    g.fillText(value, cx, cy + r * 0.62);
  }
  function drawGauges(): void {
    const g = gaugeCanvas.getContext("2d")!;
    g.fillStyle = "#050d08";
    g.fillRect(0, 0, 1024, 300);
    const kph = speedKph(drive);
    drawDial(g, 170, 165, 105, kph / 140, "SPEED", `${Math.round(kph)}`);
    drawDial(g, 512, 165, 105, drive.fuel, "FUEL", `${Math.round(drive.fuel * 100)}%`);
    drawDial(g, 854, 165, 105, drive.hull, "HULL", `${Math.round(drive.hull * 100)}%`);
    gaugeTex.needsUpdate = true;
  }
  drawGauges();

  // THE WHEEL — torus rim, three spokes, hub. Spins with the drag.
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0, -0.335, -0.52);
  wheelGroup.rotation.x = -0.30;
  cockpit.add(wheelGroup);
  const wheelSpin = new THREE.Group();
  wheelGroup.add(wheelSpin);
  {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.026, 10, 30), darkMat);
    wheelSpin.add(rim);
    for (const a of [0, Math.PI * 0.62, -Math.PI * 0.62]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.315, 0.042, 0.028), hullMat);
      spoke.rotation.z = a;
      wheelSpin.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.055, 18), hullMat);
    hub.rotation.x = Math.PI / 2;
    wheelSpin.add(hub);
    const hubGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.058, 12), glowMat);
    hubGlow.rotation.x = Math.PI / 2;
    wheelSpin.add(hubGlow);
  }
  // Column down from the wheel.
  box(0.05, 0.16, 0.05, 0, -0.47, -0.47, darkMat, 0.5);

  // The gun snout at the right hand — turns with the aim.
  const gunPivot = new THREE.Group();
  gunPivot.position.set(0.145, -0.185, -0.80);
  gunPivot.rotation.order = "YXZ";
  cockpit.add(gunPivot);
  {
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.17, 10), darkMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.z = -0.06;
    gunPivot.add(snout);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.02, 10), glowMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.z = -0.145;
    gunPivot.add(muzzle);
  }

  // ---- tracers (pooled) ------------------------------------------------------
  interface Tracer { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }
  const tracers: Tracer[] = [];
  const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 7);
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0x7dffce });
  for (let i = 0; i < 22; i++) {
    const mesh = new THREE.Mesh(tracerGeo, tracerMat);
    mesh.visible = false;
    scene.add(mesh);
    tracers.push({ mesh, vel: new THREE.Vector3(), life: 0 });
  }
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
  function spawnTracer(): void {
    const t = tracers.find((x) => x.life <= 0);
    if (!t) return;
    gunPivot.getWorldPosition(_v1);
    gunPivot.getWorldQuaternion(_q);
    _v2.set(0, 0, -1).applyQuaternion(_q);
    t.mesh.position.copy(_v1).addScaledVector(_v2, 0.2);
    t.mesh.lookAt(_v1.clone().addScaledVector(_v2, 2));
    t.vel.copy(_v2).multiplyScalar(240);
    t.life = 0.55;
    t.mesh.visible = true;
    shots += 1;
  }

  // ---- DOM overlays ------------------------------------------------------------
  const ui = makeEl("div", `position:absolute;inset:0;pointer-events:none;${NO_TOUCH}`, host);

  // Radar — top-left, LIVE (the radar law: enemies red, neutrals blue).
  const radarWrap = makeEl("div",
    "position:absolute;top:10px;left:10px;width:132px;height:132px;border-radius:50%;" +
    "background:rgba(3,20,10,0.72);border:2px solid rgba(42,255,160,0.55);overflow:hidden;pointer-events:none;", ui);
  const radarCanvas = makeEl("canvas", "width:132px;height:132px;display:block;", radarWrap);
  radarCanvas.width = 264; radarCanvas.height = 264;
  const radarLabel = makeEl("div",
    "position:absolute;top:146px;left:10px;width:132px;text-align:center;color:#2affa0;" +
    "font:bold 13px system-ui,sans-serif;letter-spacing:2px;", ui);
  radarLabel.textContent = "RADAR";
  function drawRadar(): void {
    const g = radarCanvas.getContext("2d")!;
    const C = 132, R = 128, RANGE = 120;
    g.clearRect(0, 0, 264, 264);
    g.strokeStyle = "rgba(42,255,160,0.5)";
    g.lineWidth = 2;
    for (const rr of [R * 0.33, R * 0.66, R]) {
      g.beginPath(); g.arc(C, C, rr, 0, Math.PI * 2); g.stroke();
    }
    g.beginPath(); g.moveTo(C - R, C); g.lineTo(C + R, C); g.stroke();
    g.beginPath(); g.moveTo(C, C - R); g.lineTo(C, C + R); g.stroke();
    const sweep = (performance.now() / 1600) % (Math.PI * 2);
    g.beginPath();
    g.moveTo(C, C);
    g.lineTo(C + Math.cos(sweep) * R, C + Math.sin(sweep) * R);
    g.strokeStyle = "rgba(42,255,160,0.8)";
    g.stroke();
    const plot = (wx: number, wz: number, color: string, size: number) => {
      // World offset rotated into the buggy's frame: ahead is up.
      const dx = wx - drive.x, dz = wz - drive.z;
      const cos = Math.cos(drive.heading), sin = Math.sin(drive.heading);
      const fwd = dx * sin + dz * -cos; // forward component
      const right = dx * cos + dz * sin;
      const dist = Math.hypot(dx, dz);
      if (dist > RANGE) return;
      const px = C + (right / RANGE) * R;
      const py = C - (fwd / RANGE) * R;
      g.fillStyle = color;
      g.beginPath(); g.arc(px, py, size, 0, Math.PI * 2); g.fill();
    };
    for (const r of rocks) plot(r.x, r.z, "#7fa8ff", 4);
    for (const d of drones) {
      const p = d.group.position;
      plot(p.x, p.z, "#ff4b3a", 7);
    }
    // Own ship: center triangle, pointing up.
    g.fillStyle = "#eafff3";
    g.beginPath();
    g.moveTo(C, C - 10); g.lineTo(C - 7, C + 8); g.lineTo(C + 7, C + 8);
    g.closePath(); g.fill();
  }

  // The holo sight — center windshield, turns red on a target.
  const sight = makeEl("div",
    "position:absolute;left:50%;top:44%;width:118px;height:118px;margin:-59px 0 0 -59px;pointer-events:none;", ui);
  sight.innerHTML =
    `<svg width="118" height="118" viewBox="0 0 118 118">` +
    `<circle cx="59" cy="59" r="52" fill="none" stroke-width="2.5" class="sight-ring"/>` +
    `<circle cx="59" cy="59" r="30" fill="none" stroke-width="1.5" class="sight-ring"/>` +
    `<circle cx="59" cy="59" r="4.5" class="sight-dot"/>` +
    `<path d="M59 2v18M59 98v18M2 59h18M98 59h18" stroke-width="2.5" class="sight-ring"/></svg>`;
  const sightStyle = document.createElement("style");
  sightStyle.textContent =
    ".sight-ring{stroke:rgba(255,90,70,0.85)}.sight-dot{fill:#ff3b2a}" +
    ".sight-hot .sight-ring{stroke:#ff2015}.sight-hot .sight-dot{fill:#ff2015}";
  sight.appendChild(sightStyle);

  // HUD — the ledger, live, top-center.
  const hud = makeEl("div",
    "position:absolute;top:8px;left:50%;transform:translateX(-50%);color:#b9ffd9;" +
    "font:13px ui-monospace,Menlo,monospace;text-align:center;white-space:pre;" +
    "background:rgba(2,12,6,0.55);padding:5px 12px;border-radius:8px;pointer-events:none;", ui);
  const scoreLine = makeEl("div",
    "position:absolute;top:10px;right:12px;color:#ffd9a0;font:bold 16px system-ui,sans-serif;" +
    "text-align:right;pointer-events:none;", ui);

  // Pedals — bottom-left, big.
  function pedal(label: string, color: string, left: string): HTMLDivElement {
    const b = makeEl("div",
      `position:absolute;bottom:18px;left:${left};width:86px;height:118px;border-radius:14px;` +
      `background:${color};border:2px solid rgba(255,255,255,0.35);color:#04140a;` +
      `font:bold 19px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;pointer-events:auto;${NO_TOUCH}`, ui);
    b.textContent = label;
    return b;
  }
  const gasBtn = pedal("GAS", "rgba(42,255,160,0.85)", "14px");
  const brakeBtn = pedal("BRKE", "rgba(255,176,58,0.9)", "112px");
  const bindHold = (e: HTMLElement, set: (v: number) => void) => {
    e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); set(1); });
    const off = () => set(0);
    e.addEventListener("pointerup", off);
    e.addEventListener("pointerleave", off);
    e.addEventListener("pointercancel", off);
  };
  bindHold(gasBtn, (v) => { pedalGas = v; });
  bindHold(brakeBtn, (v) => { pedalBrake = v; });

  // The wheel drag zone — bottom-center, over the 3D wheel.
  const wheelZone = makeEl("div",
    "position:absolute;left:50%;bottom:2%;width:250px;height:250px;margin-left:-125px;border-radius:50%;" +
    `pointer-events:auto;${NO_TOUCH}`, ui);
  const wheelHint = makeEl("div",
    "position:absolute;left:50%;bottom:calc(2% + 252px);transform:translateX(-50%);color:rgba(185,255,217,0.75);" +
    "font:12px system-ui,sans-serif;letter-spacing:1px;pointer-events:none;", ui);
  wheelHint.textContent = "DRAG THE WHEEL TO STEER";
  let wheelDrag: { startPtr: number; startWheel: number; cx: number; cy: number } | null = null;
  wheelZone.addEventListener("pointerdown", (ev) => {
    const r = wheelZone.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    wheelDrag = { startPtr: pointerAngle(cx, cy, ev.clientX, ev.clientY), startWheel: wheel, cx, cy };
    wheelZone.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  wheelZone.addEventListener("pointermove", (ev) => {
    if (!wheelDrag) return;
    wheel = wheelAngleFromDrag(
      wheelDrag.startPtr, pointerAngle(wheelDrag.cx, wheelDrag.cy, ev.clientX, ev.clientY),
      wheelDrag.startWheel,
    );
  });
  const wheelOff = () => { wheelDrag = null; };
  wheelZone.addEventListener("pointerup", wheelOff);
  wheelZone.addEventListener("pointercancel", wheelOff);

  // The gun stick — bottom-right: drag the knob to aim, FIRE on its head.
  const stickBase = makeEl("div",
    "position:absolute;right:16px;bottom:150px;width:148px;height:148px;border-radius:50%;" +
    `background:rgba(10,30,18,0.6);border:2px solid rgba(42,255,160,0.4);pointer-events:auto;${NO_TOUCH}`, ui);
  const stickKnob = makeEl("div",
    "position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;" +
    `background:radial-gradient(circle at 38% 32%, #3d6b4d, #16281c);border:2px solid rgba(185,255,217,0.6);pointer-events:none;`, stickBase);
  const stickLabel = makeEl("div",
    "position:absolute;right:16px;bottom:304px;width:148px;text-align:center;color:rgba(185,255,217,0.8);" +
    "font:12px system-ui,sans-serif;letter-spacing:1px;pointer-events:none;", ui);
  stickLabel.textContent = "GUN STICK — DRAG TO AIM";
  let stickDrag: { id: number } | null = null;
  const AIM_YAW_MAX = 0.38, AIM_PITCH_MAX = 0.24;
  stickBase.addEventListener("pointerdown", (ev) => {
    stickDrag = { id: ev.pointerId };
    stickBase.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  });
  stickBase.addEventListener("pointermove", (ev) => {
    if (!stickDrag || ev.pointerId !== stickDrag.id) return;
    const r = stickBase.getBoundingClientRect();
    const dx = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const cl = Math.hypot(dx, dy);
    const k = cl > 1 ? 1 / cl : 1;
    aimYaw = dx * k * AIM_YAW_MAX;
    aimPitch = -dy * k * AIM_PITCH_MAX;
    stickKnob.style.transform = `translate(${dx * k * 40}px, ${dy * k * 40}px)`;
  });
  const stickOff = () => { stickDrag = null; };
  stickBase.addEventListener("pointerup", stickOff);
  stickBase.addEventListener("pointercancel", stickOff);

  // FIRE — on the stick's head, big and red; the AUTO lamp beside it.
  const fireBtn = makeEl("div",
    "position:absolute;right:26px;bottom:26px;width:104px;height:104px;border-radius:50%;" +
    "background:radial-gradient(circle at 40% 32%, #ff7a5c, #b81f0e);border:3px solid rgba(255,255,255,0.45);" +
    `color:#fff;font:bold 21px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;pointer-events:auto;${NO_TOUCH}`, ui);
  fireBtn.textContent = "FIRE";
  const autoLamp = makeEl("div",
    "position:absolute;right:142px;bottom:64px;color:#5c7a68;font:bold 15px system-ui,sans-serif;pointer-events:none;", ui);
  autoLamp.textContent = "AUTO ○";
  fireBtn.addEventListener("pointerdown", (ev) => { ev.preventDefault(); fire.press(performance.now()); });
  const fireOff = () => fire.release(performance.now());
  fireBtn.addEventListener("pointerup", fireOff);
  fireBtn.addEventListener("pointerleave", fireOff);
  fireBtn.addEventListener("pointercancel", fireOff);

  // ---- the loop ---------------------------------------------------------------
  let raf = 0;
  let lastT = performance.now();
  const workSamples: { update: number; render: number }[] = [];
  let gaugeAt = 0, radarAt = 0, hudAt = 0;
  let fireCooldown = 0;
  let auto: { until: number; nextPressAt: number; pressing: boolean; resolve: (s: SpikeStats) => void } | null = null;

  const stats = (): SpikeStats => {
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    return {
      ready: true,
      rendererString,
      pixelRatio: pr,
      backingWidth: Math.round(size.x * pr),
      backingHeight: Math.round(size.y * pr),
      backingPixels: Math.round(size.x * pr) * Math.round(size.y * pr),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      ledger: ledger.summary(),
      work: (() => {
        const n = workSamples.length;
        if (n === 0) return { updateAvgMs: 0, renderAvgMs: 0, workP95Ms: 0, samples: 0 };
        const totals = workSamples.map((w) => w.update + w.render).sort((a, b) => a - b);
        return {
          updateAvgMs: workSamples.reduce((a, w) => a + w.update, 0) / n,
          renderAvgMs: workSamples.reduce((a, w) => a + w.render, 0) / n,
          workP95Ms: totals[Math.min(n - 1, Math.floor(0.95 * n))],
          samples: n,
        };
      })(),
      drive: {
        speedKph: speedKph(drive), odometerM: drive.odometer,
        shots, hits, wheelRad: wheel, auto: fire.auto,
      },
    };
  };

  function nearestDroneAim(): { yaw: number; pitch: number; angle: number } | null {
    // Aim angles (buggy frame) to the nearest drone, for the auto-drive
    // and for the sight's on-target read.
    let best: { yaw: number; pitch: number; angle: number } | null = null;
    for (const d of drones) {
      const p = d.group.position;
      const dx = p.x - drive.x, dz = p.z - drive.z;
      const dy = p.y - (groundHeight(drive.x, drive.z) + 1.4);
      const dist = Math.hypot(dx, dz);
      if (dist < 4) continue;
      const worldYaw = Math.atan2(dx, -dz); // heading convention: 0 = -Z
      let yaw = worldYaw - drive.heading;
      while (yaw > Math.PI) yaw -= 2 * Math.PI;
      while (yaw < -Math.PI) yaw += 2 * Math.PI;
      const pitch = Math.atan2(dy, dist);
      const angle = Math.hypot(yaw, pitch);
      if (!best || angle < best.angle) best = { yaw, pitch, angle };
    }
    return best;
  }

  function frame(now: number): void {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    // Frame pacing: render at most ~60 times a second, the cadence a
    // phone's vsync would impose. On a hardware display this gate never
    // bites (RAF itself is vsync-paced); on an uncapped rig it keeps
    // the loop honest and leaves the renderer idle gaps. The ledger
    // counts only rendered frames, and the work instrumentation prices
    // each one — pacing hides nothing.
    if (now - lastT < 15.5) return;
    const workT0 = performance.now();
    const dtMs = now - lastT;
    lastT = now;
    const dt = Math.min(0.1, dtMs / 1000);
    ledger.push(dtMs);

    // Auto-drive: the rig's scripted hands — throttle up, wheel sweeping,
    // aim tracking the nearest drone, fire in bursts spaced past the
    // double-tap window so the law's auto never latches by accident.
    if (auto) {
      if (now >= auto.until) {
        const done = auto;
        auto = null;
        if (fire.held) fire.release(now);
        rigGas = null;
        done.resolve(stats());
      } else {
        rigGas = 0.85;
        const aimNow = nearestDroneAim();
        if (aimNow && Math.abs(aimNow.yaw) < 1.25) {
          // Steer at the drone like a player would — the wheel carries
          // the buggy's nose onto it, the stick does the fine work.
          wheel = Math.max(-1, Math.min(1, aimNow.yaw * 2.0)) * WHEEL_MAX_RAD * 0.85;
        } else {
          wheel = Math.sin(now * 0.00042) * WHEEL_MAX_RAD * 0.72;
        }
        const aim = nearestDroneAim();
        if (aim) {
          aimYaw = Math.max(-0.38, Math.min(0.38, aim.yaw));
          aimPitch = Math.max(-0.24, Math.min(0.24, aim.pitch));
        }
        if (now >= auto.nextPressAt) {
          if (!auto.pressing) {
            fire.press(now);
            auto.pressing = true;
            auto.nextPressAt = now + 480;
          } else {
            fire.release(now);
            auto.pressing = false;
            auto.nextPressAt = now + 1250;
          }
        }
      }
    }

    // Drive.
    const input = {
      throttle: rigGas !== null ? rigGas : pedalGas,
      brake: rigBrake !== null ? rigBrake : pedalBrake,
      steer: wheelToSteer(wheel),
    };
    drive = stepDrive(drive, input, dt);
    buggy.position.set(drive.x, groundHeight(drive.x, drive.z) + 1.5, drive.z);
    // Slope feel: pitch the cab with the ground, gently (smoothed).
    const ahead = groundHeight(
      drive.x + Math.sin(drive.heading) * 3, drive.z - Math.cos(drive.heading) * 3);
    const behind = groundHeight(
      drive.x - Math.sin(drive.heading) * 3, drive.z + Math.cos(drive.heading) * 3);
    const targetPitch = Math.atan2(behind - ahead, 6) * 0.55;
    cabPitch += (targetPitch - cabPitch) * Math.min(1, dt * 5);
    buggy.rotation.set(cabPitch, -drive.heading, 0);
    camera.position.y = Math.sin(now * 0.02) * 0.004 * Math.min(1, Math.abs(drive.speed) / 20);

    // The world follows: terrain re-windows, stars ride along.
    const snapX = Math.round(drive.x / segStep) * segStep;
    const snapZ = Math.round(drive.z / segStep) * segStep;
    if (Math.abs(snapX - terOriginX) > segStep * 12 || Math.abs(snapZ - terOriginZ) > segStep * 12) {
      paintTerrain(snapX, snapZ);
    }
    const stars = (scene.userData as { stars?: THREE.Points }).stars;
    if (stars) stars.position.set(drive.x, 0, drive.z);
    sun.position.set(drive.x - 40, 26, drive.z - 60);
    sun.target.position.set(drive.x, 0, drive.z);
    sun.target.updateMatrixWorld();

    // Rocks recycle ahead.
    for (const r of rocks) {
      const d = Math.hypot(r.x - drive.x, r.z - drive.z);
      if (d > 175) {
        const fx = Math.sin(drive.heading), fz = -Math.cos(drive.heading);
        r.x = drive.x + fx * (120 + Math.random() * 50) + (Math.random() - 0.5) * 190;
        r.z = drive.z + fz * (120 + Math.random() * 50) + (Math.random() - 0.5) * 190;
        r.rot = Math.random() * Math.PI * 2;
        placeRock(r);
      }
    }

    // Drones: lazy circles over anchors that creep ahead of the buggy.
    for (const d of drones) {
      d.phase += dt * 0.55;
      const anchorDist = Math.hypot(d.anchorX - drive.x, d.anchorZ - drive.z);
      if (anchorDist > 150) {
        d.anchorX = drive.x + Math.sin(drive.heading) * 70 + (Math.random() - 0.5) * 60;
        d.anchorZ = drive.z - Math.cos(drive.heading) * 70 + (Math.random() - 0.5) * 60;
      }
      const px = d.anchorX + Math.cos(d.phase) * 13;
      const pz = d.anchorZ + Math.sin(d.phase) * 13;
      const py = groundHeight(px, pz) + 7.5 + Math.sin(d.phase * 2.3) * 1.1;
      d.group.position.set(px, py, pz);
      d.body.rotation.y += dt * 1.4;
      d.body.rotation.x += dt * 0.6;
      if (d.flash > 0) {
        d.flash = Math.max(0, d.flash - dt * 3);
        const s = 1 + d.flash * 0.9;
        d.group.scale.setScalar(s);
        d.body.material.emissive.setHex(d.flash > 0.25 ? 0xffcf5c : 0x661505);
      }
    }

    // Fire + tracers.
    fireCooldown -= dtMs;
    if (fire.firing && fireCooldown <= 0) {
      spawnTracer();
      fireCooldown = 95;
    }
    for (const t of tracers) {
      if (t.life <= 0) continue;
      const prev = _v1.copy(t.mesh.position);
      t.mesh.position.addScaledVector(t.vel, dt);
      t.life -= dt;
      if (t.life <= 0) { t.mesh.visible = false; continue; }
      for (const d of drones) {
        const dp = d.group.position;
        // Distance from the drone to the tracer's last step segment.
        _v2.copy(t.mesh.position).sub(prev);
        const len2 = _v2.lengthSq() || 1;
        const k = Math.max(0, Math.min(1,
          (dp.x - prev.x) * _v2.x + (dp.y - prev.y) * _v2.y + (dp.z - prev.z) * _v2.z) / len2);
        const cx = prev.x + _v2.x * k, cy = prev.y + _v2.y * k, cz = prev.z + _v2.z * k;
        if (Math.hypot(dp.x - cx, dp.y - cy, dp.z - cz) < 1.6) {
          hits += 1;
          d.hp -= 1;
          d.flash = 1;
          if (d.hp <= 0) {
            d.hp = 3;
            d.anchorX = drive.x + Math.sin(drive.heading) * 85 + (Math.random() - 0.5) * 50;
            d.anchorZ = drive.z - Math.cos(drive.heading) * 85 + (Math.random() - 0.5) * 50;
          }
          t.life = 0;
          t.mesh.visible = false;
          break;
        }
      }
    }

    // Instruments + overlays at human rates, not frame rates.
    if (now - gaugeAt > 120) { gaugeAt = now; drawGauges(); }
    if (now - radarAt > 100) { radarAt = now; drawRadar(); }
    if (now - hudAt > 250) {
      hudAt = now;
      const s = stats();
      const L = s.ledger;
      hud.textContent =
        `FPS ${L.fpsAvg ? L.fpsAvg.toFixed(0) : "—"}  P95 ${L.frameP95Ms ? L.frameP95Ms.toFixed(1) : "—"}ms\n` +
        `CALLS ${s.drawCalls}  PX ${(s.backingPixels / 1e6).toFixed(2)}M  ${speedKph(drive).toFixed(0)} KPH`;
      scoreLine.textContent = `HITS ${hits} · SHOTS ${shots}`;
      autoLamp.textContent = fire.auto ? "AUTO ●" : "AUTO ○";
      autoLamp.style.color = fire.auto ? "#ffb03a" : "#5c7a68";
    }

    // The wheel + gun wear their state.
    wheelSpin.rotation.z = -wheel;
    gunPivot.rotation.y = -aimYaw;
    gunPivot.rotation.x = aimPitch;
    const sightAim = nearestDroneAim();
    const onTarget = !!sightAim && sightAim.angle < 0.055 &&
      Math.abs(sightAim.yaw - aimYaw) < 0.05 && Math.abs(sightAim.pitch - aimPitch) < 0.05;
    sight.className = onTarget ? "sight-hot" : "";
    sight.style.transform =
      `translate(${(-aimYaw * 340).toFixed(1)}px, ${(-aimPitch * 340).toFixed(1)}px)`;

    const workT1 = performance.now();
    renderer.render(scene, camera);
    const workT2 = performance.now();
    workSamples.push({ update: workT1 - workT0, render: workT2 - workT1 });
    if (workSamples.length > 900) workSamples.shift();
  }
  raf = requestAnimationFrame(frame);

  // ---- resize -------------------------------------------------------------------
  const onResize = (): void => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    const c = cappedPixelRatio(window.devicePixelRatio || 1, w, h);
    renderer.setPixelRatio(c.ratio);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);

  // ---- the handle -----------------------------------------------------------------
  const handle: SpikeHandle = {
    ready: true,
    stats,
    setThrottle: (v) => { rigGas = v; },
    setBrake: (v) => { rigBrake = v; },
    setWheel: (rad) => { wheel = Math.max(-WHEEL_MAX_RAD, Math.min(WHEEL_MAX_RAD, rad)); },
    setAim: (yawRad, pitchRad) => { aimYaw = yawRad; aimPitch = pitchRad; },
    pressFire: () => fire.press(performance.now()),
    releaseFire: () => fire.release(performance.now()),
    startLedger: () => { ledger = new FpsLedger(); if (contextLost) ledger.noteContextLoss(); },
    snapshot: () => {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL("image/png");
    },
    autoDrive: (seconds) =>
      new Promise<SpikeStats>((resolve) => {
        ledger = new FpsLedger();
        if (contextLost) ledger.noteContextLoss();
        auto = {
          until: performance.now() + seconds * 1000,
          nextPressAt: performance.now() + 900,
          pressing: false,
          resolve,
        };
      }),
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      renderer.domElement.remove();
      ui.remove();
    },
  };
  return handle;
}

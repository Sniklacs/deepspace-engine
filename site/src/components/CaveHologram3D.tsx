// ============================================================================
// CAVE HOLOGRAM 3D — the first true 3D troop standing in the Barracks Cave
// (Hans, Nov 25 2026: "I want them in the fucking game").
//
// One real model — the painted Nephilim Warden — stands FREE in the Cave
// where his flat portrait stood: no card, no square, no backing slab. The
// Cave's own drag handlers turn him (this component only reads the facing
// the Cave state already carries and eases the model to it, front to back,
// a true back at last). He reads as a PROJECTION, not a statue: emitter
// rings at his feet, projector glow from below, a gentle float, and the
// paint's own materials breathing at near-full opacity — the shimmer of a
// hologram, never a ghost.
//
// The painted portrait stays as the loading / failure face: the Cave is
// never empty, and a device without WebGL still stands the Warden in his
// cave on his own race's painting, exactly as before.
// ============================================================================
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export default function CaveHologram3D({
  modelUrl,
  facing,
  fallbackSrc,
  alt = "",
  className,
  style,
}: {
  /** The painted model (public/ path). */
  modelUrl: string;
  /** Facing in degrees, owned by the Cave's drag-spin state. */
  facing: number;
  /** The flat figure shown until the model stands (and if it can't). */
  fallbackSrc: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    const cleanups: Array<() => void> = [];

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    const r = renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.55; // Hans's standing grade: the paint reads BRIGHT
    r.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(r.domElement);
    r.domElement.style.display = "block";
    r.domElement.style.width = "100%";
    r.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    // A whisper of studio environment for the metal to reflect — the
    // Grays Warden's dark plate read near-black under lights alone
    // (the grade-rig lesson, Nov 26 2026). Kept at half strength so
    // the Nephilim Warden's proven presentation barely shifts.
    const pmrem = new THREE.PMREMGenerator(r);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.5;
    cleanups.push(() => { envTex.dispose(); pmrem.dispose(); });
    const camera = new THREE.PerspectiveCamera(38, 3 / 4, 0.1, 60);
    camera.position.set(0, 1.12, 3.35);
    camera.lookAt(0, 0.94, 0);

    // The viewer's light family: warm key, blue rim, projector under-glow.
    const key = new THREE.DirectionalLight(0xffe8c8, 2.6);
    key.position.set(2.6, 4.4, 3.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x5fb7ff, 1.6);
    rim.position.set(-3.2, 3.0, -3.4);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x8fa8cc, 0x1c1410, 0.85));
    const under = new THREE.PointLight(0x3d7bff, 3.2, 6, 1.6);
    under.position.set(0, 0.22, 0.4);
    scene.add(under);

    // ---- the emitter he stands on -------------------------------------
    const stage = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.86, 0.05, 48),
      new THREE.MeshStandardMaterial({ color: 0x14171d, roughness: 0.42, metalness: 0.75 }),
    );
    disc.position.y = -0.025;
    stage.add(disc);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x54b9ff });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.011, 10, 80), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.004;
    stage.add(ring);
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.007, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0x2b6cb8 }),
    );
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 0.004;
    stage.add(ring2);
    scene.add(stage);

    // ---- the figure ----------------------------------------------------
    const figure = new THREE.Group();
    scene.add(figure);
    const paintMats: THREE.Material[] = [];
    new GLTFLoader().load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const obj = gltf.scene;
        // Normalize: 2 units tall, centred on the pole, feet on the emitter.
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        const centre = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(centre);
        const s = 2 / (size.y || 1);
        obj.scale.setScalar(s);
        obj.position.set(-centre.x * s, -box.min.y * s, -centre.z * s);
        obj.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              m.transparent = true; // the projection breathes — see the tick
              paintMats.push(m);
            }
          }
        });
        figure.add(obj);
        setReady(true);
      },
      undefined,
      () => { if (!disposed) setFailed(true); },
    );

    const fit = () => {
      const w = mount.clientWidth || 300;
      const h = mount.clientHeight || 400;
      r.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(mount);
    cleanups.push(() => ro.disconnect());

    const clock = new THREE.Clock();
    let rot = (facingRef.current * Math.PI) / 180;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      // Ease to the Cave's facing by the shortest arc — he turns like a
      // projection re-rendering, fast and smooth, never a snap.
      const target = (facingRef.current * Math.PI) / 180;
      let d = (target - rot) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      rot += d * Math.min(1, dt * 11);
      figure.rotation.y = rot;
      figure.position.y = Math.sin(t * 0.9) * 0.02; // projection float
      // The hologram breathes: near-full opacity, a whisper of shimmer.
      const op = 0.94 + 0.05 * (0.5 + 0.5 * Math.sin(t * 2.1)) + 0.01 * Math.sin(t * 13.7);
      for (const m of paintMats) m.opacity = op;
      ringMat.color.setHSL(0.58, 0.9, 0.55 + Math.sin(t * 2.1) * 0.08);
      r.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      for (const c of cleanups) c();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            const withMap = m as THREE.MeshStandardMaterial;
            withMap.map?.dispose();
            m.dispose();
          }
        }
      });
      r.dispose();
      r.domElement.remove();
    };
  }, [modelUrl]);

  if (failed) {
    return <img src={fallbackSrc} alt={alt} draggable={false} className={className} style={style} />;
  }
  return (
    <div className={className} style={{ ...style, position: "relative" }} aria-label={alt} role="img">
      {!ready && (
        <img src={fallbackSrc} alt="" aria-hidden="true" draggable={false}
          className="block w-full" style={{ position: "absolute", inset: 0, height: "100%", objectFit: "contain" }} />
      )}
      <div ref={mountRef} className="block w-full" style={{ aspectRatio: "3 / 4" }} />
    </div>
  );
}

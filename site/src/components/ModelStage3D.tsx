// ============================================================================
// MODEL STAGE 3D — a real painted model standing in a room, on a turntable.
//
// Sibling of CaveHologram3D (the Cave's proven pattern): lazy three.js,
// the flat painting stands as the loading / failure face, the model eases
// to a facing owned by the room's own drag state. The difference is the
// LIGHT: these are machines, not projections — metal paint with nothing
// to reflect renders near-black (the grade-rig lesson, Nov 26 2026), so
// the stage builds a procedural studio environment (RoomEnvironment
// through PMREM — the same family as the lit grading rig) and lights
// her with the rig's own key / fill / rim. No hologram breathing: a
// machine stands solid, on a soft ground shadow.
//
// First stands (Nov 26 2026, Hans: "Pour the models in"): the Draconian
// buggy in her cockpit room, the Watcher command ship on the Shipyard
// cradle — so the trailer cameras can film real models in the game.
// ============================================================================
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export default function ModelStage3D({
  modelUrl,
  facing,
  fallbackSrc,
  alt = "",
  className,
  style,
  aspect = "4 / 3",
  autoTurnDegPerSec = 0,
}: {
  /** The painted model (public/ path). */
  modelUrl: string;
  /** Facing in degrees, owned by the room's drag-spin state. */
  facing: number;
  /** The flat figure shown until the model stands (and if it can't).
   *  Optional: a hull with no flat face at all (the tender — model
   *  only) passes null; the stage then stands empty rather than
   *  inventing a face, and a failed load leaves the stage bare. */
  fallbackSrc?: string | null;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  /** Stage frame shape — wide for machines, the Cave keeps its own. */
  aspect?: string;
  /** Slow turntable drift added on top of the facing (deg/sec) — a
   *  machine on show turns for the camera even untouched. 0 = off. */
  autoTurnDegPerSec?: number;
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
    r.toneMappingExposure = 1.45; // the lit grade rig's exposure
    r.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(r.domElement);
    r.domElement.style.display = "block";
    r.domElement.style.width = "100%";
    r.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    // The environment is the detail (the Light Doctrine): a studio
    // room for the metal to reflect, at full strength for machines.
    const pmrem = new THREE.PMREMGenerator(r);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 1.0;
    cleanups.push(() => { envTex.dispose(); pmrem.dispose(); });

    const camera = new THREE.PerspectiveCamera(38, 4 / 3, 0.1, 100);

    // The grade rig's light family: warm key, cool fill, hard rim.
    const key = new THREE.DirectionalLight(0xfff1dd, 2.6);
    key.position.set(3.2, 5.2, 4.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xbfd4ff, 1.4);
    fill.position.set(-4.2, 2.2, 3.0);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 1.6);
    rim.position.set(-2.4, 3.6, -4.4);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x9db4d8, 0x201812, 0.5));

    // ---- her ground shadow ------------------------------------------
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 40),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.001;
    shadow.scale.set(1, 0.62, 1);
    scene.add(shadow);

    // ---- the machine --------------------------------------------------
    const figure = new THREE.Group();
    scene.add(figure);
    let centreY = 0.9;
    new GLTFLoader().load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        const obj = gltf.scene;
        // Normalize: the longest reach spans 2 units, centred on the
        // pole, base on the ground — any machine, any proportions.
        const box = new THREE.Box3().setFromObject(obj);
        const size = new THREE.Vector3();
        const centre = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(centre);
        const s = 2 / (Math.max(size.x, size.y, size.z) || 1);
        obj.scale.setScalar(s);
        obj.position.set(-centre.x * s, -box.min.y * s, -centre.z * s);
        figure.add(obj);
        centreY = (size.y * s) / 2;
        // Frame her: pull the camera back until her bounding sphere
        // stands inside both frame axes.
        const radius = (size.length() * s) / 2;
        const vFov = (camera.fov * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
        const dist = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 1.02;
        camera.position.set(0, radius * 0.62, dist);
        camera.lookAt(0, centreY, 0);
        camera.userData.dist = dist;
        camera.userData.radius = radius;
        setReady(true);
      },
      undefined,
      () => { if (!disposed) setFailed(true); },
    );

    const fit = () => {
      const w = mount.clientWidth || 400;
      const h = mount.clientHeight || 300;
      r.setSize(w, h, false);
      camera.aspect = w / h;
      const dist = camera.userData.dist as number | undefined;
      const radius = camera.userData.radius as number | undefined;
      if (dist && radius) {
        const vFov = (camera.fov * Math.PI) / 180;
        const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
        const d = (radius / Math.sin(Math.min(vFov, hFov) / 2)) * 1.02;
        camera.position.set(0, radius * 0.62, d);
        camera.lookAt(0, centreY, 0);
      }
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(mount);
    cleanups.push(() => ro.disconnect());

    const clock = new THREE.Clock();
    let rot = (facingRef.current * Math.PI) / 180;
    let drift = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      drift += (autoTurnDegPerSec * dt * Math.PI) / 180;
      // Ease to the room's facing by the shortest arc (the Cave's turn).
      const target = (facingRef.current * Math.PI) / 180 + drift;
      let d = (target - rot) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      rot += d * Math.min(1, dt * 11);
      figure.rotation.y = rot;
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
  }, [modelUrl, autoTurnDegPerSec]);

  if (failed) {
    if (!fallbackSrc) {
      return (
        <div className={className} style={{ ...style, position: "relative" }} aria-label={alt} role="img">
          <div className="block w-full" style={{ aspectRatio: aspect }} />
        </div>
      );
    }
    return <img src={fallbackSrc} alt={alt} draggable={false} className={className} style={style} />;
  }
  return (
    <div className={className} style={{ ...style, position: "relative" }} aria-label={alt} role="img">
      {!ready && fallbackSrc && (
        <img src={fallbackSrc} alt="" aria-hidden="true" draggable={false}
          className="block w-full" style={{ position: "absolute", inset: 0, height: "100%", objectFit: "contain" }} />
      )}
      <div ref={mountRef} className="block w-full" style={{ aspectRatio: aspect }} />
    </div>
  );
}

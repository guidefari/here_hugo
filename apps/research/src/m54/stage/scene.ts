import {
  ACESFilmicToneMapping,
  DirectionalLight,
  MathUtils,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createM54Profiler } from "../../../performance/stage-profiler";
import { cycle, wrap } from "../engine";
import { parts } from "../parts";
import type { PartId } from "../parts";
import { createEngineModel } from "./engine-model";
import { createInspectionLabels } from "./inspection-labels";
import { inspectionMarkers } from "./inspection-layout";
import { explodedOffset, focuses, overviewFocus } from "./layout";
import { StageReport } from "./settings";
import type { StageSettings } from "./settings";

const reportInterval = 90;
const cameraEase = 0.12;
const gasParts: ReadonlySet<PartId | null> = new Set([
  null,
  "pistons",
  "valves",
  "camshafts",
  "block",
  "head",
  "ignition",
]);

export function createScene(
  host: HTMLElement,
  initial: StageSettings,
  report: (event: StageReport) => void,
) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);

  const scene = new Scene();
  const environment = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const lighting = environment.fromScene(room, 0.04);
  scene.environment = lighting.texture;
  scene.environmentIntensity = 0.75;
  room.dispose();
  environment.dispose();
  const key = new DirectionalLight("#fff4e2", 2.1);
  key.position.set(-500, 900, 700);
  const rim = new DirectionalLight("#bcd8ff", 0.9);
  rim.position.set(600, 200, -700);
  scene.add(key, rim);

  const camera = new PerspectiveCamera(30, 1, 10, 12_000);
  const controls = new OrbitControls(camera, canvas);
  const annotations = createInspectionLabels(host, camera);
  controls.enablePan = false;
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.12;
  controls.minDistance = 260;
  controls.maxDistance = 6500;

  const clip = new Plane(new Vector3(0, 0, -1), 0);
  let settings = initial;
  let model = createEngineModel(settings.variant, clip);
  scene.add(model.root);

  let crank = settings.crank;
  let explode = settings.explode;
  let steering = true;
  let settled = false;
  let dirty = true;
  let previous = performance.now();
  let reported = 0;
  let frame = 0;
  let benchmarkEpoch: number | null = null;

  const goalTarget = new Vector3();
  const goalPosition = new Vector3();

  const aim = () => {
    const focus = settings.part ? focuses[settings.part] : overviewFocus;
    const spread = settings.explode;
    const [x, y, z] = focus.target;
    goalTarget.set(x, y, z);
    if (settings.part === null) {
      goalTarget.y += 225 * spread;
    } else {
      const [dx, dy, dz] = explodedOffset[settings.part];
      goalTarget.x += dx * spread;
      goalTarget.y += dy * spread;
      goalTarget.z += dz * spread;
    }
    const radius = focus.radius + (settings.part === null ? 400 * spread : 0);
    const halfHeight = MathUtils.degToRad(camera.fov / 2);
    const halfWidth = Math.atan(Math.tan(halfHeight) * camera.aspect);
    const wide = settings.part === null && spread > 0.4 ? 0.62 : 1;
    const distance = Math.max(
      (radius * 0.8) / Math.sin(halfHeight),
      (radius * wide) / Math.sin(halfWidth),
    );
    goalPosition
      .set(...focus.direction)
      .normalize()
      .multiplyScalar(distance)
      .add(goalTarget);
    steering = true;
    dirty = true;
  };

  const present = () => {
    const { part } = settings;
    model.prominence((candidate) => {
      if (settings.inspection === "CoverGasket" && candidate === "head") {
        return "Solid";
      }
      if (part === null || candidate === part) {
        return "Solid";
      }
      return focuses[part].company.includes(candidate) ? "Company" : "Ghost";
    });
    model.cutaway(settings.cutaway, part);
    dirty = true;
  };

  const resize = () => {
    const { clientWidth, clientHeight } = host;
    if (clientWidth === 0 || clientHeight === 0) {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    aim();
  };

  const settle = (value: number, goal: number, rate: number) =>
    reducedMotion || Math.abs(goal - value) < 0.0008 ? goal : value + (goal - value) * rate;

  const steer = (rate: number) => {
    if (!steering) {
      return;
    }
    const jump = !settled || reducedMotion;
    controls.target.lerp(goalTarget, jump ? 1 : rate);
    camera.position.lerp(goalPosition, jump ? 1 : rate);
    settled = true;
    dirty = true;
    if (camera.position.distanceTo(goalPosition) < 0.6) {
      steering = false;
    }
  };

  const profiler = createM54Profiler({
    enabled:
      import.meta.env.DEV && new URLSearchParams(window.location.search).get("profile") === "1",
    host,
    reset: () => {
      benchmarkEpoch = performance.now();
      crank = 40;
      explode = settings.explode;
      camera.position.copy(goalPosition);
      controls.target.copy(goalTarget);
      controls.update();
      steering = false;
      settled = true;
      dirty = true;
    },
    stop: () => {
      benchmarkEpoch = null;
    },
  });

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const elapsed = Math.min(now - previous, 60);
    previous = now;
    const rate = 1 - (1 - cameraEase) ** (elapsed / 16.7);

    if (settings.playing) {
      if (benchmarkEpoch !== null) {
        crank = wrap(40 + (settings.rpm / 60) * 360 * ((now - benchmarkEpoch) / 1000));
      } else {
        crank = wrap(crank + (settings.rpm / 60) * 360 * (elapsed / 1000));
      }
      dirty = true;
      if (now - reported > reportInterval) {
        reported = now;
        report(StageReport.Turned({ crank: Math.floor(crank) % cycle }));
      }
    }
    if (explode !== settings.explode) {
      explode = settle(explode, settings.explode, rate);
      dirty = true;
    }
    steer(rate);
    if (controls.update()) {
      dirty = true;
    }
    if (!dirty) {
      return;
    }
    dirty = false;
    const startedAt = profiler === null ? 0 : performance.now();
    model.turn(crank);
    model.explode(explode, settings.inspection);
    model.showGases(
      settings.inspection === "Assembled" &&
        explode < 0.02 &&
        settings.cutaway &&
        gasParts.has(settings.part),
    );
    const updatedAt = profiler === null ? 0 : performance.now();
    renderer.render(scene, camera);
    if (profiler !== null) {
      profiler.record(
        { start: startedAt, updated: updatedAt, submitted: performance.now() },
        {
          implementation: "threejs-typescript",
          deterministicClock: benchmarkEpoch !== null,
          variant: settings.variant,
          part: settings.part,
          playing: settings.playing,
          rpm: settings.rpm,
          cutaway: settings.cutaway,
          explode,
          crank,
          frameId: renderer.info.render.frame,
          drawCalls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          cameraPosition: camera.position.toArray(),
          cameraTarget: controls.target.toArray(),
        },
      );
    }
    annotations.show(settings.inspection, inspectionMarkers(settings.inspection, explode));
  };

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const partAt = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(model.root, true).flatMap(({ object, point }) => {
      const owner = model.owners.get(object);
      if (!owner) {
        return [];
      }
      const { part, material } = owner;
      const removed = (material.clippingPlanes?.length ?? 0) > 0 && point.z > 0;
      const label = object.name || parts.find((candidate) => candidate.id === part)?.name || part;
      return removed ? [] : [{ part, label, solid: !material.transparent }];
    });
    return hits.find(({ solid }) => solid) ?? hits[0];
  };

  const listening = new AbortController();
  const { signal } = listening;
  let pressed: { readonly x: number; readonly y: number } | undefined;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      pressed = { x: event.clientX, y: event.clientY };
    },
    { signal },
  );
  canvas.addEventListener(
    "pointerup",
    (event) => {
      const still = pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < 6;
      pressed = undefined;
      const part = still ? partAt(event) : undefined;
      if (part) {
        report(StageReport.Picked({ part: part.part }));
      }
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType === "mouse" && event.buttons === 0) {
        const hit = partAt(event);
        canvas.style.cursor = hit ? "pointer" : "grab";
        canvas.title = hit?.label ?? "Drag to orbit the engine";
      }
    },
    { signal },
  );
  canvas.addEventListener("webglcontextlost", () => report(StageReport.Unavailable()), { signal });
  controls.addEventListener("start", () => {
    steering = false;
  });
  controls.addEventListener("change", () => {
    dirty = true;
  });

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  present();
  frame = requestAnimationFrame(tick);
  report(StageReport.Ready({ reducedMotion }));

  return {
    apply: (next: StageSettings) => {
      const last = settings;
      settings = next;
      if (next.variant !== last.variant) {
        model.dispose();
        model = createEngineModel(next.variant, clip);
        scene.add(model.root);
      }
      if (!next.playing) {
        crank = next.crank;
        dirty = true;
      }
      if (
        next.part !== last.part ||
        next.variant !== last.variant ||
        next.cutaway !== last.cutaway ||
        next.inspection !== last.inspection
      ) {
        present();
      }
      if (
        next.part !== last.part ||
        next.explode !== last.explode ||
        next.inspection !== last.inspection
      ) {
        aim();
      }
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      listening.abort();
      observer.disconnect();
      controls.dispose();
      profiler?.dispose();
      annotations.dispose();
      model.dispose();
      lighting.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

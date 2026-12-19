import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { dressHall } from "./hall-walls.js";
import { seatColor } from "./hall-model.mjs";

// Local axes in meters. The screen center is 7.6 m above a seated
// viewer's eyes in row A (assume 1.2 m for seated eye height).
export function createHall(host, seats, select, hover, split) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  host.append(canvas);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(47, 1, 0.05, 250);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.minDistance = 5;
  orbit.maxDistance = 130;
  orbit.maxPolarAngle = Math.PI * 0.51;
  const walls = dressHall(T, scene);
  const ambient = new T.HemisphereLight(0xcadfff, 0x635270, 2.2);
  const key = new T.DirectionalLight(0xffebce, 2.3);
  key.position.set(-8, 22, 1);
  const rim = new T.DirectionalLight(0x81baff, 2.4);
  rim.position.set(8, 6, 22);
  // Light the screen throws on the seats when the room is dim.
  const glow = new T.DirectionalLight(0xffffff, 0);
  glow.position.set(0, 14, -6);
  glow.target.position.set(0, 2, 20);
  scene.add(ambient, key, rim, glow, glow.target);
  const screen = new T.Group();
  scene.add(screen);
  function block(w, h, d, x, y, z, color, group = scene, lit = false) {
    const mat = lit
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshStandardMaterial({ color });
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  block(32, 24, 0.6, 0, 8.8, -0.38, 0x111522, screen);
  const white = 0xf6f6f3;
  const sheet = block(30.8, 23, 0.04, 0, 8.8, -0.04, white, screen, true);
  let closed = false,
    state;
  const image = new T.Mesh(
    new T.PlaneGeometry(30.8, 21.5),
    new T.MeshBasicMaterial({ color: white }),
  );
  image.position.y = 8.8;
  screen.add(image);
  block(32, 0.46, 30, 0, -3.25, 15, 0x181e2a);
  block(31, 3, 5, 0, -1.52, 11.3, 0x202532);
  block(31, 9, 2, 0, 1.49, 29, 0x171e2b);
  for (let i = 0; i < 13; i++) {
    const z = 14.36 + i * 1.088,
      y = i * 0.5;
    block(25, 3 + y, 1.09, 0, (y - 3) / 2, z, 0x1d2432);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const level = y + (j - 1) / 6;
        block(
          3,
          3 + level,
          0.364,
          14 * side,
          (level - 3) / 2,
          z + (j - 1) * 0.363,
          0x262b35,
        );
        block(
          2.84,
          0.022,
          0.04,
          14 * side,
          level + 0.01,
          z + (j - 1) * 0.363 - 0.15,
          0xffbc78,
          scene,
          true,
        );
      }
    }
  }
  const components = [];
  function part(w, h, d, x, y, z, angle, kind) {
    const mesh = new T.InstancedMesh(
      new RoundedBoxGeometry(w, h, d, 1, 0.045),
      new T.MeshStandardMaterial({ roughness: 0.76 }),
      seats.length,
    );
    const obj = new T.Object3D();
    seats.forEach((s, i) => {
      obj.position.set(s.x + x, s.y + y, s.z + z);
      obj.rotation.x = angle;
      if (s.wheelchair !== (kind === "space")) obj.scale.setScalar(0);
      else obj.scale.setScalar(1);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    });
    scene.add(mesh);
    components.push(mesh);
    return mesh;
  }
  part(0.45, 0.75, 0.15, 0, 0.81, 0.25, 0.13, "fabric");
  part(0.44, 0.14, 0.52, 0, 0.45, -0.06, 0, "fabric");
  part(0.38, 0.27, 0.42, 0, 0.18, 0, 0, "base");
  for (const side of [-1, 1])
    part(0.07, 0.1, 0.56, 0.252 * side, 0.62, 0, 0, "base");
  part(0.58, 0.04, 0.82, 0, 0.04, 0, 0, "space");
  // One ring over the selected seat, or one over each seat that was found.
  const ringShape = new T.TorusGeometry(0.38, 0.032, 8, 36),
    ringPaint = new T.MeshBasicMaterial({ color: 0xffdf87 });
  const rings = Array.from({ length: 11 }, () => {
    const ring = new T.Mesh(ringShape, ringPaint);
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);
    return ring;
  });
  const dimensions = new T.Group();
  scene.add(dimensions);
  function caption(text, x, y, z) {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 92;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#071224";
    ctx.fillRect(0, 0, 640, 92);
    ctx.font = "bold 46px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffdc99";
    ctx.fillText(text, 320, 62);
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }),
    );
    sprite.renderOrder = 10;
    sprite.position.set(x, y, z);
    sprite.scale.set(12, 1.72, 1);
    dimensions.add(sprite);
  }
  caption("30.8 × 23 m", 0, 20.7, 0);
  caption("Row pitch ≈ 1.09 m", 0, 8, 28);
  const pickables = [...components];
  scene.traverse((o) => {
    if (o.name === "speaker") pickables.push(o);
  });
  const ray = new T.Raycaster();
  function pick(e) {
    if (state?.camera === "seat" && state.pin !== null) return {};
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    ray.setFromCamera(
      { x: (x / rect.width) * 2 - 1, y: 1 - (y / rect.height) * 2 },
      camera,
    );
    const hit = ray.intersectObjects(
      pickables.filter((o) => o.parent.visible),
      false,
    )[0];
    const speaker = hit?.object.name === "speaker";
    return { i: speaker ? null : hit?.instanceId, x, y, speaker };
  }
  let start;
  canvas.onpointerdown = (e) => {
    start = [e.clientX, e.clientY];
    hover();
  };
  canvas.onpointermove = (e) => {
    if (e.buttons || e.pointerType === "touch") return;
    const { i, x, y, speaker } = pick(e);
    canvas.style.cursor = i == null ? "grab" : "pointer";
    hover(i, x, y, speaker);
  };
  canvas.onpointerup = (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5)
      return;
    const { i, x, y, speaker } = pick(e);
    if (i != null) select(i);
    else if (speaker) hover(null, x, y, true);
  };
  function draw() {
    if (!state || closed) return;
    const p = camera.position;
    walls[0].visible = p.x > -16;
    walls[1].visible = p.x < 16;
    walls[2].visible = p.z < 30;
    screen.visible = p.z > 0;
    if (state.camera === "seat" && state.pin !== null) {
      const w = host.clientWidth,
        h = host.clientHeight,
        stacked = w / h < 1.25;
      split.classList.toggle("stacked", stacked);
      const width = stacked ? w : w / 2,
        height = stacked ? h / 2 : h;
      const lens = camera.clone();
      lens.aspect = width / height;
      lens.fov = Math.max(
        78,
        T.MathUtils.radToDeg(2 * Math.atan(0.95 / lens.aspect)),
      );
      lens.updateProjectionMatrix();
      renderer.setScissorTest(true);
      for (const [i, index] of [state.pin, state.selected].entries()) {
        const s = state.seats[index];
        lens.position.set(s.x, s.y + 1.2, s.z);
        lens.lookAt(0, 8.8, 0);
        const x = stacked ? 0 : i * width,
          y = stacked ? (1 - i) * height : 0;
        renderer.setViewport(x, y, width, height);
        renderer.setScissor(x, y, width, height);
        renderer.render(scene, lens);
      }
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
    } else renderer.render(scene, camera);
  }
  function position() {
    const { camera: mode, seats, selected } = state,
      s = seats[selected];
    const fit = Math.max(0.91, 1.13 / camera.aspect);
    const target = new T.Vector3(0, 8, 15);
    camera.zoom = 1;
    camera.fov = 47;
    orbit.enabled = mode === "orbit";
    camera.position
      .set(0, 8, 15)
      .add(new T.Vector3(31, 30, 41).multiplyScalar(fit));
    if (mode === "top") camera.position.set(0, 55 * fit, 15.01);
    if (mode === "side") camera.position.set(52 * fit, 10, 15);
    if (mode === "screen") {
      camera.position.set(0, 9, 0.55);
      target.set(0, 4, 22);
      camera.fov = 80;
    }
    if (mode === "seat") {
      camera.position.set(s.x, s.y + 1.2, s.z);
      target.set(0, 8.8, 0);
      camera.fov = 78;
    }
    camera.updateProjectionMatrix();
    orbit.target.copy(target);
    camera.lookAt(target);
    if (orbit.enabled) orbit.update();
    draw();
  }
  orbit.addEventListener("change", draw);
  function resize() {
    if (!host.clientWidth || !host.clientHeight) return;
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    camera.aspect = host.clientWidth / host.clientHeight;
    if (state) position();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  return {
    update(next) {
      const reset =
        state?.camera !== next.camera ||
        (next.camera === "seat" && state.selected !== next.selected);
      state = next;
      const { light, ratio, selected, mode, measure, group } = state;
      const marked = [...new Set([selected, ...group])];
      rings.forEach((ring, k) => {
        const s = seats[marked[k]];
        ring.visible = !!s && state.camera !== "seat";
        if (s) ring.position.set(s.x, s.y + 1.35, s.z);
      });
      dimensions.visible = measure;
      ambient.intensity = light ? 0.75 : 2.2;
      key.intensity = light ? 0.15 : 2.3;
      rim.intensity = light ? 0.6 : 2.4;
      glow.intensity = light ? 1.6 : 0;
      // Wider pictures leave part of the screen unused, so show that part darker.
      image.scale.y = Math.min(1, 30.8 / ratio / 21.5);
      sheet.material.color.set(image.scale.y < 1 ? 0x8d8f95 : white);
      components.forEach((mesh, k) => {
        state.seats.forEach((seat, i) =>
          mesh.setColorAt(
            i,
            new T.Color(
              i === selected || group.includes(i)
                ? "#ffbc49"
                : i === state.pin
                  ? "#bda0ff"
                  : k > 1 && k < 5
                    ? "#121621"
                    : seatColor(seat, mode, state.chart),
            ),
          ),
        );
        mesh.instanceColor.needsUpdate = true;
      });
      if (reset) position();
      else draw();
    },
    zoom(step) {
      if (!step) return position();
      camera.zoom = T.MathUtils.clamp(camera.zoom * 1.25 ** step, 0.42, 5);
      camera.updateProjectionMatrix();
      draw();
    },
    dispose() {
      closed = true;
      observer.disconnect();
      orbit.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
  };
}

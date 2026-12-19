export function dressHall(T, scene) {
  const mat = (c, o = {}) =>
    new T.MeshStandardMaterial(
      Object.assign({ color: c, roughness: 0.85, metalness: 0.08 }, o),
    );
  const M = {
    shell: mat(0x0a0d15, { roughness: 0.95 }),
    fin: mat(0x121725, { roughness: 0.78 }),
    felt: mat(0x070910, { roughness: 1.0 }),
    gold: mat(0x9d7c35, {
      roughness: 0.32,
      metalness: 0.95,
      emissive: 0x2a1d06,
      emissiveIntensity: 0.6,
    }),
    cab: mat(0x0d0f16, { roughness: 0.6, metalness: 0.2 }),
    cone: mat(0x14161d, { roughness: 0.95 }),
    dust: mat(0x1b1d25, { roughness: 0.5, metalness: 0.4 }),
    steel: mat(0x2b2f38, { roughness: 0.4, metalness: 0.9 }),
    door: mat(0x15181f, { roughness: 0.55, metalness: 0.35 }),
    exit: mat(0x0a1a0e, { emissive: 0x1f8a3a, emissiveIntensity: 1.6 }),
    glass: mat(0x05070c, {
      roughness: 0.15,
      metalness: 0.5,
      emissive: 0x0a1626,
      emissiveIntensity: 0.8,
    }),
    booth: mat(0x0b0e14, { roughness: 0.7, metalness: 0.25 }),
  };
  const Z0 = 0,
    Z1 = 30,
    YB = -3,
    YT = 21,
    H = YT - YB,
    CY = (YB + YT) / 2;
  const G = {
    fin: new T.BoxGeometry(0.5, H - 0.6, 0.16),
    pan: new T.BoxGeometry(0.08, 2.2, 1.7),
    cab: new T.BoxGeometry(1.15, 2.6, 1.5),
    wf: new T.CylinderGeometry(0.42, 0.3, 0.14, 24, 1, true),
    dc: new T.SphereGeometry(0.15, 16, 10),
    hn: new T.ConeGeometry(0.33, 0.45, 20, 1, true),
    rod: new T.CylinderGeometry(0.035, 0.035, 2.4, 8),
    stud: new T.CylinderGeometry(0.05, 0.05, 0.1, 10),
  };
  G.wf.rotateZ(Math.PI / 2);
  G.hn.rotateZ(-Math.PI / 2);
  G.stud.rotateZ(Math.PI / 2);

  const inst = (g, m, n) => {
    const i = new T.InstancedMesh(g, m, n);
    i.castShadow = i.receiveShadow = true;
    return i;
  };
  const place = (im, k, p, q, s) =>
    im.setMatrixAt(
      k,
      new T.Matrix4().compose(
        p,
        q || new T.Quaternion(),
        s || new T.Vector3(1, 1, 1),
      ),
    );
  const box = (w, h, d, m, x, y, z) => {
    const b = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = b.receiveShadow = true;
    return b;
  };

  function sideWall(side) {
    const g = new T.Group();
    g.name = side < 0 ? "leftWall" : "rightWall";
    const X = side * 16,
      IN = -side;

    g.add(box(0.7, H, Z1 - Z0, M.shell, X + side * 0.35, CY, (Z0 + Z1) / 2));
    g.add(box(0.1, 8.4, Z1 - Z0, M.felt, X + IN * 0.05, 4.4, (Z0 + Z1) / 2));

    const nf = 46,
      fins = inst(G.fin, M.fin, nf);
    for (let i = 0; i < nf; i++) {
      const t = i / (nf - 1),
        z = 0.7 + t * (Z1 - 1.6);
      const d = 0.55 + 0.45 * Math.sin(t * Math.PI * 3.0);
      place(
        fins,
        i,
        new T.Vector3(X + IN * d * 0.5, CY + 0.3, z),
        null,
        new T.Vector3(d / 0.5, 1, 1),
      );
    }
    fins.instanceMatrix.needsUpdate = true;
    g.add(fins);

    const np = 26,
      pans = inst(G.pan, M.felt, np);
    for (let i = 0; i < np; i++)
      place(
        pans,
        i,
        new T.Vector3(
          X + IN * 0.16,
          12.6 + (i % 2) * 2.5,
          1.6 + Math.floor(i / 2) * 2.3,
        ),
      );
    pans.instanceMatrix.needsUpdate = true;
    g.add(pans);

    [2.1, 10.6, 18.3].forEach((y, i) => {
      const s = box(
        0.1,
        0.11 + (i === 1 ? 0.07 : 0),
        Z1 - 1.2,
        M.gold,
        X + IN * 0.56,
        y,
        (Z0 + Z1) / 2,
      );
      g.add(s);
    });
    const ns = 30,
      studs = inst(G.stud, M.gold, ns);
    for (let i = 0; i < ns; i++)
      place(
        studs,
        i,
        new T.Vector3(X + IN * 0.62, 2.1, 0.9 + i * (28.2 / (ns - 1))),
      );
    studs.instanceMatrix.needsUpdate = true;
    g.add(studs);

    const CZ = [5.2, 10.4, 16.2, 22.4],
      cabs = inst(G.cab, M.cab, CZ.length),
      wf = inst(G.wf, M.cone, CZ.length * 2),
      dc = inst(G.dc, M.dust, CZ.length * 2),
      hn = inst(G.hn, M.steel, CZ.length),
      rods = inst(G.rod, M.steel, CZ.length * 2);
    CZ.forEach((z, i) => {
      const yaw = side * 0.26,
        q = new T.Quaternion().setFromEuler(new T.Euler(0, yaw, side * 0.07));
      const base = new T.Vector3(X + IN * 1.5, 13.4, z);
      place(cabs, i, base, q);
      const off = (v) => base.clone().add(v.applyQuaternion(q.clone()));
      [0.72, -0.72].forEach((dy, k) => {
        const p = off(new T.Vector3(IN * 0.72, dy, 0));
        place(wf, i * 2 + k, p, q);
        place(dc, i * 2 + k, p.clone().add(new T.Vector3(IN * 0.06, 0, 0)), q);
      });
      place(hn, i, off(new T.Vector3(IN * 0.78, 0, 0)), q);
      [-0.5, 0.5].forEach((dz, k) =>
        place(rods, i * 2 + k, new T.Vector3(X + IN * 1.2, 15.9, z + dz)),
      );
    });
    [cabs, wf, dc, hn, rods].forEach((m) => {
      m.name = "speaker";
      m.instanceMatrix.needsUpdate = true;
      g.add(m);
    });

    [
      [7.6, 0.9],
      [25.8, 5.6],
    ].forEach(([z, fy]) => {
      g.add(box(0.5, 3.3, 2.1, M.felt, X + IN * 0.1, fy + 1.55, z));
      g.add(box(0.14, 3.0, 1.75, M.door, X + IN * 0.4, fy + 1.5, z));
      g.add(box(0.1, 3.1, 0.1, M.gold, X + IN * 0.48, fy + 1.5, z + 0.9));
      g.add(box(0.1, 3.1, 0.1, M.gold, X + IN * 0.48, fy + 1.5, z - 0.9));
      g.add(box(0.12, 0.34, 1.0, M.exit, X + IN * 0.5, fy + 3.3, z));
      const l = new T.PointLight(0x2fbf55, 2.2, 5.5, 2);
      l.position.set(X + IN * 0.9, fy + 3.2, z);
      g.add(l);
    });
    return g;
  }

  function backWall() {
    const g = new T.Group();
    g.name = "backWall";
    g.add(box(32.6, H, 0.7, M.shell, 0, CY, Z1 + 0.35));
    g.add(box(31.8, 7.2, 0.1, M.felt, 0, 9.6, Z1 - 0.05));

    const nf = 30;
    const fg = new T.BoxGeometry(0.16, H - 10, 0.5),
      f2 = inst(fg, M.fin, nf);
    for (let i = 0; i < nf; i++) {
      const x = -15.3 + i * (30.6 / (nf - 1)),
        d = 0.5 + 0.4 * Math.sin(i * 0.7);
      place(
        f2,
        i,
        new T.Vector3(x, 10.5, Z1 - d * 0.5),
        null,
        new T.Vector3(1, 1, d / 0.5),
      );
    }
    f2.instanceMatrix.needsUpdate = true;
    g.add(f2);

    g.add(box(31.4, 0.12, 0.1, M.gold, 0, 6.2, Z1 - 0.6));
    g.add(box(31.4, 0.16, 0.1, M.gold, 0, 17.4, Z1 - 0.6));

    g.add(box(14.0, 3.6, 1.2, M.booth, 0, 13.0, Z1 - 0.2));
    g.add(box(13.4, 0.5, 0.9, M.booth, 0, 11.3, Z1 - 0.55));
    g.add(box(13.6, 0.1, 0.12, M.gold, 0, 11.6, Z1 - 1.0));
    const pg = [
      [-3.4, 2.5, 2.0],
      [2.2, 3.4, 2.2],
      [5.6, 1.1, 1.1],
    ];
    pg.forEach(([x, w, h]) => {
      g.add(box(w + 0.3, h + 0.3, 0.5, M.cab, x, 13.2, Z1 - 0.85));
      g.add(box(w, h, 0.12, M.glass, x, 13.2, Z1 - 1.08));
    });
    const bl = new T.PointLight(0x4a6ea8, 1.6, 12, 2);
    bl.position.set(0, 13.4, Z1 - 1.6);
    g.add(bl);

    const nv = 18,
      vg = new T.BoxGeometry(1.5, 0.07, 0.07),
      vents = inst(vg, M.steel, nv);
    for (let i = 0; i < nv; i++)
      place(
        vents,
        i,
        new T.Vector3(
          -13.5 + (i % 9) * 3.4,
          2.4 + Math.floor(i / 9) * 0.9,
          Z1 - 0.42,
        ),
      );
    vents.instanceMatrix.needsUpdate = true;
    g.add(vents);
    return g;
  }

  const L = sideWall(-1),
    R = sideWall(1),
    B = backWall();
  [L, R, B].forEach((w) => scene.add(w));
  return [L, R, B];
}

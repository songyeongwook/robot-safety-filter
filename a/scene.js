/* 시안 A의 3D 촬영실. 로봇은 가운데 서 있고, 스크롤 위치에 따라 카메라가 둘레를 돌며 장면이 바뀐다.
   구역 0 첫 화면 · 1 F1(바깥 보호막) · 2 F2(안쪽 보호막, 팔이 지나갈 공간) · 3 필터 없음(붉은 조명, 주먹) · 4 로봇 바꾸기 · 5 문의 */
(function () {
  "use strict";
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var boot = document.getElementById("boot");
  function bootOff() { if (boot) boot.classList.add("off"); }

  /* ───── 글 등장, 영상, 로봇 고르기 (3D가 없어도 동작) ───── */
  var risers = Array.prototype.slice.call(document.querySelectorAll(".rise"));
  function play(v) { if (v.preload === "none") { v.preload = "auto"; v.load(); } var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  if ("IntersectionObserver" in window) {
    var seen = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add("seen"); }); }, { threshold: 0.25 });
    risers.forEach(function (r) { seen.observe(r); });
    var vio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var v = e.target; if (e.isIntersecting) { if (!RM && !v.dataset.stopped) play(v); } else v.pause(); });
    }, { threshold: 0.3 });
    Array.prototype.forEach.call(document.querySelectorAll("video[data-play]"), function (v) {
      vio.observe(v);
      v.addEventListener("click", function () { if (v.paused) { delete v.dataset.stopped; play(v); } else { v.dataset.stopped = "1"; v.pause(); } });
    });
  } else risers.forEach(function (r) { r.classList.add("seen"); });

  var PAL = {
    g1: { name: "Unitree G1 · 은색", body: 0xc3c9d3, metal: 0.92, rough: 0.28, dark: 0x14161b, foot: 0x14161b, glow: 0x6fb2ff },
    x2: { name: "AgiBot X2 · 흰색", body: 0xf3f3ef, metal: 0.12, rough: 0.34, dark: 0x0e0f12, foot: 0xf2c318, glow: 0xbfe3ff }
  };
  var palette = "g1";
  var hudRobot = document.getElementById("hud-robot"), hudCam = document.getElementById("hud-cam");
  Array.prototype.forEach.call(document.querySelectorAll("[data-robot]"), function (b) {
    b.addEventListener("click", function () {
      palette = b.dataset.robot;
      Array.prototype.forEach.call(document.querySelectorAll("[data-robot]"), function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      Array.prototype.forEach.call(document.querySelectorAll("[data-photo]"), function (im) { im.dataset.on = String(im.dataset.photo === palette); });
      if (hudRobot) hudRobot.textContent = PAL[palette].name;
    });
  });

  var canvas = document.getElementById("gl");
  if (!window.THREE || !canvas) { bootOff(); return; }
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false }); }
  catch (e) { canvas.style.display = "none"; bootOff(); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x050608, 1);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x050608, 7.5, 17);
  var cam = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  var TARGET = new THREE.Vector3(0, 1.0, 0);

  /* 반사에 쓰는 촬영실 조명판 */
  (function () {
    var env = new THREE.Scene();
    function panel(w, h, x, y, z, color, rx, ry) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); env.add(m);
    }
    panel(7, 3.5, 0, 6, 0, 0xffffff, Math.PI / 2, 0);
    panel(1.2, 7, -6, 2.5, 1, 0xbfd0ff, 0, Math.PI / 2);
    panel(1.2, 7, 6, 2.5, -1, 0xfff1dc, 0, -Math.PI / 2);
    panel(5, 1, 0, 3.5, -7, 0x8aa9ff, 0, 0);
    panel(4, 0.6, 0, 1.2, 7, 0x556070, 0, Math.PI);
    var pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.035).texture;
    pm.dispose();
  })();

  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x050505, 0.3));
  var key = new THREE.SpotLight(0xffffff, 1.6, 20, 0.5, 0.6, 1.2); key.position.set(3, 5.2, 3.4); key.target.position.copy(TARGET); scene.add(key); scene.add(key.target);
  var rim = new THREE.DirectionalLight(0x8aa9ff, 0.9); rim.position.set(-3, 3, -4); scene.add(rim);
  var alarm = new THREE.PointLight(0xff3b2b, 0, 9, 1.6); alarm.position.set(-1.3, 1.9, 2.3); scene.add(alarm);

  /* 바닥 */
  var floor = new THREE.Mesh(new THREE.CircleGeometry(16, 72), new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.1, roughness: 0.92, envMapIntensity: 0.15 }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  function softTex(inner, outer) {
    var c = document.createElement("canvas"); c.width = c.height = 128;
    var g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner); r.addColorStop(1, outer); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  var shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: softTex("rgba(0,0,0,0.85)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; scene.add(shadow);
  function floorRing(r, color) {
    var m = new THREE.Mesh(new THREE.RingGeometry(r - 0.006, r + 0.006, 128), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.006; scene.add(m); return m;
  }
  var R1 = 1.55, R2 = 1.25;
  var ring1 = floorRing(Math.sqrt(R1 * R1 - 1), 0x56d8c9), ring2 = floorRing(Math.sqrt(R2 * R2 - 1), 0x8aa9ff);

  /* 로봇 */
  var mBody = new THREE.MeshStandardMaterial({ color: PAL.g1.body, metalness: PAL.g1.metal, roughness: PAL.g1.rough });
  var mDark = new THREE.MeshStandardMaterial({ color: PAL.g1.dark, metalness: 0.55, roughness: 0.42 });
  var mFoot = new THREE.MeshStandardMaterial({ color: PAL.g1.foot, metalness: 0.4, roughness: 0.45 });
  var mFace = new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.9, roughness: 0.12 });
  var mGlow = new THREE.MeshBasicMaterial({ color: PAL.g1.glow });
  var robot = new THREE.Group(); scene.add(robot);
  function put(parent, geo, mat, x, y, z) { var m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); parent.add(m); return m; }
  var cyl = function (rt, rb, h) { return new THREE.CylinderGeometry(rt, rb, h, 32); };
  var sph = function (r) { return new THREE.SphereGeometry(r, 32, 24); };

  put(robot, new THREE.BoxGeometry(0.3, 0.15, 0.2), mDark, 0, 0.98, 0);
  put(robot, cyl(0.085, 0.1, 0.12), mDark, 0, 1.1, 0);
  var torso = put(robot, cyl(0.21, 0.15, 0.44), mBody, 0, 1.37, 0); torso.scale.z = 0.72;
  put(robot, new THREE.BoxGeometry(0.2, 0.2, 0.03), mDark, 0, 1.4, 0.135);
  var chest = put(robot, new THREE.CircleGeometry(0.028, 24), mGlow, 0, 1.45, 0.152);
  put(robot, cyl(0.04, 0.045, 0.08), mDark, 0, 1.62, 0);
  var head = new THREE.Group(); head.position.set(0, 1.75, 0); robot.add(head);
  var skull = put(head, sph(0.115), mBody, 0, 0, -0.01); skull.scale.set(1, 1.1, 1.05);
  var face = put(head, sph(0.105), mFace, 0, -0.005, 0.035); face.scale.set(0.92, 1.05, 0.9);
  put(head, new THREE.BoxGeometry(0.096, 0.012, 0.004), mGlow, 0, 0.018, 0.131);

  function limb(x, y, spec) {
    var a = new THREE.Group(); a.position.set(x, y, 0); robot.add(a);
    put(a, sph(spec.j1), spec.jointMat, 0, 0, 0);
    put(a, cyl(spec.r1, spec.r1 * 0.85, spec.l1), mBody, 0, -spec.l1 / 2 - 0.02, 0);
    var b = new THREE.Group(); b.position.set(0, -spec.l1 - 0.05, 0); a.add(b);
    put(b, sph(spec.j2), mDark, 0, 0, 0);
    put(b, cyl(spec.r2, spec.r2 * 0.85, spec.l2), mBody, 0, -spec.l2 / 2 - 0.02, 0);
    return { a: a, b: b };
  }
  var armSpec = { j1: 0.085, jointMat: mBody, r1: 0.05, l1: 0.26, j2: 0.055, r2: 0.045, l2: 0.24 };
  var legSpec = { j1: 0.078, jointMat: mDark, r1: 0.078, l1: 0.38, j2: 0.066, r2: 0.058, l2: 0.36 };
  var armL = limb(-0.26, 1.52, armSpec), armR = limb(0.26, 1.52, armSpec);
  var legL = limb(-0.1, 0.92, legSpec), legR = limb(0.1, 0.92, legSpec);
  [armL, armR].forEach(function (a) { put(a.b, new THREE.BoxGeometry(0.07, 0.1, 0.05), mDark, 0, -0.32, 0); });
  [legL, legR].forEach(function (l) { put(l.b, new THREE.BoxGeometry(0.105, 0.065, 0.25), mFoot, 0, -0.415, 0.045); });

  /* F2: 팔이 지나갈 공간 */
  function fan(r, opacity) {
    var m = new THREE.Mesh(new THREE.CircleGeometry(r, 40, 0.05, 1.3), new THREE.MeshBasicMaterial({ color: 0x8aa9ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(0.26, 1.52, 0); m.userData.max = opacity; robot.add(m); return m;
  }
  var fanIn = fan(0.66, 0.34), fanOut = fan(0.82, 0.14);

  /* 보호막 */
  function shell(r, color, detail) {
    var m = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(r, detail)),
      new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.copy(TARGET); m.userData = { pulse: 0, color: new THREE.Color(color), hit: new THREE.Color(0xff7a6e) }; scene.add(m); return m;
  }
  var s1 = shell(R1, 0x56d8c9, 2), s2 = shell(R2, 0x8aa9ff, 1);

  /* 요청 줄기 */
  var dot = softTex("rgba(255,255,255,1)", "rgba(255,255,255,0)");
  var N = 48, TAIL = 0.5, DIE = 0.4, P = [];
  var head3 = new Float32Array(N * 3), hcol = new Float32Array(N * 3), seg = new Float32Array(N * 6), scol = new Float32Array(N * 6);
  var cBad = new THREE.Color(0xff7a6e), cGood = new THREE.Color(0x4fd39a);
  function spawn(p, first) {
    var u = -0.12 + Math.random() * 1.0, a = Math.random() * Math.PI * 2, q = Math.sqrt(Math.max(0, 1 - u * u));
    p.dx = q * Math.cos(a); p.dy = u; p.dz = q * Math.sin(a);
    p.stop = p.type === 1 ? R1 : (p.type === 2 ? R2 : 0.3);
    p.rad = first ? p.stop + 0.3 + Math.random() * 4 : 4.4 + Math.random() * 2.2;
    p.v = 0.9 + Math.random() * 1.1; p.dead = 0;
  }
  for (var i = 0; i < N; i++) { P.push({ type: i % 4 }); spawn(P[i], true); }
  var hGeo = new THREE.BufferGeometry(); hGeo.setAttribute("position", new THREE.BufferAttribute(head3, 3)); hGeo.setAttribute("color", new THREE.BufferAttribute(hcol, 3));
  var heads = new THREE.Points(hGeo, new THREE.PointsMaterial({ size: 0.11, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  var sGeo = new THREE.BufferGeometry(); sGeo.setAttribute("position", new THREE.BufferAttribute(seg, 3)); sGeo.setAttribute("color", new THREE.BufferAttribute(scol, 3));
  var streaks = new THREE.LineSegments(sGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  heads.frustumCulled = false; streaks.frustumCulled = false; heads.position.copy(TARGET); streaks.position.copy(TARGET);
  scene.add(heads); scene.add(streaks);

  /* 구역별 장면 값: 방위각, 고도, 거리, 가로 밀기, F1, F2, 붉은 조명, 팔 들기, 주먹 */
  var KEYS = [
    { az: -30, el: 6,  dist: 5.4, shift: -0.95, f1: 0.5, f2: 0.5, red: 0, arm: 0, punch: 0 },
    { az: 35,  el: 9,  dist: 4.9, shift: -1.0,  f1: 1,   f2: 0.1, red: 0, arm: 0, punch: 0 },
    { az: 150, el: 16, dist: 4.7, shift: 1.0,   f1: 0.1, f2: 1,   red: 0, arm: 1, punch: 0 },
    { az: 330, el: 5,  dist: 4.8, shift: -1.0,  f1: 0,   f2: 0,   red: 1, arm: 0, punch: 1 },
    { az: 395, el: 9,  dist: 4.9, shift: 1.0,   f1: 0.55, f2: 0.55, red: 0, arm: 0, punch: 0 },
    { az: 425, el: 24, dist: 7.4, shift: 0,     f1: 0.6, f2: 0.6, red: 0, arm: 0, punch: 0 }
  ];
  var FIELDS = ["az", "el", "dist", "shift", "f1", "f2", "red", "arm", "punch"];
  var sections = Array.prototype.slice.call(document.querySelectorAll("[data-key]")).sort(function (a, b) { return a.dataset.key - b.dataset.key; });
  var centers = [];
  function measure() {
    centers = sections.map(function (s) { var r = s.getBoundingClientRect(); return r.top + window.scrollY + Math.min(r.height, window.innerHeight * 1.2) / 2; });
    centers[0] = window.innerHeight / 2;
  }
  var want = {}, now = {};
  function target() {
    var c = window.scrollY + window.innerHeight / 2, i = 0;
    while (i < centers.length - 2 && c > centers[i + 1]) i++;
    var t = Math.min(1, Math.max(0, (c - centers[i]) / Math.max(1, centers[i + 1] - centers[i])));
    t = t * t * (3 - 2 * t);
    var A = KEYS[i], B = KEYS[i + 1];
    FIELDS.forEach(function (f) { want[f] = A[f] + (B[f] - A[f]) * t; });
  }

  var narrow = false;
  function size() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    narrow = w < 900; measure(); target();
  }

  function stepParticles(dt) {
    var wShield = Math.max(now.f1, now.f2);
    for (var i = 0; i < N; i++) {
      var p = P[i], k = 1, tail = TAIL, vis = p.type === 0 ? Math.max(wShield, 0) : p.type === 1 ? now.f1 : p.type === 2 ? now.f2 : now.red;
      if (p.dead > 0) {
        p.dead -= dt; k = Math.max(0, p.dead / DIE) * 1.7; tail = TAIL * Math.max(0, p.dead / DIE);
        if (p.dead <= 0) spawn(p, false);
      } else {
        p.rad -= p.v * dt;
        if (p.rad <= p.stop) {
          p.rad = p.stop;
          if (p.type === 0) spawn(p, false);
          else { p.dead = DIE; if (RM) continue; if (p.type === 1 && now.f1 > 0.3) s1.userData.pulse = Math.max(s1.userData.pulse, 0.6); if (p.type === 2 && now.f2 > 0.3) s2.userData.pulse = Math.max(s2.userData.pulse, 0.6); }
        }
        if (p.type === 0) k = Math.min(1, Math.max(0, (p.rad - 0.3) / 0.8));
        k *= Math.min(1, Math.max(0, (6.2 - p.rad) / 1.4));
      }
      k *= Math.min(1, vis * 1.3);
      var c = p.type === 0 ? cGood : cBad, x = p.dx * p.rad, y = p.dy * p.rad, z = p.dz * p.rad, r2 = p.rad + tail;
      head3[i * 3] = x; head3[i * 3 + 1] = y; head3[i * 3 + 2] = z;
      hcol[i * 3] = c.r * k; hcol[i * 3 + 1] = c.g * k; hcol[i * 3 + 2] = c.b * k;
      seg[i * 6] = x; seg[i * 6 + 1] = y; seg[i * 6 + 2] = z; seg[i * 6 + 3] = p.dx * r2; seg[i * 6 + 4] = p.dy * r2; seg[i * 6 + 5] = p.dz * r2;
      scol[i * 6] = c.r * k; scol[i * 6 + 1] = c.g * k; scol[i * 6 + 2] = c.b * k; scol[i * 6 + 3] = 0; scol[i * 6 + 4] = 0; scol[i * 6 + 5] = 0;
    }
    hGeo.attributes.position.needsUpdate = true; hGeo.attributes.color.needsUpdate = true;
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
  }

  var tmp = new THREE.Color(), glowBase = new THREE.Color(), redC = new THREE.Color(0xff4a3a);
  function draw(t, dt) {
    var kf = RM ? 1 : 1 - Math.exp(-dt * 4.2);
    FIELDS.forEach(function (f) { now[f] = now[f] === undefined ? want[f] : now[f] + (want[f] - now[f]) * kf; });

    var az = now.az * Math.PI / 180, el = now.el * Math.PI / 180, d = now.dist * (narrow ? 1.28 : 1);
    cam.position.set(TARGET.x + d * Math.sin(az) * Math.cos(el), TARGET.y + d * Math.sin(el), TARGET.z + d * Math.cos(az) * Math.cos(el));
    cam.lookAt(TARGET);
    cam.translateX(narrow ? 0 : now.shift);
    if (hudCam) {
      var a = Math.round(((now.az % 360) + 360) % 360) % 360, e = Math.round(now.el);
      hudCam.textContent = ("00" + a).slice(-3) + "° / " + ("0" + e).slice(-2) + "°";
    }

    /* 색 바꾸기 */
    var pal = PAL[palette], kc = RM ? 1 : 1 - Math.exp(-dt * 5);
    mBody.color.lerp(tmp.setHex(pal.body), kc); mBody.metalness += (pal.metal - mBody.metalness) * kc; mBody.roughness += (pal.rough - mBody.roughness) * kc;
    mDark.color.lerp(tmp.setHex(pal.dark), kc); mFoot.color.lerp(tmp.setHex(pal.foot), kc);
    glowBase.lerp(tmp.setHex(pal.glow), kc);
    mGlow.color.copy(glowBase).lerp(redC, Math.min(1, now.red));

    /* 자세 */
    var wave = now.arm, punch = now.punch;
    robot.position.y = Math.sin(t * 1.4) * 0.006;
    robot.rotation.x = punch * 0.07;
    head.rotation.y = Math.sin(t * 0.6) * 0.25 * (1 - punch);
    armR.a.rotation.z = 0.1 + wave * (2.3 + Math.sin(t * 5) * 0.2);
    armR.b.rotation.z = wave * 0.35;
    var jab = punch * (1.15 + Math.abs(Math.sin(t * 3.2)) * 0.4);
    armR.a.rotation.x = -jab; armR.b.rotation.x = -punch * 0.15 * (1 - Math.abs(Math.sin(t * 3.2)));
    armL.a.rotation.z = -0.1; armL.a.rotation.x = -punch * 0.5; armL.b.rotation.x = -punch * 1.1;
    legL.a.rotation.x = -punch * 0.22; legR.a.rotation.x = punch * 0.18; legR.b.rotation.x = punch * 0.2; legL.b.rotation.x = punch * 0.25;
    chest.scale.setScalar(1 + Math.sin(t * 3) * 0.2);
    fanIn.material.opacity = fanIn.userData.max * wave; fanOut.material.opacity = fanOut.userData.max * wave;

    /* 보호막과 조명 */
    [[s1, now.f1, ring1], [s2, now.f2, ring2]].forEach(function (q) {
      var sh = q[0], w = Math.max(0, q[1]), u = sh.userData;
      u.pulse *= Math.exp(-dt * 4.5);
      sh.material.opacity = w * 0.22 + Math.min(1, u.pulse) * 0.4 * w;
      sh.material.color.copy(u.color).lerp(u.hit, Math.min(1, u.pulse));
      sh.visible = sh.material.opacity > 0.004;
      q[2].material.opacity = w * 0.7;
    });
    s1.rotation.y = t * 0.1; s1.rotation.x = t * 0.04; s2.rotation.y = -t * 0.16; s2.rotation.z = t * 0.05;
    alarm.intensity = now.red * (5.5 + Math.sin(t * 6) * 1.2);
    key.intensity = 1.6 - now.red * 1.0; rim.intensity = 0.9 - now.red * 0.5;
    rim.color.setHex(0x8aa9ff).lerp(redC, now.red * 0.8);

    stepParticles(dt);
    renderer.render(scene, cam);
  }

  var t0 = performance.now(), last = t0, first = true;
  function frame(nowMs) {
    var dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
    draw((nowMs - t0) / 1000, dt);
    if (first) { first = false; setTimeout(bootOff, 500); }
    requestAnimationFrame(frame);
  }

  size();
  window.addEventListener("resize", function () { size(); if (RM) draw(2, 0.05); });
  window.addEventListener("scroll", function () { target(); if (RM) draw(2, 0.05); }, { passive: true });
  window.addEventListener("load", function () { measure(); target(); });
  if (RM) { for (var k = 0; k < 30; k++) { target(); FIELDS.forEach(function (f) { now[f] = want[f]; }); stepParticles(0.05); } draw(2, 0.05); bootOff(); }
  else requestAnimationFrame(frame);
  setTimeout(bootOff, 4000);
})();

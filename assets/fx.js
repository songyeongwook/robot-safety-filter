/* 화면 효과: 3D 보호막 장면(Three.js), 스크롤 등장(GSAP), 카드 조명, 읽기 진행 막대.
   어느 것 하나 없어도 페이지 내용은 그대로 보인다. */
(function () {
  "use strict";
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ───────── 3D 장면 ─────────
     로봇을 두 겹의 보호막이 감싼다. 바깥 겹이 F1, 안쪽 겹이 F2.
     붉은 줄기(위험)는 보호막에서 멈추고, 초록 줄기(정상)는 로봇까지 간다. */
  var C = { f1: 0x56d8c9, f2: 0x8aa9ff, bad: 0xff8177, good: 0x4fd39a, hold: 0xf3bb4d, ink: 0xe9eefb };
  var R1 = 2.35, R2 = 1.75, FOV = 35, CAMZ = 11;

  function softDot() {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,0.55)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function label(txt, color) {
    var c = document.createElement("canvas"); c.width = 160; c.height = 80;
    var g = c.getContext("2d");
    g.font = "600 46px 'IBM Plex Mono', Consolas, Menlo, monospace"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = color; g.fillText(txt, 80, 42);
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false }));
    sp.scale.set(0.9, 0.45, 1);
    return sp;
  }
  function box(w, h, d, color, fill) {
    var geo = new THREE.BoxGeometry(w, h, d), grp = new THREE.Group();
    grp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: fill, depthWrite: false })));
    grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.95 })));
    return grp;
  }
  function makeRobot() {
    var R = new THREE.Group(), col = C.ink, fill = 0.08;
    function add(parent, w, h, d, x, y, z) { var b = box(w, h, d, col, fill); b.position.set(x, y, z); parent.add(b); return b; }
    add(R, 0.44, 0.46, 0.42, 0, 1.07, 0);
    var visor = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.09), new THREE.MeshBasicMaterial({ color: C.f2 }));
    visor.position.set(0, 1.1, 0.215); R.add(visor);
    add(R, 0.14, 0.1, 0.14, 0, 0.79, 0);
    add(R, 0.82, 0.86, 0.42, 0, 0.3, 0);
    var core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 16), new THREE.MeshBasicMaterial({ color: C.f1 }));
    core.position.set(0, 0.42, 0.22); R.add(core);
    add(R, 0.6, 0.24, 0.36, 0, -0.27, 0);
    function limb(x, y, len1, len2, w) {
      var p = new THREE.Group(); p.position.set(x, y, 0); R.add(p);
      add(p, w, len1, w, 0, -len1 / 2, 0);
      var q = new THREE.Group(); q.position.set(0, -len1 - 0.03, 0); p.add(q);
      add(q, w * 0.9, len2, w * 0.9, 0, -len2 / 2, 0);
      return { a: p, b: q };
    }
    var armL = limb(-0.53, 0.66, 0.5, 0.48, 0.18), armR = limb(0.53, 0.66, 0.5, 0.48, 0.18);
    var legL = limb(-0.2, -0.42, 0.6, 0.58, 0.22), legR = limb(0.2, -0.42, 0.6, 0.58, 0.22);
    [legL, legR].forEach(function (l) { add(l.b, 0.24, 0.1, 0.42, 0, -0.64, 0.08); });
    armL.a.rotation.z = -0.12;
    R.userData = { armR: armR, core: core };
    return R;
  }

  function buildScene(canvas, opt) {
    var renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true }); }
    catch (e) { canvas.style.display = "none"; return null; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var scene = new THREE.Scene();
    var cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100); cam.position.set(0, 0, CAMZ);
    var root = new THREE.Group(); scene.add(root);
    var dot = softDot();

    function shell(r, color, detail) {
      var m = new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(r, detail)),
        new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.17, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.userData = { base: 0.17, pulse: 0, color: new THREE.Color(color), flash: new THREE.Color(color) };
      return m;
    }
    var s1 = shell(R1, C.f1, 2), s2 = shell(R2, C.f2, 1);
    root.add(s1); root.add(s2);

    function ring(r, color, tilt) {
      var t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.011, 8, 180), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.75 }));
      var bead = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      bead.scale.setScalar(0.34); bead.position.set(r, 0, 0); t.add(bead);
      t.userData.tilt = tilt;
      return t;
    }
    var g1 = ring(R1 + 0.03, C.f1, 1.26), g2 = ring(R2 + 0.03, C.f2, 1.85);
    root.add(g1); root.add(g2);

    var l1 = label("F1", "#56d8c9"), l2 = label("F2", "#8aa9ff");
    l1.position.set(-R1 * 0.78, R1 * 0.74, 0); l2.position.set(R2 * 0.86, R2 * 0.78, 0.4);
    root.add(l1); root.add(l2);

    var robot = null, scan = null;
    if (opt.robot) {
      robot = makeRobot(); robot.scale.setScalar(0.8); robot.position.y = 0.18; root.add(robot);
      var grid = new THREE.PolarGridHelper(1.7, 8, 4, 72, C.f2, C.f2);
      grid.material.transparent = true; grid.material.opacity = 0.22; grid.position.y = -1.26; root.add(grid);
      scan = new THREE.Group();
      var disc = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshBasicMaterial({ color: C.f2, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      var rim = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.11, 96), new THREE.MeshBasicMaterial({ color: C.f2, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      scan.add(disc); scan.add(rim); scan.rotation.x = -Math.PI / 2; root.add(scan);
    } else {
      var coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: C.f2, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      coreGlow.scale.setScalar(1.6); root.add(coreGlow);
    }

    /* 배경 점 */
    var SN = 240, sp = new Float32Array(SN * 3);
    for (var i = 0; i < SN; i++) { sp[i * 3] = (Math.random() - 0.5) * 30; sp[i * 3 + 1] = (Math.random() - 0.5) * 12; sp[i * 3 + 2] = -9 + Math.random() * 9; }
    var starGeo = new THREE.BufferGeometry(); starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.07, map: dot, color: 0x9db4ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(stars);

    /* 들어오는 요청 줄기 */
    var N = opt.n || 44, TAIL = 0.6, DIE = 0.4;
    var P = [], head = new Float32Array(N * 3), hcol = new Float32Array(N * 3), seg = new Float32Array(N * 6), scol = new Float32Array(N * 6);
    var cBad = new THREE.Color(C.bad), cGood = new THREE.Color(C.good);
    function spawn(p, first) {
      var u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      p.dx = q * Math.cos(a); p.dy = u * 0.75; p.dz = q * Math.sin(a) * 0.9 + 0.25;
      var len = Math.sqrt(p.dx * p.dx + p.dy * p.dy + p.dz * p.dz); p.dx /= len; p.dy /= len; p.dz /= len;
      var k = Math.random();
      p.type = k < 0.3 ? 0 : (k < 0.78 ? 1 : 2);
      p.stop = p.type === 0 ? 0.45 : (p.type === 1 ? R1 : R2);
      p.rad = (first ? 2.6 + Math.random() * 5 : 5.4 + Math.random() * 2.6);
      if (first && p.rad < p.stop + 0.3) p.rad = p.stop + 0.3 + Math.random() * 3;
      p.v = 1.1 + Math.random() * 1.3; p.dead = 0;
    }
    for (var j = 0; j < N; j++) { P.push({}); spawn(P[j], true); }
    var headGeo = new THREE.BufferGeometry();
    headGeo.setAttribute("position", new THREE.BufferAttribute(head, 3)); headGeo.setAttribute("color", new THREE.BufferAttribute(hcol, 3));
    var heads = new THREE.Points(headGeo, new THREE.PointsMaterial({ size: 0.17, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    var segGeo = new THREE.BufferGeometry();
    segGeo.setAttribute("position", new THREE.BufferAttribute(seg, 3)); segGeo.setAttribute("color", new THREE.BufferAttribute(scol, 3));
    var streaks = new THREE.LineSegments(segGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    heads.frustumCulled = false; streaks.frustumCulled = false;
    root.add(heads); root.add(streaks);

    function pulse(sh, colorHex, amount) { sh.userData.pulse = Math.max(sh.userData.pulse, amount || 1); sh.userData.flash.setHex(colorHex); }

    function stepParticles(dt) {
      for (var i = 0; i < N; i++) {
        var p = P[i], k = 1, tail = TAIL;
        if (p.dead > 0) {
          p.dead -= dt; k = Math.max(0, p.dead / DIE) * 1.6; tail = TAIL * Math.max(0, p.dead / DIE);
          if (p.dead <= 0) spawn(p, false);
        } else {
          p.rad -= p.v * dt;
          if (p.rad <= p.stop) {
            p.rad = p.stop;
            if (p.type === 0) spawn(p, false);
            else { p.dead = DIE; pulse(p.type === 1 ? s1 : s2, C.bad, 0.55); }
          }
          if (p.type === 0) k = Math.min(1, Math.max(0, (p.rad - 0.45) / 0.9));
          k *= Math.min(1, Math.max(0, (8 - p.rad) / 1.5));
        }
        var c = p.type === 0 ? cGood : cBad;
        var x = p.dx * p.rad, y = p.dy * p.rad, z = p.dz * p.rad, r2 = p.rad + tail;
        head[i * 3] = x; head[i * 3 + 1] = y; head[i * 3 + 2] = z;
        hcol[i * 3] = c.r * k; hcol[i * 3 + 1] = c.g * k; hcol[i * 3 + 2] = c.b * k;
        seg[i * 6] = x; seg[i * 6 + 1] = y; seg[i * 6 + 2] = z;
        seg[i * 6 + 3] = p.dx * r2; seg[i * 6 + 4] = p.dy * r2; seg[i * 6 + 5] = p.dz * r2;
        scol[i * 6] = c.r * k; scol[i * 6 + 1] = c.g * k; scol[i * 6 + 2] = c.b * k;
        scol[i * 6 + 3] = 0; scol[i * 6 + 4] = 0; scol[i * 6 + 5] = 0;
      }
      headGeo.attributes.position.needsUpdate = true; headGeo.attributes.color.needsUpdate = true;
      segGeo.attributes.position.needsUpdate = true; segGeo.attributes.color.needsUpdate = true;
    }

    var mx = 0, my = 0;
    function size() {
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      var unit = h / (2 * CAMZ * Math.tan(FOV * Math.PI / 360));
      var narrow = w < 900;
      var fit = Math.min(1, (h / unit) / (2 * (R1 + 0.45)));
      var sc = (narrow ? 0.82 : 1) * fit * (opt.scale || 1);
      root.scale.setScalar(sc);
      var px = narrow ? w * 0.76 : w / 2 + Math.min(w, 1216) / 2 - (opt.inset || 300);
      root.position.x = (px - w / 2) / unit;
      root.position.y = opt.y || 0;
    }

    function draw(t, dt) {
      s1.rotation.y = t * 0.11; s1.rotation.x = t * 0.045;
      s2.rotation.y = -t * 0.17; s2.rotation.z = t * 0.06;
      g1.rotation.set(g1.userData.tilt, 0.25, t * 0.45);
      g2.rotation.set(g2.userData.tilt, -0.4, -t * 0.7);
      [s1, s2].forEach(function (sh) {
        var u = sh.userData; u.pulse *= Math.exp(-dt * 4.5);
        sh.material.opacity = u.base + Math.min(1, u.pulse) * 0.6;
        sh.material.color.copy(u.color).lerp(u.flash, Math.min(1, u.pulse));
      });
      if (robot) {
        robot.rotation.y = -0.35 + Math.sin(t * 0.5) * 0.45;
        robot.position.y = 0.18 + Math.sin(t * 1.3) * 0.02;
        var ph = (t % 9) / 9, wv = ph < 0.35 ? Math.sin(ph / 0.35 * Math.PI) : 0;
        wv = Math.min(1, wv * 1.8);
        robot.userData.armR.a.rotation.z = 0.12 + wv * 2.35 + wv * Math.sin(t * 6) * 0.22;
        robot.userData.armR.b.rotation.z = wv * 0.45;
        robot.userData.core.scale.setScalar(1 + Math.sin(t * 3) * 0.22);
        scan.position.y = 0.05 + Math.sin(t * 0.9) * 1.1;
      }
      stars.rotation.y = t * 0.01;
      root.rotation.y += (mx * 0.35 - root.rotation.y) * 0.05;
      root.rotation.x += (my * 0.2 - root.rotation.x) * 0.05;
      stepParticles(dt);
      renderer.render(scene, cam);
    }

    var t0 = performance.now(), last = t0, raf = 0, visible = true;
    function frame(now) {
      raf = 0;
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      draw((now - t0) / 1000, dt);
      if (visible) raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && !RM) { last = performance.now(); raf = requestAnimationFrame(frame); } }

    size();
    window.addEventListener("resize", function () { size(); if (RM) draw(3, 0); });
    window.addEventListener("pointermove", function (e) { mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5; }, { passive: true });
    if (RM) { for (var k = 0; k < 40; k++) stepParticles(0.05); s1.userData.pulse = 0; s2.userData.pulse = 0; draw(3, 0); }
    else if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible) start();
      }, { threshold: 0.02 }).observe(canvas);
    } else start();

    return {
      pulse: function (which, tone) {
        var col = tone === "block" ? C.bad : tone === "hold" ? C.hold : C.good;
        pulse(which === "f1" ? s1 : s2, col, 1.6);
        if (RM) draw(3, 0);
      }
    };
  }

  if (window.THREE) {
    var heroCv = document.getElementById("fx-hero"), footCv = document.getElementById("fx-foot");
    var hero = heroCv ? buildScene(heroCv, { robot: true, y: 0.9, inset: 290, scale: 0.94 }) : null;
    if (footCv) buildScene(footCv, { robot: false, n: 30, inset: 260, scale: 0.9 });
    if (hero) window.FX = hero;
  }

  /* ───────── 카드 조명 ───────── */
  var cards = document.querySelectorAll(".threat, .layer, .tile, .robot, .vcard, .bars, .steps li, .fl-node.ours, .fl-node.keep");
  Array.prototype.forEach.call(cards, function (el) {
    el.classList.add("glow");
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty("--mx", (e.clientX - r.left) + "px");
      el.style.setProperty("--my", (e.clientY - r.top) + "px");
    }, { passive: true });
  });

  /* ───────── 읽기 진행 막대 ───────── */
  var bar = document.getElementById("progress");
  if (bar) {
    var tick = false;
    var upd = function () {
      tick = false;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ")";
    };
    window.addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* ───────── 스크롤 등장 ───────── */
  if (RM || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  var ease = "power3.out", clear = "transform,opacity";

  gsap.from(".title > *", { y: 26, opacity: 0, duration: 0.8, stagger: 0.09, ease: ease, clearProps: clear });
  gsap.from(".stats > div", { y: 20, opacity: 0, duration: 0.7, stagger: 0.07, delay: 0.35, ease: ease, clearProps: clear });
  gsap.from("#stage", { y: 40, opacity: 0, duration: 0.9, delay: 0.55, ease: ease, clearProps: clear });

  function countUp(el, delay, trigger) {
    var m = /^([\d.]+)(.*)$/.exec(el.textContent.trim());
    if (!m) return;
    var end = parseFloat(m[1]), dec = (m[1].split(".")[1] || "").length, tail = m[2], o = { v: 0 };
    var cfg = { v: end, duration: 1.3, delay: delay || 0, ease: "power2.out",
      onUpdate: function () { el.textContent = o.v.toFixed(dec) + tail; },
      onComplete: function () { el.textContent = m[1] + tail; } };
    if (trigger) cfg.scrollTrigger = { trigger: trigger, start: "top 92%", once: true };
    el.textContent = (0).toFixed(dec) + tail;
    gsap.to(o, cfg);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".stats b"), function (b, i) { countUp(b, 0.45 + i * 0.07); });

  Array.prototype.forEach.call(document.querySelectorAll("main .sec"), function (sec) {
    Array.prototype.forEach.call(sec.querySelectorAll(".sec-head"), function (head) {
      gsap.from(head.children, { y: 24, opacity: 0, duration: 0.7, stagger: 0.08, ease: ease, clearProps: clear,
        scrollTrigger: { trigger: head, start: "top 88%", once: true } });
    });
    Array.prototype.forEach.call(sec.querySelectorAll(".threats, .layers, .tiles, .pair, .flow, .feat, .steps, .bargrid, .robots"), function (g) {
      gsap.from(g.children, { y: 32, opacity: 0, duration: 0.75, stagger: 0.07, ease: ease, clearProps: clear,
        scrollTrigger: { trigger: g, start: "top 90%", once: true } });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".bar"), function (row) {
    var fl = row.querySelector(".fl"), vl = row.querySelector(".vl");
    if (fl) gsap.from(fl, { scaleX: 0, transformOrigin: "0 50%", duration: 1.2, ease: "power2.out", clearProps: "transform", scrollTrigger: { trigger: row, start: "top 92%", once: true } });
    if (vl) countUp(vl, 0, row);
  });
  gsap.from(".closing > *", { y: 26, opacity: 0, duration: 0.8, stagger: 0.09, ease: ease, clearProps: clear,
    scrollTrigger: { trigger: ".closing", start: "top 85%", once: true } });
})();

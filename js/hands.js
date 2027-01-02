// El takibi: MediaPipe'tan gelen 21 noktayı yumuşatır, parmak ve hareketleri çıkarır.
'use strict';

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TIPS = [4, 8, 12, 16, 20];
const THROW_SPEED = 1.55; // ekran boyu / saniye - fırlatma eşiği (düşür = daha kolay fırlar)

class Hand {
  constructor(id, pts) {
    this.id = id; this.raw = pts; this.pts = pts.map(p => ({ ...p })); this.age = 0; this.unseen = 0;
    this.up = [false, false, false, false, false]; this.vx = this.vy = this.grow = 0;
    this.fistTime = 0; this.sinceFist = 9; this.justOpened = false; this.lastFist = 0; this.throwCool = 0;
    this.measure();
  }
  // Yeni tespit geldiğinde (kamera kare hızında)
  detect(pts, dt) {
    const c0 = center(this.raw), c1 = center(pts), s0 = palmSize(this.raw), s1 = palmSize(pts), k = 1 - Math.exp(-dt * 22);
    this.vx = lerp(this.vx, (c1.x - c0.x) / dt, k); this.vy = lerp(this.vy, (c1.y - c0.y) / dt, k);
    this.grow = lerp(this.grow, (s1 - s0) / s1 / dt, k * .6);
    // Parmak ucu hızı: bilek sabitken yapılan fiske için
    const t0 = mid(this.raw[8], this.raw[12]), t1 = mid(pts[8], pts[12]);
    this.tvx = lerp(this.tvx || 0, (t1.x - t0.x) / dt, k); this.tvy = lerp(this.tvy || 0, (t1.y - t0.y) / dt, k);
    this.raw = pts; this.unseen = 0;
  }
  step(dt) {
    this.age += dt; this.unseen += dt; this.throwCool -= dt;
    const k = 1 - Math.exp(-dt * 30);
    this.pts.forEach((p, i) => { p.x += (this.raw[i].x - p.x) * k; p.y += (this.raw[i].y - p.y) * k; });
    this.measure();
    this.justOpened = false;
    if (this.fist) { this.fistTime += dt; this.lastFist = this.fistTime; this.sinceFist = 0; }
    else {
      this.sinceFist += dt; this.fistTime = 0;
      if (this.open && this.lastFist > .2 && this.sinceFist < .6) { this.justOpened = true; }
      if (this.open || this.sinceFist > .6) this.lastFist = 0;
    }
  }
  measure() {
    const P = this.pts; this.size = palmSize(P); this.palm = center(P);
    const bend = (a, b, c) => { const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y; return (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) + 1e-6); };
    for (let f = 1; f < 5; f++) {
      const b = 1 + f * 4, c = bend(P[b], P[b + 1], P[b + 3]), far = dist(P[b + 3], P[0]) / (dist(P[b + 1], P[0]) + 1e-6);
      this.up[f] = this.up[f] ? c > .2 && far > .98 : c > .55 && far > 1.08;
    }
    this.up[0] = dist(P[4], P[17]) > dist(P[2], P[17]) * 1.12;
    this.count = this.up.slice(1).filter(Boolean).length;
    this.open = this.count >= 4; this.fist = this.count === 0;
    this.pinch = dist(P[4], P[8]) / this.size < .36;
    this.angle = Math.atan2(P[9].y - P[0].y, P[9].x - P[0].x); // bilekten orta parmağa
  }
  // Hızlı savurma veya kameraya doğru itme => fırlatma yönü
  flick() {
    if (this.throwCool > 0 || this.age < .3) return null;
    const a = Math.hypot(this.vx, this.vy), b = Math.hypot(this.tvx || 0, this.tvy || 0);
    const limit = this.unseen > .09 ? THROW_SPEED * .7 : THROW_SPEED;
    let x = this.vx, y = this.vy, v = a; if (b * .8 > a) { x = this.tvx; y = this.tvy; v = b * .8; }
    if (v > limit) { this.throwCool = .7; const s = clamp(v, 1.1, 1.9) / v; return { vx: x * s, vy: y * s, z: 0 }; }
    if (this.grow > 2.1) { this.throwCool = .7; return { vx: 0, vy: 0, z: 2.6 }; }
    return null;
  }
}
const center = P => ({ x: (P[0].x + P[5].x + P[9].x + P[17].x) / 4, y: (P[0].y + P[5].y + P[9].y + P[17].y) / 4 });
const palmSize = P => Math.max(dist(P[0], P[9]), dist(P[5], P[17]) * 1.4, .02);

class HandBook {
  constructor() { this.hands = []; this.next = 1; }
  detect(list, dt) {
    dt = clamp(dt, .008, .2);
    // Aynı el iki kez algılanırsa ikincisini at
    list = list.filter((p, i) => !list.slice(0, i).some(q => dist(center(p), center(q)) < palmSize(q) * .6));
    const free = [...this.hands];
    for (const pts of list) {
      const c = center(pts); let best = null, bd = .42;
      for (const h of free) { const d = dist(center(h.raw), c); if (d < bd) { bd = d; best = h; } }
      if (best) { free.splice(free.indexOf(best), 1); best.detect(pts, dt + Math.max(0, best.unseen - dt)); }
      else this.hands.push(new Hand(this.next++, pts));
    }
  }
  step(dt) { this.hands.forEach(h => h.step(dt)); this.hands = this.hands.filter(h => h.unseen < .28); return this.hands; }
}

// Kamera üzerinde MediaPipe Hands çalıştırır. Görüntü cihazdan çıkmaz.
class Tracker {
  constructor(onHands) { this.onHands = onHands; this.ms = 0; this.runs = 0; this.canvas = document.createElement('canvas'); }
  async load() {
    if (!window.Hands) await new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'vendor/hands/hands.js'; s.onload = ok; s.onerror = () => no(new Error('El takip dosyası yüklenemedi')); document.head.append(s);
    });
    const base = new URL('vendor/hands/', document.baseURI).href;
    this.net = new window.Hands({ locateFile: f => base + f });
    this.opts = { maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: .55, minTrackingConfidence: .5 };
    this.net.setOptions(this.opts);
    this.net.onResults(r => { this.last = r.multiHandLandmarks || []; });
    await this.net.initialize();
  }
  async detect(el, w, h) {
    const k = Math.min(1, 480 / Math.max(w, h)), c = this.canvas, cw = Math.round(w * k), ch = Math.round(h * k);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    c.getContext('2d').drawImage(el, 0, 0, cw, ch);
    const t = performance.now(); this.last = [];
    await this.net.send({ image: c });
    const ms = performance.now() - t; this.runs++;
    if (this.runs > 5) this.ms = this.ms ? lerp(this.ms, ms, .1) : ms;
    // Telefon zorlanıyorsa hafif modele geç
    if (this.runs > 25 && this.ms > 55 && this.opts.modelComplexity) { this.opts.modelComplexity = 0; this.net.setOptions(this.opts); this.ms = 0; this.runs = 0; }
    return this.last;
  }
}

// Önizlemeler için yapay el. curl: [baş, işaret, orta, yüzük, serçe] 0=açık 1=kapalı
function fakeHand({ x, y, s = .17, rot = 0, curl = [0, 0, 0, 0, 0], spread = 1, flip = 1 }) {
  const pts = Array(21), c = Math.cos(rot), n = Math.sin(rot);
  const put = (i, u, v) => { u *= flip * s; v = (v + .5) * s; pts[i] = { x: x + u * c - v * n, y: y + u * n + v * c }; };
  put(0, 0, 0);
  const t = curl[0];
  put(1, -.27, -.17); put(2, lerp(-.5, -.42, t), -.42); put(3, lerp(-.72, -.3, t), lerp(-.66, -.68, t)); put(4, lerp(-.9, -.02, t), lerp(-.86, -.74, t));
  const mcp = [[-.28, -.95], [-.02, -1], [.21, -.92], [.41, -.78]], len = [.86, .96, .88, .68], ang = [-.17, -.02, .13, .3];
  for (let f = 0; f < 4; f++) {
    const k = curl[f + 1], a = ang[f] * spread, dx = Math.sin(a), dy = -Math.cos(a), b = 5 + f * 4, L = len[f], [mx, my] = mcp[f];
    const r1 = L * .46 * (1 - .5 * k), r2 = L * lerp(.76, .3, k), r3 = L * lerp(1, .02, k);
    put(b, mx, my); put(b + 1, mx + dx * r1, my + dy * r1); put(b + 2, mx + dx * r2, my + dy * r2); put(b + 3, mx + dx * r3, my + dy * r3);
  }
  return pts;
}

// Yapay eli silüet olarak çizer, büyünün ışığını da üstüne düşürür
function drawFakeHand(scene, pts) {
  const s = palmSize(pts), lit = p => {
    const c = [.155, .115, .11];
    for (const l of scene.lights) { const d = Math.hypot(p.x - l.x, p.y - l.y) / l.r, k = l.a * .3 / (1 + d * d * 14); for (let i = 0; i < 3; i++) c[i] += l.c[i] * k; }
    return c;
  };
  const seg = (a, b, w) => { const L = dist(a, b) / 2; scene.q(Q.CAPSULE, (a.x + b.x) / 2, (a.y + b.y) / 2, L + w, w, Math.atan2(b.y - a.y, b.x - a.x), lit(mid(a, b)), 1, (L + w) / w); };
  const P = pts, wr = { x: P[0].x * 2 - center(P).x, y: P[0].y * 2 - center(P).y };
  seg({ x: P[0].x + (wr.x - P[0].x) * 5, y: P[0].y + (wr.y - P[0].y) * 5 }, P[0], s * .27);
  for (const [a, b, w] of [[0, 5, .24], [0, 9, .26], [0, 13, .25], [0, 17, .22], [5, 9, .17], [9, 13, .17], [13, 17, .17], [0, 2, .2], [2, 3, .13], [3, 4, .11]]) seg(P[a], P[b], s * w);
  for (let f = 0; f < 4; f++) { const b = 5 + f * 4, w = [.125, .13, .122, .105][f]; seg(P[b], P[b + 1], s * w); seg(P[b + 1], P[b + 2], s * w * .93); seg(P[b + 2], P[b + 3], s * w * .86); }
}

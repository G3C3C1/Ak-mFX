// Efektler. Yenisini eklemek için EFFECTS listesine bir nesne koyman yeterli:
// { id, name, tip, steps, tint, bg, create() -> {update(sahne, eller, dt)}, demo(t, en) -> [yapay el noktaları] }
'use strict';

const BLUE = [.12, .5, 1], RED = [1, .12, .1], PURPLE = [.62, .18, 1], CYAN = [.25, .8, 1], GOLD = [1, .6, .14], FIRE = [1, .42, .08], ICE = [.5, .86, 1], LIME = [.55, 1, .2], PINK = [1, .22, .45], VOLT = [.5, .62, 1];

// Her el için ayrı durum tutar, el kaybolunca siler
class PerHand {
  constructor(init) { this.m = new Map(); this.init = init; }
  get(h) { if (!this.m.has(h.id)) this.m.set(h.id, this.init(h)); return this.m.get(h.id); }
  sweep(hands) { for (const id of this.m.keys()) if (!hands.some(h => h.id === id)) this.m.delete(id); }
}
const toward = (v, goal, rate, dt) => v < goal ? Math.min(goal, v + rate * dt) : Math.max(goal, v - rate * dt);
const follow = (o, p, dt, k = 26) => { const a = 1 - Math.exp(-dt * k); o.x = lerp(o.x, p.x, a); o.y = lerp(o.y, p.y, a); };

function drawOrb(s, x, y, r, col, c, type = Q.ORB) {
  if (c < .01) return;
  const pulse = 1 + Math.sin(s.time * 13) * .03;
  s.q(Q.GLOW, x, y, r * 5.5, r * 5.5, 0, col, .5 * c, .2);
  s.q(type, x, y, r * 2.2 * pulse, r * 2.2 * pulse, 0, col, Math.min(1, c * 1.4), c, .1);
  s.light(x, y, .2 + r * 3, col, c * 1.3); s.well(x, y, r * 2.4, .4 * c); s.wantDim = Math.max(s.wantDim, .5 * c);
}

const tripleSpell = {
  id: 'uclu', name: 'Üçlü Büyü', tip: '1 parmak mavi, 2 parmak kırmızı, birleştir: mor', tint: '#8d3bff',
  steps: ['İşaret parmağını kaldır: mavi büyü', 'Orta parmağını da kaldır: kırmızı büyü', 'İki parmağı yan yana getir: mora dönüşür', 'Elini hızla savur: fırlar ve patlar'],
  bg: [[.2, .12, .26], [.035, .02, .06]],
  create() {
    const orb = () => ({ x: 0, y: 0, c: 0 }), b = orb(), r = orb(), m = { x: 0, y: 0, c: 0, fuse: 0, on: false, lost: 0 }; let cool = 0;
    const track = (o, p, dt) => { if (p) { if (o.c < .02) { o.x = p.x; o.y = p.y; } follow(o, p, dt); o.c = toward(o.c, 1, 1.9, dt); } else o.c = toward(o.c, 0, 5, dt); };
    return {
      update(s, hands, dt) {
        cool -= dt;
        let pb = null, pr = null, near = false, size = .15, src = null, tips = null;
        const single = hands.filter(h => h.up[1] && !h.up[2]);
        const lift = (h, i) => { const a = h.pts[i], d = h.pts[i - 1], L = dist(a, d) + 1e-6; return { x: a.x + (a.x - d.x) / L * h.size * .3, y: a.y + (a.y - d.y) / L * h.size * .3 }; };
        if (single.length >= 2) { // iki elin işaret parmağı
          const [L, R] = single.slice(0, 2).sort((p, q) => p.palm.x - q.palm.x); size = (L.size + R.size) / 2; src = R;
          pb = lift(L, 8); pr = lift(R, 8); const d = dist(L.pts[8], R.pts[8]) / size; near = d < .75; tips = mid(pb, pr);
        } else if (hands.length) {
          const h = src = hands.find(h => h.up[1] && h.up[2]) || single[0] || hands[0]; size = h.size;
          if (h.up[1]) pb = lift(h, 8);
          if (h.up[2] && h.up[1]) { pr = lift(h, 12); near = dist(h.pts[8], h.pts[12]) / size < .31; tips = mid(pb, pr); }
          else if (pb) tips = pb;
        }
        if (cool > 0) pb = pr = null;
        const R0 = size * .24;
        if (!m.on) {
          track(b, pb, dt); track(r, pr, dt);
          const ready = near && b.c > .45 && r.c > .45;
          m.fuse = toward(m.fuse, ready ? 1 : 0, ready ? 2 : 4, dt);
          const c = mid(b, r), f = ease(m.fuse), gap = lerp(1, .12, f), sw = f * s.time * 16;
          const at = o => { const dx = (o.x - c.x) * gap, dy = (o.y - c.y) * gap, cs = Math.cos(f * sw * .5), sn = Math.sin(f * sw * .5); return m.fuse > 0 ? { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs } : o; };
          const B = at(b), R = at(r);
          drawOrb(s, B.x, B.y, R0 * ease(b.c), BLUE, b.c); drawOrb(s, R.x, R.y, R0 * ease(r.c), RED, r.c);
          if (b.c > .2) s.absorb(B.x, B.y, size * .7, BLUE, 45 * b.c, dt);
          if (r.c > .2) for (let k = 45 * r.c * dt + rnd(); k >= 1; k--) { const a = rnd(6.28), v = rnd(.1, .4); s.spawn({ x: R.x, y: R.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.2, .5), size: .003, col: RED }); }
          if (b.c > .6 && r.c > .6 && rnd() < .35) s.bolt(B, R, size * .1, PURPLE, .7, .22, 3);
          if (b.c > .05) s.hum = { f: 90 + 60 * m.fuse, v: Math.max(b.c, r.c) * .6 };
          if (m.fuse >= 1) { Object.assign(m, { on: true, c: .25, x: c.x, y: c.y, lost: 0 }); b.c = r.c = 0; s.flash = .45; s.flashCol = [.85, .7, 1]; s.shake = .014; s.fading.push({ type: Q.RING, x: c.x, y: c.y, t: 0, life: .5, from: .01, to: .3, col: PURPLE, p: .5, rot: 1 }); s.burst(c.x, c.y, 50, .9, PURPLE); s.play('fuse'); }
          else if (src && !near) { // tek renk de fırlatılabilir
            const go = Math.max(b.c, r.c) > .6 && src.flick();
            if (go) { if (b.c > .5) s.launch({ x: b.x, y: b.y, ...go, size: R0, col: BLUE, power: .6 }); if (r.c > .5) s.launch({ x: r.x, y: r.y, ...go, vy: go.vy * .9, size: R0, col: RED, power: .6 }); b.c = r.c = 0; cool = .7; }
          }
        } else {
          if (tips) { follow(m, tips, dt); m.lost = 0; } else m.lost += dt;
          m.c = toward(m.c, 1, 1, dt); const rad = size * (.22 + .28 * ease(m.c));
          drawOrb(s, m.x, m.y, rad, PURPLE, m.c * .5 + .5); s.wantDim = .62;
          s.absorb(m.x, m.y, rad * 2.6, rnd() < .5 ? BLUE : RED, 90, dt);
          for (let i = 0; i < 2; i++) { const a = s.time * 7 + i * Math.PI, o = { x: m.x + Math.cos(a) * rad * 1.5, y: m.y + Math.sin(a) * rad * .55 }; s.q(Q.GLOW, o.x, o.y, rad * .7, rad * .7, 0, i ? RED : BLUE, 1, 1); s.spawn({ type: Q.GLOW, x: o.x, y: o.y, life: .22, size: rad * .4, col: i ? RED : BLUE, a: .5 }); }
          if (rnd() < .5) { const a = rnd(6.28); s.bolt({ x: m.x, y: m.y }, { x: m.x + Math.cos(a) * rad * 2.2, y: m.y + Math.sin(a) * rad * 2.2 }, rad * .16, PURPLE, .9, .25, 3); }
          s.shake = Math.max(s.shake, .0025 * m.c); s.hum = { f: 62, v: m.c };
          const go = src && m.c > .4 && src.flick();
          if (go) { s.launch({ x: m.x, y: m.y, ...go, size: rad, col: PURPLE, power: 1.35 }); m.on = false; m.fuse = m.c = 0; cool = .9; }
          else if (m.lost > 1.1) { s.explode(m.x, m.y, PURPLE, .8); m.on = false; m.fuse = m.c = 0; cool = .6; }
        }
      }
    };
  },
  demo(t, A) {
    t %= 6; const two = ease((t - 1) * 4), join = ease((t - 2.1) * 3), th = ease((t - 4.1) * 7), back = ease((t - 4.9) * 2);
    return [fakeHand({ x: A * (.5 - .17 * Math.min(1, (t - 3.9) * 5) * (t > 3.9 && t < 4.1 ? 1 : 1 - th) * (t > 3.9 ? 1 : 0)) + th * (1 - back) * A * .28, y: .72 - th * (1 - back) * .22, s: .2, rot: th * (1 - back) * .5, curl: [1, 0, 1 - two * (1 - back), 1, 1], spread: lerp(2.6, -.1, join * (1 - back)) })];
  }
};

const vortex = {
  id: 'girdap', name: 'Girdap Küre', tip: 'Avucunu aç, küre dönsün, savur', tint: '#1c9dff',
  steps: ['Avucunu kameraya aç: küre oluşur', 'Bekledikçe hızlanır ve büyür', 'Elini hızla savur: fırlar ve patlar'],
  bg: [[.1, .19, .26], [.015, .03, .055]],
  create() {
    const st = new PerHand(h => ({ x: h.palm.x, y: h.palm.y, c: 0, cool: 0 }));
    return {
      update(s, hands, dt) {
        st.sweep(hands);
        for (const h of hands) {
          const o = st.get(h), rad = h.size * (.2 + .5 * ease(o.c)); o.cool -= dt;
          const pt = { x: h.palm.x + Math.cos(h.angle) * h.size * .35, y: h.palm.y + Math.sin(h.angle) * h.size * .35 };
          if (o.c < .02) Object.assign(o, pt); follow(o, pt, dt);
          o.c = toward(o.c, h.count >= 3 && o.cool <= 0 ? 1 : 0, h.count >= 3 ? .75 : 1.5, dt);
          if (o.c < .02) continue;
          drawOrb(s, o.x, o.y, rad, BLUE, clamp(o.c * 2.5), Q.SWIRL);
          s.absorb(o.x, o.y, rad * 2.2, CYAN, 110 * o.c, dt);
          for (let i = 0; i < 2; i++) { const a = rnd(6.28), v = 1.1 * o.c; s.spawn({ x: o.x + Math.cos(a) * rad, y: o.y + Math.sin(a) * rad, vx: -Math.sin(a) * v, vy: Math.cos(a) * v, life: .22, size: .003, col: CYAN, a: .8 }); }
          s.q(Q.RING, o.x, o.y, rad * (1.5 + .2 * Math.sin(s.time * 9)), rad * 1.5, s.time * 5, CYAN, .3 * o.c, .2, .4);
          s.shake = Math.max(s.shake, .002 * o.c); s.hum = { f: 130 + 120 * o.c, v: o.c };
          const go = o.c > .35 && h.flick();
          if (go) { s.launch({ x: o.x, y: o.y, ...go, size: rad, type: Q.SWIRL, col: BLUE, power: .6 + .7 * o.c }); o.c = 0; o.cool = .8; }
        }
      }
    };
  },
  demo(t, A) { t %= 4.6; const th = ease((t - 2.9) * 6) * (1 - ease((t - 3.7) * 2)); return [fakeHand({ x: A * (.5 - th * .3), y: .66 - th * .2, s: .21, rot: -.1 - th * .4 + Math.sin(t * 2) * .05, curl: [0, .05, 0, .05, .1] })]; }
};

const lightning = {
  id: 'simsek', name: 'Şimşek Pençe', tip: 'Yumruk sık, yükle, aç: yıldırım', tint: '#7d8cff',
  steps: ['Parmaklarını aç: aralarında elektrik akar', 'İki elini göster: eller arası şimşek', 'Yumruk sık, bekle, aniden aç: yıldırım çakar'],
  bg: [[.14, .15, .25], [.02, .02, .05]],
  create() {
    const st = new PerHand(() => ({ c: 0, hit: 0, ends: [] })); let tick = 0, seedT = 0;
    return {
      update(s, hands, dt) {
        st.sweep(hands); tick += dt;
        for (const h of hands) {
          const o = st.get(h), P = h.pts, w = h.size * .16;
          if (h.fist) o.c = Math.min(1, o.c + dt * .9);
          if (h.justOpened && o.c > .25) {
            o.hit = .55; o.pow = o.c; s.flash = .7; s.flashCol = [.9, .93, 1]; s.shake = .03 * o.c; s.play('thunder', o.c);
            o.ends = TIPS.map(i => { const a = Math.atan2(P[i].y - h.palm.y, P[i].x - h.palm.x) + rnd(-.25, .25); return { x: P[i].x + Math.cos(a) * 1.1, y: P[i].y + Math.sin(a) * 1.1 }; });
          }
          if (!h.fist) o.c = Math.max(0, o.c - dt * 2);
          const tips = TIPS.filter((_, i) => h.up[i]).map(i => P[i]);
          for (let i = 1; i < tips.length; i++) { s.bolt(tips[i - 1], tips[i], w * .8, VOLT, rnd(.5, 1), .2); if (rnd() < .4) s.bolt(tips[i], h.palm, w * .6, VOLT, .6, .16); }
          for (const p of tips) { s.q(Q.GLOW, p.x, p.y, h.size * .35, h.size * .35, 0, VOLT, .9, 1); if (rnd() < .25) s.spawn({ x: p.x, y: p.y, vx: rnd(-.5, .5), vy: rnd(-.6, .2), life: .35, size: .003, col: VOLT, grav: 1.2 }); }
          if (tips.length) { s.light(h.palm.x, h.palm.y, .5, VOLT, rnd(.5, .9)); s.wantDim = Math.max(s.wantDim, .45); s.hum = { f: 220, v: .35, buzz: 1 }; }
          if (h.fist && o.c > .05) {
            const r = h.size * (.7 + .5 * o.c);
            for (let i = 0; i < 2 + 4 * o.c; i++) { const a = rnd(6.28), b = a + rnd(.7, 1.6); s.bolt({ x: h.palm.x + Math.cos(a) * r, y: h.palm.y + Math.sin(a) * r }, { x: h.palm.x + Math.cos(b) * r, y: h.palm.y + Math.sin(b) * r }, w, VOLT, .9, .24, 3); }
            s.q(Q.GLOW, h.palm.x, h.palm.y, r * 2.4, r * 2.4, 0, VOLT, o.c, .4); s.absorb(h.palm.x, h.palm.y, r * 1.4, VOLT, 90 * o.c, dt);
            s.light(h.palm.x, h.palm.y, .6, VOLT, o.c * 1.6); s.wantDim = .6; s.shake = Math.max(s.shake, .003 * o.c); s.hum = { f: 120 + 160 * o.c, v: o.c, buzz: 1 };
          }
          if (o.hit > 0) {
            o.hit -= dt; const k = clamp(o.hit / .4);
            o.ends.forEach((e, i) => { const path = s.bolt(P[TIPS[i]], e, w * 2.2 * o.pow + .008, VOLT, k, .13, 5); const q = path[rnd(path.length) | 0]; if (q) s.bolt(q, { x: q.x + rnd(-.25, .25), y: q.y + rnd(-.25, .25) }, w, VOLT, k * .8, .2, 3); });
            s.light(h.palm.x, h.palm.y, 1, VOLT, k * 2.5); s.wantDim = .65;
          }
        }
        if (hands.length > 1) for (const i of TIPS) if (rnd() < .8) s.bolt(hands[0].pts[i], hands[1].pts[i], hands[0].size * .13, VOLT, rnd(.5, 1), .15);
      }
    };
  },
  demo(t, A) { t %= 4.4; const f = ease((t - 1.5) * 6) * (1 - ease((t - 2.9) * 9)); return [fakeHand({ x: A * .5, y: .68 - .05 * (1 - f), s: .2, rot: .08 * Math.sin(t * 3), curl: [f, f, f, f, f], spread: 1.5 })]; }
};

const fire = {
  id: 'ates', name: 'Ateş Parmak', tip: 'Kaç parmak kalkarsa o kadar alev', tint: '#ff6a1a',
  steps: ['Her kaldırdığın parmak alev alır', 'Yumruk sık: ateş topu toplanır', 'Savur ya da elini aç: ateş topu patlar'],
  bg: [[.27, .13, .08], [.06, .02, .015]],
  create() {
    const st = new PerHand(() => ({ c: 0 }));
    const puff = (s, x, y, size, v, a = .9) => s.spawn({ type: Q.FLAME, x: x + rnd(-.25, .25) * size, y, vx: rnd(-.05, .05), vy: -v * rnd(.6, 1.2), life: rnd(.3, .6), size: size * rnd(.7, 1.2), col: FIRE, drag: .6, grow: -.35, a, ratio: 1.35 });
    return {
      update(s, hands, dt) {
        st.sweep(hands);
        for (const h of hands) {
          const o = st.get(h);
          h.up.forEach((u, i) => {
            if (!u || (i === 0 && h.count < 4)) return; const p = h.pts[TIPS[i]];
            for (let k = 70 * dt + rnd(); k >= 1; k--) puff(s, p.x + h.vx * .01, p.y, h.size * .26, .42);
            s.q(Q.GLOW, p.x, p.y - h.size * .15, h.size * .7, h.size * .7, 0, FIRE, .55, .3); s.light(p.x, p.y, .28, FIRE, .8 + rnd(.25)); s.wantDim = Math.max(s.wantDim, .4); s.hum = { f: 55, v: .35, noise: 1 };
            if (rnd() < .2) s.spawn({ x: p.x, y: p.y, vx: rnd(-.15, .15), vy: -rnd(.3, .7), life: rnd(.5, 1), size: .0022, col: GOLD, drag: .5, stretch: .02 });
          });
          const at = { x: h.palm.x + Math.cos(h.angle) * h.size * .3, y: h.palm.y + Math.sin(h.angle) * h.size * .3 };
          if (h.fist) o.c = Math.min(1, o.c + dt * .9);
          if (o.c > .05) {
            const r = h.size * (.35 + .45 * o.c);
            for (let k = 130 * o.c * dt + rnd(); k >= 1; k--) { const a = rnd(6.28); puff(s, at.x + Math.cos(a) * r * .7, at.y + Math.sin(a) * r * .7, r * .75, .5); }
            drawOrb(s, at.x, at.y, r * .62, FIRE, o.c); s.absorb(at.x, at.y, r * 1.8, GOLD, 60, dt); s.hum = { f: 70, v: o.c, noise: 1 }; s.shake = Math.max(s.shake, .002 * o.c);
            const go = o.c > .3 && (h.flick() || (h.justOpened && { vx: Math.cos(h.angle) * 1.2, vy: Math.sin(h.angle) * 1.2, z: .6 }));
            if (go) { s.launch({ ...at, ...go, size: r * .7, col: FIRE, power: .6 + .7 * o.c, trail: Q.FLAME, life: .6 }); o.c = 0; }
            else if (!h.fist) o.c = Math.max(0, o.c - dt * 2.5);
          }
        }
      }
    };
  },
  demo(t, A) { t %= 6; const n = t < 2.6 ? t * 2.1 : 0, f = t > 2.6 ? 1 : 0, op = ease((t - 4.1) * 10), c = i => f ? 1 - op : 1 - ease((n - i) * 3); return [fakeHand({ x: A * .5 + Math.sin(t * 1.7) * .02, y: .74, s: .2, rot: .05 * Math.sin(t * 2), curl: [f ? 1 - op : n > 4.3 ? 0 : 1, c(0), c(1), c(2), c(3)] })]; }
};

const seal = {
  id: 'muhur', name: 'Büyü Mührü', tip: 'Avucunu aç, mühür çizilsin', tint: '#ffab24',
  steps: ['Avucunu aç: mühür çizilir ve döner', 'İki elinle iki mühür aç, aralarında bağ kurulur', 'Yumruk yapıp aç ya da ileri it: şok dalgası'],
  bg: [[.24, .17, .08], [.045, .03, .015]],
  create() {
    const st = new PerHand(h => ({ c: 0, ...h.palm, amt: 0 }));
    return {
      update(s, hands, dt) {
        st.sweep(hands); const live = [];
        for (const h of hands) {
          const o = st.get(h), on = h.count >= 3; follow(o, h.palm, dt, 18);
          if (on && o.c < .02) s.play('chime'); o.c = toward(o.c, on ? 1 : 0, on ? 1.1 : 3.5, dt); if (o.c < .01) continue;
          const r = h.size * 1.75 * lerp(.6, 1, ease(o.c * 1.6));
          s.q(Q.SEAL, o.x, o.y, r, r, h.angle + Math.PI / 2, GOLD, 1, o.c, .1);
          s.q(Q.SEAL, o.x, o.y, r * .48, r * .48, -s.time, [1, .35, .1], .7 * o.c, o.c, .7);
          s.q(Q.GLOW, o.x, o.y, r * 1.5, r * 1.5, 0, GOLD, .35 * o.c, 0); s.light(o.x, o.y, .6, GOLD, o.c * 1.2); s.wantDim = Math.max(s.wantDim, .55 * o.c); s.hum = { f: 174, v: .5 * o.c };
          for (let k = 50 * o.c * dt + rnd(); k >= 1; k--) { const a = rnd(6.28); s.spawn({ x: o.x + Math.cos(a) * r * .92, y: o.y + Math.sin(a) * r * .92, vx: -Math.sin(a) * .5, vy: Math.cos(a) * .5, life: rnd(.3, .7), size: .0026, col: GOLD, drag: 1.5, grav: .5 }); }
          if (o.c > .8) live.push(o);
          if ((h.justOpened && o.amt > .3) || (o.c > .9 && h.throwCool <= 0 && h.grow > 1.8)) { h.throwCool = .8; for (let i = 0; i < 3; i++) s.fading.push({ type: Q.SEAL, x: o.x, y: o.y, t: -i * .1, life: .8, from: r, to: r * 3.6, col: GOLD, p: 1, rot: i * .5 }); s.explode(o.x, o.y, GOLD, .9); }
          o.amt = h.fist ? o.amt + dt : 0;
        }
        for (const h of hands) { const o = st.get(h); if (h.fist) { o.amt += dt; s.absorb(h.palm.x, h.palm.y, h.size, GOLD, 60, dt); } }
        if (live.length > 1) { for (let i = 0; i < 2; i++) s.bolt(live[0], live[1], .012, GOLD, .9, .07); s.q(Q.SEAL, (live[0].x + live[1].x) / 2, (live[0].y + live[1].y) / 2, .13, .13, s.time, GOLD, .9, 1, .4); }
      }
    };
  },
  demo(t, A) { t %= 5; const c = (1 - ease((t - .2) * 4)) + ease((t - 3.9) * 5); return [fakeHand({ x: A * .5, y: .58, s: .15 + .012 * Math.sin(t * 2), rot: .1 * Math.sin(t * 1.5), curl: [c, c, c, c, c], spread: 1.2 })]; }
};

const ice = {
  id: 'buz', name: 'Buz Nefesi', tip: 'Yumrukta kristal, açınca don', tint: '#52cfff',
  steps: ['Parmaklarını aç: buz tozu süzülür', 'Yumruk sık: elin kristalle kaplanır', 'Aniden aç: buz parçaları saçılır, ekran donar'],
  bg: [[.14, .22, .28], [.02, .045, .07]],
  create() {
    const st = new PerHand(() => ({ c: 0, sh: Array.from({ length: 13 }, (_, i) => ({ a: i / 13 * 6.283 + rnd(-.15, .15), l: rnd(.7, 1.25), w: rnd(.16, .28) })) }));
    return {
      update(s, hands, dt) {
        st.sweep(hands);
        for (const h of hands) {
          const o = st.get(h);
          if (h.fist) o.c = Math.min(1, o.c + dt * 1.1);
          if (h.justOpened && o.c > .25) {
            s.frost = Math.max(s.frost, .5 + .5 * o.c); s.explode(h.palm.x, h.palm.y, ICE, .6 + .4 * o.c, 'ice');
            for (let i = 0; i < 46; i++) { const a = rnd(6.28), v = rnd(.3, 1.5); s.spawn({ type: Q.SHARD, x: h.palm.x, y: h.palm.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a + 1.57, spin: rnd(-5, 5), life: rnd(.7, 1.6), size: rnd(.01, .03), ratio: 2, col: ICE, drag: 1.3, grav: .8 }); } o.c = 0;
          }
          if (!h.fist) o.c = Math.max(0, o.c - dt * 2.5);
          if (o.c > .02) {
            for (const k of o.sh) { const g = ease(o.c * 1.3 * (1.3 - k.l * .3)), L = h.size * .62 * k.l * g, r = h.size * .48 + L * .55, a = k.a + h.angle; s.q(Q.SHARD, h.palm.x + Math.cos(a) * r, h.palm.y + Math.sin(a) * r, L * k.w * 1.9, L, a + 1.5708, ICE, 1); }
            s.q(Q.GLOW, h.palm.x, h.palm.y, h.size * 2.6, h.size * 2.6, 0, ICE, .6 * o.c, .2); s.absorb(h.palm.x, h.palm.y, h.size * 1.3, ICE, 70 * o.c, dt); s.light(h.palm.x, h.palm.y, .6, ICE, o.c * 1.3); s.wantDim = .5; s.frost = Math.max(s.frost, .3 * o.c); s.hum = { f: 420, v: .35 * o.c };
          }
          h.up.forEach((u, i) => {
            if (!u) return; const p = h.pts[TIPS[i]]; s.q(Q.GLOW, p.x, p.y, h.size * .35, h.size * .35, 0, ICE, .8, .8); s.light(p.x, p.y, .25, ICE, .45); s.wantDim = Math.max(s.wantDim, .32);
            if (rnd() < 24 * dt) s.spawn({ type: Q.FLAME, x: p.x, y: p.y, vx: rnd(-.1, .1), vy: rnd(-.02, .12), life: rnd(.7, 1.3), size: h.size * rnd(.15, .32), col: ICE, grow: 1.4, a: .26 });
            if (rnd() < 14 * dt) s.spawn({ type: Q.SHARD, x: p.x, y: p.y, vx: rnd(-.12, .12), vy: rnd(0, .1), rot: rnd(6), spin: rnd(-3, 3), life: rnd(.7, 1.5), size: rnd(.004, .009), ratio: 1.7, col: ICE, grav: .25 });
          });
        }
      }
    };
  },
  demo(t, A) { t %= 4.8; const f = ease((t - 1.1) * 5) * (1 - ease((t - 3) * 9)); return [fakeHand({ x: A * .5, y: .64, s: .2, rot: -.06, curl: [f, f, f, f, f], spread: 1.3 })]; }
};

const beam = {
  id: 'isin', name: 'Işın Topu', tip: 'Yumrukta yükle, açınca ışın', tint: '#19e0d0',
  steps: ['Yumruk sık: enerji yüklenir', 'Elini aç: parmaklarının yönüne ışın çıkar', 'İki eli yaklaştır: ortadaki top iki kat hızlı dolar'],
  bg: [[.08, .22, .22], [.012, .045, .05]],
  create() {
    const TEAL = [.1, .95, .85], st = new PerHand(() => ({ c: 0, fire: 0, len: 0 })); let pair = 0;
    return {
      update(s, hands, dt) {
        st.sweep(hands);
        const close = hands.length > 1 && dist(hands[0].palm, hands[1].palm) < (hands[0].size + hands[1].size) * 1.7;
        pair = toward(pair, close ? 1 : 0, close ? .9 : 3, dt);
        if (pair > .02) { const c = mid(hands[0]?.palm || { x: .5, y: .5 }, hands[1]?.palm || hands[0]?.palm || { x: .5, y: .5 }), r = (hands[0]?.size || .1) * (.15 + .5 * pair); drawOrb(s, c.x, c.y, r, TEAL, pair); s.absorb(c.x, c.y, r * 2.5, TEAL, 120 * pair, dt); for (const h of hands) if (rnd() < .6) s.bolt(c, h.palm, .01, TEAL, .7); s.hum = { f: 110 + 200 * pair, v: pair }; }
        for (const h of hands) {
          const o = st.get(h), dx = Math.cos(h.angle), dy = Math.sin(h.angle), at = { x: h.palm.x + dx * h.size * .75, y: h.palm.y + dy * h.size * .75 };
          if (h.fist) { o.c = Math.min(1, o.c + dt * (close ? 1.6 : .8)); o.fire = 0; }
          if (h.justOpened && o.c > .25) { o.fire = .8 + 1.4 * o.c; o.pow = o.c; o.len = 0; o.c = 0; s.flash = .4; s.flashCol = [.8, 1, .97]; s.shake = .02; s.play('beam', o.pow); s.fading.push({ type: Q.RING, ...at, t: 0, life: .45, from: .02, to: .3, col: TEAL, p: .5, rot: 2 }); }
          if (!h.fist && !o.fire) o.c = Math.max(0, o.c - dt * 2);
          if (o.c > .02) { const r = h.size * (.18 + .42 * o.c); drawOrb(s, at.x, at.y, r, TEAL, o.c); s.absorb(at.x, at.y, r * 3, TEAL, 110 * o.c, dt); s.hum = { f: 110 + 240 * o.c, v: o.c }; s.shake = Math.max(s.shake, .003 * o.c); if (rnd() < o.c * .5) { const a = rnd(6.28); s.bolt(at, { x: at.x + Math.cos(a) * r * 2.5, y: at.y + Math.sin(a) * r * 2.5 }, .008, TEAL, .8, .25, 3); } }
          if (o.fire > 0) {
            o.fire -= dt; if (!h.open && h.count < 3) o.fire = Math.min(o.fire, .12);
            o.len = Math.min(1.5, o.len + dt * 5); const k = clamp(o.fire * 5), w = h.size * (.45 + .5 * o.pow) * k * (1 + .07 * Math.sin(s.time * 60)), e = { x: at.x + dx * o.len, y: at.y + dy * o.len };
            s.line(at, e, w, TEAL, 1, Q.BEAM, o.len / 2 / w); s.q(Q.GLOW, at.x, at.y, w * 3.2, w * 3.2, 0, TEAL, k, 1); s.q(Q.FLARE, at.x, at.y, w * 4, w * 4, 0, TEAL, k * .8);
            for (let i = 0; i < 5; i++) { const u = rnd() * o.len, n = rnd(-1, 1) * w; s.spawn({ x: at.x + dx * u - dy * n, y: at.y + dy * u + dx * n, vx: dx * 1.8 - dy * n * 4, vy: dy * 1.8 + dx * n * 4, life: .35, size: .004, col: TEAL }); }
            for (let i = 1; i < 4; i++) s.light(at.x + dx * i * .22, at.y + dy * i * .22, .5, TEAL, k * 1.3); s.wantDim = .66; s.shake = Math.max(s.shake, .009 * k); s.hum = { f: 80, v: 1, buzz: 1 };
          }
        }
      }
    };
  },
  demo(t, A) { t %= 4.6; const op = ease((t - 2) * 10) * (1 - ease((t - 4.1) * 4)), f = 1 - op; return [fakeHand({ x: A * .3, y: .74, s: .18, rot: .42, curl: [f, f, f, f, f], spread: .7 })]; }
};

const hole = {
  id: 'karadelik', name: 'Kara Delik', tip: 'Yumruk çeker, açınca dağılır', tint: '#ff7b3d',
  steps: ['Yumruk sık: avucunun üstünde kara delik açılır', 'Tuttukça büyür ve görüntüyü büker', 'Elini aç: çöker ve her şeyi geri püskürtür'],
  bg: [[.24, .19, .2], [.04, .03, .035]],
  create() {
    const HOT = [1, .5, .16], o = { x: 0, y: 0, c: 0, size: .15 };
    return {
      update(s, hands, dt) {
        const h = hands.find(h => h.fist) || hands[0];
        if (h) { const at = { x: h.palm.x + Math.cos(h.angle) * h.size * 1.25, y: h.palm.y + Math.sin(h.angle) * h.size * 1.25 }; if (o.c < .02) Object.assign(o, at); follow(o, at, dt, 12); o.size = h.size; }
        if (h && h.justOpened && o.c > .25) { const p = o.c; o.c = 0; s.explode(o.x, o.y, HOT, .8 + .7 * p); s.fading.push({ well: -1.4, x: o.x, y: o.y, t: 0, life: .7, from: .1, to: .9 }); }
        o.c = toward(o.c, h && h.fist ? 1 : 0, h && h.fist ? .55 : 1.6, dt); if (o.c < .01) return;
        const r = o.size * (.3 + 1 * ease(o.c));
        s.well(o.x, o.y, r * 2.4, 1.15 * o.c); s.wantDim = .5 * o.c + .1; s.light(o.x, o.y, .5, HOT, .9 * o.c); s.hum = { f: 42, v: o.c }; s.shake = Math.max(s.shake, .003 * o.c);
        for (let k = 150 * o.c * dt + rnd(); k >= 1; k--) { const a = rnd(6.28), d = r * rnd(1.5, 3.2), v = rnd(.7, 1.1); s.spawn({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 1.9 - Math.sin(a) * v * d * 2.4, vy: -Math.sin(a) * d * 1.9 + Math.cos(a) * v * d * 2.4, life: .5, size: .0028, col: rnd() < .5 ? HOT : [.7, .75, 1], drag: .2, stretch: .045 }); }
        s.q(Q.HOLE, o.x, o.y, r * 1.7, r * 1.7, 0, HOT, clamp(o.c * 2), 0, .2);
      }
    };
  },
  demo(t, A) { t %= 5; const f = 1 - ease((t - 3.5) * 9); return [fakeHand({ x: A * .5, y: .8, s: .18, rot: .04 * Math.sin(t * 2), curl: [f, f, f, f, f] })]; }
};

const neon = {
  id: 'neon', name: 'Neon Çizim', tip: 'Parmağınla havaya çiz', tint: '#9dff3a',
  steps: ['Sadece işaret parmağın açıkken çizer', 'İki parmak: çizmeyi bırakır, renk değişir', 'Avucunu aç: çizim kıvılcım olup dağılır'],
  bg: [[.15, .2, .12], [.025, .035, .02]],
  create() {
    const cols = [LIME, PINK, CYAN, GOLD], st = new PerHand(() => ({ cur: null, two: false })); let strokes = [], ci = 0;
    return {
      update(s, hands, dt) {
        st.sweep(hands);
        for (const h of hands) {
          const o = st.get(h), p = h.pts[8], draw = h.up[1] && !h.up[2] && !h.up[3] && !h.up[4], two = h.up[1] && h.up[2] && !h.up[3];
          if (two && !o.two) { ci = (ci + 1) % cols.length; s.play('chime'); } o.two = two;
          if (draw) {
            if (!o.cur) { o.cur = { col: cols[ci], pts: [{ x: p.x, y: p.y }] }; strokes.push(o.cur); }
            const L = o.cur.pts, q = L[L.length - 1]; if (dist(p, q) > .008) L.push({ x: p.x, y: p.y });
            s.spawn({ x: p.x, y: p.y, vx: rnd(-.3, .3), vy: rnd(-.3, .3), life: .4, size: .003, col: cols[ci], grav: .8 }); s.hum = { f: 330, v: .3 };
          } else o.cur = null;
          if (h.up[1]) { s.q(Q.GLOW, p.x, p.y, h.size * .5, h.size * .5, 0, cols[ci], .9, 1); s.light(p.x, p.y, .3, cols[ci], .7); }
          if (h.open && strokes.length) { for (const k of strokes) for (const a of k.pts) for (let i = 0; i < 2; i++) s.spawn({ x: a.x, y: a.y, vx: rnd(-.5, .5), vy: rnd(-.7, .2), life: rnd(.5, 1.2), size: rnd(.002, .005), col: k.col, grav: .9, drag: 1.4 }); strokes = []; s.flash = .25; s.flashCol = [1, 1, 1]; s.play('ice'); }
        }
        let total = strokes.reduce((a, k) => a + k.pts.length, 0); while (total > 850 && strokes[0]) { strokes[0].pts.shift(); total--; if (!strokes[0].pts.length) strokes.shift(); }
        if (strokes.length) s.wantDim = .45;
        for (const k of strokes) for (let i = 1; i < k.pts.length; i++) { const a = k.pts[i - 1], b = k.pts[i], L = dist(a, b) / 2; s.q(Q.CAPSULE, (a.x + b.x) / 2, (a.y + b.y) / 2, L + .0042, .0042, Math.atan2(b.y - a.y, b.x - a.x), k.col.map(c => .65 + c * .4), 1, (L + .0042) / .0042); if (i % 2) s.q(Q.GLOW, a.x, a.y, .05, .05, 0, k.col, .4 + .06 * Math.sin(s.time * 20 + i * .3)); }
      }
    };
  },
  demo(t, A) { t %= 6; const u = Math.min(t, 4) / 4 * 6.283, op = ease((t - 4.6) * 7), px = A * .5 + Math.sin(u) * A * .27, py = .3 - Math.cos(u * 2) * .09 - Math.cos(u) * .06, s = .17; return [fakeHand({ x: px + s * .42, y: py + s * 1.35, s, curl: [1 - op, 0, 1 - op, 1 - op, 1 - op] })]; }
};

const hearts = {
  id: 'kalp', name: 'Kalp Yağmuru', tip: 'Baş ve işaret parmağını birleştir', tint: '#ff3d77',
  steps: ['Baş ve işaret parmağını birleştir: kalpler çıkar', 'İki elinle kalp yap: dev kalp atar', 'Elini aç: biriken kalp patlar'],
  bg: [[.29, .13, .17], [.065, .02, .035]],
  create() {
    const st = new PerHand(() => ({ c: 0, k: 0 })), big = { c: 0, x: 0, y: 0 };
    const pop = (s, x, y, v, size) => s.spawn({ type: Q.HEART, x, y, vx: rnd(-.5, .5) * v, vy: -rnd(.3, 1) * v, rot: rnd(-.5, .5), spin: rnd(-.8, .8), life: rnd(.9, 1.8), size: size * rnd(.6, 1.3), col: [1, rnd(.08, .35), rnd(.25, .55)], drag: 1.1, grav: -.12, grow: .4 });
    return {
      update(s, hands, dt) {
        st.sweep(hands); let both = false;
        if (hands.length > 1) { const [a, b] = hands, z = (a.size + b.size) / 2; both = dist(a.pts[8], b.pts[8]) < z * .7 && dist(a.pts[4], b.pts[4]) < z * .9; if (both) { const c = mid(mid(a.pts[8], b.pts[8]), mid(a.pts[4], b.pts[4])); if (big.c < .02) Object.assign(big, c); follow(big, c, dt); } }
        big.c = toward(big.c, both ? 1 : 0, both ? 1.4 : 3, dt);
        if (big.c > .01) { const beat = 1 + .13 * Math.max(0, Math.sin(s.time * 9)) ** 3, r = .17 * ease(big.c) * beat; s.q(Q.GLOW, big.x, big.y, r * 2.4, r * 2.4, 0, PINK, .9); s.q(Q.HEART, big.x, big.y, r, r, 0, PINK, 1); s.light(big.x, big.y, .6, PINK, 1.4 * big.c); s.wantDim = .4; if (rnd() < .5) pop(s, big.x + rnd(-.1, .1), big.y, .9, .02); s.hum = { f: 65, v: .5 * big.c }; }
        else for (const h of hands) {
          const o = st.get(h), p = mid(h.pts[4], h.pts[8]);
          if (h.pinch) { if (o.c < .02) s.play('chime'); o.c = Math.min(1, o.c + dt * .8); }
          if (o.c > .02) {
            const r = h.size * (.2 + .5 * o.c), y = p.y - h.size * .1 - r * .8;
            s.q(Q.GLOW, p.x, y, r * 2.6, r * 2.6, 0, PINK, .7 * o.c); s.q(Q.HEART, p.x, y, r, r, Math.sin(s.time * 3) * .12, PINK, clamp(o.c * 3)); s.light(p.x, y, .5, PINK, o.c); s.wantDim = .3;
            o.k += dt * 9; while (o.k > 1) { o.k--; pop(s, p.x + rnd(-.03, .03), y, .55, .02); }
            if (!h.pinch) { if (h.open && o.c > .3) { for (let i = 0; i < 45; i++) { const a = rnd(6.28), v = rnd(.2, 1.2); s.spawn({ type: Q.HEART, x: p.x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rnd(-.6, .6), spin: rnd(-2, 2), life: rnd(.8, 1.7), size: rnd(.012, .036), col: [1, rnd(.08, .35), rnd(.25, .6)], drag: 1.6, grav: .35 }); } s.explode(p.x, y, PINK, .55, 'chime'); o.c = 0; } else o.c = Math.max(0, o.c - dt * 2); }
          }
        }
      }
    };
  },
  demo(t, A) {
    t %= 4.4; const k = ease((t - .3) * 5) * (1 - ease((t - 3) * 9)), P = fakeHand({ x: A * .5, y: .7, s: .2, rot: -.05, curl: [0, 0, 0, 0, 0] });
    const to = { x: P[5].x - .035, y: P[5].y - .085 }; [[4, 1], [3, .55], [8, 1], [7, .6], [6, .15]].forEach(([i, w]) => { P[i].x = lerp(P[i].x, to.x - (i < 5 ? .012 : 0) - (i === 7 ? -.03 : 0), k * w); P[i].y = lerp(P[i].y, to.y - (i === 7 ? .03 : 0), k * w); });
    return [P];
  }
};

const EFFECTS = [tripleSpell, vortex, lightning, fire, seal, ice, beam, hole, neon, hearts];

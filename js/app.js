// Ekranlar: kutular -> kamera -> kayıt
'use strict';
{
  const $ = id => document.getElementById(id);
  const home = $('home'), stage = $('stage'), view = $('view'), cam = $('cam'), grid = $('grid'), strip = $('strip'), status = $('status'), steps = $('steps');
  const sound = new Sound(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let gl = null;
  try { gl = new Renderer(view); } catch (e) { console.error(e); }

  // ---- Kutular ----
  const boxes = EFFECTS.map((fx, i) => {
    const b = document.createElement('button'), c = document.createElement('canvas'); b.className = 'box'; c.width = 240; c.height = 320;
    const s = document.createElement('span'), n = document.createElement('b'), t = document.createElement('small'); n.textContent = fx.name; t.textContent = fx.tip; s.append(n, t);
    b.append(c, s); b.onclick = () => { location.hash = fx.id; open(i); }; grid.append(b);
    const m = document.createElement('button'), mc = document.createElement('canvas'); mc.width = 87; mc.height = 111; m.append(mc); m.setAttribute('aria-label', fx.name); m.onclick = () => { history.replaceState(null, '', '#' + fx.id); choose(i); }; strip.append(m);
    return { b, c: c.getContext('2d'), m, mc: mc.getContext('2d'), seen: true, t: 0, run: null };
  });
  const io = new IntersectionObserver(es => es.forEach(e => { boxes.find(b => b.b === e.target).seen = e.isIntersecting; }));
  boxes.forEach(b => io.observe(b.b));

  function rig(fx) { const scene = new Scene(fx, { maxParticles: 260 }); scene.bgA = fx.bg[0]; scene.bgB = fx.bg[1]; return { scene, book: new HandBook(), t: 0 }; }
  // Yapay elle bir adım ilerletir, silüeti büyünün altına yerleştirir
  function fakeStep(r, fx, dt, aspect) {
    r.t += dt; const pts = fx.demo(r.t, aspect); r.book.detect(pts, dt); const hands = r.book.step(dt);
    r.scene.step(hands, dt, aspect);
    const spell = r.scene.buf.slice(0, r.scene.n * FLOATS), n = r.scene.n; r.scene.n = 0;
    hands.forEach(h => drawFakeHand(r.scene, h.pts));
    const k = Math.min(n, MAX_QUADS - r.scene.n); r.scene.buf.set(spell.subarray(0, k * FLOATS), r.scene.n * FLOATS); r.scene.n += k;
  }
  let turn = 0;
  function preview(i, dt) {
    const b = boxes[i], fx = EFFECTS[i]; b.run ||= rig(fx);
    const n = Math.max(1, Math.ceil(dt / .034)); for (let k = 0; k < n; k++) fakeStep(b.run, fx, dt / n, .75);
    gl.resize(240, 320); gl.draw(b.run.scene, null); b.c.drawImage(view, 0, 0); if (!b.t) b.mc.drawImage(view, 0, 0, 87, 111); b.t = performance.now();
  }
  if (gl) EFFECTS.forEach((_, i) => preview(i, [3.3, 2.4, 1.25, 2.3, 2.8, 2.6, 2.8, 2.9, 3.9, 2.6][i])); // ilk kare: her efektin en dolu anı

  // ---- Kamera ekranı ----
  let cur = -1, live = null, stream = null, facing = 'user', tracker = null, ready = false, fake = true, session = 0, hideSteps = 0, wake = null;

  function say(text, action, fn) {
    status.replaceChildren(); if (!text) return;
    const s = document.createElement('span'); s.textContent = text; status.append(s);
    if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = fn; status.append(b); }
  }
  function showSteps(ms = 7000) { steps.classList.add('on'); clearTimeout(hideSteps); hideSteps = setTimeout(() => steps.classList.remove('on'), ms); }
  function choose(i) {
    cur = i; const fx = EFFECTS[i]; $('title').textContent = fx.name;
    const scene = new Scene(fx, { sound, maxParticles: 800 }); scene.bgA = fx.bg[0]; scene.bgB = fx.bg[1];
    live = { scene, book: new HandBook(), t: 0 };
    steps.replaceChildren(...fx.steps.map(s => { const li = document.createElement('li'); li.textContent = s; return li; })); showSteps();
    boxes.forEach((b, k) => b.m.setAttribute('aria-current', k === i)); boxes[i].m.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }
  function open(i) {
    sound.start(); stage.hidden = false; home.inert = true; document.body.style.overflow = 'hidden'; choose(i);
    if (!gl) { say('Bu tarayıcıda WebGL2 kapalı, efektler çizilemiyor. Güncel Chrome ya da Safari dene.'); return; }
    startCamera(); navigator.wakeLock?.request('screen').then(w => { wake = w; }, () => {});
  }
  function close() {
    if (recorder) stopRec(); session++; stopCamera(); stage.hidden = true; home.inert = false; document.body.style.overflow = ''; sound.hum(null); cur = -1; wake?.release().catch(() => {}); wake = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }
  function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; cam.srcObject = null; fake = true; }

  async function startCamera() {
    const my = ++session; stopCamera(); say('Kamera açılıyor');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NoApi' });
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
      if (my !== session) { got.getTracks().forEach(t => t.stop()); return; }
      stream = got; cam.srcObject = got; await cam.play();
    } catch (e) {
      if (my !== session) return;
      const why = { NotAllowedError: 'Kamera izni yok. Claude uygulamasının içinde kamera açılmaz: sayfayı Chrome ya da Safari’de aç ve izin ver.', NotFoundError: 'Bu cihazda kamera bulunamadı.', NotReadableError: 'Kamerayı başka bir uygulama kullanıyor.', NoApi: 'Kamera için sayfa https ile açılmalı.' }[e.name] || 'Kamera açılamadı.';
      say(why + ' Şimdilik yapay elle gösteriyorum.', 'Tekrar dene', startCamera); return;
    }
    fake = false; live.book = new HandBook();
    try {
      if (!ready) { say('El takibi yükleniyor, ilk açılışta biraz sürer'); loading ||= (async () => { tracker = new Tracker(); await tracker.load(); ready = true; })(); await loading; }
    } catch (e) { console.error(e); loading = null; if (my === session) say('El takibi yüklenemedi, internetini kontrol et.', 'Tekrar dene', startCamera); return; }
    if (my === session) { say('Elini kameraya göster'); watch(my); }
  }
  let loading = null;

  // Tespit döngüsü çizimden bağımsız: kamera yavaşlasa da efekt akıcı kalır
  async function watch(my) {
    let prev = performance.now(), greeted = false, fails = 0, lastFrame = -1;
    while (my === session && stream) {
      await new Promise(r => requestAnimationFrame(r));
      if (my !== session || document.hidden || cam.readyState < 2 || cam.currentTime === lastFrame) continue;
      lastFrame = cam.currentTime;
      try {
        const list = await tracker.detect(cam, cam.videoWidth, cam.videoHeight), now = performance.now(); if (my !== session) return;
        live.book.detect(list.map(toScreen), (now - prev) / 1000); prev = now; fails = 0;
        if (list.length && !greeted) { greeted = true; say(''); }
      } catch (e) { console.error(e); if (++fails > 10) { say('El takibi durdu.', 'Yeniden başlat', startCamera); return; } }
    }
  }
  function toScreen(pts) {
    const A = view.width / view.height, T = cam.videoWidth / cam.videoHeight, mirror = facing === 'user';
    return pts.map(p => { let u = p.x - .5, v = p.y - .5; if (T > A) u *= T / A; else v *= A / T; return { x: ((mirror ? -u : u) + .5) * A, y: v + .5 }; });
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!gl || document.hidden) return;
    if (cur < 0) { // ana ekran: her karede bir iki kutu tazelenir
      if (calm) return;
      for (let k = 0, done = 0; k < boxes.length && done < 2; k++) { turn = (turn + 1) % boxes.length; if (boxes[turn].seen) { preview(turn, Math.min(.12, (now - boxes[turn].t) / 1000 || .03)); done++; } }
      return;
    }
    const r = Math.min(devicePixelRatio || 1, 2), h = Math.min(1280, stage.clientHeight * r), w = h * stage.clientWidth / stage.clientHeight;
    if (!recorder) gl.resize(Math.round(w / 2) * 2, Math.round(h / 2) * 2);
    const A = view.width / view.height;
    if (fake) { fakeStep(live, EFFECTS[cur], dt, A); gl.draw(live.scene, null); }
    else { live.scene.step(live.book.step(dt), dt, A); gl.draw(live.scene, cam.readyState >= 2 ? { el: cam, w: cam.videoWidth, h: cam.videoHeight, mirror: facing === 'user' } : null); }
    if (recorder) $('clock').textContent = clock((now - recStart) / 1000);
  }
  requestAnimationFrame(frame);

  // ---- Kayıt ----
  let recorder = null, recStart = 0, clip = null, dl = null, url = '';
  window.claude?.use?.('downloads').then(d => { dl = d; }, () => {});
  const clock = s => `${s / 60 | 0}:${String(s % 60 | 0).padStart(2, '0')}`;
  function startRec() {
    if (!window.MediaRecorder || !view.captureStream) { say('Bu tarayıcı video kaydını desteklemiyor.'); return; }
    const s = view.captureStream(30); if (sound.rec) s.addTrack(sound.rec.stream.getAudioTracks()[0]);
    const mime = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const chunks = []; let r;
    try { r = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: 8e6 }); } catch { say('Kayıt başlatılamadı.'); return; }
    r.ondataavailable = e => e.data.size && chunks.push(e.data);
    r.onstop = () => { const type = (r.mimeType || mime || 'video/webm').split(';')[0]; clip = new File(chunks, `akim-fx-${EFFECTS[recIdx].id}.${type.includes('mp4') ? 'mp4' : 'webm'}`, { type }); showClip(); };
    const recIdx = cur; r.start(500); recorder = r; recStart = performance.now(); $('rec').classList.add('on'); $('rec').setAttribute('aria-label', 'Kaydı bitir'); steps.classList.remove('on');
  }
  function stopRec() { const r = recorder; recorder = null; if (r.state !== 'inactive') r.stop(); $('rec').classList.remove('on'); $('rec').setAttribute('aria-label', 'Video kaydet'); $('clock').textContent = 'Kayıt'; }
  function showClip() {
    URL.revokeObjectURL(url); url = URL.createObjectURL(clip); $('play').src = url; $('savemsg').textContent = '';
    $('share').hidden = !(navigator.canShare && navigator.canShare({ files: [clip] })); $('result').showModal(); $('play').play().catch(() => {});
  }
  $('rec').onclick = () => recorder ? stopRec() : startRec();
  $('save').onclick = async () => {
    try { if (dl) await dl.save({ filename: clip.name, data: clip }); else { const a = document.createElement('a'); a.href = url; a.download = clip.name; document.body.append(a); a.click(); a.remove(); } $('savemsg').textContent = 'İndirme başlatıldı.'; }
    catch { $('savemsg').textContent = 'Kaydedilmedi. Tekrar deneyebilirsin.'; }
  };
  $('share').onclick = () => navigator.share({ files: [clip], title: 'Akım FX' }).catch(e => { if (e.name !== 'AbortError') $('savemsg').textContent = 'Paylaşım açılmadı, Kaydet ile indir.'; });
  $('drop').onclick = () => $('result').close();
  $('result').onclose = () => { $('play').pause(); $('play').removeAttribute('src'); };

  $('close').onclick = close; $('help').onclick = () => steps.classList.contains('on') ? steps.classList.remove('on') : showSteps(12000);
  $('sound').onclick = e => e.currentTarget.setAttribute('aria-pressed', sound.toggle());
  $('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; startCamera(); };
  addEventListener('hashchange', () => { if (!location.hash && cur >= 0) close(); });
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  document.addEventListener('visibilitychange', () => { if (cur < 0 || !gl) return; if (document.hidden) { if (recorder) stopRec(); session++; stopCamera(); sound.hum(null); } else startCamera(); });
}

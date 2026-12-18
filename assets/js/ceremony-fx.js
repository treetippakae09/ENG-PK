/**
 * PK Christmas 2026 — ceremony-fx.js
 * เสียงและเอฟเฟกต์ของเวทีประกาศรางวัล
 * - เสียงสังเคราะห์ด้วย Web Audio API ทั้งหมด (Drum roll, Crash, Fanfare, Chime, Applause)
 *   ไม่ใช้ไฟล์เสียงภายนอก จึงไม่มีปัญหาลิขสิทธิ์ และทำงานได้แม้ออฟไลน์
 * - เสียงเริ่มได้หลังผู้ใช้กดปุ่ม (ตามข้อกำหนดเบราว์เซอร์)
 * - Confetti วาดบน <canvas> หยุดเองเมื่อจบ
 */
window.PKCeremonyFX = (function () {
  let ctx = null, master = null, noiseBuf = null;
  let enabled = true;

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      newMaster();
      return true;
    } catch (e) { return false; }
  }
  function newMaster() {
    if (master) { try { master.disconnect(); } catch (e) { /* ignore */ } }
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  const ready = () => enabled && ctx && master;
  /** หยุดเสียงที่กำลังเล่นทั้งหมดทันที */
  function stop() { if (ctx) newMaster(); }

  function noise(start, dur, { type = 'bandpass', freq = 1800, q = 0.8, gain = 0.5, attack = 0.002, release } = {}) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + (release || dur));
    src.connect(f); f.connect(g); g.connect(master);
    src.start(start, Math.random()); src.stop(start + (release || dur) + 0.05);
  }
  function tone(start, dur, freq, { type = 'sawtooth', gain = 0.12, cutoff = 2400 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain, start + 0.03);
    g.gain.setValueAtTime(gain, start + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(f); f.connect(g); g.connect(master);
    o.start(start); o.stop(start + dur + 0.05);
  }

  /** กลองรัว (snare roll) ดังขึ้นเรื่อย ๆ */
  function drumroll(seconds) {
    if (!ready()) return;
    const t0 = ctx.currentTime + 0.02;
    const n = Math.floor(seconds / 0.034);
    for (let i = 0; i < n; i++) {
      const p = i / n;
      noise(t0 + i * 0.034 + (Math.random() - 0.5) * 0.006, 0.07, { freq: 1900 + Math.random() * 400, q: 0.7, gain: 0.08 + 0.32 * p * p, release: 0.07 });
      if (i % 2 === 0) tone(t0 + i * 0.034, 0.05, 180, { type: 'triangle', gain: 0.05 + 0.08 * p, cutoff: 600 });
    }
  }
  function crash() {
    if (!ready()) return;
    const t = ctx.currentTime + 0.01;
    noise(t, 2.2, { type: 'highpass', freq: 5000, q: 0.3, gain: 0.45, release: 2.2 });
    tone(t, 0.25, 70, { type: 'sine', gain: 0.5, cutoff: 300 });
  }
  /** แตรฉลองแบบ brass (ชนะเลิศ/รองชนะเลิศ) */
  function fanfare(level) {
    if (!ready()) return;
    const t = ctx.currentTime + 0.05;
    const C = [523.25, 659.25, 783.99, 1046.5];
    const seq = level === 1 ? [[0, 0.14], [0, 0.14], [0, 0.14], [1, 0.5], [2, 0.18], [3, 1.2]] : [[0, 0.16], [1, 0.16], [2, 0.6]];
    let at = t;
    seq.forEach(([i, d]) => {
      tone(at, d, C[i], { gain: 0.11 }); tone(at, d, C[i] / 2, { gain: 0.07, cutoff: 1200 });
      if (d > 0.4) { tone(at, d, C[Math.max(0, i - 2)] * 1.0, { type: 'triangle', gain: 0.06 }); }
      at += d * 0.92;
    });
  }
  /** ระฆังวิบวับ (ชมเชย/รางวัลพิเศษ) */
  function chime() {
    if (!ready()) return;
    const t = ctx.currentTime + 0.02;
    [1318.5, 1568, 1975.5, 2637].forEach((f, i) => tone(t + i * 0.09, 1.1, f, { type: 'sine', gain: 0.07, cutoff: 8000 }));
  }
  /** เสียงปรบมือ */
  function applause(seconds) {
    if (!ready()) return;
    const t0 = ctx.currentTime + 0.05;
    const n = Math.floor(seconds * 70);
    for (let i = 0; i < n; i++) {
      const at = t0 + Math.random() * seconds;
      const env = Math.min(1, (at - t0) / 0.4) * Math.min(1, (t0 + seconds - at) / 1.2);
      noise(at, 0.03, { freq: 1200 + Math.random() * 2500, q: 1.2, gain: 0.05 + 0.12 * env * Math.random(), release: 0.03 + Math.random() * 0.03 });
    }
  }

  /** เสียงตามประเภทรางวัล */
  function celebrate(group) {
    if (!ready()) return;
    crash();
    if (group === '1') { fanfare(1); applause(4.5); }
    else if (group === '2' || group === '3') { fanfare(2); applause(3); }
    else { chime(); applause(2.2); }
  }

  /* ---------------- Confetti ---------------- */
  let raf = null;
  function confetti(canvas, opts) {
    if (!canvas) return;
    cancelAnimationFrame(raf);
    const ctx2 = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    ctx2.scale(dpr, dpr);
    const W = rect.width, H = rect.height;
    const colors = (opts && opts.colors) || ['#D4AF37', '#F5D28C', '#FFFFFF', '#C41E3A', '#2F8F5B', '#FFE3B0'];
    const count = (opts && opts.count) || 220;
    const parts = Array.from({ length: count }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return { x: fromLeft ? W * 0.18 : W * 0.82, y: H * 0.95, vx: (fromLeft ? 1 : -1) * (2 + Math.random() * 7) * W / 1200, vy: -(9 + Math.random() * 9) * H / 700,
        w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3, c: colors[i % colors.length], life: 0 };
    });
    const g = 0.22 * H / 700;
    const start = performance.now();
    const step = (now) => {
      ctx2.clearRect(0, 0, W, H);
      let alive = 0;
      parts.forEach((p) => {
        p.vy += g; p.vx *= 0.992; p.x += p.vx + Math.sin((now - start) / 300 + p.r) * 0.4; p.y += p.vy; p.r += p.vr;
        if (p.y < H + 20) alive++;
        ctx2.save(); ctx2.translate(p.x, p.y); ctx2.rotate(p.r); ctx2.fillStyle = p.c; ctx2.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx2.restore();
      });
      if (alive && now - start < 6500) raf = requestAnimationFrame(step);
      else ctx2.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(step);
  }
  function clearConfetti(canvas) { cancelAnimationFrame(raf); if (canvas) canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); }

  /* ---------------- Fireworks (การประกวดชุด) ---------------- */
  let fwRaf = null, fwTimers = [];
  function fireworks(canvas, opts) {
    if (!canvas) return;
    stopFireworks(canvas);
    const ctx2 = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = rect.width * dpr; canvas.height = rect.height * dpr;
    ctx2.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = rect.width, H = rect.height;
    const palette = (opts && opts.colors) || ['#FFD86B', '#FFF3C4', '#FF6B81', '#FFFFFF', '#7FE3B0', '#F5D28C', '#FFB347'];
    const bursts = (opts && opts.bursts) || 9;
    const duration = (opts && opts.duration) || 6000;
    const sparks = [];
    const burst = (x, y, color) => {
      const n = 55 + Math.floor(Math.random() * 30);
      const speed = (2.2 + Math.random() * 2.4) * W / 1200;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.08;
        const v = speed * (0.55 + Math.random() * 0.6);
        sparks.push({ x, y, vx: Math.cos(a) * v * 3, vy: Math.sin(a) * v * 3, life: 1, decay: 0.008 + Math.random() * 0.012,
          c: Math.random() < 0.25 ? '#FFFFFF' : color, size: (1.4 + Math.random() * 1.8) * W / 1200 });
      }
    };
    for (let b = 0; b < bursts; b++) {
      fwTimers.push(setTimeout(() => {
        const left = b % 2 === 0;   // ยิงพลุสองฝั่งเวที เว้นกลางให้ตัวหนังสือเด่น
        burst(W * (left ? 0.1 + Math.random() * 0.25 : 0.65 + Math.random() * 0.25), H * (0.12 + Math.random() * 0.4), palette[b % palette.length]);
      }, b === 0 ? 0 : 250 + b * (duration * 0.7 / bursts) * (0.6 + Math.random() * 0.8)));
    }
    const start = performance.now();
    const g = 0.035 * H / 700;
    const step = (now) => {
      ctx2.globalCompositeOperation = 'destination-out';
      ctx2.fillStyle = 'rgba(0,0,0,0.3)';            // หางประกายไฟจางลงทีละน้อย
      ctx2.fillRect(0, 0, W, H);
      ctx2.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.vx *= 0.985; p.vy = p.vy * 0.985 + g; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        ctx2.globalAlpha = Math.max(0, p.life) * 0.85;
        ctx2.fillStyle = p.c;
        ctx2.beginPath(); ctx2.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx2.fill();
      }
      ctx2.globalAlpha = 1;
      if (now - start < duration + 2500 || sparks.length) fwRaf = requestAnimationFrame(step);
      else { ctx2.globalCompositeOperation = 'source-over'; ctx2.clearRect(0, 0, W, H); }
    };
    fwRaf = requestAnimationFrame(step);
  }
  function stopFireworks(canvas) {
    cancelAnimationFrame(fwRaf); fwTimers.forEach(clearTimeout); fwTimers = [];
    if (canvas) { const c = canvas.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); }
  }

  return {
    unlock, stop, drumroll, crash, celebrate, confetti, clearConfetti, fireworks, stopFireworks,
    setEnabled(v) { enabled = !!v; if (!v) stop(); },
    get enabled() { return enabled; }
  };
})();

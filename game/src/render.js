// Canvas renderer for Lumen Moth: drawing only, no rules.
// The garden background is painted once to an offscreen canvas; every frame
// draws that, then fireflies, spores, drops, shots, wisps, the moth, the
// particles, the HUD and the active panel. Screens: title, play, paused,
// game over.
import { FIELD, FONT, PALETTE } from './config.js';
import {
  INK_BLUE,
  INK_GOLD,
  INK_PINK,
  INK_RISK,
  INK_TEAL,
  INK_VIOLET,
  INK_WHITE,
  KIND_BRAMBLE,
  KIND_DART,
  KIND_SPLITTER,
  KIND_SPLINTER,
  KIND_THORN,
  POWER_SLOW,
  POWER_SPREAD,
} from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const INK_HEX = {
  [INK_GOLD]: PALETTE.gold,
  [INK_TEAL]: PALETTE.teal,
  [INK_PINK]: PALETTE.wispPink,
  [INK_RISK]: PALETTE.riskOrange,
  [INK_VIOLET]: PALETTE.splitViolet,
  [INK_BLUE]: PALETTE.slowBlue,
  [INK_WHITE]: '#ffffff',
};

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { x: 0, y: 0, scale: 1 };

  // ---- Garden backdrop, painted once -------------------------------------
  const garden = document.createElement('canvas');
  garden.width = FIELD.width;
  garden.height = FIELD.height;
  (function paintGarden() {
    const g = garden.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, '#171233');
    sky.addColorStop(0.55, PALETTE.indigo);
    sky.addColorStop(1, '#0e0b26');
    g.fillStyle = sky;
    g.fillRect(0, 0, FIELD.width, FIELD.height);

    // Soft ground glow in the middle of the garden.
    const glow = g.createRadialGradient(640, 400, 60, 640, 400, 560);
    glow.addColorStop(0, 'rgba(45, 212, 191, 0.10)');
    glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, FIELD.width, FIELD.height);

    // Deterministic speckle field (tiny LCG, same garden every load).
    let s = 20261201;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 900; i += 1) {
      const x = rnd() * FIELD.width;
      const y = FIELD.top + rnd() * (FIELD.bottom - FIELD.top);
      g.fillStyle = rnd() < 0.5 ? 'rgba(45, 212, 191, 0.10)' : 'rgba(242, 201, 76, 0.08)';
      g.beginPath();
      g.arc(x, y, 0.8 + rnd() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
    // Grass tufts: three short strokes each.
    for (let i = 0; i < 130; i += 1) {
      const x = FIELD.left + rnd() * (FIELD.right - FIELD.left);
      const y = FIELD.top + 20 + rnd() * (FIELD.bottom - FIELD.top - 40);
      g.strokeStyle = 'rgba(45, 212, 191, 0.16)';
      g.lineWidth = 1.4;
      for (let b = -1; b <= 1; b += 1) {
        g.beginPath();
        g.moveTo(x + b * 3, y);
        g.lineTo(x + b * 5, y - 7 - rnd() * 5);
        g.stroke();
      }
    }
    // Dew dots that catch the light.
    for (let i = 0; i < 60; i += 1) {
      const x = FIELD.left + rnd() * (FIELD.right - FIELD.left);
      const y = FIELD.top + rnd() * (FIELD.bottom - FIELD.top);
      g.fillStyle = 'rgba(96, 200, 255, 0.20)';
      g.beginPath();
      g.arc(x, y, 1.5 + rnd() * 1.5, 0, Math.PI * 2);
      g.fill();
    }
    // Playfield edge: a thin teal frame so the garden reads at a glance.
    g.strokeStyle = 'rgba(45, 212, 191, 0.28)';
    g.lineWidth = 2;
    g.strokeRect(FIELD.left, FIELD.top, FIELD.right - FIELD.left, FIELD.bottom - FIELD.top);
  })();

  function fit() {
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const s = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.scale = s;
    view.x = (canvas.width - FIELD.width * s) / 2;
    view.y = (canvas.height - FIELD.height * s) / 2;
  }

  function font(size, weight = '700') {
    ctx.font = `${weight} ${size}px ${FONT}`;
  }

  function drawMoonflowers(elapsed) {
    const spots = [
      { x: 92, y: 128, r: 46 },
      { x: 1188, y: 132, r: 40 },
      { x: 96, y: 636, r: 38 },
      { x: 1192, y: 630, r: 44 },
    ];
    for (let i = 0; i < spots.length; i += 1) {
      const f = spots[i];
      const pulse = 0.75 + Math.sin(elapsed * 1.6 + i * 1.7) * 0.25;
      const halo = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, f.r * 1.7);
      halo.addColorStop(0, `rgba(242, 201, 76, ${0.20 * pulse})`);
      halo.addColorStop(1, 'rgba(242, 201, 76, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(f.x - f.r * 1.8, f.y - f.r * 1.8, f.r * 3.6, f.r * 3.6);
      // Five pale petals around a gold heart.
      ctx.fillStyle = '#e8e4ff';
      for (let p = 0; p < 5; p += 1) {
        const a = (Math.PI * 2 * p) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(f.x + Math.cos(a) * f.r * 0.52, f.y + Math.sin(a) * f.r * 0.52, f.r * 0.34, f.r * 0.2, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = PALETTE.gold;
      circle(ctx, f.x, f.y, f.r * 0.26);
      ctx.fillStyle = PALETTE.goldBright;
      circle(ctx, f.x, f.y, f.r * 0.13);
    }
  }

  function drawFireflies(list) {
    for (let i = 0; i < list.length; i += 1) {
      const f = list[i];
      const glow = 0.35 + Math.sin(f.phase * 2.4) * 0.3;
      ctx.fillStyle = f.teal ? `rgba(45, 212, 191, ${glow})` : `rgba(242, 201, 76, ${glow})`;
      circle(ctx, f.x, f.y, f.size);
    }
  }

  function drawPatches(list) {
    for (let i = 0; i < list.length; i += 1) {
      const t = list[i];
      if (!t.on) continue;
      const fade = Math.min(1, (t.life / t.max) * 1.4);
      ctx.fillStyle = `rgba(217, 56, 112, ${0.5 * fade})`;
      // Thorn patch: a spiky star.
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const a = (Math.PI * 2 * k) / 8;
        const r = k % 2 === 0 ? t.radius : t.radius * 0.55;
        const px = t.x + Math.cos(a) * r;
        const py = t.y + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(255, 125, 179, ${0.8 * fade})`;
      circle(ctx, t.x, t.y, 4);
    }
  }

  function drawSpores(list, elapsed) {
    for (let i = 0; i < list.length; i += 1) {
      const s = list[i];
      if (!s.on) continue;
      const bob = Math.sin(s.phase) * 2.5;
      const blink = 0.75 + Math.sin(s.phase * 2.2) * 0.25;
      const halo = ctx.createRadialGradient(s.x, s.y + bob, 1, s.x, s.y + bob, s.radius * 2.6);
      const core = s.risk ? PALETTE.riskOrange : PALETTE.gold;
      halo.addColorStop(0, s.risk ? `rgba(255, 122, 89, ${0.5 * blink})` : `rgba(242, 201, 76, ${0.45 * blink})`);
      halo.addColorStop(1, 'rgba(242, 201, 76, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(s.x - 36, s.y - 36, 72, 72);
      // Four-point star.
      ctx.fillStyle = core;
      ctx.beginPath();
      const r = s.radius * (s.risk ? 1.15 : 1);
      ctx.moveTo(s.x, s.y + bob - r);
      ctx.quadraticCurveTo(s.x, s.y + bob, s.x + r, s.y + bob);
      ctx.quadraticCurveTo(s.x, s.y + bob, s.x, s.y + bob + r);
      ctx.quadraticCurveTo(s.x, s.y + bob, s.x - r, s.y + bob);
      ctx.quadraticCurveTo(s.x, s.y + bob, s.x, s.y + bob - r);
      ctx.fill();
      ctx.fillStyle = '#fffbe8';
      circle(ctx, s.x, s.y + bob, 3.2);
      if (s.risk) {
        ctx.strokeStyle = `rgba(255, 122, 89, ${0.85 * blink})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y + bob, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawDrops(list) {
    for (let i = 0; i < list.length; i += 1) {
      const d = list[i];
      if (!d.on) continue;
      const bob = Math.sin(d.phase) * 3;
      const blink = 0.7 + Math.sin(d.phase * 2.6) * 0.3;
      let col = PALETTE.gold;
      let label = '✿';
      if (d.kind === 2) { col = PALETTE.teal; label = '◉'; }
      else if (d.kind === 3) { col = PALETTE.slowBlue; label = '❄'; }
      const halo = ctx.createRadialGradient(d.x, d.y + bob, 2, d.x, d.y + bob, 34);
      halo.addColorStop(0, col);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35 * blink;
      ctx.fillStyle = halo;
      ctx.fillRect(d.x - 34, d.y - 34, 68, 68);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(15, 11, 38, 0.9)';
      circle(ctx, d.x, d.y + bob, 15);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y + bob, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col;
      font(15);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, d.x, d.y + bob + 0.5);
    }
  }

  function drawShots(list) {
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (!p.on) continue;
      const fade = Math.min(1, p.life / 0.4);
      ctx.strokeStyle = `rgba(255, 244, 184, ${0.9 * fade})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 244, 184, ${fade})`;
      circle(ctx, p.x, p.y, 4.5);
      ctx.fillStyle = `rgba(45, 212, 191, ${0.5 * fade})`;
      circle(ctx, p.x, p.y, 8);
    }
  }

  function drawWisp(w, slowed) {
    const flash = w.flash > 0;
    const body = flash ? '#ffffff' : null;
    if (w.kind === KIND_THORN) {
      // Magenta spiky ball.
      ctx.fillStyle = body || PALETTE.wispPink;
      ctx.beginPath();
      for (let k = 0; k < 10; k += 1) {
        const a = (Math.PI * 2 * k) / 10 + w.phase * 0.4;
        const r = k % 2 === 0 ? w.radius + 5 : w.radius * 0.72;
        const px = w.x + Math.cos(a) * r;
        const py = w.y + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = PALETTE.wispHot;
      circle(ctx, w.x, w.y, w.radius * 0.5);
      ctx.fillStyle = '#2a0a1e';
      circle(ctx, w.x - 4, w.y - 2, 2.4);
      circle(ctx, w.x + 4, w.y - 2, 2.4);
    } else if (w.kind === KIND_DART) {
      // Red needle: telegraphs white-yellow before it lunges.
      const telegraph = w.dartMode === 1;
      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(Math.atan2(w.vy, w.vx) || 0);
      ctx.fillStyle = body || (telegraph ? PALETTE.dartWarn : PALETTE.dartRed);
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      circle(ctx, 4, 0, 2.6);
      ctx.restore();
      if (telegraph) {
        ctx.strokeStyle = 'rgba(255, 209, 102, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius + 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (w.kind === KIND_SPLITTER) {
      // Big violet cracked orb.
      ctx.fillStyle = body || PALETTE.splitViolet;
      circle(ctx, w.x, w.y, w.radius);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      circle(ctx, w.x - 7, w.y - 8, 3);
      circle(ctx, w.x + 8, w.y + 2, 2.4);
      ctx.strokeStyle = 'rgba(20, 8, 40, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w.x - 10, w.y - 12);
      ctx.lineTo(w.x - 2, w.y - 2);
      ctx.lineTo(w.x - 9, w.y + 10);
      ctx.moveTo(w.x + 4, w.y - 14);
      ctx.lineTo(w.x + 12, w.y - 2);
      ctx.lineTo(w.x + 3, w.y + 12);
      ctx.stroke();
      // HP pips: a 2-hit wisp shows two dots.
      ctx.fillStyle = '#fff';
      for (let h = 0; h < w.hp; h += 1) circle(ctx, w.x - 6 + h * 12, w.y + w.radius + 8, 2.6);
    } else if (w.kind === KIND_SPLINTER) {
      ctx.fillStyle = body || PALETTE.splitViolet;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y - w.radius - 3);
      ctx.lineTo(w.x + w.radius, w.y);
      ctx.lineTo(w.x, w.y + w.radius + 3);
      ctx.lineTo(w.x - w.radius, w.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff';
      circle(ctx, w.x, w.y, 2.6);
    } else {
      // Bramble: crimson spiky ring, the armoured one.
      ctx.fillStyle = body || PALETTE.brambleRed;
      ctx.beginPath();
      for (let k = 0; k < 12; k += 1) {
        const a = (Math.PI * 2 * k) / 12 + w.phase * 0.25;
        const r = k % 2 === 0 ? w.radius + 6 : w.radius * 0.7;
        const px = w.x + Math.cos(a) * r;
        const py = w.y + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3d0a1e';
      circle(ctx, w.x, w.y, w.radius * 0.52);
      ctx.fillStyle = PALETTE.wispHot;
      circle(ctx, w.x, w.y, w.radius * 0.28);
      // HP pips.
      ctx.fillStyle = '#fff';
      for (let h = 0; h < w.hp; h += 1) circle(ctx, w.x - 10 + h * 10, w.y + w.radius + 9, 2.4);
    }
    if (slowed) {
      ctx.strokeStyle = 'rgba(96, 200, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawMoth(moth, showReticle) {
    // Wing trail: fading gold ghosts of where the moth has been.
    for (let i = moth.trail.length - 1; i >= 1; i -= 1) {
      const t = moth.trail[i];
      if (!t.on) continue;
      const a = 0.05 + (1 - i / moth.trail.length) * 0.16;
      ctx.fillStyle = `rgba(242, 201, 76, ${a})`;
      circle(ctx, t.x, t.y, 7 - i * 0.25);
    }
    const blink = moth.invulnerable > 0 && Math.floor(moth.invulnerable * 12) % 2 === 0;
    if (blink) return;
    const halo = ctx.createRadialGradient(moth.x, moth.y, 4, moth.x, moth.y, 46);
    halo.addColorStop(0, 'rgba(255, 244, 184, 0.5)');
    halo.addColorStop(1, 'rgba(255, 244, 184, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(moth.x - 46, moth.y - 46, 92, 92);

    ctx.save();
    ctx.translate(moth.x, moth.y);
    ctx.rotate(moth.angle);
    // Wings: two flapping ellipses, teal-edged and pale inside.
    const flap = Math.sin(moth.wing) * 0.5;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.rotate(side * (0.5 + flap * 0.35));
      ctx.fillStyle = 'rgba(45, 212, 191, 0.9)';
      ctx.beginPath();
      ctx.ellipse(side * 2, -10, 16, 8.5, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(245, 243, 255, 0.92)';
      ctx.beginPath();
      ctx.ellipse(side * 2, -10, 11, 5.5, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Body: gold, head forward.
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5b00';
    circle(ctx, 9, -3, 1.8);
    circle(ctx, 9, 3, 1.8);
    // Antennae.
    ctx.strokeStyle = PALETTE.goldBright;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12, -3);
    ctx.quadraticCurveTo(20, -8, 24, -6);
    ctx.moveTo(12, 3);
    ctx.quadraticCurveTo(20, 8, 24, 6);
    ctx.stroke();
    ctx.restore();

    if (moth.shield) {
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(moth.x, moth.y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (showReticle) {
      ctx.strokeStyle = 'rgba(245, 243, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(moth.aimX, moth.aimY, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(moth.aimX - 14, moth.aimY);
      ctx.lineTo(moth.aimX - 6, moth.aimY);
      ctx.moveTo(moth.aimX + 6, moth.aimY);
      ctx.lineTo(moth.aimX + 14, moth.aimY);
      ctx.moveTo(moth.aimX, moth.aimY - 14);
      ctx.lineTo(moth.aimX, moth.aimY - 6);
      ctx.moveTo(moth.aimX, moth.aimY + 6);
      ctx.lineTo(moth.aimX, moth.aimY + 14);
      ctx.stroke();
    }
  }

  function drawParticles(list) {
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (!p.on) continue;
      const a = Math.max(0, p.life / p.max);
      if (p.ring) {
        ctx.strokeStyle = INK_HEX[p.ink];
        ctx.globalAlpha = a * 0.8;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = INK_HEX[p.ink];
        circle(ctx, p.x, p.y, p.size * (0.5 + a * 0.5));
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawPopups(list) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    font(15, '800');
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (!p.on) continue;
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.6);
      ctx.fillStyle = INK_HEX[p.ink];
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }

  function drawVignette() {
    const v = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
    v.addColorStop(0, 'rgba(5, 3, 16, 0)');
    v.addColorStop(1, 'rgba(5, 3, 16, 0.42)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  /** One small moth icon for the lives row; dimmed when the life is spent. */
  function mothIcon(x, y, alive) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alive ? 1 : 0.25;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(45, 212, 191, 0.9)';
    ctx.beginPath();
    ctx.ellipse(-2, -7, 9, 4.5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(-2, 7, 9, 4.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHud(state, best, muted) {
    // Top bar.
    ctx.fillStyle = PALETTE.hudBar;
    ctx.fillRect(0, 0, FIELD.width, FIELD.hudHeight);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.35)';
    ctx.fillRect(0, FIELD.hudHeight - 2, FIELD.width, 2);

    // Lives, top-left: three moth-lights.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    font(12, '800');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('LIVES', 28, 22);
    for (let i = 0; i < 3; i += 1) mothIcon(48 + i * 30, 44, i < state.lives);

    // Score, top-centre, big and gold.
    ctx.textAlign = 'center';
    font(13, '800');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SCORE', 640, 22);
    font(34, '800');
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(String(state.score), 640, 54);
    font(12, '700');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, 640, 66 - 2 + 2);

    // Combo, right of the score.
    if (state.combo > 1) {
      font(20, '800');
      ctx.fillStyle = state.combo >= 4 ? PALETTE.riskOrange : PALETTE.teal;
      ctx.textAlign = 'left';
      ctx.fillText(`x${state.combo}`, 742, 44);
      const w = 64 * Math.max(0, state.comboClock / 4);
      ctx.fillStyle = 'rgba(245, 243, 255, 0.25)';
      ctx.fillRect(742, 52, 64, 5);
      ctx.fillStyle = PALETTE.teal;
      ctx.fillRect(742, 52, w, 5);
    }

    // Wave, top-right.
    ctx.textAlign = 'right';
    font(13, '800');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WAVE', 1252, 22);
    font(30, '800');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(state.wave), 1252, 52);
    font(12, '700');
    ctx.fillStyle = PALETTE.muted;
    const left = state.waveLeft !== undefined ? state.waveLeft : 0;
    ctx.fillText(`${left} wisps left`, 1252, 66);

    // Timed power-up, under the wave number.
    if (state.timedPower === POWER_SPREAD || state.timedPower === POWER_SLOW) {
      const name = state.timedPower === POWER_SPREAD ? 'SPREAD BLOOM' : 'SLOW DEW';
      const frac = Math.max(0, state.powerClock / state.powerMax);
      ctx.textAlign = 'right';
      font(12, '800');
      ctx.fillStyle = state.timedPower === POWER_SPREAD ? PALETTE.gold : PALETTE.slowBlue;
      ctx.fillText(`${name} ${Math.ceil(state.powerClock)}s`, 1100, 24);
      ctx.fillStyle = 'rgba(245, 243, 255, 0.25)';
      ctx.fillRect(1010, 30, 90, 5);
      ctx.fillStyle = state.timedPower === POWER_SPREAD ? PALETTE.gold : PALETTE.slowBlue;
      ctx.fillRect(1010, 30, 90 * frac, 5);
    }
    if (state.moth.shield) {
      // Stack under the timed power-up line when both show at once.
      const shieldY = state.timedPower === POWER_SPREAD || state.timedPower === POWER_SLOW ? 44 : 24;
      ctx.textAlign = 'right';
      font(12, '800');
      ctx.fillStyle = PALETTE.teal;
      ctx.fillText('LANTERN SHIELD', 1100, shieldY);
    }
    if (muted) {
      ctx.textAlign = 'right';
      font(12, '700');
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('MUTED (M)', 1100, 44);
    }

    // Controls hint, bottom-left, small.
    ctx.textAlign = 'left';
    font(12, '600');
    ctx.fillStyle = 'rgba(167, 164, 203, 0.8)';
    ctx.fillText('WASD move · Mouse aim · Hold click / Space fire · P pause · M mute', 28, FIELD.height - 12);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0) return;
    const a = Math.min(1, state.bannerTimer / 0.4);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    font(34, '800');
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(`WAVE ${state.bannerWave} CLEAR!`, 640, 250);
    font(20, '700');
    ctx.fillStyle = PALETTE.teal;
    ctx.fillText(`BONUS +${state.bannerBonus}`, 640, 288);
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panelBg;
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 18);
    ctx.stroke();
  }

  function drawTitle(best, elapsed) {
    ctx.fillStyle = 'rgba(8, 5, 26, 0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(340, 150, 600, 400);
    ctx.textAlign = 'center';
    font(54, '800');
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText('LUMEN MOTH', 640, 232);
    font(17, '600');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('A light-moth gathers starspores in a dark garden.', 640, 268);
    ctx.fillText('Shoot the thorn wisps. Never touch one.', 640, 294);
    font(15, '700');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD / arrows — fly      Mouse — aim      Hold click / Space — fire', 640, 340);
    ctx.fillText('P — pause      M — mute      R — restart', 640, 366);
    font(14, '700');
    ctx.fillStyle = PALETTE.teal;
    ctx.fillText('Gold spore 10  ·  Risk spore near a wisp 30  ·  Wisp 25  ·  Graze +5', 640, 404);
    ctx.fillText('Chain kills and pickups to raise the combo up to x5.', 640, 428);
    const pulse = 0.6 + Math.sin(elapsed * 3) * 0.4;
    font(19, '800');
    ctx.fillStyle = `rgba(245, 243, 255, ${pulse})`;
    ctx.fillText('Click or press Space to fly', 640, 486);
    if (best > 0) {
      font(14, '700');
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`BEST  ${best}`, 640, 522);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 5, 26, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 250, 400, 190);
    ctx.textAlign = 'center';
    font(36, '800');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', 640, 318);
    font(15, '600');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('P or click to resume  ·  R to restart', 640, 360);
    ctx.fillText('M to mute', 640, 386);
  }

  function drawGameOver(state, best) {
    ctx.fillStyle = 'rgba(8, 5, 26, 0.5)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(380, 140, 520, 420);
    ctx.textAlign = 'center';
    font(40, '800');
    ctx.fillStyle = PALETTE.wispHot;
    ctx.fillText('GAME OVER', 640, 208);
    font(16, '600');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(state.cause || 'The garden went dark.', 640, 244);
    font(15, '800');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FINAL SCORE', 640, 296);
    font(56, '800');
    ctx.fillStyle = PALETTE.goldBright;
    ctx.fillText(String(state.score), 640, 356);
    font(16, '700');
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Wave reached: ${state.wave}      Best: ${Math.max(best, state.score)}`, 640, 402);
    const pulse = 0.6 + Math.sin(state.elapsed * 3) * 0.4;
    font(18, '800');
    ctx.fillStyle = `rgba(245, 243, 255, ${pulse})`;
    ctx.fillText('Press R or click to fly again', 640, 470);
    font(13, '600');
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Tip: risk spores near wisps pay 30 — grab them between lunges.', 640, 516);
  }

  function draw(state, screen, best, muted = false) {
    fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (state.shake > 0.5) {
      const s = state.shake;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    ctx.drawImage(garden, 0, 0);
    drawMoonflowers(state.elapsed);
    drawFireflies(state.fireflies);
    drawPatches(state.patches);
    drawSpores(state.spores, state.elapsed);
    drawDrops(state.drops);
    drawShots(state.shots);
    const slowed = state.timedPower === POWER_SLOW;
    for (let i = 0; i < state.wisps.length; i += 1) {
      if (state.wisps[i].on) drawWisp(state.wisps[i], slowed);
    }
    drawMoth(state.moth, screen === SCREEN_PLAY);
    drawParticles(state.particles);
    drawPopups(state.popups);
    drawVignette();
    if (screen === SCREEN_TITLE) {
      drawHud(state, best, muted);
      drawTitle(best, state.elapsed);
    } else if (screen === SCREEN_PLAY) {
      drawHud(state, best, muted);
      drawBanner(state);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, best, muted);
      drawPaused();
    } else {
      drawHud(state, best, muted);
      drawGameOver(state, best);
    }
  }

  fit();
  window.addEventListener('resize', fit);

  return { draw, view };
}

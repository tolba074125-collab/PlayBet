import { memo, useEffect, useRef } from 'react';

export interface CanvasWheelWedge {
  feature: 'mega_bank' | 'windmill' | 'brick_house' | 'jackpot';
  jackpot?: 'mini' | 'minor' | 'major' | 'grand';
  kind: 'house' | 'bank' | 'windmill' | 'grand' | 'major' | 'minor' | 'mini';
  gradInner: string;
  gradOuter: string;
  sparkColor: string;
  label?: string;
}

interface BrickHouseWheelCanvasProps {
  wedges: CanvasWheelWedge[];
  rotationDeg: number;
  spinning: boolean;
  winningIndex: number | null;
  awaitingSpin: boolean;
  size: number;
  onTick?: () => void;
  houseImg?: HTMLImageElement | null;
}

function drawPiggyIcon(ctx: CanvasRenderingContext2D, r: number) {
  ctx.save();
  // Soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.56, r * 0.58, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Gold coin body
  const g = ctx.createRadialGradient(-r * 0.18, -r * 0.22, r * 0.08, 0, 0, r * 0.72);
  g.addColorStop(0, '#fff9c4');
  g.addColorStop(0.45, '#facc15');
  g.addColorStop(1, '#a16207');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.06, r * 0.62, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Ears
  ctx.beginPath();
  ctx.moveTo(-r * 0.36, -r * 0.24);
  ctx.lineTo(-r * 0.28, -r * 0.58);
  ctx.lineTo(-r * 0.06, -r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(r * 0.36, -r * 0.24);
  ctx.lineTo(r * 0.28, -r * 0.58);
  ctx.lineTo(r * 0.06, -r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Coin slot
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.roundRect(-r * 0.22, -r * 0.24, r * 0.44, r * 0.11, r * 0.05);
  ctx.fill();
  // Snout
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.16, r * 0.24, r * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(-r * 0.08, r * 0.16, r * 0.045, 0, Math.PI * 2);
  ctx.arc(r * 0.08, r * 0.16, r * 0.045, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWindmillIcon(ctx: CanvasRenderingContext2D, r: number) {
  ctx.save();
  ctx.strokeStyle = '#0c4a6e';
  ctx.lineWidth = r * 0.07;
  // Tower
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(-r * 0.26, r * 0.58);
  ctx.lineTo(-r * 0.13, -r * 0.08);
  ctx.lineTo(r * 0.13, -r * 0.08);
  ctx.lineTo(r * 0.26, r * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // 4 sails
  ctx.translate(0, -r * 0.08);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    const sg = ctx.createLinearGradient(0, 0, 0, -r * 0.68);
    sg.addColorStop(0, '#bae6fd');
    sg.addColorStop(1, '#ffffff');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.05, 0);
    ctx.lineTo(-r * 0.18, -r * 0.6);
    ctx.lineTo(r * 0.12, -r * 0.66);
    ctx.lineTo(r * 0.06, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHouseIcon(ctx: CanvasRenderingContext2D, r: number) {
  ctx.save();
  // Walls
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.roundRect(-r * 0.44, -r * 0.04, r * 0.88, r * 0.62, r * 0.08);
  ctx.fill();
  ctx.stroke();
  // Roof
  const rg = ctx.createLinearGradient(0, -r * 0.62, 0, 0);
  rg.addColorStop(0, '#fef08a');
  rg.addColorStop(0.5, '#f97316');
  rg.addColorStop(1, '#9a3412');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, -r * 0.02);
  ctx.lineTo(0, -r * 0.58);
  ctx.lineTo(r * 0.58, -r * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Gold arched door
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(-r * 0.18, r * 0.18, r * 0.36, r * 0.4, [r * 0.18, r * 0.18, 0, 0]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * 60fps high-DPI Canvas Bonus Wheel for Brick House Bonanza.
 * Replaces the heavy double-mounted SVG wheel with silky hardware-accelerated rotation,
 * animated jewel LED chase ring, metallic gold bevel, glossy wedge highlights, and spring-physics bottom flapper.
 */
export const BrickHouseWheelCanvas = memo(function BrickHouseWheelCanvas({
  wedges,
  rotationDeg,
  spinning,
  winningIndex,
  awaitingSpin,
  size,
  onTick,
  houseImg,
}: BrickHouseWheelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animAngleRef = useRef(rotationDeg);
  const startAngleRef = useRef(rotationDeg);
  const targetAngleRef = useRef(rotationDeg);
  const spinStartTimeRef = useRef<number | null>(null);
  const flapperAngleRef = useRef(0);
  const lastSegRef = useRef<number>(-1);
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const prevSpinningRef = useRef(false);

  useEffect(() => {
    if (spinning && !prevSpinningRef.current) {
      startAngleRef.current = animAngleRef.current;
      targetAngleRef.current = rotationDeg;
      spinStartTimeRef.current = performance.now();
    } else if (!spinning && prevSpinningRef.current) {
      animAngleRef.current = rotationDeg;
      targetAngleRef.current = rotationDeg;
      spinStartTimeRef.current = null;
    } else if (!spinning) {
      animAngleRef.current = rotationDeg;
      targetAngleRef.current = rotationDeg;
    }
    prevSpinningRef.current = spinning;
  }, [spinning, rotationDeg]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const segAngle = 360 / wedges.length;
    const BULBS = 36;
    const SPIN_DURATION = 4200;

    // Easing that matches real physical weighted casino wheels (fast burst -> silky long settle)
    const easeOutWheel = (t: number) => 1 - Math.pow(1 - t, 3.8);

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.round(size * dpr);
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }

      // Compute current animated angle
      if (spinning && spinStartTimeRef.current !== null) {
        const elapsed = now - spinStartTimeRef.current;
        const p = Math.min(1, elapsed / SPIN_DURATION);
        const eased = easeOutWheel(p);
        animAngleRef.current =
          startAngleRef.current + (targetAngleRef.current - startAngleRef.current) * eased;

        // Peg tick detection for spring-physics flapper & sound
        const segIdx = Math.floor((((animAngleRef.current % 360) + 360) % 360) / segAngle);
        if (segIdx !== lastSegRef.current) {
          lastSegRef.current = segIdx;
          // Kick flapper upward/sideways proportional to remaining speed
          const speed = Math.max(0.25, 1 - p * 0.65);
          flapperAngleRef.current = 0.52 * speed;
          onTickRef.current?.();
        }
      }

      // Damped spring return on flapper
      flapperAngleRef.current *= 0.82;
      if (Math.abs(flapperAngleRef.current) < 0.004) flapperAngleRef.current = 0;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const outerR = size * 0.455;
      const wheelR = outerR * 0.885;

      // Ambient warm radial glow under wheel
      const aura = ctx.createRadialGradient(cx, cy, wheelR * 0.65, cx, cy, size * 0.5);
      if (winningIndex !== null && !spinning) {
        aura.addColorStop(0, `${wedges[winningIndex].gradOuter}aa`);
        aura.addColorStop(0.6, 'rgba(250,204,21,0.34)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (awaitingSpin) {
        aura.addColorStop(0, 'rgba(16,185,129,0.52)');
        aura.addColorStop(0.58, 'rgba(251,191,36,0.28)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        aura.addColorStop(0, 'rgba(251,191,36,0.36)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Drop shadow beneath gold bezel
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.beginPath();
      ctx.arc(cx, cy + size * 0.018, outerR * 1.01, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Outer brushed metallic gold bezel ring
      const bezelGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      bezelGrad.addColorStop(0, '#fffbeb');
      bezelGrad.addColorStop(0.24, '#facc15');
      bezelGrad.addColorStop(0.52, '#b45309');
      bezelGrad.addColorStop(0.76, '#fef08a');
      bezelGrad.addColorStop(1, '#451a03');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();

      // Dark ruby-bronze recessed LED track
      const trackR = outerR * 0.945;
      const trackGrad = ctx.createRadialGradient(cx, cy, wheelR, cx, cy, trackR);
      trackGrad.addColorStop(0, '#120602');
      trackGrad.addColorStop(0.6, '#2a1004');
      trackGrad.addColorStop(1, '#090301');
      ctx.fillStyle = trackGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, trackR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating inner wheel face
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((animAngleRef.current * Math.PI) / 180);

      for (let i = 0; i < wedges.length; i++) {
        const w = wedges[i];
        const a0 = ((i * segAngle - 90) * Math.PI) / 180;
        const a1 = (((i + 1) * segAngle - 90) * Math.PI) / 180;
        const mid = (a0 + a1) / 2;
        const isWin = winningIndex === i && !spinning;

        const wg = ctx.createRadialGradient(0, 0, wheelR * 0.14, 0, 0, wheelR);
        if (isWin) {
          const pulse = 0.72 + 0.28 * Math.sin(now * 0.012);
          wg.addColorStop(0, '#ffffff');
          wg.addColorStop(0.45, '#fef08a');
          wg.addColorStop(1, pulse > 0.85 ? w.gradOuter : '#f59e0b');
        } else {
          wg.addColorStop(0.1, w.gradInner);
          wg.addColorStop(0.68, w.gradOuter);
          wg.addColorStop(1, w.gradInner);
        }

        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, wheelR, a0, a1);
        ctx.closePath();
        ctx.fill();

        // Glossy inner wedge bevel sheen
        const shine = ctx.createLinearGradient(
          Math.cos(a0) * wheelR * 0.7,
          Math.sin(a0) * wheelR * 0.7,
          Math.cos(a1) * wheelR * 0.7,
          Math.sin(a1) * wheelR * 0.7
        );
        shine.addColorStop(0, 'rgba(255,255,255,0.22)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0.0)');
        shine.addColorStop(1, 'rgba(0,0,0,0.26)');
        ctx.fillStyle = shine;
        ctx.fill();

        // Ornate metallic gold spoke
        ctx.strokeStyle = isWin ? '#ffffff' : '#fde68a';
        ctx.lineWidth = isWin ? 3.2 : 2.1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a0) * wheelR, Math.sin(a0) * wheelR);
        ctx.stroke();

        // Subtle sparkle dots inside wedge
        ctx.fillStyle = w.sparkColor;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.arc(Math.cos(mid - 0.1) * wheelR * 0.56, Math.sin(mid - 0.1) * wheelR * 0.56, size * 0.006, 0, Math.PI * 2);
        ctx.arc(Math.cos(mid + 0.09) * wheelR * 0.44, Math.sin(mid + 0.09) * wheelR * 0.44, size * 0.0045, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Draw crisp symbol or Jackpot text vertically aligned inside wedge
        ctx.save();
        ctx.rotate(mid + Math.PI / 2);
        if (w.kind === 'bank') {
          ctx.translate(0, -wheelR * 0.67);
          drawPiggyIcon(ctx, wheelR * 0.19);
        } else if (w.kind === 'windmill') {
          ctx.translate(0, -wheelR * 0.67);
          drawWindmillIcon(ctx, wheelR * 0.19);
        } else if (w.kind === 'house') {
          ctx.translate(0, -wheelR * 0.67);
          if (houseImg && houseImg.complete && houseImg.naturalWidth > 0) {
            const ir = wheelR * 0.18;
            ctx.beginPath();
            ctx.arc(0, 0, ir, 0, Math.PI * 2);
            ctx.save();
            ctx.clip();
            ctx.drawImage(houseImg, -ir, -ir, ir * 2, ir * 2);
            ctx.restore();
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            drawHouseIcon(ctx, wheelR * 0.185);
          }
        } else if (w.label) {
          ctx.translate(0, -wheelR * 0.64);
          ctx.rotate(-Math.PI / 2);
          ctx.font = `900 ${Math.round(wheelR * 0.105)}px system-ui, -apple-system, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineWidth = Math.max(3, wheelR * 0.025);
          ctx.strokeStyle = 'rgba(12,8,4,0.92)';
          ctx.strokeText(w.label, 0, 0);
          ctx.fillStyle = w.kind === 'grand' ? '#fff7ed' : '#ffffff';
          ctx.fillText(w.label, 0, 0);
        }
        ctx.restore();
      }

      // Metallic rim pegs on every spoke boundary
      for (let i = 0; i < wedges.length; i++) {
        const a0 = ((i * segAngle - 90) * Math.PI) / 180;
        const pxPeg = Math.cos(a0) * (wheelR - 5);
        const pyPeg = Math.sin(a0) * (wheelR - 5);
        const pg = ctx.createRadialGradient(pxPeg - 1.5, pyPeg - 1.5, 0.5, pxPeg, pyPeg, wheelR * 0.032);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.55, '#fde047');
        pg.addColorStop(1, '#78350f');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pxPeg, pyPeg, Math.max(3.6, wheelR * 0.026), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.restore(); // End rotating face

      // Inner recessed gold ring shadow around face edge
      ctx.strokeStyle = 'rgba(0,0,0,0.42)';
      ctx.lineWidth = wheelR * 0.045;
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR + 1, 0, Math.PI * 2);
      ctx.stroke();

      // Curved specular glass dome sheen across top half
      const dome = ctx.createRadialGradient(cx, cy - wheelR * 0.55, wheelR * 0.1, cx, cy - wheelR * 0.2, wheelR * 0.92);
      dome.addColorStop(0, 'rgba(255,255,255,0.28)');
      dome.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      dome.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(cx, cy, wheelR, 0, Math.PI * 2);
      ctx.fill();

      // 36 chasing marquee jewel LEDs along outer rim track
      const bulbR = (trackR + wheelR) * 0.506;
      const chaseSpeed = spinning ? 0.018 : awaitingSpin ? 0.008 : 0.004;
      for (let i = 0; i < BULBS; i++) {
        const ang = ((i * 360) / BULBS - 90) * (Math.PI / 180);
        const bx = cx + Math.cos(ang) * bulbR;
        const by = cy + Math.sin(ang) * bulbR;
        const wave = Math.sin(now * chaseSpeed - i * 0.68);
        const bright = 0.45 + 0.55 * (wave * 0.5 + 0.5);
        const dotR = Math.max(2.6, outerR * 0.02);

        if (bright > 0.72) {
          ctx.fillStyle = awaitingSpin ? `rgba(110,231,183,${bright * 0.55})` : `rgba(254,240,138,${bright * 0.58})`;
          ctx.beginPath();
          ctx.arc(bx, by, dotR * 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = i % 2 === 0 ? `rgba(255,251,235,${bright})` : `rgba(251,191,36,${bright})`;
        ctx.beginPath();
        ctx.arc(bx, by, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Weighted golden pointer flapper with ruby pivot mounted at the BOTTOM
      ctx.save();
      ctx.translate(cx, cy + wheelR + outerR * 0.075);
      ctx.rotate(flapperAngleRef.current);
      const fw = outerR * 0.11;
      const fh = outerR * 0.17;
      const fg = ctx.createLinearGradient(-fw, 0, fw, 0);
      fg.addColorStop(0, '#b45309');
      fg.addColorStop(0.5, '#fef08a');
      fg.addColorStop(1, '#92400e');
      ctx.fillStyle = fg;
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -fh);
      ctx.lineTo(-fw, fh * 0.18);
      ctx.lineTo(fw, fh * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ruby jewel pivot
      const rg = ctx.createRadialGradient(-2, fh * 0.02, 1, 0, fh * 0.08, fw * 0.55);
      rg.addColorStop(0, '#fecdd3');
      rg.addColorStop(0.5, '#e11d48');
      rg.addColorStop(1, '#4c0519');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, fh * 0.08, fw * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [wedges, spinning, winningIndex, awaitingSpin, size, houseImg]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="block select-none will-change-transform"
    />
  );
});

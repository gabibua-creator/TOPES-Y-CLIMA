import React, {useEffect, useRef} from 'react';

interface CloudOverlayCanvasProps {
  showLow: boolean;
  showMid: boolean;
  showHigh: boolean;
  lowPct: number;
  midPct: number;
  highPct: number;
  lowWindDirDeg: number;
  highWindDirDeg: number;
}

// Deterministic pseudo-random helper so cloud positions remain stable across toggles
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const CloudOverlayCanvas: React.FC<CloudOverlayCanvasProps> = ({
  showLow,
  showMid,
  showHigh,
  lowPct,
  midPct,
  highPct,
  lowWindDirDeg,
  highWindDirDeg,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (width <= 0 || height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // 1. HIGH CLOUDS (6-12+ km): icy cirrus / cirrostratus streaks aligned with upper wind
      if (showHigh && highPct >= 2) {
        const rand = seededRandom(10937);
        const norm = Math.min(1, Math.max(0, highPct / 100));
        const streakCount = Math.max(3, Math.round(norm * 26));
        const angleRad = (((highWindDirDeg + 180) % 360) - 90) * (Math.PI / 180);

        ctx.save();
        // Subtle high-altitude cirrus veil when coverage is high
        if (norm > 0.35) {
          const veil = ctx.createLinearGradient(0, 0, width, height);
          veil.addColorStop(0, `rgba(186, 230, 253, ${norm * 0.14})`);
          veil.addColorStop(0.5, `rgba(224, 242, 254, ${norm * 0.22})`);
          veil.addColorStop(1, `rgba(56, 189, 248, ${norm * 0.12})`);
          ctx.fillStyle = veil;
          ctx.fillRect(0, 0, width, height);
        }

        for (let i = 0; i < streakCount; i++) {
          const cx = rand() * width;
          const cy = rand() * height;
          const len = (90 + rand() * 170) * (0.65 + norm * 0.55);
          const thick = (14 + rand() * 26) * (0.7 + norm * 0.5);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angleRad + (rand() - 0.5) * 0.22);

          const grad = ctx.createRadialGradient(0, 0, thick * 0.1, 0, 0, len * 0.6);
          const alpha = Math.min(0.62, 0.16 + norm * 0.42);
          grad.addColorStop(0, `rgba(224, 242, 254, ${alpha})`);
          grad.addColorStop(0.55, `rgba(56, 189, 248, ${alpha * 0.55})`);
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

          ctx.scale(1, thick / len);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, len * 0.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 2. MID CLOUDS (2-6 km): altocumulus / altostratus cellular patches
      if (showMid && midPct >= 2) {
        const rand = seededRandom(44219);
        const norm = Math.min(1, Math.max(0, midPct / 100));
        const patchCount = Math.max(4, Math.round(norm * 28));

        ctx.save();
        if (norm > 0.45) {
          ctx.fillStyle = `rgba(129, 140, 248, ${norm * 0.14})`;
          ctx.fillRect(0, 0, width, height);
        }

        for (let i = 0; i < patchCount; i++) {
          const cx = rand() * width;
          const cy = rand() * height;
          const radius = (48 + rand() * 85) * (0.7 + norm * 0.55);
          const alpha = Math.min(0.68, 0.2 + norm * 0.45);

          const grad = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
          grad.addColorStop(0, `rgba(224, 231, 255, ${alpha})`);
          grad.addColorStop(0.55, `rgba(129, 140, 248, ${alpha * 0.45})`);
          grad.addColorStop(1, 'rgba(129, 140, 248, 0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(cx, cy, radius, radius * (0.6 + rand() * 0.25), rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. LOW CLOUDS (0-2 km): cumulus / stratocumulus dense puffs aligned with 80m flow
      if (showLow && lowPct >= 2) {
        const rand = seededRandom(81731);
        const norm = Math.min(1, Math.max(0, lowPct / 100));
        const puffCount = Math.max(4, Math.round(norm * 34));
        const lowAngle = (((lowWindDirDeg + 180) % 360) - 90) * (Math.PI / 180);

        ctx.save();
        if (norm > 0.5) {
          ctx.fillStyle = `rgba(241, 245, 249, ${(norm - 0.4) * 0.22})`;
          ctx.fillRect(0, 0, width, height);
        }

        for (let i = 0; i < puffCount; i++) {
          const cx = rand() * width;
          const cy = rand() * height;
          const radius = (36 + rand() * 72) * (0.65 + norm * 0.6);
          const alpha = Math.min(0.78, 0.24 + norm * 0.5);

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(lowAngle * 0.35);

          const grad = ctx.createRadialGradient(0, -radius * 0.1, radius * 0.1, 0, 0, radius);
          grad.addColorStop(0, `rgba(248, 250, 252, ${alpha})`);
          grad.addColorStop(0.58, `rgba(148, 232, 224, ${alpha * 0.38})`);
          grad.addColorStop(1, 'rgba(45, 212, 191, 0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(0, 0, radius * 1.15, radius * 0.72, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(parent);

    return () => observer.disconnect();
  }, [showLow, showMid, showHigh, lowPct, midPct, highPct, lowWindDirDeg, highWindDirDeg]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5] w-full h-full"
    />
  );
};

import React, { useRef, useEffect } from 'react';

const EARTH_R = 6378.137;

function drawSatellite(ctx, px, py, size, glowColor) {
  ctx.save();
  ctx.translate(px, py);

  ctx.shadowBlur = 18;
  ctx.shadowColor = glowColor;

  const bodyW = size * 2.2;
  const bodyH = size * 1.2;
  ctx.fillStyle = '#b0c8d4';
  ctx.fillRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH);

  ctx.fillStyle = '#7fb3c8';
  ctx.fillRect(-bodyW / 2, -bodyH / 2, bodyW * 0.15, bodyH);

  ctx.strokeStyle = '#6dddff';
  ctx.lineWidth = 0.5;
  ctx.strokeRect(-bodyW / 2, -bodyH / 2, bodyW, bodyH);

  const panelW = size * 3.5;
  const panelH = size * 0.55;
  const panelGap = bodyW / 2 + size * 0.3;

  [[panelGap, '#1a3a5c', '#2255a0'], [-(panelGap + panelW), '#1a3a5c', '#2255a0']].forEach(([ox, bg, cell]) => {
    ctx.fillStyle = bg;
    ctx.fillRect(ox, -panelH / 2, panelW, panelH);
    ctx.strokeStyle = '#3a7bd5';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(ox, -panelH / 2, panelW, panelH);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(ox + (panelW / 4) * i, -panelH / 2);
      ctx.lineTo(ox + (panelW / 4) * i, panelH / 2);
      ctx.strokeStyle = '#3a7bd5';
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }
  });

  const armW = panelGap;
  ctx.fillStyle = '#888';
  ctx.fillRect(-panelGap, -0.5, armW * 2, 1);

  ctx.fillStyle = '#ccc';
  ctx.fillRect(-0.8, -bodyH / 2 - size * 1.0, 0.8, size * 1.0);
  ctx.beginPath();
  ctx.arc(0, -bodyH / 2 - size * 1.0, size * 0.25, 0, 2 * Math.PI);
  ctx.strokeStyle = '#6dddff';
  ctx.lineWidth = 0.6;
  ctx.stroke();

  ctx.restore();
}

function drawDebris(ctx, px, py, size, isColliding) {
  ctx.save();
  ctx.translate(px, py);

  if (isColliding) {
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#ff716a';
    const t = Date.now() / 800;
    const pulse = size + Math.sin(t) * size * 0.6;
    ctx.beginPath();
    ctx.arc(0, 0, pulse + 5, 0, 2 * Math.PI);
    ctx.strokeStyle = 'rgba(255, 113, 106, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, pulse + 10, 0, 2 * Math.PI);
    ctx.strokeStyle = 'rgba(255, 113, 106, 0.15)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  const angle = (px * py) % (Math.PI * 2);
  ctx.rotate(angle);

  const pts = 5 + Math.floor(((px * 7 + py * 3) % 1 + 1) * 3);
  ctx.beginPath();
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = size * (0.6 + (((px + i * 7) % 7) / 7) * 0.8);
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();

  if (isColliding) {
    ctx.fillStyle = '#ff716a';
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#ff716a';
  } else {
    ctx.fillStyle = 'rgba(109, 221, 255, 0.7)';
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#6dddff';
  }
  ctx.fill();

  ctx.restore();
}

const OrbitalCanvas = ({ data, activeCollisions = [] }) => {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const render = () => {
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      const cw = canvas.width;
      const ch = canvas.height;
      const ctx = canvas.getContext('2d');

      ctx.clearRect(0, 0, cw, ch);

      ctx.strokeStyle = 'rgba(109, 221, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= cw; x += cw / 12) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
      for (let y = 0; y <= ch; y += ch / 6) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
      ctx.stroke();

      if (!data || data.length === 0) return;

      const collisionSet = new Set(activeCollisions);

      const sats = data.filter(d => d[1] === 'SATELLITE');
      const debs = data.filter(d => d[1] === 'DEBRIS');

      const toCanvasXY = (obj) => {
        const x = obj[2], y = obj[3], z = obj[4];
        const r = Math.sqrt(x*x + y*y + z*z);
        if (r === 0) return null;
        const lat = Math.asin(z / r);
        const lon = Math.atan2(y, x);
        return {
          px: ((lon + Math.PI) / (2 * Math.PI)) * cw,
          py: ((Math.PI / 2 - lat) / Math.PI) * ch,
        };
      };

      debs.forEach(obj => {
        const pos = toCanvasXY(obj);
        if (!pos) return;
        const isColliding = collisionSet.has(obj[0]);
        drawDebris(ctx, pos.px, pos.py, isColliding ? 3.5 : 2, isColliding);
      });

      sats.forEach(obj => {
        const pos = toCanvasXY(obj);
        if (!pos) return;
        const isColliding = collisionSet.has(obj[0]);
        drawSatellite(ctx, pos.px, pos.py, 8, isColliding ? '#ff716a' : '#69f6b8');

        ctx.shadowBlur = 0;
        ctx.fillStyle = isColliding ? 'rgba(255, 113, 106, 0.9)' : 'rgba(109, 221, 255, 0.85)';
        ctx.font = `bold 9px 'Roboto Mono', monospace`;
        ctx.fillText(obj[0], pos.px + 22, pos.py - 8);
      });
    };

    const loop = () => {
      render();
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);

    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [data, activeCollisions]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
};

export default OrbitalCanvas;

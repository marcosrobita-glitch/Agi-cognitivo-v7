import React, { useEffect, useRef } from 'react';

export const StarfieldBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let w: number;
    let h: number;
    
    const stars: { x: number; y: number; z: number; o: number; color: string }[] = [];
    const count = 450;
    const speed = 12;

    const colors = [
      'rgba(16, 185, 129,',  // Emerald
      'rgba(6, 182, 212,',   // Cyan
      'rgba(59, 130, 246,',  // Blue
      'rgba(245, 158, 11,'   // Amber
    ];

    const init = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      stars.length = 0;
      for (let i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * w - w / 2,
          y: Math.random() * h - h / 2,
          z: Math.random() * w,
          o: Math.random(),
          color: colors[Math.floor(Math.random() * colors.length)]
        });
      }
    };

    const draw = () => {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.35)'; // Tailwind slate-950 background trail
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2, h / 2);

      for (let i = 0; i < count; i++) {
        const s = stars[i];
        
        // Project 3D to 2D
        const x = s.x / (s.z / w);
        const y = s.y / (s.z / w);
        
        if (x < -w / 2 || x > w / 2 || y < -h / 2 || y > h / 2 || s.z <= 0) {
          s.z = w;
          s.x = Math.random() * w - w / 2;
          s.y = Math.random() * h - h / 2;
        }

        s.z -= speed;

        const size = Math.max(0.5, (1 - s.z / w) * 3.5);
        const opacity = Math.min(1, (1 - s.z / w) * 0.9 + 0.1);

        ctx.beginPath();
        ctx.fillStyle = `${s.color} ${opacity})`;
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();

        // Streak effect
        ctx.beginPath();
        ctx.strokeStyle = `${s.color} ${opacity * 0.4})`;
        ctx.lineWidth = size / 2;
        ctx.moveTo(x, y);
        const prevX = s.x / ((s.z + speed) / w);
        const prevY = s.y / ((s.z + speed) / w);
        ctx.lineTo(prevX, prevY);
        ctx.stroke();
      }

      ctx.restore();
      animationFrameId = requestAnimationFrame(draw);
    };

    const handleResize = () => {
      init();
    };

    init();
    draw();
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full pointer-events-none z-0 bg-slate-950"
    />
  );
};

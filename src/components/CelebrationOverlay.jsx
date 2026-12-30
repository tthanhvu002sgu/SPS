import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, PartyPopper, Sparkles, Trophy, CheckCircle2 } from 'lucide-react';
import './CelebrationOverlay.css';

const PALETTE = [
  '#FFD166', // gold
  '#52B788', // emerald
  '#4BA392', // teal
  '#FF6B6B', // coral
  '#64DFDF', // cyan
  '#C77DFF', // violet
  '#FF9F1C', // amber
  '#F72585', // magenta
];

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function FireworksCanvas({ burstKey, mode }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const rafRef = useRef(null);
  const timersRef = useRef([]);

  useEffect(() => {
    if (!burstKey || prefersReducedMotion()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const spawnBurst = (cx, cy, count, speedScale = 1) => {
      const baseColor = pickRandom(PALETTE);
      const accentColor = pickRandom(PALETTE);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (2.2 + Math.random() * 5.2) * speedScale;
        const isStar = i % 5 === 0;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          alpha: 1,
          decay: 0.013 + Math.random() * 0.014,
          size: isStar ? 3.8 + Math.random() * 2.2 : 2.2 + Math.random() * 2.4,
          color: Math.random() > 0.35 ? baseColor : i % 2 === 0 ? accentColor : pickRandom(PALETTE),
          gravity: 0.09 + Math.random() * 0.05,
          drag: 0.975,
          shape: isStar ? 'star' : i % 3 === 0 ? 'rect' : 'circle',
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.22,
        });
      }
    };

    const w = window.innerWidth;
    const h = window.innerHeight;

    if (mode === 'finale') {
      const waves = [
        { delay: 0, x: w * 0.25, y: h * 0.32, count: 44, speed: 1.15 },
        { delay: 140, x: w * 0.75, y: h * 0.3, count: 44, speed: 1.15 },
        { delay: 320, x: w * 0.5, y: h * 0.24, count: 56, speed: 1.25 },
        { delay: 620, x: w * 0.34, y: h * 0.42, count: 38, speed: 1.05 },
        { delay: 820, x: w * 0.66, y: h * 0.4, count: 38, speed: 1.05 },
      ];
      waves.forEach((wave) => {
        const id = window.setTimeout(
          () => spawnBurst(wave.x, wave.y, wave.count, wave.speed),
          wave.delay,
        );
        timersRef.current.push(id);
      });
    } else {
      spawnBurst(w * 0.5, h * 0.26, 30, 0.95);
      const id = window.setTimeout(() => {
        spawnBurst(w * (0.35 + Math.random() * 0.3), h * 0.22, 22, 0.85);
      }, 110);
      timersRef.current.push(id);
    }

    const drawStar = (c, x, y, r, rot) => {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const a2 = a + Math.PI / 5;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        c.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
      }
      c.closePath();
      c.fill();
      c.restore();
    };

    const tick = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      const list = particlesRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.spin;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          list.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;

        if (p.shape === 'star') {
          drawStar(ctx, p.x, p.y, p.size, p.rotation);
        } else if (p.shape === 'rect') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillRect(-p.size, -p.size * 0.55, p.size * 2, p.size * 1.1);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (list.length > 0) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [burstKey, mode]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  return <canvas ref={canvasRef} className="celebration-canvas" aria-hidden="true" />;
}

export default function CelebrationOverlay({ celebration, onClose }) {
  const isFinale = celebration?.type === 'session_complete';

  useEffect(() => {
    if (!celebration || isFinale) return;
    const timer = window.setTimeout(() => onClose(), 1850);
    return () => window.clearTimeout(timer);
  }, [celebration, isFinale, onClose]);

  useEffect(() => {
    if (!isFinale) return;
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFinale, onClose]);

  return (
    <>
      <FireworksCanvas
        burstKey={celebration?.id || null}
        mode={isFinale ? 'finale' : 'burst'}
      />

      <AnimatePresence mode="wait">
        {celebration && !isFinale && (
          <motion.div
            key={celebration.id}
            className={`celebration-toast ${celebration.combo >= 3 ? 'celebration-toast-combo' : ''}`}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -26, scale: 0.86 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          >
            <div className="celebration-toast-icon" aria-hidden="true">
              {celebration.combo >= 3 ? (
                <Flame size={22} />
              ) : celebration.type === 'remember' ? (
                <Sparkles size={21} />
              ) : (
                <CheckCircle2 size={21} />
              )}
            </div>
            <div className="celebration-toast-body">
              <strong className="celebration-toast-title">{celebration.title}</strong>
              <span className="celebration-toast-sub">{celebration.subtitle}</span>
            </div>
            {celebration.combo >= 2 && (
              <span className="celebration-combo-badge">
                <Flame size={14} /> {celebration.combo}
              </span>
            )}
          </motion.div>
        )}

        {celebration && isFinale && (
          <motion.div
            key={celebration.id}
            className="celebration-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="celebration-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          >
            <motion.div
              className="celebration-modal"
              initial={{ opacity: 0, scale: 0.82, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="celebration-modal-badge" aria-hidden="true">
                <Trophy size={34} />
              </div>
              <div className="celebration-modal-kicker">
                <PartyPopper size={16} /> Chúc mừng bạn!
              </div>
              <h2 id="celebration-modal-title" className="celebration-modal-title">
                {celebration.title}
              </h2>
              <p className="celebration-modal-sub">{celebration.subtitle}</p>

              {celebration.stats && (
                <div className="celebration-modal-stats">
                  <div className="celebration-stat">
                    <strong>{celebration.stats.wordsCount}</strong>
                    <span>Từ đã học</span>
                  </div>
                  {celebration.stats.total > 0 && (
                    <div className="celebration-stat">
                      <strong>
                        {celebration.stats.correct}/{celebration.stats.total}
                      </strong>
                      <span>Chính xác</span>
                    </div>
                  )}
                </div>
              )}

              <button type="button" className="celebration-modal-btn" onClick={onClose}>
                Tuyệt vời! Xem tổng kết
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

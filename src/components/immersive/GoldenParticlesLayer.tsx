import React, { useEffect, useRef } from 'react';
import {
  createRadialGlowTexture,
  detectWebGLCapabilities,
  getPrefersReducedMotion
} from './webglUtils';

interface GoldenParticlesLayerProps {
  className?: string;
  count?: number;
}

export const GoldenParticlesLayer: React.FC<GoldenParticlesLayerProps> = ({
  className = '',
  count = 56
}) => {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || getPrefersReducedMotion()) return;

    const caps = detectWebGLCapabilities();
    if (!caps.supported || caps.isSoftwareGl) {
      const canvas2d = document.createElement('canvas');
      canvas2d.style.width = '100%';
      canvas2d.style.height = '100%';
      canvas2d.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(canvas2d);
      const ctx = canvas2d.getContext('2d');
      if (!ctx) return;

      let disposed2d = false;
      let raf2d = 0;
      let inViewport2d = true;
      const resize2d = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.max(container.clientWidth || 960, 320);
        const h = Math.max(container.clientHeight || 540, 240);
        canvas2d.width = Math.round(w * dpr);
        canvas2d.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resize2d();
      window.addEventListener('resize', resize2d);

      const dustCount = Math.min(44, count);
      const dust = Array.from({ length: dustCount }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 1.4 + Math.random() * 2.8,
        vy: 0.00032 + Math.random() * 0.0006,
        vx: (Math.random() - 0.5) * 0.00024,
        alpha: 0.42 + Math.random() * 0.5,
        twinkle: Math.random() * Math.PI * 2
      }));

      const stop2d = () => {
        if (raf2d) {
          window.cancelAnimationFrame(raf2d);
          raf2d = 0;
        }
      };

      const canRun2d = () =>
        !disposed2d && inViewport2d && document.visibilityState !== 'hidden';

      const tick2d = () => {
        raf2d = 0;
        if (!canRun2d()) return;
        const w = Math.max(container.clientWidth || 960, 320);
        const h = Math.max(container.clientHeight || 540, 240);
        ctx.clearRect(0, 0, w, h);
        for (const p of dust) {
          p.y -= p.vy;
          p.x += p.vx;
          p.twinkle += 0.038;
          if (p.y < -0.04) {
            p.y = 1.04;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;
          const a = Math.max(0.14, p.alpha * (0.68 + 0.32 * Math.sin(p.twinkle)));
          const px = p.x * w;
          const py = p.y * h;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, p.r * 4.4);
          grad.addColorStop(0, `rgba(255, 246, 206, ${a})`);
          grad.addColorStop(0.45, `rgba(224, 184, 68, ${a * 0.62})`);
          grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 4.4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (canRun2d()) {
          raf2d = window.requestAnimationFrame(tick2d);
        }
      };

      const start2d = () => {
        if (!raf2d && canRun2d()) {
          raf2d = window.requestAnimationFrame(tick2d);
        }
      };

      const onVisibility2d = () => {
        if (canRun2d()) {
          start2d();
        } else {
          stop2d();
        }
      };

      const observer2d =
        typeof IntersectionObserver !== 'undefined'
          ? new IntersectionObserver(
              (entries) => {
                const entry = entries[0];
                if (!entry) return;
                inViewport2d = entry.isIntersecting;
                if (canRun2d()) {
                  start2d();
                } else {
                  stop2d();
                }
              },
              { rootMargin: '120px 0px', threshold: 0.01 }
            )
          : null;

      observer2d?.observe(container);
      document.addEventListener('visibilitychange', onVisibility2d);
      start2d();

      return () => {
        disposed2d = true;
        stop2d();
        observer2d?.disconnect();
        document.removeEventListener('visibilitychange', onVisibility2d);
        window.removeEventListener('resize', resize2d);
      };
    }

    let disposed = false;
    let cleanupWebgl: (() => void) | null = null;

    import('three')
      .then((THREE) => {
        if (disposed || !hostRef.current) return;

        let renderer: InstanceType<typeof THREE.WebGLRenderer> | null = null;
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: false,
            alpha: true,
            powerPreference: 'default'
          });
        } catch {
          return;
        }

        let contextLost = false;
        let inViewport = true;
        let rafId = 0;

        const width = Math.max(container.clientWidth || 960, 320);
        const height = Math.max(container.clientHeight || 540, 240);

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.isSoftwareGl ? 1 : 1.5));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const canvas = renderer.domElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(canvas);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 30);
        camera.position.z = 7;

        const particleCount = caps.isSoftwareGl ? Math.min(24, count) : count;
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const drifts = new Float32Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 14;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 7;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 3;
          drifts[i] = 0.25 + Math.random() * 0.6;
        }
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const texture = new THREE.CanvasTexture(createRadialGlowTexture());
        texture.colorSpace = THREE.SRGBColorSpace;

        const material = new THREE.PointsMaterial({
          size: 0.26,
          map: texture,
          transparent: true,
          opacity: 0.86,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });

        const points = new THREE.Points(geometry, material);
        scene.add(points);

        const start = performance.now();
        let lastDraw = 0;
        const minFrameMs = caps.isSoftwareGl ? 1000 / 20 : 1000 / 40;

        const canRun = () =>
          !disposed && !contextLost && Boolean(renderer) && inViewport && document.visibilityState !== 'hidden';

        const stopLoop = () => {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        };

        const tick = (now: number) => {
          rafId = 0;
          if (!canRun() || !renderer) return;
          if (now - lastDraw >= minFrameMs) {
            lastDraw = now;

            const t = (now - start) * 0.001;
            const attr = geometry.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
            for (let i = 0; i < particleCount; i++) {
              let y = attr.getY(i) + 0.0045 * drifts[i];
              if (y > 3.6) y = -3.6;
              attr.setY(i, y);
            }
            attr.needsUpdate = true;
            points.rotation.y = Math.sin(t * 0.2) * 0.08;

            renderer.render(scene, camera);
          }
          if (canRun()) {
            rafId = window.requestAnimationFrame(tick);
          }
        };

        const startLoop = () => {
          if (!rafId && canRun()) {
            rafId = window.requestAnimationFrame(tick);
          }
        };

        const onResize = () => {
          if (disposed || !renderer || !container) return;
          const w = Math.max(container.clientWidth || 960, 320);
          const h = Math.max(container.clientHeight || 540, 240);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };

        const onContextLost = (e: Event) => {
          e.preventDefault();
          contextLost = true;
          stopLoop();
        };

        const onContextRestored = () => {
          contextLost = false;
          startLoop();
        };

        const onVisibilityChange = () => {
          if (canRun()) {
            startLoop();
          } else {
            stopLoop();
          }
        };

        const observer =
          typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver(
                (entries) => {
                  const entry = entries[0];
                  if (!entry) return;
                  inViewport = entry.isIntersecting;
                  if (canRun()) {
                    startLoop();
                  } else {
                    stopLoop();
                  }
                },
                { rootMargin: '120px 0px', threshold: 0.01 }
              )
            : null;

        window.addEventListener('resize', onResize);
        document.addEventListener('visibilitychange', onVisibilityChange);
        canvas.addEventListener('webglcontextlost', onContextLost);
        canvas.addEventListener('webglcontextrestored', onContextRestored);
        observer?.observe(container);

        startLoop();

        cleanupWebgl = () => {
          stopLoop();
          observer?.disconnect();
          document.removeEventListener('visibilitychange', onVisibilityChange);
          window.removeEventListener('resize', onResize);
          canvas.removeEventListener('webglcontextlost', onContextLost);
          canvas.removeEventListener('webglcontextrestored', onContextRestored);
          geometry.dispose();
          material.dispose();
          texture.dispose();
          renderer?.dispose();
        };
      })
      .catch(() => {
        // Leave particles empty if Three.js chunk cannot be loaded
      });

    return () => {
      disposed = true;
      cleanupWebgl?.();
    };
  }, [count]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    />
  );
};

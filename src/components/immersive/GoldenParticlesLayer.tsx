import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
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

      const dustCount = Math.min(32, count);
      const dust = Array.from({ length: dustCount }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 1.0 + Math.random() * 2.0,
        vy: 0.00025 + Math.random() * 0.0005,
        vx: (Math.random() - 0.5) * 0.00018,
        alpha: 0.25 + Math.random() * 0.45,
        twinkle: Math.random() * Math.PI * 2
      }));

      const tick2d = () => {
        if (disposed2d) return;
        raf2d = window.requestAnimationFrame(tick2d);
        if (document.visibilityState === 'hidden') return;
        const w = Math.max(container.clientWidth || 960, 320);
        const h = Math.max(container.clientHeight || 540, 240);
        ctx.clearRect(0, 0, w, h);
        for (const p of dust) {
          p.y -= p.vy;
          p.x += p.vx;
          p.twinkle += 0.032;
          if (p.y < -0.04) {
            p.y = 1.04;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;
          const a = Math.max(0.06, p.alpha * (0.65 + 0.35 * Math.sin(p.twinkle)));
          const px = p.x * w;
          const py = p.y * h;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, p.r * 3.4);
          grad.addColorStop(0, `rgba(255, 240, 194, ${a})`);
          grad.addColorStop(0.5, `rgba(212, 175, 55, ${a * 0.45})`);
          grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      raf2d = window.requestAnimationFrame(tick2d);
      return () => {
        disposed2d = true;
        window.cancelAnimationFrame(raf2d);
        window.removeEventListener('resize', resize2d);
      };
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'default'
      });
    } catch {
      return;
    }

    let disposed = false;
    let contextLost = false;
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
      size: 0.16,
      map: texture,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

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
      window.cancelAnimationFrame(rafId);
    };

    const onContextRestored = () => {
      contextLost = false;
    };

    window.addEventListener('resize', onResize);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const start = performance.now();
    let lastDraw = 0;
    const minFrameMs = caps.isSoftwareGl ? 1000 / 20 : 1000 / 40;

    const tick = (now: number) => {
      if (disposed || contextLost || !renderer) return;
      rafId = window.requestAnimationFrame(tick);
      if (document.visibilityState === 'hidden') return;
      if (now - lastDraw < minFrameMs) return;
      lastDraw = now;

      const t = (now - start) * 0.001;
      const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = attr.getY(i) + 0.0045 * drifts[i];
        if (y > 3.6) y = -3.6;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
      points.rotation.y = Math.sin(t * 0.2) * 0.08;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      renderer?.dispose();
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

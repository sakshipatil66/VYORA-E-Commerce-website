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
    if (!caps.supported || caps.isSoftwareGl) return;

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

import React, { useEffect, useRef, useState } from 'react';
import { detectWebGLCapabilities, getPrefersReducedMotion } from './webglUtils';

interface SilkShaderBackdropProps {
  className?: string;
  intensity?: number;
}

const SILK_VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SILK_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uIntensity;
  varying vec2 vUv;

  float silkWave(vec2 p, float t) {
    float w1 = sin(p.x * 4.2 + t * 0.65 + sin(p.y * 3.1 - t * 0.45));
    float w2 = cos(p.y * 5.6 - t * 0.52 + sin(p.x * 2.7 + t * 0.38));
    float w3 = sin((p.x + p.y) * 6.4 + t * 0.32);
    return (w1 * 0.48 + w2 * 0.34 + w3 * 0.18);
  }

  void main() {
    vec2 uv = vUv;
    vec2 mouseOffset = (uMouse - 0.5) * 0.25;
    float fold = silkWave(uv + mouseOffset * 0.5, uTime);
    float fineRipple = silkWave(uv * 2.1 - mouseOffset, uTime * 1.15);

    float sheen = smoothstep(0.22, 0.92, fold * 0.5 + 0.5);
    float zariHighlight = pow(max(0.0, fineRipple * 0.5 + 0.5), 5.0);

    vec3 deepBurgundy = vec3(0.11, 0.015, 0.04);
    vec3 royalCrimson = vec3(0.32, 0.055, 0.13);
    vec3 roseSilk = vec3(0.46, 0.09, 0.20);
    vec3 antiqueGold = vec3(0.83, 0.68, 0.24);

    vec3 col = mix(deepBurgundy, royalCrimson, sheen);
    col = mix(col, roseSilk, smoothstep(0.55, 0.95, sheen) * 0.55);
    col += antiqueGold * zariHighlight * 0.32 * uIntensity;

    // Subtle Banarasi zari thread micro-weft
    float weft = sin(uv.y * 180.0 + fold * 3.0) * 0.5 + 0.5;
    col += antiqueGold * weft * 0.025 * sheen * uIntensity;

    // Vignette framing
    float dist = length(uv - vec2(0.5));
    col *= smoothstep(1.05, 0.28, dist);

    gl_FragColor = vec4(col, 0.92);
  }
`;

export const SilkShaderBackdrop: React.FC<SilkShaderBackdropProps> = ({
  className = '',
  intensity = 1.0
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [webglActive, setWebglActive] = useState(false);

  useEffect(() => {
    const reduced = getPrefersReducedMotion();
    const wrapper = wrapperRef.current;
    const container = hostRef.current;
    if (reduced || !container) {
      setWebglActive(false);
      return;
    }

    const caps = detectWebGLCapabilities();
    if (!caps.supported || caps.isSoftwareGl) {
      setWebglActive(false);
      return;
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
          setWebglActive(false);
          return;
        }

        let contextLost = false;
        let inViewport = true;
        let rafId = 0;

        const width = Math.max(container.clientWidth || 640, 240);
        const height = Math.max(container.clientHeight || 360, 180);

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.isSoftwareGl ? 1 : 1.5));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;

        const canvas = renderer.domElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(canvas);
        setWebglActive(true);

        const scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        const uniforms = {
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(0.5, 0.5) },
          uIntensity: { value: intensity }
        };

        const geometry = new THREE.PlaneGeometry(2, 2);
        const material = new THREE.ShaderMaterial({
          vertexShader: SILK_VERTEX_SHADER,
          fragmentShader: SILK_FRAGMENT_SHADER,
          uniforms,
          transparent: true,
          depthWrite: false
        });

        const mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        const pointerHost = wrapper?.parentElement ?? container;
        let cachedRect: DOMRect | null = null;
        const invalidateRect = () => {
          cachedRect = null;
        };

        const onPointerEnter = () => {
          if (!inViewport) return;
          cachedRect = pointerHost.getBoundingClientRect();
        };

        const onPointerMove = (e: PointerEvent) => {
          if (!inViewport || e.pointerType === 'touch') return;
          if (!cachedRect) {
            cachedRect = pointerHost.getBoundingClientRect();
          }
          if (cachedRect.width <= 0 || cachedRect.height <= 0) return;
          uniforms.uMouse.value.x = THREE.MathUtils.clamp((e.clientX - cachedRect.left) / cachedRect.width, 0, 1);
          uniforms.uMouse.value.y = THREE.MathUtils.clamp(1 - (e.clientY - cachedRect.top) / cachedRect.height, 0, 1);
        };

        const onPointerLeave = () => {
          invalidateRect();
        };

        const start = performance.now();
        let lastDraw = 0;
        const minFrameMs = caps.isSoftwareGl ? 1000 / 20 : 1000 / 45;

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
            uniforms.uTime.value = (now - start) * 0.001;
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
          invalidateRect();
          if (disposed || !renderer || !container) return;
          const w = Math.max(container.clientWidth || 640, 240);
          const h = Math.max(container.clientHeight || 360, 180);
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
                  invalidateRect();
                  if (canRun()) {
                    startLoop();
                  } else {
                    stopLoop();
                  }
                },
                { rootMargin: '120px 0px', threshold: 0.01 }
              )
            : null;

        pointerHost.addEventListener('pointerenter', onPointerEnter, { passive: true });
        pointerHost.addEventListener('pointermove', onPointerMove, { passive: true });
        pointerHost.addEventListener('pointerleave', onPointerLeave, { passive: true });
        pointerHost.addEventListener('pointercancel', onPointerLeave, { passive: true });
        window.addEventListener('resize', onResize);
        window.addEventListener('scroll', invalidateRect, { passive: true });
        document.addEventListener('visibilitychange', onVisibilityChange);
        canvas.addEventListener('webglcontextlost', onContextLost);
        canvas.addEventListener('webglcontextrestored', onContextRestored);
        observer?.observe(wrapper ?? container);

        startLoop();

        cleanupWebgl = () => {
          stopLoop();
          observer?.disconnect();
          pointerHost.removeEventListener('pointerenter', onPointerEnter);
          pointerHost.removeEventListener('pointermove', onPointerMove);
          pointerHost.removeEventListener('pointerleave', onPointerLeave);
          pointerHost.removeEventListener('pointercancel', onPointerLeave);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('scroll', invalidateRect);
          document.removeEventListener('visibilitychange', onVisibilityChange);
          canvas.removeEventListener('webglcontextlost', onContextLost);
          canvas.removeEventListener('webglcontextrestored', onContextRestored);
          geometry.dispose();
          material.dispose();
          renderer?.dispose();
        };
      })
      .catch(() => {
        if (!disposed) {
          setWebglActive(false);
        }
      });

    return () => {
      disposed = true;
      cleanupWebgl?.();
    };
  }, [intensity]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {/* Animated fallback luxury silk gradient (respects prefers-reduced-motion via CSS) */}
      <div
        className={`absolute -inset-6 vyora-silk-sheen bg-[radial-gradient(ellipse_at_top_left,rgba(122,20,56,0.58),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(212,175,55,0.22),transparent_55%),linear-gradient(135deg,#22050B_0%,#3D0A16_50%,#1C0308_100%)] transition-opacity duration-500 ${
          webglActive ? 'opacity-0' : 'opacity-100'
        }`}
      />
      {/* WebGL Banarasi silk shader host */}
      <div ref={hostRef} className="absolute inset-0" />
    </div>
  );
};

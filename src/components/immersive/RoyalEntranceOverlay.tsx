import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import {
  createRadialGlowTexture,
  detectWebGLCapabilities,
  getPrefersReducedMotion
} from './webglUtils';

interface RoyalEntranceOverlayProps {
  open: boolean;
  onComplete: () => void;
}

interface DustParticle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  twinkle: number;
}

export const RoyalEntranceOverlay: React.FC<RoyalEntranceOverlayProps> = ({
  open,
  onComplete
}) => {
  const webglContainerRef = useRef<HTMLDivElement>(null);
  const dustCanvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'entering' | 'opening' | 'fading'>('entering');
  const [webglReady, setWebglReady] = useState(false);
  const reducedMotion = getPrefersReducedMotion();

  useEffect(() => {
    if (!open) return;

    setPhase('entering');
    const openTimer = window.setTimeout(() => {
      setPhase('opening');
    }, reducedMotion ? 100 : 320);

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, reducedMotion ? 500 : 2150);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, reducedMotion ? 740 : 2750);

    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [open, onComplete, reducedMotion]);

  // Immediate 2D Canvas floating golden particles (0ms startup latency)
  useEffect(() => {
    if (!open || reducedMotion) return;
    const canvas = dustCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(window.innerWidth, 320);
      const h = Math.max(window.innerHeight, 320);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = window.innerWidth < 640 ? 28 : 54;
    const particles: DustParticle[] = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.9 + Math.random() * 2.1,
      vy: -(0.28 + Math.random() * 0.55),
      vx: (Math.random() - 0.5) * 0.25,
      alpha: 0.25 + Math.random() * 0.65,
      twinkle: Math.random() * Math.PI * 2
    }));

    const render = () => {
      if (disposed) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.twinkle += 0.045;
        if (p.y < -12) {
          p.y = h + 12;
          p.x = Math.random() * w;
        }
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const glowAlpha = Math.max(0.08, p.alpha * (0.65 + 0.35 * Math.sin(p.twinkle)));
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.4);
        grad.addColorStop(0, `rgba(255, 236, 179, ${glowAlpha})`);
        grad.addColorStop(0.5, `rgba(212, 175, 55, ${glowAlpha * 0.55})`);
        grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open, reducedMotion]);

  // Progressive Three.js 3D Royal Arch doors (lightweight GPU scene without blocking PMREM stalls)
  useEffect(() => {
    if (!open || reducedMotion) {
      setWebglReady(false);
      return;
    }

    const container = webglContainerRef.current;
    if (!container) return;

    const caps = detectWebGLCapabilities();
    if (!caps.supported) {
      setWebglReady(false);
      return;
    }

    let disposed = false;
    let cleanupWebgl: (() => void) | null = null;

    import('three')
      .then((THREE) => {
        if (disposed || !webglContainerRef.current) return;

        const width = Math.max(container.clientWidth || window.innerWidth, 320);
        const height = Math.max(container.clientHeight || window.innerHeight, 320);

        let renderer: InstanceType<typeof THREE.WebGLRenderer> | null = null;
        try {
          renderer = new THREE.WebGLRenderer({
            antialias: !caps.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance'
          });
        } catch {
          setWebglReady(false);
          return;
        }

        const dprCap = caps.isSoftwareGl ? 1 : 2;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.18;

        const canvas = renderer.domElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        container.innerHTML = '';
        container.appendChild(canvas);
        setWebglReady(true);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x1b0409, 0.065);

        const aspect = width / height;
        const cameraStartZ = aspect < 1 ? Math.min(15.2, 8.6 / Math.max(aspect, 0.56)) : 8.6;
        const camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 45);
        camera.position.set(0, 0.35, cameraStartZ);

        scene.add(new THREE.HemisphereLight(0xffe6a3, 0x2d0710, 1.55));
        scene.add(new THREE.AmbientLight(0x4a1622, 1.25));
        const keyLight = new THREE.DirectionalLight(0xffdf9a, 2.5);
        keyLight.position.set(4, 6, 7);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xd4af37, 1.2);
        rimLight.position.set(-5, -2, 4);
        scene.add(rimLight);

        const sanctuaryGlow = new THREE.PointLight(0xffcf6e, 7.5, 16, 1.6);
        sanctuaryGlow.position.set(0, 0.8, -1.6);
        scene.add(sanctuaryGlow);

        const goldMat = new THREE.MeshStandardMaterial({
          color: 0xd8b454,
          metalness: 0.78,
          roughness: 0.26
        });
        const deepBurgundyMat = new THREE.MeshStandardMaterial({
          color: 0x2d0710,
          metalness: 0.15,
          roughness: 0.65
        });
        const velvetPanelMat = new THREE.MeshStandardMaterial({
          color: 0x450b18,
          metalness: 0.2,
          roughness: 0.78
        });

        const geometriesToDispose: InstanceType<typeof THREE.BufferGeometry>[] = [];
        const materialsToDispose: InstanceType<typeof THREE.Material>[] = [
          goldMat,
          deepBurgundyMat,
          velvetPanelMat
        ];
        const texturesToDispose: InstanceType<typeof THREE.Texture>[] = [];

        const archGroup = new THREE.Group();
        scene.add(archGroup);

        const pillarGeo = new THREE.BoxGeometry(0.45, 5.1, 0.55);
        const lintelGeo = new THREE.BoxGeometry(4.4, 0.42, 0.62);
        const crownRingGeo = new THREE.TorusGeometry(1.72, 0.12, 16, 48, Math.PI);
        const doorGeo = new THREE.BoxGeometry(1.7, 4.7, 0.14);
        const trimGeo = new THREE.BoxGeometry(1.42, 4.3, 0.17);
        geometriesToDispose.push(pillarGeo, lintelGeo, crownRingGeo, doorGeo, trimGeo);

        const leftPillar = new THREE.Mesh(pillarGeo, deepBurgundyMat);
        leftPillar.position.set(-1.95, 0.1, 0);
        const rightPillar = new THREE.Mesh(pillarGeo, deepBurgundyMat);
        rightPillar.position.set(1.95, 0.1, 0);
        const lintel = new THREE.Mesh(lintelGeo, goldMat);
        lintel.position.set(0, 2.8, 0);
        const crownArch = new THREE.Mesh(crownRingGeo, goldMat);
        crownArch.position.set(0, 1.35, 0.18);
        archGroup.add(leftPillar, rightPillar, lintel, crownArch);

        const leftDoorPivot = new THREE.Group();
        leftDoorPivot.position.set(-1.72, 0, 0.08);
        const leftDoorBody = new THREE.Mesh(doorGeo, velvetPanelMat);
        leftDoorBody.position.x = 0.85;
        const leftDoorFrame = new THREE.Mesh(trimGeo, goldMat);
        leftDoorFrame.position.x = 0.85;
        leftDoorFrame.scale.set(0.95, 0.95, 0.6);
        leftDoorPivot.add(leftDoorBody, leftDoorFrame);
        scene.add(leftDoorPivot);

        const rightDoorPivot = new THREE.Group();
        rightDoorPivot.position.set(1.72, 0, 0.08);
        const rightDoorBody = new THREE.Mesh(doorGeo, velvetPanelMat);
        rightDoorBody.position.x = -0.85;
        const rightDoorFrame = new THREE.Mesh(trimGeo, goldMat);
        rightDoorFrame.position.x = -0.85;
        rightDoorFrame.scale.set(0.95, 0.95, 0.6);
        rightDoorPivot.add(rightDoorBody, rightDoorFrame);
        scene.add(rightDoorPivot);

        const particleCount = caps.isSoftwareGl ? 40 : 100;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const speeds = new Float32Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 9.5;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 6.0;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 7.0 + 1.2;
          speeds[i] = 0.25 + Math.random() * 0.65;
        }
        particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometriesToDispose.push(particleGeo);

        const spriteTex = new THREE.CanvasTexture(createRadialGlowTexture());
        spriteTex.colorSpace = THREE.SRGBColorSpace;
        texturesToDispose.push(spriteTex);

        const particleMat = new THREE.PointsMaterial({
          size: 0.16,
          map: spriteTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        materialsToDispose.push(particleMat);

        const particles = new THREE.Points(particleGeo, particleMat);
        scene.add(particles);

        let rafId = 0;
        let contextLost = false;
        const startTime = performance.now();

        const handleResize = () => {
          if (disposed || !renderer || !container) return;
          const w = Math.max(container.clientWidth || window.innerWidth, 320);
          const h = Math.max(container.clientHeight || window.innerHeight, 320);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };

        const handleContextLost = (e: Event) => {
          e.preventDefault();
          contextLost = true;
          window.cancelAnimationFrame(rafId);
        };

        canvas.addEventListener('webglcontextlost', handleContextLost);
        window.addEventListener('resize', handleResize);

        const animate = (now: number) => {
          if (disposed || contextLost || !renderer) return;
          rafId = window.requestAnimationFrame(animate);

          const elapsedSec = (now - startTime) / 1000;
          const doorProgress = Math.min(1, Math.max(0, (elapsedSec - 0.08) / 1.25));
          const easedDoor = 1 - Math.pow(1 - doorProgress, 3);

          leftDoorPivot.rotation.y = -easedDoor * (Math.PI * 0.54);
          rightDoorPivot.rotation.y = easedDoor * (Math.PI * 0.54);

          const currentAspect = camera.aspect || 1;
          const startZ = currentAspect < 1 ? Math.min(15.2, 8.6 / Math.max(currentAspect, 0.56)) : 8.6;
          camera.position.z = startZ - easedDoor * 3.5;
          camera.position.y = 0.35 - easedDoor * 0.12;
          camera.lookAt(0, 0.2, 0);

          sanctuaryGlow.intensity = 5.5 + easedDoor * 6.5;

          const posAttr = particleGeo.getAttribute('position') as InstanceType<typeof THREE.BufferAttribute>;
          for (let i = 0; i < particleCount; i++) {
            let y = posAttr.getY(i) + 0.008 * speeds[i];
            if (y > 3.2) y = -3.0;
            posAttr.setY(i, y);
          }
          posAttr.needsUpdate = true;
          particles.rotation.y = elapsedSec * 0.05;

          renderer.render(scene, camera);
        };

        rafId = window.requestAnimationFrame(animate);

        cleanupWebgl = () => {
          window.cancelAnimationFrame(rafId);
          window.removeEventListener('resize', handleResize);
          canvas.removeEventListener('webglcontextlost', handleContextLost);
          geometriesToDispose.forEach((g) => g.dispose());
          materialsToDispose.forEach((m) => m.dispose());
          texturesToDispose.forEach((t) => t.dispose());
          renderer?.dispose();
        };
      })
      .catch(() => {
        setWebglReady(false);
      });

    return () => {
      disposed = true;
      cleanupWebgl?.();
    };
  }, [open, reducedMotion]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="VYORA Royal Entrance Reveal"
      data-testid="vyora-royal-entrance"
      className={`pointer-events-none fixed inset-0 z-[85] overflow-hidden bg-gradient-to-b from-[#170308] via-[#2A060F] to-[#120205] transition-all duration-500 ease-out ${
        phase === 'fading' ? 'opacity-0 scale-105' : 'opacity-100 scale-100'
      }`}
    >
      {/* Silk-inspired shifting luminous backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-12 vyora-silk-sheen"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 30% 35%, rgba(122, 20, 56, 0.55) 0%, transparent 65%), radial-gradient(ellipse 65% 55% at 72% 62%, rgba(212, 175, 55, 0.18) 0%, transparent 65%)'
        }}
      />

      {/* Soft centered sanctuary glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          phase === 'opening' ? 'opacity-100' : 'opacity-65'
        }`}
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(243, 215, 125, 0.25) 0%, rgba(212, 175, 55, 0.09) 34%, transparent 66%)'
        }}
      />

      {/* Persistent Architectural Gold Threshold Arch (smoothly layered behind WebGL) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none flex items-center justify-center transition-opacity duration-500 ${
          webglReady ? 'opacity-35' : 'opacity-100'
        }`}
      >
        <div className="w-[300px] sm:w-[440px] h-[410px] sm:h-[520px] rounded-t-full border border-[#D4AF37]/45 bg-gradient-to-b from-[#4A0E17]/30 via-[#22050B]/55 to-transparent shadow-[0_0_95px_rgba(212,175,55,0.2)]" />
      </div>

      {/* Progressive 3D WebGL Palace Gateway Canvas (fades in cleanly without popping) */}
      <div
        ref={webglContainerRef}
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Immediate floating golden dust particles */}
      {!reducedMotion && (
        <canvas
          ref={dustCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
        />
      )}

      {/* Centered VYORA Crest with Antique-Gold Light Sweep & Skip Button */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-4 py-8 sm:py-12 text-center pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#22050B]/85 px-4 py-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E4C986] shadow-md">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>VYORA · The Royal Threshold</span>
        </div>

        <div
          className={`vyora-crest-reveal relative max-w-lg space-y-4 px-8 py-9 rounded-3xl overflow-hidden border border-[#D4AF37]/30 bg-[#1B0409]/55 backdrop-blur-sm shadow-[0_24px_80px_rgba(0,0,0,0.55)] vyora-gold-sweep transition-all duration-700 ease-out ${
            phase === 'fading'
              ? 'opacity-0 scale-110'
              : phase === 'opening'
                ? 'opacity-100 scale-103'
                : 'opacity-100 scale-100'
          }`}
        >
          <div className="mx-auto w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-gradient-to-br from-[#6D1333] via-[#4A0E17] to-[#24040C] border-2 border-[#D4AF37]/85 flex items-center justify-center text-[#F3D77D] font-serif text-4xl sm:text-5xl font-bold shadow-[0_0_55px_rgba(212,175,55,0.45)]">
            V
          </div>
          <p className="font-serif text-4xl sm:text-6xl font-bold tracking-[0.18em] text-white drop-shadow-[0_4px_24px_rgba(212,175,55,0.3)]">
            VYORA
          </p>
          <div className="mx-auto w-24 h-px bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
          <p className="text-[11px] sm:text-xs text-[#F3D77D]/95 uppercase tracking-[0.28em] font-medium">
            Indian Heritage &amp; Contemporary Luxury
          </p>
        </div>

        <div className="pointer-events-auto">
          <button
            type="button"
            data-testid="skip-royal-entrance"
            onClick={onComplete}
            className="vyora-btn-press inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/65 bg-[#2A0710]/90 hover:bg-[#D4AF37] text-[#FAF7F5] hover:text-[#1E040A] px-5 py-2.5 text-xs font-semibold tracking-wide shadow-lg whitespace-nowrap cursor-pointer"
          >
            <span>Skip Intro · Enter Storefront</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

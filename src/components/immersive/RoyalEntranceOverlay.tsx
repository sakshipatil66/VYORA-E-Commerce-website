import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import {
  detectWebGLCapabilities,
  getPrefersReducedMotion
} from './webglUtils';

interface RoyalEntranceOverlayProps {
  open: boolean;
  onComplete: () => void;
}

export const RoyalEntranceOverlay: React.FC<RoyalEntranceOverlayProps> = ({
  open,
  onComplete
}) => {
  const webglContainerRef = useRef<HTMLDivElement>(null);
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

  // Progressive Three.js 3D Royal Arch doors (lightweight GPU scene without particles or glow bloom)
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

        const rimLight = new THREE.DirectionalLight(0xe5d3b3, 0.85);
        rimLight.position.set(-5, -2, 4);
        scene.add(rimLight);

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
      {/* Persistent Architectural Gold Threshold Arch (smoothly layered behind WebGL) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none flex items-center justify-center transition-opacity duration-500 ${
          webglReady ? 'opacity-35' : 'opacity-100'
        }`}
      >
        <div className="w-[300px] sm:w-[440px] h-[410px] sm:h-[520px] rounded-t-full border border-[#C9A24B]/45 bg-gradient-to-b from-[#4A0E17]/30 via-[#22050B]/55 to-transparent" />
      </div>

      {/* Progressive 3D WebGL Palace Gateway Canvas (fades in cleanly without popping) */}
      <div
        ref={webglContainerRef}
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Centered VYORA Crest & Skip Button */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-4 py-8 sm:py-12 text-center pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#C9A24B]/40 bg-[#22050B]/85 px-4 py-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E4C986] shadow-md">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>VYORA · The Royal Threshold</span>
        </div>

        <div
          className={`vyora-crest-reveal relative max-w-lg space-y-4 px-8 py-9 rounded-3xl overflow-hidden border border-[#C9A24B]/30 bg-[#1B0409]/70 backdrop-blur-sm shadow-[0_24px_80px_rgba(0,0,0,0.55)] transition-all duration-700 ease-out ${
            phase === 'fading'
              ? 'opacity-0 scale-110'
              : phase === 'opening'
                ? 'opacity-100 scale-103'
                : 'opacity-100 scale-100'
          }`}
        >
          <div className="mx-auto w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-gradient-to-br from-[#6D1333] via-[#4A0E17] to-[#24040C] border border-[#C9A24B]/75 flex items-center justify-center text-[#E4C986] font-serif text-4xl sm:text-5xl font-bold shadow-lg">
            V
          </div>
          <p className="font-serif text-4xl sm:text-6xl font-bold tracking-[0.18em] text-white">
            VYORA
          </p>
          <div className="mx-auto w-24 h-px bg-[#C9A24B]/60" />
          <p className="text-[11px] sm:text-xs text-[#E4C986] uppercase tracking-[0.28em] font-medium">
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

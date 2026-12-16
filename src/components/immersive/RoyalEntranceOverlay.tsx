import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

export const RoyalEntranceOverlay: React.FC<RoyalEntranceOverlayProps> = ({
  open,
  onComplete
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'entering' | 'opening' | 'fading'>('entering');
  const [webglReady, setWebglReady] = useState(false);
  const reducedMotion = getPrefersReducedMotion();

  useEffect(() => {
    if (!open) return;

    setPhase('entering');
    const openTimer = window.setTimeout(() => {
      setPhase('opening');
    }, reducedMotion ? 160 : 520);

    const fadeTimer = window.setTimeout(() => {
      setPhase('fading');
    }, reducedMotion ? 580 : 2150);

    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, reducedMotion ? 860 : 2750);

    return () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [open, onComplete, reducedMotion]);

  useEffect(() => {
    if (!open || reducedMotion) {
      setWebglReady(false);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const caps = detectWebGLCapabilities();
    if (!caps.supported) {
      setWebglReady(false);
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envRenderTarget: THREE.WebGLRenderTarget | null = null;
    let rafId = 0;
    let disposed = false;
    let contextLost = false;

    const width = Math.max(container.clientWidth || window.innerWidth, 320);
    const height = Math.max(container.clientHeight || window.innerHeight, 320);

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
    renderer.shadowMap.enabled = !caps.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

    if (!caps.isSoftwareGl) {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envRenderTarget.texture;
      roomEnv.dispose();
    } else {
      const hemi = new THREE.HemisphereLight(0xffe6a3, 0x2d0710, 1.45);
      scene.add(hemi);
    }

    // Three-point warm palace lighting
    const ambientLight = new THREE.AmbientLight(0x4a1622, 1.3);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffdf9a, 2.8);
    keyLight.position.set(4, 6, 7);
    if (!caps.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
    }
    scene.add(keyLight);

    const sanctuaryGlow = new THREE.PointLight(0xffcf6e, 7.5, 16, 1.6);
    sanctuaryGlow.position.set(0, 0.8, -1.6);
    scene.add(sanctuaryGlow);

    const rimLight = new THREE.SpotLight(0xd4af37, 3.2, 18, Math.PI / 4, 0.45);
    rimLight.position.set(-4.5, 4.5, 4);
    scene.add(rimLight);

    // Materials
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xd8b454,
      metalness: 0.9,
      roughness: 0.24,
      envMapIntensity: 1.35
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

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x160307,
      metalness: 0.35,
      roughness: 0.42
    });

    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [
      goldMat,
      deepBurgundyMat,
      velvetPanelMat,
      floorMat
    ];
    const texturesToDispose: THREE.Texture[] = [];

    // Marble palace floor
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    geometriesToDispose.push(floorGeo);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.4;
    floor.receiveShadow = true;
    scene.add(floor);

    // Architectural Royal Arch Frame
    const archGroup = new THREE.Group();
    scene.add(archGroup);

    const pillarGeo = new THREE.BoxGeometry(0.45, 5.1, 0.55);
    const capitalGeo = new THREE.BoxGeometry(0.68, 0.28, 0.68);
    const lintelGeo = new THREE.BoxGeometry(4.4, 0.42, 0.62);
    const crownRingGeo = new THREE.TorusGeometry(1.72, 0.12, 16, 48, Math.PI);
    const finialGeo = new THREE.OctahedronGeometry(0.24, 0);
    geometriesToDispose.push(pillarGeo, capitalGeo, lintelGeo, crownRingGeo, finialGeo);

    const leftPillar = new THREE.Mesh(pillarGeo, deepBurgundyMat);
    leftPillar.position.set(-1.95, 0.1, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, deepBurgundyMat);
    rightPillar.position.set(1.95, 0.1, 0);
    archGroup.add(leftPillar, rightPillar);

    const leftGoldBase = new THREE.Mesh(capitalGeo, goldMat);
    leftGoldBase.position.set(-1.95, -2.25, 0);
    const rightGoldBase = new THREE.Mesh(capitalGeo, goldMat);
    rightGoldBase.position.set(1.95, -2.25, 0);
    const leftGoldCap = new THREE.Mesh(capitalGeo, goldMat);
    leftGoldCap.position.set(-1.95, 2.55, 0);
    const rightGoldCap = new THREE.Mesh(capitalGeo, goldMat);
    rightGoldCap.position.set(1.95, 2.55, 0);
    archGroup.add(leftGoldBase, rightGoldBase, leftGoldCap, rightGoldCap);

    const lintel = new THREE.Mesh(lintelGeo, goldMat);
    lintel.position.set(0, 2.8, 0);
    archGroup.add(lintel);

    const crownArch = new THREE.Mesh(crownRingGeo, goldMat);
    crownArch.position.set(0, 1.35, 0.18);
    archGroup.add(crownArch);

    const crownFinial = new THREE.Mesh(finialGeo, goldMat);
    crownFinial.position.set(0, 3.35, 0.18);
    archGroup.add(crownFinial);

    // Twin Swinging Palace Doors (hinged at outer jambs)
    const doorGeo = new THREE.BoxGeometry(1.7, 4.7, 0.14);
    const trimGeo = new THREE.BoxGeometry(1.42, 4.3, 0.17);
    const medallionGeo = new THREE.TorusGeometry(0.26, 0.035, 10, 28);
    geometriesToDispose.push(doorGeo, trimGeo, medallionGeo);

    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-1.72, 0.0, 0.08);
    const leftDoorBody = new THREE.Mesh(doorGeo, velvetPanelMat);
    leftDoorBody.position.x = 0.85;
    const leftDoorFrame = new THREE.Mesh(trimGeo, goldMat);
    leftDoorFrame.position.x = 0.85;
    leftDoorFrame.scale.set(0.95, 0.95, 0.6);
    const leftInnerVelvet = new THREE.Mesh(doorGeo, velvetPanelMat);
    leftInnerVelvet.position.set(0.85, 0, 0.02);
    leftInnerVelvet.scale.set(0.76, 0.86, 0.85);
    const leftKnob = new THREE.Mesh(medallionGeo, goldMat);
    leftKnob.position.set(1.42, 0.05, 0.1);
    leftDoorPivot.add(leftDoorBody, leftDoorFrame, leftInnerVelvet, leftKnob);
    scene.add(leftDoorPivot);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(1.72, 0.0, 0.08);
    const rightDoorBody = new THREE.Mesh(doorGeo, velvetPanelMat);
    rightDoorBody.position.x = -0.85;
    const rightDoorFrame = new THREE.Mesh(trimGeo, goldMat);
    rightDoorFrame.position.x = -0.85;
    rightDoorFrame.scale.set(0.95, 0.95, 0.6);
    const rightInnerVelvet = new THREE.Mesh(doorGeo, velvetPanelMat);
    rightInnerVelvet.position.set(-0.85, 0, 0.02);
    rightInnerVelvet.scale.set(0.76, 0.86, 0.85);
    const rightKnob = new THREE.Mesh(medallionGeo, goldMat);
    rightKnob.position.set(-1.42, 0.05, 0.1);
    rightDoorPivot.add(rightDoorBody, rightDoorFrame, rightInnerVelvet, rightKnob);
    scene.add(rightDoorPivot);

    // Soft-feathered Volumetric-Style Warm Golden Light Rays behind the threshold
    const rayCanvas = document.createElement('canvas');
    rayCanvas.width = 128;
    rayCanvas.height = 128;
    const rayCtx = rayCanvas.getContext('2d');
    if (rayCtx) {
      const grad = rayCtx.createRadialGradient(64, 58, 4, 64, 64, 62);
      grad.addColorStop(0, 'rgba(255, 232, 165, 0.72)');
      grad.addColorStop(0.42, 'rgba(229, 184, 82, 0.28)');
      grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
      rayCtx.fillStyle = grad;
      rayCtx.fillRect(0, 0, 128, 128);
    }
    const rayTex = new THREE.CanvasTexture(rayCanvas);
    rayTex.colorSpace = THREE.SRGBColorSpace;
    texturesToDispose.push(rayTex);

    const rayGeo = new THREE.PlaneGeometry(4.4, 6.6);
    geometriesToDispose.push(rayGeo);
    const rayMat = new THREE.MeshBasicMaterial({
      map: rayTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    materialsToDispose.push(rayMat);

    const rayLeft = new THREE.Mesh(rayGeo, rayMat);
    rayLeft.position.set(-0.35, 0.35, -0.95);
    rayLeft.rotation.z = -0.14;
    const rayRight = new THREE.Mesh(rayGeo, rayMat);
    rayRight.position.set(0.35, 0.35, -1.15);
    rayRight.rotation.z = 0.14;
    scene.add(rayLeft, rayRight);

    // Golden Dust Particle Field (zero 404 procedural canvas sprite)
    const particleCount = caps.isSoftwareGl ? 60 : 160;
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
      size: 0.18,
      map: spriteTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    materialsToDispose.push(particleMat);

    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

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

    const handleContextRestored = () => {
      contextLost = false;
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    window.addEventListener('resize', handleResize);

    const startTime = performance.now();
    let lastDraw = 0;
    const minFrameMs = caps.isSoftwareGl ? 1000 / 24 : 0;

    const animate = (now: number) => {
      if (disposed || contextLost || !renderer) return;
      rafId = window.requestAnimationFrame(animate);

      if (minFrameMs > 0 && now - lastDraw < minFrameMs) {
        return;
      }
      lastDraw = now;

      const elapsedSec = (now - startTime) / 1000;
      // Door opening eases smoothly over ~1.1s
      const doorProgress = Math.min(1, Math.max(0, (elapsedSec - 0.15) / 1.05));
      const easedDoor = 1 - Math.pow(1 - doorProgress, 3);

      leftDoorPivot.rotation.y = -easedDoor * (Math.PI * 0.54);
      rightDoorPivot.rotation.y = easedDoor * (Math.PI * 0.54);

      // Smooth dolly push-in toward the golden threshold
      const currentAspect = camera.aspect || 1;
      const startZ = currentAspect < 1 ? Math.min(15.2, 8.6 / Math.max(currentAspect, 0.56)) : 8.6;
      const pushDist = currentAspect < 1 ? 3.8 : 3.5;
      camera.position.z = startZ - easedDoor * pushDist;
      camera.position.y = 0.35 - easedDoor * 0.12;
      camera.lookAt(0, 0.2, 0);

      sanctuaryGlow.intensity = 5.5 + easedDoor * 7.0;
      rayMat.opacity = 0.28 + easedDoor * 0.36;

      // Gentle upward float for golden dust motes
      const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = posAttr.getY(i) + 0.008 * speeds[i];
        if (y > 3.2) y = -3.0;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
      particles.rotation.y = elapsedSec * 0.06;

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
      envRenderTarget?.dispose();
      pmremGenerator?.dispose();
      renderer?.dispose();
    };
  }, [open, reducedMotion]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="VYORA Royal Entrance Reveal"
      data-testid="vyora-royal-entrance"
      className={`pointer-events-none fixed inset-0 z-[85] overflow-hidden bg-gradient-to-b from-[#170308] via-[#28060E] to-[#140206] transition-opacity duration-500 ${
        phase === 'fading' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* 3D WebGL Palace Gateway Canvas (never covered by backdrop-filter) */}
      <div
        ref={containerRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
      />

      {/* Fallback architectural shimmer when WebGL or reduced motion disables 3D canvas */}
      {!webglReady && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex items-center justify-center"
        >
          <div className="w-[340px] sm:w-[460px] h-[440px] sm:h-[540px] rounded-t-full border-2 border-[#D4AF37]/45 bg-gradient-to-b from-[#4A0E17]/40 via-[#22050B]/70 to-transparent shadow-[0_0_90px_rgba(212,175,55,0.22)]" />
        </div>
      )}

      {/* Centered Monogram & Skip / Enter Control */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-4 py-8 sm:py-12 text-center pointer-events-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/35 bg-[#22050B]/85 px-4 py-1.5 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E4C986]">
          <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>VYORA · The Royal Threshold</span>
        </div>

        <div
          className={`max-w-lg space-y-4 transition-all duration-700 ${
            phase === 'entering'
              ? 'opacity-90 scale-98'
              : phase === 'opening'
                ? 'opacity-100 scale-105'
                : 'opacity-0 scale-110'
          }`}
        >
          <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-gradient-to-br from-[#5B112B] to-[#26050D] border-2 border-[#D4AF37]/75 flex items-center justify-center text-[#D4AF37] font-serif text-3xl sm:text-4xl font-bold shadow-[0_0_45px_rgba(212,175,55,0.35)]">
            V
          </div>
          <p className="font-serif text-3xl sm:text-5xl font-bold tracking-[0.14em] text-white">
            VYORA
          </p>
          <p className="text-xs sm:text-sm text-[#F3D77D]/90 uppercase tracking-[0.26em]">
            Indian Heritage &amp; Contemporary Luxury
          </p>
        </div>

        <div className="pointer-events-auto">
          <button
            type="button"
            data-testid="skip-royal-entrance"
            onClick={onComplete}
            className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-[#2A0710]/90 hover:bg-[#D4AF37] text-[#FAF7F5] hover:text-[#1E040A] px-5 py-2.5 text-xs font-semibold tracking-wide transition-colors cursor-pointer shadow-lg whitespace-nowrap"
          >
            <span>Enter Storefront</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

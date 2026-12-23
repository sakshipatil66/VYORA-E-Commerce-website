import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  LoaderCircle,
  RotateCw,
  Scale,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { ProductImage } from '../common/ProductImage';
import { detectWebGLCapabilities, getPrefersReducedMotion } from '../immersive/webglUtils';

interface ProductMedia3DViewerProps {
  productName: string;
  brand: string;
  category: string;
  badge?: string;
  selectedColor?: string;
  galleryImages: string[];
  activeImage: string;
  onSelectImage: (img: string) => void;
  model3dUrl?: string;
  isWishlisted: boolean;
  isCompared: boolean;
  onToggleWishlist: () => void;
  onToggleCompare: () => void;
}

type ViewerMode = 'studio' | 'angles' | '3d';

export const ProductMedia3DViewer: React.FC<ProductMedia3DViewerProps> = ({
  productName,
  brand,
  category,
  badge,
  selectedColor,
  galleryImages,
  activeImage,
  onSelectImage,
  model3dUrl,
  isWishlisted,
  isCompared,
  onToggleWishlist,
  onToggleCompare
}) => {
  const safeImages = Array.from(
    new Set((galleryImages.length > 0 ? galleryImages : [activeImage]).filter(Boolean))
  );
  const hasMultipleAngles = safeImages.length > 1;
  const hasModel3D = Boolean(model3dUrl && /\.(glb|gltf)(\?.*)?$/i.test(model3dUrl));

  const [mode, setMode] = useState<ViewerMode>('studio');
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 40 });
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [autoSpinAngles, setAutoSpinAngles] = useState(false);

  // 3D Viewer state (used only when verified model3dUrl is configured)
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelProgress, setModelProgress] = useState(0);
  const [modelError, setModelError] = useState<string | null>(null);
  const [autoRotate3D, setAutoRotate3D] = useState(!getPrefersReducedMotion());

  const dragStartX = useRef<number | null>(null);
  const activeIdx = Math.max(0, safeImages.indexOf(activeImage));

  // Reset zoom when switching images; reset mode if product loses 3D asset / multi-angle support
  useEffect(() => {
    if (mode === '3d' && !hasModel3D) setMode('studio');
    if (mode === 'angles' && !hasMultipleAngles) setMode('studio');
    setZoomed(false);
  }, [hasModel3D, hasMultipleAngles, mode, activeImage]);

  // Multi-angle auto-cycle in 'angles' mode
  useEffect(() => {
    if (mode !== 'angles' || !autoSpinAngles || !hasMultipleAngles || getPrefersReducedMotion()) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = (safeImages.indexOf(activeImage) + 1) % safeImages.length;
      onSelectImage(safeImages[next]);
    }, 1100);
    return () => window.clearInterval(timer);
  }, [mode, autoSpinAngles, hasMultipleAngles, safeImages, activeImage, onSelectImage]);

  // Keyboard navigation in Lightbox
  useEffect(() => {
    if (!isLightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLightboxOpen(false);
      } else if (e.key === 'ArrowRight' && safeImages.length > 1) {
        const next = (safeImages.indexOf(activeImage) + 1) % safeImages.length;
        onSelectImage(safeImages[next]);
      } else if (e.key === 'ArrowLeft' && safeImages.length > 1) {
        const prev = (safeImages.indexOf(activeImage) - 1 + safeImages.length) % safeImages.length;
        onSelectImage(safeImages[prev]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLightboxOpen, safeImages, activeImage, onSelectImage]);

  // Progressive Three.js GLTF/GLB Viewer (active only when verified model3dUrl exists & mode === '3d')
  useEffect(() => {
    if (mode !== '3d' || !hasModel3D || !model3dUrl) return;
    const host = canvasHostRef.current;
    if (!host) return;

    const caps = detectWebGLCapabilities();
    if (!caps.supported) {
      setModelError('WebGL is unavailable on this browser. Showing studio photography instead.');
      return;
    }

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !caps.isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch {
      setModelError('3D viewer could not initialize.');
      return;
    }

    let disposed = false;
    let contextLost = false;
    let rafId = 0;

    setModelLoading(true);
    setModelProgress(0);
    setModelError(null);

    const width = Math.max(host.clientWidth || 560, 280);
    const height = Math.max(host.clientHeight || 640, 320);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf5efea);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 3.2);
    cameraRef.current = camera;

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    if (!caps.isSoftwareGl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
    } else {
      const hemi = new THREE.HemisphereLight(0xfff5ea, 0x3b0b16, 1.35);
      scene.add(hemi);
    }

    const ambient = new THREE.AmbientLight(0xfff5ea, 0.9);
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2);
    key.position.set(3, 5, 4);
    const fill = new THREE.DirectionalLight(0xd4af37, 0.75);
    fill.position.set(-4, 2, -2);
    scene.add(ambient, key, fill);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 1.4;
    controls.maxDistance = 6.5;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.autoRotate = autoRotate3D;
    controls.autoRotateSpeed = 1.6;
    controlsRef.current = controls;

    let loadedRoot: THREE.Object3D | null = null;
    const manager = new THREE.LoadingManager();
    manager.onProgress = (_url, loaded, total) => {
      if (!disposed && total > 0) {
        setModelProgress(Math.round((loaded / total) * 100));
      }
    };

    const loader = new GLTFLoader(manager);
    loader.load(
      model3dUrl,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const normScale = 1.85 / maxDim;
        root.position.sub(center.multiplyScalar(normScale));
        root.scale.setScalar(normScale);
        scene.add(root);
        loadedRoot = root;
        setModelLoading(false);
      },
      undefined,
      () => {
        if (!disposed) {
          setModelLoading(false);
          setModelError('Could not load 3D asset. Switch back to Studio photography.');
        }
      }
    );

    const handleResize = () => {
      if (disposed || !renderer || !host) return;
      const w = Math.max(host.clientWidth || 560, 280);
      const h = Math.max(host.clientHeight || 640, 320);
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

    window.addEventListener('resize', handleResize);
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    let lastDraw = 0;
    const minFrameMs = caps.isSoftwareGl ? 1000 / 24 : 0;

    const animate = (now: number) => {
      if (disposed || contextLost || !renderer) return;
      rafId = window.requestAnimationFrame(animate);
      if (minFrameMs > 0 && now - lastDraw < minFrameMs) return;
      lastDraw = now;
      controls.update();
      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;

      if (loadedRoot) {
        loadedRoot.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry?.dispose();
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach((m) => {
              if (!m) return;
              Object.values(m).forEach((val) => {
                if (val instanceof THREE.Texture) val.dispose();
              });
              m.dispose();
            });
          }
        });
      }
      envTarget?.dispose();
      pmrem?.dispose();
      renderer?.dispose();
    };
  }, [mode, hasModel3D, model3dUrl]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate3D;
    }
  }, [autoRotate3D]);

  const handleReset3DView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 0.4, 3.2);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  const handlePointerZoomMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!zoomed || mode !== 'studio') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomOrigin({ x, y });
  };

  const handleScrubStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'angles' || !hasMultipleAngles) return;
    dragStartX.current = e.clientX;
    setAutoSpinAngles(false);
  };

  const handleScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'angles' || dragStartX.current === null || !hasMultipleAngles) return;
    const delta = e.clientX - dragStartX.current;
    if (Math.abs(delta) >= 34) {
      const step = delta > 0 ? 1 : -1;
      const next = (activeIdx + step + safeImages.length) % safeImages.length;
      onSelectImage(safeImages[next]);
      dragStartX.current = e.clientX;
    }
  };

  const handleScrubEnd = () => {
    dragStartX.current = null;
  };

  const displayAlt = selectedColor ? `${productName} — ${selectedColor}` : productName;

  return (
    <div className="space-y-4">
      {/* Main Interactive Inspection Frame */}
      <div
        onPointerMove={mode === 'studio' ? handlePointerZoomMove : handleScrubMove}
        onPointerDown={mode === 'angles' ? handleScrubStart : undefined}
        onPointerUp={mode === 'angles' ? handleScrubEnd : undefined}
        onPointerCancel={mode === 'angles' ? handleScrubEnd : undefined}
        onDragStart={(e) => {
          if (mode === 'angles') e.preventDefault();
        }}
        onPointerLeave={() => {
          handleScrubEnd();
          if (zoomed) setZoomed(false);
        }}
        className={`relative aspect-4/5 w-full bg-[#F5EFEA] rounded-2xl overflow-hidden border border-[#EBE4DD] shadow-xs group ${
          mode === 'angles'
            ? 'cursor-ew-resize touch-pan-y select-none [&_img]:pointer-events-none [&_img]:select-none'
            : mode === 'studio' && zoomed
              ? 'cursor-zoom-out'
              : ''
        }`}
      >
        {mode === '3d' && hasModel3D ? (
          <div className="relative w-full h-full">
            <div ref={canvasHostRef} className="w-full h-full" />
            {modelLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F5EFEA]/90 text-[#4A0E17] text-xs font-medium">
                <LoaderCircle className="w-6 h-6 animate-spin text-[#7A1438]" />
                <span>Loading 3D Inspection ({modelProgress}%)…</span>
              </div>
            )}
            {modelError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#F5EFEA] p-6 text-center">
                <p className="text-xs text-[#4A0E17] font-medium">{modelError}</p>
                <button
                  type="button"
                  onClick={() => setMode('studio')}
                  className="rounded-full bg-[#5B112B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                >
                  Return to Studio View
                </button>
              </div>
            )}
            {/* 3D Orbit Toolbar */}
            <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5 rounded-full bg-white/95 border border-[#E5D9CE] px-2.5 py-1.5 shadow-md text-[11px]">
              <button
                type="button"
                onClick={() => setAutoRotate3D((prev) => !prev)}
                className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                  autoRotate3D ? 'bg-[#5B112B] text-white' : 'text-[#4A0E17] hover:bg-[#FAF7F5]'
                }`}
              >
                {autoRotate3D ? 'Auto-Spin On' : 'Auto-Spin Off'}
              </button>
              <button
                type="button"
                onClick={handleReset3DView}
                className="px-2 py-0.5 rounded-full font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
              >
                Reset Angle
              </button>
            </div>
          </div>
        ) : (
          <motion.div
            key={activeImage}
            initial={{ opacity: 0.82 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={() => {
              if (mode === 'studio') setZoomed((prev) => !prev);
            }}
            className="w-full h-full"
          >
            <ProductImage
              src={activeImage}
              alt={displayAlt}
              category={category}
              label={brand}
              className={`w-full h-full object-cover object-top transition-transform duration-300 ${
                mode === 'studio' && zoomed ? 'scale-190' : 'group-hover:scale-104'
              }`}
              style={
                mode === 'studio' && zoomed
                  ? { transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%` }
                  : undefined
              }
            />
          </motion.div>
        )}

        {/* Product Badge */}
        {badge && (
          <div className="absolute top-4 left-4 bg-white/95 text-[#5B112B] text-xs font-semibold tracking-wider uppercase px-2.5 py-1 rounded-sm shadow-xs border border-[#EBE4DD]">
            {badge}
          </div>
        )}

        {/* Top-Right Wishlist & Compare Actions */}
        <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
          <button
            type="button"
            onClick={onToggleWishlist}
            aria-pressed={isWishlisted}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
            className="w-10 h-10 rounded-full bg-white/95 flex items-center justify-center text-neutral-700 hover:text-[#BE185D] hover:scale-108 active:scale-95 transition-all shadow-md cursor-pointer"
          >
            <Heart
              className={`w-5 h-5 transition-colors ${
                isWishlisted ? 'fill-[#BE185D] text-[#BE185D]' : ''
              }`}
            />
          </button>
          <button
            type="button"
            onClick={onToggleCompare}
            aria-pressed={isCompared}
            title={isCompared ? 'Remove from comparison' : 'Compare creation'}
            aria-label={isCompared ? `Remove ${productName} from comparison` : `Compare ${productName}`}
            className={`w-10 h-10 rounded-full flex items-center justify-center hover:scale-108 active:scale-95 transition-all shadow-md cursor-pointer ${
              isCompared ? 'bg-[#5B112B] text-white' : 'bg-white/95 text-neutral-700'
            }`}
          >
            <Scale className="w-5 h-5" />
          </button>
        </div>

        {/* Bottom Inspection Controls & Angle Scrubber Hint (non-overlapping on mobile) */}
        <div
          className={`absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center gap-2 ${
            mode === 'angles' && hasMultipleAngles ? 'justify-between' : 'justify-end'
          }`}
        >
          {mode === 'angles' && hasMultipleAngles && (
            <div className="pointer-events-none rounded-full bg-[#22050B]/85 text-[#F3D77D] px-3 py-1 text-[11px] font-medium whitespace-nowrap">
              Drag to rotate · Angle {activeIdx + 1} / {safeImages.length}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
            {mode === 'studio' && (
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Reset zoom' : 'Zoom image'}
                className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-[#5B112B] text-[#4A0E17] hover:text-white border border-[#E5D9CE] px-3 py-1.5 text-[11px] font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span>{zoomed ? '1x View' : 'Zoom'}</span>
              </button>
            )}

            {mode === 'angles' && hasMultipleAngles && (
              <button
                type="button"
                onClick={() => setAutoSpinAngles((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-sm transition-colors cursor-pointer ${
                  autoSpinAngles
                    ? 'bg-[#5B112B] text-white border-[#5B112B]'
                    : 'bg-white/95 text-[#4A0E17] border-[#E5D9CE] hover:bg-[#FAF7F5]'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{autoSpinAngles ? 'Pause Spin' : 'Auto Cycle'}</span>
              </button>
            )}

            {mode !== '3d' && (
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="Open full-screen inspection"
                className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border border-[#E5D9CE] px-3 py-1.5 text-[11px] font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Expand className="w-3.5 h-3.5" />
                <span>Inspect</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mode Switcher Bar + Thumbnails */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-full bg-[#EFE6DD] p-1">
          <button
            type="button"
            aria-pressed={mode === 'studio'}
            onClick={() => {
              setMode('studio');
              setAutoSpinAngles(false);
            }}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'studio'
                ? 'bg-white text-[#4A0E17] shadow-2xs'
                : 'text-[#5C493E] hover:text-[#2D0A11]'
            }`}
          >
            Studio Zoom
          </button>

          {hasMultipleAngles && (
            <button
              type="button"
              aria-pressed={mode === 'angles'}
              onClick={() => {
                setMode('angles');
                setZoomed(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'angles'
                  ? 'bg-white text-[#4A0E17] shadow-2xs'
                  : 'text-[#5C493E] hover:text-[#2D0A11]'
              }`}
            >
              <RotateCw className="w-3 h-3" />
              <span>360° Angles ({safeImages.length})</span>
            </button>
          )}

          {hasModel3D && (
            <button
              type="button"
              aria-pressed={mode === '3d'}
              onClick={() => {
                setMode('3d');
                setZoomed(false);
              }}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === '3d'
                  ? 'bg-[#5B112B] text-white shadow-2xs'
                  : 'text-[#5C493E] hover:text-[#2D0A11]'
              }`}
            >
              <Box className="w-3 h-3" />
              <span>Interactive 3D</span>
            </button>
          )}
        </div>

        <span className="text-[11px] text-neutral-500">
          {mode === '3d'
            ? 'Drag to orbit · Scroll to zoom'
            : mode === 'angles'
              ? 'Drag across frame or select thumbnails'
              : 'Click image to magnify detail'}
        </span>
      </div>

      {/* Multi-Angle Thumbnails */}
      {safeImages.length > 1 && (
        <div className="flex gap-3 overflow-x-auto pb-1">
          {safeImages.map((img, i) => (
            <button
              key={`${selectedColor || 'default'}-${i}`}
              type="button"
              aria-label={`View ${productName} angle ${i + 1}`}
              aria-pressed={activeImage === img}
              onClick={() => {
                onSelectImage(img);
                if (mode === '3d') setMode('studio');
              }}
              className={`w-20 h-24 rounded-lg overflow-hidden border-2 transition-all shrink-0 bg-[#F5EFEA] cursor-pointer ${
                activeImage === img
                  ? 'border-[#7A1438] shadow-sm scale-102'
                  : 'border-[#EBE4DD] hover:border-neutral-400'
              }`}
            >
              <ProductImage
                src={img}
                alt={`${productName} angle ${i + 1}`}
                category={category}
                compact
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Studio Lightbox (portaled to document.body) */}
      {isLightboxOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${productName} fullscreen inspection`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsLightboxOpen(false);
            }}
            className="fixed inset-0 z-[90] bg-[#140206]/96 flex flex-col items-center justify-center p-4 sm:p-8"
          >
            <div className="w-full max-w-4xl flex items-center justify-between text-white mb-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold">
                  {brand} · Detail Inspection
                  {safeImages.length > 1 ? ` (${activeIdx + 1} / ${safeImages.length})` : ''}
                </p>
                <h3 className="font-serif text-lg sm:text-xl font-bold">{productName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="Close fullscreen inspection"
                className="rounded-full bg-white/15 hover:bg-white/25 p-2 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative w-full max-w-3xl aspect-4/5 max-h-[76dvh] bg-[#22050B] rounded-2xl overflow-hidden border border-[#D4AF37]/35">
              <ProductImage
                src={activeImage}
                alt={displayAlt}
                category={category}
                className="w-full h-full object-contain bg-[#FAF7F5]"
              />

              {safeImages.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const prev = (activeIdx - 1 + safeImages.length) % safeImages.length;
                      onSelectImage(safeImages[prev]);
                    }}
                    aria-label="Previous product angle"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (activeIdx + 1) % safeImages.length;
                      onSelectImage(safeImages[next]);
                    }}
                    aria-label="Next product angle"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

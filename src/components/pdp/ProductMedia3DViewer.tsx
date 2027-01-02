import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { VYORA_EASE } from '../common/CinematicMotion';
import type * as THREE_NS from 'three';
import type { OrbitControls as OrbitControlsType } from 'three/addons/controls/OrbitControls.js';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Expand,
  Heart,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  Scale,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { ProductImage } from '../common/ProductImage';
import { detectWebGLCapabilities, getPrefersReducedMotion } from '../immersive/webglUtils';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';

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

type ModelErrorCategory =
  | 'webgl'
  | 'reduced_motion'
  | 'not_found'
  | 'unauthorized'
  | 'forbidden'
  | 'cors'
  | 'network'
  | 'invalid_model'
  | 'unknown';

interface ModelErrorState {
  category: ModelErrorCategory;
  title: string;
  message: string;
  canRetry: boolean;
}

const DEFAULT_CAM_POS = { x: 0, y: 0.35, z: 3.25 };
const DEFAULT_CAM_TARGET = { x: 0, y: 0, z: 0 };

function isCrossOriginUrl(url: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function extractHttpStatus(err: unknown): number | null {
  if (err && typeof err === 'object') {
    const response = (err as { response?: { status?: unknown } }).response;
    if (response && typeof response.status === 'number') {
      return response.status;
    }
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number') {
      return status;
    }
  }
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const match = message.match(/(?:responded with|status(?:\s*code)?|HTTP)\s*:?\s*(\d{3})\b/i);
  if (match) {
    const code = Number(match[1]);
    if (Number.isFinite(code)) return code;
  }
  return null;
}

function classifyModelLoadError(err: unknown, url: string): ModelErrorState {
  const status = extractHttpStatus(err);
  const rawMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';

  if (status === 404 || status === 410) {
    return {
      category: 'not_found',
      title: '3D Model Not Found',
      message: `The configured 3D asset returned HTTP ${status}. Verify the model URL or view Studio photography.`,
      canRetry: true
    };
  }

  if (status === 401) {
    return {
      category: 'unauthorized',
      title: 'Authorization Required',
      message:
        'The server requires authentication to load this 3D asset (HTTP 401). Sign in or check access credentials.',
      canRetry: true
    };
  }

  if (status === 403) {
    return {
      category: 'forbidden',
      title: 'Access Denied',
      message:
        'You do not have permission to load this 3D asset (HTTP 403). Check file access permissions.',
      canRetry: true
    };
  }

  if (status !== null && status >= 500) {
    return {
      category: 'network',
      title: '3D Asset Server Unavailable',
      message: `The model host returned HTTP ${status}. Please retry in a moment.`,
      canRetry: true
    };
  }

  if (
    err instanceof SyntaxError ||
    err instanceof RangeError ||
    /GLTFLoader|unsupported|invalid|unexpected token|magic|json|binary|parse|draco|meshopt|corrupt|version|buffer/i.test(
      rawMessage
    )
  ) {
    return {
      category: 'invalid_model',
      title: 'Invalid 3D Model File',
      message: 'The asset could not be parsed as a valid GLB/GLTF 3D model.',
      canRetry: true
    };
  }

  if (/cors|cross-origin|access-control/i.test(rawMessage)) {
    return {
      category: 'cors',
      title: 'Cross-Origin (CORS) Blocked',
      message: 'The external host blocked cross-origin loading. Enable CORS headers or serve the model locally.',
      canRetry: true
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      category: 'network',
      title: 'Network Offline',
      message: 'You appear to be offline. Reconnect and retry loading the 3D model.',
      canRetry: true
    };
  }

  if (
    err instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network|timeout/i.test(rawMessage)
  ) {
    if (isCrossOriginUrl(url)) {
      return {
        category: 'cors',
        title: 'CORS or Network Failure',
        message:
          'Unable to fetch the external 3D model. Browsers do not distinguish missing CORS headers from an unreachable host.',
        canRetry: true
      };
    }
    return {
      category: 'network',
      title: 'Network Error',
      message: 'The 3D model could not be downloaded due to a network interruption. Please retry.',
      canRetry: true
    };
  }

  return {
    category: 'unknown',
    title: 'Unable to Load 3D Model',
    message: 'Could not load this 3D asset. Retry or switch back to Studio photography.',
    canRetry: true
  };
}

function disposeObject3D(root: THREE_NS.Object3D, THREE: typeof THREE_NS): void {
  const disposedGeometries = new Set<THREE_NS.BufferGeometry>();
  const disposedMaterials = new Set<THREE_NS.Material>();
  const disposedTextures = new Set<THREE_NS.Texture>();

  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry && !disposedGeometries.has(child.geometry)) {
        disposedGeometries.add(child.geometry);
        child.geometry.dispose();
      }
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        if (!mat || disposedMaterials.has(mat)) return;
        disposedMaterials.add(mat);
        Object.values(mat).forEach((val) => {
          if (val instanceof THREE.Texture && !disposedTextures.has(val)) {
            disposedTextures.add(val);
            val.dispose();
          }
        });
        mat.dispose();
      });
    }
  });
}

function createContactShadowTexture(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(56, 8, 17, 0.28)');
    grad.addColorStop(0.45, 'rgba(56, 8, 17, 0.12)');
    grad.addColorStop(1, 'rgba(56, 8, 17, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return canvas;
}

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
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [autoSpinAngles, setAutoSpinAngles] = useState(false);
  const [heartFeedbackKey, setHeartFeedbackKey] = useState(0);

  const prefersReducedMotion = useReducedMotion();
  const studioFrameRef = useRef<HTMLDivElement>(null);
  const zoomOriginRef = useRef({ x: 50, y: 40 });
  const lightboxRef = useRef<HTMLDivElement>(null);
  const studioTouchStartXRef = useRef<number | null>(null);
  const lightboxTouchStartXRef = useRef<number | null>(null);

  useAccessibleDialog({
    isOpen: isLightboxOpen,
    containerRef: lightboxRef,
    onClose: () => setIsLightboxOpen(false)
  });

  // 3D Viewer state (used only when verified model3dUrl is configured)
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const threeRef = useRef<typeof THREE_NS | null>(null);
  const controlsRef = useRef<OrbitControlsType | null>(null);
  const cameraRef = useRef<THREE_NS.PerspectiveCamera | null>(null);
  const defaultCamPosRef = useRef<THREE_NS.Vector3 | null>(null);
  const desiredCamPosRef = useRef<THREE_NS.Vector3 | null>(null);
  const desiredTargetRef = useRef<THREE_NS.Vector3 | null>(null);
  const zoomDirRef = useRef<THREE_NS.Vector3 | null>(null);
  const isSoftwareGlRef = useRef(false);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelProgress, setModelProgress] = useState(0);
  const [modelError, setModelError] = useState<ModelErrorState | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [autoRotate3D, setAutoRotate3D] = useState(!getPrefersReducedMotion());

  const dragStartX = useRef<number | null>(null);
  const activeIdx = Math.max(0, safeImages.indexOf(activeImage));
  const prevIdxRef = useRef<number>(activeIdx);
  const slideDir = activeIdx >= prevIdxRef.current ? 1 : -1;

  useEffect(() => {
    prevIdxRef.current = activeIdx;
  }, [activeIdx]);

  // Reset zoom when switching images; reset mode if product loses 3D asset / multi-angle support
  useEffect(() => {
    if (mode === '3d' && !hasModel3D) setMode('studio');
    if (mode === 'angles' && !hasMultipleAngles) setMode('studio');
    setZoomed(false);
  }, [hasModel3D, hasMultipleAngles, mode, activeImage]);

  // Multi-angle auto-cycle in 'angles' mode (paused when tab is hidden)
  useEffect(() => {
    if (mode !== 'angles' || !autoSpinAngles || !hasMultipleAngles || getPrefersReducedMotion()) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden) return;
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

    if (getPrefersReducedMotion()) {
      setModelLoading(false);
      setModelError({
        category: 'reduced_motion',
        title: 'Reduced Motion Enabled',
        message:
          'Interactive 3D rendering is paused to respect your reduced-motion preference. Showing studio photography instead.',
        canRetry: false
      });
      return;
    }

    const caps = detectWebGLCapabilities();
    isSoftwareGlRef.current = caps.isSoftwareGl;
    if (!caps.supported) {
      setModelLoading(false);
      setModelError({
        category: 'webgl',
        title: 'WebGL Unavailable',
        message: 'WebGL is unavailable on this browser. Showing studio photography instead.',
        canRetry: false
      });
      return;
    }

    let disposed = false;
    let contextLost = false;
    let rafId = 0;

    setModelLoading(true);
    setModelProgress(0);
    setModelError(null);
    desiredCamPosRef.current = null;
    desiredTargetRef.current = null;

    let renderer: THREE_NS.WebGLRenderer | null = null;
    let scene: THREE_NS.Scene | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let pmrem: THREE_NS.PMREMGenerator | null = null;
    let envTarget: THREE_NS.WebGLRenderTarget | null = null;
    let cleanupScene: (() => void) | null = null;

    Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/environments/RoomEnvironment.js'),
      import('three/addons/loaders/GLTFLoader.js')
    ])
      .then(([THREE, { OrbitControls }, { RoomEnvironment }, { GLTFLoader }]) => {
        if (disposed) return;

        try {
          renderer = new THREE.WebGLRenderer({
            antialias: !caps.isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance'
          });
        } catch {
          if (disposed) return;
          setModelLoading(false);
          setModelError({
            category: 'webgl',
            title: '3D Viewer Unavailable',
            message: 'The 3D viewer could not initialize on this device.',
            canRetry: true
          });
          return;
        }

        threeRef.current = THREE;
        defaultCamPosRef.current = new THREE.Vector3(
          DEFAULT_CAM_POS.x,
          DEFAULT_CAM_POS.y,
          DEFAULT_CAM_POS.z
        );

        let lastWidth = Math.max(Math.round(host.clientWidth || 560), 280);
        let lastHeight = Math.max(Math.round(host.clientHeight || 640), 320);

        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, caps.isSoftwareGl ? 1 : 2));
        renderer.setSize(lastWidth, lastHeight);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;

        canvas = renderer.domElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';
        host.innerHTML = '';
        host.appendChild(canvas);

        const activeScene = new THREE.Scene();
        activeScene.background = new THREE.Color(0xf5efea);
        scene = activeScene;

        const camera = new THREE.PerspectiveCamera(38, lastWidth / lastHeight, 0.1, 100);
        camera.position.set(DEFAULT_CAM_POS.x, DEFAULT_CAM_POS.y, DEFAULT_CAM_POS.z);
        cameraRef.current = camera;

        const setupEnvironment = () => {
          if (!renderer || disposed) return;
          try {
            envTarget?.dispose();
            pmrem?.dispose();
            pmrem = new THREE.PMREMGenerator(renderer);
            const roomEnv = new RoomEnvironment();
            envTarget = pmrem.fromScene(roomEnv, 0.04);
            activeScene.environment = envTarget.texture;
            roomEnv.dispose();
          } catch {
            activeScene.environment = null;
          }
        };
        setupEnvironment();

        const hemi = new THREE.HemisphereLight(0xfff7ee, 0x3b0b16, 0.72);
        const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
        key.position.set(3, 5, 4);
        const fill = new THREE.DirectionalLight(0xd4af37, 0.85);
        fill.position.set(-4, 2, -2);
        const rim = new THREE.DirectionalLight(0xfaf7f5, 0.55);
        rim.position.set(0, 3, -4);
        activeScene.add(hemi, key, fill, rim);

        // Subtle procedural contact shadow grounding (zero external asset dependency)
        const shadowTexture = new THREE.CanvasTexture(createContactShadowTexture());
        const shadowGeo = new THREE.PlaneGeometry(2.4, 2.4);
        const shadowMat = new THREE.MeshBasicMaterial({
          map: shadowTexture,
          transparent: true,
          depthWrite: false,
          opacity: 0.72
        });
        const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
        shadowPlane.rotation.x = -Math.PI / 2;
        shadowPlane.position.y = -0.94;
        activeScene.add(shadowPlane);

        const controls = new OrbitControls(camera, canvas);
        controls.enableDamping = !caps.isSoftwareGl;
        controls.dampingFactor = 0.05;
        controls.enablePan = false;
        controls.rotateSpeed = 0.72;
        controls.zoomSpeed = 0.85;
        controls.minDistance = 1.45;
        controls.maxDistance = 6.2;
        controls.minPolarAngle = Math.PI * 0.16;
        controls.maxPolarAngle = Math.PI * 0.72;
        controls.autoRotate = !caps.isSoftwareGl && autoRotate3D;
        controls.autoRotateSpeed = 1.2;
        const handleControlsStart = () => {
          desiredCamPosRef.current = null;
          desiredTargetRef.current = null;
        };
        controls.addEventListener('start', handleControlsStart);
        controlsRef.current = controls;

        let lastDraw = performance.now();
        const minFrameMs = caps.isSoftwareGl ? 1000 / 24 : 0;
        let loadFailed = false;

        const stopLoop = () => {
          if (rafId !== 0) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
        };

        const animate = (now: number) => {
          rafId = 0;
          if (disposed || contextLost || loadFailed || !renderer) return;
          if (document.visibilityState === 'hidden') return;
          rafId = window.requestAnimationFrame(animate);
          if (minFrameMs > 0 && now - lastDraw < minFrameMs) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastDraw) / 1000));
          lastDraw = now;

          // Exponentially damped camera preset / zoom transition
          const dPos = desiredCamPosRef.current;
          const dTarget = desiredTargetRef.current;
          if (dPos) {
            camera.position.x = THREE.MathUtils.damp(camera.position.x, dPos.x, 7, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, dPos.y, 7, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, dPos.z, 7, dt);
            if (camera.position.distanceTo(dPos) < 0.01) {
              camera.position.copy(dPos);
              desiredCamPosRef.current = null;
            }
          }
          if (dTarget) {
            controls.target.x = THREE.MathUtils.damp(controls.target.x, dTarget.x, 7, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, dTarget.y, 7, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, dTarget.z, 7, dt);
            if (controls.target.distanceTo(dTarget) < 0.01) {
              controls.target.copy(dTarget);
              desiredTargetRef.current = null;
            }
          }

          controls.update();
          renderer.render(activeScene, camera);
        };

        const startLoop = () => {
          if (disposed || contextLost || loadFailed || !renderer || rafId !== 0) return;
          if (document.visibilityState === 'hidden') return;
          lastDraw = performance.now();
          rafId = window.requestAnimationFrame(animate);
        };

        const handleResize = (entryWidth?: number, entryHeight?: number) => {
          if (disposed || !renderer || !host) return;
          const rawW = entryWidth ?? host.clientWidth;
          const rawH = entryHeight ?? host.clientHeight;
          if (rawW <= 0 || rawH <= 0) return;
          const w = Math.max(Math.round(rawW), 280);
          const h = Math.max(Math.round(rawH), 320);
          if (w === lastWidth && h === lastHeight) return;
          lastWidth = w;
          lastHeight = h;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };

        let resizeObserver: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry) return;
            handleResize(entry.contentRect.width, entry.contentRect.height);
          });
          resizeObserver.observe(host);
        }
        const onWindowResize = () => handleResize();
        if (!resizeObserver) {
          window.addEventListener('resize', onWindowResize);
        }

        const handleContextLost = (e: Event) => {
          e.preventDefault();
          contextLost = true;
          stopLoop();
        };

        const handleContextRestored = () => {
          if (disposed || !renderer) return;
          contextLost = false;
          setupEnvironment();
          handleResize();
          controls.update();
          startLoop();
        };

        const handleVisibilityChange = () => {
          if (disposed) return;
          if (document.visibilityState === 'hidden') {
            stopLoop();
          } else {
            startLoop();
          }
        };

        const activeCanvas = canvas;
        activeCanvas.addEventListener('webglcontextlost', handleContextLost);
        activeCanvas.addEventListener('webglcontextrestored', handleContextRestored);
        document.addEventListener('visibilitychange', handleVisibilityChange);

        let loadedRoot: THREE_NS.Object3D | null = null;
        const manager = new THREE.LoadingManager();
        manager.onProgress = (_url, loaded, total) => {
          if (!disposed && total > 0) {
            setModelProgress(Math.min(100, Math.max(0, Math.round((loaded / total) * 100))));
          }
        };

        const loader = new GLTFLoader(manager);
        loader.load(
          model3dUrl,
          (gltf) => {
            if (disposed) {
              if (gltf?.scene) disposeObject3D(gltf.scene, THREE);
              return;
            }
            const root = gltf?.scene;
            let meshCount = 0;
            root?.traverse((child) => {
              if (child instanceof THREE.Mesh) meshCount += 1;
            });
            if (!root || meshCount === 0) {
              if (root) disposeObject3D(root, THREE);
              loadFailed = true;
              stopLoop();
              setModelLoading(false);
              setModelError({
                category: 'invalid_model',
                title: 'Invalid 3D Model File',
                message: 'The loaded GLB/GLTF file contains no renderable 3D mesh geometry.',
                canRetry: true
              });
              return;
            }

            const box = new THREE.Box3().setFromObject(root);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.001);
            const normScale = 1.85 / maxDim;
            root.position.sub(center.multiplyScalar(normScale));
            root.scale.setScalar(normScale);
            // Seat the procedural contact shadow flush beneath the normalized model bottom
            const groundedBox = new THREE.Box3().setFromObject(root);
            shadowPlane.position.y = groundedBox.min.y - 0.02;
            activeScene.add(root);
            loadedRoot = root;

            // Frame model comfortably inside current viewport aspect (both 4:5 desktop and mobile)
            const gSize = groundedBox.getSize(new THREE.Vector3());
            const vFovRad = THREE.MathUtils.degToRad(camera.fov);
            const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * Math.max(camera.aspect, 0.45));
            const fitHeightDist = (gSize.y * 0.5) / Math.tan(vFovRad / 2);
            const fitWidthDist = (Math.max(gSize.x, gSize.z) * 0.55) / Math.tan(hFovRad / 2);
            const fitDist = Math.max(fitHeightDist, fitWidthDist, 1.55) * 1.48;
            const heroDir = new THREE.Vector3(0.46, 0.34, 0.82).normalize();
            const fittedPos = heroDir.multiplyScalar(fitDist);
            controls.minDistance = Math.max(1.2, fitDist * 0.42);
            controls.maxDistance = Math.max(6.2, fitDist * 2.2);
            camera.position.copy(fittedPos);
            controls.target.set(DEFAULT_CAM_TARGET.x, DEFAULT_CAM_TARGET.y, DEFAULT_CAM_TARGET.z);
            controls.update();
            defaultCamPosRef.current = fittedPos.clone();

            setModelLoading(false);
            startLoop();
          },
          undefined,
          (err) => {
            if (disposed) return;
            loadFailed = true;
            stopLoop();
            setModelLoading(false);
            setModelError(classifyModelLoadError(err, model3dUrl));
          }
        );

        startLoop();

        cleanupScene = () => {
          stopLoop();
          resizeObserver?.disconnect();
          resizeObserver = null;
          window.removeEventListener('resize', onWindowResize);
          activeCanvas.removeEventListener('webglcontextlost', handleContextLost);
          activeCanvas.removeEventListener('webglcontextrestored', handleContextRestored);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          controls.removeEventListener('start', handleControlsStart);
          controls.dispose();
          controlsRef.current = null;

          if (loadedRoot) {
            activeScene.remove(loadedRoot);
            disposeObject3D(loadedRoot, THREE);
            loadedRoot = null;
          }
          shadowGeo.dispose();
          shadowMat.dispose();
          shadowTexture.dispose();
        };
      })
      .catch((err) => {
        if (disposed) return;
        setModelLoading(false);
        setModelError(classifyModelLoadError(err, model3dUrl));
      });

    return () => {
      disposed = true;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      cleanupScene?.();
      cleanupScene = null;
      controlsRef.current = null;
      cameraRef.current = null;
      defaultCamPosRef.current = null;
      desiredCamPosRef.current = null;
      desiredTargetRef.current = null;
      zoomDirRef.current = null;
      threeRef.current = null;

      if (scene) {
        scene.environment = null;
        scene.clear();
        scene = null;
      }
      envTarget?.dispose();
      envTarget = null;
      pmrem?.dispose();
      pmrem = null;
      if (renderer) {
        renderer.dispose();
        try {
          renderer.forceContextLoss();
        } catch {}
        renderer = null;
      }
      if (canvas && host.contains(canvas)) {
        host.removeChild(canvas);
      }
      canvas = null;
    };
  }, [mode, hasModel3D, model3dUrl, retryNonce]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = !isSoftwareGlRef.current && autoRotate3D;
    }
  }, [autoRotate3D]);

  const handleRetry3D = () => {
    setModelError(null);
    setModelLoading(true);
    setModelProgress(0);
    setRetryNonce((prev) => prev + 1);
  };

  const handleReset3DView = () => {
    const THREE = threeRef.current;
    const targetPos = defaultCamPosRef.current;
    if (THREE && cameraRef.current && controlsRef.current && targetPos) {
      if (prefersReducedMotion) {
        cameraRef.current.position.copy(targetPos);
        controlsRef.current.target.set(
          DEFAULT_CAM_TARGET.x,
          DEFAULT_CAM_TARGET.y,
          DEFAULT_CAM_TARGET.z
        );
        controlsRef.current.update();
      } else {
        desiredCamPosRef.current = targetPos.clone();
        desiredTargetRef.current = new THREE.Vector3(
          DEFAULT_CAM_TARGET.x,
          DEFAULT_CAM_TARGET.y,
          DEFAULT_CAM_TARGET.z
        );
      }
    }
  };

  const handleStepZoom3D = (factor: number) => {
    const THREE = threeRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!THREE || !camera || !controls) return;
    const basePos = desiredCamPosRef.current ?? camera.position;
    const zoomDir = zoomDirRef.current ?? (zoomDirRef.current = new THREE.Vector3());
    zoomDir.subVectors(basePos, controls.target);
    const currentDist = zoomDir.length();
    if (currentDist <= 0.001) return;
    const nextDist = Math.min(controls.maxDistance, Math.max(controls.minDistance, currentDist * factor));
    const nextPos = controls.target.clone().add(zoomDir.normalize().multiplyScalar(nextDist));
    if (prefersReducedMotion) {
      camera.position.copy(nextPos);
      controls.update();
    } else {
      desiredCamPosRef.current = nextPos;
    }
  };

  const handlePointerZoomMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!zoomed || mode !== 'studio') return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    zoomOriginRef.current.x = x;
    zoomOriginRef.current.y = y;
    el.style.setProperty('--vyora-zoom-x', `${x}%`);
    el.style.setProperty('--vyora-zoom-y', `${y}%`);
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
        ref={studioFrameRef}
        tabIndex={hasMultipleAngles && mode !== '3d' ? 0 : undefined}
        style={
          {
            ['--vyora-zoom-x' as string]: `${zoomOriginRef.current.x}%`,
            ['--vyora-zoom-y' as string]: `${zoomOriginRef.current.y}%`
          } as React.CSSProperties
        }
        onKeyDown={(e) => {
          if (!hasMultipleAngles || mode === '3d') return;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            setAutoSpinAngles(false);
            onSelectImage(safeImages[(activeIdx + 1) % safeImages.length]);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setAutoSpinAngles(false);
            onSelectImage(safeImages[(activeIdx - 1 + safeImages.length) % safeImages.length]);
          }
        }}
        onTouchStart={(e) => {
          if (mode !== 'studio' || zoomed || !hasMultipleAngles) return;
          studioTouchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (mode !== 'studio' || zoomed || !hasMultipleAngles || studioTouchStartXRef.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? studioTouchStartXRef.current;
          const delta = endX - studioTouchStartXRef.current;
          studioTouchStartXRef.current = null;
          if (Math.abs(delta) >= 42) {
            const step = delta < 0 ? 1 : -1;
            onSelectImage(safeImages[(activeIdx + step + safeImages.length) % safeImages.length]);
          }
        }}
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
        className={`relative flex flex-col w-full bg-[#FCFBF9] rounded-2xl overflow-hidden border border-[#EBE4DD] shadow-xs group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B]/70 ${
          mode === 'angles'
            ? 'cursor-ew-resize touch-pan-y select-none [&_img]:pointer-events-none [&_img]:select-none'
            : mode === 'studio' && zoomed
              ? 'cursor-zoom-out'
              : hasMultipleAngles
                ? 'touch-pan-y'
                : ''
        }`}
      >
        {/* Dedicated Top Bar: Badge + Wishlist & Compare Actions (never overlaps model heads/faces at any viewport) */}
        <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1.5 sm:px-4 sm:pt-3.5 sm:pb-2 shrink-0 bg-[#FCFBF9]">
          <div className="min-w-0">
            {badge && (
              <div className="inline-block bg-white text-[#5B112B] text-[11px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-sm shadow-2xs border border-[#EBE4DD]">
                {badge}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setHeartFeedbackKey((k) => k + 1);
                onToggleWishlist();
              }}
              aria-pressed={isWishlisted}
              aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-[#EBE4DD] flex items-center justify-center text-neutral-700 hover:text-[#BE185D] hover:border-[#BE185D]/40 active:scale-92 transition-[transform,color,background-color,border-color] shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
            >
              <Heart
                key={heartFeedbackKey}
                className={`w-4 h-4 sm:w-5 sm:h-5 transition-colors ${
                  isWishlisted ? 'fill-[#BE185D] text-[#BE185D]' : ''
                } ${heartFeedbackKey > 0 ? (isWishlisted ? 'vyora-heart-pop' : 'vyora-heart-settle') : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={onToggleCompare}
              aria-pressed={isCompared}
              title={isCompared ? 'Remove from comparison' : 'Compare creation'}
              aria-label={isCompared ? `Remove ${productName} from comparison` : `Compare ${productName}`}
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center active:scale-92 transition-[transform,background-color,color,border-color] shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                isCompared
                  ? 'bg-[#5B112B] border-[#5B112B] text-white'
                  : 'bg-white border-[#EBE4DD] text-neutral-700 hover:border-[#5B112B]/40'
              }`}
            >
              <Scale className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Unobstructed Studio Media Stage */}
        <div className="relative w-full aspect-[3/4] sm:aspect-[4/5] max-h-[min(420px,48svh)] sm:max-h-[min(600px,70vh)] overflow-hidden bg-[#FCFBF9]">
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
                <div
                  role="alert"
                  data-error-category={modelError.category}
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#F5EFEA] p-6 text-center"
                >
                  <p className="text-sm font-serif font-bold text-[#4A0E17]">{modelError.title}</p>
                  <p className="max-w-xs text-xs text-[#5C493E] leading-relaxed">
                    {modelError.message}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {modelError.canRetry && (
                      <button
                        type="button"
                        onClick={handleRetry3D}
                        className="vyora-btn-press inline-flex items-center gap-1.5 rounded-full border border-[#5B112B] bg-white px-4 py-2 text-xs font-semibold text-[#5B112B] hover:bg-[#FAF7F5] cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMode('studio')}
                      className="vyora-btn-press rounded-full bg-[#5B112B] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Return to Studio View
                    </button>
                  </div>
                </div>
              )}
              {/* 3D Orbit Toolbar (solid surface, zero backdrop-blur over WebGL) */}
              {!modelError && (
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-full bg-white border border-[#E5D9CE] px-2 py-1 shadow-md text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAutoRotate3D((prev) => !prev)}
                    className={`vyora-btn-press px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                      autoRotate3D ? 'bg-[#5B112B] text-white' : 'text-[#4A0E17] hover:bg-[#FAF7F5]'
                    }`}
                  >
                    {autoRotate3D ? 'Auto-Spin On' : 'Auto-Spin Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepZoom3D(0.78)}
                    aria-label="Zoom in 3D view"
                    title="Zoom in"
                    className="vyora-btn-press p-1 rounded-full text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepZoom3D(1.25)}
                    aria-label="Zoom out 3D view"
                    title="Zoom out"
                    className="vyora-btn-press p-1 rounded-full text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleReset3DView}
                    className="vyora-btn-press px-2.5 py-1 rounded-full font-semibold text-[#4A0E17] hover:bg-[#FAF7F5] cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div style={hasMultipleAngles && !prefersReducedMotion ? { perspective: 1100 } : undefined} className="w-full h-full">
              <AnimatePresence mode="wait" initial={false} custom={slideDir}>
                <motion.div
                  key={activeImage}
                  custom={slideDir}
                  initial={
                    prefersReducedMotion
                      ? false
                      : hasMultipleAngles
                        ? { opacity: 0.65, x: slideDir * 24, rotateY: slideDir * 4, scale: 1 }
                        : { opacity: 0.72, scale: 1 }
                  }
                  animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? undefined
                      : hasMultipleAngles
                        ? { opacity: 0.6, x: slideDir * -20, rotateY: slideDir * -3, scale: 1 }
                        : { opacity: 0.72, scale: 1 }
                  }
                  transition={{ duration: prefersReducedMotion ? 0 : 0.44, ease: VYORA_EASE }}
                  onClick={() => {
                    if (mode === 'studio') setZoomed((prev) => !prev);
                  }}
                  className="w-full h-full will-change-transform"
                >
                  <ProductImage
                    src={activeImage}
                    alt={displayAlt}
                    category={category}
                    label={brand}
                    className={`w-full h-full object-contain object-center px-3 py-2 sm:px-5 sm:py-3 bg-[#FCFBF9] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      mode === 'studio' && zoomed ? 'scale-190' : 'scale-100'
                    }`}
                    style={
                      mode === 'studio' && zoomed
                        ? { transformOrigin: 'var(--vyora-zoom-x, 50%) var(--vyora-zoom-y, 40%)' }
                        : undefined
                    }
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Dedicated Bottom Bar: Counter & Inspection Controls (never overlaps feet or bottom edge) */}
        <div
          className={`px-3 pt-2 pb-3 sm:px-4 sm:pt-2.5 sm:pb-3.5 shrink-0 bg-[#FCFBF9] flex flex-wrap items-center gap-2 ${
            hasMultipleAngles && mode !== '3d' ? 'justify-between' : 'justify-end'
          }`}
        >
          {mode === 'angles' && hasMultipleAngles && (
            <div className="pointer-events-none rounded-full bg-[#22050B]/88 text-[#F3D77D] px-3 py-1 text-[11px] font-medium whitespace-nowrap">
              Drag to rotate · Angle {activeIdx + 1} / {safeImages.length}
            </div>
          )}
          {mode === 'studio' && hasMultipleAngles && (
            <div className="pointer-events-none bg-[#22050B]/85 text-[#F3D77D] border border-[#C9A24B]/35 px-2.5 py-1 text-[10px] font-mono tabular-nums tracking-[0.14em] rounded">
              {String(activeIdx + 1).padStart(2, '0')} / {String(safeImages.length).padStart(2, '0')}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
            {mode === 'studio' && (
              <button
                type="button"
                onClick={() => setZoomed((prev) => !prev)}
                aria-label={zoomed ? 'Reset zoom' : 'Zoom image'}
                className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-[#5B112B] text-[#4A0E17] hover:text-white border border-[#E5D9CE] px-3 py-1.5 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
              >
                {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span>{zoomed ? '1x View' : 'Zoom'}</span>
              </button>
            )}

            {mode === 'angles' && hasMultipleAngles && (
              <button
                type="button"
                onClick={() => setAutoSpinAngles((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer ${
                  autoSpinAngles
                    ? 'bg-[#5B112B] text-white border-[#5B112B]'
                    : 'bg-white text-[#4A0E17] border-[#E5D9CE] hover:bg-[#FAF7F5]'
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
                className="inline-flex items-center gap-1 rounded-full bg-white hover:bg-[#4A0E17] text-[#4A0E17] hover:text-white border border-[#E5D9CE] px-3 py-1.5 text-[11px] font-semibold shadow-2xs transition-colors cursor-pointer"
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
        <div className="inline-flex flex-wrap items-center gap-1 max-w-full rounded-2xl sm:rounded-full bg-[#EFE6DD] p-1">
          <button
            type="button"
            aria-pressed={mode === 'studio'}
            onClick={() => {
              setMode('studio');
              setAutoSpinAngles(false);
            }}
            className={`rounded-full px-2.5 sm:px-3 py-1 text-[10.5px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[10.5px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'angles'
                  ? 'bg-white text-[#4A0E17] shadow-2xs'
                  : 'text-[#5C493E] hover:text-[#2D0A11]'
              }`}
            >
              <RotateCw className="w-3 h-3 shrink-0" />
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
              className={`inline-flex items-center gap-1 rounded-full px-2.5 sm:px-3 py-1 text-[10.5px] sm:text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
            ? 'Drag to orbit · Representative 3D view'
            : mode === 'angles'
              ? 'Swipe or drag across frame'
              : hasMultipleAngles
                ? 'Tap/click to magnify · Swipe for angles'
                : 'Tap or click image to magnify'}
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
              className={`w-20 h-24 rounded-lg overflow-hidden border-2 transition-[border-color] shrink-0 bg-[#FCFBF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer ${
                activeImage === img
                  ? 'border-[#7A1438] shadow-sm'
                  : 'border-[#EBE4DD] hover:border-neutral-400'
              }`}
            >
              <ProductImage
                src={img}
                alt={`${productName} angle ${i + 1}`}
                category={category}
                compact
                className="w-full h-full object-contain object-center p-1.5 bg-[#FCFBF9]"
              />
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen Studio Lightbox (portaled to document.body with smooth transitions) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isLightboxOpen && (
              <motion.div
                ref={lightboxRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                aria-label={`${productName} fullscreen inspection`}
                initial={prefersReducedMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.24, ease: VYORA_EASE }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) setIsLightboxOpen(false);
                }}
                onKeyDown={(e) => {
                  if (hasMultipleAngles && e.key === 'ArrowRight') {
                    e.preventDefault();
                    onSelectImage(safeImages[(activeIdx + 1) % safeImages.length]);
                  } else if (hasMultipleAngles && e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onSelectImage(safeImages[(activeIdx - 1 + safeImages.length) % safeImages.length]);
                  }
                }}
                className="fixed inset-0 z-[90] bg-[#140206]/96 flex flex-col items-center justify-center gap-4 p-4 sm:p-6 focus:outline-none"
              >
                <div className="w-full max-w-4xl flex items-center justify-between gap-4 text-white shrink-0">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold">
                      {brand} · Detail Inspection
                      {safeImages.length > 1 ? ` (${activeIdx + 1} / ${safeImages.length})` : ''}
                    </p>
                    <h3 className="font-serif text-lg sm:text-xl font-bold truncate">{productName}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLightboxOpen(false)}
                    aria-label="Close fullscreen inspection"
                    className="vyora-btn-press rounded-full bg-white/15 hover:bg-white/25 p-2 text-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A24B] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <motion.div
                  initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.98, y: 6 }}
                  transition={{ duration: 0.3, ease: VYORA_EASE }}
                  onTouchStart={(e) => {
                    if (!hasMultipleAngles) return;
                    lightboxTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (!hasMultipleAngles || lightboxTouchStartXRef.current === null) return;
                    const endX = e.changedTouches[0]?.clientX ?? lightboxTouchStartXRef.current;
                    const delta = endX - lightboxTouchStartXRef.current;
                    lightboxTouchStartXRef.current = null;
                    if (Math.abs(delta) >= 42) {
                      const step = delta < 0 ? 1 : -1;
                      onSelectImage(safeImages[(activeIdx + step + safeImages.length) % safeImages.length]);
                    }
                  }}
                  className="relative w-full max-w-3xl flex-1 min-h-0 max-h-[calc(100dvh-140px)] bg-[#FAF7F5] rounded-2xl overflow-hidden border border-[#D4AF37]/35 shadow-2xl touch-pan-y flex items-center justify-center p-3 sm:p-5"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={activeImage}
                      initial={
                        prefersReducedMotion
                          ? false
                          : {
                              opacity: 0.55,
                              scale: 1,
                              clipPath:
                                slideDir >= 0
                                  ? 'inset(0% 0% 0% 10%)'
                                  : 'inset(0% 10% 0% 0%)'
                            }
                      }
                      animate={{ opacity: 1, scale: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
                      exit={
                        prefersReducedMotion
                          ? undefined
                          : {
                              opacity: 0.45,
                              clipPath:
                                slideDir >= 0
                                  ? 'inset(0% 10% 0% 0%)'
                                  : 'inset(0% 0% 0% 10%)'
                            }
                      }
                      transition={{ duration: prefersReducedMotion ? 0 : 0.3, ease: VYORA_EASE }}
                      className="w-full h-full will-change-[clip-path,opacity] flex items-center justify-center"
                    >
                      <ProductImage
                        src={activeImage}
                        alt={displayAlt}
                        category={category}
                        className="w-full h-full max-h-full object-contain object-center bg-[#FAF7F5]"
                      />
                    </motion.div>
                  </AnimatePresence>

                  {safeImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const prev = (activeIdx - 1 + safeImages.length) % safeImages.length;
                          onSelectImage(safeImages[prev]);
                        }}
                        aria-label="Previous product angle"
                        className="vyora-btn-press absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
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
                        className="vyora-btn-press absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

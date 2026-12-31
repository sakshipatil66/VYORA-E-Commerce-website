import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithConnection extends Navigator {
  connection?: NetworkInformationLike;
}

function getNetworkConstrained(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as NavigatorWithConnection).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  const effectiveType = conn.effectiveType;
  return effectiveType === 'slow-2g' || effectiveType === '2g';
}

interface GroupMember {
  id: string;
  getScore: () => number;
  isEligible: () => boolean;
  pauseNow: () => void;
  notify: (isWinner: boolean) => void;
}

interface GroupState {
  members: Map<string, GroupMember>;
  winnerId: string | null;
  rafId: number | null;
  listenersAttached: boolean;
}

const exclusiveGroups = new Map<string, GroupState>();
let nextMemberId = 1;

function getOrCreateGroup(groupName: string): GroupState {
  let group = exclusiveGroups.get(groupName);
  if (!group) {
    group = {
      members: new Map(),
      winnerId: null,
      rafId: null,
      listenersAttached: false
    };
    exclusiveGroups.set(groupName, group);
  }
  return group;
}

function evaluateGroup(groupName: string): void {
  const group = exclusiveGroups.get(groupName);
  if (!group) return;

  let bestId: string | null = null;
  let bestScore = 0;
  let currentScore = 0;
  let currentEligible = false;

  group.members.forEach((member, id) => {
    if (!member.isEligible()) return;
    const score = member.getScore();
    if (score <= 0) return;

    if (id === group.winnerId) {
      currentEligible = true;
      currentScore = score;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  });

  // Small hysteresis prevents play/pause thrashing right on a section boundary
  let nextWinnerId: string | null = bestId;
  if (
    currentEligible &&
    group.winnerId &&
    bestId !== group.winnerId &&
    bestScore < currentScore * 1.08
  ) {
    nextWinnerId = group.winnerId;
  }

  group.winnerId = nextWinnerId;

  // Pause non-winners synchronously before notifying winner to prevent dual playback frames
  group.members.forEach((member, id) => {
    if (id !== nextWinnerId) {
      member.pauseNow();
      member.notify(false);
    }
  });
  if (nextWinnerId) {
    group.members.get(nextWinnerId)?.notify(true);
  }
}

function scheduleGroupEvaluation(groupName: string): void {
  const group = exclusiveGroups.get(groupName);
  if (!group || typeof window === 'undefined') return;
  if (group.rafId !== null) return;
  group.rafId = window.requestAnimationFrame(() => {
    group.rafId = null;
    evaluateGroup(groupName);
  });
}

function attachGroupListeners(groupName: string): void {
  if (typeof window === 'undefined') return;
  const group = getOrCreateGroup(groupName);
  if (group.listenersAttached) return;
  group.listenersAttached = true;

  const onViewportChange = () => scheduleGroupEvaluation(groupName);
  window.addEventListener('scroll', onViewportChange, { passive: true });
  window.addEventListener('resize', onViewportChange, { passive: true });

  // Store cleanup handler on the group via closure
  (group as GroupState & { cleanup?: () => void }).cleanup = () => {
    window.removeEventListener('scroll', onViewportChange);
    window.removeEventListener('resize', onViewportChange);
    if (group.rafId !== null) {
      window.cancelAnimationFrame(group.rafId);
      group.rafId = null;
    }
    group.listenersAttached = false;
  };
}

function detachGroupListenersIfEmpty(groupName: string): void {
  const group = exclusiveGroups.get(groupName);
  if (!group || group.members.size > 0) return;
  (group as GroupState & { cleanup?: () => void }).cleanup?.();
  exclusiveGroups.delete(groupName);
}

function computeVisibilityScore(el: HTMLElement | null): number {
  if (!el || typeof window === 'undefined') return 0;
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 1;
  const visibleTop = Math.max(rect.top, 0);
  const visibleBottom = Math.min(rect.bottom, vh);
  const visiblePx = Math.max(0, visibleBottom - visibleTop);
  if (visiblePx <= 0) return 0;

  const visibleCenterY = (visibleTop + visibleBottom) * 0.5;
  const distFromCenter = Math.abs(visibleCenterY - vh * 0.5);
  const centerWeight = 1 - 0.35 * Math.min(1, distFromCenter / (vh * 0.5));
  return visiblePx * centerWeight;
}

export const VYORA_VIDEO_ASSETS = {
  royalCouture: {
    desktop: '/assets/videos/hero_royal_couture.mp4',
    mobile: '/assets/videos/hero_royal_couture_mobile.mp4'
  },
  maisonSilk: {
    desktop: '/assets/videos/maison_story_silk.mp4',
    editorial: '/assets/videos/maison_story_silk_editorial.mp4',
    poster: '/assets/videos/maison_story_silk_poster.jpg'
  }
} as const;

export interface CinematicVideoBackgroundProps {
  /** Desktop (and default) silent H.264 MP4 path */
  src: string;
  /** Optional mobile portrait MP4 path selected below 768px */
  mobileSrc?: string;
  /** Poster image displayed while loading or on fallback */
  poster?: string;
  /** Whether the video should actively play when in view (default: true) */
  active?: boolean;
  /** Defer setting video src until scrolled near viewport (default: true) */
  lazy?: boolean;
  /** Preload hint once mounted/in range (default: 'metadata') */
  preload?: 'none' | 'metadata' | 'auto';
  /** Tailwind object-position class (default: 'object-center') */
  objectPositionClass?: string;
  /** Tailwind opacity class applied once video is ready (default: 'opacity-100') */
  opacityClass?: string;
  /** Optional coordination group name ensuring only one video in the group plays at a time */
  exclusiveGroup?: string;
  /** Optional callback notifying parent overlays when live video playback is ready vs fallback */
  onReadyChange?: (isReady: boolean) => void;
  /** Optional static fallback image shown underneath before playback or on reduced-motion/save-data */
  renderFallbackPoster?: boolean;
  /** Extra classes merged onto the video element */
  className?: string;
}

export const CinematicVideoBackground: React.FC<CinematicVideoBackgroundProps> = ({
  src,
  mobileSrc,
  poster,
  active = true,
  lazy = true,
  preload = 'metadata',
  objectPositionClass = 'object-center',
  opacityClass = 'opacity-100',
  exclusiveGroup,
  onReadyChange,
  renderFallbackPoster = false,
  className = ''
}) => {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const memberIdRef = useRef<string>('');
  if (!memberIdRef.current) {
    memberIdRef.current = `cvb-${nextMemberId++}`;
  }

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-width: 767px)').matches;
  });
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [isSaveData, setIsSaveData] = useState<boolean>(() => getNetworkConstrained());
  const [hasEnteredView, setHasEnteredView] = useState<boolean>(() => !lazy);
  const [isInView, setIsInView] = useState<boolean>(() => !lazy);
  const [isGroupWinner, setIsGroupWinner] = useState<boolean>(() => !exclusiveGroup);
  const [isReady, setIsReady] = useState<boolean>(false);
  const [hasFailed, setHasFailed] = useState<boolean>(false);

  const onReadyChangeRef = useRef(onReadyChange);
  onReadyChangeRef.current = onReadyChange;

  useEffect(() => {
    onReadyChangeRef.current?.(isReady);
  }, [isReady]);

  // Track document visibility so background videos always pause when tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncVisibility = () => {
      const hidden = document.hidden;
      setIsTabHidden(hidden);
      if (hidden) {
        const video = videoRef.current;
        if (video && !video.paused) {
          video.pause();
        }
      }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  // Track responsive mobile breakpoint so only one source is ever requested
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Respect Save-Data and very slow connections (slow-2g / 2g)
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const conn = (navigator as NavigatorWithConnection).connection;
    const sync = () => setIsSaveData(getNetworkConstrained());
    sync();
    conn?.addEventListener?.('change', sync);
    return () => conn?.removeEventListener?.('change', sync);
  }, []);

  // Pause when offscreen and lazily initiate download when scrolling near
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEnteredView(true);
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEnteredView(true);
        }
        if (exclusiveGroup) {
          scheduleGroupEvaluation(exclusiveGroup);
        }
      },
      {
        rootMargin: lazy ? '60px 0px' : '0px',
        threshold: exclusiveGroup ? [0, 0.12, 0.25, 0.5, 0.75, 1] : lazy ? 0.12 : 0.01
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy, exclusiveGroup]);

  const resolvedSrc = mobileSrc && isMobileViewport ? mobileSrc : src;
  const shouldRenderVideo =
    !prefersReducedMotion && !isSaveData && !hasFailed && Boolean(resolvedSrc);
  const canPlayNow = active && !isTabHidden && isInView && hasEnteredView && shouldRenderVideo;

  const canPlayNowRef = useRef(canPlayNow);
  canPlayNowRef.current = canPlayNow;

  // Register with optional exclusive group so adjacent videos never play simultaneously
  useEffect(() => {
    if (!exclusiveGroup) {
      setIsGroupWinner(true);
      return;
    }

    const id = memberIdRef.current;
    const group = getOrCreateGroup(exclusiveGroup);
    attachGroupListeners(exclusiveGroup);

    group.members.set(id, {
      id,
      getScore: () => computeVisibilityScore(containerRef.current),
      isEligible: () => canPlayNowRef.current,
      pauseNow: () => {
        const v = videoRef.current;
        if (v && !v.paused) {
          v.pause();
        }
      },
      notify: (winner) => {
        setIsGroupWinner((prev) => (prev === winner ? prev : winner));
      }
    });

    evaluateGroup(exclusiveGroup);

    return () => {
      const currentGroup = exclusiveGroups.get(exclusiveGroup);
      if (currentGroup) {
        currentGroup.members.delete(id);
        if (currentGroup.winnerId === id) {
          currentGroup.winnerId = null;
        }
        evaluateGroup(exclusiveGroup);
      }
      detachGroupListenersIfEmpty(exclusiveGroup);
    };
  }, [exclusiveGroup]);

  // Re-evaluate group whenever this video's eligibility changes
  useEffect(() => {
    if (exclusiveGroup) {
      evaluateGroup(exclusiveGroup);
    }
  }, [exclusiveGroup, canPlayNow]);

  // Reset ready/error state cleanly if the active source changes (e.g., viewport resize)
  useEffect(() => {
    setIsReady(false);
    setHasFailed(false);
  }, [resolvedSrc]);

  const shouldPlay = canPlayNow && isGroupWinner;

  // Synchronize muted autoplay / pause imperatively for reliable iOS & Safari behavior
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldRenderVideo || !hasEnteredView) return;

    video.muted = true;
    video.defaultMuted = true;

    if (shouldPlay) {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay blocked (e.g. strict low-power mode) — fall back silently to poster image
          setIsReady(false);
        });
      }
    } else {
      video.pause();
    }
  }, [shouldPlay, hasEnteredView, shouldRenderVideo, resolvedSrc]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {renderFallbackPoster && poster && (
        <img
          src={poster}
          alt=""
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover ${objectPositionClass}`}
        />
      )}
      {shouldRenderVideo && hasEnteredView && (
        <video
          ref={videoRef}
          key={resolvedSrc}
          src={resolvedSrc}
          poster={poster}
          muted
          autoPlay={shouldPlay}
          loop
          playsInline
          disableRemotePlayback
          preload={preload}
          tabIndex={-1}
          onLoadedData={() => {
            if (shouldPlay) {
              setIsReady(true);
            }
          }}
          onCanPlay={() => {
            if (shouldPlay) {
              setIsReady(true);
            }
          }}
          onPlaying={() => {
            if (shouldPlay) {
              setIsReady(true);
            }
          }}
          onError={() => {
            setIsReady(false);
            setHasFailed(true);
          }}
          className={`relative w-full h-full object-cover ${objectPositionClass} transition-opacity duration-700 ease-out ${
            isReady ? opacityClass : 'opacity-0'
          } ${className}`}
        />
      )}
    </div>
  );
};


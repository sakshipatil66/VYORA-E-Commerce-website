import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Quote } from 'lucide-react';
import { api, StorefrontStorySection } from '../../lib/api';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';
import { CinematicKenBurnsFrame, CinematicReveal, CinematicScrollAperture } from '../common/CinematicMotion';

const PLACEHOLDER_EXACT_VALUES = new Set([
  'placeholder',
  'todo',
  'tbd',
  'coming soon',
  'sample text',
  'test',
  'null',
  'undefined',
  '#'
]);

const isPlaceholderText = (value?: string | null): boolean => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return true;
  const normalized = trimmed.toLowerCase();
  if (PLACEHOLDER_EXACT_VALUES.has(normalized)) return true;
  if (normalized.includes('lorem ipsum')) return true;
  return false;
};

const isUsableMediaUrl = (value?: string | null): boolean => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return false;
  const normalized = trimmed.toLowerCase();
  if (
    PLACEHOLDER_EXACT_VALUES.has(normalized) ||
    normalized.includes('example.com') ||
    normalized.includes('placeholder')
  ) {
    return false;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length > 1;
  }
  if (/^data:image\/[a-z0-9.+-]+;/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const DEMO_SEEDED_STORY_IDS = new Set(['story-vy-loom', 'story-vy-polki']);

const VISUAL_STORY_KINDS = new Set(['editorial', 'featured-collections']);

export const isRenderableStorySection = (section?: StorefrontStorySection | null): boolean => {
  if (!section || !section.active) return false;
  if (typeof section.id !== 'string' || !section.id.trim()) return false;
  if (DEMO_SEEDED_STORY_IDS.has(section.id)) return false;

  const heading = typeof section.heading === 'string' ? section.heading.trim() : '';
  const description = typeof section.description === 'string' ? section.description.trim() : '';
  const eyebrow = typeof section.eyebrow === 'string' ? section.eyebrow.trim() : '';
  const image = typeof section.image === 'string' ? section.image.trim() : '';

  if (isPlaceholderText(description)) return false;

  if (section.kind === 'testimonial') {
    const attribution = eyebrow || heading;
    return !isPlaceholderText(attribution);
  }

  if (isPlaceholderText(heading)) return false;

  if (image) {
    return isUsableMediaUrl(image);
  }

  return !VISUAL_STORY_KINDS.has(section.kind);
};

export const CmsStorySections: React.FC = () => {
  const [sections, setSections] = useState<StorefrontStorySection[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { setActivePage, setSelectedCategory, setSelectedSubCategory } = useStore();

  const loadStorySections = useCallback(() => {
    let active = true;
    setLoadError(null);
    api.cmsContent().then(({ content }) => {
      if (!active) return;
      setSections((content.storySections || []).filter(isRenderableStorySection));
      setLoadError(null);
    }).catch((error: Error) => {
      if (!active) return;
      console.warn('Could not load CMS story sections:', error);
      setLoadError(error.message || 'Unable to load curated story sections.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => loadStorySections(), [loadStorySections]);

  const visitCategory = (category: string) => {
    setSelectedCategory(category as CategoryId);
    setSelectedSubCategory(null);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!sections.length && !loadError) return null;

  return <div className="space-y-5 py-4 sm:space-y-6 sm:py-5">
    {loadError && !sections.length && (
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FAF2EB] px-5 py-3.5 text-xs text-[#4A0E17]">
          <span>Unable to load editorial story sections: {loadError}</span>
          <button
            type="button"
            onClick={() => {
              loadStorySections();
            }}
            className="rounded-full border border-[#D8C7B8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5B112B] hover:bg-[#F3ECE7] cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    )}
    {sections.map((section, idx) => {
      const headingId = `cms-story-heading-${section.id}`;
      const imageUrl = section.image?.trim() || '';
      const hasValidImage = Boolean(imageUrl && isUsableMediaUrl(imageUrl));
      const imageAlt = section.imageAlt?.trim() || section.heading.trim();

      return <section
        key={section.id}
        data-story-id={section.id}
        aria-labelledby={headingId}
        className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        {section.kind === 'testimonial' ? (
          <CinematicReveal variant="fade-up" duration={0.52}>
            <figure className="relative overflow-hidden rounded-2xl border border-[#e9dfd6] bg-[#fbf7f2] px-5 py-7 text-center sm:px-10 sm:py-9">
              <Quote aria-hidden="true" className="mx-auto h-6 w-6 text-[#bd9d63]"/>
              <p className="mx-auto mt-4 max-w-3xl font-serif text-xl leading-relaxed text-[#401823] sm:text-3xl">“{section.description.trim()}”</p>
              <figcaption id={headingId} className="mt-5 text-[10px] font-bold uppercase tracking-[.18em] text-[#8d6d4c]">{(section.eyebrow || section.heading).trim()}</figcaption>
            </figure>
          </CinematicReveal>
        ) : (
          <div className={`grid overflow-hidden rounded-2xl border border-[#e9dfd6] bg-white shadow-[0_8px_24px_rgba(47,20,20,.04)] ${hasValidImage ? 'lg:grid-cols-2' : ''}`}>
            {hasValidImage && (
              <CinematicScrollAperture
                direction={idx % 2 === 0 ? 'left' : 'right'}
                zoomFrom={1.11}
                shiftY={20}
                className={`h-48 w-full sm:h-60 lg:h-full lg:min-h-[250px] lg:max-h-[380px] ${idx % 2 === 1 ? 'lg:order-2' : ''}`}
              >
                <CinematicKenBurnsFrame
                  direction={idx % 3 === 0 ? 'pan-right' : idx % 3 === 1 ? 'pan-left' : 'drift-up'}
                  duration={22}
                  className="h-full w-full"
                >
                  <img
                    src={imageUrl}
                    alt={imageAlt}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-[50%_20%]"
                  />
                </CinematicKenBurnsFrame>
              </CinematicScrollAperture>
            )}
            <CinematicReveal variant="fade-up" delay={0.08} duration={0.5} className={`flex flex-col justify-center p-5 sm:p-7 lg:p-9 ${idx % 2 === 1 && hasValidImage ? 'lg:order-1' : ''}`}>
              {section.eyebrow?.trim() && <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#9A7A45]">{section.eyebrow.trim()}</p>}
              <h2 id={headingId} className="mt-2 font-serif text-2xl leading-tight text-[#3e171e] sm:text-3xl">{section.heading.trim()}</h2>
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#76665f]">{section.description.trim()}</p>
              {section.ctaLabel?.trim() && <button type="button" onClick={() => visitCategory(section.category || 'all')} className="vyora-btn-press mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-[#5b112b] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#42101f] cursor-pointer">{section.ctaLabel.trim()}<ArrowRight aria-hidden="true" className="h-3.5 w-3.5"/></button>}
            </CinematicReveal>
          </div>
        )}
      </section>;
    })}
  </div>;
};

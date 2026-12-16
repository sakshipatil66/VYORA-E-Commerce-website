import React, { useCallback, useEffect, useState } from 'react';
import { api, StoreCmsContent } from '../lib/api';
import { useStore } from '../context/StoreContext';

export const useCmsContentState = () => {
  const { currentUser } = useStore();
  const [content, setContent] = useState<StoreCmsContent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!currentUser) {
      setContent(null);
      setError(null);
      return () => {};
    }
    let active = true;
    setError(null);
    api
      .cmsContent()
      .then(({ content: saved }) => {
        if (!active) return;
        setContent(saved);
        setError(null);
      })
      .catch((cause: Error) => {
        if (!active) return;
        if (cause.message !== 'Please sign in to continue') {
          console.warn('Could not load storefront CMS content:', cause);
          setError(cause.message || 'Unable to load storefront content.');
        }
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  useEffect(() => reload(), [reload]);

  return { content, error, reload };
};

export const useCmsContent = () => useCmsContentState().content;

export const CmsMetadata: React.FC = () => {
  const content = useCmsContent();
  useEffect(() => {
    if (!content) return;
    const seo = content.seo;
    if (seo.title.trim()) document.title = seo.title.trim();
    const setMeta = (key: 'name' | 'property', name: string, value: string) => {
      if (!value.trim()) return;
      let tag = document.head.querySelector<HTMLMetaElement>(`meta[${key}="${name}"]`);
      if (!tag) { tag = document.createElement('meta'); tag.setAttribute(key, name); document.head.appendChild(tag); }
      tag.content = value.trim();
    };
    setMeta('name', 'description', seo.description);
    setMeta('name', 'keywords', seo.keywords);
    setMeta('property', 'og:title', seo.ogTitle || seo.title);
    setMeta('property', 'og:description', seo.ogDescription || seo.description);
  }, [content]);
  return null;
};

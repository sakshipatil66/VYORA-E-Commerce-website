import React, { useEffect, useState } from 'react';
import { ArrowRight, Quote } from 'lucide-react';
import { api, StorefrontStorySection } from '../../lib/api';
import { useStore } from '../../context/StoreContext';
import { CategoryId } from '../../types';

export const CmsStorySections: React.FC = () => {
  const [sections, setSections] = useState<StorefrontStorySection[]>([]);
  const { setActivePage, setSelectedCategory, setSelectedSubCategory, currentUser } = useStore();

  useEffect(() => {
    if (!currentUser) {
      setSections([]);
      return;
    }
    let active = true;
    api.cmsContent().then(({ content }) => {
      if (active) setSections((content.storySections || []).filter((section) => section.active));
    }).catch(() => {});
    return () => { active = false; };
  }, [currentUser?.id]);

  const visitCategory = (category: string) => {
    setSelectedCategory(category as CategoryId);
    setSelectedSubCategory(null);
    setActivePage('shop');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!sections.length) return null;

  return <div className="space-y-8 py-8 sm:space-y-12 sm:py-12">
    {sections.map((section) => <section key={section.id} className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      {section.kind === 'testimonial' ? <figure className="relative overflow-hidden rounded-2xl border border-[#e9dfd6] bg-[#fbf7f2] px-6 py-10 text-center sm:px-12 sm:py-14"><Quote className="mx-auto h-6 w-6 text-[#bd9d63]"/><p className="typo-h2 mx-auto mt-4 max-w-3xl text-[#401823]">“{section.description}”</p><figcaption className="typo-eyebrow mt-5 text-[#8d6d4c]">{section.eyebrow || section.heading}</figcaption></figure> : <div className={`grid overflow-hidden rounded-2xl border border-[#e9dfd6] bg-white shadow-[0_8px_24px_rgba(47,20,20,.04)] ${section.image ? 'lg:grid-cols-2' : ''}`}>
        {section.image && <img src={section.image} alt={section.imageAlt || section.heading} loading="lazy" className="h-56 w-full object-cover sm:h-72 lg:h-full lg:min-h-[300px]"/>}
        <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-12">
          {section.eyebrow && <p className="typo-eyebrow text-[#a28351]">{section.eyebrow}</p>}
          <h2 className="typo-h2 mt-2 text-[#3e171e]">{section.heading}</h2>
          <p className="typo-body-sm mt-3 whitespace-pre-line text-[#76665f]">{section.description}</p>
          {section.ctaLabel && <button type="button" onClick={() => visitCategory(section.category || 'all')} className="typo-btn-sm mt-5 inline-flex w-fit items-center gap-2 rounded-full bg-[#5b112b] px-5 py-3 text-white transition hover:bg-[#42101f] cursor-pointer">{section.ctaLabel}<ArrowRight className="h-3.5 w-3.5"/></button>}
        </div>
      </div>}
    </section>)}
  </div>;
};

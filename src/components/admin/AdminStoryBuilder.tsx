import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Monitor, Plus, Quote, Smartphone, Tablet, Trash2 } from 'lucide-react';
import { api, AdminBrandStory, BrandStoryContent, HomeBanner, StoreCmsContent, StorefrontStorySection, StorefrontStorySectionKind } from '../../lib/api';
import { ORDERED_CATEGORIES } from '../../data/categories';
import { CmsPermission } from '../../types';
import { useStore } from '../../context/StoreContext';
import { ModuleMetrics } from './AdminModuleCharts';
import { MediaImageField } from './AdminMediaLibrary';
import { AdminConfirmModal } from './AdminConfirmModal';
type StorySection = 'banners' | 'brand' | 'sections';
type PreviewSize = 'desktop' | 'tablet' | 'mobile';
const emptyStory: BrandStoryContent = { title: '', introduction: '', mission: '', vision: '', values: [], milestones: [] };
const newBanner = (): HomeBanner => ({  id: `banner-${crypto.randomUUID()}`, kicker: '', edition: '', title: '', subtitle: '', image: '',  category: 'fashion', ctaText: 'Explore the collection', secondaryCta: 'Shop all', secondaryCategory: 'all', active: false, startsAt: '', endsAt: ''});
const toLocalDateTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const newStorefrontSection = (): StorefrontStorySection => ({  id: `story-${crypto.randomUUID()}`, kind: 'editorial', eyebrow: '', heading: '', description: '', image: '', ctaLabel: '', category: 'all', active: false});
const inputClass = 'mt-1.5 w-full min-w-0 rounded-xl border border-[#e8ddd5] bg-[#fffdfa] px-3 py-2.5 text-xs text-[#38272a] outline-none transition focus:border-[#9b6870] focus:ring-2 focus:ring-[#9b6870]/15';
const labelClass = 'block text-[10px] font-semibold uppercase tracking-[.12em] text-[#7c6a61]';

interface AdminStoryBuilderProps {
  canManageBanners?: boolean;
  canManageCms?: boolean;
}

export const AdminStoryBuilder: React.FC<AdminStoryBuilderProps> = ({
  canManageBanners: canManageBannersProp,
  canManageCms: canManageCmsProp
}) => {
  const { currentUser } = useStore();
  const hasPermission = (permission: CmsPermission) => {
    if (currentUser?.role !== 'admin') return false;
    if (!currentUser.staffRole || currentUser.staffRole === 'super_admin') return true;
    return currentUser.permissions?.includes(permission) ?? false;
  };
  const canManageBanners = canManageBannersProp ?? hasPermission('manage_banners');
  const canManageCms = canManageCmsProp ?? hasPermission('manage_cms');

  const [section, setSection] = useState<StorySection>(() => (canManageBanners ? 'banners' : 'brand'));
  const [previewSize, setPreviewSize] = useState<PreviewSize>('desktop');
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [bannerDraft, setBannerDraft] = useState<HomeBanner | null>(null);
  const [storyRecord, setStoryRecord] = useState<AdminBrandStory | null>(null);
  const [storyDraft, setStoryDraft] = useState<BrandStoryContent>(emptyStory);
  const [cmsContent, setCmsContent] = useState<StoreCmsContent | null>(null);
  const [storefrontSections, setStorefrontSections] = useState<StorefrontStorySection[]>([]);
  const [sectionDraft, setSectionDraft] = useState<StorefrontStorySection | null>(null);
  const [draggedSectionId, setDraggedSectionId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string;
 error?: boolean } | null>(null);
  const [storyErrors, setStoryErrors] = useState<{ title?: string; introduction?: string }>({});
  const [confirmDelete, setConfirmDelete] = useState<{ type: 'banner' | 'section'; label: string } | null>(null);

  useEffect(() => {
    if (section === 'banners' && !canManageBanners && canManageCms) {
      setSection('brand');
    } else if (section !== 'banners' && !canManageCms && canManageBanners) {
      setSection('banners');
    }
  }, [section, canManageBanners, canManageCms]);

  useEffect(() => {
    if (!canManageBanners && !canManageCms) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    Promise.all([
      canManageBanners ? api.homeBanners() : Promise.resolve({ banners: [] as HomeBanner[] }),
      canManageCms ? api.adminBrandStory() : Promise.resolve(null),
      canManageCms ? api.adminCmsContent() : Promise.resolve(null)
    ])
      .then(([bannerResult, storyResult, cmsResult]) => {
        if (!active) return;
        setBanners(bannerResult.banners);
        setSelectedId(bannerResult.banners[0]?.id || '');
        setBannerDraft(bannerResult.banners[0] || null);
        if (storyResult) {
          setStoryRecord(storyResult);
          setStoryDraft(storyResult.draft || emptyStory);
        }
        if (cmsResult) {
          setCmsContent(cmsResult.draft);
          const sections = cmsResult.draft.storySections || [];
          setStorefrontSections(sections);
          setSectionDraft(sections[0] || null);
        }
      })
      .catch((error) => {
        if (active) setMessage({ text: `Could not load Story Builder: ${(error as Error).message}`, error: true });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [canManageBanners, canManageCms]);
  const selectBanner = (banner: HomeBanner) => {    setSelectedId(banner.id);
    setBannerDraft({ ...banner });
    setMessage(null);
  };
  const saveBanner = async (publish: boolean) => {    if (!canManageBanners || !bannerDraft) return;
    if (!bannerDraft.title.trim() || !bannerDraft.image.trim()) {      setMessage({ text: 'Add a headline and image before saving this campaign.', error: true });
      return;
    }    const savedDraft = { ...bannerDraft, active: publish };
    const next = banners.some((banner) => banner.id === savedDraft.id)      ? banners.map((banner) => banner.id === savedDraft.id ? savedDraft : banner)      : [...banners, savedDraft];
    setSaving(true);
    setMessage(null);
    try {      const response = await api.saveHomeBanners(next);
      setBanners(response.banners);
      setBannerDraft(savedDraft);
      setMessage({ text: publish ? 'Campaign published to the storefront.' : 'Campaign saved as a draft.' });
    } catch (error) {      setMessage({ text: `Could not save campaign: ${(error as Error).message}`, error: true });
    } finally { setSaving(false);
 }  };
  const addBanner = () => {    const banner = newBanner();
    setSelectedId(banner.id);
    setBannerDraft(banner);
    setSection('banners');
    setMessage({ text: 'New campaign draft. Add its copy and image, then save or publish.' });
  };
  const reorderBanner = async (direction: -1 | 1) => {    if (!canManageBanners || !bannerDraft) return;
    const index = banners.findIndex((banner) => banner.id === bannerDraft.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= banners.length) return;
    const next = [...banners];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    setSaving(true);
    try {      const response = await api.saveHomeBanners(next);
      setBanners(response.banners);
      setMessage({ text: 'Campaign order saved.' });
    } catch (error) { setMessage({ text: `Could not reorder campaigns: ${(error as Error).message}`, error: true });
 }    finally { setSaving(false);
 }  };
  const removeBanner = () => {    if (!canManageBanners || !bannerDraft || !banners.some((banner) => banner.id === bannerDraft.id)) return;
    setConfirmDelete({ type: 'banner', label: bannerDraft.title || 'Untitled campaign' });
  };
  const executeDeleteBanner = async () => {
    if (!canManageBanners || !bannerDraft) return;
    const next = banners.filter((banner) => banner.id !== bannerDraft.id);
    setSaving(true);
    try {      const response = await api.saveHomeBanners(next);
      setBanners(response.banners);
      const selected = response.banners[0] || null;
      setSelectedId(selected?.id || '');
      setBannerDraft(selected);
      setMessage({ text: 'Campaign deleted.' });
      setConfirmDelete(null);
    } catch (error) { setMessage({ text: `Could not delete campaign: ${(error as Error).message}`, error: true }); setConfirmDelete(null);
 }    finally { setSaving(false);
 }  };
  const saveStory = async (publish: boolean) => {
    if (!canManageCms) return;
    const trimmedTitle = storyDraft.title.trim();
    const trimmedIntroduction = storyDraft.introduction.trim();
    const nextErrors: { title?: string; introduction?: string } = {};
    if (!trimmedTitle) nextErrors.title = 'Add a story title before saving.';
    if (!trimmedIntroduction) nextErrors.introduction = 'Add an introduction before saving your brand story.';
    if (nextErrors.title || nextErrors.introduction) {
      setStoryErrors(nextErrors);
      setMessage({ text: 'Please add both a story title and an introduction before saving.', error: true });
      return;
    }
    setStoryErrors({});
    setSaving(true);
    setMessage(null);
    try {
      const payload: BrandStoryContent = {
        ...storyDraft,
        title: trimmedTitle,
        introduction: trimmedIntroduction,
        mission: storyDraft.mission.trim(),
        vision: storyDraft.vision.trim()
      };
      const result = await api.saveBrandStory(payload, publish);
      setStoryRecord(result);
      setStoryDraft(result.draft);
      setMessage({ text: publish ? 'Brand story published on the About page.' : 'Brand story draft saved.' });
    } catch (error) {
      setMessage({ text: `Could not save brand story: ${(error as Error).message}`, error: true });
    } finally {
      setSaving(false);
    }
  };
  const persistStorefrontSections = async (next: StorefrontStorySection[], successMessage: string, publish = false) => {    if (!canManageCms || !cmsContent) return;
    setSaving(true);
    setMessage(null);
    try {      const result = await api.saveCmsContent({ ...cmsContent, storySections: next }, publish);
      setCmsContent(result.draft);
      setStorefrontSections(result.draft.storySections || []);
      const selected = (result.draft.storySections || []).find((item) => item.id === sectionDraft?.id) || (result.draft.storySections || [])[0] || null;
      setSectionDraft(selected);
      setMessage({ text: successMessage });
    } catch (error) {      setMessage({ text: `Could not save storefront sections: ${(error as Error).message}`, error: true });
    } finally { setSaving(false);
 }  };
  const saveStorefrontSection = (publish: boolean) => {    if (!sectionDraft) return;
    if (!sectionDraft.heading.trim()) {      setMessage({ text: 'Add a heading before saving this storefront section.', error: true });
      return;
    }    const saved = { ...sectionDraft, active: publish };
    const next = storefrontSections.some((item) => item.id === saved.id)      ? storefrontSections.map((item) => item.id === saved.id ? saved : item)      : [...storefrontSections, saved];
    void persistStorefrontSections(next, publish ? 'Section published on the homepage.' : 'Section saved as a draft.', publish);
  };
  const addStorefrontSection = () => {    const next = newStorefrontSection();
    setSectionDraft(next);
    setSection('sections');
    setMessage({ text: 'New homepage section draft. Add its content, then save or publish.' });
  };
  const moveStorefrontSection = (direction: -1 | 1) => {    if (!sectionDraft) return;
    const index = storefrontSections.findIndex((item) => item.id === sectionDraft.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= storefrontSections.length) return;
    const next = [...storefrontSections];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    void persistStorefrontSections(next, 'Homepage section order saved.');
  };
  const dropStorefrontSection = (targetId: string) => {
    const from = storefrontSections.findIndex((item) => item.id === draggedSectionId);
    const to = storefrontSections.findIndex((item) => item.id === targetId);
    setDraggedSectionId('');
    if (from < 0 || to < 0 || from === to) return;
    const next = [...storefrontSections];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    void persistStorefrontSections(next, 'Homepage section order saved.');
  };
  const deleteStorefrontSection = () => {    if (!sectionDraft || !storefrontSections.some((item) => item.id === sectionDraft.id)) return;
    setConfirmDelete({ type: 'section', label: sectionDraft.heading || 'Untitled section' });
  };
  const executeDeleteSection = async () => {
    if (!sectionDraft) return;
    const next = storefrontSections.filter((item) => item.id !== sectionDraft.id);
    await persistStorefrontSections(next, 'Homepage section deleted.');
    setConfirmDelete(null);
  };
  const confirmModal = (
    <AdminConfirmModal
      open={Boolean(confirmDelete)}
      title={confirmDelete?.type === 'banner' ? 'Delete campaign banner?' : 'Delete homepage section?'}
      description={confirmDelete ? `Delete “${confirmDelete.label}”? This removes it from the studio draft.` : ''}
      confirmLabel="Delete"
      busy={saving}
      onCancel={() => !saving && setConfirmDelete(null)}
      onConfirm={async () => {
        if (confirmDelete?.type === 'banner') await executeDeleteBanner();
        else if (confirmDelete?.type === 'section') await executeDeleteSection();
      }}
    />
  );
  const previewWidth = useMemo(() => ({ desktop: 'w-full', tablet: 'w-full max-w-[620px]', mobile: 'w-full max-w-[360px]' })[previewSize], [previewSize]);
  const hasUnpublishedChanges = Boolean(storyRecord && storyRecord.published && JSON.stringify(storyRecord.draft) !== JSON.stringify(storyRecord.published));
  const storyMetrics = <ModuleMetrics items={[
    ...(canManageCms ? [
      { label: 'Total stories', value: storefrontSections.length + (storyRecord?.draft.title ? 1 : 0) },
      { label: 'Drafts', value: storefrontSections.filter((item) => !item.active).length + ((storyRecord?.draft.title && !storyRecord.published) || hasUnpublishedChanges ? 1 : 0) },
      { label: 'Published stories', value: storefrontSections.filter((item) => item.active).length + (storyRecord?.published?.title ? 1 : 0) }
    ] : []),
    ...(canManageBanners ? [{ label: 'Homepage banners', value: banners.length }] : [])
  ]} />;

  if (!canManageBanners && !canManageCms) {
    return (
      <div className="rounded-2xl border border-[#e8ddd5] bg-white p-8 text-center space-y-2">
        <p className="font-serif text-lg font-semibold text-[#32101e]">Access restricted</p>
        <p className="text-xs text-[#7f6d65]">Your current administrator role does not include banner or CMS story permissions.</p>
      </div>
    );
  }

  const availableSections: [StorySection, string][] = [
    ...(canManageBanners ? [['banners', 'Homepage banners'] as [StorySection, string]] : []),
    ...(canManageCms ? [
      ['brand', 'Brand story'] as [StorySection, string],
      ['sections', 'Homepage sections'] as [StorySection, string]
    ] : [])
  ];

  if (section === 'sections' && canManageCms) {    return <div className="space-y-5">      <section className="rounded-[24px] bg-[#3c111a] px-5 py-6 text-white sm:px-7"><p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#dfc47f]">Story &amp;
 content studio</p><div className="mt-2 flex flex-wrap items-end justify-between gap-4"><div><h2 className="font-serif text-2xl sm:text-3xl">Homepage story sections</h2><p className="mt-1 text-xs leading-5 text-white/70">Compose editorial and campaign blocks that publish into the storefront home feed.</p></div><div className="flex flex-wrap items-center gap-2">{canManageBanners && <button type="button" onClick={() => setSection('banners')} className="rounded-full border border-white/20 px-3 py-2 text-[10px] text-white/80">Campaign banners</button>}<button type="button" onClick={() => setSection('brand')} className="rounded-full border border-white/20 px-3 py-2 text-[10px] text-white/80">Brand story</button>{(['desktop','tablet','mobile'] as PreviewSize[]).map((size) => { const Icon = size === 'desktop' ? Monitor : size === 'tablet' ? Tablet : Smartphone;
 return <button key={size} type="button" aria-label={`${size} preview`} onClick={() => setPreviewSize(size)} className={`rounded-full p-2.5 ${previewSize === size ? 'bg-[#d7bd7d] text-[#3c111a]' : 'border border-white/20 text-white/75 hover:bg-white/10'}`}><Icon className="h-4 w-4"/></button>;
 })}</div></div></section>      {storyMetrics}      {message && <p role={message.error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-xs ${message.error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{message.text}</p>}      {loading ? <div className="rounded-2xl border border-[#eadfd5] bg-white p-8 text-sm text-neutral-500">Loading homepage sections…</div> : <div className="grid min-w-0 gap-4 xl:grid-cols-[190px_minmax(0,1fr)_minmax(260px,380px)]">        <nav aria-label="Homepage story sections" className="flex gap-2 overflow-x-auto rounded-2xl border border-[#eadfd5] bg-white p-2 xl:block xl:space-y-1 xl:overflow-visible xl:p-3"><button type="button" onClick={addStorefrontSection} className="shrink-0 rounded-xl bg-[#5b112b] px-3 py-3 text-left text-xs font-semibold text-white xl:w-full">+ Add section</button>{storefrontSections.map((item, index) => <button key={item.id} type="button" draggable={!saving} onDragStart={() => setDraggedSectionId(item.id)} onDragEnd={() => setDraggedSectionId('')} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); dropStorefrontSection(item.id); }} onClick={() => setSectionDraft({ ...item })} title="Drag to reorder this homepage section" className={`shrink-0 truncate rounded-xl px-3 py-3 text-left text-[10px] font-semibold xl:block xl:w-full ${draggedSectionId === item.id ? 'opacity-50' : ''} ${sectionDraft?.id === item.id ? 'bg-[#f6edf0] text-[#5b112b]' : 'text-[#6f5c54] hover:bg-[#f7f1eb]'}`}>{index + 1}. {item.heading || 'Untitled section'} {!item.active && <span className="text-[#9a8479]">· draft</span>}</button>)}{storefrontSections.length === 0 && <p className="px-2 py-3 text-[10px] text-neutral-500">No saved sections</p>}</nav>        <section className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 sm:p-5"><div className="mb-4 flex items-start justify-between gap-3 border-b border-[#f0e8e1] pb-4"><div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#a28351]">Homepage composition</p><h3 className="mt-1 font-serif text-xl text-[#3d1821]">Story section editor</h3><p className="mt-1 text-[10px] text-[#927f75]">Create collections, category highlights, editorials, promotions, featured products, and testimonials.</p></div><button type="button" onClick={addStorefrontSection} className="inline-flex items-center gap-1 rounded-full border border-[#e8ddd5] px-3 py-2 text-[10px] font-semibold text-[#6a293b]"><Plus className="h-3.5 w-3.5"/>New</button></div>          {!sectionDraft ? <div className="rounded-xl border border-dashed border-[#ded2c8] bg-[#fcfaf7] p-8 text-center"><p className="text-sm font-semibold text-[#4c3032]">Choose a story format</p><p className="mt-1 text-xs text-neutral-500">Create a homepage section to preview your content.</p></div> : <div className="space-y-3"><label className="block"><span className={labelClass}>Section type</span><select value={sectionDraft.kind} onChange={(event) => setSectionDraft({ ...sectionDraft, kind: event.target.value as StorefrontStorySectionKind })} className={inputClass}>{([['featured-collections','Featured collections'],['category-highlights','Category highlights'],['editorial','Editorial story'],['promotion','Promotional campaign'],['featured-products','Featured products'],['testimonial','Testimonial']] as [StorefrontStorySectionKind,string][]).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className={labelClass}>Eyebrow / attribution</span><input value={sectionDraft.eyebrow} onChange={(event) => setSectionDraft({ ...sectionDraft, eyebrow: event.target.value })} className={inputClass}/></label><label className="block"><span className={labelClass}>Heading</span><input value={sectionDraft.heading} onChange={(event) => setSectionDraft({ ...sectionDraft, heading: event.target.value })} className={inputClass}/></label><label className="block sm:col-span-2"><span className={labelClass}>{sectionDraft.kind === 'testimonial' ? 'Quote' : 'Description'}</span><textarea rows={4} value={sectionDraft.description} onChange={(event) => setSectionDraft({ ...sectionDraft, description: event.target.value })} className={inputClass}/></label><div className="sm:col-span-2"><MediaImageField label="Story section image" value={sectionDraft.image} altText={sectionDraft.imageAlt} optional onChange={(url, alt) => setSectionDraft({ ...sectionDraft, image: url, imageAlt: alt })}/></div><label className="block"><span className={labelClass}>CTA label · optional</span><input value={sectionDraft.ctaLabel} onChange={(event) => setSectionDraft({ ...sectionDraft, ctaLabel: event.target.value })} className={inputClass}/></label><label className="block"><span className={labelClass}>CTA destination</span><select value={sectionDraft.category} onChange={(event) => setSectionDraft({ ...sectionDraft, category: event.target.value })} className={inputClass}><option value="all">Shop all</option>{ORDERED_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label></div><div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e8e1] pt-3"><div className="flex gap-1"><button type="button" disabled={saving || storefrontSections.findIndex((item) => item.id === sectionDraft.id) <= 0} onClick={() => moveStorefrontSection(-1)} aria-label="Move section up" className="rounded-lg border border-[#eadfd5] p-2 text-[#725e54] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5"/></button><button type="button" disabled={saving || storefrontSections.findIndex((item) => item.id === sectionDraft.id) < 0 || storefrontSections.findIndex((item) => item.id === sectionDraft.id) === storefrontSections.length - 1} onClick={() => moveStorefrontSection(1)} aria-label="Move section down" className="rounded-lg border border-[#eadfd5] p-2 text-[#725e54] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5"/></button><button type="button" disabled={saving || !storefrontSections.some((item) => item.id === sectionDraft.id)} onClick={deleteStorefrontSection} aria-label="Delete section" className="rounded-lg border border-rose-100 p-2 text-rose-700 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5"/></button></div><div className="flex gap-2"><button type="button" disabled={saving} onClick={() => saveStorefrontSection(false)} className="rounded-full border border-[#dfd2c8] px-3 py-2 text-[10px] font-semibold text-[#5c4942] disabled:opacity-50">{saving ? 'Saving…' : 'Save draft'}</button><button type="button" disabled={saving} onClick={() => saveStorefrontSection(true)} className="rounded-full bg-[#5b112b] px-4 py-2 text-[10px] font-semibold text-white disabled:opacity-50">{saving ? 'Publishing…' : 'Publish section'}</button></div></div></div>}        </section>        <aside className="min-w-0 rounded-2xl border border-[#eadfd5] bg-[#fdfaf7] p-3 sm:p-4"><div className="mb-3 flex items-center justify-between"><div><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#a28351]">Live preview</p><p className="mt-0.5 text-[10px] text-[#7f6c62]">Unsaved section content</p></div><Eye className="h-4 w-4 text-[#98764d]"/></div><div className="overflow-x-auto rounded-xl border border-[#e5d9cf] bg-white p-2"><div className={`${previewWidth} mx-auto overflow-hidden rounded-lg border border-[#eadfd5] bg-[#fcfaf8] transition-all`}>{sectionDraft?.image && <img src={sectionDraft.image} alt="" className="h-36 w-full object-cover"/>}<div className="p-5 sm:p-7"><p className="text-[8px] font-bold uppercase tracking-[.16em] text-[#9a7652]">{sectionDraft?.eyebrow || sectionDraft?.kind.replace(/-/g, ' ') || 'Homepage story'}</p>{sectionDraft?.kind === 'testimonial' && <Quote className="mt-4 h-5 w-5 text-[#c5a46d]"/>}<h4 className="mt-2 font-serif text-xl leading-tight text-[#38141f]">{sectionDraft?.heading || 'Your section heading'}</h4><p className="mt-3 whitespace-pre-line text-[10px] leading-5 text-[#76665f]">{sectionDraft?.description || 'Your editorial text or testimonial will appear here.'}</p>{sectionDraft?.ctaLabel && <span className="mt-4 inline-flex rounded-full bg-[#5b112b] px-4 py-2 text-[9px] font-semibold text-white">{sectionDraft.ctaLabel}</span>}</div></div></div></aside>      </div>}    {confirmModal}    </div>;
  }  const updateMilestone = (index: number, key: keyof BrandStoryContent['milestones'][number], value: string) => {    setStoryDraft((current) => ({ ...current, milestones: current.milestones.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item) }));
  };
  return (    <div className="space-y-5">      <section className="rounded-[24px] bg-[#3c111a] px-5 py-6 text-white shadow-[0_12px_32px_rgba(49,13,23,.12)] sm:px-7">        <p className="text-[9px] font-bold uppercase tracking-[.22em] text-[#dfc47f]">Story &amp;
 content studio</p>        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">          <div><h2 className="font-serif text-2xl sm:text-3xl">Visual Story Builder</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-white/70">Shape VYORA’s first impression and brand narrative. Preview edits before they reach the storefront.</p></div>          <div className="flex flex-wrap items-center gap-2">            {(['desktop', 'tablet', 'mobile'] as PreviewSize[]).map((size) => {              const Icon = size === 'desktop' ? Monitor : size === 'tablet' ? Tablet : Smartphone;
              return <button key={size} type="button" aria-label={`${size} preview`} onClick={() => setPreviewSize(size)} className={`rounded-full p-2.5 transition ${previewSize === size ? 'bg-[#d7bd7d] text-[#3c111a]' : 'border border-white/20 text-white/75 hover:bg-white/10'}`}><Icon className="h-4 w-4"/></button>;
            })}          </div>        </div>      </section>      {storyMetrics}      {message && <p role={message.error ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-xs ${message.error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{message.text}</p>}      {loading ? <div className="rounded-2xl border border-[#eadfd5] bg-white p-8 text-sm text-neutral-500">Loading your saved stories…</div> : (        <div className="grid min-w-0 gap-4 xl:grid-cols-[190px_minmax(300px,1fr)_minmax(280px,390px)]">          <nav aria-label="Story sections" className="flex gap-2 overflow-x-auto rounded-2xl border border-[#eadfd5] bg-white p-2 xl:block xl:space-y-1 xl:overflow-visible xl:p-3">            {availableSections.map(([id, label]) => <button key={id} type="button" onClick={() => setSection(id)} className={`shrink-0 rounded-xl px-3 py-3 text-left text-xs font-semibold transition xl:w-full ${section === id ? 'bg-[#5b112b] text-white' : 'text-[#6f5c54] hover:bg-[#f7f1eb]'}`}>{label}</button>)}            {section === 'banners' && canManageBanners && <div className="hidden border-t border-[#eee5de] pt-3 xl:block"><div className="mb-2 flex items-center justify-between px-1"><span className="text-[9px] font-bold uppercase tracking-[.14em] text-[#9a8479]">Campaigns</span><button type="button" onClick={addBanner} aria-label="Add campaign" className="rounded-md p-1.5 text-[#6c2839] hover:bg-[#f5ece7]"><Plus className="h-4 w-4"/></button></div>{banners.map((banner, index) => <div key={banner.id} className={`mb-1 flex items-center gap-1 rounded-lg ${selectedId === banner.id ? 'bg-[#f6edf0]' : 'hover:bg-[#fbf7f3]'}`}><button type="button" onClick={() => selectBanner(banner)} className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-[10px] font-medium text-[#5e4842]">{index + 1}. {banner.title || 'Untitled campaign'}</button><span className={`mr-2 h-1.5 w-1.5 shrink-0 rounded-full ${banner.active ? 'bg-emerald-500' : 'bg-[#b6aaa1]'}`} title={banner.active ? 'Published' : 'Draft'}/></div>)}{banners.length === 0 && <p className="px-1 py-2 text-[10px] text-neutral-500">No campaigns yet</p>}</div>}          </nav>          <section className="min-w-0 rounded-2xl border border-[#eadfd5] bg-white p-4 sm:p-5">            {section === 'banners' && canManageBanners ? (              <>                <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#f0e8e1] pb-4"><div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#a28351]">Homepage hero</p><h3 className="mt-1 font-serif text-xl text-[#3d1821]">Campaign editor</h3><p className="mt-1 text-[10px] text-[#927f75]">Changes publish through the existing storefront banner feed.</p></div><button type="button" onClick={addBanner} className="inline-flex items-center gap-1.5 rounded-full border border-[#e8ddd5] px-3 py-2 text-[10px] font-semibold text-[#6a293b] hover:bg-[#fbf6f1]"><Plus className="h-3.5 w-3.5"/>New</button></div>                <div className="mb-4 flex gap-2 overflow-x-auto pb-1 xl:hidden">{banners.map((banner, index) => <button key={banner.id} type="button" onClick={() => selectBanner(banner)} className={`max-w-36 shrink-0 truncate rounded-full px-3 py-2 text-[10px] font-semibold ${selectedId === banner.id ? 'bg-[#5b112b] text-white' : 'bg-[#f7f1eb] text-[#65534b]'}`}>{index + 1}. {banner.title || 'Untitled'}</button>)}</div>                {!bannerDraft ? <div className="rounded-xl border border-dashed border-[#ded2c8] bg-[#fcfaf7] p-8 text-center"><p className="text-sm font-semibold text-[#4c3032]">Begin with a campaign</p><p className="mt-1 text-xs text-neutral-500">Create a hero banner to preview it here.</p><button type="button" onClick={addBanner} className="mt-4 rounded-full bg-[#5b112b] px-4 py-2 text-xs font-semibold text-white">Create campaign</button></div> : <div className="space-y-3">                  <div className="grid gap-3 sm:grid-cols-2">{([['kicker', 'Kicker'], ['edition', 'Edition'], ['title', 'Headline'], ['image', 'Image URL'], ['ctaText', 'Primary CTA'], ['secondaryCta', 'Secondary CTA']] as [keyof HomeBanner, string][]).map(([key, label]) => key === 'image' ? <div key={key} className="block sm:col-span-2"><MediaImageField label="Campaign image" value={bannerDraft.image} altText={bannerDraft.imageAlt} onChange={(url, alt) => setBannerDraft({ ...bannerDraft, image: url, imageAlt: alt })}/></div> : <label key={key} className={label === 'Headline' || label === 'Image URL' ? 'block sm:col-span-2' : 'block'}><span className={labelClass}>{label}</span><input value={String(bannerDraft[key])} onChange={(event) => setBannerDraft({ ...bannerDraft, [key]: event.target.value })} className={inputClass} placeholder={label === 'Image URL' ? 'https://…' : label}/></label>)}                    <label className="block sm:col-span-2"><span className={labelClass}>Description</span><textarea rows={3} value={bannerDraft.subtitle} onChange={(event) => setBannerDraft({ ...bannerDraft, subtitle: event.target.value })} className={inputClass}/></label>                    <label className="block"><span className={labelClass}>Primary destination</span><select value={bannerDraft.category} onChange={(event) => setBannerDraft({ ...bannerDraft, category: event.target.value })} className={inputClass}><option value="all">Shop all</option>{ORDERED_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>                    <label className="block"><span className={labelClass}>Secondary destination</span><select value={bannerDraft.secondaryCategory} onChange={(event) => setBannerDraft({ ...bannerDraft, secondaryCategory: event.target.value })} className={inputClass}><option value="all">Shop all</option>{ORDERED_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
                    <label className="block"><span className={labelClass}>Publish from <span className="font-normal normal-case tracking-normal">· optional</span></span><input type="datetime-local" value={toLocalDateTime(bannerDraft.startsAt)} onChange={(event) => setBannerDraft({ ...bannerDraft, startsAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} className={inputClass}/></label>
                    <label className="block"><span className={labelClass}>Unpublish at <span className="font-normal normal-case tracking-normal">· optional</span></span><input type="datetime-local" value={toLocalDateTime(bannerDraft.endsAt)} onChange={(event) => setBannerDraft({ ...bannerDraft, endsAt: event.target.value ? new Date(event.target.value).toISOString() : '' })} className={inputClass}/></label>                  </div>                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0e8e1] pt-3"><div className="flex gap-1"><button type="button" disabled={saving || banners.findIndex((item) => item.id === bannerDraft.id) <= 0} onClick={() => void reorderBanner(-1)} aria-label="Move campaign up" className="rounded-lg border border-[#eadfd5] p-2 text-[#725e54] disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5"/></button><button type="button" disabled={saving || banners.findIndex((item) => item.id === bannerDraft.id) < 0 || banners.findIndex((item) => item.id === bannerDraft.id) === banners.length - 1} onClick={() => void reorderBanner(1)} aria-label="Move campaign down" className="rounded-lg border border-[#eadfd5] p-2 text-[#725e54] disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5"/></button><button type="button" disabled={saving || !banners.some((item) => item.id === bannerDraft.id)} onClick={removeBanner} aria-label="Delete campaign" className="rounded-lg border border-rose-100 p-2 text-rose-700 hover:bg-rose-50 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5"/></button></div><div className="flex gap-2"><button type="button" disabled={saving} onClick={() => void saveBanner(false)} className="rounded-full border border-[#dfd2c8] px-3 py-2 text-[10px] font-semibold text-[#5c4942] disabled:opacity-50">{saving ? 'Saving…' : 'Save draft'}</button><button type="button" disabled={saving} onClick={() => void saveBanner(true)} className="rounded-full bg-[#5b112b] px-4 py-2 text-[10px] font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Publish'}</button></div></div>                </div>}              </>            ) : (              <>                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#f0e8e1] pb-4"><div><p className="text-[9px] font-bold uppercase tracking-[.16em] text-[#a28351]">About VYORA</p><h3 className="mt-1 font-serif text-xl text-[#3d1821]">Brand story timeline</h3><p className="mt-1 text-[10px] text-[#927f75]">Saved as a draft or published on the customer-facing About page.</p></div><span className={`rounded-full px-2.5 py-1 text-[9px] font-semibold ${hasUnpublishedChanges || !storyRecord?.published ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>{hasUnpublishedChanges || !storyRecord?.published ? 'Draft changes' : 'Published'}</span></div>                <div className="space-y-3"><label className="block"><span className={labelClass}>Story title</span><input aria-invalid={Boolean(storyErrors.title)} aria-describedby={storyErrors.title ? 'story-title-error' : undefined} value={storyDraft.title} onChange={(event) => { if (storyErrors.title) setStoryErrors((prev) => ({ ...prev, title: undefined })); if (message?.error) setMessage(null); setStoryDraft({ ...storyDraft, title: event.target.value }); }} className={`${inputClass} ${storyErrors.title ? 'border-rose-400 focus:border-rose-500' : ''}`}/>{storyErrors.title && <p id="story-title-error" role="alert" className="mt-1 text-[11px] font-medium text-rose-700">{storyErrors.title}</p>}</label><label className="block"><span className={labelClass}>Introduction</span><textarea aria-invalid={Boolean(storyErrors.introduction)} aria-describedby={storyErrors.introduction ? 'story-intro-error' : undefined} rows={3} value={storyDraft.introduction} onChange={(event) => { if (storyErrors.introduction) setStoryErrors((prev) => ({ ...prev, introduction: undefined })); if (message?.error) setMessage(null); setStoryDraft({ ...storyDraft, introduction: event.target.value }); }} className={`${inputClass} ${storyErrors.introduction ? 'border-rose-400 focus:border-rose-500' : ''}`}/>{storyErrors.introduction && <p id="story-intro-error" role="alert" className="mt-1 text-[11px] font-medium text-rose-700">{storyErrors.introduction}</p>}</label><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className={labelClass}>Mission</span><textarea rows={3} value={storyDraft.mission} onChange={(event) => setStoryDraft({ ...storyDraft, mission: event.target.value })} className={inputClass}/></label><label className="block"><span className={labelClass}>Vision</span><textarea rows={3} value={storyDraft.vision} onChange={(event) => setStoryDraft({ ...storyDraft, vision: event.target.value })} className={inputClass}/></label></div><label className="block"><span className={labelClass}>Brand values <span className="font-normal normal-case tracking-normal">· one value per line</span></span><textarea rows={3} value={storyDraft.values.join('\n')} onChange={(event) => setStoryDraft({ ...storyDraft, values: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })} className={inputClass}/></label>                  <div className="border-t border-[#f0e8e1] pt-3"><div className="mb-3 flex items-center justify-between"><div><h4 className="text-xs font-semibold text-[#49312d]">Milestones</h4><p className="mt-0.5 text-[10px] text-neutral-500">Add the moments that shaped the maison.</p></div><button type="button" onClick={() => setStoryDraft((current) => ({ ...current, milestones: [...current.milestones, { id: crypto.randomUUID(), year: '', title: '', description: '', image: '' }] }))} className="inline-flex items-center gap-1 rounded-full border border-[#e8ddd5] px-3 py-2 text-[10px] font-semibold text-[#6a293b]"><Plus className="h-3 w-3"/>Add milestone</button></div>                    <div className="space-y-3">{storyDraft.milestones.map((item, index) => <article key={item.id} className="rounded-xl border border-[#eee4dc] bg-[#fdfbf9] p-3"><div className="mb-2 flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-[.13em] text-[#a28351]">Milestone {index + 1}</span><div className="flex gap-1"><button type="button" aria-label="Move milestone up" disabled={!index} onClick={() => setStoryDraft((current) => { const milestones = [...current.milestones];
 [milestones[index - 1], milestones[index]] = [milestones[index], milestones[index - 1]];
 return { ...current, milestones };
 })} className="rounded-md p-1.5 text-[#735e53] disabled:opacity-30"><ArrowUp className="h-3 w-3"/></button><button type="button" aria-label="Move milestone down" disabled={index === storyDraft.milestones.length - 1} onClick={() => setStoryDraft((current) => { const milestones = [...current.milestones];
 [milestones[index], milestones[index + 1]] = [milestones[index + 1], milestones[index]];
 return { ...current, milestones };
 })} className="rounded-md p-1.5 text-[#735e53] disabled:opacity-30"><ArrowDown className="h-3 w-3"/></button><button type="button" aria-label="Remove milestone" onClick={() => setStoryDraft((current) => ({ ...current, milestones: current.milestones.filter((_, itemIndex) => itemIndex !== index) }))} className="rounded-md p-1.5 text-rose-700"><Trash2 className="h-3 w-3"/></button></div></div><div className="grid gap-2 sm:grid-cols-[90px_1fr]"><input aria-label="Milestone year" value={item.year} onChange={(event) => updateMilestone(index, 'year', event.target.value)} placeholder="Year" className="rounded-lg border border-[#e8ddd5] bg-white px-3 py-2 text-xs"/><input aria-label="Milestone title" value={item.title} onChange={(event) => updateMilestone(index, 'title', event.target.value)} placeholder="Milestone title" className="rounded-lg border border-[#e8ddd5] bg-white px-3 py-2 text-xs"/></div><textarea aria-label="Milestone description" rows={2} value={item.description} onChange={(event) => updateMilestone(index, 'description', event.target.value)} placeholder="Describe this moment" className="mt-2 w-full rounded-lg border border-[#e8ddd5] bg-white px-3 py-2 text-xs"/><div className="mt-2"><MediaImageField label="Milestone image" value={item.image} altText={item.imageAlt} optional onChange={(url, alt) => { updateMilestone(index, 'image', url); updateMilestone(index, 'imageAlt', alt); }}/></div></article>)}{storyDraft.milestones.length === 0 && <p className="rounded-xl border border-dashed border-[#ddd1c7] py-6 text-center text-[10px] text-neutral-500">No milestones yet. Add the first chapter.</p>}</div>                  </div>                  <div className="flex justify-end gap-2 border-t border-[#f0e8e1] pt-3"><button type="button" disabled={saving} onClick={() => void saveStory(false)} className="rounded-full border border-[#dfd2c8] px-3 py-2 text-[10px] font-semibold text-[#5c4942] disabled:opacity-50">{saving ? 'Saving…' : 'Save draft'}</button><button type="button" disabled={saving} onClick={() => void saveStory(true)} className="rounded-full bg-[#5b112b] px-4 py-2 text-[10px] font-semibold text-white disabled:opacity-50">{saving ? 'Publishing…' : 'Publish story'}</button></div>                </div>              </>            )}          </section>          <aside className="min-w-0 rounded-2xl border border-[#eadfd5] bg-[#fdfaf7] p-3 sm:p-4"><div className="mb-3 flex items-center justify-between gap-2"><div><p className="text-[9px] font-bold uppercase tracking-[.15em] text-[#a28351]">Live preview</p><p className="mt-0.5 text-[10px] text-[#7f6c62]">Unsaved editor content</p></div><Eye className="h-4 w-4 text-[#98764d]"/></div><div className="overflow-x-auto rounded-xl border border-[#e5d9cf] bg-white p-2"><div className={`${previewWidth} mx-auto transition-all`}>            {section === 'banners' && canManageBanners ? <div className="relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-lg bg-[#2d0c14] p-5 text-white sm:min-h-[310px] sm:p-7">{bannerDraft?.image && <img src={bannerDraft.image} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50"/>}<div className="absolute inset-0 bg-gradient-to-t from-[#1c070c]/90 via-[#32101e]/35 to-transparent"/><div className="relative"><p className="text-[8px] font-bold uppercase tracking-[.16em] text-[#dfc47f]">{bannerDraft?.kicker || 'Campaign kicker'} <span className="px-1 text-white/40">·</span>{bannerDraft?.edition || 'Edition'}</p><h4 className="mt-2 font-serif text-xl leading-tight sm:text-2xl">{bannerDraft?.title || 'Your headline appears here'}</h4><p className="mt-2 line-clamp-3 text-[10px] leading-4 text-white/80">{bannerDraft?.subtitle || 'Add a campaign description to preview the storefront story.'}</p><div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-[#f8f3ed] px-3 py-2 text-[9px] font-semibold text-[#32101e]">{bannerDraft?.ctaText || 'Primary CTA'}</span>{bannerDraft?.secondaryCta && <span className="rounded-full border border-white/40 px-3 py-2 text-[9px] font-semibold">{bannerDraft.secondaryCta}</span>}</div></div></div> : <div className="min-h-[260px] rounded-lg bg-[#fcfaf8] p-4 sm:p-6"><p className="text-[8px] font-bold uppercase tracking-[.16em] text-[#9a7652]">The maison &amp;
 the mission</p><h4 className="mt-2 font-serif text-xl leading-tight text-[#38141f]">{storyDraft.title || 'Your brand story title'}</h4><p className="mt-3 text-[10px] leading-5 text-[#76665f]">{storyDraft.introduction || 'The introduction will appear here as you write.'}</p>{(storyDraft.mission || storyDraft.vision) && <div className="mt-4 grid gap-2 sm:grid-cols-2">{storyDraft.mission && <div className="rounded-lg bg-white p-3"><p className="text-[8px] font-bold uppercase tracking-wider text-[#9a7652]">Mission</p><p className="mt-1 text-[9px] leading-4 text-[#6d5c54]">{storyDraft.mission}</p></div>}{storyDraft.vision && <div className="rounded-lg bg-white p-3"><p className="text-[8px] font-bold uppercase tracking-wider text-[#9a7652]">Vision</p><p className="mt-1 text-[9px] leading-4 text-[#6d5c54]">{storyDraft.vision}</p></div>}</div>}{storyDraft.milestones.length > 0 && <div className="mt-4 space-y-2 border-l border-[#c5a46d] pl-3">{storyDraft.milestones.map((milestone) => <div key={milestone.id}><p className="text-[8px] font-semibold text-[#9a7652]">{milestone.year || 'YEAR'}</p><p className="text-[10px] font-semibold text-[#44242c]">{milestone.title || 'Milestone title'}</p></div>)}</div>}</div>}          </div></div>          </aside>        </div>      )}    {confirmModal}    </div>  );
};

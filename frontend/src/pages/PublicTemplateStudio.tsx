import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { BrandLogo } from '../components/BrandLogo';
import { EventPhoto } from '../components/EventPhoto';
import { PreviewZoomControls } from '../components/PreviewZoomControls';
import { PreviewSoundToggle } from '../components/PreviewSoundToggle';
import { InvitationDesignPreview } from './PublicInvitation';
import { HtmlTemplatePreview, parseTemplateConfig, resolveTemplateHtmlSource, TemplateConfigPreview } from '../components/TemplateConfigPreview';
import type { TemplateConfig, TemplateEventPreview } from '../components/TemplateConfigPreview';
import { listTemplateCategories, listTemplates } from '../services/events';
import { API, API_CONFIGURATION_ERROR, media } from '../services/api';
import type { EventData, EventDraft, Template } from '../types/models';
import { BLANK_EVENT_DRAFT } from '../types/models';
import { categoryName, composeCoupleInvitationTitle, getApiMessage, isCoupleInvitationCategory, parseCoupleNames } from '../utils/format';
import { clearGuestInvitationDraft, loadGuestInvitationDraft, saveGuestInvitationDraft, type GuestInvitationDraft } from '../utils/guestDraft';
import { setEmbeddedAnniversaryPreviewSound, usePreviewSound } from '../hooks/usePreviewSound';
import { getInvitationSample } from '../utils/invitationSamples';
import { formatAgenda } from '../utils/agenda';
import { SAKURA_EVENT_DATA_FIELDS, SAKURA_EVENT_DEFAULTS, SAKURA_EVENT_FIELD_LABELS, SAKURA_LONG_TEXT_FIELDS } from '../utils/sakuraVerse';
import { previewFieldFromTarget, previewValue } from '../utils/previewData';
import { normalizeCatalogTemplates, type CatalogTemplate } from '../features/catalog/registry';
import { CategoryFilter } from '../features/catalog/CategoryFilter';
import { TemplateCard } from '../features/catalog/TemplateCard';
import { hasLowContrast } from '../features/editor/accent';

const previewImages: Record<string, string> = {
  WEDDING: '/images/wedding_3D.png', BIRTHDAY: '/images/birthday.png', ENGAGEMENT: '/images/engagement.png',
  ANNIVERSARY: '/images/anivasary.png', CORPORATE: '/images/coparete.png',
};
const templatePreviewImage = (template: Template) => template.id === 'seed-wedding-sakura-verse'
  ? '/wedding4/wedding4.jpeg'
  : template.previewImage || previewImages[template.category.toUpperCase()] || previewImages.CORPORATE;

const input = 'mt-1.5 min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-base text-[var(--ink)] outline-none focus:ring-2 focus:ring-[#64866d]';
const button = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

function getTemplateConfig(template?: Template): TemplateConfig | null {
  if (!template) return null;
  const templateWithAliases = template as Template & { templateConfig?: unknown; template_config?: unknown; schema?: unknown; configJson?: unknown; config_json?: unknown };
  const savedConfig = templateWithAliases.config ?? templateWithAliases.templateConfig ?? templateWithAliases.template_config ?? templateWithAliases.schema ?? templateWithAliases.configJson ?? templateWithAliases.config_json;
  if (savedConfig === undefined || savedConfig === null || savedConfig === '') return null;
  const parsed = parseTemplateConfig(typeof savedConfig === 'string' ? savedConfig : JSON.stringify(savedConfig));
  return parsed.config && Object.keys(parsed.config).length > 0 ? parsed.config : null;
}

function getTemplateHtmlCode(template?: Template): string {
  return resolveTemplateHtmlSource(template);
}

export default function PublicTemplateStudio() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { templateId: routeTemplateId } = useParams<{ templateId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const category = (searchParams.get('category') || 'ALL').toUpperCase();
  const setCategory = useCallback((nextCategory: string) => { setSearchParams(current => { const next = new URLSearchParams(current); if (nextCategory === 'ALL') next.delete('category'); else next.set('category', nextCategory); return next; }, { replace: true }); }, [setSearchParams]);
  const [templates, setTemplates] = useState<CatalogTemplate[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [draft, setDraft] = useState<EventDraft>(BLANK_EVENT_DRAFT);
  const [cover, setCover] = useState<File>();
  const [galleryFiles, setGalleryFiles] = useState<File[]>([]);
  const [musicFile, setMusicFile] = useState<File>();
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [mobilePreview, setMobilePreview] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(100);
  const [activePreviewField, setActivePreviewField] = useState('');
  const [editedPreviewFields, setEditedPreviewFields] = useState<Set<string>>(() => new Set());
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const customizeHeadingRef = useRef<HTMLHeadingElement>(null);
  const livePreviewScrollRef = useRef<HTMLDivElement>(null);
  const designPreviewScrollRef = useRef<HTMLDivElement>(null);
  const designPreviewContentScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!previewTemplateId) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPreviewTemplateId(null); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewTemplateId]);

  useEffect(() => {
    if (!previewTemplateId) return;
    const frame = requestAnimationFrame(() => {
      if (designPreviewScrollRef.current) designPreviewScrollRef.current.scrollTop = 0;
      if (designPreviewContentScrollRef.current) designPreviewContentScrollRef.current.scrollTop = 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [previewTemplateId, mobilePreview, previewZoom]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { if (livePreviewScrollRef.current) livePreviewScrollRef.current.scrollTop = 0; });
    return () => cancelAnimationFrame(frame);
  }, [draft.templateId, mobilePreview, previewZoom]);

  const loadCatalog = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const nextTemplates = await listTemplates();
      // Derive categories from the templates if the secondary categories request is unavailable.
      const categoriesFromTemplates = [...new Set(nextTemplates.map(template => template.category).filter(Boolean))];
      let nextCategories = categoriesFromTemplates;
      try {
        const categories = await listTemplateCategories();
        if (categories.length) nextCategories = categories;
      } catch {
        // The template records are sufficient to render the public gallery.
      }
      const available = normalizeCatalogTemplates(nextTemplates);
      setTemplates(available); setCategories(nextCategories);
      if (available.length) setDraft(current => ({ ...current, templateId: routeTemplateId && available.some(t => t.id === routeTemplateId) ? routeTemplateId : (current.templateId || available[0].id) }));
    } catch (reason) { setError(getApiMessage(reason, API_CONFIGURATION_ERROR || ('Could not reach the invitation API at ' + API + '. Check VITE_API_URL in the frontend deployment.'))); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    let active = true;
    loadGuestInvitationDraft().then(saved => {
      if (!active || !saved) return;
      setDraft({ ...BLANK_EVENT_DRAFT, ...saved.form });
      setCover(saved.cover);
      setGalleryFiles(saved.galleryFiles || []);
      setMusicFile(saved.musicFile);
      setDraftSaved(true);
    }).catch(() => { if (active) setNotice('Your previous browser draft could not be restored. You can continue with a new invitation.'); })
      .finally(() => { if (active) setHydrated(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    setDraftSaving(true); setDraftSaved(false);
    const timer = window.setTimeout(() => {
      const { customerId: _customerId, ...form } = draft;
      const pending: GuestInvitationDraft = { form, cover, galleryFiles, musicFile, savedAt: Date.now() };
      void saveGuestInvitationDraft(pending).then(() => { setDraftSaving(false); setDraftSaved(true); }).catch(() => { setDraftSaving(false); setNotice('Browser draft storage is unavailable. Keep this tab open until you create your account.'); });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, cover, galleryFiles, musicFile, hydrated]);

  useEffect(() => {
    if (!hydrated || !templates.length || templates.some(template => template.id === draft.templateId)) return;
    setDraft(current => ({ ...current, templateId: templates[0].id }));
  }, [hydrated, templates, draft.templateId]);

  const selectedTemplate = templates.find(template => template.id === draft.templateId) || templates[0];
  const isSakuraVerse = selectedTemplate?.id === 'seed-wedding-sakura-verse';
  const defaultsTemplateRef = useRef('');
  useEffect(() => {
    if (!hydrated) return;
    if (!isSakuraVerse) { defaultsTemplateRef.current = selectedTemplate?.id || ''; return; }
    if (defaultsTemplateRef.current === selectedTemplate?.id) return;
    defaultsTemplateRef.current = selectedTemplate?.id || '';
    setDraft(current => ({ ...current, ...Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, current[key] || SAKURA_EVENT_DEFAULTS[key] || ''])) }));
  }, [hydrated, isSakuraVerse, selectedTemplate?.id]);
  const selectedCategory = selectedTemplate?.category?.toUpperCase() || 'CORPORATE';
  const selectedTemplateConfig = useMemo(() => getTemplateConfig(selectedTemplate), [selectedTemplate]);
  const selectedTemplateHtml = useMemo(() => getTemplateHtmlCode(selectedTemplate), [selectedTemplate]);
  const usesNativePremiumWeddingPreview = !selectedTemplateHtml && Boolean(selectedTemplate && /premium|primium/i.test(`${selectedTemplate.id} ${selectedTemplate.name} ${selectedTemplate.renderer}`));
  const isCoupleCategory = isCoupleInvitationCategory(selectedCategory);
  const sample = getInvitationSample(selectedCategory);
  const sampleField = useCallback((value: string, field: string, fallback: string) => previewValue(value, editedPreviewFields.has(field), fallback), [editedPreviewFields]);
  useEffect(() => {
    if (!hydrated || !isCoupleCategory || draft.groomName || draft.brideName) return;
    const parsed = parseCoupleNames(draft.title);
    if (parsed.groomName && parsed.brideName) {
      setDraft(current => ({ ...current, ...parsed, title: composeCoupleInvitationTitle(parsed.groomName, parsed.brideName, current.eventName) }));
    }
  }, [hydrated, isCoupleCategory, draft.groomName, draft.brideName, draft.title]);
  const coverPreview = useMemo(() => cover ? URL.createObjectURL(cover) : '', [cover]);
  const galleryPreviews = useMemo(() => galleryFiles.map(file => URL.createObjectURL(file)), [galleryFiles]);
  const musicPreview = useMemo(() => musicFile ? URL.createObjectURL(musicFile) : '', [musicFile]);
  const previewMusicSource = musicPreview || (draft.musicUrl ? media(draft.musicUrl) : undefined);
  const { audioRef: previewAudioRef, soundOn: previewSoundOn, toggleSound: togglePreviewSound } = usePreviewSound(previewMusicSource);
  const handlePreviewSoundToggle = () => {
    const next = !previewSoundOn;
    setEmbeddedAnniversaryPreviewSound(next);
    void togglePreviewSound().then(() => { if (next && previewMusicSource && previewAudioRef.current?.paused) setEmbeddedAnniversaryPreviewSound(false); });
  };
  useEffect(() => () => { if (coverPreview) URL.revokeObjectURL(coverPreview); }, [coverPreview]);
  useEffect(() => () => galleryPreviews.forEach(url => URL.revokeObjectURL(url)), [galleryPreviews]);
  useEffect(() => () => { if (musicPreview) URL.revokeObjectURL(musicPreview); }, [musicPreview]);

  const invitation = useMemo(() => ({
    id: 'guest-preview', slug: 'guest-preview',
    title: isCoupleCategory ? composeCoupleInvitationTitle(sampleField(draft.groomName, 'groomName', sample.title.split(' & ')[0] || ''), sampleField(draft.brideName, 'brideName', sample.title.split(' & ')[1] || ''), sampleField(draft.eventName, 'eventName', `${categoryName(selectedCategory)} celebration`), sampleField(draft.title, 'title', sample.title)) : sampleField(draft.title, 'title', sample.title),
    date: sampleField(draft.date, 'date', sample.date),
    venue: sampleField(draft.venue, 'venue', sample.venue),
    data: {
      color: draft.color || sample.color, message: sampleField(draft.message, 'message', sample.message),
      mapUrl: sampleField(draft.mapUrl, 'mapUrl', sample.mapUrl), dress: sampleField(draft.dress, 'dress', sample.dress),
      agenda: sampleField(draft.agenda, 'agenda', sample.agenda),
      imageUrl: coverPreview || draft.imageUrl || (editedPreviewFields.has('image') ? '' : previewImages[selectedCategory] || previewImages.CORPORATE),
      videoUrl: draft.videoUrl || '',
      gallery: [...draft.gallery.map(media), ...galleryPreviews], musicUrl: draft.musicUrl, age: sampleField(draft.age, 'age', sample.age), years: sampleField(draft.years, 'years', sample.years),
      groomName: draft.groomName, brideName: draft.brideName, hostName: draft.hostName, eventName: draft.eventName,
      arrivalTime: draft.arrivalTime, ceremonyTime: draft.ceremonyTime, ceremonyVenue: draft.ceremonyVenue, venueNotes: draft.venueNotes,
      accommodation: draft.accommodation, stayDetails: draft.stayDetails, rsvpDate: draft.rsvpDate, ...Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, draft[key]])),
    } as EventData,
    template: { id: selectedTemplate?.id, name: selectedTemplate?.name, renderer: selectedTemplate?.renderer, category: selectedCategory },
  }), [draft, sample, selectedCategory, selectedTemplate, coverPreview, isCoupleCategory, editedPreviewFields]);

  const templateEventPreview = useMemo<TemplateEventPreview>(() => ({
    category: selectedCategory,
    templateId: selectedTemplate?.id,
    templateName: selectedTemplate?.name,
    templateRenderer: selectedTemplate?.renderer,
    title: isCoupleCategory ? composeCoupleInvitationTitle(sampleField(draft.groomName, 'groomName', sample.title.split(' & ')[0] || ''), sampleField(draft.brideName, 'brideName', sample.title.split(' & ')[1] || ''), sampleField(draft.eventName, 'eventName', `${categoryName(selectedCategory)} celebration`), sampleField(draft.title, 'title', sample.title)) : sampleField(draft.title, 'title', sample.title),
    coupleNames: [sampleField(draft.groomName, 'groomName', isCoupleCategory ? sample.title.split(' & ')[0] || '' : ''), sampleField(draft.brideName, 'brideName', isCoupleCategory ? sample.title.split(' & ')[1] || '' : '')].filter(Boolean).join(' & ') || sampleField(draft.title, 'title', sample.title),
    groomName: sampleField(draft.groomName, 'groomName', isCoupleCategory ? sample.title.split(' & ')[0]?.trim() || '' : ''),
    brideName: sampleField(draft.brideName, 'brideName', isCoupleCategory ? sample.title.split(' & ')[1]?.trim() || '' : ''),
    eventName: sampleField(draft.eventName, 'eventName', isCoupleCategory ? `${categoryName(selectedCategory)} celebration` : sample.title),
    date: sampleField(draft.date, 'date', sample.date),
    venue: sampleField(draft.venue, 'venue', sample.venue),
    hostName: draft.hostName || '',
    message: sampleField(draft.message, 'message', sample.message),
    dress: sampleField(draft.dress, 'dress', sample.dress),
    mapUrl: sampleField(draft.mapUrl, 'mapUrl', sample.mapUrl),
    agenda: formatAgenda(sampleField(draft.agenda, 'agenda', sample.agenda)),
    age: sampleField(draft.age, 'age', sample.age),
    years: sampleField(draft.years, 'years', sample.years),
    videoUrl: sampleField(draft.videoUrl || '', 'videoUrl', ''),
    arrivalTime: draft.arrivalTime,
    ceremonyTime: draft.ceremonyTime,
    ceremonyVenue: draft.ceremonyVenue,
    venueNotes: draft.venueNotes,
    accommodation: draft.accommodation,
    stayDetails: draft.stayDetails,
    rsvpDate: draft.rsvpDate, ...Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, draft[key]])),
    imageUrl: coverPreview || (draft.imageUrl ? media(draft.imageUrl) : editedPreviewFields.has('image') || ['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(selectedTemplate?.id || '') ? '' : selectedTemplate?.previewImage ? media(selectedTemplate.previewImage) : previewImages[selectedCategory]),
    gallery: [...draft.gallery.map(media), ...galleryPreviews].slice(0, 8),
    ...Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, draft[key]])),
  }), [draft, sample, selectedCategory, selectedTemplate, isCoupleCategory, coverPreview, galleryPreviews, sampleField]);

  const setField = (field: keyof EventDraft, value: string) => { setDraft(current => ({ ...current, [field]: value })); setFieldErrors(current => ({ ...current, [field]: '' })); };
  const fieldError = (name: string) => fieldErrors[name] && <span className="mt-1 block text-xs text-[#a04b45]" role="alert">{fieldErrors[name]}</span>;
  const setCoupleField = (field: 'groomName' | 'brideName' | 'eventName', value: string) => {
    setDraft(current => {
      const next = { ...current, [field]: value };
      next.title = composeCoupleInvitationTitle(next.groomName, next.brideName, next.eventName);
      return next;
    });
    setFieldErrors(current => ({ ...current, [field]: '' }));
  };
  const selectTemplate = (templateId: string) => {
    setActivePreviewField('');
    const nextTemplate = templates.find(template => template.id === templateId);
    setDraft(current => {
      const isSakura = nextTemplate?.id === 'seed-wedding-sakura-verse';
      const sakuraFields = isSakura ? Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, current[key] || SAKURA_EVENT_DEFAULTS[key] || ''])) : {};
      if (!isCoupleInvitationCategory(nextTemplate?.category)) return { ...current, ...sakuraFields, templateId };
      const parsed = parseCoupleNames(current.title);
      const groomName = current.groomName || parsed.groomName;
      const brideName = current.brideName || parsed.brideName;
      const eventName = current.eventName || (!groomName && !brideName ? current.title : '');
      return { ...current, ...sakuraFields, templateId, groomName, brideName, eventName, title: composeCoupleInvitationTitle(groomName, brideName, eventName) };
    });
  };
  const chooseCover = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024) { setFieldErrors(current => ({ ...current, cover: 'Choose a JPEG, PNG, WebP, or GIF image up to 5 MB.' })); event.target.value = ''; return; }
    setFieldErrors(current => ({ ...current, cover: '' }));
    setCover(file);
  };
  const chooseGallery = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const available = Math.max(0, 8 - galleryFiles.length - draft.gallery.length - (cover || draft.imageUrl ? 1 : 0));
    const valid = files.filter(file => /^image\/(jpeg|png|webp|gif)$/.test(file.type) && file.size <= 5 * 1024 * 1024);
    setGalleryFiles(current => [...current, ...valid.slice(0, available)]);
    setFieldErrors(current => ({ ...current, gallery: files.length > valid.length || valid.length > available ? 'Gallery images must be supported image files under 5 MB, with at most 8 images total.' : '' }));
    event.target.value = '';
  };
  const chooseMusic = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^audio\/(mpeg|mp4|aac|ogg|wav|x-wav|webm)$/.test(file.type) || file.size > 15 * 1024 * 1024) { setFieldErrors(current => ({ ...current, music: 'Choose an MP3, M4A, AAC, OGG, WAV, or WebM audio file up to 15 MB.' })); event.target.value = ''; return; }
    setFieldErrors(current => ({ ...current, music: '' }));
    setMusicFile(file);
  };
  const resetDraft = async () => { setEditedPreviewFields(new Set()); setActivePreviewField('');
    setDraft({ ...BLANK_EVENT_DRAFT, templateId: templates[0]?.id || '' }); setCover(undefined); setGalleryFiles([]); setMusicFile(undefined);
    setFieldErrors({});
    if (coverInputRef.current) coverInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (musicInputRef.current) musicInputRef.current.value = '';
    try { await clearGuestInvitationDraft(); setDraftSaved(false); setNotice('Your local invitation draft has been cleared.'); }
    catch { setNotice('The form was reset, but the saved browser draft could not be cleared.'); }
  };
  const finalize = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!draft.templateId || !selectedTemplate) nextErrors.template = 'Choose an invitation design.';
    if (isCoupleCategory) {
      if (!draft.groomName.trim()) nextErrors.groomName = 'Enter the groom’s name.';
      if (!draft.brideName.trim()) nextErrors.brideName = 'Enter the bride’s name.';
    } else if (!draft.title.trim()) nextErrors.title = 'Enter an event title.';
    if (!draft.date || Number.isNaN(new Date(draft.date).getTime())) nextErrors.date = 'Choose a valid date and time.';
    if (!draft.venue.trim()) nextErrors.venue = 'Enter the event venue.';
    if (draft.mapUrl.trim()) { try { const url = new URL(draft.mapUrl); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); } catch { nextErrors.mapUrl = 'Enter a valid link beginning with https://'; } }
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) { document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); return; }
    const { customerId: _customerId, ...form } = draft;
    try {
      await saveGuestInvitationDraft({ form, cover, galleryFiles, musicFile, savedAt: Date.now() });
      if (user?.role === 'CUSTOMER') navigate('/dashboard?resumeGuestDraft=1');
      else if (user?.role === 'ADMIN') setNotice('Please open this flow with a customer account. The invitation draft is saved in this browser.');
      else navigate('/login?redirect=%2Fdashboard%3FresumeGuestDraft%3D1');
    } catch {
      setNotice('We could not save this draft in your browser. Please keep this tab open and try again.');
    }
  };

  const categoryCounts = useMemo(() => templates.reduce<Record<string, number>>((acc, item) => { const key = item.normalizedCategory; acc[key] = (acc[key] || 0) + 1; return acc; }, {}), [templates]);
  const visibleTemplates = templates.filter(template => category === 'ALL' || template.normalizedCategory === category);
  return <main className="min-h-screen bg-[#f8f9f5] font-sans text-[#273b30]">
    <header className="border-b border-[#e4e8df] bg-white"><div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8"><BrandLogo showTagline /><div className="flex items-center gap-2"><a className={`${button} border border-[#dfe5d5] text-[#365841]`} href="/login?redirect=%2Fdashboard%3FresumeGuestDraft%3D1">Sign In / Sign Up</a><button className={`${button} bg-[#365841] text-white`} onClick={() => document.getElementById('customize-invitation')?.scrollIntoView({ behavior: 'smooth' })}>Create your invitation</button></div></div></header>
    <div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-8 max-w-2xl"><p className="mb-2 text-xs font-semibold uppercase tracking-[.16em] text-[#718067]">A LITTLE PLANNING. A LOT OF MAGIC.</p><h1 className="font-serif text-4xl tracking-[-.8px] sm:text-5xl">Find a design that feels like you.</h1><p className="mt-3 text-sm leading-6 text-[#70796b]">Browse every invitation, make it your own, and see your details come to life. Sign in only when you’re ready to create.</p></div>
      <section aria-label="How it works" className="mb-8 grid gap-3 rounded-2xl border border-[#e2e7dc] bg-white p-4 sm:grid-cols-3 sm:p-5">{[['01', 'Choose a design'], ['02', 'Customize & preview'], ['03', 'Create & share']].map(([number, label]) => <div key={number} className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef1e8] text-xs font-semibold text-[#526947]">{number}</span><span className="text-sm font-medium text-[#465641]">{label}</span></div>)}</section>
      {loading ? <div role="status" aria-label="Loading invitation designs" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <div key={index} className="overflow-hidden rounded-xl border border-[#e2e7dc] bg-white"><div className="h-52 animate-pulse bg-[#e9ede2]" /><div className="space-y-3 p-4"><div className="h-5 w-3/4 animate-pulse rounded bg-[#e9ede2]" /><div className="h-3 w-1/2 animate-pulse rounded bg-[#eef1e8]" /></div></div>)}</div> : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#faeeec] p-5 text-sm text-[#a04b45]"><span>{error}</span><button type="button" onClick={() => void loadCatalog()} className={`${button} border border-[#e7cbc2] bg-white px-3 text-[#854b3d]`}>Retry</button></div> : <>
        <CategoryFilter categories={categories} selected={category} counts={categoryCounts} totalCount={templates.length} visibleCount={visibleTemplates.length} onSelect={setCategory} />
        {!visibleTemplates.length ? <div className="mb-12 rounded-xl border border-dashed border-[#cbd4c2] bg-white p-10 text-center"><h2 className="font-serif text-xl">No designs in this collection yet</h2><p className="mt-2 text-sm text-[#70796b]">Choose another category to keep browsing.</p><button type="button" onClick={() => setCategory('ALL')} className={`${button} mt-4 bg-[#365841] text-white`}>Show all designs</button></div> : <div className="mb-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{visibleTemplates.map(template => <article key={template.id} aria-current={draft.templateId === template.id ? 'true' : undefined} className={`overflow-hidden rounded-xl border bg-white transition hover:-translate-y-0.5 hover:shadow-lg ${draft.templateId === template.id ? 'border-[#64866d] ring-2 ring-[#dce6d8]' : 'border-[#e1e6db]'}`}><div className="h-52 overflow-hidden bg-[#e8e9e1]"><EventPhoto src={media(templatePreviewImage(template))} fallbackSrc={previewImages[template.category.toUpperCase()] || previewImages.CORPORATE} alt={`${template.name} invitation design`} className="h-full w-full object-cover" /></div><div className="p-4"><h2 className="font-serif text-lg">{template.name}</h2><p className="mt-1 text-xs text-[#6a765f]">{categoryName(template.category)} collection</p>{template.description && <p className="mt-2 line-clamp-2 text-xs text-[#6a765f]">{template.description}</p>}<div className="mt-4 flex gap-2"><button type="button" onClick={() => { selectTemplate(template.id); setPreviewTemplateId(template.id); }} className={`${button} min-h-10 flex-1 border border-[#dfe5d5] bg-white px-3 text-[#365841]`}>Preview</button><button type="button" onClick={() => { selectTemplate(template.id); document.getElementById('customize-invitation')?.scrollIntoView({ behavior: 'smooth' }); customizeHeadingRef.current?.focus({ preventScroll: true }); }} aria-pressed={draft.templateId === template.id} className={`${button} min-h-10 flex-1 bg-[#365841] px-3 text-white`}>Customize</button></div></div></article>)}</div>}
        <section id="customize-invitation" className="scroll-mt-5 rounded-2xl border border-[#dfe5d5] bg-white p-5 shadow-sm sm:p-7"><div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.12em] text-[#718067]">YOUR LIVE PREVIEW</p><h2 ref={customizeHeadingRef} tabIndex={-1} className="mt-1 font-serif text-3xl focus:outline-none">Let’s make a moment.</h2><p className="mt-1 text-sm text-[#70796b]">Your details stay in this browser until you sign in and create.</p><p role="status" className="mt-2 text-xs text-[#718067]">{draftSaving ? 'Saving draft locally…' : draftSaved ? 'Saved locally in this browser' : 'Draft is ready to save locally'}</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg bg-[#eef1e8] p-1 lg:hidden"><button type="button" onClick={() => setMobilePane('edit')} aria-pressed={mobilePane === 'edit'} className={`${button} min-h-9 px-3 text-xs ${mobilePane === 'edit' ? 'bg-white shadow-sm' : ''}`}>Edit</button><button type="button" onClick={() => setMobilePane('preview')} aria-pressed={mobilePane === 'preview'} className={`${button} min-h-9 px-3 text-xs ${mobilePane === 'preview' ? 'bg-white shadow-sm' : ''}`}>Preview</button></div><button type="button" onClick={() => void resetDraft()} className={`${button} min-h-9 border border-[#dfe5d5] bg-white px-3 text-xs text-[#50634d]`}>Reset / Clear</button><div className="flex rounded-lg bg-[#eef1e8] p-1"><button type="button" onClick={() => setMobilePreview(false)} aria-pressed={!mobilePreview} className={`${button} min-h-9 px-3 text-xs ${!mobilePreview ? 'bg-white shadow-sm' : ''}`}>Desktop</button><button type="button" onClick={() => setMobilePreview(true)} aria-pressed={mobilePreview} className={`${button} min-h-9 px-3 text-xs ${mobilePreview ? 'bg-white shadow-sm' : ''}`}>Mobile</button></div><PreviewZoomControls value={previewZoom} onChange={setPreviewZoom} /><PreviewSoundToggle soundOn={previewSoundOn} onToggle={handlePreviewSoundToggle} /></div></div>
          <form noValidate onSubmit={finalize} onFocusCapture={event => { const field = previewFieldFromTarget(event.target); if (field) setActivePreviewField(field); }} onChangeCapture={event => { const field = previewFieldFromTarget(event.target); if (field) setEditedPreviewFields(current => { const next = new Set(current).add(field); if (['groomName', 'brideName', 'eventName'].includes(field)) next.add('title'); return next; }); }} onClickCapture={event => { const field = previewFieldFromTarget(event.target); if (field && /remove|clear/i.test((event.target as HTMLElement).textContent || '')) setEditedPreviewFields(current => new Set(current).add(field)); }} className="grid gap-8 lg:grid-cols-2"><div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
            <label className="block text-sm font-medium">Invitation design<select aria-invalid={Boolean(fieldErrors.template)} className={input} value={draft.templateId} onChange={event => { selectTemplate(event.target.value); setFieldErrors(current => ({ ...current, template: '' })); }} required><option value="">Choose a design</option>{templates.map(template => <option key={template.id} value={template.id}>{template.name} · {categoryName(template.category)}</option>)}</select>{fieldError('template')}</label>
            {isCoupleCategory ? <><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Groom name<input aria-invalid={Boolean(fieldErrors.groomName)} className={input} maxLength={60} value={draft.groomName} onChange={event => setCoupleField('groomName', event.target.value)} placeholder="e.g., Kavya" required />{fieldError('groomName')}</label><label className="block text-sm font-medium">Bride name<input aria-invalid={Boolean(fieldErrors.brideName)} className={input} maxLength={60} value={draft.brideName} onChange={event => setCoupleField('brideName', event.target.value)} placeholder="e.g., Karthik" required />{fieldError('brideName')}</label></div><label className="block text-sm font-medium">Event name <span className="font-normal text-[#78816f]">(optional)</span><input className={input} maxLength={80} value={draft.eventName} onChange={event => setCoupleField('eventName', event.target.value)} placeholder={`${categoryName(selectedCategory)} celebration`} /></label></> : <label className="block text-sm font-medium">Event title<input aria-invalid={Boolean(fieldErrors.title)} className={input} maxLength={120} value={draft.title} onChange={event => setField('title', event.target.value)} placeholder={sample.title} required />{fieldError('title')}</label>}
            <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Date & time<input aria-invalid={Boolean(fieldErrors.date)} className={input} type="datetime-local" value={draft.date} onChange={event => setField('date', event.target.value)} required />{fieldError('date')}</label><label className="block text-sm font-medium">Venue<input aria-invalid={Boolean(fieldErrors.venue)} className={input} maxLength={200} value={draft.venue} onChange={event => setField('venue', event.target.value)} placeholder="e.g., Cinnamon Grand, Colombo" required />{fieldError('venue')}</label></div>
            <label className="block text-sm font-medium">Host / organizer <span className="font-normal text-[#78816f]">(optional)</span><input className={input} maxLength={120} value={draft.hostName || ''} onChange={event => setField('hostName', event.target.value)} placeholder="e.g., The Perera family" /></label>
            <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Map or meeting link<input aria-invalid={Boolean(fieldErrors.mapUrl)} className={input} type="url" value={draft.mapUrl} onChange={event => setField('mapUrl', event.target.value)} placeholder="https://maps.google.com/…" />{fieldError('mapUrl')}</label><label className="block text-sm font-medium">Dress code<input className={input} value={draft.dress} onChange={event => setField('dress', event.target.value)} placeholder="e.g., Festive formal (optional)" /></label></div>
            <label className="block text-sm font-medium">A note for your guests<textarea className={`${input} min-h-24 py-3`} maxLength={1000} value={draft.message} onChange={event => setField('message', event.target.value)} placeholder="Share a warm welcome or anything guests should know…" /></label>
            <label className="block text-sm font-medium">Timeline <span className="font-normal text-[#78816f]">(separate moments with commas)</span><input className={input} value={draft.agenda} onChange={event => setField('agenda', event.target.value)} placeholder="e.g., Welcome drinks, Ceremony, Dinner & dancing" /></label>
            {isSakuraVerse && <details open className="rounded-xl border border-[#e2e7dc] bg-[#f8f9f5] p-4"><summary className="cursor-pointer text-sm font-semibold text-[#304e39]">Sakura Verse design details</summary><p className="mt-2 text-xs text-[#748068]">These fields save with your invitation and update the live preview as you edit.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{SAKURA_EVENT_DATA_FIELDS.map(key => <label key={key} data-preview-field={key} className="block text-sm font-medium">{SAKURA_EVENT_FIELD_LABELS[key] || key}{key === 'rsvpDate' ? <input className={input} type='date' value={draft.rsvpDate} onChange={event => setField('rsvpDate', event.target.value)} /> : SAKURA_LONG_TEXT_FIELDS.has(key) ? <textarea className={input + ' min-h-20 py-3'} maxLength={1000} value={draft[key]} onChange={event => setField(key, event.target.value)} /> : <input className={input} type={key === 'ceremonyMapUrl' || key === 'receptionMapUrl' ? 'url' : 'text'} maxLength={240} value={draft[key]} onChange={event => setField(key, event.target.value)} placeholder={key === 'ceremonyMapUrl' || key === 'receptionMapUrl' ? 'https://maps.google.com' : undefined} />}</label>)}</div></details>}
            <label className="block text-sm font-medium">{isSakuraVerse ? 'Hero video / couple media URL' : 'Invitation video URL'} <span className="font-normal text-[#78816f]">(optional)</span><input className={input} type="url" value={draft.videoUrl || ''} onChange={event => setField('videoUrl', event.target.value)} placeholder="https://…" /></label>
            {['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(selectedTemplate?.id || '') && <div className="grid gap-4 rounded-xl border border-[#e2e7dc] p-4 sm:grid-cols-2"><p className="sm:col-span-2 text-xs font-medium text-[#66745f]">Ceremony and stay details</p><label className="block text-sm font-medium">Arrival time<input className={input} value={draft.arrivalTime} onChange={event => setField('arrivalTime', event.target.value)} placeholder="3:30 PM" /></label><label className="block text-sm font-medium">Ceremony time<input className={input} value={draft.ceremonyTime} onChange={event => setField('ceremonyTime', event.target.value)} placeholder="4:00 PM" /></label><label className="block text-sm font-medium">Ceremony venue<input className={input} value={draft.ceremonyVenue} onChange={event => setField('ceremonyVenue', event.target.value)} placeholder="Where vows will take place" /></label><label className="block text-sm font-medium">Venue notes<input className={input} value={draft.venueNotes} onChange={event => setField('venueNotes', event.target.value)} placeholder="Parking or arrival information" /></label><label className="block text-sm font-medium">Accommodation<input className={input} value={draft.accommodation} onChange={event => setField('accommodation', event.target.value)} placeholder="Hotel or stay option" /></label><label className="block text-sm font-medium">Stay details<input className={input} value={draft.stayDetails} onChange={event => setField('stayDetails', event.target.value)} placeholder="Optional guest accommodation notes" /></label><label className="block text-sm font-medium">RSVP by<input className={input} type="date" value={draft.rsvpDate} onChange={event => setField('rsvpDate', event.target.value)} /></label></div>}
            <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-[#e2e7dc] p-4"><p className="text-sm font-medium">Cover photo</p><p className="mt-1 text-xs text-[#77816c]">JPEG, PNG, WebP, or GIF · up to 5 MB</p><input ref={coverInputRef} className="sr-only" tabIndex={-1} aria-label="Select cover photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { chooseCover(event); event.currentTarget.value = ''; }} /><button type="button" onClick={() => coverInputRef.current?.click()} className={`${button} mt-3 min-h-9 border border-[#dfe5d5] px-3 text-xs text-[#365841]`}>{cover || draft.imageUrl ? 'Replace photo' : 'Choose photo'}</button>{(cover || draft.imageUrl) && <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#5e7658]"><span className="truncate">{cover ? `${cover.name} · ${(cover.size / 1024 / 1024).toFixed(1)} MB` : 'Cover uploaded'}</span><button type="button" className="shrink-0 text-[#8b4c43] underline" onClick={() => { setCover(undefined); setDraft(current => ({ ...current, imageUrl: '' })); if (coverInputRef.current) coverInputRef.current.value = ''; }}>Remove cover</button></div>}{fieldError('cover')}</div><div className="rounded-xl border border-[#e2e7dc] p-4"><p className="text-sm font-medium">Gallery photos</p><p className="mt-1 text-xs text-[#77816c]">Up to 8 images total · each up to 5 MB</p>{selectedTemplate?.id === 'seed-anniversary-velvet' && <p className="mt-1 text-xs text-[#77816c]">For Velvet Anniversary, the first two gallery photos fill the Toast and Dance photo slots.</p>}<input ref={galleryInputRef} className="sr-only" tabIndex={-1} aria-label="Select gallery photos" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={event => { chooseGallery(event); event.currentTarget.value = ''; }} /><button type="button" onClick={() => galleryInputRef.current?.click()} className={`${button} mt-3 min-h-9 border border-[#dfe5d5] px-3 text-xs text-[#365841]`}>Add photos</button>{(draft.gallery.length > 0 || galleryFiles.length > 0) && <ul className="mt-3 space-y-1 text-xs text-[#5e7658]">{draft.gallery.map((url, index) => <li key={`saved-${index}-${url.slice(0, 20)}`} className="flex items-center justify-between gap-2"><span className="truncate">Uploaded gallery photo {index + 1}</span><button type="button" className="shrink-0 text-[#8b4c43] underline" onClick={() => setDraft(current => ({ ...current, gallery: current.gallery.filter((_, itemIndex) => itemIndex !== index) }))}>Remove</button></li>)}{galleryFiles.map((file, index) => <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2"><span className="truncate">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span><button type="button" className="shrink-0 text-[#8b4c43] underline" onClick={() => setGalleryFiles(current => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></li>)}</ul>}{fieldError('gallery')}</div></div>
            <div className="rounded-xl border border-[#e2e7dc] p-4"><p className="text-sm font-medium">Optional music</p><p className="mt-1 text-xs text-[#77816c]">MP3, M4A, AAC, OGG, WAV, or WebM · up to 15 MB</p><input ref={musicInputRef} className="sr-only" tabIndex={-1} aria-label="Select invitation music" type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm" onChange={chooseMusic} /><button type="button" onClick={() => musicInputRef.current?.click()} className={`${button} mt-3 min-h-9 border border-[#dfe5d5] px-3 text-xs text-[#365841]`}>{musicFile ? 'Replace audio' : 'Choose audio'}</button>{musicFile && <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#5e7658]"><span className="truncate">{musicFile.name} · {(musicFile.size / 1024 / 1024).toFixed(1)} MB</span><button type="button" className="shrink-0 underline" onClick={() => { setMusicFile(undefined); if (musicInputRef.current) musicInputRef.current.value = ''; }}>Remove</button></div>}{fieldError('music')}</div>
            <div className="grid gap-4 sm:grid-cols-3"><div className="block text-sm font-medium"><label className="block">Accent color<input className={`${input} h-12 p-1`} type="color" value={draft.color} onChange={event => setField('color', event.target.value)} /></label>{selectedTemplate?.accents && <div className="mt-2 flex flex-wrap gap-1.5">{selectedTemplate.accents.map(swatch => <button key={swatch} type="button" aria-label={`Select accent ${swatch}`} onClick={() => setField('color', swatch)} className={`h-6 w-6 rounded-full border ${draft.color === swatch ? 'ring-2 ring-[var(--forest)] ring-offset-1' : 'border-stone-300'}`} style={{ backgroundColor: swatch }} />)}</div>}{draft.color && hasLowContrast(draft.color) && <p className="mt-1 text-xs text-amber-700" role="status">Low contrast against light backgrounds � consider a darker shade.</p>}</div>{selectedCategory === 'BIRTHDAY' && <label className="block text-sm font-medium">Age<input className={input} value={draft.age} onChange={event => setField('age', event.target.value)} placeholder={sample.age} /></label>}{selectedCategory === 'ANNIVERSARY' && <label className="block text-sm font-medium">Years together<input className={input} value={draft.years} onChange={event => setField('years', event.target.value)} placeholder={sample.years} /></label>}</div>
            <button className={`${button} w-full bg-[#365841] text-white`} type="submit">Create</button>
          </div><aside className="min-w-0 rounded-xl border border-[#e0e5d9] bg-[#f5f6f1] p-3 sm:p-4"><div className="mb-3 flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2">{selectedTemplate && <EventPhoto src={media(templatePreviewImage(selectedTemplate))} fallbackSrc={previewImages[selectedTemplate.category.toUpperCase()] || previewImages.CORPORATE} alt="" className="h-10 w-12 shrink-0 rounded-md object-cover" />}<div><p className="text-sm font-medium">{selectedTemplate?.name || 'Invitation preview'}</p><p className="text-xs text-[#77816c]">Updates as you edit</p></div></div><span className="text-xs uppercase tracking-wider text-[#77816c]">{mobilePreview ? 'Mobile' : 'Desktop'}</span></div><div ref={livePreviewScrollRef} data-invite-preview-scroll className="max-h-[78vh] overflow-auto rounded-lg border border-[#e0e5d9] bg-white p-2"><div style={{ zoom: previewZoom / 100, transition: 'zoom 180ms ease' }}><div className={mobilePreview ? 'mx-auto max-w-[390px]' : 'w-full'}>{selectedTemplateHtml ? <HtmlTemplatePreview key={selectedTemplate?.id ?? 'unselected'} htmlCode={selectedTemplateHtml} eventPreview={templateEventPreview} focusField={previewTemplateId ? undefined : activePreviewField || undefined} rsvpHref="#customize-invitation" title="HTML template preview" soundOn={previewSoundOn} /> : selectedTemplateConfig && !usesNativePremiumWeddingPreview ? <TemplateConfigPreview config={selectedTemplateConfig} eventPreview={templateEventPreview} focusField={previewTemplateId ? undefined : activePreviewField || undefined} fallbackImage={selectedTemplate?.previewImage ? media(selectedTemplate.previewImage) : ''} externalScroll /> : <InvitationDesignPreview invitation={invitation} viewport={mobilePreview ? 'mobile' : 'desktop'} soundOn={previewSoundOn} />}</div></div></div><audio ref={previewAudioRef} src={previewMusicSource} loop preload="none" className="hidden" /><p className="mt-3 text-center text-xs text-[#77816c]">Sample details fill empty fields until you add your own.</p></aside></form>
        </section>
      </>}
      {previewTemplateId && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-stone-950/65 p-3 backdrop-blur-sm sm:p-6" onMouseDown={event => { if (event.target === event.currentTarget) setPreviewTemplateId(null); }}><section role="dialog" aria-modal="true" aria-labelledby="design-preview-title" className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#f8f9f5] shadow-2xl"><header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e1e6db] bg-white px-4 py-3 sm:px-6"><div><p className="text-xs font-semibold uppercase tracking-[.12em] text-[#718067]">DESIGN PREVIEW</p><h2 id="design-preview-title" className="mt-0.5 font-serif text-xl">{selectedTemplate?.name || 'Invitation preview'}</h2></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg bg-[#eef1e8] p-1"><button type="button" onClick={() => setMobilePreview(false)} aria-pressed={!mobilePreview} className={`${button} min-h-9 px-3 text-xs ${!mobilePreview ? 'bg-white shadow-sm' : ''}`}>Desktop</button><button type="button" onClick={() => setMobilePreview(true)} aria-pressed={mobilePreview} className={`${button} min-h-9 px-3 text-xs ${mobilePreview ? 'bg-white shadow-sm' : ''}`}>Mobile</button></div><PreviewZoomControls value={previewZoom} onChange={setPreviewZoom} /><PreviewSoundToggle soundOn={previewSoundOn} onToggle={handlePreviewSoundToggle} /><button type="button" onClick={() => setPreviewTemplateId(null)} aria-label="Close preview" className={`${button} min-h-9 border border-[#dfe5d5] bg-white px-3 text-[#365841]`}>× <span className="ml-1 hidden sm:inline">Close Preview</span></button></div></header><div ref={designPreviewScrollRef} className="min-h-0 flex-1 overflow-auto p-3 sm:p-5"><div ref={designPreviewContentScrollRef} data-invite-preview-scroll className="mx-auto max-w-5xl rounded-xl border border-[#e0e5d9] bg-white p-2 sm:p-3"><div style={{ zoom: previewZoom / 100, transition: 'zoom 180ms ease' }}><div className={mobilePreview ? 'mx-auto max-w-[390px]' : 'w-full'}>{selectedTemplateHtml ? <HtmlTemplatePreview key={selectedTemplate?.id ?? 'unselected'} htmlCode={selectedTemplateHtml} eventPreview={templateEventPreview} focusField={previewTemplateId ? undefined : activePreviewField || undefined} rsvpHref="#customize-invitation" title="HTML template preview" soundOn={previewSoundOn} /> : selectedTemplateConfig && !usesNativePremiumWeddingPreview ? <TemplateConfigPreview config={selectedTemplateConfig} eventPreview={templateEventPreview} focusField={previewTemplateId ? undefined : activePreviewField || undefined} fallbackImage={selectedTemplate?.previewImage ? media(selectedTemplate.previewImage) : ''} externalScroll /> : <InvitationDesignPreview invitation={invitation} viewport={mobilePreview ? 'mobile' : 'desktop'} soundOn={previewSoundOn} />}</div></div></div><p className="mt-3 text-center text-xs text-[#77816c]">Preview updates as you edit your invitation details.</p></div><footer className="flex flex-wrap justify-end gap-2 border-t border-[#e1e6db] bg-white px-4 py-3 sm:px-6"><button type="button" onClick={() => setPreviewTemplateId(null)} className={`${button} border border-[#dfe5d5] text-[#365841]`}>Close Preview</button><button type="button" onClick={() => { setPreviewTemplateId(null); window.setTimeout(() => { document.getElementById('customize-invitation')?.scrollIntoView({ behavior: 'smooth' }); customizeHeadingRef.current?.focus({ preventScroll: true }); }, 0); }} className={`${button} bg-[#365841] text-white`}>Customize This Design</button></footer></section></div>}
      <footer className="mt-12 border-t border-[#e4e8df] bg-white"><div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-[#70796b] sm:px-8"><div><BrandLogo showTagline={false} className="scale-90 origin-left" /><p className="mt-1">© {new Date().getFullYear()} Gather. Made for moments.</p></div><nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-5"><a className="hover:text-[#365841]" href="/templates">Browse designs</a><a className="hover:text-[#365841]" href="/login">Sign in</a><span title="Privacy information is provided by your platform administrator">Privacy</span><span title="Terms are provided by your platform administrator">Terms</span><span>Need help? Contact your platform administrator.</span></nav></div></footer>
      {notice && <div role="status" className="fixed bottom-5 left-1/2 z-[70] w-[92%] max-w-lg -translate-x-1/2 rounded-xl bg-[#304e39] px-5 py-4 text-sm text-white shadow-xl">{notice}</div>}
    </div>
  </main>;
}

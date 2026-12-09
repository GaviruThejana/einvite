import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, media } from '../../services/api';
import { useAuth } from '../../auth';
import { createCustomer as createCustomerRequest, listCustomers, resetCustomerPassword, toggleCustomer as toggleCustomerRequest } from '../../services/customers';
import { createEvent, createTemplate, deleteEvent, deleteTemplate, listEvents, listTemplates, updateEvent, updateTemplate } from '../../services/events';
import { uploadAudio, uploadMedia } from '../../services/media';
import { downloadEventRsvpsCsv, listEventRsvpPage } from '../../services/rsvps';
import type { GuestPage } from '../../services/rsvps';
import { Icon } from '../../components/Icon';
import { Modal } from '../../components/Modal';
import { EventPhoto as Photo } from '../../components/EventPhoto';
import { PreviewZoomControls } from '../../components/PreviewZoomControls';
import { PreviewSoundToggle } from '../../components/PreviewSoundToggle';
import { CorporateInvitationPreview } from '../../components/CorporateInvitationPreview';
import { createTemplateConfig, HtmlTemplatePreview, parseTemplateConfig, resolveTemplateHtmlSource, TemplateConfigPreview, type TemplateConfig, type TemplateEventPreview } from '../../components/TemplateConfigPreview';
import { StatusBadge as Badge } from '../../components/StatusBadge';
import { InvitationDesignPreview } from '../PublicInvitation';
import type { Customer, EventDraft, EventItem, Guest, Template, WorkspaceModal as ModalKind, WorkspaceView as View } from '../../types/models';
import { BLANK_EVENT_DRAFT as blankDraft } from '../../types/models';
import { categoryName, composeCoupleInvitationTitle, getApiMessage, isCoupleInvitationCategory, parseCoupleNames, toLocalDateTimeInput as localDateTime } from '../../utils/format';
import { clearGuestInvitationDraft, loadGuestInvitationDraft } from '../../utils/guestDraft';
import { setEmbeddedAnniversaryPreviewSound, usePreviewSound } from '../../hooks/usePreviewSound';
import { previewFieldFromTarget, previewValue } from '../../utils/previewData';
import { getInvitationSample } from '../../utils/invitationSamples';
import { formatAgenda } from '../../utils/agenda';
import { SAKURA_EVENT_DATA_FIELDS, SAKURA_EVENT_DEFAULTS } from '../../utils/sakuraVerse';

const photos: Record<string, string> = {
  WEDDING: '/images/wedding_3D.png',
  BIRTHDAY: '/images/birthday.png',
  ENGAGEMENT: '/images/engagement.png',
  ANNIVERSARY: '/images/anivasary.png',
  CORPORATE: '/images/coparete.png',
};
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const input = 'mt-2 min-h-11 w-full rounded-lg border border-[#dfe3dc] bg-white px-3 text-sm text-[#273b30] outline-none focus:ring-2 focus:ring-[#64866d]';
const statuses = ['All statuses', 'ATTENDING', 'MAYBE', 'DECLINED'];
type TemplateEditorMode = 'json' | 'html';
type TemplateEditorDraft = { id: string; name: string; category: string; renderer: string; description: string; previewImage: string; config: string; mode: TemplateEditorMode; htmlCode: string };
function getTemplateHtml(template?: Template): string {
  return resolveTemplateHtmlSource(template);
}

function Workspace() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const routerNavigate = useNavigate();
  const isAdmin = user?.role === 'ADMIN';
  const [events, setEvents] = useState<EventItem[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [guestStats, setGuestStats] = useState<Record<string, Omit<GuestPage, 'rows' | 'page' | 'pageSize' | 'totalPages'>>>({});
  const [guestPageRows, setGuestPageRows] = useState<Guest[]>([]);
  const [guestPageNumber, setGuestPageNumber] = useState(1);
  const [guestPageMeta, setGuestPageMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [guestPageLoading, setGuestPageLoading] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [view, setView] = useState<View>('Overview');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All statuses');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [guestLoadError, setGuestLoadError] = useState('');
  const [modal, setModal] = useState<ModalKind>('');
  const [mobileNav, setMobileNav] = useState(false);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<EventItem | null>(null);
  const [draft, setDraft] = useState<EventDraft>(blankDraft);
  const [templateDraft, setTemplateDraft] = useState<TemplateEditorDraft>({ id: '', name: '', category: 'WEDDING', renderer: 'wedding-3d', description: '', previewImage: '', config: JSON.stringify(createTemplateConfig('WEDDING'), null, 2), mode: 'json', htmlCode: '' });
  const [templatePreviewConfig, setTemplatePreviewConfig] = useState<TemplateConfig>(() => createTemplateConfig('WEDDING'));
  const [templateJsonError, setTemplateJsonError] = useState('');
  const [editorPane, setEditorPane] = useState<'edit' | 'preview'>('edit');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [previewZoom, setPreviewZoom] = useState(100);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const [activePreviewField, setActivePreviewField] = useState('');
  const [editedPreviewFields, setEditedPreviewFields] = useState<Set<string>>(() => new Set());
  const [uploading, setUploading] = useState(false);
  const [uploadingTemplateImage, setUploadingTemplateImage] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const coverUploadInputRef = useRef<HTMLInputElement>(null);
  const galleryUploadInputRef = useRef<HTMLInputElement>(null);
  const templateImageInputRef = useRef<HTMLInputElement>(null);
  const [deletingEventIds, setDeletingEventIds] = useState<Set<string>>(() => new Set());
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [savingReset, setSavingReset] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [customerDraft, setCustomerDraft] = useState({ name: '', email: '', password: '' });
  const [resetCustomer, setResetCustomer] = useState<Customer | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const loadRequestId = useRef(0);
  const resumeDraftStarted = useRef(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0; });
    return () => cancelAnimationFrame(frame);
  }, [draft.templateId, previewViewport, previewZoom]);

  const load = useCallback(async () => {
    const requestId = ++loadRequestId.current;
    setLoading(true); setLoadError(''); setGuestLoadError('');
    try {
      const [nextEvents, nextCustomers, nextTemplates] = await Promise.all([
        listEvents(),
        isAdmin ? listCustomers() : Promise.resolve([]),
        listTemplates(),
      ]);
      if (requestId !== loadRequestId.current) return;
      setEvents(nextEvents); setCustomers(nextCustomers); setTemplates(nextTemplates);
      setSelectedEventId(current => current && current !== 'all' && nextEvents.some(event => event.id === current) ? current : nextEvents[0]?.id || 'all');
      const results = await Promise.all(nextEvents.map(async event => {
        try { return await listEventRsvpPage(event.id, 1, 4); }
        catch { return null; }
      }));
      if (requestId !== loadRequestId.current) return;
      setGuests(results.flatMap(page => page?.rows || []));
      setGuestStats(Object.fromEntries(nextEvents.flatMap((event, index) => { const page = results[index]; return page ? [[event.id, { total: page.total, attending: page.attending, maybe: page.maybe, declined: page.declined, headcount: page.headcount }]] : []; })));
      if (results.some(page => page === null)) setGuestLoadError('Some guest summaries could not be refreshed. Retry to load current responses.');
    } catch (error: unknown) {
      if (requestId === loadRequestId.current) setLoadError(getApiMessage(error, 'We could not load your workspace. Please try again.'));
    } finally { if (requestId === loadRequestId.current) setLoading(false); }
  }, [isAdmin]);

  useEffect(() => { void load(); return () => { loadRequestId.current += 1; }; }, [load]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 4200); return () => window.clearTimeout(timer); }, [notice]);

  useEffect(() => {
    if (!user || !new URLSearchParams(location.search).has('resumeGuestDraft') || resumeDraftStarted.current) return;
    resumeDraftStarted.current = true;
    const resume = async () => {
      if (user.role !== 'CUSTOMER') {
        routerNavigate('/admin', { replace: true });
        return;
      }
      try {
        const saved = await loadGuestInvitationDraft();
        if (!saved) { routerNavigate('/dashboard', { replace: true }); return; }
        const imageUrl = saved.cover ? await uploadMedia(saved.cover) : saved.form.imageUrl;
        const galleryUrls = await Promise.all(saved.galleryFiles.map(file => uploadMedia(file)));
        const musicUrl = saved.musicFile ? await uploadAudio(saved.musicFile) : saved.form.musicUrl;
        const { templateId, title, date, venue, ...eventData } = saved.form;
        await createEvent({
          templateId,
          title: title.trim(),
          date: new Date(date).toISOString(),
          venue: venue.trim(),
          data: { ...eventData, imageUrl, gallery: [...(saved.form.gallery || []), ...galleryUrls], musicUrl },
        });
        await clearGuestInvitationDraft();
        routerNavigate('/dashboard', { replace: true });
        await load();
        notify('Your invitation was created as a draft. Publish it from your dashboard when it is ready to share.');
      } catch (error: unknown) {
        routerNavigate('/dashboard', { replace: true });
        notify(`${getApiMessage(error, 'We could not finish creating your invitation. Your draft is still saved; try again from Templates.')}`);
      }
    };
    void resume();
  }, [user, location.search]);

  useEffect(() => {
    if (view !== 'Guest list') return;
    const eventIds = selectedEventId === 'all' ? events.map(event => event.id) : selectedEventId ? [selectedEventId] : [];
    const controller = new AbortController();
    setGuestPageLoading(true); setGuestLoadError('');
    Promise.all(eventIds.map(id => listEventRsvpPage(id, guestPageNumber, 25, controller.signal)))
      .then(pages => {
        if (controller.signal.aborted) return;
        const rows = pages.flatMap(page => page.rows).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
        setGuestPageRows(rows);
        setGuestPageMeta({ page: guestPageNumber, totalPages: Math.max(1, ...pages.map(page => page.totalPages)), total: pages.reduce((sum, page) => sum + page.total, 0) });
      })
      .catch((error: unknown) => { if (!controller.signal.aborted) setGuestLoadError(getApiMessage(error, 'Could not load this page of guest responses.')); })
      .finally(() => { if (!controller.signal.aborted) setGuestPageLoading(false); });
    return () => controller.abort();
  }, [view, events, selectedEventId, guestPageNumber]);

    const visibleGuests = useMemo(() => (view === 'Guest list' ? guestPageRows : guests).filter(guest => (view === 'Guest list' || !selectedEventId || selectedEventId === 'all' || guest.eventId === selectedEventId) && `${guest.guestName} ${guest.email || ''} ${guest.phone || ''}`.toLowerCase().includes(query.toLowerCase()) && (filter === 'All statuses' || guest.status === filter)), [view, guestPageRows, guests, selectedEventId, query, filter]);
  const filteredEvents = events.filter(event => `${event.title} ${customers.find(customer => customer.id === event.customerId)?.name || ''} ${event.template.category}`.toLowerCase().includes(query.toLowerCase()) && (filter === 'All statuses' || (filter === 'Published' ? event.published : !event.published)));
  const filteredCustomers = customers.filter(customer => `${customer.name} ${customer.email}`.toLowerCase().includes(query.toLowerCase()));
  const selectedStats = selectedEventId === 'all' ? Object.values(guestStats).reduce((sum, item) => ({ total: sum.total + item.total, attending: sum.attending + item.attending, maybe: sum.maybe + item.maybe, declined: sum.declined + item.declined, headcount: sum.headcount + item.headcount }), { total: 0, attending: 0, maybe: 0, declined: 0, headcount: 0 }) : guestStats[selectedEventId] || { total: 0, attending: 0, maybe: 0, declined: 0, headcount: 0 };
  const attending = selectedStats.attending;
  const maybe = selectedStats.maybe;
  const declined = selectedStats.declined;
  const headcount = selectedStats.headcount;
  const overviewCounts = Object.values(guestStats).reduce((sum, item) => ({ attending: sum.attending + item.attending, maybe: sum.maybe + item.maybe, declined: sum.declined + item.declined }), { attending: 0, maybe: 0, declined: 0 });
  const overviewHeadcount = Object.values(guestStats).reduce((sum, item) => sum + item.headcount, 0);
  const chart = [{ name: 'Attending', count: overviewCounts.attending, color: '#71856a' }, { name: 'Maybe', count: overviewCounts.maybe, color: '#d7c397' }, { name: 'Declined', count: overviewCounts.declined, color: '#d59b8f' }];
  const guestRows = view === 'Overview' ? guests.slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 4) : visibleGuests;
  const templateExample = useMemo<TemplateEventPreview>(() => {
    const example = getInvitationSample(templateDraft.category);
    const [groomName = '', brideName = ''] = isCoupleInvitationCategory(templateDraft.category) ? example.title.split(' & ') : [];
    return { category: templateDraft.category, title: example.title, groomName, brideName, eventName: categoryName(templateDraft.category), date: example.date, venue: example.venue, message: example.message, dress: example.dress, agenda: example.agenda, age: example.age || undefined };
  }, [templateDraft.category]);

  const previewCategory = templates.find(template => template.id === draft.templateId)?.category?.toUpperCase() || 'CORPORATE';
  const isCoupleCategory = isCoupleInvitationCategory(previewCategory);
  const previewTemplate = templates.find(template => template.id === draft.templateId);
  const isSakuraVerse = Boolean(previewTemplate && (previewTemplate.id === 'seed-wedding-sakura-verse' || /sakura\s*verse/i.test(`${previewTemplate.name} ${previewTemplate.renderer}`)));
  const previewSample = getInvitationSample(previewCategory);
  const sampleField = useCallback((value: string, key: string, fallback: string) => previewValue(value, editedPreviewFields.has(key), fallback), [editedPreviewFields]);
  const previewTemplateHtml = useMemo(() => getTemplateHtml(previewTemplate), [previewTemplate]);
  const usesNativePremiumWeddingPreview = !previewTemplateHtml && Boolean(previewTemplate && /premium|primium/i.test(`${previewTemplate.id} ${previewTemplate.name} ${previewTemplate.renderer}`));
  const previewTemplateConfig = useMemo<TemplateConfig | null>(() => {
    if (!previewTemplate) return null;
    const templateWithConfigAliases = previewTemplate as Template & { templateConfig?: unknown; template_config?: unknown; schema?: unknown; configJson?: unknown; config_json?: unknown };
    const savedConfig = templateWithConfigAliases.config ?? templateWithConfigAliases.templateConfig ?? templateWithConfigAliases.template_config ?? templateWithConfigAliases.schema ?? templateWithConfigAliases.configJson ?? templateWithConfigAliases.config_json;
    if (!savedConfig) return null;
    const serialized = typeof savedConfig === 'string' ? savedConfig : JSON.stringify(savedConfig);
    const parsed = parseTemplateConfig(serialized);
    return parsed.config && Object.keys(parsed.config).length > 0 ? parsed.config : null;
  }, [previewTemplate]);
  const liveTemplateEvent = useMemo<TemplateEventPreview>(() => ({
    category: previewCategory,
    templateId: previewTemplate?.id,
    templateName: previewTemplate?.name,
    templateRenderer: previewTemplate?.renderer,
    title: sampleField(draft.title, 'title', previewSample.title),
    coupleNames: [sampleField(draft.groomName, 'groomName', isCoupleCategory ? parseCoupleNames(previewSample.title).groomName : ''), sampleField(draft.brideName, 'brideName', isCoupleCategory ? parseCoupleNames(previewSample.title).brideName : '')].filter(Boolean).join(' & ') || sampleField(draft.title, 'title', previewSample.title),
    groomName: sampleField(draft.groomName, 'groomName', isCoupleCategory ? parseCoupleNames(previewSample.title).groomName : ''),
    brideName: sampleField(draft.brideName, 'brideName', isCoupleCategory ? parseCoupleNames(previewSample.title).brideName : ''),
    hostName: draft.hostName || '',
    eventName: sampleField(draft.eventName, 'eventName', `${categoryName(previewCategory)} celebration`),
    date: sampleField(draft.date, 'date', previewSample.date),
    venue: sampleField(draft.venue, 'venue', previewSample.venue),
    message: sampleField(draft.message, 'message', previewSample.message),
    dress: sampleField(draft.dress, 'dress', previewSample.dress),
    mapUrl: sampleField(draft.mapUrl, 'mapUrl', previewSample.mapUrl),
    agenda: formatAgenda(sampleField(draft.agenda, 'agenda', previewSample.agenda)),
    age: sampleField(draft.age, 'age', previewSample.age),
    years: sampleField(draft.years, 'years', previewSample.years),
    imageUrl: draft.imageUrl ? media(draft.imageUrl) : editedPreviewFields.has('image') ? '' : photos[previewCategory] || photos.CORPORATE,
    videoUrl: draft.videoUrl ? media(draft.videoUrl) : '',
    arrivalTime: draft.arrivalTime,
    ceremonyTime: draft.ceremonyTime,
    ceremonyVenue: draft.ceremonyVenue,
    venueNotes: draft.venueNotes,
    accommodation: draft.accommodation,
    stayDetails: draft.stayDetails,
    rsvpDate: draft.rsvpDate,
    gallery: draft.gallery.map(media),
    familyLine: draft.familyLine,
    heroTagline: draft.heroTagline,
    heroHeading: draft.heroHeading,
    heroDescription: draft.heroDescription,
    groomProfession: draft.groomProfession,
    groomBadge: draft.groomBadge,
    groomFullName: draft.groomFullName,
    groomParents: draft.groomParents,
    groomBio: draft.groomBio,
    brideProfession: draft.brideProfession,
    brideBadge: draft.brideBadge,
    brideFullName: draft.brideFullName,
    brideParents: draft.brideParents,
    brideBio: draft.brideBio,
    storyScene1Badge: draft.storyScene1Badge,
    storyScene1Title: draft.storyScene1Title,
    storyScene1Description: draft.storyScene1Description,
    storyScene2Badge: draft.storyScene2Badge,
    storyScene2Title: draft.storyScene2Title,
    storyScene2Description: draft.storyScene2Description,
    storyScene3Badge: draft.storyScene3Badge,
    storyScene3Title: draft.storyScene3Title,
    storyScene3Description: draft.storyScene3Description,
    saveTheDateLabel: draft.saveTheDateLabel,
    ceremonyTitle: draft.ceremonyTitle,
    ceremonyDate: draft.ceremonyDate,
    ceremonyMapUrl: draft.ceremonyMapUrl,
    ceremonyVenueName: draft.ceremonyVenueName,
    receptionTitle: draft.receptionTitle,
    receptionDate: draft.receptionDate,
    receptionTime: draft.receptionTime,
    receptionVenue: draft.receptionVenue,
    receptionMapUrl: draft.receptionMapUrl,
    rsvpClosingNote: draft.rsvpClosingNote,
  }), [draft, sampleField, previewSample, isCoupleCategory, previewCategory, previewTemplate]);
  const liveHtmlTemplateEvent = liveTemplateEvent;
  const previewMusicSource = draft.musicUrl ? media(draft.musicUrl) : undefined;
  const { audioRef: previewAudioRef, soundOn: previewSoundOn, toggleSound: togglePreviewSound } = usePreviewSound(previewMusicSource);
  const handlePreviewSoundToggle = () => {
    const next = !previewSoundOn;
    setEmbeddedAnniversaryPreviewSound(next);
    void togglePreviewSound().then(() => { if (next && previewMusicSource && previewAudioRef.current?.paused) setEmbeddedAnniversaryPreviewSound(false); });
  };
  const previewInvitation = useMemo(() => ({
    id: selected?.id || 'editor-preview',
    slug: selected?.slug || 'editor-preview',
    title: isCoupleCategory ? composeCoupleInvitationTitle(liveTemplateEvent.groomName || '', liveTemplateEvent.brideName || '', liveTemplateEvent.eventName || '', liveTemplateEvent.title || '') : liveTemplateEvent.title || '',
    date: liveTemplateEvent.date || '',
    venue: liveTemplateEvent.venue || '',
    data: {
      color: draft.color || previewSample.color,
      message: liveTemplateEvent.message || '',
      mapUrl: liveTemplateEvent.mapUrl || '',
      dress: liveTemplateEvent.dress || '',
      agenda: formatAgenda(liveTemplateEvent.agenda),
      imageUrl: liveTemplateEvent.imageUrl || '',
      videoUrl: liveTemplateEvent.videoUrl || '',
      musicUrl: draft.musicUrl,
      gallery: liveTemplateEvent.gallery || [],
      age: liveTemplateEvent.age || '',
      years: liveTemplateEvent.years || '',
      groomName: draft.groomName,
      brideName: draft.brideName,
      hostName: draft.hostName,
      eventName: draft.eventName,
      arrivalTime: draft.arrivalTime,
      ceremonyTime: draft.ceremonyTime,
      ceremonyVenue: draft.ceremonyVenue,
      venueNotes: draft.venueNotes,
      accommodation: draft.accommodation,
      stayDetails: draft.stayDetails,
      rsvpDate: draft.rsvpDate,
      ...Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, draft[key]])),
    },
    template: { id: previewTemplate?.id, name: previewTemplate?.name, renderer: previewTemplate?.renderer, category: previewCategory },
  }), [selected?.id, selected?.slug, draft, previewCategory, previewSample, previewTemplate, isCoupleCategory, liveTemplateEvent]);

  const navigate = (next: View) => { setView(next); setQuery(''); setFilter('All statuses'); setMobileNav(false); };
  const notify = (message: string) => setNotice(message);
  const startCreate = (templateId = '') => { setEditedPreviewFields(new Set()); setActivePreviewField(''); setSelected(null); const chosenTemplateId = templateId || templates.find(template => template.active)?.id || ''; const chosenTemplate = templates.find(template => template.id === chosenTemplateId); const sakura = chosenTemplate?.id === 'seed-wedding-sakura-verse' || /sakura\s*verse/i.test(`${chosenTemplate?.name || ''} ${chosenTemplate?.renderer || ''}`); setDraft({ ...blankDraft, ...(sakura ? SAKURA_EVENT_DEFAULTS : {}), templateId: chosenTemplateId, customerId: isAdmin ? customers.find(customer => customer.active)?.id || '' : user?.id || '' }); setEditorPane('edit'); setPreviewViewport('desktop'); setModal('event'); };
  const selectEventTemplate = (templateId: string) => {
    setActivePreviewField('');
    if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
    const nextTemplate = templates.find(template => template.id === templateId);
    setDraft(current => {
      const isSakura = nextTemplate?.id === 'seed-wedding-sakura-verse' || /sakura\s*verse/i.test(`${nextTemplate?.name || ''} ${nextTemplate?.renderer || ''}`);
      const sakuraFields = isSakura ? Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, current[key] || SAKURA_EVENT_DEFAULTS[key] || ''])) : {};
      if (!isCoupleInvitationCategory(nextTemplate?.category)) return { ...current, ...sakuraFields, templateId };
      const parsed = parseCoupleNames(current.title);
      const groomName = current.groomName || parsed.groomName;
      const brideName = current.brideName || parsed.brideName;
      const eventName = current.eventName || (!groomName && !brideName ? current.title : '');
      return { ...current, ...sakuraFields, templateId, groomName, brideName, eventName, title: composeCoupleInvitationTitle(groomName, brideName, eventName) };
    });
  };
  const updateCoupleField = (field: 'groomName' | 'brideName' | 'eventName', value: string) => setDraft(current => {
    const next = { ...current, [field]: value };
    next.title = composeCoupleInvitationTitle(next.groomName, next.brideName, next.eventName);
    return next;
  });
  const startEdit = (event: EventItem) => {
    setEditedPreviewFields(new Set()); setActivePreviewField('');
    setSelected(event);
    const coupleCategory = isCoupleInvitationCategory(event.template.category);
    const oldTitleParts = parseCoupleNames(event.title);
    const eventNameFromTitle = coupleCategory && !event.data.eventName && event.title.includes(' — ') ? event.title.split(' — ').slice(1).join(' — ') : '';
    const isSakura = event.template.id === 'seed-wedding-sakura-verse' || /sakura\s*verse/i.test(`${event.template.name} ${event.template.renderer}`);
    const savedSakuraFields = Object.fromEntries(SAKURA_EVENT_DATA_FIELDS.map(key => [key, event.data[key] === undefined ? (isSakura ? SAKURA_EVENT_DEFAULTS[key] || '' : '') : String(event.data[key] ?? '')]));
    setDraft({ ...blankDraft, ...savedSakuraFields, customerId: event.customerId, templateId: event.templateId, title: event.title, groomName: String(event.data.groomName || oldTitleParts.groomName), brideName: String(event.data.brideName || oldTitleParts.brideName), hostName: String(event.data.hostName || ''), eventName: String(event.data.eventName || eventNameFromTitle), date: localDateTime(event.date), venue: event.venue, color: String(event.data.color || '#71856a'), message: String(event.data.message || ''), mapUrl: String(event.data.mapUrl || ''), imageUrl: String(event.data.imageUrl || ''), videoUrl: String(event.data.videoUrl || ''), arrivalTime: String(event.data.arrivalTime || event.data.arrival_time || ''), ceremonyTime: String(event.data.ceremonyTime || event.data.ceremony_time || ''), ceremonyVenue: String(event.data.ceremonyVenue || event.data.ceremony_venue || ''), venueNotes: String(event.data.venueNotes || event.data.venue_notes || ''), accommodation: String(event.data.accommodation || event.data.stay || event.data.hotel || ''), stayDetails: String(event.data.stayDetails || event.data.stay_details || event.data.accommodationDetails || ''), rsvpDate: String(event.data.rsvpDate || event.data.rsvp_date || ''), musicUrl: String(event.data.musicUrl || ''), gallery: Array.isArray(event.data.gallery) ? event.data.gallery as string[] : [], age: String(event.data.age || ''), years: String(event.data.years || ''), dress: String(event.data.dress || ''), agenda: Array.isArray(event.data.agenda) ? event.data.agenda.join(', ') : String(event.data.agenda || '') });
    setEditorPane('edit'); setPreviewViewport('desktop');
    setModal('event');
  };
  const saveEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingEvent || uploading) return;
    setSavingEvent(true);
    try {
      const { customerId, templateId, title, date, venue, ...data } = draft;
      const common = { title: title.trim(), date: new Date(date).toISOString(), venue: venue.trim() };
      if (isAdmin && selected) await updateEvent(selected.id, { ...common, data: { ...selected.data, ...data } });
      else if (isAdmin) await createEvent({ ...common, customerId, templateId, data });
      else if (!selected) await createEvent({ ...common, templateId, data });
      else if (selected) await updateEvent(selected.id, { ...common, data: { ...selected.data, ...data } });
      setModal(''); await load(); notify(selected ? 'Event details saved.' : 'Your event is ready to make memories.');
    } catch (error: unknown) { notify(getApiMessage(error, 'We could not save this event. Please check the details.')); }
    finally { setSavingEvent(false); }
  };
  const togglePublished = async (event: EventItem) => {
    try {
      const response = await updateEvent(event.id, { published: !event.published });
      const updated = response.data as EventItem;
      await load();
      notify(updated.published ? `Invitation published: ${window.location.origin}/invite/${encodeURIComponent(updated.slug)}` : 'Invitation unpublished.');
    } catch (error: unknown) { notify(getApiMessage(error, 'Could not change the invitation status.')); }
  };
  const removeEvent = async (event: EventItem) => {
    if (!isAdmin || deletingEventIds.has(event.id)) return;
    if (!window.confirm(`Delete “${event.title}” and its guest responses? This cannot be undone.`)) return;
    setDeletingEventIds(current => new Set(current).add(event.id));
    try {
      await deleteEvent(event.id);
      setEvents(current => current.filter(item => item.id !== event.id));
      setGuests(current => current.filter(guest => guest.eventId !== event.id));
      setGuestStats(current => { const next = { ...current }; delete next[event.id]; return next; });
      setSelectedEventId(current => current === event.id ? 'all' : current);
      notify(`“${event.title}” was deleted.`);
    } catch (error: unknown) {
      notify(getApiMessage(error, `Could not delete “${event.title}”.`));
    } finally {
      setDeletingEventIds(current => { const next = new Set(current); next.delete(event.id); return next; });
    }
  };
  const copyLink = async (event: EventItem) => { try { await navigator.clipboard.writeText(`${window.location.origin}/invite/${event.slug}`); notify('Invitation link copied.'); } catch { notify('Clipboard access is unavailable in this browser.'); } };
  const shareLink = async (event: EventItem) => {
    const url = `${window.location.origin}/invite/${encodeURIComponent(event.slug)}`;
    if (navigator.share) {
      try { await navigator.share({ title: event.title, text: `You’re invited: ${event.title}`, url }); }
      catch (error) { if (error instanceof Error && error.name !== 'AbortError') await copyLink(event); }
    } else await copyLink(event);
  };
  const shareWhatsApp = (event: EventItem) => {
    const url = `${window.location.origin}/invite/${encodeURIComponent(event.slug)}`;
    const text = encodeURIComponent(`You’re invited: ${event.title}\n${url}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };
  const openInvite = (event: EventItem) => { if (!event.published) { notify('Publish this invitation before opening its public link.'); return; } window.open(`/invite/${event.slug}`, '_blank', 'noopener,noreferrer'); };
  const addCustomer = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (savingCustomer) return; setSavingCustomer(true); try { await createCustomerRequest(customerDraft); setCustomerDraft({ name: '', email: '', password: '' }); setModal(''); await load(); notify('Customer account created.'); } catch (error: unknown) { notify(getApiMessage(error, 'Could not create the customer account.')); } finally { setSavingCustomer(false); } };
  const toggleCustomer = async (customer: Customer) => { try { await toggleCustomerRequest(customer.id); await load(); notify(`Customer ${customer.active ? 'deactivated' : 'activated'}.`); } catch { notify('Could not update this customer.'); } };
  const saveResetPassword = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!resetCustomer || savingReset) return; setSavingReset(true); try { await resetCustomerPassword(resetCustomer.id, resetPassword); setModal(''); setResetPassword(''); setResetCustomer(null); notify('Customer password updated.'); } catch (error: unknown) { notify(getApiMessage(error, 'Could not update the password.')); } finally { setSavingReset(false); } };
  const uploadImage = async (file?: File, gallery = false) => {
    if (!file) return;
    const currentImageCount = draft.gallery.length + (draft.imageUrl ? 1 : 0);
    if (gallery && currentImageCount >= 8) { notify('An invitation can include up to 8 images total, including its cover.'); return; }
    if (!gallery && !draft.imageUrl && currentImageCount >= 8) { notify('Remove a gallery image before adding a cover so the invitation stays within 8 images.'); return; }
    setUploading(true);
    try { const url = await uploadMedia(file); setDraft(current => gallery ? { ...current, gallery: [...current.gallery, url] } : { ...current, imageUrl: url }); }
    catch (error: any) { notify(error.response?.data?.message || 'Image upload failed. Images must be JPEG, PNG, WebP, or GIF under 5 MB.'); }
    finally { setUploading(false); }
  };
  const uploadTemplateImage = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) { notify('Choose a JPEG, PNG, WebP, or GIF image for the template preview.'); return; }
    if (file.size > 1 * 1024 * 1024) { notify('Template preview images must be 1 MB or smaller.'); return; }
    setUploadingTemplateImage(true);
    try {
      const url = await uploadMedia(file);
      setTemplateDraft(current => ({ ...current, previewImage: url }));
      notify('Template preview image uploaded.');
    } catch (error: unknown) {
      notify(getApiMessage(error, 'Could not upload the template preview image.'));
    } finally {
      setUploadingTemplateImage(false);
      if (templateImageInputRef.current) templateImageInputRef.current.value = '';
    }
  };
  const uploadGallery = async (files: FileList | null) => { if (!files) return; const slots = Math.max(0, 8 - draft.gallery.length - (draft.imageUrl ? 1 : 0)); for (const file of Array.from(files).slice(0, slots)) await uploadImage(file, true); if (files.length > slots) notify('Only images that fit within the 8 total image limit were uploaded.'); };
  const uploadEventMusic = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try { const url = await uploadAudio(file); setDraft(current => ({ ...current, musicUrl: url })); notify('Invitation music uploaded.'); }
    catch (error: any) { notify(error.response?.data?.message || 'Audio upload failed. Use MP3, M4A, AAC, OGG, WAV, or WebM up to 15 MB.'); }
    finally { setUploading(false); }
  };
  const updateTemplateJson = (config: string) => {
    setTemplateDraft(current => ({ ...current, config }));
    const parsed = parseTemplateConfig(config);
    if (parsed.config) {
      setTemplatePreviewConfig(parsed.config);
      setTemplateJsonError('');
    } else {
      // Keep the last valid configuration visible while the user finishes editing JSON.
      setTemplateJsonError(parsed.error);
    }
  };
  const openTemplateEditor = (template?: Template) => {
    const templateAliases = template as (Template & { templateConfig?: unknown; template_config?: unknown; schema?: unknown; configJson?: unknown; config_json?: unknown }) | undefined;
    const savedConfig = templateAliases?.config ?? templateAliases?.templateConfig ?? templateAliases?.template_config ?? templateAliases?.schema ?? templateAliases?.configJson ?? templateAliases?.config_json;
    const rawHtml = template ? resolveTemplateHtmlSource(template) : '';
    const rawHtmlDocument = Boolean(rawHtml);
    const defaultConfig = createTemplateConfig(template?.category || 'WEDDING');
    const rawConfigText = typeof savedConfig === 'string' && !rawHtmlDocument
      ? savedConfig
      : JSON.stringify(savedConfig && typeof savedConfig !== 'string' ? savedConfig : defaultConfig, null, 2);
    const parsed = parseTemplateConfig(rawConfigText);
    const configRecord = parsed.config || {};
    const resolvedHtml = rawHtml || resolveTemplateHtmlSource(configRecord);
    const modeValue = String(configRecord.renderMode ?? configRecord.templateMode ?? configRecord.mode ?? '').trim().toLowerCase();
    const mode: TemplateEditorMode = rawHtmlDocument || modeValue === 'html' || (!modeValue && Boolean(resolvedHtml.trim())) ? 'html' : 'json';
    const htmlKeys = new Set(['html', 'htmlcode', 'htmltemplate', 'templatehtml', 'markup', 'sourcehtml', 'rendermode', 'templatemode', 'mode']);
    const jsonConfig = Object.fromEntries(Object.entries(configRecord).filter(([key]) => !htmlKeys.has(key.toLowerCase().replace(/[-_]/g, ''))));
    const nextDraft: TemplateEditorDraft = template ? {
      id: template.id,
      name: template.name,
      category: template.category,
      renderer: template.renderer,
      description: template.description || '',
      previewImage: template.previewImage || '',
      config: JSON.stringify(jsonConfig, null, 2),
      mode,
      htmlCode: resolvedHtml,
    } : { id: '', name: '', category: 'WEDDING', renderer: 'wedding-3d', description: '', previewImage: '', config: JSON.stringify(createTemplateConfig('WEDDING'), null, 2), mode: 'json', htmlCode: '' };
    setTemplateDraft(nextDraft);
    setTemplatePreviewConfig(parsed.config || createTemplateConfig(nextDraft.category));
    setTemplateJsonError(parsed.error);
    setModal('template');
  };
  const saveTemplate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    let config: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(templateDraft.config || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Template config must be a JSON object.');
      config = parsed as Record<string, unknown>;
    } catch (error) {
      if (templateDraft.mode === 'json') { notify(error instanceof Error ? error.message : 'Enter valid template JSON.'); return; }
      config = templatePreviewConfig;
    }
    if (templateDraft.mode === 'html' && !templateDraft.htmlCode.trim()) { notify('Add HTML code before saving this template.'); return; }
    try {
      const designConfig = { ...config, templateMode: templateDraft.mode, htmlCode: templateDraft.htmlCode.trim() };
      const payload = { name: templateDraft.name.trim(), category: templateDraft.category, renderer: templateDraft.renderer.trim(), description: templateDraft.description.trim(), previewImage: templateDraft.previewImage.trim(), config: designConfig };
      if (templateDraft.id) await updateTemplate(templateDraft.id, payload);
      else await createTemplate(payload);
      setModal(''); await load(); notify(templateDraft.id ? 'Template details saved.' : 'Template created.');
    } catch (error: unknown) { notify(getApiMessage(error, 'Could not save this template.')); }
  };
  const toggleTemplate = async (template: Template) => {
    try { await updateTemplate(template.id, { active: !template.active }); await load(); notify(template.active ? 'Template hidden from customers.' : 'Template is available to customers.'); }
    catch (error: unknown) { notify(getApiMessage(error, 'Could not update this template.')); }
  };
  const removeTemplate = async (template: Template) => {
    if (!window.confirm(`Delete “${template.name}”? Templates already used by events must be disabled instead.`)) return;
    try { await deleteTemplate(template.id); await load(); notify('Template deleted.'); }
    catch (error: unknown) { notify(getApiMessage(error, 'Could not delete this template.')); }
  };
  const exportCsv = async () => {
    if (exporting || !selectedEventId || selectedEventId === 'all') { if (selectedEventId === 'all') notify('Choose one event to export its complete guest list.'); return; }
    setExporting(true);
    try { const data = await downloadEventRsvpsCsv(selectedEventId); const url = URL.createObjectURL(data); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'guests.csv'; document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch { notify('Could not export this guest list.'); }
    finally { setExporting(false); }
  };
  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (savingPassword) return; setSavingPassword(true); setPasswordMessage('');
    try { await api.post('/auth/password', { currentPassword, newPassword }); setCurrentPassword(''); setNewPassword(''); setPasswordMessage('Your password has been updated.'); }
    catch (error: unknown) { setPasswordMessage(getApiMessage(error, 'Could not update your password. Check your current password.')); }
    finally { setSavingPassword(false); }
  };

  const navItems: [View, string][] = isAdmin ? [['Overview', 'grid'], ['Events', 'calendar'], ['Customers', 'users'], ['Templates', 'template'], ['Guest list', 'users']] : [['Overview', 'grid'], ['Events', 'calendar'], ['Templates', 'template'], ['Guest list', 'users']];
  const title = view === 'Overview' ? `Welcome back, ${user?.name?.split(' ')[0] || 'friend'}.` : view === 'Guest list' ? 'Every guest, every detail.' : view === 'Events' ? 'Make room for memorable.' : view === 'Templates' ? 'Set the tone for something special.' : view === 'Customers' ? 'Good people. Great moments.' : 'Make yourself at home.';
  const guestTable = <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-y border-[#edf0e9] bg-[#fafbf8] text-xs text-[#687168]"><tr>{['Guest & contact', 'Event', 'Response', 'Guests', 'Received'].map(label => <th key={label} className="px-5 py-3 font-medium">{label}</th>)}</tr></thead><tbody>{guestRows.map(guest => <tr key={guest.id} className="border-b border-[#eef0eb] last:border-0 hover:bg-[#fafbf8]"><td className="px-5 py-4"><div className="flex items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eeeee6] text-xs text-[#606c56]">{guest.guestName.split(' ').map(part => part[0]).join('').slice(0, 2)}</span><div className="font-medium">{guest.guestName}{(guest.email || guest.phone) && <div className="mt-0.5 space-y-0.5 text-xs font-normal text-[#6b746b]">{guest.email && <div>{guest.email}</div>}{guest.phone && <div>{guest.phone}</div>}</div>}{guest.dietary && <p className="mt-2 text-xs font-normal text-[#74806a]">Dietary: {guest.dietary}</p>}{guest.message && <p className="mt-1 max-w-xs truncate text-xs font-normal italic text-[#74806a]" title={guest.message}>“{guest.message}”</p>}</div></div></td><td className="px-5 py-4 text-[#647063]">{events.find(event => event.id === guest.eventId)?.title || 'Event'}</td><td className="px-5 py-4"><Badge status={guest.status} /></td><td className="px-5 py-4 text-[#647063]">{guest.guestCount.toString().padStart(2, '0')}</td><td className="px-5 py-4 text-xs text-[#647063]">{new Date(guest.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td></tr>)}</tbody></table>{!guestRows.length && <p className="p-10 text-center text-sm text-[#647063]">No guests found. Try a different search or response filter.</p>}</div>;

  return <div className="min-h-screen overflow-x-hidden bg-[#f8f9f5] font-sans text-[#273b30]">
    <aside className={`${mobileNav ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-40 w-[250px] flex-col border-r border-[#e6e9df] bg-[#f1f3eb] px-5 py-7 lg:flex`}>
      <button className="mb-1 flex min-h-11 items-center gap-2.5 px-3 text-left text-[34px] font-semibold tracking-[-2px]" onClick={() => navigate('Overview')}><span className="flex h-8 w-8 items-center justify-center text-[#53735a]"><Icon name="sparkle" className="h-8 w-8" /></span>gather<span className="text-[#7d8c73]">.</span></button>
      <p className="mb-11 pl-[53px] text-xs tracking-wide text-[#64715e]">Made for moments.</p>
      <div className="mb-3 px-3 text-xs font-medium tracking-[.13em] text-[#6c7665]">WORKSPACE</div>
      <nav className="space-y-1">{navItems.map(([label, icon]) => <button key={label} onClick={() => navigate(label)} className={`${button} w-full justify-start gap-3 px-3 ${view === label ? 'bg-[#dfe7d7] text-[#36533e]' : 'text-[#62705f] hover:bg-[#e9ede2]'}`} aria-current={view === label ? 'page' : undefined}><Icon name={icon} />{label}{label === 'Events' && <span className="ml-auto rounded bg-white/70 px-2 py-0.5 text-xs">{events.length}</span>}</button>)}</nav>
      <div className="mt-auto pt-12"><div className="mb-5 rounded-xl border border-[#dce3d1] bg-[#e9eedf] p-4"><Icon name="sparkle" className="mb-3 text-[#637951]" /><p className="text-sm font-medium">A little inspiration?</p><p className="mt-1 text-xs leading-5 text-[#626f57]">Beautiful beginnings start with the perfect invitation.</p><button onClick={() => navigate(isAdmin ? 'Templates' : 'Events')} className="mt-3 flex min-h-11 items-center gap-2 text-xs font-semibold">{isAdmin ? 'Explore templates' : 'Explore your events'} <Icon name="arrow" className="h-4 w-4" /></button></div>{[['Settings', 'settings'], ['Help & resources', 'help']].map(([label, icon]) => <button key={label} className={`${button} w-full justify-start px-3 text-[#62705f]`} onClick={() => label === 'Settings' ? navigate('Settings') : setModal('help')}><Icon name={icon} />{label}</button>)}<div className="mt-5 flex items-center gap-3 border-t border-[#dfe5d7] px-2 pt-5"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#dce3d1] text-sm font-medium">{user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2)}</span><div className="min-w-0 text-sm font-medium">{user?.name}<p className="text-xs font-normal text-[#65715e]">{isAdmin ? 'Workspace admin' : 'Event customer'}</p></div><button className="ml-auto min-h-11" aria-label="Open settings" onClick={() => navigate('Settings')}><Icon name="settings" className="h-4 w-4" /></button></div></div>
    </aside>

    <div className="lg:ml-[250px]">
      <header className="flex min-h-[76px] items-center justify-between border-b border-[#e7eae2] bg-white/80 px-4 sm:px-6 lg:px-9"><div className="flex items-center gap-3"><button onClick={() => setMobileNav(value => !value)} aria-label="Toggle navigation" className={`${button} lg:hidden`}><Icon name="grid" /></button><span className="text-sm text-[#7a8274]">Workspace</span><span className="text-[#9aa28e]">/</span><span className="text-sm font-medium">{view}</span></div><div className="flex items-center gap-3 sm:gap-5"><span className="hidden text-xs text-[#65715e] md:block">A little planning. A lot of magic.</span><button className="relative flex min-h-11 min-w-11 items-center justify-center" aria-label="View RSVP activity" onClick={() => setModal('notifications')}><Icon name="bell" />{guests.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#c19965]" />}</button><span className="h-7 w-px bg-[#e4e8df]" /><button className={`${button} px-2 text-[#62705f]`} onClick={() => { logout(); window.location.assign('/'); }}><Icon name="logout" className="h-4 w-4" /><span className="hidden sm:inline">Sign out</span></button></div></header>
      <main className="mx-auto max-w-[1550px] p-4 sm:p-6 lg:p-9">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[.12em] text-[#77816c]"><span className="h-1.5 w-1.5 rounded-full bg-[#8a9b74]" />YOUR MOMENTS, BEAUTIFULLY MANAGED</div><h1 className="font-serif text-[30px] leading-tight tracking-[-.8px] sm:text-[38px]">{title}{view === 'Overview' && <span className="ml-2 text-[#b59b6e]">✳</span>}</h1><p className="mt-2 text-sm text-[#70796b]">{view === 'Overview' ? 'Here’s what’s happening with your celebrations. Let’s make them special.' : 'Thoughtfully simple tools. More time for what matters.'}</p></div>{(view === 'Events' || view === 'Overview') && <button onClick={() => startCreate()} className={`${button} bg-[#365841] px-5 text-white shadow-sm`}><Icon name="plus" className="h-4 w-4" />Create event</button>}{view === 'Templates' && isAdmin && <button onClick={() => openTemplateEditor()} className={`${button} bg-[#365841] px-5 text-white shadow-sm`}><Icon name="plus" className="h-4 w-4" />Add template</button>}{view === 'Customers' && isAdmin && <button onClick={() => setModal('customer')} className={`${button} bg-[#365841] px-5 text-white shadow-sm`}><Icon name="plus" className="h-4 w-4" />Add customer</button>}</div>

        {loadError && <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#ead1c8] bg-[#fff6f2] p-4 text-sm text-[#854b3d]">{loadError}<button className={`${button} border border-[#e5c7bd]`} onClick={() => void load()}>Try again</button></div>}
        {guestLoadError && !loadError && <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eadfbd] bg-[#fffaf0] p-4 text-sm text-[#705d35]">{guestLoadError}<button className={`${button} border border-[#e5dbbd]`} onClick={() => void load()}>Refresh workspace</button></div>}
        {loading ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map(item => <div key={item} className="h-48 animate-pulse rounded-xl bg-[#e9ede2]" />)}</div> : <>
          {view === 'Overview' && <>
            <section className={`mb-8 grid grid-cols-2 gap-3 md:gap-5 ${isAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
              {[{ label: 'Total events', value: events.length, detail: `${events.filter(event => event.published).length} published & ready to celebrate`, icon: 'calendar', color: 'bg-[#edf0e5]' }, { label: 'Total RSVPs', value: guests.length, detail: 'Every reply is a little closer', icon: 'link', color: 'bg-[#f3ebdf]' }, { label: 'Attending guests', value: guests.filter(guest => guest.status === 'ATTENDING').reduce((sum, guest) => sum + guest.guestCount, 0), detail: `${guests.filter(guest => guest.status === 'ATTENDING').length} confirmed responses`, icon: 'users', color: 'bg-[#e8eee5]' }, ...(isAdmin ? [{ label: 'Your customers', value: customers.length, detail: `${customers.filter(customer => customer.active).length} active customer accounts`, icon: 'users', color: 'bg-[#eeeaf2]' }] : [])].map(stat => <div key={stat.label} className="rounded-xl border border-[#e4e8df] bg-white p-4 md:p-5"><div className="flex items-center justify-between"><p className="text-sm text-[#697462]">{stat.label}</p><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${stat.color}`}><Icon name={stat.icon} className="h-[18px] w-[18px]" /></span></div><p className="mt-2 text-[34px] font-medium tracking-[-1px] tabular-nums">{String(stat.value).padStart(2, '0')}</p><p className="mt-2 text-xs text-[#6d7865]">{stat.detail}</p></div>)}
            </section>
            <section className="relative mb-8 flex min-h-[154px] items-center overflow-hidden rounded-xl border border-[#dfe5d4] bg-[#edf0e3] px-6 py-6 md:px-8"><div className="relative z-10 max-w-[75%]"><span className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium tracking-[.08em] text-[#667653]"><Icon name="sparkle" className="h-3.5 w-3.5" />LITTLE DETAILS. LASTING MEMORIES.</span><h2 className="font-serif text-[24px] tracking-[-.4px] sm:text-[27px]">Every great gathering starts with an invitation.</h2><p className="mt-1.5 text-sm text-[#68745e]">Find a design that feels just right, and make it your own.</p><button onClick={() => navigate(isAdmin ? 'Templates' : 'Events')} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[#43603b]">{isAdmin ? 'Find your perfect template' : 'See your invitations'} <Icon name="arrow" className="h-4 w-4" /></button></div><div className="absolute -right-10 bottom-[-48px] hidden h-64 w-64 rounded-full border border-[#d8dfca] sm:block"><div className="absolute inset-5 rounded-full border border-[#d8dfca]" /><div className="absolute left-10 top-14 grid h-32 w-24 -rotate-[17deg] place-items-center rounded border border-[#d8d3ba] bg-[#faf8ee] font-serif text-xl shadow-lg">You’re<br />invited.</div><div className="absolute right-8 top-8 grid h-32 w-24 rotate-[15deg] place-items-center rounded bg-[#879678] p-3 font-serif text-xl italic text-white shadow-lg">let’s<br />gather</div></div></section>
            <section className="mb-8"><div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-3"><h2 className="text-lg font-semibold">Upcoming events</h2><span className="rounded-full bg-[#e9ede2] px-2 py-0.5 text-xs text-[#637357]">{events.length} events</span></div><button className={`${button} px-0 text-[#647159]`} onClick={() => navigate('Events')}>View all events <Icon name="arrow" className="h-4 w-4" /></button></div><EventGrid events={events.slice(0, 3)} customers={customers} onEdit={startEdit} onToggle={togglePublished} onCopy={copyLink} onShare={shareLink} onWhatsApp={shareWhatsApp} onOpen={openInvite} onDelete={removeEvent} deletingEventIds={deletingEventIds} isAdmin={isAdmin} /></section>
            <section className="grid gap-6 xl:grid-cols-[1fr_300px]"><div className="min-w-0 overflow-hidden rounded-xl border border-[#e2e7dc] bg-white"><div className="flex items-center justify-between gap-3 p-5"><div><h2 className="font-semibold">The latest replies</h2><p className="mt-1 text-xs text-[#74806a]">Good company is on its way.</p></div><button className={`${button} px-2 text-xs text-[#65735d]`} onClick={() => navigate('Guest list')}>View guest list <Icon name="arrow" className="h-4 w-4" /></button></div><div className="px-5 pb-5">{guestTable}</div></div><section className="rounded-xl border border-[#e2e7dc] bg-white p-5"><h2 className="font-semibold">A happy headcount</h2><p className="mt-1 text-xs text-[#74806a]">Your RSVP snapshot, at a glance.</p><div role="img" aria-label={`${guests.length} replies: ${overviewCounts.attending} attending, ${overviewCounts.maybe} maybe, ${overviewCounts.declined} declined`} className="relative mx-auto my-6 flex h-36 w-36 items-center justify-center rounded-full" style={{ background: `conic-gradient(#71856a 0 ${overviewCounts.attending / Math.max(guests.length, 1) * 100}%, #d7c397 ${overviewCounts.attending / Math.max(guests.length, 1) * 100}% ${(overviewCounts.attending + overviewCounts.maybe) / Math.max(guests.length, 1) * 100}%, #e8d8cf 0 100%)` }}><div className="flex h-[112px] w-[112px] flex-col items-center justify-center rounded-full bg-white"><strong className="text-3xl font-medium">{guests.length}</strong><span className="text-xs text-[#74806a]">responses</span></div></div><div className="space-y-3">{[['Attending', '#71856a', overviewCounts.attending], ['Maybe', '#d7c397', overviewCounts.maybe], ['Declined', '#e8d8cf', overviewCounts.declined]].map(([label, color, count]) => <div key={String(label)} className="flex items-center gap-2 text-xs text-[#65735e]"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: String(color) }} />{label}<span className="ml-auto font-medium text-[#35472e]">{count}</span></div>)}</div><p className="mt-4 text-xs text-[#74806a]">{overviewHeadcount} confirmed guests expected</p><div className="mt-5 h-36 border-t border-[#eef0e8] pt-4"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart}><XAxis dataKey="name" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} width={24} tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="count" radius={[5, 5, 0, 0]}>{chart.map(item => <Cell key={item.name} fill={item.color} />)}</Bar></BarChart></ResponsiveContainer></div></section></section>
          </>}

          {view === 'Events' && <section className="mb-8"><div className="mb-5 flex flex-wrap gap-3"><input className={`${input} mt-0 max-w-md`} aria-label="Search events" placeholder="Search events, customers, or categories…" value={query} onChange={event => setQuery(event.target.value)} /><select aria-label="Filter events" className={`${input} mt-0 max-w-44`} value={filter} onChange={event => setFilter(event.target.value)}>{['All statuses', 'Published', 'Draft'].map(status => <option key={status}>{status}</option>)}</select></div><EventGrid events={filteredEvents} customers={customers} onEdit={startEdit} onToggle={togglePublished} onCopy={copyLink} onShare={shareLink} onWhatsApp={shareWhatsApp} onOpen={openInvite} onDelete={removeEvent} deletingEventIds={deletingEventIds} isAdmin={isAdmin} /></section>}

          {view === 'Guest list' && <>
            <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{[['Responses', selectedStats.total], ['Attending', attending], ['Declined', declined], ['Maybe', maybe], ['Headcount', headcount]].map(([label, count]) => <div key={String(label)} className="rounded-xl border border-[#e4e8df] bg-white p-4 text-center"><p className="text-2xl font-medium tabular-nums">{count}</p><p className="mt-1 text-xs text-[#697462]">{label}</p></div>)}</section>
            <section className="overflow-hidden rounded-xl border border-[#e1e6db] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><h2 className="font-semibold">Your guest list</h2><p className="mt-1 text-xs text-[#74806a]">Search and response filters apply to the visible page. CSV includes every response for one selected event.</p></div><button className={`${button} border border-[#dce3d3]`} disabled={selectedEventId === 'all' || exporting} onClick={() => void exportCsv()}><Icon name="download" className="h-4 w-4" />{exporting ? 'Preparing…' : 'Export full event CSV'}</button></div>
              <div className="flex flex-wrap gap-3 px-5 pb-5"><select aria-label="Choose event" className={`${input} mt-0 max-w-64`} value={selectedEventId} onChange={event => { setSelectedEventId(event.target.value); setGuestPageNumber(1); }}><option value="all">All events</option>{events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}</select><input className={`${input} mt-0 max-w-sm`} placeholder="Search name or email…" aria-label="Search guests" value={query} onChange={event => { setQuery(event.target.value); setGuestPageNumber(1); }} /><select className={`${input} mt-0 max-w-44`} aria-label="Filter responses" value={filter} onChange={event => { setFilter(event.target.value); setGuestPageNumber(1); }}>{statuses.map(status => <option key={status} value={status}>{status === 'All statuses' ? status : categoryName(status)}</option>)}</select></div>
              {guestLoadError && <p role="alert" className="mx-5 mb-4 rounded-lg bg-[#fff4ee] p-3 text-sm text-[#8b493c]">{guestLoadError}</p>}
              {guestPageLoading ? <p className="px-5 pb-5 text-sm text-[#697462]">Loading guest responses…</p> : <><div className="px-5 pb-3">{guestTable}</div><div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#edf0e9] px-5 py-4"><p className="text-xs text-[#74806a]">Page {guestPageMeta.page} of {guestPageMeta.totalPages} · {guestPageMeta.total} responses</p><div className="flex gap-2"><button className={`${button} border border-[#dce3d3]`} disabled={guestPageNumber <= 1 || guestPageLoading} onClick={() => setGuestPageNumber(page => Math.max(1, page - 1))}>Previous</button><button className={`${button} border border-[#dce3d3]`} disabled={guestPageNumber >= guestPageMeta.totalPages || guestPageLoading} onClick={() => setGuestPageNumber(page => Math.min(guestPageMeta.totalPages, page + 1))}>Next</button></div></div></>}
            </section>
          </>}

          {view === 'Customers' && isAdmin && <section className="overflow-hidden rounded-xl border border-[#e1e6db] bg-white"><div className="p-5"><input aria-label="Search customers" className={`${input} mt-0 max-w-md`} placeholder="Find a customer…" value={query} onChange={event => setQuery(event.target.value)} /></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#f0f3e9] text-[#65715e]"><tr>{['Customer', 'Events', 'Status', 'Actions'].map(label => <th key={label} className="p-4 font-medium">{label}</th>)}</tr></thead><tbody>{filteredCustomers.map(customer => <tr key={customer.id} className="border-t border-[#e8ece2]"><td className="p-5 font-medium">{customer.name}<p className="mt-1 text-xs font-normal text-[#687560]">{customer.email}</p></td><td className="p-5">{events.filter(event => event.customerId === customer.id).length}</td><td className="p-5"><Badge status={customer.active ? 'Active' : 'Inactive'} /></td><td className="p-3"><div className="flex flex-wrap gap-2"><button className={`${button} border border-[#dce3d3]`} onClick={() => void toggleCustomer(customer)}>{customer.active ? 'Deactivate' : 'Activate'}</button><button className={`${button} border border-[#dce3d3]`} onClick={() => { setResetCustomer(customer); setModal('reset'); }}>Reset password</button></div></td></tr>)}</tbody></table>{!filteredCustomers.length && <p className="p-10 text-center text-sm text-[#647063]">No customers match your search.</p>}</div></section>}

          {view === 'Templates' && (
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {templates.map(template => {
                const category = template.category.toUpperCase();
                const image = template.previewImage ? media(template.previewImage) : photos[category] || photos.CORPORATE;
                return (
                  <article key={template.id} className={`overflow-hidden rounded-xl border bg-white ${template.active ? 'border-[#dfe5d7]' : 'border-amber-300 opacity-75'}`}>
                    <div className="relative h-72 overflow-hidden bg-[#eee9df]">
                      <Photo
                        src={image}
                        fallbackSrc={photos[category] || photos.CORPORATE}
                        alt={`${template.name} ${categoryName(template.category)} invitation template preview`}
                        className="absolute inset-0 h-full w-full object-cover object-center"
                      />
                      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/15 to-transparent" />
                      {!template.active && <span className="absolute right-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-[#7b612d]">Hidden</span>}
                    </div>
                    <div className="flex items-center justify-between gap-3 p-5">
                      <div className="min-w-0"><h2 className="font-serif text-xl">{template.name}</h2><p className="mt-1 text-xs text-[#6a765f]">{categoryName(template.category)} collection</p>{template.description && <p className="mt-2 line-clamp-2 text-xs text-[#6a765f]">{template.description}</p>}</div>
                      <button disabled={!template.active} className={`${button} shrink-0 bg-[#edf0e6]`} onClick={() => startCreate(template.id)}>Use design <Icon name="arrow" className="h-4 w-4" /></button>
                    </div>
                    {isAdmin && <div className="flex flex-wrap gap-2 border-t border-[#edf0e8] p-4"><button className={`${button} border border-[#dce3d3]`} onClick={() => openTemplateEditor(template)}>Edit details</button><button className={`${button} border border-[#dce3d3]`} onClick={() => void toggleTemplate(template)}>{template.active ? 'Disable' : 'Enable'}</button><button className={`${button} border border-[#efd6d1] text-[#9a5145]`} onClick={() => void removeTemplate(template)}>Delete</button></div>}                  </article>
                );
              })}
              {!templates.length && <p className="rounded-xl border border-dashed border-[#cbd4c2] p-12 text-center text-sm text-[#67745f]">No invitation templates are available yet.</p>}
            </div>
          )}

          {view === 'Settings' && <section className="max-w-2xl rounded-xl border border-[#e0e5d8] bg-white p-6 sm:p-8"><h2 className="font-serif text-2xl">Your account</h2><p className="mb-6 mt-2 text-sm text-[#6b775f]">Update your password securely for {user?.email}.</p><form onSubmit={changePassword} className="space-y-4"><label className="block text-sm">Current password<input className={input} type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} required /></label><label className="block text-sm">New password<input className={input} type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={event => setNewPassword(event.target.value)} required /></label><button className="min-h-11 rounded-lg bg-[#365841] px-5 text-sm font-medium text-white">Update password</button>{passwordMessage && <p role="status" className="text-sm text-[#43603b]">{passwordMessage}</p>}</form></section>}
        </>}

        <footer className="mt-9 flex flex-wrap items-center justify-between gap-3 border-t border-[#e5e9dd] pt-5 text-xs text-[#748068]"><span>Made for meaningful moments. Made with gather.</span><span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#80956f]" />Connected workspace · Your data is saved securely</span></footer>
      </main>
    </div>

    {notice && <div role="status" className="fixed bottom-6 left-1/2 z-[60] flex w-[90%] max-w-md -translate-x-1/2 items-center gap-3 rounded-xl bg-[#304e39] px-5 py-4 text-sm text-white shadow-xl"><Icon name="check" />{notice}</div>}
    {modal === 'event' && <Modal title={selected ? 'A few lovely details.' : 'Let’s make a moment.'} close={() => setModal('')} className="max-w-7xl"><form onSubmit={saveEvent} onFocusCapture={event => { const field = previewFieldFromTarget(event.target); if (field) setActivePreviewField(field); }} onChangeCapture={event => { const field = previewFieldFromTarget(event.target); if (field) setEditedPreviewFields(current => { const next = new Set(current).add(field); if (['groomName', 'brideName', 'eventName'].includes(field)) next.add('title'); return next; }); }} onClickCapture={event => { const field = previewFieldFromTarget(event.target); if (field && /remove|clear/i.test((event.target as HTMLElement).textContent || '')) setEditedPreviewFields(current => new Set(current).add(field)); }} className="space-y-4">
      <div className="grid grid-cols-2 rounded-xl bg-[#eef1e8] p-1 lg:hidden" role="tablist" aria-label="Editor panel"><button type="button" role="tab" aria-selected={editorPane === 'edit'} onClick={() => setEditorPane('edit')} className={`min-h-10 rounded-lg text-sm ${editorPane === 'edit' ? 'bg-white font-medium shadow-sm' : 'text-[#68765e]'}`}>Edit details</button><button type="button" role="tab" aria-selected={editorPane === 'preview'} onClick={() => setEditorPane('preview')} className={`min-h-10 rounded-lg text-sm ${editorPane === 'preview' ? 'bg-white font-medium shadow-sm' : 'text-[#68765e]'}`}>Live preview</button></div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.9fr)]"><div className={`${editorPane === 'preview' ? 'hidden lg:block' : ''} max-h-[68vh] space-y-4 overflow-y-auto pr-1`}><p className="text-sm text-[#6b775f]">{selected ? 'Keep the important details just the way you want them.' : 'Start with the essentials. You can always make it your own.'}</p>
      {!selected && isAdmin && <label className="block text-sm">Customer<select className={input} value={draft.customerId} onChange={event => setDraft({ ...draft, customerId: event.target.value })} required><option value="">Choose a customer</option>{customers.filter(customer => customer.active || customer.id === draft.customerId).map(customer => <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>)}</select></label>}
      {!selected && <label className="block text-sm">Invitation template<select className={input} value={draft.templateId} onChange={event => selectEventTemplate(event.target.value)} required><option value="">Choose a design</option>{templates.filter(template => template.active || template.id === draft.templateId).map(template => <option key={template.id} value={template.id}>{template.name} · {categoryName(template.category)}</option>)}</select>{previewTemplate && <span className="mt-2 flex items-center gap-2 text-xs text-[#65715e]"><Photo src={previewTemplate.previewImage ? media(previewTemplate.previewImage) : photos[previewTemplate.category.toUpperCase()] || photos.CORPORATE} fallbackSrc={photos[previewTemplate.category.toUpperCase()] || photos.CORPORATE} alt="" className="h-9 w-12 rounded object-cover" />Selected design: {previewTemplate.name}</span>}</label>}
      {isCoupleCategory ? <><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">Groom Name<input className={input} value={draft.groomName} onChange={event => updateCoupleField('groomName', event.target.value)} required maxLength={60} placeholder="Groom’s name" /></label><label className="block text-sm">Bride Name<input className={input} value={draft.brideName} onChange={event => updateCoupleField('brideName', event.target.value)} required maxLength={60} placeholder="Bride’s name" /></label></div><label className="block text-sm">Event Name <span className="text-xs text-[#77816c]">(optional)</span><input className={input} value={draft.eventName} onChange={event => updateCoupleField('eventName', event.target.value)} maxLength={80} placeholder={`${categoryName(previewCategory)} celebration`} /></label></> : <label className="block text-sm">Names or event title<input className={input} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} required maxLength={120} placeholder="A celebration worth remembering" /></label>}
      {isSakuraVerse && <details open className="rounded-xl border border-[#e0e5d8] bg-[#f8f9f5] p-4"><summary className="cursor-pointer text-sm font-semibold text-[#304e39]">Sakura Verse design details</summary><p className="mt-2 text-xs text-[#748068]">These fields are saved with the invitation and update its live preview as you edit.</p><div className="mt-4 grid gap-4 sm:grid-cols-2">{([
        ['familyLine', 'Family line / eyebrow'], ['heroTagline', 'Hero tagline / quote'], ['heroHeading', 'Hero narrative heading'], ['heroDescription', 'Hero narrative description', true],
        ['groomProfession', 'Groom profession'], ['groomBadge', 'Groom badge'], ['groomFullName', 'Groom full name'], ['groomParents', 'Groom parents'], ['groomBio', 'Groom biography', true],
        ['brideProfession', 'Bride profession'], ['brideBadge', 'Bride badge'], ['brideFullName', 'Bride full name'], ['brideParents', 'Bride parents'], ['brideBio', 'Bride biography', true],
        ['storyScene1Badge', 'Scene 01 badge'], ['storyScene1Title', 'Scene 01 heading'], ['storyScene1Description', 'Scene 01 description', true],
        ['storyScene2Badge', 'Scene 02 badge'], ['storyScene2Title', 'Scene 02 heading'], ['storyScene2Description', 'Scene 02 description', true],
        ['storyScene3Badge', 'Scene 03 badge'], ['storyScene3Title', 'Scene 03 heading'], ['storyScene3Description', 'Scene 03 description', true],
        ['saveTheDateLabel', 'Save-the-date label'], ['ceremonyTitle', 'Ceremony title'], ['ceremonyDate', 'Ceremony date'], ['ceremonyTime', 'Ceremony / auspicious time'], ['ceremonyVenueName', 'Ceremony venue'], ['ceremonyMapUrl', 'Ceremony Google Maps link'], ['rsvpDate', 'RSVP deadline'],
        ['receptionTitle', 'Reception title'], ['receptionDate', 'Reception date'], ['receptionTime', 'Reception time'], ['receptionVenue', 'Reception venue'], ['receptionMapUrl', 'Reception Google Maps link'], ['rsvpClosingNote', 'RSVP deadline / closing note', true],
      ] as const).map(([key, label, multiline]) => <label key={key} data-preview-field={key} className="block text-sm">{label}{key === 'rsvpDate' ? <input className={input} type="date" value={draft.rsvpDate} onChange={event => setDraft(current => ({ ...current, rsvpDate: event.target.value }))} /> : multiline ? <textarea className={`${input} min-h-20 py-3`} maxLength={1000} value={draft[key]} onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))} /> : <input className={input} type={key === 'ceremonyMapUrl' || key === 'receptionMapUrl' ? 'url' : 'text'} maxLength={240} value={draft[key]} onChange={event => setDraft(current => ({ ...current, [key]: event.target.value }))} placeholder={key === 'ceremonyMapUrl' || key === 'receptionMapUrl' ? 'https://maps.google.com/…' : undefined} />}</label>)}</div></details>}
      <label className="block text-sm">Host / organizer <span className="text-xs text-[#77816c]">(optional)</span><input className={input} value={draft.hostName} onChange={event => setDraft({ ...draft, hostName: event.target.value })} maxLength={120} placeholder="e.g., The Perera family" /></label>
      <label className="block text-sm">Date & time<input className={input} type="datetime-local" value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} required /></label>
      <label className="block text-sm">Venue<input className={input} value={draft.venue} onChange={event => setDraft({ ...draft, venue: event.target.value })} required maxLength={200} placeholder="Where the memories will happen" /></label>
      <><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">Map URL<input className={input} type="url" value={draft.mapUrl} onChange={event => setDraft({ ...draft, mapUrl: event.target.value })} placeholder="https://maps.google.com/…" /></label><label className="block text-sm">Dress code<input className={input} value={draft.dress} onChange={event => setDraft({ ...draft, dress: event.target.value })} placeholder="Optional" /></label></div><label className="block text-sm">A note for your guests<textarea className={`${input} min-h-20 py-3`} value={draft.message} onChange={event => setDraft({ ...draft, message: event.target.value })} maxLength={1000} placeholder="Share a little about the occasion…" /></label><label className="block text-sm">Timeline <span className="text-xs text-[#77816c]">(separate moments with commas)</span><input className={input} value={draft.agenda} onChange={event => setDraft({ ...draft, agenda: event.target.value })} placeholder="Welcome drinks, Dinner, Dancing" /></label><label className="block text-sm">{isSakuraVerse ? 'Hero video / couple media URL' : 'Invitation video URL'} <span className="text-xs text-[#77816c]">(optional)</span><input className={input} type="url" value={draft.videoUrl || ""} onChange={event => setDraft({ ...draft, videoUrl: event.target.value })} placeholder="https://…" /></label>{['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(previewTemplate?.id || '') && <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">Arrival time<input className={input} value={draft.arrivalTime} onChange={event => setDraft({ ...draft, arrivalTime: event.target.value })} placeholder="3:30 PM" /></label><label className="block text-sm">Ceremony time<input className={input} value={draft.ceremonyTime} onChange={event => setDraft({ ...draft, ceremonyTime: event.target.value })} placeholder="4:00 PM" /></label><label className="block text-sm">Ceremony venue<input className={input} value={draft.ceremonyVenue} onChange={event => setDraft({ ...draft, ceremonyVenue: event.target.value })} placeholder="Where vows will take place" /></label><label className="block text-sm">Venue notes<input className={input} value={draft.venueNotes} onChange={event => setDraft({ ...draft, venueNotes: event.target.value })} placeholder="Parking or arrival information" /></label><label className="block text-sm">Accommodation<input className={input} value={draft.accommodation} onChange={event => setDraft({ ...draft, accommodation: event.target.value })} placeholder="Hotel or stay option" /></label><label className="block text-sm">Stay details<input className={input} value={draft.stayDetails} onChange={event => setDraft({ ...draft, stayDetails: event.target.value })} placeholder="Optional guest accommodation notes" /></label><label className="block text-sm">RSVP by<input className={input} type="date" value={draft.rsvpDate} onChange={event => setDraft({ ...draft, rsvpDate: event.target.value })} /></label></div>}<div className="grid gap-4 sm:grid-cols-3"><label className="block text-sm">Invitation color<input className={`${input} h-12 p-1`} type="color" value={draft.color} onChange={event => setDraft({ ...draft, color: event.target.value })} /></label><label className="block text-sm">Birthday age<input className={input} value={draft.age} onChange={event => setDraft({ ...draft, age: event.target.value })} /></label><label className="block text-sm">Anniversary years<input className={input} value={draft.years} onChange={event => setDraft({ ...draft, years: event.target.value })} /></label></div><div className="grid gap-4 sm:grid-cols-2"><div className="text-sm">Cover image<input ref={coverUploadInputRef} className={`${input} pt-2`} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { void uploadImage(event.target.files?.[0]); event.currentTarget.value = ''; }} />{draft.imageUrl && <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#43603b]"><span className="truncate">Cover uploaded</span><button type="button" className="min-h-9 text-[#8b4c43] underline" onClick={() => { setDraft(current => ({ ...current, imageUrl: '' })); if (coverUploadInputRef.current) coverUploadInputRef.current.value = ''; }}>Remove cover</button></div>}</div><div className="text-sm">Gallery images{previewTemplate?.id === 'seed-anniversary-velvet' && <span className="mt-1 block text-xs text-[#748068]">The first two gallery photos fill the Toast and Dance photo slots.</span>}<input ref={galleryUploadInputRef} className={`${input} pt-2`} type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { void uploadGallery(event.target.files); event.currentTarget.value = ''; }} />{draft.gallery.length > 0 && <ul className="mt-2 space-y-1 text-xs text-[#43603b]">{draft.gallery.map((url, index) => <li key={`${url.slice(0, 40)}-${index}`} className="flex items-center justify-between gap-2"><span className="truncate">Photo {index + 1}</span><button type="button" aria-label={`Remove gallery photo ${index + 1}`} className="min-h-9 shrink-0 text-[#8b4c43] underline" onClick={() => setDraft(current => ({ ...current, gallery: current.gallery.filter((_, itemIndex) => itemIndex !== index) }))}>Remove</button></li>)}</ul>}</div></div><label className="block text-sm">Optional invitation music<input className={`${input} pt-2`} type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm" onChange={event => void uploadEventMusic(event.target.files?.[0])} />{draft.musicUrl && <div className="mt-2"><audio controls preload="none" src={media(draft.musicUrl)} className="w-full" /><button type="button" className="mt-1 text-xs text-[#8b4c43]" onClick={() => setDraft(current => ({ ...current, musicUrl: '' }))}>Remove music</button></div>}<span className="mt-1 block text-xs text-[#77816c]">MP3, M4A, AAC, OGG, WAV or WebM · up to 15 MB</span></label></>
      {selected && isAdmin && <p className="text-xs text-[#69765e]">Customer and template remain fixed after an event is created.</p>}
      </div><aside className={`${editorPane === 'edit' ? 'hidden lg:block' : ''} min-w-0`} aria-label="Live invitation preview"><div className="sticky top-0 rounded-xl border border-[#dfe5d5] bg-[#eef1e8] p-3 sm:p-4"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2">{previewTemplate && <Photo src={previewTemplate.previewImage ? media(previewTemplate.previewImage) : photos[previewTemplate.category.toUpperCase()] || photos.CORPORATE} fallbackSrc={photos[previewTemplate.category.toUpperCase()] || photos.CORPORATE} alt="" className="h-10 w-12 shrink-0 rounded-md object-cover" />}<div><p className="text-sm font-medium text-[#304e39]">{previewTemplate?.name || 'Live invitation'}</p><p className="text-xs text-[#748068]">Updates as you edit</p></div></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg bg-white p-1" aria-label="Preview size"><button type="button" aria-pressed={previewViewport === 'desktop'} onClick={() => setPreviewViewport('desktop')} className={`rounded-md px-3 py-1.5 text-xs ${previewViewport === 'desktop' ? 'bg-[#365841] text-white' : 'text-[#68765e]'}`}>Desktop</button><button type="button" aria-pressed={previewViewport === 'mobile'} onClick={() => setPreviewViewport('mobile')} className={`rounded-md px-3 py-1.5 text-xs ${previewViewport === 'mobile' ? 'bg-[#365841] text-white' : 'text-[#68765e]'}`}>Mobile</button></div><PreviewZoomControls value={previewZoom} onChange={setPreviewZoom} /><PreviewSoundToggle soundOn={previewSoundOn} onToggle={handlePreviewSoundToggle} /></div></div><div ref={previewScrollRef} data-invite-preview-scroll className="h-[58vh] overflow-auto rounded-lg border border-[#d6ddcf] bg-white p-2"><div style={{ zoom: previewZoom / 100, transition: 'zoom 180ms ease' }}><div className={`${previewViewport === 'mobile' ? 'mx-auto max-w-[390px]' : 'w-full'} min-w-0 rounded-md shadow-sm`}>{previewTemplateHtml ? <HtmlTemplatePreview key={previewTemplate?.id ?? 'unselected'} htmlCode={previewTemplateHtml} eventPreview={liveHtmlTemplateEvent} focusField={activePreviewField} rsvpHref="#event-rsvp" title="HTML invitation preview" soundOn={previewSoundOn} /> : previewTemplateConfig && !usesNativePremiumWeddingPreview ? <TemplateConfigPreview config={previewTemplateConfig} eventPreview={liveTemplateEvent} focusField={activePreviewField} fallbackImage={previewTemplate?.previewImage ? media(previewTemplate.previewImage) : ''} externalScroll /> : previewCategory === 'CORPORATE' ? <CorporateInvitationPreview invitation={previewInvitation} viewport={previewViewport} /> : <InvitationDesignPreview invitation={previewInvitation} viewport={previewViewport} soundOn={previewSoundOn} />}</div></div></div><audio ref={previewAudioRef} src={previewMusicSource} loop preload="none" className="hidden" /><p className="mt-2 text-center text-xs text-[#748068]">Sample details fill empty fields until you add your own.</p></div></aside></div>
      <div className={`${editorPane === 'preview' ? 'hidden lg:flex' : 'flex'} justify-end gap-3 border-t border-[#dfe5d5] pt-5`}><button type="button" className={`${button} border border-[#dfe5d5]`} onClick={() => setModal('')}>Cancel</button><button disabled={uploading || savingEvent} className="min-h-11 rounded-lg bg-[#365841] px-5 text-sm font-medium text-white">{uploading ? 'Uploading…' : savingEvent ? 'Saving…' : selected ? 'Save changes' : 'Create event'} <Icon name="arrow" className="inline h-4 w-4" /></button></div>
    </form></Modal>}
    {modal === 'template' && isAdmin && <Modal title={templateDraft.id ? 'Edit invitation template.' : 'Add an invitation template.'} close={() => setModal('')}><form onSubmit={saveTemplate} className="space-y-4"><label className="block text-sm">Template name<input className={input} maxLength={100} value={templateDraft.name} onChange={event => setTemplateDraft({ ...templateDraft, name: event.target.value })} required /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm">Category<select className={input} value={templateDraft.category} onChange={event => { const category = event.target.value; if (!templateDraft.id) { const config = createTemplateConfig(category); const configText = JSON.stringify(config, null, 2); setTemplateDraft(current => ({ ...current, category, renderer: `${category.toLowerCase()}-3d`, config: configText, mode: 'json', htmlCode: '' })); setTemplatePreviewConfig(config); setTemplateJsonError(''); } else { setTemplateDraft(current => ({ ...current, category })); } }}>{['WEDDING','BIRTHDAY','ENGAGEMENT','ANNIVERSARY','CORPORATE'].map(category => <option key={category} value={category}>{categoryName(category)}</option>)}</select></label><label className="block text-sm">Renderer key<input className={input} maxLength={100} value={templateDraft.renderer} onChange={event => setTemplateDraft({ ...templateDraft, renderer: event.target.value })} required /></label></div><label className="block text-sm">Description<textarea className={`${input} py-3`} maxLength={500} value={templateDraft.description} onChange={event => setTemplateDraft({ ...templateDraft, description: event.target.value })} /></label><div className="space-y-2"><label className="block text-sm">Cover / thumbnail image URL<input className={input} maxLength={1500000} value={templateDraft.previewImage.startsWith('data:image/') ? '' : templateDraft.previewImage} onChange={event => setTemplateDraft(current => ({ ...current, previewImage: event.target.value }))} placeholder="https://… or /images/wedding.png" /></label><div className="flex flex-wrap items-center gap-3"><label className={`${button} min-h-9 cursor-pointer border border-[#dfe5d5] bg-white px-3 text-xs`}>{uploadingTemplateImage ? 'Uploading…' : 'Upload cover photo'}<input ref={templateImageInputRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploadingTemplateImage} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadTemplateImage(file); }} /></label>{templateDraft.previewImage && <button type="button" className="min-h-9 text-xs font-medium text-[#8b4c43] underline underline-offset-2" onClick={() => setTemplateDraft(current => ({ ...current, previewImage: '' }))}>Clear image</button>}<span className="text-xs text-[#718067]">JPEG, PNG, WebP, or GIF · up to 1 MB{templateDraft.previewImage.startsWith('data:image/') ? ' · Stored as uploaded image data' : ''}</span></div>{templateDraft.previewImage && <div className="h-36 w-full max-w-sm overflow-hidden rounded-lg border border-[#dfe5d5] bg-[#e8e9e1]"><Photo src={media(templateDraft.previewImage)} fallbackSrc={photos[templateDraft.category.toUpperCase()] || photos.CORPORATE} alt={`${templateDraft.name || 'Template'} cover preview`} className="h-full w-full object-cover" /></div>}</div><div className="space-y-3"><div role="tablist" aria-label="Template design source" className="inline-flex rounded-lg bg-[#eef1e8] p-1"><button type="button" role="tab" aria-selected={templateDraft.mode === 'json'} onClick={() => setTemplateDraft(current => ({ ...current, mode: 'json' }))} className={`${button} min-h-9 px-3 text-xs ${templateDraft.mode === 'json' ? 'bg-white shadow-sm' : ''}`}>JSON config</button><button type="button" role="tab" aria-selected={templateDraft.mode === 'html'} onClick={() => setTemplateDraft(current => ({ ...current, mode: 'html' }))} className={`${button} min-h-9 px-3 text-xs ${templateDraft.mode === 'html' ? 'bg-white shadow-sm' : ''}`}>HTML code</button></div><div className="grid gap-4 xl:grid-cols-2">{templateDraft.mode === 'json' ? <label className="block text-sm">Template config (JSON object)<textarea className={`${input} min-h-[360px] py-3 font-mono text-xs`} value={templateDraft.config} onChange={event => updateTemplateJson(event.target.value)} aria-invalid={Boolean(templateJsonError)} aria-describedby={templateJsonError ? 'template-json-error' : undefined} spellCheck={false} /></label> : <label className="block text-sm">HTML code<textarea className={`${input} min-h-[360px] py-3 font-mono text-xs`} value={templateDraft.htmlCode} onChange={event => setTemplateDraft(current => ({ ...current, htmlCode: event.target.value }))} spellCheck={false} placeholder="Paste a full HTML document or a snippet with optional style and script tags." /><span className="mt-1 block text-xs text-[#718067]">HTML runs in an isolated preview. Use tokens such as <code>{'{{groom_name}}'}</code>, <code>{'{{bride_name}}'}</code>, <code>{'{{event_name}}'}</code>, <code>{'{{date_time}}'}</code>, <code>{'{{venue}}'}</code>, <code>{'{{dress_code}}'}</code>, <code>{'{{message}}'}</code>, <code>{'{{timeline}}'}</code>, <code>{'{{image_url}}'}</code>, <code>{'{{gallery_images}}'}</code>, and <code>{'{{rsvp_button}}'}</code>.</span></label>}{templateDraft.mode === 'html' ? <HtmlTemplatePreview key={`${templateDraft.id || 'new'}-${templateDraft.category}`} htmlCode={templateDraft.htmlCode} eventPreview={templateExample} rsvpHref="#customize-invitation" title="HTML template live preview" /> : <TemplateConfigPreview config={templatePreviewConfig} syntaxError={templateJsonError} fallbackImage={media(templateDraft.previewImage)} />}</div></div><div className="flex justify-end gap-3"><button type="button" className={`${button} border border-[#dfe5d5]`} onClick={() => setModal('')}>Cancel</button><button disabled={uploadingTemplateImage} className="min-h-11 rounded-lg bg-[#365841] px-5 text-sm font-medium text-white disabled:opacity-50">Save template</button></div></form></Modal>}
    {modal === 'customer' && <Modal title="A warm welcome." close={() => setModal('')}><form className="space-y-5" onSubmit={addCustomer}><p className="text-sm text-[#68765e]">Create a customer account for the person behind the celebration.</p><label className="block text-sm">Full name<input name="name" className={input} value={customerDraft.name} onChange={event => setCustomerDraft({ ...customerDraft, name: event.target.value })} required /></label><label className="block text-sm">Email address<input name="email" type="email" className={input} value={customerDraft.email} onChange={event => setCustomerDraft({ ...customerDraft, email: event.target.value })} required /></label><label className="block text-sm">Temporary password<input name="password" type="password" minLength={8} className={input} value={customerDraft.password} onChange={event => setCustomerDraft({ ...customerDraft, password: event.target.value })} required /></label><button disabled={savingCustomer} className="min-h-11 w-full rounded-lg bg-[#365841] px-5 text-sm font-medium text-white disabled:opacity-60">{savingCustomer ? 'Creating…' : 'Create customer account'}</button></form></Modal>}
    {modal === 'reset' && resetCustomer && <Modal title="A fresh start." close={() => setModal('')}><form className="space-y-5" onSubmit={saveResetPassword}><p className="text-sm text-[#68765e]">Set a new password for {resetCustomer.name}.</p><label className="block text-sm">New temporary password<input className={input} type="password" minLength={8} autoComplete="new-password" value={resetPassword} onChange={event => setResetPassword(event.target.value)} required /></label><div className="flex justify-end gap-3"><button type="button" className={`${button} border border-[#dfe5d5]`} onClick={() => setModal('')}>Cancel</button><button disabled={savingReset} className="min-h-11 rounded-lg bg-[#365841] px-5 text-sm font-medium text-white disabled:opacity-60">{savingReset ? 'Updating…' : 'Update password'}</button></div></form></Modal>}
    {modal === 'notifications' && <Modal title="Your workspace activity" close={() => setModal('')}><div className="space-y-5">{guests.slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 6).map(guest => <div key={guest.id} className="flex items-center gap-3 border-b border-[#e4e8db] pb-4"><span className="rounded-full bg-[#e7eddd] p-2"><Icon name="check" /></span><div className="text-sm"><strong className="font-medium">{guest.guestName}</strong> replied {categoryName(guest.status).toLowerCase()} to {events.find(event => event.id === guest.eventId)?.title || 'your event'}.<p className="mt-1 text-xs text-[#68765e]">{new Date(guest.createdAt).toLocaleString()}</p></div></div>)}{!guests.length && <p className="text-sm text-[#65745c]">New guest responses will appear here.</p>}</div></Modal>}
    {modal === 'help' && <Modal title="A little helping hand." close={() => setModal('')}><div className="space-y-5 text-sm leading-7 text-[#65745c]">{['Create an event and choose one of your invitation templates.', 'Publish an event to make its invitation link available to guests.', 'Open Guest list to search, filter, review, and export responses.', 'Customers can update their event details and change their own password.'].map((line, index) => <p key={line}><strong className="mr-2 text-[#365841]">0{index + 1}</strong>{line}</p>)}</div></Modal>}
  </div>;
}

function EventGrid({ events, customers, onEdit, onToggle, onCopy, onShare, onWhatsApp, onOpen, onDelete, deletingEventIds, isAdmin }: { events: EventItem[]; customers: Customer[]; onEdit: (event: EventItem) => void; onToggle: (event: EventItem) => void; onCopy: (event: EventItem) => void; onShare: (event: EventItem) => void; onWhatsApp: (event: EventItem) => void; onOpen: (event: EventItem) => void; onDelete: (event: EventItem) => void; deletingEventIds: Set<string>; isAdmin: boolean }) {
  if (!events.length) return <p className="rounded-xl border border-dashed border-[#cbd4c2] p-12 text-center text-sm text-[#67745f]">No events found. A new memory is just one click away.</p>;
  return <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{events.map(event => <article key={event.id} className="group overflow-hidden rounded-xl border border-[#e1e6dc] bg-white transition duration-200 hover:-translate-y-1 hover:shadow-lg motion-reduce:transform-none">
    <div className="relative h-[168px] overflow-hidden"><Photo src={media(event.data.imageUrl) || photos[event.template.category] || photos.WEDDING} alt={`${event.title} invitation`} className="h-full w-full transition duration-500 group-hover:scale-105 motion-reduce:transform-none" /><span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-xs font-medium">{categoryName(event.template.category)}</span><span className="absolute right-3 top-3"><Badge status={event.published ? 'Published' : 'Draft'} /></span></div>
    <div className="p-5"><button onClick={() => onOpen(event)} className="min-h-11 text-left font-serif text-[23px] leading-tight hover:text-[#64835b]">{event.title}</button><p className="mb-4 text-xs text-[#76806d]">Hosted by {customers.find(customer => customer.id === event.customerId)?.name || 'Your customer'}</p>
      <div className="space-y-2 text-xs text-[#697461]"><p className="flex items-center gap-2"><Icon name="calendar" className="h-3.5 w-3.5" />{new Date(event.date).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}<span className="text-[#b1b7a7]">·</span>{new Date(event.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p><p className="flex items-center gap-2"><Icon name="location" className="h-3.5 w-3.5" />{event.venue}</p></div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0e8] pt-3"><span className="flex items-center gap-1.5 text-xs text-[#65725c]"><Icon name="users" className="h-4 w-4" /><strong className="font-medium">{event._count?.rsvps ?? 0}</strong> responses</span><div className="flex flex-wrap gap-1">{event.published && <><button aria-label={`Copy invitation for ${event.title}`} className={`${button} px-2`} onClick={() => onCopy(event)}><Icon name="link" className="h-4 w-4" /></button><button className={`${button} px-2 text-xs`} onClick={() => onShare(event)}>Share</button><button className={`${button} px-2 text-xs`} onClick={() => onWhatsApp(event)}>WhatsApp</button></>}<button onClick={() => onEdit(event)} className={`${button} px-3 text-xs`}>{isAdmin ? 'Manage' : 'Edit details'} <Icon name="arrow" className="h-4 w-4" /></button></div></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4"> <button className="min-h-11 text-xs font-semibold text-[#536b4c]" onClick={() => onToggle(event)}>{event.published ? 'Unpublish invitation' : 'Publish invitation'}</button>{isAdmin && <button type="button" disabled={deletingEventIds.has(event.id)} aria-label={`Delete ${event.title}`} className="min-h-11 text-xs font-semibold text-[#a04b45] underline underline-offset-2 disabled:opacity-50" onClick={() => onDelete(event)}>{deletingEventIds.has(event.id) ? 'Deleting…' : 'Delete'}</button>}</div>
      {!event.published && <p className="mt-2 text-xs text-[#818878]" aria-live="polite">{isAdmin ? 'Publish to make this invitation link available to guests.' : 'Publish when you are ready to share this invitation with guests.'}</p>}
      {event.published && <div className="mt-2 rounded-lg bg-[#f6f8f3] p-3"><p className="text-[11px] font-medium uppercase tracking-wide text-[#748068]">Public invitation link</p><a className="mt-1 block break-all text-xs text-[#365841] underline underline-offset-2" href={`/invite/${encodeURIComponent(event.slug)}`} target="_blank" rel="noreferrer">{window.location.origin}/invite/{event.slug}</a><div className="mt-2 flex flex-wrap gap-2"><button className={`${button} min-h-9 border border-[#dce3d3] bg-white px-3 text-xs`} onClick={() => onCopy(event)}>Copy Link</button><button className={`${button} min-h-9 border border-[#dce3d3] bg-white px-3 text-xs`} onClick={() => onWhatsApp(event)}>WhatsApp Share</button></div></div>}
    </div>
  </article>)}</div>;
}

export default Workspace;

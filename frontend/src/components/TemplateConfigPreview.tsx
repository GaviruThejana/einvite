type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type TemplateConfig = Record<string, JsonValue>;

export function parseTemplateConfig(raw: string): { config: TemplateConfig | null; error: string } {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Configuration must be a JSON object.');
    return { config: value as TemplateConfig, error: '' };
  } catch (error) {
    return { config: null, error: error instanceof Error ? error.message : 'Invalid JSON.' };
  }
}

export function createTemplateConfig(category: string): TemplateConfig {
  const label = category.toLowerCase();
  return {
    event_type: category,
    category,
    theme: { name: `${category} celebration`, style: 'editorial', background: '#f7f4ee', accent: '#68734a', text: '#33352c' },
    style: { mood: 'elegant', border: '#d8c89b', radius: 18 },
    dimensions: { width: 760, height: 980 },
    components: {
      cover: { material: 'handmade paper', color: '#f7f4ee', embellishments: ['Fine gold border'], text: [`You’re invited`, `${category} celebration`] },
      interior: { pop_up_structure: 'Layered invitation', elements: ['A moment to remember'], figures: [], text_blocks: ['Join us for a special celebration'], lighting: 'soft', colors: { background: '#fbfaf6', accent: '#68734a' } },
      envelope: { material: 'textured card', color: '#68734a', text: 'With love' },
      RSVP_card: { color: '#f2eddf', text: 'Kindly reply' },
    },
    _editorDefaults: label,
  };
}

export type TemplateEventPreview = {
  title?: string;
  date?: string;
  venue?: string;
  message?: string;
  dress?: string;
  mapUrl?: string;
  agenda?: string;
  age?: string;
  years?: string;
  imageUrl?: string;
  gallery?: string[];
};

function record(value: JsonValue | undefined): Record<string, JsonValue> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, JsonValue> : {};
}
function text(value: JsonValue | undefined, fallback = ''): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const object = value as Record<string, JsonValue>;
    for (const key of ['text', 'title', 'name', 'label', 'description', 'type']) if (object[key] !== undefined) return text(object[key]);
  }
  return fallback;
}
function entries(value: JsonValue | undefined): string[] {
  if (Array.isArray(value)) return value.map(item => text(item, item && typeof item === 'object' ? JSON.stringify(item) : '')).filter(Boolean);
  if (typeof value === 'string') return value.split(/[,\n]/).map(item => item.trim()).filter(Boolean);
  return [];
}
function metadataEntries(value: JsonValue | undefined): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value).map(([key, item]) => `${key.replace(/[_-]/g, ' ')}: ${text(item, JSON.stringify(item))}`);
  }
  return entries(value);
}

export function TemplateConfigPreview({ config, syntaxError = '', fallbackImage = '', eventPreview, publicView = false }: { config: TemplateConfig; syntaxError?: string; fallbackImage?: string; eventPreview?: TemplateEventPreview; publicView?: boolean }) {
  const root = config;
  const components = record(root.components);
  const cover = record(components.cover);
  const interior = record(components.interior);
  const envelope = record(components.envelope);
  const rsvp = record(components.RSVP_card);
  const theme = record(root.theme);
  const style = record(root.style);
  const typography = record(theme.typography);
  const fonts = record(theme.fonts);
  const dims = record(root.dimensions);
  const background = text(cover.color, text(theme.background, '#f7f4ee'));
  const accent = text(theme.accent, text(envelope.color, '#68734a'));
  const configuredCoverText = entries(cover.text);
  const coverText = eventPreview?.title?.trim()
    ? configuredCoverText.length > 1
      ? [...configuredCoverText.slice(0, -1), eventPreview.title.trim()]
      : [eventPreview.title.trim()]
    : configuredCoverText;
  const embellishments = entries(cover.embellishments);
  const interiorText = entries(interior.text_blocks);
  const elements = [...entries(interior.elements), ...entries(interior.figures)];
  const interiorColors = record(interior.colors);
  const rawScenes = root.scenes ?? root.scene;
  const scenes = Array.isArray(rawScenes) ? rawScenes : rawScenes ? [rawScenes] : [];
  const animationMetadata = root.animations ?? root.animation ?? root.motion ?? record(components.interior).animations;
  const motionItems = metadataEntries(animationMetadata);
  const dimensionMetadata = metadataEntries(root.dimensions);
  const width = Math.max(260, Math.min(960, Number(dims.width) || 760));
  const height = Math.max(320, Math.min(1200, Number(dims.height) || 980));
  const fontFamily = text(typography.body, text(theme.font_family, text(theme.font, text(fonts.body, text(style.font_family, 'Georgia, serif')))));
  const headingFont = text(typography.heading, text(fonts.heading, text(cover.font, fontFamily)));
  const categoryLabel = text(root.event_type, text(root.category, text(theme.name, 'Invitation')));
  const mood = text(style.mood);
  const configuredCoverImage = text(cover.imageUrl, text(cover.image_url, text(cover.image, '')));
  const coverImage = eventPreview?.imageUrl || configuredCoverImage || fallbackImage;
  const eventDate = eventPreview?.date ? new Date(eventPreview.date) : null;
  const formattedDate = eventDate && Number.isFinite(eventDate.getTime())
    ? eventDate.toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })
    : eventPreview?.date;
  let safeMapUrl = '';
  try {
    const mapUrl = new URL(eventPreview?.mapUrl || '');
    if (mapUrl.protocol === 'http:' || mapUrl.protocol === 'https:') safeMapUrl = mapUrl.toString();
  } catch { /* Hide incomplete or invalid map URLs in the preview. */ }

  return <section className={`min-w-0 ${publicView ? 'mx-auto w-full max-w-5xl' : 'rounded-xl border border-[#dfe5d5] bg-[#f6f7f2] p-3'}`} aria-label={publicView ? 'Invitation design' : 'Template configuration preview'}>
    {!publicView && <div className="mb-2 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#526947]">{eventPreview ? 'Live template preview' : 'JSON live preview'}</p><p className="text-[11px] text-[#748068]">{eventPreview ? 'Saved design with your current event details' : 'Rendered from current configuration'}</p></div></div>}
    {syntaxError && <p id="template-json-error" role="status" className="mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">JSON syntax issue — showing the last valid preview. {syntaxError}</p>}
    <div className={publicView ? 'overflow-visible' : 'max-h-[65vh] overflow-auto rounded-lg bg-[#e9ece4] p-3'}>
        <article className="mx-auto overflow-hidden border shadow-lg" style={{ width: `min(100%, ${width}px)`, minHeight: `${Math.min(height, 1200)}px`, borderColor: text(style.border, '#d8c89b'), borderRadius: `${Math.max(0, Math.min(32, Number(style.radius) || 18))}px`, background: text(interiorColors.background, '#fbfaf6'), color: text(theme.text, '#33352c'), fontFamily }}>
        <div className="relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden px-6 py-8 text-center" style={{ background: coverImage ? `linear-gradient(#0002,#0005),url("${coverImage.replace(/"/g, '')}") center/cover, ${background}` : background, color: text(cover.text_color, text(theme.text, '#33352c')) }}>
          <span className="absolute inset-3 rounded-md border opacity-70" style={{ borderColor: accent }} />
          <span className="relative text-[10px] uppercase tracking-[.28em] opacity-70">{categoryLabel}{mood ? ` · ${mood}` : ` · ${text(cover.material, 'Invitation cover')}`}</span>
          {coverText.map((line, index) => <p key={`${index}-${line}`} className={`relative mt-3 font-serif ${index === 0 ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'}`} style={{ fontFamily: headingFont }}>{line}</p>)}
          {!coverText.length && <p className="relative mt-4 font-serif text-3xl">Add cover.text in JSON</p>}
          {embellishments.length > 0 && <div className="relative mt-4 flex flex-wrap justify-center gap-2">{embellishments.map((item, index) => <span key={`${index}-${item}`} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{item}</span>)}</div>}
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <div className="flex items-center justify-between border-b pb-2 text-xs uppercase tracking-widest" style={{ borderColor: accent, color: accent }}><span>{text(interior.pop_up_structure, 'Inside the invitation')}</span><span>{text(interior.lighting, 'Soft light')}</span></div>
          {interiorText.map((line, index) => <p key={`${index}-${line}`} className="text-center font-serif text-lg">{line}</p>)}
          {eventPreview && <section className="mx-auto max-w-xl space-y-3 border-y py-5 text-center" style={{ borderColor: accent }} aria-label="Live event details">
            {eventPreview.message?.trim() && <blockquote className="font-serif text-base italic">“{eventPreview.message.trim()}”</blockquote>}
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              {formattedDate && <p><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Date &amp; time</span>{formattedDate}</p>}
              {eventPreview.venue?.trim() && <p><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Venue</span>{eventPreview.venue.trim()}</p>}
              {eventPreview.dress?.trim() && <p><span className="block text-[10px] font-semibold uppercase tracking-widest" style={{ color: accent }}>Dress code</span>{eventPreview.dress.trim()}</p>}
            </div>
            {(eventPreview.age?.trim() || eventPreview.years?.trim()) && <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>{eventPreview.age?.trim() ? `Celebrating ${eventPreview.age.trim()}` : `Celebrating ${eventPreview.years?.trim()} years together`}</p>}
            {eventPreview.agenda?.trim() && <p className="text-xs" style={{ color: accent }}>{eventPreview.agenda.split(',').map(item => item.trim()).filter(Boolean).join(' · ')}</p>}
            {safeMapUrl && <a href={safeMapUrl} target="_blank" rel="noreferrer" className="inline-block text-xs underline underline-offset-2" style={{ color: accent }}>View directions</a>}
          </section>}
          {elements.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{elements.map((line, index) => <div key={`${index}-${line}`} className="rounded-lg border p-3 text-sm" style={{ borderColor: accent }}>{line}</div>)}</div>}
          <div className="flex flex-wrap justify-center gap-2">{Object.entries(interiorColors).map(([name, value]) => <span key={name} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{name}: {text(value)}</span>)}</div>
          {scenes.length > 0 && <section className="space-y-2" aria-label="Configured invitation scenes">{scenes.map((scene, index) => {
            const sceneRecord = record(scene);
            const sceneElements = metadataEntries(sceneRecord.elements ?? sceneRecord.objects ?? sceneRecord.pop_up_elements);
            const surface = text(sceneRecord.background, text(sceneRecord.color, text(sceneRecord.surface, text(interiorColors.background, '#fbfaf6'))));
            return <article key={`${text(sceneRecord.id, text(sceneRecord.name, String(index)))}-${index}`} className="rounded-lg border p-3 text-sm shadow-sm" style={{ borderColor: accent, background: surface }}>
              <h3 className="font-serif text-base">{text(sceneRecord.title, text(sceneRecord.name, text(sceneRecord.type, `Scene ${index + 1}`)))}</h3>
              {text(sceneRecord.description) && <p className="mt-1 text-xs">{text(sceneRecord.description)}</p>}
              {sceneElements.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{sceneElements.map((item, itemIndex) => <span key={`${item}-${itemIndex}`} className="rounded-full border bg-white/60 px-2 py-1 text-[10px]">{item}</span>)}</div>}
            </article>;
          })}</section>}
          {(motionItems.length > 0 || dimensionMetadata.length > 0) && <details className="rounded-lg border p-3 text-xs" style={{ borderColor: accent }}>
            <summary className="cursor-pointer font-semibold uppercase tracking-wider" style={{ color: accent }}>3D, dimensions &amp; motion settings</summary>
            {!!dimensionMetadata.length && <p className="mt-2">{dimensionMetadata.join(' · ')}</p>}
            {!!motionItems.length && <ul className="mt-2 space-y-1">{motionItems.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>}
          </details>}
          {Object.keys(envelope).length > 0 && <div className="rounded-lg p-3 text-center text-sm" style={{ background: text(envelope.color, accent), color: text(envelope.text_color, '#fff') }}>{text(envelope.text, 'Envelope')} · {text(envelope.material, 'paper')}</div>}
          {Object.keys(rsvp).length > 0 && <div className="rounded-lg border p-3 text-center text-xs uppercase tracking-widest" style={{ background: text(rsvp.color, '#f2eddf'), borderColor: accent, color: text(rsvp.text_color, accent) }}>{text(rsvp.text, 'RSVP')}</div>}
          {!!eventPreview?.gallery?.length && <div className="grid grid-cols-3 gap-2">{eventPreview.gallery.slice(0, 8).map((src, index) => <img key={`${src}-${index}`} src={src} alt={`Invitation gallery ${index + 1}`} className="aspect-square w-full rounded-md object-cover" />)}</div>}
        </div>
      </article>
    </div>
  </section>;
}

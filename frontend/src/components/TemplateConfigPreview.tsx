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

export function TemplateConfigPreview({ config, syntaxError = '', fallbackImage = '' }: { config: TemplateConfig; syntaxError?: string; fallbackImage?: string }) {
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
  const coverText = entries(cover.text);
  const embellishments = entries(cover.embellishments);
  const interiorText = entries(interior.text_blocks);
  const elements = [...entries(interior.elements), ...entries(interior.figures)];
  const interiorColors = record(interior.colors);
  const width = Math.max(260, Math.min(960, Number(dims.width) || 760));
  const height = Math.max(320, Math.min(1200, Number(dims.height) || 980));
  const fontFamily = text(typography.body, text(theme.font_family, text(theme.font, text(fonts.body, text(style.font_family, 'Georgia, serif')))));
  const headingFont = text(typography.heading, text(fonts.heading, text(cover.font, fontFamily)));
  const categoryLabel = text(root.event_type, text(root.category, text(theme.name, 'Invitation')));
  const mood = text(style.mood);

  return <section className="min-w-0 rounded-xl border border-[#dfe5d5] bg-[#f6f7f2] p-3" aria-label="Template configuration preview">
    <div className="mb-2 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-[#526947]">JSON live preview</p><p className="text-[11px] text-[#748068]">Rendered from current configuration</p></div></div>
    {syntaxError && <p id="template-json-error" role="status" className="mb-2 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-800">JSON syntax issue — showing the last valid preview. {syntaxError}</p>}
    <div className="max-h-[65vh] overflow-auto rounded-lg bg-[#e9ece4] p-3">
        <article className="mx-auto overflow-hidden border shadow-lg" style={{ width: `min(100%, ${width}px)`, minHeight: `${Math.min(height, 760)}px`, borderColor: text(style.border, '#d8c89b'), borderRadius: `${Math.max(0, Math.min(32, Number(style.radius) || 18))}px`, background: text(interiorColors.background, '#fbfaf6'), color: text(theme.text, '#33352c'), fontFamily }}>
        <div className="relative flex min-h-[240px] flex-col items-center justify-center overflow-hidden px-6 py-8 text-center" style={{ background: fallbackImage ? `linear-gradient(#0002,#0005),url("${fallbackImage.replace(/"/g, '')}") center/cover, ${background}` : background, color: text(cover.text_color, text(theme.text, '#33352c')) }}>
          <span className="absolute inset-3 rounded-md border opacity-70" style={{ borderColor: accent }} />
          <span className="relative text-[10px] uppercase tracking-[.28em] opacity-70">{categoryLabel}{mood ? ` · ${mood}` : ` · ${text(cover.material, 'Invitation cover')}`}</span>
          {coverText.map((line, index) => <p key={`${index}-${line}`} className={`relative mt-3 font-serif ${index === 0 ? 'text-2xl sm:text-4xl' : 'text-lg sm:text-2xl'}`} style={{ fontFamily: headingFont }}>{line}</p>)}
          {!coverText.length && <p className="relative mt-4 font-serif text-3xl">Add cover.text in JSON</p>}
          {embellishments.length > 0 && <div className="relative mt-4 flex flex-wrap justify-center gap-2">{embellishments.map((item, index) => <span key={`${index}-${item}`} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{item}</span>)}</div>}
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <div className="flex items-center justify-between border-b pb-2 text-xs uppercase tracking-widest" style={{ borderColor: accent, color: accent }}><span>{text(interior.pop_up_structure, 'Inside the invitation')}</span><span>{text(interior.lighting, 'Soft light')}</span></div>
          {interiorText.map((line, index) => <p key={`${index}-${line}`} className="text-center font-serif text-lg">{line}</p>)}
          {elements.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{elements.map((line, index) => <div key={`${index}-${line}`} className="rounded-lg border p-3 text-sm" style={{ borderColor: accent }}>{line}</div>)}</div>}
          <div className="flex flex-wrap justify-center gap-2">{Object.entries(interiorColors).map(([name, value]) => <span key={name} className="rounded-full border px-2 py-1 text-[10px]" style={{ borderColor: accent }}>{name}: {text(value)}</span>)}</div>
          {Object.keys(envelope).length > 0 && <div className="rounded-lg p-3 text-center text-sm" style={{ background: text(envelope.color, accent), color: text(envelope.text_color, '#fff') }}>{text(envelope.text, 'Envelope')} · {text(envelope.material, 'paper')}</div>}
          {Object.keys(rsvp).length > 0 && <div className="rounded-lg border p-3 text-center text-xs uppercase tracking-widest" style={{ background: text(rsvp.color, '#f2eddf'), borderColor: accent, color: text(rsvp.text_color, accent) }}>{text(rsvp.text, 'RSVP')}</div>}
        </div>
      </article>
    </div>
  </section>;
}

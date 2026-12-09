import { EventPhoto } from '../../components/EventPhoto';
import { media } from '../../services/api';
import { categoryName } from '../../utils/format';
import type { CatalogTemplate } from './registry';

type TemplateCardProps = {
  template: CatalogTemplate;
  selected: boolean;
  fallbackPoster: string;
  onPreview: (templateId: string) => void;
  onCustomize: (templateId: string) => void;
};

export function TemplateCard({
  template,
  selected,
  fallbackPoster,
  onPreview,
  onCustomize,
}: TemplateCardProps) {
  return (
    <article
      aria-current={selected ? 'true' : undefined}
      className={`group flex flex-col overflow-hidden rounded-xl border bg-white transition duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
        selected ? 'border-[#64866d] ring-2 ring-[#dce6d8]' : 'border-[#e1e6db]'
      }`}
    >
      <div
        className="aspect-[4/5] overflow-hidden bg-[#e8e9e1]"
        style={{ viewTransitionName: `design-${template.id}` }}
      >
        <EventPhoto
          src={template.poster.startsWith('/uploads/') ? media(template.poster) : template.poster}
          fallbackSrc={fallbackPoster}
          alt={`${template.title} invitation design`}
          className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
        />
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h2 className="font-serif text-lg leading-snug text-[var(--ink)]">{template.title}</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">{categoryName(template.normalizedCategory)} collection</p>
        <p className="mt-2 truncate text-xs text-[var(--muted)]" title={template.description}>
          {template.description}
        </p>
        <div className="mt-auto flex gap-2 pt-4">
          <button
            type="button"
            onClick={() => onPreview(template.id)}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--forest)] transition duration-100 active:scale-[0.98] hover:bg-[var(--forest-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c]"
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => onCustomize(template.id)}
            aria-pressed={selected}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-[var(--forest)] px-3 text-sm font-medium text-white transition duration-100 active:scale-[0.98] hover:bg-[var(--forest-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c]"
          >
            Customize
          </button>
        </div>
      </div>
    </article>
  );
}

import type { Template } from '../../types/models';
import { categoryName } from '../../utils/format';

export type TemplateSectionKey =
  | 'essentials'
  | 'couple'
  | 'ceremony'
  | 'venue'
  | 'schedule'
  | 'media'
  | 'accent';

export type CatalogTemplate = Template & {
  title: string;
  normalizedCategory: string;
  description: string;
  poster: string;
  accents: string[];
  sections: TemplateSectionKey[];
};

const CATEGORY_POSTERS: Record<string, string> = {
  WEDDING: '/images/wedding_3D.png',
  BIRTHDAY: '/images/birthday.png',
  ENGAGEMENT: '/images/engagement.png',
  ANNIVERSARY: '/images/anivasary.png',
  CORPORATE: '/images/coparete.png',
};

const CATEGORY_ACCENTS: Record<string, string[]> = {
  WEDDING: ['#365841', '#8b6f47', '#6b2d3c', '#2f3e46'],
  ENGAGEMENT: ['#365841', '#9c6b4e', '#5b4b6b', '#2b454e'],
  ANNIVERSARY: ['#365841', '#7d5a38', '#4a3548', '#1f3a3d'],
  BIRTHDAY: ['#365841', '#b45309', '#be185d', '#1d4ed8'],
  CORPORATE: ['#365841', '#1e3a5f', '#374151', '#0f766e'],
};

function normalizeTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Untitled Design';
  if (trimmed === trimmed.toUpperCase() || trimmed === trimmed.toLowerCase()) {
    return trimmed
      .toLowerCase()
      .replace(/\b\w/g, char => char.toUpperCase());
  }
  return trimmed;
}

function sectionsForTemplate(category: string, id: string): TemplateSectionKey[] {
  const base: TemplateSectionKey[] = ['essentials', 'venue', 'schedule', 'media', 'accent'];
  if (category === 'WEDDING' || category === 'ENGAGEMENT' || category === 'ANNIVERSARY') {
    const withCouple: TemplateSectionKey[] = ['essentials', 'couple', ...base.slice(1)];
    if (['seed-wedding-luxury-kandyan', 'seed-wedding-western'].includes(id)) {
      return ['essentials', 'couple', 'ceremony', 'venue', 'schedule', 'media', 'accent'];
    }
    return withCouple;
  }
  return base;
}

export function normalizeCatalogTemplates(templates: Template[]): CatalogTemplate[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const result: CatalogTemplate[] = [];

  for (const template of templates) {
    if (!template.active) continue;
    const normalizedCategory = (template.category || 'CORPORATE').toUpperCase();
    const title = normalizeTitle(template.name || '');
    const dedupeKey = `${normalizedCategory}:${title.toLowerCase()}`;
    if (seenIds.has(template.id) || seenKeys.has(dedupeKey)) continue;

    seenIds.add(template.id);
    seenKeys.add(dedupeKey);

    const fallbackPoster = CATEGORY_POSTERS[normalizedCategory] || CATEGORY_POSTERS.CORPORATE;
    const description =
      template.description?.trim() ||
      `Refined ${categoryName(normalizedCategory).toLowerCase()} invitation with live customization and RSVP.`;

    result.push({
      ...template,
      title,
      normalizedCategory,
      description,
      // Sakura Verse owns a photo inside its public template folder. Keep this
      // explicit so older template records cannot inherit another wedding poster.
      poster: template.id === 'seed-wedding-sakura-verse'
        ? '/wedding4/wedding4.jpeg'
        : template.previewImage || fallbackPoster,
      accents: CATEGORY_ACCENTS[normalizedCategory] || CATEGORY_ACCENTS.CORPORATE,
      sections: sectionsForTemplate(normalizedCategory, template.id),
    });
  }

  return result;
}

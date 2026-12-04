import type { CosmeticCategory } from '../types/cosmetic';
import { COSMETICS } from './cosmetics';
import { SHOP_KEYS } from './shop';
import { lockedKeys, unlockKey } from './unlocks';

export interface StoryIdea {
  category: CosmeticCategory;
  color: string;
  variant?: string;
}

export interface Story {
  id: string;
  emoji: string;
  titleEl: string;
  teaserEl: string;
  setupEl: string;
  nudgeEl: string;
  endingEl: string;
  bg: `story-${string}`;
  ideas: StoryIdea[];
}

export const STORIES: Story[] = [
  {
    id: 'sea',
    emoji: '🐠',
    titleEl: 'Γιορτή στον βυθό',
    teaserEl: 'Τα ψάρια κάνουν πάρτι!',
    setupEl: 'Η {name} είναι καλεσμένη σε γιορτή στον βυθό. Τα ψάρια λατρεύουν ό,τι λάμπει!',
    nudgeEl: 'Τι θα φορέσει η {name} στον βυθό;',
    endingEl: 'Τα ψαράκια χόρεψαν γύρω της ως το πρωί!',
    bg: 'story-sea',
    ideas: [
      { category: 'eyeshadow', color: '#26a69a' },
      { category: 'glitter', color: '#80deea' },
      { category: 'sticker', color: '#4fc3f7', variant: 'star' },
    ],
  },
  {
    id: 'castle',
    emoji: '👑',
    titleEl: 'Χορός στο κάστρο',
    teaserEl: 'Μια βραδιά με μουσική και φώτα.',
    setupEl: 'Η {name} είναι καλεσμένη στον μεγάλο χορό του κάστρου. Όλοι περιμένουν να μπει στην αίθουσα!',
    nudgeEl: 'Πώς θα μπει η {name} στον χορό;',
    endingEl: 'Η ορχήστρα έπαιξε το πιο ωραίο βαλς της βραδιάς!',
    bg: 'story-castle',
    ideas: [
      { category: 'lipstick', color: '#c2185b' },
      { category: 'highlighter', color: '#fff3c4' },
      { category: 'accessory', color: '#f5b301', variant: 'band' },
    ],
  },
  {
    id: 'space',
    emoji: '🚀',
    titleEl: 'Ταξίδι στα αστέρια',
    teaserEl: 'Πτήση ως το φεγγάρι.',
    setupEl: 'Η {name} ετοιμάζεται για ταξίδι στο διάστημα. Σήμερα πετά ως το φεγγάρι!',
    nudgeEl: 'Πώς θα πετάξει η {name} στο διάστημα;',
    endingEl: 'Τα αστέρια άναψαν ένα ένα για να τη χαιρετήσουν!',
    bg: 'story-space',
    ideas: [
      { category: 'eyeshadow', color: '#5c6bc0' },
      { category: 'glitter', color: '#ffffff' },
      { category: 'sticker', color: '#ffd54f', variant: 'star' },
    ],
  },
  {
    id: 'carnival',
    emoji: '🎭',
    titleEl: 'Καρναβάλι!',
    teaserEl: 'Μεταμφίεση για την παρέλαση.',
    setupEl: 'Σήμερα έχει καρναβάλι! Η {name} θέλει μια μεταμφίεση που δεν θα ξεχάσει κανείς.',
    nudgeEl: 'Σε τι θα μασκαρευτεί η {name};',
    endingEl: 'Όλη η παρέλαση σταμάτησε για να τη θαυμάσει!',
    bg: 'story-carnival',
    ideas: [
      { category: 'facePaint', color: '#1a1a1a', variant: 'cat' },
      { category: 'glitter', color: '#f48fb1' },
      { category: 'sticker', color: '#ff5c8a', variant: 'heart' },
    ],
  },
  {
    id: 'garden',
    emoji: '🌸',
    titleEl: 'Πικνίκ στον κήπο',
    teaserEl: 'Λουλούδια, φρούτα και πεταλούδες.',
    setupEl: 'Η {name} στρώνει πικνίκ στον ανθισμένο κήπο. Οι πεταλούδες θα έρθουν να δουν τι ετοιμάζει!',
    nudgeEl: 'Τι θα φορέσει η {name} στο πικνίκ;',
    endingEl: 'Μια πεταλούδα κάθισε δίπλα της και δεν ήθελε να φύγει!',
    bg: 'story-garden',
    ideas: [
      { category: 'blush', color: '#ff8fa3' },
      { category: 'freckles', color: '#c48b63' },
      { category: 'sticker', color: '#ff8a65', variant: 'flower' },
    ],
  },
  {
    id: 'snow',
    emoji: '❄️',
    titleEl: 'Το χιονισμένο βουνό',
    teaserEl: 'Έλκηθρο και χιονάνθρωπος.',
    setupEl: 'Η {name} πάει για έλκηθρο στο χιονισμένο βουνό. Το χιόνι λάμπει σαν ζάχαρη!',
    nudgeEl: 'Τι θα φορέσει η {name} στο χιόνι;',
    endingEl: 'Έφτιαξε τον πιο χαρούμενο χιονάνθρωπο του βουνού!',
    bg: 'story-snow',
    ideas: [
      { category: 'highlighter', color: '#e1f5fe' },
      { category: 'glitter', color: '#ffffff' },
      { category: 'blush', color: '#f4a6c1' },
    ],
  },
];

export function storyById(id: string | null | undefined): Story | undefined {
  return STORIES.find((story) => story.id === id);
}

export function fillName(text: string, name: string): string {
  return text.replaceAll('{name}', () => name);
}

const TEXT_LIMITS = { titleEl: 24, teaserEl: 36, setupEl: 140, nudgeEl: 48, endingEl: 56 } as const;
const VARIANT_REQUIRED = new Set<CosmeticCategory>(['facePaint', 'sticker', 'accessory']);

export function validateStories(): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const unavailable = new Set([...lockedKeys(0), ...SHOP_KEYS]);

  for (const story of STORIES) {
    if (seen.has(story.id)) problems.push(`Duplicate story id: ${story.id}`);
    seen.add(story.id);
    if (story.ideas.length < 2 || story.ideas.length > 3) problems.push(`${story.id}: expected 2 or 3 ideas`);

    for (const field of Object.keys(TEXT_LIMITS) as (keyof typeof TEXT_LIMITS)[]) {
      const text = story[field];
      const prefix = `${story.id}.${field}`;
      if ([...text].length > TEXT_LIMITS[field]) problems.push(`${prefix}: exceeds ${TEXT_LIMITS[field]} characters`);
      for (const { index } of text.matchAll(/\{name\}/g)) {
        if (index < 2 || !['Η ', 'η '].includes(text.slice(index - 2, index))) {
          problems.push(`${prefix}: {name} needs a preceding Η or η`);
        }
      }
      const prose = fillName(text, '');
      if (/(?=\p{Script=Latin})\p{L}/u.test(prose)) problems.push(`${prefix}: contains Latin letters`);
      if (/\p{L}/u.test(prose) && prose === prose.toUpperCase()) {
        problems.push(`${prefix}: all capitals`);
      }
    }

    for (const [index, { category, color, variant }] of story.ideas.entries()) {
      const prefix = `${story.id}.ideas[${index}]`;
      if (!Object.hasOwn(COSMETICS, category)) {
        problems.push(`${prefix}: unknown category ${category}`);
        continue;
      }
      const cosmetic = COSMETICS[category];
      const hex = color.toLowerCase();
      if (!cosmetic.palette.some((entry) => entry.toLowerCase() === hex)) {
        problems.push(`${prefix}: unknown color ${color}`);
      }
      const variantIndex = variant === undefined ? -1 : (cosmetic.variants?.indexOf(variant) ?? -1);
      if (variantIndex < 0 && (variant !== undefined || VARIANT_REQUIRED.has(category))) {
        problems.push(`${prefix}: missing or unknown variant ${variant ?? ''}`);
      }
      if (category === 'facePaint' && variantIndex >= 0 && cosmetic.palette[variantIndex]?.toLowerCase() !== hex) {
        problems.push(`${prefix}: ${color} does not match the face paint variant ${variant}`);
      }
      for (const value of [color, variant]) {
        if (value !== undefined && unavailable.has(unlockKey(category, value))) {
          problems.push(`${prefix}: locked item ${value}`);
        }
      }
    }
  }
  return problems;
}

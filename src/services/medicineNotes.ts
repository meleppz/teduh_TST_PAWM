/**
 * What Healthify says about a medicine, turned into a few plain labels. Teduh only repeats it: the
 * category and effects come from the label of the medicine (Healthify's catalogue), they are not
 * advice, and nothing here says that a medicine is the reason for how someone feels.
 */

export type MedicineCategory = 'fisik' | 'mental';

type Notes = {
  category: MedicineCategory | null;
  /** Healthify's words: kantuk, susah_tidur, pola_tidur, mood. */
  effects: string[];
};

export type MedicineFlags = { mental: boolean; mood: boolean; sleep: boolean };

const SLEEP_EFFECTS = ['kantuk', 'susah_tidur', 'pola_tidur'];

export function flagsOf({ category, effects }: Notes): MedicineFlags {
  return {
    mental: category === 'mental',
    mood: effects.includes('mood'),
    sleep: effects.some((effect) => SLEEP_EFFECTS.includes(effect)),
  };
}

/** A medicine is highlighted when it is a mental health medicine or may affect mood. */
export const isHighlighted = (notes: Notes): boolean => {
  const { mental, mood } = flagsOf(notes);
  return mental || mood;
};

/** The small labels on a medicine card, most important first. */
export function labelsOf(notes: Notes): string[] {
  const { mental, mood, sleep } = flagsOf(notes);
  return [
    ...(mental ? ['Kesehatan mental'] : []),
    ...(mood ? ['Bisa memengaruhi mood'] : []),
    ...(sleep ? ['Bisa memengaruhi tidur'] : []),
  ];
}

/** One calm sentence above the list, or null when no medicine is highlighted. */
export function summarize(medicines: Notes[]): string | null {
  const count = medicines.filter(isHighlighted).length;
  if (count === 0) return null;
  return `${count} dari ${medicines.length} obatmu tercatat berkaitan dengan kesehatan mental atau mood.`;
}

/** Effects of the label in a line, kept short. Null when Healthify listed none. */
export function sideEffectLine(sideEffects: string[], max = 3): string | null {
  const shown = sideEffects.map((text) => text.trim()).filter(Boolean).slice(0, max);
  return shown.length === 0 ? null : `Efek umum di label: ${shown.join(', ')}.`;
}

/** True when there is anything of this kind to explain, so the footnote is worth showing. */
export const hasNotes = ({ category, effects, sideEffects }: Notes & { sideEffects: string[] }): boolean =>
  category === 'mental' || effects.length > 0 || sideEffects.length > 0;

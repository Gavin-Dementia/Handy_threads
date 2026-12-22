/**
 * Room for other languages. The Chinese text itself is the key, so that text without a translation
 * still shows, and a library such as i18next can take over these keys later.
 */
export type Words = Readonly<Record<string, string>>;

/** The words of the language in use. Chinese needs none; there is nothing to choose from yet. */
const words: Words = {};

/** Translates first and fills in `{name}` afterwards, because the order of words differs between languages. */
export function translate(from: Words, text: string, values: Readonly<Record<string, string | number>> = {}): string {
  const found = Object.hasOwn(from, text) ? from[text] : text;
  return found.replace(/\{(\w+)\}/g, (all, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : all));
}

export const t = (text: string, values?: Readonly<Record<string, string | number>>) => translate(words, text, values);

import { useState } from 'react';

/**
 * Text being typed, which starts over whenever the stored value changes. That happens while rendering:
 * in an effect there would be a moment with the old text, and leaving the field then would store it again.
 */
export function useFieldText(stored: string) {
  const [text, setText] = useState(stored);
  const [last, setLast] = useState(stored);
  if (stored !== last) {
    setLast(stored);
    setText(stored);
  }
  return [text, setText] as const;
}

import { useEffect, useRef, useState } from 'react';

/**
 * Keeps a field filled from `suggestion` until the person types a different value.
 * Clearing the field, or calling resume(), follows the suggestion again.
 */
export function useSuggestedValue(suggestion: string | null) {
  const [value, setValue] = useState('');
  const following = useRef(true);

  useEffect(() => {
    if (!following.current) {
      return;
    }
    setValue(suggestion ?? '');
  }, [suggestion]);

  function onChange(next: string) {
    following.current = next === '' || next === (suggestion ?? '');
    setValue(next);
  }

  function setManual(next: string) {
    following.current = false;
    setValue(next);
  }

  function resume() {
    following.current = true;
  }

  function reset() {
    following.current = true;
    setValue('');
  }

  return { value, onChange, setManual, resume, reset };
}

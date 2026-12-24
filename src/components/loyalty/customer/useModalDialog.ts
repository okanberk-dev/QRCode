import { useLayoutEffect, useRef } from 'react';

/**
 * The browser's own <dialog>, open for as long as the component is there.
 * Closing it before it leaves the page is what gives the focus back to the
 * button it was opened from.
 */
export function useModalDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return ref;
}

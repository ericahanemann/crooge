"use client";

import { type ComponentType, useEffect, useState, useTransition } from "react";

/** What a dialog has to accept to be loaded on demand. */
interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * A dialog whose code is only downloaded when it's about to be used. Forms
 * are most of the JavaScript of the pages that have them, and most visits
 * never open one.
 *
 * Call `preload` when the pointer or the focus reaches the button, so that
 * by the time of the click it's usually there. `show` opens it, waiting for
 * the code if needed. Not `next/dynamic`: that throws when the download
 * fails, which would replace the whole page with its error screen because of
 * a lost connection. Here the button just does nothing, and can be tried
 * again.
 *
 * @param load - the dynamic import, declared outside the component
 * @param whenIdle - also download it by itself, once the page is ready and
 *   the browser has nothing better to do. For a page's main action, which
 *   shouldn't make anyone wait on a slow connection
 */
export function useLazyDialog<P extends DialogProps>(
  load: () => Promise<ComponentType<P>>,
  { whenIdle = false } = {},
) {
  const [Dialog, setDialog] = useState<ComponentType<P> | null>(null);
  const [open, onOpenChange] = useState(false);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    if (!whenIdle) return;
    const run = () => void load().catch(() => {});
    // Safari doesn't have it.
    if (!("requestIdleCallback" in window)) {
      const timeout = setTimeout(run, 2000);
      return () => clearTimeout(timeout);
    }
    const handle = requestIdleCallback(run);
    return () => cancelIdleCallback(handle);
  }, [load, whenIdle]);

  function show() {
    if (Dialog) {
      onOpenChange(true);
      return;
    }
    startLoading(async () => {
      const loaded = await load().catch(() => null);
      startLoading(() => {
        if (!loaded) return;
        // A function in a state setter is taken for an updater.
        setDialog(() => loaded);
        onOpenChange(true);
      });
    });
  }

  return {
    /** Null until it's first shown. */
    Dialog,
    dialogProps: { open, onOpenChange },
    show,
    preload: () => void load().catch(() => {}),
    loading,
  };
}

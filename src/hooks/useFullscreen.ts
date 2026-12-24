import { useCallback, useEffect, useState } from 'react';

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as WebkitDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  const root = document.documentElement as WebkitElement;
  const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled ?? true;
  const hasRequest =
    typeof root.requestFullscreen === 'function' ||
    typeof root.webkitRequestFullscreen === 'function';
  return Boolean(enabled && hasRequest);
}

export type FullscreenToggleResult = 'entered' | 'exited' | 'fallback';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() => Boolean(getFullscreenElement()));
  const [canFullscreen, setCanFullscreen] = useState<boolean>(() => isFullscreenSupported());

  useEffect(() => {
    const sync = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
      setCanFullscreen(isFullscreenSupported());
    };
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const toggleFullscreen = useCallback(async (): Promise<FullscreenToggleResult> => {
    const doc = document as WebkitDocument;
    const root = document.documentElement as WebkitElement;

    if (getFullscreenElement()) {
      try {
        if (typeof doc.exitFullscreen === 'function') {
          await doc.exitFullscreen();
        } else if (typeof doc.webkitExitFullscreen === 'function') {
          await doc.webkitExitFullscreen();
        }
        return 'exited';
      } catch {
        return 'fallback';
      }
    }

    if (!isFullscreenSupported()) {
      return 'fallback';
    }

    try {
      if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await root.webkitRequestFullscreen();
      } else {
        return 'fallback';
      }
      // Best-effort landscape/unlock check skipped so both portrait and landscape play comfortably.
      return getFullscreenElement() ? 'entered' : 'fallback';
    } catch {
      return 'fallback';
    }
  }, []);

  return { isFullscreen, canFullscreen, toggleFullscreen };
}

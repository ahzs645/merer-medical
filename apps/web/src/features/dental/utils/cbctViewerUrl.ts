import { useEffect, useState } from 'react';

import { useLocalConfig } from '../../../app/providers/LocalConfigProvider';

/** Used when this copy of Mere was built without the viewer. */
export const DEFAULT_CBCT_VIEWER_URL = 'https://ahzs645.github.io/CBCTer/';

/** Where scripts/build-cbcter.mjs puts the viewer: beside the app itself. */
export const bundledViewerUrl = (baseUri = document.baseURI) =>
  new URL('cbcter/', baseUri).toString();

let bundled: Promise<boolean> | null = null;

/**
 * Whether this copy of Mere carries the viewer. Servers that answer unknown
 * paths with the app's own page return HTML here, so the content is checked.
 */
export function hasBundledViewer(
  fetcher: typeof fetch = fetch,
  baseUri?: string,
): Promise<boolean> {
  return fetcher(new URL('embed.json', bundledViewerUrl(baseUri)).toString())
    .then((response) => (response.ok ? response.json() : null))
    .then((info) => info?.name === 'cbcter')
    .catch(() => false);
}

/**
 * The viewer to open: an address the person set, else the copy that came with
 * Mere, else CBCTer's public site. `url` is null while that is being found out.
 */
export function useCbctViewerUrl(): { url: string | null; bundled: boolean } {
  const custom = useLocalConfig().cbct_viewer_url;
  const [found, setFound] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    bundled ??= hasBundledViewer();
    void bundled.then((value) => {
      // Offline for a moment is not an answer to keep.
      if (!value) bundled = null;
      if (!cancelled) setFound(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (custom) return { url: custom, bundled: false };
  if (found === null) return { url: null, bundled: false };
  return found
    ? { url: bundledViewerUrl(), bundled: true }
    : { url: DEFAULT_CBCT_VIEWER_URL, bundled: false };
}

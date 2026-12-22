/**
 * Whether an address is one of the app's own pages, which `index.html` can
 * draw, rather than a file or an answer from the server.
 *
 * The API has to be left out: OnPatient sends the browser itself to
 * `/api/v1/onpatient/callback`, and that needs the server, not the app.
 * So does `/docs/`, a site of its own that the Pages deploy puts beside the app,
 * and `/cbcter/`, the CBCT viewer with its own service worker.
 *
 * @param scope the service worker's scope, which ends in a slash
 */
export function isAppPage(url: URL, scope: string): boolean {
  if (!url.href.startsWith(scope)) return false;
  const path = url.pathname.slice(new URL(scope).pathname.length);
  if (/^(api|assets|cbcter|docs)(\/|$)/.test(path)) return false;
  // manifest.json, service-worker.js. Only at the top: a record's id further
  // down may have a dot in it.
  return !/^[^/]+\.\w+$/.test(path);
}

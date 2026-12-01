/**
 * Returns the canonical base URL of the running app including any GitHub Pages
 * repository subpath (e.g. https://username.github.io/repo-name/) so share links
 * and same-origin requests work across root domains, custom domains, and /docs or subpath hosts.
 */
export function getAppBaseUrl(): string {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return 'https://rainaksh-rgs.app/';
  }
  const pathname = window.location.pathname || '/';
  const dirPath = pathname.endsWith('/')
    ? pathname
    : `${pathname.replace(/\/[^/]*$/, '')}/`;
  return `${window.location.origin}${dirPath}`;
}

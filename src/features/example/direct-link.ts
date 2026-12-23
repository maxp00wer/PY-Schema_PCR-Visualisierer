/**
 * Direktlink `?beispiel`: the address asks for the Beispiel by the query parameter `beispiel` (any value). Works under
 * any path (GitHub Pages), since only the query is read and changed.
 */
const PARAM = 'beispiel'

/** The query (`location.search`) contains the parameter `beispiel`. */
export const asksForExample = (search: string): boolean => new URLSearchParams(search).has(PARAM)

/**
 * The address without the parameter `beispiel`; path, hash and the other parameters stay exactly as written.
 */
export function withoutExample(href: string): string {
  const url = new URL(href)
  const kept = url.search
    .slice(1)
    .split('&')
    .filter((part) => part !== '' && new URLSearchParams(part).keys().next().value !== PARAM)
  url.search = kept.length > 0 ? `?${kept.join('&')}` : ''
  return url.href
}

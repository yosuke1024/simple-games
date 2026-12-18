/** Fold common keyboard variants for local title searches. This file must
 * stay independent of the registry. Nearby only needs the typed text. */
export function searchText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[‘’]/g, "'")
    .replace(/[‐‑–—]/g, '-')
    .replace(/(\w)\s*-\s*(?=\w)/g, '$1 ')
    .replace(/\s*&\s*/g, '&')
    .replace(/×/g, 'x')
    .replace(/(\d)\s*x\s*(?=\d)/g, '$1x')
    .replace(/\s+/g, ' ');
}

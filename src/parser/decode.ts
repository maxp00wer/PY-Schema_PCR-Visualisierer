const utf8 = new TextDecoder('utf-8', { fatal: true })
const windows1252 = new TextDecoder('windows-1252')

/** Decodes export bytes: strict UTF-8 first, Windows-1252 as fallback (SAP GUI downloads). */
export function decodeExport(bytes: Uint8Array): string {
  let text: string
  try {
    text = utf8.decode(bytes)
  } catch {
    text = windows1252.decode(bytes)
  }
  return text.startsWith('\uFEFF') ? text.slice(1) : text
}

/** Splits text into lines, accepting CRLF and LF. */
export function splitLines(text: string): string[] {
  const lines = text.split(/\r?\n/)
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

/**
 * Saves `content` as a file through the browser's download: a Blob with a local object URL, nothing leaves the
 * browser. The URL is released right after the click.
 */
export function downloadFile(content: string, fileName: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // Some browsers start the download only after the click handler returned.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

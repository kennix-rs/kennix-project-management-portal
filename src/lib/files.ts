/**
 * Uploaded files in form values (CRM corrections, item 10). An uploaded file is kept as
 * `kxf:<id>:<name>` (the name URL-encoded, so a comma-separated list still splits on commas);
 * older values and the preview keep plain file names, which show but don't open.
 * The backend reads the same format (kennix/documents/files.py).
 */
export interface FileRef { name: string; id: string }

const REF = /^kxf:([0-9a-f-]{36}):(.*)$/i

function decode(text: string) {
  try { return decodeURIComponent(text) } catch { return text }
}

export function fileRef(id: string, name: string) {
  return `kxf:${id}:${encodeURIComponent(name)}`
}

export function parseFiles(...values: (string | undefined)[]): FileRef[] {
  return values.flatMap(value => (value ?? '').split(',').map(part => part.trim()).filter(Boolean).map(token => {
    const match = REF.exec(token)
    return match ? { id: match[1], name: decode(match[2]) || 'File' } : { id: '', name: token }
  }))
}

/** The file names in a value, for plain text ("Plan.pdf, Elevation.pdf"). */
export function fileNames(value: string | undefined) {
  return parseFiles(value).map(file => file.name).join(', ')
}

export const MAX_FILE_BYTES = 25 * 1024 * 1024

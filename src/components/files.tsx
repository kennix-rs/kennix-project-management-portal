import { FileText, Loader2, Paperclip, X } from 'lucide-react'
import { createContext, useContext, useRef, useState } from 'react'
import { useToast } from '../contexts/ToastContext'
import { fileRef, MAX_FILE_BYTES, parseFiles, type FileRef } from '../lib/files'
import { projectService } from '../services/projectService'

/**
 * Opens an uploaded file in a new tab through a five-minute link (CRM corrections, item 10).
 * The tab is opened straight away, while the click still counts, so pop-up blockers allow it.
 */
async function openFile(file: FileRef, onError: (message: string) => void) {
  const tab = window.open('', '_blank')
  try {
    const url = await projectService.fileLink(file.id)
    if (tab) { tab.opener = null; tab.location.href = url } else window.location.assign(url)
  } catch (error) {
    tab?.close()
    onError(error instanceof Error ? error.message : 'The file could not be opened')
  }
}

function FileChip({ file }: { file: FileRef }) {
  const { toast } = useToast()
  const [opening, setOpening] = useState(false)
  const icon = opening ? <Loader2 size={13} className="shrink-0 animate-spin text-teal-600"/> : <FileText size={13} className="shrink-0 text-teal-600"/>
  if (!file.id) return <span className="inline-flex min-w-0 items-center gap-1 break-all">{icon}{file.name}</span>
  // A link, not a button, so it still opens inside a read-only (disabled) form.
  return <a
    href={`#file-${file.id}`}
    title={`Open ${file.name}`}
    onClick={event => {
      event.preventDefault()
      if (opening) return
      setOpening(true)
      void openFile(file, message => toast('Could not open the file', message, 'error')).finally(() => setOpening(false))
    }}
    className="inline-flex min-w-0 items-center gap-1 break-all text-teal-700 underline decoration-teal-300 underline-offset-2 hover:decoration-teal-700"
  >{icon}{file.name}</a>
}

/** The files in a value; the uploaded ones open on click. */
export function FileList({ value }: { value: string }) {
  const files = parseFiles(value)
  if (!files.length) return <>—</>
  return <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">{files.map((file, index) => <FileChip key={`${file.id || file.name}-${index}`} file={file}/>)}</span>
}

/** The journey a project page's uploads belong to (set once by the project page). */
export const FilesJourney = createContext('')

/**
 * A file picker for the project page (CRM corrections, item 10): uploads to the journey of the
 * page it is on, adds to what is attached, and lets each file be opened or removed.
 */
export function FileInput({ id, value, onChange, disabled, label }: { id?: string; value: string; onChange: (value: string) => void; disabled?: boolean; label?: string }) {
  const journeyId = useContext(FilesJourney)
  return <FileUpload id={id ?? ''} label={label ?? 'Files'} journeyId={journeyId} value={value} onChange={onChange} accept="application/pdf,image/*,.dwg,.dxf,.xlsx,.xls,.docx,.doc" disabled={disabled}/>
}

/**
 * A file field: choose files to upload (each added to the list), open or remove an attached one.
 * The value stays text: uploaded files as references, older ones as plain names.
 */
export function FileUpload({ id, label, journeyId, value, onChange, accept, disabled }: {
  id: string
  label: string
  journeyId: string
  value: string
  onChange: (value: string) => void
  accept: string
  disabled?: boolean
}) {
  const { toast } = useToast()
  const [uploading, setUploading] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const files = parseFiles(value)
  const serialize = (list: FileRef[]) => list.map(file => (file.id ? fileRef(file.id, file.name) : file.name)).join(', ')

  const add = async (chosen: File[]) => {
    const tooBig = chosen.filter(file => file.size > MAX_FILE_BYTES)
    if (tooBig.length) toast('File too large', `${tooBig.map(file => file.name).join(', ')}: up to 25 MB each.`, 'error')
    const ok = chosen.filter(file => file.size <= MAX_FILE_BYTES)
    if (!ok.length) return
    setUploading(ok.length)
    const added: string[] = []
    for (const file of ok) {
      try {
        added.push(await projectService.uploadFile(journeyId, file))
      } catch (error) {
        toast(`Could not upload ${file.name}`, error instanceof Error ? error.message : undefined, 'error')
      }
      setUploading(count => count - 1)
    }
    if (added.length) onChange([value, ...added].filter(Boolean).join(', '))
  }

  return <div className="space-y-2">
    {/* A button, not a label, so the field can sit inside a form label without nesting labels. */}
    <button type="button" className="btn btn-secondary btn-sm w-fit" disabled={disabled || uploading > 0} onClick={() => input.current?.click()}>
      {uploading ? <Loader2 size={14} className="animate-spin"/> : <Paperclip size={14}/>} {uploading ? `Uploading ${uploading}…` : files.length ? 'Add files' : 'Choose files'}
    </button>
    <input ref={input} id={id || undefined} aria-label={label} className="sr-only" tabIndex={-1} type="file" multiple accept={accept} disabled={disabled || uploading > 0} onChange={event => { const chosen = Array.from(event.target.files ?? []); event.target.value = ''; void add(chosen) }}/>
    {files.length > 0 && <ul className="space-y-1" aria-label="Attached files">
      {files.map((file, index) => <li key={`${file.id || file.name}-${index}`} className="flex items-center gap-2 text-xs">
        <FileChip file={file}/>
        {!disabled && <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onChange(serialize(files.filter((_, at) => at !== index)))} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"><X size={13}/></button>}
      </li>)}
    </ul>}
  </div>
}

/** A refused action, with what's missing when a gate refuses it (shown in the toast). */
export class ProjectError extends Error {
  missing?: string[]
  constructor(message: string, missing?: string[]) {
    super(message)
    this.missing = missing
  }
}

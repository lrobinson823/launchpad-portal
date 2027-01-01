import { z } from 'zod'

export const FIELD_TYPES = ['text', 'textarea', 'email', 'url', 'date', 'select', 'multiselect', 'checkbox'] as const

export const fieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/),
  label: z.string().trim().min(1).max(160),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().default(false),
  help: z.string().max(300).optional(),
  options: z.array(z.string().trim().min(1)).optional(),
  /** Only ask this when another field has a given answer. */
  showIf: z.object({ field: z.string(), equals: z.string() }).optional(),
})

export type Field = z.infer<typeof fieldSchema>
export type Values = Record<string, unknown>

const isEmpty = (v: unknown) =>
  v === undefined || v === null || v === false || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0)

export function isVisible(field: Field, values: Values): boolean {
  return !field.showIf || values[field.showIf.field] === field.showIf.equals
}

function typeError(field: Field, value: unknown): string | null {
  switch (field.type) {
    case 'checkbox':
      return typeof value === 'boolean' ? null : 'Tick or untick this box'
    case 'multiselect':
      return Array.isArray(value) && value.every((v) => field.options?.includes(v)) ? null : 'Choose from the options listed'
    case 'select':
      return typeof value === 'string' && field.options?.includes(value) ? null : 'Choose one of the options listed'
  }
  if (typeof value !== 'string') return 'Enter text'
  if (value.length > 5000) return 'Keep this under 5,000 characters'
  if (field.type === 'email' && !z.email().safeParse(value).success) return 'Enter a full email address, like name@company.com'
  if (field.type === 'url' && !/^https?:\/\/[^\s.]+\.\S+$/i.test(value)) return 'Enter a full web address, starting with https://'
  if (field.type === 'date' && !z.iso.date().safeParse(value).success) return 'Choose a date'
  return null
}

/** Drops unknown and hidden fields, then validates. Drafts skip the required and format checks. */
export function checkValues(fields: Field[], input: Values, submit: boolean) {
  const values: Values = {}
  const errors: Record<string, string> = {}
  for (const field of fields) {
    if (!isVisible(field, input)) continue
    const value = input[field.key]
    if (isEmpty(value)) {
      if (submit && field.required) errors[field.key] = field.type === 'checkbox' ? 'Tick this to continue' : 'This is required'
      continue
    }
    const error = submit ? typeError(field, value) : null
    if (error) errors[field.key] = error
    else values[field.key] = value
  }
  return { values, errors }
}

import { useState, type FormEvent } from 'react'
import { api, ApiError, useSend } from '../lib/api'
import { isVisible } from '../lib/format'
import type { Field, Step, Values } from '../lib/types'
import { Button, Notice } from './ui'

function FieldInput({ field, value, error, onChange }: { field: Field; value: unknown; error?: string; onChange: (v: unknown) => void }) {
  const id = `field-${field.key}`
  const describedBy = [field.help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  const shared = { id, 'aria-describedby': describedBy, 'aria-invalid': !!error, 'aria-required': field.required }
  const text = typeof value === 'string' ? value : ''
  const optional = !field.required && <span className="font-normal text-muted"> (optional)</span>
  const notes = (
    <>
      {field.help && <p id={`${id}-help`} className="text-sm text-muted">{field.help}</p>}
      {error && <p id={`${id}-error`} className="text-sm font-medium text-alert">{error}</p>}
    </>
  )

  if (field.type === 'checkbox') {
    return (
      <div className="space-y-1">
        <label className="flex items-start gap-3 font-medium">
          <input {...shared} type="checkbox" className="mt-1 size-4 accent-cobalt" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}{optional}</span>
        </label>
        {notes}
      </div>
    )
  }

  if (field.type === 'multiselect') {
    const chosen = Array.isArray(value) ? (value as string[]) : []
    return (
      <fieldset id={id} tabIndex={-1} aria-describedby={describedBy} className="space-y-2">
        <legend className="font-medium">{field.label}{optional}</legend>
        <div className="flex flex-wrap gap-2">
          {field.options?.map((option) => (
            <label key={option} className="flex items-center gap-2 rounded-lg border border-[#8a94b0] px-3 py-2 has-checked:border-cobalt has-checked:bg-[#e8edfe]">
              <input type="checkbox" className="accent-cobalt" checked={chosen.includes(option)}
                onChange={(e) => onChange(e.target.checked ? [...chosen, option] : chosen.filter((o) => o !== option))} />
              {option}
            </label>
          ))}
        </div>
        {notes}
      </fieldset>
    )
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block font-medium">{field.label}{optional}</label>
      {field.type === 'textarea' ? (
        <textarea {...shared} rows={3} className="input" value={text} onChange={(e) => onChange(e.target.value)} />
      ) : field.type === 'select' ? (
        <select {...shared} className="input" value={text} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose one</option>
          {field.options?.map((o) => <option key={o}>{o}</option>)}
        </select>
      ) : (
        <input {...shared} type={field.type} className="input" value={text} onChange={(e) => onChange(e.target.value)} />
      )}
      {notes}
    </div>
  )
}

export function StepForm({ projectId, step, onDone }: { projectId: string; step: Step; onDone: (submitted: boolean) => void }) {
  // Copied once when the form opens, so background refreshes never overwrite typing.
  const [values, setValues] = useState<Values>(step.values)
  const save = useSend(async (submit: boolean) => {
    await api('PUT', `/portal/${projectId}/steps/${step.id}`, { values, submit })
    // Called here, not in a mutate callback: the refresh that follows can unmount this form first.
    onDone(submit)
  })
  const errors = (save.error instanceof ApiError && save.error.details) || {}

  function send(submit: boolean) {
    save.mutate(submit, {
      onError: (err) => {
        const first = err instanceof ApiError && err.details && step.fields.find((f) => err.details![f.key])
        if (first) document.getElementById(`field-${first.key}`)?.focus()
      },
    })
  }

  return (
    <form noValidate className="space-y-6" onSubmit={(e: FormEvent) => { e.preventDefault(); send(true) }}>
      {step.prefilled.length > 0 && <Notice tone="info">We filled in what we already had for you. Check it and change anything that is wrong.</Notice>}
      {step.fields.filter((f) => isVisible(f, values)).map((field) => (
        <FieldInput key={field.key} field={field} value={values[field.key]} error={errors[field.key]}
          onChange={(v) => setValues((old) => ({ ...old, [field.key]: v }))} />
      ))}
      {save.error && <Notice>{save.error.message}</Notice>}
      <p className="text-sm text-muted">Use made-up details. Other visitors to this demo can see what you enter.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={save.isPending}>{step.state === 'complete' ? 'Update answers' : 'Submit'}</Button>
        {step.state !== 'complete' && <Button look="secondary" disabled={save.isPending} onClick={() => send(false)}>Save for later</Button>}
      </div>
    </form>
  )
}

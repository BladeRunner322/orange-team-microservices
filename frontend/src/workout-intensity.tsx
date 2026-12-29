import { useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

const ratings = Array.from({ length: 10 }, (_, index) => index + 1)

export function WorkoutIntensity({ intensity, saving, disabled, errorMessage, onChange, onSave }: {
  intensity: number | null
  saving: boolean
  disabled: boolean
  errorMessage?: string
  onChange: () => void
  onSave: (intensity: number | null) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<{ value: number | null } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const scale = useRef<HTMLFieldSetElement>(null)
  const edit = useRef<HTMLButtonElement>(null)
  const focusAfterChange = useRef(false)
  const expanded = intensity === null || draft !== null
  const selected = draft ? draft.value : intensity
  const canSave = !disabled && selected !== intensity

  useLayoutEffect(() => {
    if (!focusAfterChange.current) return

    focusAfterChange.current = false
    const target = expanded
      ? scale.current?.querySelector<HTMLInputElement>('input:checked') ?? scale.current?.querySelector('input')
      : edit.current
    target?.focus({ preventScroll: true })
  }, [draft, expanded])

  function choose(value: number | null) {
    onChange()
    setDraft({ value })
  }

  function closeEditor() {
    focusAfterChange.current = form.current?.contains(document.activeElement) ?? false
    onChange()
    setDraft(null)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (canSave && await onSave(selected)) closeEditor()
  }

  if (!expanded) {
    return (
      <section className="workout-panel workout-intensity-summary" aria-labelledby="workout-intensity-title">
        <div>
          <h2 id="workout-intensity-title">Интенсивность</h2>
          <strong>{intensity} из 10</strong>
        </div>
        <button ref={edit} className="workout-button" type="button" disabled={disabled} onClick={() => {
          focusAfterChange.current = true
          choose(intensity)
        }}>Изменить</button>
      </section>
    )
  }

  return (
    <form ref={form} className="workout-panel workout-intensity" aria-labelledby="workout-intensity-title" onSubmit={submit}>
      <h2 id="workout-intensity-title">Интенсивность</h2>
      <p className="workout-exercise-note" id="workout-intensity-hint">Оцените нагрузку от 1 до 10.</p>
      <fieldset ref={scale} className="workout-intensity-scale" aria-labelledby="workout-intensity-title"
        aria-describedby="workout-intensity-hint" disabled={disabled}>
        {ratings.map((value) => (
          <label key={value}>
            <input type="radio" name="workout-intensity" value={value} checked={selected === value}
              onChange={() => choose(value)} />
            <span>{value}</span>
          </label>
        ))}
      </fieldset>
      {errorMessage && <p className="workout-error" role="alert">{errorMessage}</p>}
      <div className="workout-actions">
        <button className="workout-button workout-primary" type="submit" aria-disabled={!canSave}>
          {saving ? 'Сохраняем…' : 'Сохранить'}
        </button>
        {intensity !== null && (
          <>
            <button className="workout-button" type="button" onClick={closeEditor} disabled={saving}>Отмена</button>
            <button className="workout-button" type="button" aria-disabled={disabled || selected === null}
              onClick={() => {
                if (!disabled && selected !== null) choose(null)
              }}>Сбросить</button>
          </>
        )}
      </div>
    </form>
  )
}

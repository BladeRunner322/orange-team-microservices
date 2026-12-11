import { useRef, useState } from 'react'
import { DayPicker } from '@daypicker/react'
import { ru } from '@daypicker/react/locale/ru'
import '@daypicker/react/style.css'

const firstBirthDate = new Date(1900, 0, 1)
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function formatBirthDateInput(isoDate: string): string {
  return isoDate.split('-').reverse().join('.')
}

export function parseBirthDateInput(value: string): string | null | undefined {
  const text = value.trim()
  if (!text) {
    return null
  }

  const parts = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text)
  const isoDate = parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : text
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return undefined
  }

  const date = new Date(`${isoDate}T00:00:00Z`)
  if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === isoDate) {
    return isoDate
  }
}

export function BirthDateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const isoDate = parseBirthDateInput(value)
  const selected = isoDate ? new Date(`${isoDate}T12:00:00`) : undefined
  const today = new Date()
  const lastBirthDate = new Date(today.getUTCFullYear() - 12, today.getUTCMonth(), today.getUTCDate(), 12)
  if (lastBirthDate.getMonth() !== today.getUTCMonth()) {
    lastBirthDate.setDate(0)
  }
  const calendarDate = selected && selected >= firstBirthDate && selected <= lastBirthDate ? selected : undefined

  return (
    <div className="profile-input">
      <label htmlFor="profile-birth-date">Дата рождения</label>
      <div className="profile-date-field">
        <input
          ref={input}
          id="profile-birth-date"
          inputMode="numeric"
          autoComplete="bday"
          placeholder="ДД.ММ.ГГГГ"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
          onBlur={() => {
            if (isoDate && formatBirthDateInput(isoDate) !== value) {
              onChange(formatBirthDateInput(isoDate))
            }
          }}
        />
        {value && (
          <button type="button" aria-label="Очистить дату" onClick={() => {
            input.current?.focus()
            onChange('')
          }}>
            <span aria-hidden="true">×</span>
          </button>
        )}
        <button type="button" aria-label="Открыть календарь" aria-haspopup="dialog" onClick={() => {
          dialog.current?.showModal()
          setCalendarOpen(true)
        }}>
          <span className="profile-calendar-icon" aria-hidden="true" />
        </button>
      </div>

      <dialog ref={dialog} className="profile-calendar" aria-labelledby="profile-calendar-title"
        onClose={() => setCalendarOpen(false)}>
        <div className="profile-calendar-header">
          <h2 id="profile-calendar-title">Дата рождения</h2>
          <button type="button" className="profile-button" onClick={() => dialog.current?.close()}>Закрыть</button>
        </div>
        {calendarOpen && (
          <DayPicker
            locale={ru}
            mode="single"
            required
            selected={calendarDate}
            defaultMonth={calendarDate ?? lastBirthDate}
            startMonth={firstBirthDate}
            endMonth={lastBirthDate}
            disabled={{ after: lastBirthDate }}
            captionLayout="dropdown"
            reverseYears
            hideNavigation
            autoFocus
            onSelect={(date) => {
              onChange(dateFormat.format(date))
              dialog.current?.close()
            }}
          />
        )}
      </dialog>
    </div>
  )
}

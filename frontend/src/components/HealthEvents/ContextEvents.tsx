import { useEffect, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
import { CalendarDays, Pencil, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { categories, ContextEvent, ContextEventInput, useContextEvents, useSaveContextEvent } from '../../services/contextEvents'

const field = 'block mt-1 w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base font-normal text-gray-900'
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50'
const showDate = (day: string) => format(parseISO(day), 'd MMM yyyy', { locale: ru })

export default function ContextEvents({ profileId }: { profileId: string }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [editing, setEditing] = useState<ContextEvent | 'new' | null>(null)
  const query = useContextEvents(profileId, from, to)
  const events = query.data?.pages.flat() ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-600">Записывайте приём лекарств, болезни и всё, что могло повлиять на самочувствие.</p>
        <button className={primary + ' shrink-0'} onClick={() => setEditing('new')}>
          <Plus size={18} /> Добавить событие
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4 text-sm">
        <label className="min-w-0 flex-1 basis-36">С даты
          <input type="date" className={field} value={from} onChange={e => setFrom(e.target.value)} />
        </label>
        <label className="min-w-0 flex-1 basis-36">По дату
          <input type="date" className={field} value={to} onChange={e => setTo(e.target.value)} />
        </label>
        {(from || to) && <button className="p-2 text-blue-700" onClick={() => { setFrom(''); setTo('') }}>Сбросить</button>}
      </div>
      {from && to && from > to ? <p role="alert">Дата окончания раньше даты начала</p>
        : query.isLoading ? <p>Загрузка…</p>
        : query.isError && !events.length ? <p role="alert">Не удалось загрузить события</p>
        : !events.length ? (
          <div className="rounded-xl border border-dashed border-gray-300 py-10 text-center text-gray-500">
            <CalendarDays className="mx-auto mb-3 text-gray-400" size={36} />
            {from || to ? 'За этот период событий нет' : 'Пока нет событий'}
          </div>
        ) : events.map(event => (
          <article key={event.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700">{categories[event.category]}</span>
                {showDate(event.start_date)}
                {event.end_date !== event.start_date && (event.end_date ? ' — ' + showDate(event.end_date) : ' — по настоящее время')}
              </div>
              <button aria-label="Редактировать событие" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" onClick={() => setEditing(event)}>
                <Pencil size={17} />
              </button>
            </div>
            <h2 className="break-words font-semibold text-gray-900">{event.title}</h2>
            {event.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-600">{event.notes}</p>}
          </article>
        ))}
      {query.hasNextPage && <button disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()} className="text-blue-700">
        {query.isFetchNextPageError ? 'Повторить загрузку' : 'Показать ещё'}
      </button>}
      {editing && <EventForm profileId={profileId} event={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />}
    </div>
  )
}

function EventForm({ profileId, event, close }: { profileId: string, event?: ContextEvent, close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const save = useSaveContextEvent(profileId)
  const [start, setStart] = useState(event?.start_date ?? format(new Date(), 'yyyy-MM-dd'))
  const [duration, setDuration] = useState(!event || event.end_date === start ? 'day' : event.end_date ? 'period' : 'ongoing')
  useEffect(() => { dialog.current?.showModal() }, [])

  return (
    <dialog ref={dialog} onCancel={close} aria-labelledby="context-heading"
      className="w-[calc(100%-2rem)] max-w-lg rounded-2xl p-5 shadow-xl backdrop:bg-black/40">
      <form className="space-y-4 text-sm font-medium text-gray-700" onSubmit={e => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        const data = {
          title: String(fields.get('title')).trim(),
          category: fields.get('category') as ContextEventInput['category'],
          start_date: start,
          end_date: duration === 'day' ? start : duration === 'ongoing' ? null : String(fields.get('end')),
          notes: String(fields.get('notes')).trim(),
        }
        if (!data.title) return toast.error('Введите название')
        save.mutate({ id: event?.id, data }, {
          onSuccess: () => { toast.success('Событие сохранено'); close() },
        })
      }}>
        <div className="flex items-center justify-between">
          <h2 id="context-heading" className="text-lg font-semibold text-gray-900">{event ? 'Редактировать событие' : 'Новое событие'}</h2>
          <button type="button" onClick={close} aria-label="Закрыть"><X size={20} /></button>
        </div>
        <label className="block">Название
          <input name="title" className={field} required maxLength={200} defaultValue={event?.title} placeholder="Например, поход в баню" />
        </label>
        <label className="block">Категория
          <select name="category" className={field} defaultValue={event?.category ?? 'other'}>
            {Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="block">Длительность
          <select className={field} value={duration} onChange={e => setDuration(e.target.value)}>
            <option value="day">Один день</option>
            <option value="period">Период</option>
            <option value="ongoing">По настоящее время</option>
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="min-w-0">{duration === 'day' ? 'Дата' : 'Начало'}
            <input type="date" required className={field} value={start} onChange={e => setStart(e.target.value)} />
          </label>
          {duration === 'period' && <label className="min-w-0">Окончание
            <input type="date" name="end" required min={start} className={field} defaultValue={event?.end_date ?? ''} />
          </label>}
        </div>
        <label className="block">Заметка
          <textarea name="notes" rows={3} className={field} maxLength={5000} defaultValue={event?.notes} placeholder="Подробности, дозировка или ощущения" />
        </label>
        {save.isError && <p role="alert" className="text-red-600">Не удалось сохранить событие. Попробуйте ещё раз.</p>}
        <div className="flex justify-end gap-4">
          <button type="button" onClick={close}>Отмена</button>
          <button className={primary} disabled={save.isPending}>{save.isPending ? 'Сохранение…' : 'Сохранить'}</button>
        </div>
      </form>
    </dialog>
  )
}

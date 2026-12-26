import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../lib/api'

export const categories = {
  medication: 'Приём лекарств',
  illness: 'Болезнь',
  symptom: 'Самочувствие',
  activity: 'Активность',
  other: 'Другое',
}

export interface ContextEventInput {
  category: keyof typeof categories
  title: string
  start_date: string
  end_date: string | null
  notes: string
}

export type ContextEvent = ContextEventInput & { id: string }

const limit = 30

export function useContextEvents(profileId: string, from: string, to: string) {
  return useInfiniteQuery({
    queryKey: ['context-events', profileId, from, to],
    enabled: !from || !to || from <= to,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const result = await api.get<ContextEvent[]>('/context-events', {
        params: { date_from: from || undefined, date_to: to || undefined, offset: pageParam, limit },
      })
      return result.data
    },
    getNextPageParam: (last, pages) => last.length === limit ? pages.length * limit : undefined,
  })
}

export function useSaveContextEvent(profileId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, data }: { id?: string, data: ContextEventInput }) => {
      if (id) return api.put(`/context-events/${id}`, data)
      return api.post('/context-events', data)
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['context-events', profileId] }),
  })
}

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../api/supabaseClient.js'
import { addDays } from './calendarDates.js'

const resourceOrder = new Intl.Collator('de-DE')

export const bookingAvailable = Boolean(supabase)
export const bookingNotConfigured = 'Supabase-Verbindung ist nicht konfiguriert.'

export function httpStatus(error) { return error?.status ?? error?.response?.status }

export function bookingErrorMessage(error, fallback) {
  const status = httpStatus(error)
  if (status === 401) return 'Bitte melde dich erneut an.'
  if (status === 403) return 'Du hast keinen Zugriff auf diese Kalenderaktion.'
  if (status === 404) return 'Die Ressource oder Buchung wurde nicht gefunden.'
  if (status === 503 && error?.code === 'booking_unavailable') return error.message
  if ([400, 409].includes(status) && error?.message) return error.message
  return fallback
}

function bookingError(status, code, message) {
  return Object.assign(new Error(message), { status, code })
}

function mapSupabaseError(error) {
  const code = error?.code
  if (code === '23P01') {
    return bookingError(409, 'booking_overlap', 'Diese Ressource ist in diesem Zeitraum bereits gebucht.')
  }
  if (code === 'MB409') {
    return bookingError(409, 'booking_id_used', 'Diese Buchungskennung wurde bereits verwendet. Bitte den Entwurf ändern und erneut speichern.')
  }
  if (code === 'MB400') {
    return bookingError(400, 'invalid_input', error.message || 'Die Buchungsanfrage ist ungültig.')
  }
  if (code === 'MB401' || code === 'PGRST301' || error?.status === 401) {
    return bookingError(401, 'sign_in_required', 'Bitte melde dich erneut an.')
  }
  if (code === 'MB403' || code === '42501' || error?.status === 403) {
    return bookingError(403, 'booking_forbidden', 'Du hast keinen Zugriff auf diese Kalenderaktion.')
  }
  if (code === 'MB404') {
    return bookingError(404, 'not_found', 'Die Ressource oder Buchung wurde nicht gefunden.')
  }
  return bookingError(503, 'booking_unavailable', 'Der Buchungsdienst ist derzeit nicht erreichbar. Bitte versuche es erneut.')
}

async function callRpc(name, params) {
  if (!supabase) throw bookingError(503, 'booking_not_configured', bookingNotConfigured)
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw mapSupabaseError(error)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw bookingError(503, 'booking_unavailable', 'Der Buchungsdienst ist derzeit nicht erreichbar. Bitte versuche es erneut.')
  }
  return data
}

export const bookingApi = {
  read: (resourceId, { from, days, mode }) =>
    callRpc('mb_api_read', { p_resource_id: resourceId, p_from: from, p_days: days, p_mode: mode }),
  book: (resourceId, booking) =>
    callRpc('mb_api_book', { p_resource_id: resourceId, p_booking: booking }),
  cancel: (resourceId, { date, id }) =>
    callRpc('mb_api_cancel', { p_resource_id: resourceId, p_date: date, p_id: id }),
}

export function useResources(enabled) {
  return useQuery({
    queryKey: ['resources'],
    enabled: enabled && Boolean(supabase),
    queryFn: async () => {
      const { data, error } = await supabase.from('resources').select('id, name')
      if (error) throw mapSupabaseError(error)
      return [...(data ?? [])].sort((a, b) => resourceOrder.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    },
    refetchOnWindowFocus: 'always',
  })
}

export function useBookings(resourceId, from, days, mode = 'bookings') {
  return useQuery({
    queryKey: ['bookings', resourceId, from, days, mode],
    queryFn: () => bookingApi.read(resourceId, { from, days, mode }),
    enabled: Boolean(bookingAvailable && resourceId && from && days),
    refetchOnWindowFocus: 'always',
  })
}

export function useRefreshBookings() {
  const queryClient = useQueryClient()
  return (resourceId, date) => queryClient.invalidateQueries({
    queryKey: ['bookings', resourceId],
    predicate: ({ queryKey: [, , from, days] }) => Boolean(from && days && from <= date && date <= (addDays(from, days - 1) ?? '9999-12-31')),
  })
}

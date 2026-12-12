import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './api/supabaseClient.js'
import CalendarLayout, { Signet } from './components/CalendarLayout.jsx'
import AdminPanel from './pages/AdminPanel.jsx'
import BookingOverview from './pages/BookingOverview.jsx'
import MonthCalendar from './pages/MonthCalendar.jsx'
import NewBooking from './pages/NewBooking.jsx'
import WeekCalendar from './pages/WeekCalendar.jsx'
import YearCalendar from './pages/YearCalendar.jsx'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const routerBase = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

function AppNotice({ title, children }) {
  return (
    <main className="app-notice page">
      <section className="panel">
        <div className="notice-brand"><Signet /><span>Mecmua Bochum</span></div>
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  )
}

function authErrorMessage(error) {
  const message = (error?.message ?? '').toLowerCase()
  if (message.includes('invalid login credentials')) return 'E-Mail oder Passwort ist falsch.'
  if (message.includes('email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.'
  if (message.includes('already registered')) return 'Für diese E-Mail-Adresse existiert bereits ein Konto.'
  if (message.includes('rate limit') || error?.status === 429) return 'Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.'
  if (message.includes('password') && message.includes('least')) return 'Das Passwort muss mindestens 8 Zeichen lang sein.'
  return 'Die Anmeldung konnte nicht durchgeführt werden. Bitte versuche es erneut.'
}

function AuthScreen() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function switchMode(next) {
    setMode(next)
    setError('')
    setNotice('')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).toString()
    try {
      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (signInError) throw signInError
      } else if (mode === 'register') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: redirectTo,
            data: { full_name: fullName.trim() },
          },
        })
        if (signUpError) throw signUpError
        if (!data.session) {
          setNotice('Konto angelegt. Bitte bestätige deine E-Mail-Adresse und warte anschließend auf die Freischaltung durch einen Administrator.')
        }
      } else {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
        if (resetError) throw resetError
        setNotice('Falls ein Konto für diese E-Mail existiert, wurde ein Link zum Zurücksetzen des Passworts gesendet.')
      }
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const heading = mode === 'login' ? 'Anmelden' : mode === 'register' ? 'Konto erstellen' : 'Passwort zurücksetzen'

  return (
    <AppNotice title={heading}>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && (
          <label className="auth-field">
            <span>Name <small>(optional)</small></span>
            <input
              type="text"
              autoComplete="name"
              maxLength={120}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              disabled={busy}
            />
          </label>
        )}
        <label className="auth-field">
          <span>E-Mail</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
          />
        </label>
        {mode !== 'reset' && (
          <label className="auth-field">
            <span>Passwort</span>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          </label>
        )}
        {error && <p className="error-text" role="alert">{error}</p>}
        {notice && <p className="muted" role="status">{notice}</p>}
        <div className="auth-actions">
          <button className="button primary" type="submit" disabled={busy}>
            {busy ? 'Bitte warten …' : heading}
          </button>
        </div>
      </form>
      <div className="auth-links">
        {mode === 'login' && (
          <>
            <button type="button" className="auth-link" onClick={() => switchMode('reset')}>Passwort vergessen?</button>
            <button type="button" className="auth-link" onClick={() => switchMode('register')}>Noch kein Konto? Registrieren</button>
          </>
        )}
        {mode !== 'login' && (
          <button type="button" className="auth-link" onClick={() => switchMode('login')}>Zurück zur Anmeldung</button>
        )}
      </div>
    </AppNotice>
  )
}

function PasswordUpdateScreen({ onDone }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    if (password.length < 8) {
      setError('Das Passwort muss mindestens 8 Zeichen lang sein.')
      return
    }
    if (password !== confirm) {
      setError('Die Passwörter stimmen nicht überein.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      onDone()
    } catch (caught) {
      setError(authErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppNotice title="Passwort festlegen">
      <form className="auth-form" onSubmit={submit}>
        <label className="auth-field">
          <span>Neues Passwort</span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>
        <label className="auth-field">
          <span>Passwort wiederholen</span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            disabled={busy}
          />
        </label>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="auth-actions">
          <button className="button primary" type="submit" disabled={busy}>
            {busy ? 'Wird gespeichert …' : 'Passwort speichern'}
          </button>
        </div>
      </form>
    </AppNotice>
  )
}

function AppRoutes({ profile, onSignOut }) {
  return (
    <Routes>
      <Route element={<CalendarLayout profile={profile} onSignOut={onSignOut} />}>
        <Route index element={<YearCalendar />} />
        <Route path="monat" element={<MonthCalendar />} />
        <Route path="woche" element={<WeekCalendar />} />
        <Route path="buchungen" element={<BookingOverview />} />
        <Route path="eintrag/neu" element={<NewBooking />} />
        {profile?.role === 'admin' && <Route path="verwaltung" element={<AdminPanel />} />}
      </Route>
      <Route
        path="*"
        element={(
          <AppNotice title="Seite nicht gefunden">
            <Link to="/" className="button">Zur Jahresübersicht</Link>
          </AppNotice>
        )}
      />
    </Routes>
  )
}

function SignInGate() {
  const queryClient = useQueryClient()
  const [authState, setAuthState] = useState({ ready: !supabase, session: null, recovery: false })

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const initialRecovery = hashParams.get('type') === 'recovery' || hashParams.get('type') === 'invite'

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setAuthState((current) => ({
        ready: true,
        session: data.session ?? null,
        recovery: current.recovery || (initialRecovery && Boolean(data.session)),
      }))
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      setAuthState((current) => ({
        ready: true,
        session: session ?? null,
        recovery: event === 'PASSWORD_RECOVERY' ? true : event === 'SIGNED_OUT' ? false : current.recovery,
      }))
      if (event === 'SIGNED_OUT') queryClient.clear()
      else void queryClient.invalidateQueries({ queryKey: ['profile'] })
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [queryClient])

  const userId = authState.session?.user?.id
  const profileQuery = useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(supabase && userId && !authState.recovery),
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, full_name, role, mb_calendar_access')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })

  async function signOut() {
    await supabase?.auth.signOut()
    queryClient.clear()
  }

  if (!supabase) {
    return (
      <AppNotice title="Supabase-Verbindung fehlt">
        <p>Diese Installation ist noch nicht mit einem Supabase-Projekt verknüpft.</p>
      </AppNotice>
    )
  }

  if (!authState.ready) {
    return (
      <AppNotice title="Kalender wird geladen …">
        <p role="status">Die Anmeldung wird geprüft.</p>
      </AppNotice>
    )
  }

  if (authState.recovery && authState.session) {
    return <PasswordUpdateScreen onDone={() => setAuthState((current) => ({ ...current, recovery: false }))} />
  }

  if (!authState.session) return <AuthScreen />

  if (profileQuery.isPending) {
    return (
      <AppNotice title="Kalender wird geladen …">
        <p role="status">Die Zugriffsrechte werden geprüft.</p>
      </AppNotice>
    )
  }

  if (profileQuery.isError) {
    return (
      <AppNotice title="Anmeldung konnte nicht geprüft werden">
        <div className="auth-actions">
          <button className="button" type="button" disabled={profileQuery.isFetching} onClick={() => profileQuery.refetch()}>
            Erneut versuchen
          </button>
          <button className="button" type="button" onClick={signOut}>Abmelden</button>
        </div>
      </AppNotice>
    )
  }

  const profile = profileQuery.data
  const allowed = profile && (
    profile.role === 'admin' ||
    (profile.role === 'user' && profile.mb_calendar_access === true)
  )

  if (!allowed) {
    return (
      <AppNotice title="Kein Zugriff">
        <p>Der Kalender ist nur für freigeschaltete Mitglieder zugänglich.</p>
        <p className="muted">Angemeldet als: {authState.session.user.email}</p>
        <div className="auth-actions">
          <button className="button" type="button" disabled={profileQuery.isFetching} onClick={() => profileQuery.refetch()}>
            Erneut prüfen
          </button>
          <button className="button" type="button" onClick={signOut}>Abmelden</button>
        </div>
      </AppNotice>
    )
  }

  return <AppRoutes profile={profile} onSignOut={signOut} />
}

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter basename={routerBase}>
        <SignInGate />
      </BrowserRouter>
    </QueryClientProvider>
  )
}

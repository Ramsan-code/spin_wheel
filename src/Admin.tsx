import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  BarChart3,
  Check,
  ChevronLeft,
  CircleAlert,
  Gift,
  LogOut,
  Search,
  Settings2,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react'
import './Admin.css'

type Stats = {
  totalSpins: number
  winners: number
  unsuccessful: number
  remainingPrizes: number
  reloadBudget: number
  allocatedReloadValue: number
  deliveredReloadValue: number
  pendingClaims: number
  delivered: number
}
type Settings = {
  name: string
  status: string
  message: string
  winningProbability: number
  maxSpins: number | null
  startDate: string | null
  endDate: string | null
  whatsappClaimNumber: string | null
  closureReason?: string | null
}
type Prize = {
  prizeId: string
  name: string
  type: string
  quantity: number
  allocated: number
  remaining: number
  value: number
  enabled: boolean
  selectionWeight: number
  promotionalAuthorized?: boolean
  promotionApproval?: { accessDuration?: string }
}
type Winner = {
  id: string
  code: string
  prizeId: string
  prizeName: string
  participantRef: string
  spunAt: string
  claimStatus: 'pending' | 'claimed'
  deliveryStatus: 'pending' | 'delivered'
  verifiedAt?: string
  notes?: string
}
type Dashboard = {
  contest: Settings | null
  stats: Stats
  recent: Array<{ username: string; action: string; target: string; createdAt: string }>
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  })
  const body = (await response.json()) as { data?: T; error?: { message?: string } }
  if (!response.ok) throw new Error(body.error?.message ?? 'Request failed')
  return body.data as T
}

export default function Admin() {
  const [authenticated, setAuthenticated] = useState(false)
  const [checking, setChecking] = useState(true)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [prizes, setPrizes] = useState<Prize[]>([])
  const [winners, setWinners] = useState<Winner[]>([])
  const [winnerPage, setWinnerPage] = useState(1)
  const [winnerTotal, setWinnerTotal] = useState(0)
  const [query, setQuery] = useState('')
  const [code, setCode] = useState('')
  const [verifiedClaim, setVerifiedClaim] = useState<string | null>(null)
  const [active, setActive] = useState<'overview' | 'prizes' | 'winners' | 'settings'>('overview')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [stats, currentSettings, currentPrizes, currentWinners] = await Promise.all([
      request<Dashboard>('/api/admin/dashboard'),
      request<Settings>('/api/admin/settings'),
      request<Prize[]>('/api/admin/prizes'),
      request<{ items: Winner[]; total: number }>(
        `/api/admin/winners?page=${winnerPage}&limit=25&q=${encodeURIComponent(query)}`,
      ),
    ])
    setDashboard(stats)
    setSettings(currentSettings)
    setPrizes(currentPrizes)
    setWinners(currentWinners.items)
    setWinnerTotal(currentWinners.total)
  }, [winnerPage, query])
  useEffect(() => {
    void request<Dashboard>('/api/admin/dashboard')
      .then((data) => {
        setDashboard(data)
        setAuthenticated(true)
      })
      .catch(() => undefined)
      .finally(() => setChecking(false))
  }, [])
  useEffect(() => {
    if (!authenticated) return
    const timer = window.setTimeout(() => {
      void load().catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Dashboard could not be loaded'),
      )
    }, 0)
    return () => window.clearTimeout(timer)
  }, [authenticated, load])

  const submitLogin = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await request('/api/admin/login', { method: 'POST', body: JSON.stringify({ username, password }) })
      setPassword('')
      setAuthenticated(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed')
    } finally {
      setBusy(false)
    }
  }
  const logout = async () => {
    await request('/api/admin/logout', { method: 'POST', body: '{}' }).catch(() => undefined)
    setAuthenticated(false)
    setDashboard(null)
  }
  const mutate = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await fn()
      await load()
      setNotice(success)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Update failed')
    } finally {
      setBusy(false)
    }
  }
  const updatePrize = (prize: Prize, patch: Record<string, unknown>) =>
    mutate(
      () => request(`/api/admin/prizes/${prize.prizeId}`, { method: 'PATCH', body: JSON.stringify(patch) }),
      'Prize settings saved.',
    )
  const updateSettings = (patch: Record<string, unknown>) =>
    mutate(
      () => request('/api/admin/settings', { method: 'PATCH', body: JSON.stringify(patch) }),
      'Contest settings saved.',
    )
  const verifyCode = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await request<{ claimId: string; prizeName: string }>('/api/admin/claims/verify', {
        method: 'POST',
        body: JSON.stringify({ code }),
      })
      setVerifiedClaim(result.claimId)
      setNotice(`Verified: ${result.prizeName}`)
      setCode('')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Code verification failed')
    } finally {
      setBusy(false)
    }
  }

  if (checking)
    return (
      <div role="status" className="admin-loading">
        Loading secure dashboard…
      </div>
    )
  if (!authenticated)
    return (
      <main className="admin-login">
        <a href="/" className="admin-back">
          <ChevronLeft size={16} /> Back to giveaway
        </a>
        <form className="login-panel" onSubmit={(event) => void submitLogin(event)}>
          <div className="admin-brand">
            <img src="/olinethra.png" alt="" />
            Olinethra
          </div>
          <span className="admin-kicker">OWNER ACCESS</span>
          <h1>Welcome back.</h1>
          <p>Sign in to manage your Christmas giveaway.</p>
          {error && (
            <div role="alert" className="admin-error">
              <CircleAlert size={16} />
              {error}
            </div>
          )}
          <label>
            Username
            <input
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="admin-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in securely'}
          </button>
          <small>Your session is protected with an HTTP-only secure cookie.</small>
        </form>
      </main>
    )

  const stats = dashboard?.stats
  const nav = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'prizes', label: 'Prize inventory', icon: Gift },
    { id: 'winners', label: 'Winners & claims', icon: Trophy },
    { id: 'settings', label: 'Contest settings', icon: Settings2 },
  ] as const
  const statCards = [
    { label: 'Total spins', value: stats?.totalSpins ?? 0, Icon: Users },
    { label: 'Winners', value: stats?.winners ?? 0, Icon: Trophy },
    { label: 'Gifts remaining', value: stats?.remainingPrizes ?? 0, Icon: Gift },
    { label: 'Pending delivery', value: stats?.pendingClaims ?? 0, Icon: CircleAlert },
  ]
  return (
    <main className="admin-shell">
      <aside className="admin-sidebar">
        <a href="/" className="admin-brand">
          <img src="/olinethra.png" alt="" />
          Olinethra
        </a>
        <div className="admin-account">
          <div className="account-avatar">{username.slice(0, 1).toUpperCase() || 'A'}</div>
          <div>
            <b>Administrator</b>
            <small>Owner access</small>
          </div>
        </div>
        <nav>
          {nav.map((item) => (
            <button
              key={item.id}
              aria-current={active === item.id ? 'page' : undefined}
              className={active === item.id ? 'active' : ''}
              onClick={() => setActive(item.id)}
            >
              <item.icon size={17} />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <a href="/" target="_blank" rel="noreferrer">
            View giveaway ↗
          </a>
          <button onClick={() => void logout()}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </aside>
      <section className="admin-content">
        <header className="admin-header">
          <div>
            <span className="admin-kicker">CHRISTMAS SPIN &amp; WIN · 2026</span>
            <h1>
              {active === 'overview'
                ? 'Overview'
                : active === 'prizes'
                  ? 'Prize inventory'
                  : active === 'winners'
                    ? 'Winners & claims'
                    : 'Contest settings'}
            </h1>
          </div>
          <span className={`contest-badge ${dashboard?.contest?.status ?? 'draft'}`}>
            <i />
            {dashboard?.contest?.status ?? 'draft'}
          </span>
        </header>
        {error && (
          <div role="alert" className="admin-error">
            <CircleAlert size={16} />
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="admin-notice">
            <Check size={16} />
            {notice}
          </div>
        )}
        {active === 'overview' && (
          <>
            <div className="stats-grid">
              {statCards.map(({ label, value, Icon }) => (
                <article className="stat-card" key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                  <Icon size={18} />
                </article>
              ))}
            </div>
            <div className="admin-columns">
              <section className="admin-panel">
                <div className="panel-heading">
                  <div>
                    <span>CONTEST PERFORMANCE</span>
                    <h2>Prize budget</h2>
                  </div>
                </div>
                <div className="budget-row">
                  <span>Reload budget maximum</span>
                  <b>LKR {stats?.reloadBudget ?? 618}</b>
                </div>
                <div className="budget-row">
                  <span>Allocated reload value</span>
                  <b>LKR {stats?.allocatedReloadValue ?? 0}</b>
                </div>
                <div className="budget-row">
                  <span>Delivered reload value</span>
                  <b>LKR {stats?.deliveredReloadValue ?? 0}</b>
                </div>
                <div className="budget-track">
                  <i
                    style={{
                      width: `${Math.min(100, stats?.reloadBudget ? (stats.allocatedReloadValue / stats.reloadBudget) * 100 : 0)}%`,
                    }}
                  />
                </div>
                <p className="muted-small">Budget is capped at LKR 618 across configured reload prizes.</p>
              </section>
              <section className="admin-panel">
                <div className="panel-heading">
                  <div>
                    <span>QUICK ACTIONS</span>
                    <h2>Contest controls</h2>
                  </div>
                </div>
                <div className="quick-actions">
                  <button
                    onClick={() =>
                      void updateSettings({ status: dashboard?.contest?.status === 'open' ? 'paused' : 'open' })
                    }
                    disabled={busy}
                  >
                    {dashboard?.contest?.status === 'open' ? 'Pause contest' : 'Open / resume'}
                  </button>
                  <button
                    className="danger-action"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Close the contest permanently? Existing winners can still claim their prizes.',
                        )
                      )
                        void updateSettings({ status: 'closed' })
                    }}
                    disabled={busy}
                  >
                    Close contest
                  </button>
                </div>
                <p className="muted-small">Opening is blocked when no eligible prize stock is available.</p>
              </section>
            </div>
            <section className="admin-panel activity">
              <div className="panel-heading">
                <div>
                  <span>SECURITY &amp; CHANGE HISTORY</span>
                  <h2>Recent activity</h2>
                </div>
              </div>
              {dashboard?.recent.length ? (
                dashboard.recent.map((event, index) => (
                  <div className="activity-row" key={`${event.action}-${index}`}>
                    <span className="activity-icon">
                      <ShieldCheck size={15} />
                    </span>
                    <span>
                      <b>{event.action.replaceAll('.', ' ')}</b>
                      <small>
                        {event.username} · {event.target}
                      </small>
                    </span>
                    <time>{new Date(event.createdAt).toLocaleString()}</time>
                  </div>
                ))
              ) : (
                <p className="empty-state">No administrator activity yet.</p>
              )}
            </section>
          </>
        )}
        {active === 'prizes' && (
          <>
            <div className="admin-panel inventory-tip">
              <Gift size={18} />
              <span>
                Allocated prizes cannot be removed from stock. ChatGPT Business stays disabled until authorization,
                promotional eligibility, and access duration are confirmed.
              </span>
            </div>
            <div className="prize-admin-list">
              {prizes.map((prize) => (
                <article className="admin-panel prize-admin-card" key={prize.prizeId}>
                  <div className="prize-admin-top">
                    <div>
                      <span className="admin-kicker">
                        {prize.type.toUpperCase()} · {prize.prizeId}
                      </span>
                      <h2>{prize.name}</h2>
                    </div>
                    <label className="switch-label">
                      <input
                        type="checkbox"
                        aria-label={`Enable ${prize.name}`}
                        checked={prize.enabled}
                        onChange={(event) => void updatePrize(prize, { enabled: event.target.checked })}
                        disabled={busy}
                      />
                      <span />
                      {prize.enabled ? 'Enabled' : 'Disabled'}
                    </label>
                  </div>
                  <div className="prize-admin-controls">
                    <label>
                      Prize name
                      <input
                        defaultValue={prize.name}
                        key={`${prize.prizeId}-${prize.name}`}
                        maxLength={100}
                        onBlur={(event) => {
                          if (event.target.value.trim() && event.target.value !== prize.name)
                            void updatePrize(prize, { name: event.target.value.trim() })
                        }}
                      />
                    </label>
                    <label>
                      Total quantity
                      <input
                        type="number"
                        min={prize.allocated}
                        max="1000"
                        defaultValue={prize.quantity}
                        key={`${prize.prizeId}-qty-${prize.quantity}`}
                        onBlur={(event) => {
                          const quantity = Number(event.target.value)
                          if (Number.isInteger(quantity) && quantity !== prize.quantity)
                            void updatePrize(prize, { quantity })
                        }}
                      />
                    </label>
                    <label>
                      Selection weight
                      <input
                        type="number"
                        min="1"
                        max="10000"
                        defaultValue={prize.selectionWeight}
                        key={`${prize.prizeId}-weight-${prize.selectionWeight}`}
                        onBlur={(event) => {
                          const selectionWeight = Number(event.target.value)
                          if (Number.isInteger(selectionWeight) && selectionWeight !== prize.selectionWeight)
                            void updatePrize(prize, { selectionWeight })
                        }}
                      />
                    </label>
                    <div className="inventory-count">
                      <span>Allocated</span>
                      <b>{prize.allocated}</b>
                      <span>Remaining</span>
                      <b>{prize.remaining}</b>
                    </div>
                  </div>
                  <progress
                    aria-label={`${prize.name} remaining`}
                    value={prize.remaining}
                    max={prize.quantity || 1}
                  />
                  {prize.prizeId === 'chatgpt-business' && (
                    <details className="authorization-details">
                      <summary>Confirm promotional authorization</summary>
                      <p>
                        Enabling requires explicit confirmation of access authorization and promotional
                        eligibility.
                      </p>
                      <label>
                        Access duration
                        <input id="chatgpt-duration" placeholder="e.g. 1 month" maxLength={120} />
                      </label>
                      <button
                        className="admin-primary compact"
                        onClick={() => {
                          const duration = (
                            document.getElementById('chatgpt-duration') as HTMLInputElement | null
                          )?.value.trim()
                          if (!duration) return setError('Enter an access duration')
                          if (
                            window.confirm(
                              'Confirm authorization and promotional eligibility for this access duration?',
                            )
                          )
                            void updatePrize(prize, {
                              promotionApproval: {
                                authorizationConfirmed: true,
                                eligibilityConfirmed: true,
                                accessDuration: duration,
                              },
                            })
                        }}
                        disabled={busy}
                      >
                        Confirm authorization &amp; eligibility
                      </button>
                    </details>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
        {active === 'winners' && (
          <>
            <section className="admin-panel verify-panel">
              <div>
                <span className="admin-kicker">PRIZE CLAIMS</span>
                <h2>Verify a winning code</h2>
              </div>
              <form onSubmit={(event) => void verifyCode(event)}>
                <input
                  aria-label="Winning code"
                  required
                  placeholder="XMAS-XXXXXX"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  maxLength={11}
                />
                <button className="admin-primary" disabled={busy}>
                  Verify code
                </button>
              </form>
            </section>
            <section className="admin-panel winners-panel">
              <div className="winners-toolbar">
                <div>
                  <span className="admin-kicker">{winners.length} RECORDS LOADED</span>
                  <h2>Winner records</h2>
                </div>
                <div className="table-actions">
                  <label className="search-box">
                    <Search size={15} />
                    <input
                      aria-label="Search code or prize"
                      placeholder="Search code or prize"
                      value={query}
                      onChange={(event) => {
                        setWinnerPage(1)
                        setQuery(event.target.value)
                      }}
                    />
                  </label>
                  <a className="export-link" href="/api/admin/export?kind=winners">
                    Export CSV
                  </a>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>CODE / PARTICIPANT</th>
                      <th>PRIZE</th>
                      <th>SPIN DATE</th>
                      <th>STATUS</th>
                      <th>DELIVERY</th>
                      <th>UPDATE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {winners
                      .filter((winner) =>
                        `${winner.code} ${winner.prizeName}`.toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((winner) => (
                        <tr key={winner.id}>
                          <td data-label="Code">
                            <b>{winner.code}</b>
                            <small>ref {winner.participantRef}</small>
                          </td>
                          <td data-label="Prize">{winner.prizeName}</td>
                          <td data-label="Spin date">{new Date(winner.spunAt).toLocaleString()}</td>
                          <td data-label="Claim">
                            <span className={`claim-state ${winner.claimStatus}`}>{winner.claimStatus}</span>
                          </td>
                          <td data-label="Delivery">
                            <span className={`claim-state ${winner.deliveryStatus}`}>{winner.deliveryStatus}</span>
                          </td>
                          <td data-label="Update">
                            <div className="row-actions">
                              {winner.claimStatus === 'pending' &&
                                (winner.verifiedAt || verifiedClaim === winner.id) && (
                                  <button
                                    onClick={() =>
                                      void mutate(
                                        () =>
                                          request(`/api/admin/claims/${winner.id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({ claimStatus: 'claimed' }),
                                          }),
                                        'Claim marked as verified.',
                                      )
                                    }
                                    disabled={busy}
                                  >
                                    Claimed
                                  </button>
                                )}
                              {winner.deliveryStatus !== 'delivered' &&
                                (winner.verifiedAt || verifiedClaim === winner.id) && (
                                  <button
                                    onClick={() =>
                                      void mutate(
                                        () =>
                                          request(`/api/admin/claims/${winner.id}`, {
                                            method: 'PATCH',
                                            body: JSON.stringify({
                                              deliveryStatus: 'delivered',
                                              claimStatus: 'claimed',
                                            }),
                                          }),
                                        'Prize marked delivered.',
                                      )
                                    }
                                    disabled={busy}
                                  >
                                    Delivered
                                  </button>
                                )}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {winners.length === 0 && <p className="empty-state">No winners yet. Results will appear here.</p>}
              </div>
            </section>
            <a className="export-all" href="/api/admin/export?kind=spins">
              Export all spin results CSV
            </a>
            <div className="pagination">
              <button disabled={winnerPage <= 1} onClick={() => setWinnerPage(winnerPage - 1)}>
                Previous
              </button>
              <span>
                Page {winnerPage} of {Math.max(1, Math.ceil(winnerTotal / 25))}
              </span>
              <button
                disabled={winnerPage >= Math.ceil(winnerTotal / 25)}
                onClick={() => setWinnerPage(winnerPage + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
        {active === 'settings' && settings && (
          <section className="admin-panel settings-form">
            <div>
              <span className="admin-kicker">CONTEST CONFIGURATION</span>
              <h2>Make it yours</h2>
              <p>Changes to contest access apply immediately.</p>
            </div>
            <label>
              Contest name
              <input
                value={settings.name}
                onChange={(event) => setSettings({ ...settings, name: event.target.value })}
              />
            </label>
            <label>
              Contest message
              <textarea
                value={settings.message}
                maxLength={500}
                onChange={(event) => setSettings({ ...settings, message: event.target.value })}
              />
            </label>
            <label>
              Win probability{' '}
              <span className="settings-hint">{Math.round(settings.winningProbability * 100)}%</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={settings.winningProbability}
                onChange={(event) => setSettings({ ...settings, winningProbability: Number(event.target.value) })}
              />
            </label>
            <label>
              Maximum spins{' '}
              <input
                type="number"
                min="1"
                placeholder="No limit"
                value={settings.maxSpins ?? ''}
                onChange={(event) =>
                  setSettings({ ...settings, maxSpins: event.target.value ? Number(event.target.value) : null })
                }
              />
            </label>
            <label>
              WhatsApp claim number
              <input
                type="tel"
                placeholder="+94770000000"
                value={settings.whatsappClaimNumber ?? ''}
                onChange={(event) => setSettings({ ...settings, whatsappClaimNumber: event.target.value || null })}
              />
            </label>
            <div className="date-grid">
              <label>
                Start date &amp; time
                <input
                  type="datetime-local"
                  value={settings.startDate ? new Date(settings.startDate).toISOString().slice(0, 16) : ''}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      startDate: event.target.value ? new Date(event.target.value).toISOString() : null,
                    })
                  }
                />
              </label>
              <label>
                End date &amp; time
                <input
                  type="datetime-local"
                  value={settings.endDate ? new Date(settings.endDate).toISOString().slice(0, 16) : ''}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      endDate: event.target.value ? new Date(event.target.value).toISOString() : null,
                    })
                  }
                />
              </label>
            </div>
            <button
              className="admin-primary save-settings"
              onClick={() =>
                void updateSettings({
                  name: settings.name,
                  message: settings.message,
                  winningProbability: settings.winningProbability,
                  maxSpins: settings.maxSpins,
                  whatsappClaimNumber: settings.whatsappClaimNumber,
                  startDate: settings.startDate,
                  endDate: settings.endDate,
                })
              }
              disabled={busy}
            >
              Save contest settings
            </button>
            <div className="settings-status">
              <b>Current status: {settings.status}</b>
              <div className="quick-actions">
                <button
                  onClick={() => void updateSettings({ status: settings.status === 'open' ? 'paused' : 'open' })}
                  disabled={busy}
                >
                  {settings.status === 'open' ? 'Pause contest' : 'Open / resume contest'}
                </button>
                <button
                  className="danger-action"
                  onClick={() => {
                    if (window.confirm('Close the contest?')) void updateSettings({ status: 'closed' })
                  }}
                  disabled={busy}
                >
                  Close contest
                </button>
              </div>
            </div>
          </section>
        )}
      </section>
    </main>
  )
}

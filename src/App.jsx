import { useEffect, useRef, useState } from 'react'
import './App.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const RENDER_WAKE_SECONDS = Number(import.meta.env.VITE_RENDER_WAKE_SECONDS || 60)
const STORAGE_KEY = 'strikz-club-admin-token'
const WEEKDAY_OPTIONS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

function getQrImageUrl(token) {
  const encodedToken = encodeURIComponent(token)
  return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodedToken}`
}

function formatWeekday(day) {
  return day ? day[0].toUpperCase() + day.slice(1) : ''
}

function formatDateTime(value) {
  if (!value) {
    return 'Not visited yet'
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function formatDateOnly(value) {
  if (!value) {
    return 'Not visited yet'
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value))
}

function normalizeHash() {
  const value = window.location.hash.replace('#', '')
  return value === 'scanner' ? 'scanner' : 'dashboard'
}

async function apiFetch(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data.message || 'Request failed')
  }

  return data
}

function WakeOverlay({ wakeState }) {
  if (!wakeState.visible) {
    return null
  }

  return (
    <div className="wake-overlay">
      <div className="wake-card">
        <p className="eyebrow">Render Cold Start</p>
        <h2>{wakeState.label}</h2>
        <div className="wake-timer">{wakeState.secondsLeft}s</div>
        <p className="wake-copy">
          The free Render backend may need a moment to wake up. This page will continue automatically as soon as the
          API responds.
        </p>
      </div>
    </div>
  )
}

function LoginScreen({ onLogin, errorMessage, loading, apiBaseUrl }) {
  const [form, setForm] = useState({
    username: 'admin',
    password: 'strikz123',
  })

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      [name]: value,
    }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    onLogin(form)
  }

  return (
    <main className="auth-shell">
      <section className="brand-panel">
        <p className="eyebrow">Indoor Cricket Access</p>
        <h1>Strikz Club Member Verification</h1>
        <p className="hero-copy">
          Create weekly member passes, generate QR codes instantly, and verify players at the entrance in seconds.
        </p>
        <div className="feature-grid">
          <article>
            <span>01</span>
            <h2>Admin control</h2>
            <p>One secure dashboard for creating members, sharing QR passes, and tracking attendance.</p>
          </article>
          <article>
            <span>02</span>
            <h2>Fast scanning</h2>
            <p>Use a phone camera at the gate to verify Tuesday, Wednesday, or any weekly membership slot.</p>
          </article>
          <article>
            <span>03</span>
            <h2>Missed-week protection</h2>
            <p>Memberships automatically become invalid after two missed scheduled weeks in a row.</p>
          </article>
        </div>
      </section>

      <section className="login-panel">
        <div className="panel-card">
          <p className="eyebrow">Staff Access</p>
          <h2>Sign in</h2>
          <p className="panel-copy">Use the admin credentials from `backend/.env` to manage Strikz Club members.</p>
          <div className="env-hint">
            <p>
              <strong>Frontend API env:</strong> paste your Render backend root URL in `frontend/.env` as
              ` VITE_API_URL=`
              <span>{apiBaseUrl}</span>
            </p>
            <p>
              Use the root domain only, for example `https://your-backend.onrender.com`, not `/api`.
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label>
              Username
              <input name="username" value={form.username} onChange={handleChange} autoComplete="username" />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                value={form.password}
                onChange={handleChange}
                autoComplete="current-password"
              />
            </label>
            {errorMessage ? <p className="form-error">{errorMessage}</p> : null}
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? 'Signing in...' : 'Open dashboard'}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}

function CreateMemberForm({ onCreate, loading }) {
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    membershipDay: 'tuesday',
  })

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      [name]: value,
    }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    onCreate(form).then((created) => {
      if (created) {
        setForm((current) => ({
          ...current,
          fullName: '',
          phone: '',
        }))
      }
    })
  }

  return (
    <form className="member-form panel-card" onSubmit={handleSubmit}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">New Member</p>
          <h2>Create a weekly pass</h2>
        </div>
      </div>

      <label>
        Full name
        <input name="fullName" value={form.fullName} onChange={handleChange} placeholder="Customer name" />
      </label>
      <label>
        Phone number
        <input name="phone" value={form.phone} onChange={handleChange} placeholder="0771234567" />
      </label>
      <label>
        Membership weekday
        <select name="membershipDay" value={form.membershipDay} onChange={handleChange}>
          {WEEKDAY_OPTIONS.map((day) => (
            <option key={day} value={day}>
              {formatWeekday(day)}
            </option>
          ))}
        </select>
      </label>

      <button type="submit" className="primary-button" disabled={loading}>
        {loading ? 'Creating member...' : 'Create member + QR'}
      </button>
    </form>
  )
}

function MemberSpotlight({ member }) {
  if (!member) {
    return (
      <section className="panel-card qr-panel qr-empty">
        <p className="eyebrow">Latest QR</p>
        <h2>Ready for the next player</h2>
        <p>Create a member to generate a QR code automatically and show it here for sharing or download.</p>
      </section>
    )
  }

  return (
    <section className="panel-card qr-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Latest QR</p>
          <h2>{member.fullName}</h2>
        </div>
        <span className={`status-pill ${member.status}`}>{member.status}</span>
      </div>

      <img className="qr-image" src={getQrImageUrl(member.qrToken)} alt={`QR for ${member.fullName}`} />

      <div className="qr-meta">
        <p>
          <strong>Day:</strong> {formatWeekday(member.membershipDay)}
        </p>
        <p>
          <strong>Last visited:</strong> {formatDateOnly(member.lastVisitedAt)}
        </p>
        <p>
          <strong>Missed weeks:</strong> {member.missedWeekStreak}
        </p>
      </div>

      <div className="action-row">
        <a className="secondary-button" href={getQrImageUrl(member.qrToken)} target="_blank" rel="noreferrer">
          Open QR
        </a>
        <a
          className="primary-button"
          href={getQrImageUrl(member.qrToken)}
          download={`${member.fullName.replace(/\s+/g, '-').toLowerCase()}-qr.png`}
        >
          Download QR
        </a>
      </div>
    </section>
  )
}

function MemberList({ members, onReactivate, busyId }) {
  return (
    <section className="panel-card member-list-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Member List</p>
          <h2>Weekly pass holders</h2>
        </div>
        <p className="muted-copy">{members.length} total members</p>
      </div>

      <div className="member-grid">
        {members.map((member) => (
          <article className="member-card" key={member.id}>
            <div className="member-card-header">
              <div>
                <h3>{member.fullName}</h3>
                <p>{member.phone}</p>
              </div>
              <span className={`status-pill ${member.status}`}>{member.status}</span>
            </div>

            <dl>
              <div>
                <dt>Playing day</dt>
                <dd>{formatWeekday(member.membershipDay)}</dd>
              </div>
              <div>
                <dt>Last visited</dt>
                <dd>{formatDateOnly(member.lastVisitedAt)}</dd>
              </div>
              <div>
                <dt>Missed streak</dt>
                <dd>{member.missedWeekStreak} week(s)</dd>
              </div>
            </dl>

            <div className="member-card-actions">
              <a href={getQrImageUrl(member.qrToken)} target="_blank" rel="noreferrer" className="text-link">
                View QR
              </a>
              {member.status === 'invalid' ? (
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busyId === member.id}
                  onClick={() => onReactivate(member.id)}
                >
                  {busyId === member.id ? 'Reactivating...' : 'Reactivate'}
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

function ScannerPanel({ onVerify, result, verifying }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const frameRef = useRef(null)
  const detectorRef = useRef(null)
  const busyRef = useRef(false)
  const onVerifyRef = useRef(onVerify)
  const [manualToken, setManualToken] = useState('')
  const [cameraEnabled, setCameraEnabled] = useState(false)
  const [cameraMessage, setCameraMessage] = useState('Preparing camera scanner...')
  const [cameraReady, setCameraReady] = useState(false)

  useEffect(() => {
    busyRef.current = verifying
  }, [verifying])

  useEffect(() => {
    onVerifyRef.current = onVerify
  }, [onVerify])

  useEffect(() => {
    let cancelled = false

    function stopScanner() {
      if (frameRef.current) {
        window.cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }

      setCameraEnabled(false)
      setCameraReady(false)
    }

    async function startScanner() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setCameraMessage('Camera scanning needs HTTPS or localhost. Use manual QR token entry below.')
        return
      }

      if (!('BarcodeDetector' in window)) {
        setCameraMessage('This browser does not support QR detection. Use manual QR token entry below.')
        return
      }

      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] })
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
          },
          audio: false,
        })

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        streamRef.current = stream

        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }

        setCameraEnabled(true)
        setCameraReady(true)
        setCameraMessage('Point the camera at a member QR code.')

        const scanLoop = async () => {
          if (cancelled) {
            return
          }

          if (!videoRef.current || busyRef.current) {
            frameRef.current = window.requestAnimationFrame(scanLoop)
            return
          }

          try {
            const codes = await detectorRef.current.detect(videoRef.current)
            const value = codes[0]?.rawValue

            if (value) {
              busyRef.current = true
              await onVerifyRef.current(value)
              stopScanner()
              return
            }
          } catch (error) {
            setCameraMessage('Camera is on, but the QR could not be read yet.')
          }

          frameRef.current = window.requestAnimationFrame(scanLoop)
        }

        frameRef.current = window.requestAnimationFrame(scanLoop)
      } catch (error) {
        setCameraMessage('Camera access was blocked. Use manual QR token entry below.')
      }
    }

    startScanner()

    return () => {
      cancelled = true
      stopScanner()
    }
  }, [])

  async function handleManualSubmit(event) {
    event.preventDefault()

    if (!manualToken.trim()) {
      return
    }

    await onVerifyRef.current(manualToken.trim())
  }

  return (
    <section className="scanner-layout">
      <article className="panel-card scanner-panel">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Entrance Scanner</p>
            <h2>Verify member QR</h2>
          </div>
          <span className={`camera-badge ${cameraReady ? 'ready' : 'fallback'}`}>
            {cameraReady ? 'Camera live' : 'Manual fallback'}
          </span>
        </div>

        <div className="camera-frame">
          <video ref={videoRef} autoPlay muted playsInline className={cameraEnabled ? 'visible' : 'hidden'} />
          {!cameraEnabled ? <div className="camera-overlay">{cameraMessage}</div> : null}
          {cameraEnabled ? <div className="camera-guide" /> : null}
        </div>

        <p className="muted-copy">{cameraMessage}</p>

        <form className="manual-scan-form" onSubmit={handleManualSubmit}>
          <label>
            Manual QR token
            <input
              value={manualToken}
              onChange={(event) => setManualToken(event.target.value)}
              placeholder="Paste QR token if camera is unavailable"
            />
          </label>
          <button type="submit" className="secondary-button" disabled={verifying}>
            {verifying ? 'Checking...' : 'Verify token'}
          </button>
        </form>
      </article>

      <article className={`panel-card result-panel ${result ? result.state : 'idle'}`}>
        <p className="eyebrow">Verification Result</p>
        {!result ? (
          <>
            <h2>Waiting for scan</h2>
            <p>Once a QR code is scanned, the member validity and last visited date will appear here.</p>
          </>
        ) : (
          <>
            <h2>{result.title}</h2>
            <p className="result-message">{result.message}</p>
            {result.member ? (
              <div className="result-meta">
                <p>
                  <strong>Member:</strong> {result.member.fullName}
                </p>
                <p>
                  <strong>Weekly day:</strong> {formatWeekday(result.member.membershipDay)}
                </p>
                <p>
                  <strong>Last visited:</strong> {formatDateTime(result.member.lastVisitedAt)}
                </p>
                <p>
                  <strong>Missed streak:</strong> {result.member.missedWeekStreak}
                </p>
              </div>
            ) : null}
          </>
        )}
      </article>
    </section>
  )
}

function App() {
  const [token, setToken] = useState(localStorage.getItem(STORAGE_KEY) || '')
  const [admin, setAdmin] = useState(null)
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem(STORAGE_KEY)))
  const [authError, setAuthError] = useState('')
  const [members, setMembers] = useState([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)
  const [reactivateBusyId, setReactivateBusyId] = useState('')
  const [latestMember, setLatestMember] = useState(null)
  const [dashboardMessage, setDashboardMessage] = useState('')
  const [activeView, setActiveView] = useState(normalizeHash())
  const [scanResult, setScanResult] = useState(null)
  const [verifyLoading, setVerifyLoading] = useState(false)
  const [wakeState, setWakeState] = useState({
    visible: false,
    label: 'Waking Strikz Club backend...',
    secondsLeft: RENDER_WAKE_SECONDS,
  })
  const wakeIntervalRef = useRef(null)
  const wakeDelayRef = useRef(null)

  useEffect(() => {
    function handleHashChange() {
      setActiveView(normalizeHash())
    }

    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    return () => {
      if (wakeDelayRef.current) {
        window.clearTimeout(wakeDelayRef.current)
      }

      if (wakeIntervalRef.current) {
        window.clearInterval(wakeIntervalRef.current)
      }
    }
  }, [])

  function clearWakeOverlay() {
    if (wakeDelayRef.current) {
      window.clearTimeout(wakeDelayRef.current)
      wakeDelayRef.current = null
    }

    if (wakeIntervalRef.current) {
      window.clearInterval(wakeIntervalRef.current)
      wakeIntervalRef.current = null
    }

    setWakeState((current) => ({
      ...current,
      visible: false,
      secondsLeft: RENDER_WAKE_SECONDS,
    }))
  }

  async function runWithWakeOverlay(task, label) {
    clearWakeOverlay()

    wakeDelayRef.current = window.setTimeout(() => {
      setWakeState({
        visible: true,
        label,
        secondsLeft: RENDER_WAKE_SECONDS,
      })

      wakeIntervalRef.current = window.setInterval(() => {
        setWakeState((current) => ({
          ...current,
          secondsLeft: current.secondsLeft > 0 ? current.secondsLeft - 1 : 0,
        }))
      }, 1000)
    }, 1200)

    try {
      return await task()
    } finally {
      clearWakeOverlay()
    }
  }

  useEffect(() => {
    async function restoreSession() {
      if (!token) {
        setAuthLoading(false)
        return
      }

      try {
        const response = await runWithWakeOverlay(() =>
          apiFetch('/api/auth/me', {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        'Waking Strikz Club backend...')
        setAdmin(response.admin)
      } catch (error) {
        localStorage.removeItem(STORAGE_KEY)
        setToken('')
      } finally {
        setAuthLoading(false)
      }
    }

    restoreSession()
  }, [token])

  useEffect(() => {
    if (!token || !admin) {
      return
    }

    loadMembers()
  }, [token, admin])

  async function loadMembers() {
    setMembersLoading(true)

    try {
      const response = await runWithWakeOverlay(
        () =>
          apiFetch('/api/members', {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        'Loading member list from Render...',
      )
      setMembers(response.members)
      setLatestMember((current) => {
        if (!current) {
          return response.members[0] || null
        }

        const refreshed = response.members.find((member) => member.id === current.id)
        return refreshed || current
      })
    } catch (error) {
      setDashboardMessage(error.message)
    } finally {
      setMembersLoading(false)
    }
  }

  async function handleLogin(credentials) {
    setAuthLoading(true)
    setAuthError('')

    try {
      const response = await runWithWakeOverlay(
        () =>
          apiFetch('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify(credentials),
          }),
        'Connecting to Render backend for sign in...',
      )
      localStorage.setItem(STORAGE_KEY, response.token)
      setToken(response.token)
      setAdmin(response.admin)
      window.location.hash = 'dashboard'
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthLoading(false)
    }
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY)
    setToken('')
    setAdmin(null)
    setMembers([])
    setLatestMember(null)
    setScanResult(null)
  }

  async function handleCreateMember(payload) {
    setCreateLoading(true)
    setDashboardMessage('')

    try {
      const response = await runWithWakeOverlay(
        () =>
          apiFetch('/api/members', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(payload),
          }),
        'Creating member while Render wakes up...',
      )
      setLatestMember(response.member)
      setDashboardMessage(response.message)
      await loadMembers()
      return true
    } catch (error) {
      setDashboardMessage(error.message)
      return false
    } finally {
      setCreateLoading(false)
    }
  }

  async function handleReactivate(memberId) {
    setReactivateBusyId(memberId)
    setDashboardMessage('')

    try {
      const response = await runWithWakeOverlay(
        () =>
          apiFetch(`/api/members/${memberId}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              status: 'active',
            }),
          }),
        'Updating member status on Render...',
      )
      setDashboardMessage(response.message)
      await loadMembers()
    } catch (error) {
      setDashboardMessage(error.message)
    } finally {
      setReactivateBusyId('')
    }
  }

  async function handleVerify(qrToken) {
    setVerifyLoading(true)

    try {
      const response = await runWithWakeOverlay(
        () =>
          apiFetch('/api/scan/verify', {
            method: 'POST',
            body: JSON.stringify({ qrToken }),
          }),
        'Verifying membership with Render backend...',
      )
      setScanResult({
        state: response.isValid ? 'success' : 'invalid',
        title: response.isValid ? 'Member accepted' : 'Member denied',
        message: response.message,
        member: response.member || null,
      })

      if (response.member) {
        await loadMembers()
      }
    } catch (error) {
      setScanResult({
        state: 'invalid',
        title: 'Scan failed',
        message: error.message,
        member: null,
      })
    } finally {
      setVerifyLoading(false)
    }
  }

  if (!token || !admin) {
    return (
      <>
        <WakeOverlay wakeState={wakeState} />
        <LoginScreen onLogin={handleLogin} errorMessage={authError} loading={authLoading} apiBaseUrl={API_BASE_URL} />
      </>
    )
  }

  return (
    <>
      <WakeOverlay wakeState={wakeState} />
      <div className="app-shell">
        <header className="topbar">
          <div>
            <p className="eyebrow">Strikz Club</p>
            <h1>Member Control Room</h1>
          </div>

          <div className="topbar-actions">
            <nav className="nav-tabs">
              <a href="#dashboard" className={activeView === 'dashboard' ? 'active' : ''}>
                Dashboard
              </a>
              <a href="#scanner" className={activeView === 'scanner' ? 'active' : ''}>
                Scanner
              </a>
            </nav>

            <button type="button" className="secondary-button" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </header>

        {activeView === 'scanner' ? (
          <ScannerPanel onVerify={handleVerify} result={scanResult} verifying={verifyLoading} />
        ) : (
          <main className="dashboard-layout">
            <div className="dashboard-sidebar">
              <CreateMemberForm onCreate={handleCreateMember} loading={createLoading} />
              <MemberSpotlight member={latestMember} />
            </div>

            <div className="dashboard-main">
              <section className="stats-strip">
                <article className="stat-card">
                  <span>Total members</span>
                  <strong>{members.length}</strong>
                </article>
                <article className="stat-card">
                  <span>Active</span>
                  <strong>{members.filter((member) => member.status === 'active').length}</strong>
                </article>
                <article className="stat-card">
                  <span>Invalid</span>
                  <strong>{members.filter((member) => member.status === 'invalid').length}</strong>
                </article>
              </section>

              {dashboardMessage ? <p className="flash-message">{dashboardMessage}</p> : null}
              {membersLoading ? <p className="loading-note">Refreshing members...</p> : null}
              <MemberList members={members} onReactivate={handleReactivate} busyId={reactivateBusyId} />
            </div>
          </main>
        )}
      </div>
    </>
  )
}

export default App

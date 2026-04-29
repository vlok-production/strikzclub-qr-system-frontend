import { useEffect, useRef, useState } from 'react'
import './App.css'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const RENDER_WAKE_SECONDS = Number(import.meta.env.VITE_RENDER_WAKE_SECONDS || 60)
const STORAGE_KEY = 'strikz-club-admin-token'
const WEEKDAY_OPTIONS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const MEMBERSHIP_TYPES = [
  { value: 'weekday', label: 'Specific day member' },
  { value: 'weekly', label: 'Weekly Member' },
  { value: 'premium', label: 'Premium Member' },
]

function getQrImageUrl(token) {
  const encodedToken = encodeURIComponent(token)
  return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodedToken}`
}

function drawRoundedRect(context, x, y, width, height, radius) {
  const safeRadius = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + safeRadius, y)
  context.lineTo(x + width - safeRadius, y)
  context.quadraticCurveTo(x + width, y, x + width, y + safeRadius)
  context.lineTo(x + width, y + height - safeRadius)
  context.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height)
  context.lineTo(x + safeRadius, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - safeRadius)
  context.lineTo(x, y + safeRadius)
  context.quadraticCurveTo(x, y, x + safeRadius, y)
  context.closePath()
}

async function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Unable to load QR image'))
    image.src = source
  })
}

async function downloadStyledQr(member) {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 1800
  const context = canvas.getContext('2d')
  const qrImage = await loadImage(getQrImageUrl(member.qrToken))
  const membershipLabel = formatMembershipLabel(member)

  context.fillStyle = '#f6efe4'
  context.fillRect(0, 0, canvas.width, canvas.height)

  const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  gradient.addColorStop(0, '#11161b')
  gradient.addColorStop(1, '#28313a')
  context.fillStyle = gradient
  drawRoundedRect(context, 72, 72, canvas.width - 144, 360, 42)
  context.fill()

  context.fillStyle = '#fff7ed'
  context.font = '700 54px "Chakra Petch", sans-serif'
  context.fillText('STRIKZ CLUB', 130, 180)
  context.font = '500 30px "Space Grotesk", sans-serif'
  context.fillStyle = 'rgba(255, 247, 237, 0.86)'
  context.fillText('Indoor Cricket Member Pass', 130, 235)

  context.fillStyle = '#ff7d33'
  drawRoundedRect(context, 130, 286, 260, 54, 27)
  context.fill()
  context.fillStyle = '#ffffff'
  context.font = '700 24px "Space Grotesk", sans-serif'
  context.fillText(member.serialNumber, 164, 322)

  context.fillStyle = '#fff'
  drawRoundedRect(context, 148, 470, 904, 904, 54)
  context.fill()

  context.drawImage(qrImage, 214, 536, 772, 772)

  context.fillStyle = '#1f252b'
  context.font = '700 60px "Chakra Petch", sans-serif'
  context.fillText(member.fullName, 130, 1460)
  context.font = '500 30px "Space Grotesk", sans-serif'
  context.fillStyle = '#5f676f'
  context.fillText(`Membership: ${membershipLabel}`, 130, 1522)
  context.fillText(`Phone: ${member.phone}`, 130, 1572)
  context.fillText(`Status: ${member.status.toUpperCase()}`, 130, 1622)
  context.fillText(`Last visited: ${formatDateOnly(member.lastVisitedAt)}`, 130, 1672)
  context.fillText('Show this QR at the entrance for verification', 130, 1732)

  const downloadName = `${member.fullName.replace(/\s+/g, '-').toLowerCase()}-${member.serialNumber.toLowerCase()}.png`

  await new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        const fallbackLink = document.createElement('a')
        fallbackLink.href = canvas.toDataURL('image/png')
        fallbackLink.download = downloadName
        fallbackLink.click()
        resolve()
        return
      }

      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = downloadName
      link.click()

      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl)
        resolve()
      }, 1000)
    }, 'image/png')
  })
}

function formatWeekday(day) {
  return day ? day[0].toUpperCase() + day.slice(1) : ''
}

function formatMembershipLabel(member) {
  if (member.membershipType === 'weekly') {
    return 'Weekly Member'
  }

  if (member.membershipType === 'premium') {
    return 'Premium Member'
  }

  return formatWeekday(member.membershipDay)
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

function getFilteredMembers(members, filter) {
  if (filter === 'active') {
    return members.filter((member) => member.status === 'active')
  }

  if (filter === 'missed-one-week') {
    return members.filter((member) => member.missedWeekStreak === 1)
  }

  return members
}

function normalizeHash() {
  const value = window.location.hash.replace('#', '')
  const supported = ['dashboard', 'members', 'create', 'scanner']
  return supported.includes(value) ? value : 'dashboard'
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
        <p className="wake-copy">The backend is waking up. The page will continue automatically as soon as Render responds.</p>
      </div>
    </div>
  )
}

function LoginScreen({ onLogin, errorMessage, loading }) {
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
    <main className="login-shell">
      <form className="login-card" onSubmit={handleSubmit}>
        <p className="eyebrow">Strikz Club</p>
        <h1>Admin Login</h1>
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
          {loading ? 'Signing in...' : 'Login'}
        </button>
      </form>
    </main>
  )
}

function TopNavigation({ activeView, onLogout }) {
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">Strikz Club</p>
        <h1>Member Control Room</h1>
      </div>

      <div className="topbar-actions">
        <nav className="nav-tabs nav-grid">
          <a href="#dashboard" className={activeView === 'dashboard' ? 'active' : ''}>
            Dashboard
          </a>
          <a href="#members" className={activeView === 'members' ? 'active' : ''}>
            Members
          </a>
          <a href="#create" className={activeView === 'create' ? 'active' : ''}>
            Create Member
          </a>
          <a href="#scanner" className={activeView === 'scanner' ? 'active' : ''}>
            Scan QR
          </a>
        </nav>

        <button type="button" className="secondary-button" onClick={onLogout}>
          Log out
        </button>
      </div>
    </header>
  )
}

function DashboardHome({ members }) {
  const activeCount = members.filter((member) => member.status === 'active').length
  const invalidCount = members.filter((member) => member.status === 'invalid').length
  const weeklyCount = members.filter((member) => member.membershipType === 'weekly').length

  return (
    <main className="page-stack">
      <section className="stats-strip">
        <article className="stat-card">
          <span>Total members</span>
          <strong>{members.length}</strong>
        </article>
        <article className="stat-card">
          <span>Active</span>
          <strong>{activeCount}</strong>
        </article>
        <article className="stat-card">
          <span>Invalid</span>
          <strong>{invalidCount}</strong>
        </article>
        <article className="stat-card">
          <span>Weekly Members</span>
          <strong>{weeklyCount}</strong>
        </article>
      </section>

      <section className="dashboard-hero panel-card">
        <div>
          <p className="eyebrow">Fast Entrance Flow</p>
          <h2>Ready to verify the next player?</h2>
          <p className="panel-copy">
            Open the scanner to validate member QR codes with a large animated success or failure result.
          </p>
        </div>
        <a className="scan-launch-button" href="#scanner">
          Scan Member QR
        </a>
      </section>

      <section className="dashboard-links">
        <a className="panel-card nav-panel" href="#members">
          <p className="eyebrow">Members</p>
          <h2>View all members</h2>
          <p>Check every member, their status, membership type, and last visited date in one place.</p>
        </a>
        <a className="panel-card nav-panel" href="#create">
          <p className="eyebrow">Create</p>
          <h2>Add a new member</h2>
          <p>Create weekday members or weekly members and generate the QR automatically.</p>
        </a>
      </section>
    </main>
  )
}

function CreateMemberPage({ onCreate, loading, message }) {
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    membershipType: 'weekday',
    membershipDay: 'tuesday',
  })
  const [createdMember, setCreatedMember] = useState(null)

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === 'membershipType' && value !== 'weekday' ? { membershipDay: '' } : {}),
      ...(name === 'membershipType' && value === 'weekday' && !current.membershipDay ? { membershipDay: 'tuesday' } : {}),
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const created = await onCreate(form)

    if (created) {
      setCreatedMember(created)
      setForm((current) => ({
        ...current,
        fullName: '',
        phone: '',
      }))
    }
  }

  return (
    <main className="split-page">
      <form className="member-form panel-card" onSubmit={handleSubmit}>
        <div className="section-heading">
          <div>
            <p className="eyebrow">Create Member</p>
            <h2>Generate a new QR pass</h2>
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
          Membership type
          <select name="membershipType" value={form.membershipType} onChange={handleChange}>
            {MEMBERSHIP_TYPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {form.membershipType === 'weekday' ? (
          <label>
            Membership day
            <select name="membershipDay" value={form.membershipDay} onChange={handleChange}>
              {WEEKDAY_OPTIONS.map((day) => (
                <option key={day} value={day}>
                  {formatWeekday(day)}
                </option>
              ))}
            </select>
          </label>
        ) : form.membershipType === 'weekly' ? (
          <div className="member-type-note">
            <p>
              <strong>Weekly Member:</strong> this member can come on any day of the week. If they miss two full weeks
              in a row, their membership becomes invalid.
            </p>
          </div>
        ) : (
          <div className="member-type-note premium-note">
            <p>
              <strong>Premium Member:</strong> this member can come any day and will not lose membership or discount
              because of a two-week timeout.
            </p>
          </div>
        )}

        {message ? <p className={message.type === 'error' ? 'form-error' : 'success-message'}>{message.text}</p> : null}

        <button type="submit" className="primary-button" disabled={loading}>
          {loading ? 'Creating member...' : 'Create member'}
        </button>
      </form>

      <section className="panel-card qr-panel">
        {createdMember ? (
          <>
            <p className="eyebrow">Generated QR</p>
            <h2>{createdMember.fullName}</h2>
            <img className="qr-image" src={getQrImageUrl(createdMember.qrToken)} alt={`QR for ${createdMember.fullName}`} />
            <div className="qr-meta">
              <p>
                <strong>Membership:</strong> {formatMembershipLabel(createdMember)}
              </p>
              <p>
                <strong>Serial:</strong> {createdMember.serialNumber}
              </p>
              <p>
                <strong>Status:</strong> {createdMember.status}
              </p>
            </div>
            <div className="action-row">
              <a className="secondary-button" href={getQrImageUrl(createdMember.qrToken)} target="_blank" rel="noreferrer">
                Open QR
              </a>
              <button type="button" className="primary-button" onClick={() => downloadStyledQr(createdMember)}>
                Download Styled QR
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="eyebrow">Generated QR</p>
            <h2>Waiting for new member</h2>
            <p>Create a member on the left and the fresh QR pass will appear here instantly.</p>
          </>
        )}
      </section>
    </main>
  )
}

function MembersPage({ members, onRenew, onDelete, actionBusy, loading }) {
  const [filter, setFilter] = useState('all')
  const filteredMembers = getFilteredMembers(members, filter)

  return (
    <main className="page-stack">
      <section className="panel-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Members</p>
            <h2>All members and statuses</h2>
          </div>
          <p className="muted-copy">{filteredMembers.length} shown</p>
        </div>

        <div className="filter-bar">
          <button
            type="button"
            className={`filter-chip ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Members
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'active' ? 'active' : ''}`}
            onClick={() => setFilter('active')}
          >
            Active Members
          </button>
          <button
            type="button"
            className={`filter-chip ${filter === 'missed-one-week' ? 'active' : ''}`}
            onClick={() => setFilter('missed-one-week')}
          >
            Missed 1 Week
          </button>
        </div>

        {loading ? <p className="loading-note">Refreshing members...</p> : null}

        <div className="member-grid">
          {filteredMembers.map((member) => (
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
                  <dt>Membership</dt>
                  <dd>{formatMembershipLabel(member)}</dd>
                </div>
                <div>
                  <dt>Serial</dt>
                  <dd>{member.serialNumber}</dd>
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
                <button type="button" className="text-link text-button" onClick={() => downloadStyledQr(member)}>
                  Download QR
                </button>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={actionBusy === member.id}
                    onClick={() => onRenew(member.id)}
                  >
                    {actionBusy === member.id ? 'Updating...' : 'Renew Status'}
                  </button>
                  <button
                    type="button"
                    className="danger-button"
                    disabled={actionBusy === member.id}
                    onClick={() => onDelete(member.id)}
                  >
                    Delete Member
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {!loading && filteredMembers.length === 0 ? <p className="loading-note">No members match this filter.</p> : null}
      </section>
    </main>
  )
}

function ScanStatusGraphic({ state }) {
  return (
    <div className={`scan-status-graphic ${state}`}>
      <svg viewBox="0 0 160 160" className="status-icon" aria-hidden="true">
        <circle cx="80" cy="80" r="62" className="status-circle" />
        {state === 'success' ? <path d="M50 82 L70 102 L112 58" className="status-path" /> : null}
        {state === 'invalid' ? (
          <>
            <path d="M54 54 L106 106" className="status-path" />
            <path d="M106 54 L54 106" className="status-path" />
          </>
        ) : null}
      </svg>
    </div>
  )
}

function ScannerPanel({ onVerify, result, verifying, onBack, resetKey }) {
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
  }, [resetKey])

  async function handleManualSubmit(event) {
    event.preventDefault()

    if (!manualToken.trim()) {
      return
    }

    await onVerifyRef.current(manualToken.trim())
  }

  return (
    <>
      <main className="scanner-layout">
        <article className="panel-card scanner-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Entrance Scanner</p>
              <h2>Scan member QR</h2>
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

        <article className="panel-card result-panel idle">
          <p className="eyebrow">Verification Result</p>
          <h2>Waiting for scan</h2>
          <p>Scan a member QR code to show a large pass or fail result with the last visited date.</p>
        </article>
      </main>

      {result ? (
        <div className={`scan-result-overlay ${result.state}`}>
          <div className={`scan-result-screen ${result.state}`}>
            <button type="button" className="back-button" onClick={onBack}>
              Back to Scanner
            </button>
            <ScanStatusGraphic state={result.state} />
            <p className="eyebrow">Verification Result</p>
            <h2>{result.title}</h2>
            <p className="result-message">{result.message}</p>
            {result.member ? (
              <div className="result-meta">
                <p>
                  <strong>Member:</strong> {result.member.fullName}
                </p>
                <p>
                  <strong>Membership:</strong> {formatMembershipLabel(result.member)}
                </p>
                <p>
                  <strong>Last visited:</strong> {formatDateTime(result.member.lastVisitedAt)}
                </p>
                <p>
                  <strong>Missed streak:</strong> {result.member.missedWeekStreak}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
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
  const [actionBusyId, setActionBusyId] = useState('')
  const [activeView, setActiveView] = useState(normalizeHash())
  const [scanResult, setScanResult] = useState(null)
  const [scannerResetKey, setScannerResetKey] = useState(0)
  const [verifyLoading, setVerifyLoading] = useState(false)
  const [createMessage, setCreateMessage] = useState(null)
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
        const response = await runWithWakeOverlay(
          () =>
            apiFetch('/api/auth/me', {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }),
          'Waking Strikz Club backend...',
        )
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
    setScanResult(null)
    setCreateMessage(null)
  }

  async function handleCreateMember(payload) {
    setCreateLoading(true)
    setCreateMessage(null)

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

      setCreateMessage({
        type: 'success',
        text: response.message,
      })
      await loadMembers()
      return response.member
    } catch (error) {
      setCreateMessage({
        type: 'error',
        text: error.message,
      })
      return null
    } finally {
      setCreateLoading(false)
    }
  }

  async function handleRenewMember(memberId) {
    setActionBusyId(memberId)

    try {
      await runWithWakeOverlay(
        () =>
          apiFetch(`/api/members/${memberId}/renew`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        'Renewing member status on Render...',
      )
      await loadMembers()
    } finally {
      setActionBusyId('')
    }
  }

  async function handleDeleteMember(memberId) {
    const confirmed = window.confirm('Delete this member and all attendance records?')

    if (!confirmed) {
      return
    }

    setActionBusyId(memberId)

    try {
      await runWithWakeOverlay(
        () =>
          apiFetch(`/api/members/${memberId}`, {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }),
        'Deleting member on Render...',
      )
      await loadMembers()
    } finally {
      setActionBusyId('')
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
        title: response.isValid ? 'Member validated' : 'Member rejected',
        message: response.message,
        member: response.member || null,
      })

      if (response.member) {
        await loadMembers()
      }
    } catch (error) {
      setScanResult({
        state: 'invalid',
        title: 'Verification failed',
        message: error.message,
        member: null,
      })
    } finally {
      setVerifyLoading(false)
    }
  }

  function handleScanResultBack() {
    setScanResult(null)
    setScannerResetKey((current) => current + 1)
  }

  if (!token || !admin) {
    return (
      <>
        <WakeOverlay wakeState={wakeState} />
        <LoginScreen onLogin={handleLogin} errorMessage={authError} loading={authLoading} />
      </>
    )
  }

  return (
    <>
      <WakeOverlay wakeState={wakeState} />
      <div className="app-shell">
        <TopNavigation activeView={activeView} onLogout={handleLogout} />

        {activeView === 'members' ? (
          <MembersPage
            members={members}
            onRenew={handleRenewMember}
            onDelete={handleDeleteMember}
            actionBusy={actionBusyId}
            loading={membersLoading}
          />
        ) : null}

        {activeView === 'create' ? (
          <CreateMemberPage onCreate={handleCreateMember} loading={createLoading} message={createMessage} />
        ) : null}

        {activeView === 'scanner' ? (
          <ScannerPanel
            onVerify={handleVerify}
            result={scanResult}
            verifying={verifyLoading}
            onBack={handleScanResultBack}
            resetKey={scannerResetKey}
          />
        ) : null}

        {activeView === 'dashboard' ? <DashboardHome members={members} /> : null}
      </div>
    </>
  )
}

export default App

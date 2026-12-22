import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import {
  Snowflake,
  Smartphone,
  Star,
  Wifi,
  RotateCw,
  Check,
  ChevronDown,
  Gift,
  LoaderCircle,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import './App.css'

type Prize = { id: string; name: string; quantity: number; remaining: number; enabled: boolean; value?: number }
type SpinResult = {
  outcome: 'win' | 'lose'
  prizeName?: string
  prizeId?: string
  winningCode?: string
  createdAt?: string
}
type ContestStatus = {
  name: string
  status: 'draft' | 'open' | 'paused' | 'closed'
  message: string
  closureReason?: string
  startDate?: string | null
  endDate?: string | null
  whatsappClaimNumber?: string | null
  prizes: Prize[]
  remainingPrizes: number
}

const initialContest: ContestStatus = {
  name: 'Christmas Spin & Win 2026',
  status: 'draft',
  message: '',
  prizes: [],
  remainingPrizes: 0,
}
let participantSessionRequest: Promise<void> | null = null

function establishParticipantSession(): Promise<void> {
  if (!participantSessionRequest) {
    participantSessionRequest = (async () => {
      const participantId = localStorage.getItem('xmas-participant-id')
      const response = await fetch('/api/participant/session', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ participantId }),
      })
      if (!response.ok) throw new Error('Participant session could not be started')
      const session = (await response.json()) as { data: { participantId: string } }
      localStorage.setItem('xmas-participant-id', session.data.participantId)
    })().catch((error: unknown) => {
      participantSessionRequest = null
      throw error
    })
  }
  return participantSessionRequest
}

const slots = [
  { id: 'reload-100', icon: Smartphone, fallback: 'Christmas\nCheer' },
  { id: '', icon: Snowflake, fallback: 'Merry\nChristmas' },
  { id: 'reload-159', icon: Wifi, fallback: 'Winter\nMagic' },
  { id: '', icon: Gift, fallback: 'Christmas\nSurprise' },
  { id: 'chatgpt-business', icon: Sparkles, fallback: 'Holiday\nMagic' },
  { id: '', icon: Star, fallback: 'Better luck\nnext time' },
]

function shortName(name: string) {
  return (
    (
      {
        'LKR 100 Normal Reload': 'Rs. 100\nReload',
        'LKR 159 Data Reload': 'Rs. 159\nData',
        'ChatGPT Business Access': 'ChatGPT\nBusiness',
      } as Record<string, string>
    )[name] ??
    (name.length <= 11
      ? name
      : name.slice(0, 11) + '\n' + (name.length > 22 ? name.slice(11, 20) + '…' : name.slice(11)))
  )
}

function Wheel({
  spinning,
  result,
  reducedMotion,
  prizes,
  onLanded,
}: {
  spinning: boolean
  result: SpinResult | null
  reducedMotion: boolean
  prizes: Prize[]
  onLanded: () => void
}) {
  const target = result?.outcome === 'win' ? slots.findIndex((slot) => slot.id === result.prizeId) : 5
  const rotation = 360 * 6 - Math.max(0, target) * 60
  return (
    <div className="wheel-frame">
      <div className="pointer" aria-hidden="true">
        <span />
      </div>
      {Array.from({ length: 36 }, (_, i) => (
        <i
          key={i}
          className="bulb"
          style={{ transform: 'rotate(' + i * 10 + 'deg)', animationDelay: -i * 0.2 + 's' }}
        />
      ))}
      <motion.div
        className="wheel"
        animate={{ rotate: result ? rotation : spinning && !reducedMotion ? 360 : 0 }}
        onAnimationComplete={() => {
          if (result && spinning) onLanded()
        }}
        transition={
          reducedMotion || !spinning
            ? { duration: 0 }
            : result
              ? { duration: 4.5, ease: [0.16, 0.65, 0.22, 1] }
              : { duration: 1.2, ease: 'linear', repeat: Infinity }
        }
      >
        <svg viewBox="0 0 360 360" role="img" aria-label="Prize wheel">
          <defs>
            {['#0265FF', '#FF6B18'].map((color, i) => (
              <radialGradient
                key={color}
                id={'slice' + i}
                gradientUnits="userSpaceOnUse"
                cx="180"
                cy="180"
                r="180"
              >
                <stop stopColor={i ? '#dc4808' : '#0336aa'} />
                <stop offset=".62" stopColor={color} />
                <stop offset=".91" stopColor={i ? '#ff9039' : '#0876ff'} />
                <stop offset="1" stopColor={i ? '#db5005' : '#0044c0'} />
              </radialGradient>
            ))}
          </defs>
          {slots.map(({ id, icon: Icon, fallback }, i) => {
            const prize = prizes.find((p) => p.id === id && p.enabled && p.remaining > 0)
            const name = result?.outcome === 'win' && i === Math.max(0, target) ? result.prizeName : prize?.name
            const label = name ? shortName(name) : fallback
            const position = (i - (result ? Math.max(0, target) : 0) + slots.length) % slots.length
            const ink = i % 2 ? '#261504' : '#fff'
            return (
              <g key={i} transform={`rotate(${i * 60} 180 180)`}>
                <title>{name || fallback}</title>
                <path
                  d="M180 180L90 24.115A180 180 0 0 1 270 24.115Z"
                  fill={`url(#slice${i % 2})`}
                  stroke="#F5D78E"
                  strokeWidth="1.5"
                />
                <g transform={position >= 2 && position <= 4 ? 'rotate(180 180 55)' : undefined}>
                  <Icon x={168} y={22} size={24} color={ink} strokeWidth={2.2} />
                  <text x="180" y="66" fontSize="16" fill={ink} fontWeight="800" textAnchor="middle">
                    {label.split('\n').map((line, j) => (
                      <tspan
                        key={j}
                        x="180"
                        dy={j ? 18 : 0}
                        textLength={line.length >= 10 ? 96 : undefined}
                        lengthAdjust="spacingAndGlyphs"
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              </g>
            )
          })}
        </svg>
      </motion.div>
      <div className="hub">
        <img src="/olinethra.png" alt="Olinethra" />
      </div>
    </div>
  )
}

function App() {
  const reduceMotion = useReducedMotion()
  const [contest, setContest] = useState(initialContest)
  const [result, setResult] = useState<SpinResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [spinning, setSpinning] = useState(false)
  const [error, setError] = useState('')
  const [soundOn, setSoundOn] = useState(false)
  const [showRules, setShowRules] = useState(false)
  const [resultOpen, setResultOpen] = useState(false)
  const [clock, setClock] = useState(0)

  const [copyStatus, setCopyStatus] = useState('Copy')
  const celebration = useRef<HTMLCanvasElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (resultOpen) el?.showModal()
    return () => el?.close()
  }, [resultOpen])

  const refresh = useCallback(async (restore = true) => {
    try {
      const status = await fetch('/api/contest/status', { credentials: 'include' })
      if (!status.ok) throw new Error()
      setContest(((await status.json()) as { data: ContestStatus }).data)
      if (!restore) return
      await establishParticipantSession()
      const saved = await fetch('/api/spin/result', { credentials: 'include' })
      if (!saved.ok) throw new Error()
      setError('')
      const body = (await saved.json()) as { data: SpinResult | null }
      if (body.data) {
        setResult(body.data)
        setResultOpen(true)
      }
    } catch {
      if (restore) setError('We could not reach the game server. Please check your connection and try again.')
    } finally {
      if (restore) setLoading(false)
    }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])
  useEffect(() => {
    if (!contest.endDate && !contest.startDate) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [contest.endDate, contest.startDate])
  useEffect(() => {
    if (!contest.endDate && !contest.startDate) return
    if (spinning) return
    const timer = window.setInterval(() => {
      void refresh(false)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [contest.endDate, contest.startDate, refresh, spinning])
  useEffect(() => {
    if (result?.outcome !== 'win' || !resultOpen || !celebration.current || reduceMotion) return
    const burst = confetti.create(celebration.current, { resize: true })
    void burst({
      particleCount: 110,
      spread: 72,
      origin: { y: 0.65 },
      colors: ['#0265FF', '#FF6B18', '#00D2FF', '#F5D78E'],
      disableForReducedMotion: true,
    })
    return () => burst.reset()
  }, [result, resultOpen, reduceMotion])

  const spin = async () => {
    if (spinning || result || contest.status !== 'open') return
    setError('')
    setSpinning(true)
    if (soundOn) {
      try {
        const audio = new AudioContext(),
          oscillator = audio.createOscillator(),
          gain = audio.createGain()
        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(660, audio.currentTime)
        oscillator.frequency.exponentialRampToValueAtTime(330, audio.currentTime + 0.34)
        gain.gain.setValueAtTime(0.06, audio.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.36)
        oscillator.connect(gain)
        gain.connect(audio.destination)
        oscillator.start()
        oscillator.stop(audio.currentTime + 0.37)
        oscillator.onended = () => void audio.close()
      } catch {
        /* Audio is optional; the game remains available without it. */
      }
    }
    try {
      const response = await fetch('/api/spin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      const body = (await response.json()) as { data?: SpinResult; error?: { message?: string } }
      if (!response.ok || !body.data)
        throw new Error(body.error?.message ?? 'Your spin could not be completed. Please try again.')
      setResult(body.data)
    } catch (cause) {
      const message =
        cause instanceof Error && !(cause instanceof TypeError)
          ? cause.message
          : 'Connection interrupted. Check your connection and try again.'
      try {
        const recovery = await fetch('/api/spin/result', { credentials: 'include' })
        if (recovery.ok) {
          const body = (await recovery.json()) as { data: SpinResult | null }
          if (body.data) {
            setError('')
            setResult(body.data)
            return
          }
        }
      } catch {
        /* Recover the committed result on a later visit if the connection is unavailable. */
      }
      setSpinning(false)
      setError(message)
    }
  }
  const copyCode = async () => {
    if (result?.winningCode)
      try {
        await navigator.clipboard.writeText(result.winningCode)
        setCopyStatus('Copied!')
      } catch {
        setCopyStatus('Select the code to copy it')
      }
  }
  const whatsappNumber = contest.whatsappClaimNumber ?? ''
  const whatsappHref =
    result?.winningCode && whatsappNumber
      ? `https://wa.me/${encodeURIComponent(whatsappNumber.replace(/^\+/, ''))}?text=${encodeURIComponent(`Hi! I won ${result.prizeName} in Christmas Spin & Win 2026. My winning code is ${result.winningCode}.`)}`
      : '#'
  const countdown = contest.endDate && clock ? Math.max(0, new Date(contest.endDate).getTime() - clock) : 0
  const countdownText = `${Math.floor(countdown / 86_400_000)}d ${Math.floor(countdown / 3_600_000) % 24}h ${Math.floor(countdown / 60_000) % 60}m`
  const isClosed = contest.status !== 'open'
  const closureMessage =
    contest.status === 'closed' && contest.closureReason === 'prizes_exhausted'
      ? 'All prizes have been won!'
      : contest.closureReason === 'deadline'
        ? 'The Christmas giveaway has now ended.'
        : contest.closureReason === 'manual'
          ? 'The giveaway has been closed by the host. Thank you for joining!'
          : contest.status === 'paused'
            ? 'Our Christmas giveaway is taking a little break. Check back soon!'
            : contest.status === 'closed'
              ? 'Thank you for joining the Christmas giveaway!'
              : contest.startDate && new Date(contest.startDate).getTime() > clock
                ? 'The Christmas giveaway opens soon. Come back at the start time!'
                : 'The Christmas giveaway is not open just yet.'

  return (
    <main className="christmas-page">
      <div className="snow-layer" aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 37 + 3) % 100}%`,
              animationDelay: `${(i % 9) * -1.7}s`,
              animationDuration: `${9 + (i % 8)}s`,
              opacity: 0.28 + (i % 5) * 0.12,
            }}
          />
        ))}
      </div>
      <header className="topbar">
        <a className="brand" href="#home">
          <img src="/olinethra.png" alt="" />
          Olinethra
        </a>
        <nav>
          <a href="#prizes">
            <Gift size={17} />
            Prizes
          </a>
          <button
            onClick={() => {
              setShowRules(true)
              document.querySelector('footer')?.scrollIntoView()
            }}
          >
            How it works
          </button>
          <button
            className="sound-toggle"
            onClick={() => setSoundOn(!soundOn)}
            aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
          >
            {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
          </button>
        </nav>
      </header>
      <div className="winter">
        <div className="ornaments" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i}>{i === 1 || i === 3 ? '✦' : <Snowflake />}</span>
          ))}
        </div>
        <section className="hero" id="home">
          <div className="hero-copy">
            <div className="eyebrow">
              <Snowflake size={17} /> Christmas Special 2026
            </div>
            <h1>
              Christmas <em>Spin &amp; Win</em>
            </h1>
            <p className="intro">Unwrap Your Christmas Surprise.</p>
          </div>
          <Wheel
            spinning={spinning}
            result={result}
            reducedMotion={Boolean(reduceMotion)}
            prizes={contest.prizes}
            onLanded={() => {
              setSpinning(false)
              setResultOpen(true)
              void refresh(false)
            }}
          />
          <div className="game-card">
            {error && (
              <div className="error-message" role="alert">
                {error}{' '}
                <button
                  onClick={() => {
                    setLoading(true)
                    void refresh()
                  }}
                >
                  Retry
                </button>
              </div>
            )}
            {isClosed && !result && !loading && !error ? (
              <div className="closed-note" role="status">
                <h2>
                  {contest.status === 'closed'
                    ? "That's a Christmas Wrap!"
                    : contest.status === 'paused'
                      ? 'Contest paused'
                      : 'Opening soon'}
                </h2>
                <p>{closureMessage}</p>
              </div>
            ) : (
              <>
                <button
                  className="spin-button"
                  aria-live="polite"
                  onClick={() => void spin()}
                  disabled={spinning || Boolean(result) || isClosed || loading || !!error}
                >
                  {spinning ? (
                    <>
                      <LoaderCircle className="spin-icon" /> Spinning…
                    </>
                  ) : result ? (
                    <>
                      <Check /> You've had your spin
                    </>
                  ) : loading ? (
                    <>
                      <LoaderCircle className="spin-icon" /> Loading…
                    </>
                  ) : (
                    <>
                      <RotateCw /> Spin Your Luck
                    </>
                  )}
                </button>
                {result && !spinning ? (
                  <button className="reopen" onClick={() => setResultOpen(true)}>
                    View your result →
                  </button>
                ) : (
                  !loading &&
                  !error && (
                    <div className="remaining">
                      <Gift size={18} />
                      <b>{contest.remainingPrizes}</b> {contest.remainingPrizes === 1 ? 'prize' : 'prizes'}{' '}
                      remaining
                    </div>
                  )
                )}
                {!isClosed && contest.endDate && clock > 0 && (
                  <p className="countdown">
                    Ends in <b>{countdownText}</b>
                  </p>
                )}
              </>
            )}
          </div>
        </section>
      </div>
      <section className="prizes-section" id="prizes" aria-labelledby="prizes-title">
        <h2 id="prizes-title">Prizes to Win</h2>
        <div className="prize-grid">
          {!loading &&
            contest.prizes.map((prize) => {
              const Icon = prize.id === 'reload-100' ? Smartphone : prize.id === 'reload-159' ? Wifi : Sparkles
              return (
                <article className={'prize-tile ' + prize.id} key={prize.id}>
                  <div className="prize-icon">
                    <Icon size={30} />
                  </div>
                  <div>
                    <b>{prize.name.replace(' Normal', '')}</b>
                    <span>
                      {!prize.enabled
                        ? 'Unavailable'
                        : prize.remaining
                          ? prize.remaining + ' remaining'
                          : 'All claimed'}
                    </span>
                  </div>
                </article>
              )
            })}
        </div>
        <p className="probability-note">
          Wheel segments are illustrative. The server determines each result and prize availability.
        </p>
      </section>
      <section className="closing-banner">
        <Snowflake />
        <h2>Merry Christmas!</h2>
        <p>{contest.message}</p>
      </section>
      <footer>
        <a className="brand" href="#home">
          <img src="/olinethra.png" alt="" />
          Olinethra
        </a>
        <button className="rules-toggle" onClick={() => setShowRules(!showRules)} aria-expanded={showRules}>
          How it works <ChevronDown size={15} className={showRules ? 'chevron-open' : ''} />
        </button>
        <span>© 2026 Olinethra</span>
      </footer>
      <AnimatePresence>
        {showRules && (
          <motion.div
            className="rules-panel"
            onAnimationComplete={() => {
              if (showRules) document.querySelector('footer')?.scrollIntoView()
            }}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div>
              <h3>A few things to know</h3>
              <ul>
                <li>No sign-up, name, or phone number needed to spin.</li>
                <li>One spin per recognized browser. Return here to see your result.</li>
                <li>
                  Tap Spin Your Luck and wait for the wheel to stop. If you win, send your code to the organizer
                  via WhatsApp.
                </li>
                <li>Winning codes are verified by the organizer before gifts are delivered.</li>
                <li>Wheel visuals are illustrative; all outcomes and prize stock are controlled by the server.</li>
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {resultOpen && result && (
          <motion.dialog
            ref={dialog}
            aria-labelledby="result-title"
            onCancel={() => setResultOpen(false)}
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setResultOpen(false)}
          >
            <canvas ref={celebration} className="celebration" aria-hidden="true" />
            <motion.section
              className="result-modal"
              initial={{ y: 22, scale: 0.96, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 12, scale: 0.98, opacity: 0 }}
              onClick={(event) => event.stopPropagation()}
            >
              <button className="modal-close" aria-label="Close result" onClick={() => setResultOpen(false)}>
                <X size={19} />
              </button>
              <div className="modal-sparkle">
                {result.outcome === 'win' ? <Gift size={32} /> : <Snowflake size={30} />}
              </div>
              <span className="modal-overline">
                {result.outcome === 'win' ? 'OLINETHRA · CHRISTMAS 2026' : 'OLINETHRA · CHRISTMAS 2026'}
              </span>
              <h2 id="result-title">{result.outcome === 'win' ? 'Congratulations!' : 'Better luck next time!'}</h2>
              <p className="modal-prize">
                {result.outcome === 'win' ? (
                  <>
                    You won <strong>{result.prizeName}</strong>
                  </>
                ) : (
                  'Thank you for joining the Christmas fun. Merry Christmas!'
                )}
              </p>
              {result.outcome === 'win' && (
                <>
                  <div className="winning-code">
                    <span>YOUR WINNING CODE</span>
                    <strong>{result.winningCode}</strong>
                    <button onClick={() => void copyCode()} aria-label="Copy winning code">
                      {copyStatus}
                    </button>
                  </div>
                  {whatsappNumber ? (
                    <>
                      <p className="claim-instruction">Claim your Christmas gift via WhatsApp.</p>
                      <a className="whatsapp-button" href={whatsappHref} target="_blank" rel="noreferrer">
                        CLAIM VIA WHATSAPP <span>↗</span>
                      </a>
                    </>
                  ) : (
                    <p>Save this code and contact the organizer to claim your prize.</p>
                  )}
                </>
              )}
              <button className="modal-done" onClick={() => setResultOpen(false)}>
                {result.outcome === 'win' ? 'Done' : 'Merry Christmas'}
              </button>
            </motion.section>
          </motion.dialog>
        )}
      </AnimatePresence>
    </main>
  )
}

export default App

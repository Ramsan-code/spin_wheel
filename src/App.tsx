import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import confetti from 'canvas-confetti'
import { AudioLines, Check, ChevronDown, Gift, LoaderCircle, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import './App.css'

type Prize = { id: string; name: string; quantity: number; remaining: number; enabled: boolean; value?: number }
type SpinResult = { outcome: 'win' | 'lose'; prizeName?: string; prizeId?: string; winningCode?: string; createdAt?: string }
type ContestStatus = { name: string; status: 'draft' | 'open' | 'paused' | 'closed'; message: string; closureReason?: string; startDate?: string | null; endDate?: string | null; whatsappClaimNumber?: string | null; prizes: Prize[]; remainingPrizes: number }

const initialContest: ContestStatus = { name: 'Christmas Spin & Win 2026', status: 'draft', message: 'A little Christmas surprise for my WhatsApp friends. Spin your luck and win exciting gifts!', prizes: [
  { id: 'chatgpt-business', name: 'ChatGPT Business Access', quantity: 1, remaining: 1, enabled: false }, { id: 'reload-100', name: 'LKR 100 Normal Reload', quantity: 3, remaining: 3, enabled: true, value: 100 }, { id: 'reload-159', name: 'LKR 159 Data Reload', quantity: 2, remaining: 2, enabled: true, value: 159 },
], remainingPrizes: 5 }
const wheelColors = ['#b91c1c', '#14532d', '#a88136', '#052e16', '#8e2020', '#286443']
const wheelCopy = ['ChatGPT\nBusiness', 'Rs. 100\nReload', 'Merry\nChristmas', 'Rs. 159\nData', 'Better luck\nnext time', 'Christmas\nSurprise']
let participantSessionRequest: Promise<void> | null = null

function establishParticipantSession(): Promise<void> {
  if (!participantSessionRequest) {
    participantSessionRequest = (async () => {
      const participantId = localStorage.getItem('xmas-participant-id')
      const response = await fetch('/api/participant/session', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ participantId }) })
      if (!response.ok) throw new Error('Participant session could not be started')
      const session = await response.json() as { data: { participantId: string } }
      localStorage.setItem('xmas-participant-id', session.data.participantId)
    })().catch((error: unknown) => { participantSessionRequest = null; throw error })
  }
  return participantSessionRequest
}

function Wheel({ spinning, result, reducedMotion, prizes }: { spinning: boolean; result: SpinResult | null; reducedMotion: boolean; prizes: Prize[] }) {
  const wheelLabels = wheelCopy.map((copy, index) => {
    const prizeId = index === 0 ? 'chatgpt-business' : index === 1 ? 'reload-100' : index === 3 ? 'reload-159' : null
    const prize = prizes.find((item) => item.id === prizeId)
    if (!prizeId) return copy
    if (!prize?.enabled || prize.remaining <= 0) return 'Christmas\nCheer'
    return prize.name.replace('ChatGPT Business Access', 'ChatGPT\nBusiness').replace('LKR 100 Normal Reload', 'Rs. 100\nReload').replace('LKR 159 Data Reload', 'Rs. 159\nData')
  })
  const rotation = useMemo(() => {
    if (!result) return 0
    const target = result.outcome === 'win' ? result.prizeId === 'chatgpt-business' ? 0 : result.prizeId === 'reload-100' ? 1 : 3 : 4
    return 360 * 6 + (360 - (target * 60 + 30))
  }, [result])
  return <div className="wheel-frame" aria-label="Prize wheel"><div className="pointer" aria-hidden="true"><span /></div>
    <motion.div className="wheel" animate={{ rotate: spinning ? result ? rotation : 360 : result ? rotation : 0 }} transition={reducedMotion ? { duration: 0.1 } : spinning && !result ? { duration: 1.5, ease: 'linear', repeat: Infinity } : { duration: 4.5, ease: [0.12, 0.72, 0.16, 1] }}>
      <svg viewBox="0 0 360 360" role="img" aria-label="A festive wheel with prize and try-again segments"><circle cx="180" cy="180" r="177" fill="#f5d78e" />
        {[0, 1, 2, 3, 4, 5].map((i) => { const start = i * 60 - 90, end = start + 60; const point = (angle: number) => [180 + 174 * Math.cos(angle * Math.PI / 180), 180 + 174 * Math.sin(angle * Math.PI / 180)]; const [sx, sy] = point(start), [ex, ey] = point(end); return <g key={i}><path d={`M180 180 L${sx} ${sy} A174 174 0 0 1 ${ex} ${ey} Z`} fill={wheelColors[i]} stroke="#f5d78e" strokeWidth="3" /><text x="180" y="64" fill="#fffaf0" fontFamily="Inter, sans-serif" fontSize="12" fontWeight="800" textAnchor="middle" transform={`rotate(${i * 60 - 60} 180 180)`}>{wheelLabels[i].split('\n').map((line, idx) => <tspan key={line} x="180" dy={idx === 0 ? 0 : 14}>{line}</tspan>)}</text></g> })}
        <circle cx="180" cy="180" r="28" fill="#f5d78e" /><circle cx="180" cy="180" r="19" fill="#052e16" /><path d="M180 168l3.5 8.5 9.2.7-7 6 2.2 9-7.9-4.9-7.9 4.9 2.2-9-7-6 9.2-.7z" fill="#f5d78e" />
      </svg>
    </motion.div><div className="wheel-shadow" />
  </div>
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

  const refresh = useCallback(async () => {
    try {
      const status = await fetch('/api/contest/status', { credentials: 'include' })
      if (status.ok) setContest((await status.json() as { data: ContestStatus }).data)
      await establishParticipantSession()
      const saved = await fetch('/api/spin/result', { credentials: 'include' })
      if (saved.ok) { const body = await saved.json() as { data: SpinResult | null }; if (body.data) { setResult(body.data); setResultOpen(true) } }
    } catch { setError('We could not reach the game server. Please check your connection and try again.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh() }, 0)
    return () => window.clearTimeout(timer)
  }, [refresh])
  useEffect(() => {
    if (!contest.endDate && !contest.startDate) return
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [contest.endDate, contest.startDate])
  useEffect(() => {
    if (!contest.endDate && !contest.startDate) return
    const timer = window.setInterval(() => { void refresh() }, 30_000)
    return () => window.clearInterval(timer)
  }, [contest.endDate, contest.startDate, refresh])
  useEffect(() => { if (result?.outcome === 'win' && resultOpen) confetti({ particleCount: 110, spread: 72, origin: { y: 0.65 }, colors: ['#f5d78e', '#b91c1c', '#14532d', '#ffffff'], disableForReducedMotion: true }) }, [result, resultOpen])

  const spin = async () => {
    if (spinning || result || contest.status !== 'open') return
    setError(''); setSpinning(true)
    if (soundOn) {
      try {
        const audio = new AudioContext(), oscillator = audio.createOscillator(), gain = audio.createGain()
        oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(660, audio.currentTime); oscillator.frequency.exponentialRampToValueAtTime(330, audio.currentTime + 0.34)
        gain.gain.setValueAtTime(0.06, audio.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.36)
        oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + 0.37); oscillator.onended = () => void audio.close()
      } catch { /* Audio is optional; the game remains available without it. */ }
    }
    try {
      const response = await fetch('/api/spin', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const body = await response.json() as { data?: SpinResult; error?: { message?: string } }
      if (!response.ok || !body.data) throw new Error(body.error?.message ?? 'Your spin could not be completed. Please try again.')
      setResult(body.data)
      window.setTimeout(() => { setResultOpen(true); setSpinning(false); void refresh() }, reduceMotion ? 120 : 4600)
    } catch (cause) {
      setSpinning(false); setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.')
      try { const recovery = await fetch('/api/spin/result', { credentials: 'include' }); if (recovery.ok) { const body = await recovery.json() as { data: SpinResult | null }; if (body.data) { setError(''); setSpinning(true); setResult(body.data); window.setTimeout(() => { setResultOpen(true); setSpinning(false); void refresh() }, reduceMotion ? 120 : 4600) } } } catch { /* Recover the committed result on a later visit if the connection is unavailable. */ }
    }
  }
  const copyCode = async () => { if (result?.winningCode) await navigator.clipboard.writeText(result.winningCode) }
  const whatsappNumber = contest.whatsappClaimNumber ?? ''
  const whatsappHref = result?.winningCode && whatsappNumber ? `https://wa.me/${encodeURIComponent(whatsappNumber.replace(/^\+/, ''))}?text=${encodeURIComponent(`Hi! I won ${result.prizeName} in Christmas Spin & Win 2026. My winning code is ${result.winningCode}.`)}` : '#'
  const countdown = contest.endDate && clock ? Math.max(0, new Date(contest.endDate).getTime() - clock) : 0
  const countdownText = `${Math.floor(countdown / 86_400_000)}d ${Math.floor(countdown / 3_600_000) % 24}h ${Math.floor(countdown / 60_000) % 60}m`
  const isClosed = contest.status !== 'open'
  const closureMessage = contest.closureReason === 'prizes_exhausted' ? 'All our Christmas prizes have been won!' : contest.closureReason === 'deadline' ? 'The Christmas giveaway has now ended.' : contest.closureReason === 'manual' ? 'The giveaway has been closed by the host. Thank you for joining!' : contest.status === 'paused' ? 'Our Christmas giveaway is taking a little break. Check back soon!' : contest.startDate && new Date(contest.startDate).getTime() > clock ? 'The Christmas giveaway opens soon. Come back at the start time!' : 'The Christmas giveaway is not open just yet.'

  return <main className="christmas-page">
    <div className="snow-layer" aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 3) % 100}%`, animationDelay: `${(i % 9) * -1.7}s`, animationDuration: `${9 + (i % 8)}s`, opacity: 0.28 + (i % 5) * 0.12 }} />)}</div>
    <header className="topbar"><a className="brand" href="#home" aria-label="Christmas Spin and Win home"><span className="brand-mark"><Gift size={19} /></span><span>HOLIDAY<span className="brand-light">GIVEAWAY</span></span></a><div className="edition"><span className="status-dot" /> CHRISTMAS EDITION <b>2026</b></div><button className="sound-toggle" onClick={() => setSoundOn(!soundOn)} aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'} title={soundOn ? 'Sound on' : 'Sound off'}>{soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}</button></header>
    <section className="hero" id="home"><div className="hero-copy"><div className="eyebrow"><span /> A LITTLE MAGIC FOR THE SEASON <span /></div><h1>Spin the wheel.<br /><em>Unwrap your</em><br />Christmas surprise!</h1><p className="intro">{contest.message}</p><div className="host-note"><span className="host-avatar"><Sparkles size={16} /></span><span>Made with <b>Christmas cheer</b><br /><small>Especially for my WhatsApp friends</small></span></div><div className="hero-decor star-one">✦</div><div className="hero-decor star-two">✧</div></div>
      <div className="game-card"><div className="card-lights" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <i key={i} />)}</div><div className="game-heading"><div><span className="mini-label">YOUR CHRISTMAS MOMENT</span><h2>Make a little wish</h2></div><div className="remaining"><b>{contest.remainingPrizes}</b><span>gifts left</span></div></div>{contest.endDate && clock > 0 && <p className="countdown">GIVEAWAY ENDS IN <b>{countdownText}</b></p>}<Wheel spinning={spinning} result={result} reducedMotion={Boolean(reduceMotion)} prizes={contest.prizes} /><p className="wheel-caption"><Sparkles size={13} /> Every spin is a little holiday magic</p>
        <button className="spin-button" onClick={() => void spin()} disabled={spinning || Boolean(result) || contest.status !== 'open' || loading}>{spinning ? <><LoaderCircle className="spin-icon" size={19} /> YOUR WHEEL IS SPINNING...</> : result ? <><Check size={18} /> YOU'VE HAD YOUR SPIN</> : loading ? <><LoaderCircle className="spin-icon" size={19} /> GETTING THINGS READY...</> : <><Sparkles size={18} /> SPIN THE WHEEL <span>→</span></>}</button>
        {error && <p className="error-message" role="alert">{error}</p>}{isClosed && !result && <div className="closed-note"><b>{contest.status === 'closed' ? "That's a Christmas wrap!" : contest.status === 'paused' ? 'A little Christmas pause' : 'The magic is almost here'}</b><span>{closureMessage}</span></div>}<p className="one-spin"><span>✦</span> One spin per recognized browser <span>✦</span></p>
      </div>
    </section>
    <section className="prizes-section" aria-labelledby="prizes-title"><div className="section-title"><span>THE GIFT LIST</span><h2 id="prizes-title">A little something for you</h2><p>Here’s what could be waiting under the tree.</p></div><div className="prize-grid">{contest.prizes.filter((prize) => prize.enabled).map((prize, i) => <article className={`prize-tile prize-${i}`} key={prize.id}><div className="prize-icon">{prize.id === 'chatgpt-business' ? <Sparkles /> : <Gift />}</div><div className="prize-detail"><span>{prize.id === 'chatgpt-business' ? 'THE BIG SURPRISE' : 'A LITTLE TOP-UP'}</span><b>{prize.name.replace(' Normal', '').replace(' Data', '')}</b></div><span className="prize-count">{prize.remaining} left</span></article>)}</div><p className="probability-note">Wheel segments are illustrative. Prize outcomes and availability are determined by the server.</p></section>
    <section className="closing-banner"><span className="banner-star">✦</span><div><span>FROM OUR LITTLE CORNER OF THE WORLD</span><h2>Merry Christmas, with love.</h2><p>Wishing you a season full of warmth, wonder, and lovely surprises.</p></div><span className="banner-gift"><Gift size={40} strokeWidth={1.2} /></span></section>
    <footer><span>© 2026 Christmas Spin &amp; Win</span><button className="rules-toggle" onClick={() => setShowRules(!showRules)} aria-expanded={showRules}>How it works <ChevronDown size={15} className={showRules ? 'chevron-open' : ''} /></button><span>Made for the joy of giving <span className="footer-heart">♥</span></span></footer>
    <AnimatePresence>{showRules && <motion.div className="rules-panel" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}><div><h3>A few things to know</h3><ul><li>No sign-up, name, or phone number needed to spin.</li><li>One spin is saved for this browser. Using a different browser or device may allow another spin.</li><li>Winning codes are verified by the organizer before gifts are delivered.</li><li>Wheel visuals are illustrative; all outcomes and prize stock are controlled by the server.</li></ul></div></motion.div>}</AnimatePresence>
    <AnimatePresence>{resultOpen && result && <motion.div className="modal-backdrop" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setResultOpen(false)}><motion.section className="result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title" initial={{ y: 22, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 12, scale: 0.98, opacity: 0 }} onClick={(event) => event.stopPropagation()}><button className="modal-close" aria-label="Close result" onClick={() => setResultOpen(false)}><X size={19} /></button><div className="modal-sparkle">{result.outcome === 'win' ? <Gift size={32} /> : <AudioLines size={30} />}</div><span className="modal-overline">{result.outcome === 'win' ? 'A CHRISTMAS SURPRISE!' : 'THANK YOU FOR JOINING'}</span><h2 id="result-title">{result.outcome === 'win' ? 'Congratulations!' : 'Better luck next time!'}</h2><p className="modal-prize">{result.outcome === 'win' ? <>You won <strong>{result.prizeName}</strong></> : 'Thank you for joining the Christmas fun. Merry Christmas!'}</p>{result.outcome === 'win' && <><div className="winning-code"><span>YOUR WINNING CODE</span><strong>{result.winningCode}</strong><button onClick={() => void copyCode()} aria-label="Copy winning code"><Check size={15} /> Copy</button></div><p className="claim-instruction">Claim your Christmas gift via WhatsApp.</p><a className="whatsapp-button" href={whatsappHref} target="_blank" rel="noreferrer">CLAIM VIA WHATSAPP <span>↗</span></a></>}<button className="modal-done" onClick={() => setResultOpen(false)}>{result.outcome === 'win' ? 'Keep the Christmas magic' : 'Merry Christmas'}</button></motion.section></motion.div>}</AnimatePresence>
  </main>
}

export default App

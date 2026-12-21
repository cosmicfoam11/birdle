import { createFileRoute } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, BookOpen, Check, Feather, Leaf, Send, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { BirdMark, CoverArt, guide } from '@/components/birdle-art'
import { GameScreen } from '@/components/birdle-game'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { players } from '@/game/types'
import type { Move, Player, RoomView } from '@/game/types'
import '../birdle.css'

export const Route = createFileRoute('/')({ component: Home })

type TelegramApp = { ready?: () => void; expand?: () => void; initDataUnsafe?: { start_param?: string } }

function telegramApp() {
  return (window as Window & { Telegram?: { WebApp?: TelegramApp } }).Telegram?.WebApp
}

function normalizeCode(input: string) {
  return input.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 8)
}

async function gameRequest(options?: { code?: string; data?: unknown; signal?: AbortSignal }) {
  const query = options?.code ? `?room=${encodeURIComponent(options.code)}` : ''
  const response = await fetch(`/api/birdle${query}`, {
    method: options?.data ? 'POST' : 'GET',
    headers: options?.data ? { 'Content-Type': 'application/json' } : undefined,
    body: options?.data ? JSON.stringify(options.data) : undefined,
    signal: options?.signal,
    cache: 'no-store',
  })
  const result = await response.json().catch(() => null) as { room?: RoomView | null; error?: string } | null
  if (!response.ok || !result) throw new Error(result?.error || 'Couldn’t connect to Birdle. Try again in a moment.')
  return result.room ?? null
}

function Rules() {
  return (
    <Dialog>
      <DialogTrigger asChild><Button className="rules-button" variant="outline"><BookOpen aria-hidden="true" /> How to play</Button></DialogTrigger>
      <DialogContent className="bird-rules">
        <DialogHeader>
          <span className="eyebrow">THE BIRDLE RULEBOOK</span>
          <DialogTitle>How to play</DialogTitle>
          <DialogDescription>Dad and Karis play four rounds and earn points. The category changes each round. Highest score at the end of the game wins.</DialogDescription>
        </DialogHeader>
        <ol>
          <li><strong>Set three traps.</strong> Pick 3 five-letter dictionary words that fit the round’s category. Your opponent can’t see them.</li>
          <li><strong>Draft your tiles.</strong> You start with 10 tiles. Take turns choosing from the 10 shared tiles until each player has 15 tiles total. A blank can stand for any letter.</li>
          <li><strong>Build a word or pass.</strong> Play five tiles to make a word that matches the round category (or, make any valid word for less points). The 10 tiles you don’t use carry into the next round.</li>
          <li><strong>Score the round.</strong> If you pass or fall into the other player’s trap you earn 0 points. If the other player agrees that your word fits the category, you get 5 points. If the other player thinks your word doesn’t fit the category you get 3 points.</li>
          <li><strong>Watch for an advantage.</strong> If the category favors one player, the other gets five bonus tiles to use during that round, then chooses five tiles to discard when the round is over.</li>
        </ol>
      </DialogContent>
    </Dialog>
  )
}

function Home() {
  const [room, setRoom] = useState<RoomView | null>(null)
  const [player, setPlayer] = useState<Player | null>(null)
  const [intent, setIntent] = useState<'create' | 'join'>('create')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [syncError, setSyncError] = useState('')
  const activeCode = room?.code
  const finished = room?.phase === 'finished'

  useEffect(() => {
    const controller = new AbortController()
    const app = telegramApp()
    app?.ready?.()
    app?.expand?.()
    const url = new URL(window.location.href)
    const invite = normalizeCode(url.searchParams.get('room') ?? app?.initDataUnsafe?.start_param ?? '')
    if (invite) {
      setCode(invite)
      setIntent('join')
    }
    if (url.searchParams.get('lobby') === '1') {
      setLoading(false)
      return () => controller.abort()
    }
    gameRequest({ code: invite, signal: controller.signal })
      .then((found) => { if (found && !controller.signal.aborted) setRoom(found) })
      .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!activeCode || finished) return
    let running = false
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden || running) return
      running = true
      try {
        const updated = await gameRequest({ code: activeCode, signal: controller.signal })
        if (controller.signal.aborted) return
        if (!updated) throw new Error('This device can’t resume its seat. Try reopening Birdle in the original client.')
        setRoom((previous) => previous?.code === updated.code && updated.revision > previous.revision ? updated : previous)
        setSyncError('')
      } catch (reason) {
        if (!controller.signal.aborted) setSyncError(reason instanceof Error ? reason.message : 'Reconnecting to the room…')
      } finally {
        running = false
      }
    }
    const timer = window.setInterval(refresh, 3000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      controller.abort()
    }
  }, [activeCode, finished])

  async function chooseSeat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!player || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await gameRequest({ data: { action: intent, player, code } })
      if (!updated) throw new Error('Couldn’t open this room. Try again.')
      setRoom(updated)
      window.history.replaceState(window.history.state, '', `/?room=${updated.code}`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Couldn’t open this room. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function takeTurn(move: Move) {
    if (!room || busy) return
    setBusy(true)
    setError('')
    try {
      const updated = await gameRequest({ data: { action: 'move', code: room.code, round: room.round, move } })
      if (!updated) throw new Error('Couldn’t save the move. Try again.')
      setRoom((previous) => previous?.code === updated.code && updated.revision >= previous.revision ? updated : previous)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Couldn’t save the move. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function returnToLobby() {
    setRoom(null)
    setCode('')
    setPlayer(null)
    setError('')
    setSyncError('')
    setIntent('create')
    window.history.replaceState(window.history.state, '', '/?lobby=1')
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="birdle-app">
      <header className="bird-header">
        <div className="bird-width header-row">
          <button type="button" className="bird-brand" onClick={returnToLobby} disabled={loading || busy} aria-label="Birdle lobby"><span className="bird-logo"><BirdMark /></span><span>birdle<span className="brand-dot">.</span></span></button>
          <span className="telegram-label"><Send size={13} aria-hidden="true" /> TELEGRAM MINI APP</span>
          <Rules />
        </div>
      </header>

      <main className="bird-width bird-main">
        {room ? (
          <GameScreen key={room.code} room={room} busy={busy} error={error} syncError={syncError} onMove={takeTurn} onLobby={returnToLobby} />
        ) : (
          <>
            <section className="bird-hero" aria-labelledby="bird-title">
              <div className="hero-copy">
                <span className="eyebrow hero-eyebrow"><Leaf size={14} aria-hidden="true" /> THE WORD GAME FOR TWO</span>
                <h1 id="bird-title">Birdle<span>.</span></h1>
                <p className="hero-tagline">A little game of words.</p>
                <p className="hero-description">Draft letters, lay secret traps, and make one five-letter word count. Four rounds, just for Dad and Karis.</p>

                <form className="lobby-form" onSubmit={chooseSeat}>
                  <fieldset>
                    <legend className="eyebrow">{intent === 'join' ? 'JOIN A GAME AS' : 'WHO’S PLAYING?'}</legend>
                    <div className="seat-grid">
                      {players.map((name) => (
                        <label className={`seat-choice ${player === name ? 'chosen' : ''}`} key={name}>
                          <input type="radio" name="player" value={name} checked={player === name} onChange={() => setPlayer(name)} />
                          <span className={`seat-avatar ${name.toLowerCase()}`}>{name.charAt(0)}</span>
                          <span>{name}</span>
                          <span className="seat-indicator">{player === name && <Check size={12} aria-hidden="true" />}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {intent === 'join' && <label className="code-label"><span className="eyebrow">ROOM CODE</span><Input value={code} onChange={(event) => setCode(normalizeCode(event.target.value))} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="Enter the 8-character code" className="bird-input" /></label>}
                  {error && <p className="bird-error" role="alert">{error}</p>}
                  <div className="lobby-actions">
                    <Button type="submit" className="bird-button primary" disabled={loading || busy || !player || (intent === 'join' && code.length !== 8)}>
                      {busy ? 'Opening room…' : intent === 'join' ? 'Join room' : 'Start a game'} <ArrowRight aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="outline" className="bird-button secondary" disabled={busy} onClick={() => { setError(''); setIntent(intent === 'create' ? 'join' : 'create') }}>
                      {intent === 'create' ? <UsersRound aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}
                      {intent === 'create' ? 'Join a game' : 'Back'}
                    </Button>
                  </div>
                  {loading && <p className="form-note" role="status">Checking for an open game…</p>}
                </form>
              </div>
              <CoverArt />
            </section>

            <section className="quick-guide" aria-labelledby="quick-title">
              <div className="guide-heading"><Feather size={15} aria-hidden="true" /><h2 id="quick-title" className="eyebrow">THE GAME AT A GLANCE</h2></div>
              <ol>
                {guide.map(({ icon: Icon, title, text }, index) => (
                  <li key={title}><span className="guide-icon"><Icon size={19} aria-hidden="true" /></span><div><h3><small>0{index + 1}</small> {title}</h3><p>{text}</p></div></li>
                ))}
              </ol>
            </section>
          </>
        )}
      </main>
      <footer className="bird-width bird-footer"><span><Leaf size={13} aria-hidden="true" /> BIRDLE</span><span>Made for Dad &amp; Karis.</span></footer>
    </div>
  )
}

import { ArrowRight, Check, ChevronDown, Copy, Feather, FishingHook, Hourglass, Leaf, LockKeyhole, Sparkles, Trophy, UsersRound, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BirdMark } from '@/components/birdle-art'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { players } from '@/game/types'
import type { Move, Outcome, RoomView, RoundResult, Tile } from '@/game/types'

type GameProps = {
  room: RoomView
  busy: boolean
  error: string
  syncError: string
  onMove: (move: Move) => Promise<void>
  onLobby: () => void
}

type StageProps = Pick<GameProps, 'room' | 'busy' | 'onMove'>

const outcomeLabels: Record<Outcome, string> = {
  skipped: 'Passed', poisoned: 'Trap word', valid: 'Valid word', category: 'Category match',
}

const stages = [
  { phase: 'poison', name: 'Set traps' },
  { phase: 'draft', name: 'Draft' },
  { phase: 'play', name: 'Play' },
  { phase: 'review', name: 'Score' },
] as const

function Letter({ tile, selected, disabled, onClick }: { tile: Tile; selected?: boolean; disabled?: boolean; onClick?: () => void }) {
  const letter = tile.letter === '*' ? '★' : tile.letter
  const label = tile.letter === '*' ? 'Blank tile' : `${letter} tile`
  if (!onClick) return <span className="letter-tile" aria-label={label}>{letter}</span>
  return <button type="button" className={`letter-tile ${selected ? 'selected' : ''}`} disabled={disabled} aria-pressed={selected} aria-label={label} onClick={onClick}>{letter}</button>
}

function TileRow({ label, tiles, children }: { label: string; tiles: Tile[]; children?: ReactNode }) {
  return <section className="tile-group" aria-label={label}><div className="tile-group-label"><h3 className="eyebrow">{label}</h3><span>{tiles.length} {tiles.length === 1 ? 'tile' : 'tiles'}</span></div><div className="tile-row">{children ?? tiles.map((tile) => <Letter key={tile.id} tile={tile} />)}</div></section>
}

function Waiting({ title, children }: { title: string; children: ReactNode }) {
  return <div className="waiting-note" role="status"><Hourglass size={19} aria-hidden="true" /><div><strong>{title}</strong><p>{children}</p></div></div>
}

function Invite({ room }: { room: RoomView }) {
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [copyNote, setCopyNote] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(room.code)
      setCopied(true)
      setCopyNote('Room code copied.')
    } catch {
      input.current?.focus()
      input.current?.select()
      setCopyNote('Select and copy the room code manually.')
    }
  }

  return (
    <section className="game-card invite-card">
      <span className="invite-mark"><BirdMark /></span>
      <span className="eyebrow">PLAYING AS {room.me.toUpperCase()}</span>
      <h1>Save a seat for {room.opponent}.</h1>
      <p>Send this code to {room.opponent}. They can open Birdle from your Telegram bot and choose <strong>Join a game</strong>.</p>
      <div className="invite-code"><label htmlFor="invite-code" className="eyebrow">YOUR ROOM CODE</label><div><Input id="invite-code" ref={input} readOnly value={room.code} /><Button type="button" className="bird-button secondary" variant="outline" onClick={copy}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copied' : 'Copy code'}</Button></div></div>
      <p className="sr-only" role="status">{copyNote}</p>
      <Waiting title={`Waiting for ${room.opponent}`}>The first round starts when both seats are filled.</Waiting>
    </section>
  )
}

function PoisonStage({ room, busy, onMove }: StageProps) {
  const [words, setWords] = useState(['', '', ''])
  return (
    <>
      <div className="stage-heading"><span className="guide-icon"><FishingHook size={21} aria-hidden="true" /></span><div><h2>Set your trap words</h2><p>Pick three different five-letter words that fit the category. They stay secret from {room.opponent}.</p></div></div>
      {room.poison ? (
        <><div className="poison-receipt"><LockKeyhole size={16} aria-hidden="true" /> <span>{room.poison.join(' · ')}</span></div><Waiting title={`Waiting for ${room.opponent}`}>Your words are locked.</Waiting></>
      ) : (
        <form className="stage-form" onSubmit={(event) => { event.preventDefault(); void onMove({ type: 'poison', words }) }}>
          <div className="poison-fields">
            {words.map((word, index) => (
              <label key={index}><span className="eyebrow">TRAP {index + 1}</span><Input className="bird-input" value={word} onChange={(event) => setWords((previous) => previous.map((value, slot) => slot === index ? event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) : value))} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="5 letters" /></label>
            ))}
          </div>
          <div className="stage-actions"><Button className="bird-button primary" type="submit" disabled={busy || words.some((word) => word.length !== 5)}><LockKeyhole aria-hidden="true" /> Lock trap words</Button>{room.opponentPoisonReady && <span className="form-note">{room.opponent} is ready.</span>}</div>
        </form>
      )}
      <TileRow label="Shared board preview" tiles={room.board} />
      <TileRow label="Your hand" tiles={room.hand} />
    </>
  )
}

function DraftStage({ room, busy, onMove }: StageProps) {
  const myTurn = room.turn === room.me
  return (
    <>
      <div className="stage-heading"><span className="guide-icon"><UsersRound size={21} aria-hidden="true" /></span><div><h2>{myTurn ? 'Pick a tile' : `${room.opponent} is picking`}</h2><p>{myTurn ? 'Choose one letter from the shared board.' : 'You’ll get the next pick. Each player takes five tiles.'}</p></div></div>
      <TileRow label="Shared board" tiles={room.board}>
        {room.board.map((tile) => <Letter key={tile.id} tile={tile} disabled={busy || !myTurn} onClick={() => { void onMove({ type: 'draft', tile: tile.id }) }} />)}
      </TileRow>
      <TileRow label="Your hand" tiles={room.hand} />
    </>
  )
}

function HandStage({ room, busy, onMove }: StageProps) {
  const [ids, setIds] = useState<number[]>([])
  const [blanks, setBlanks] = useState<Record<number, string>>({})
  const [passing, setPassing] = useState(false)
  const discard = room.phase === 'discard'
  const picked = ids.flatMap((id) => room.hand.find((tile) => tile.id === id) ?? [])
  const word = picked.map((tile) => tile.letter === '*' ? blanks[tile.id] ?? '' : tile.letter).join('')

  function toggle(tile: Tile) {
    setIds((previous) => previous.includes(tile.id) ? previous.filter((id) => id !== tile.id) : previous.length < 5 ? [...previous, tile.id] : previous)
  }

  if (discard && room.bonus !== room.me) return <Waiting title={`Waiting for ${room.opponent}`}>They need to discard five tiles before the game continues.</Waiting>
  if (!discard && room.submission) return <Waiting title={`Waiting for ${room.opponent}`}>{room.submission.word ? `${room.submission.word} is locked in.` : 'Your pass is locked in.'}</Waiting>

  return (
    <>
      <div className="stage-heading"><span className="guide-icon"><Feather size={21} aria-hidden="true" /></span><div><h2>{discard ? 'Discard five tiles' : passing ? 'Choose five tiles to set aside' : 'Build your word'}</h2><p>{discard ? 'Pick any five tiles to remove after your bonus draw.' : passing ? 'Passing scores zero. Keep the other ten tiles for the next round.' : 'Tap five tiles in order. If you use a blank, enter the letter it stands for.'}</p></div></div>
      {!discard && !passing && room.poison && <p className="form-note"><LockKeyhole size={14} aria-hidden="true" /> Your traps: {room.poison.join(', ')}</p>}
      {!discard && !passing && <div className="word-slots" aria-label="Your five-letter word">
        {Array.from({ length: 5 }, (_, index) => {
          const tile = picked[index]
          return <div key={tile?.id ?? `empty-${index}`} className={`word-slot ${tile ? 'filled' : ''}`}>
            {tile?.letter === '*' ? <input value={blanks[tile.id] ?? ''} aria-label={`Blank tile, letter ${index + 1}`} onChange={(event) => setBlanks((previous) => ({ ...previous, [tile.id]: event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1) }))} size={1} placeholder="?" autoComplete="off" autoCapitalize="characters" spellCheck={false} /> : tile?.letter ?? <span aria-hidden="true">·</span>}
          </div>
        })}
      </div>}
      <TileRow label="Your hand" tiles={room.hand}>
        {room.hand.map((tile) => <Letter key={tile.id} tile={tile} selected={ids.includes(tile.id)} disabled={busy || (ids.length === 5 && !ids.includes(tile.id))} onClick={() => toggle(tile)} />)}
      </TileRow>
      <div className="stage-actions">
        <Button className="bird-button primary" type="button" disabled={busy || ids.length !== 5 || (!discard && !passing && word.length !== 5)} onClick={() => { void onMove(discard ? { type: 'discard', tiles: ids } : passing ? { type: 'pass', tiles: ids } : { type: 'play', tiles: ids, word }) }}>{discard ? 'Discard selected tiles' : passing ? 'Confirm pass' : 'Submit word'} <ArrowRight aria-hidden="true" /></Button>
        {!discard && <Button className="bird-button secondary" type="button" variant="outline" disabled={busy} onClick={() => setPassing(!passing)}>{passing ? 'Back to playing' : 'Pass instead'}</Button>}
        {(discard || passing) && <span className="form-note">{ids.length} / 5 selected</span>}
      </div>
    </>
  )
}

function ReviewStage({ room, busy, onMove }: StageProps) {
  const [fits, setFits] = useState<boolean | null>(null)
  if (!room.review) return <Waiting title={`Waiting for ${room.opponent}`}>You don’t have a word to review.</Waiting>
  if (room.voted) return <Waiting title={`Waiting for ${room.opponent}`}>Your category vote is locked.</Waiting>
  const { player, word } = room.review
  return (
    <>
      <div className="stage-heading"><span className="guide-icon"><Sparkles size={21} aria-hidden="true" /></span><div><h2>Does it fit?</h2><p>Vote on your opponent’s word. A yes vote earns them five points.</p></div></div>
      <form className="stage-form" onSubmit={(event) => { event.preventDefault(); if (fits !== null) void onMove({ type: 'vote', fits }) }}>
        <div className="vote-card"><div><div className="eyebrow">{player}</div><strong>{word}</strong></div><div className="vote-actions" role="group" aria-label={`Does ${word} fit the category?`}>
          <Button type="button" variant="outline" className="bird-button secondary" aria-pressed={fits === true} onClick={() => setFits(true)}><Check aria-hidden="true" /> Fits</Button>
          <Button type="button" variant="outline" className="bird-button secondary" aria-pressed={fits === false} onClick={() => setFits(false)}><X aria-hidden="true" /> No</Button>
        </div></div>
        <Button className="bird-button primary" type="submit" disabled={busy || fits === null}><LockKeyhole aria-hidden="true" /> Lock vote</Button>
      </form>
    </>
  )
}

function RoundPlays({ result }: { result: RoundResult }) {
  return <div className="round-plays">{players.map((player) => {
    const play = result.plays[player]
    return <div key={player}><div><span className="eyebrow">{player}</span><strong>{play.word ?? '—'}</strong><p>{outcomeLabels[play.outcome]}</p></div><span className={`play-points ${play.points === 5 ? 'full-points' : ''}`}>{play.points} pts</span></div>
  })}</div>
}

function ScorePanel({ room }: { room: RoomView }) {
  return (
    <aside className="game-card score-panel" aria-label="Scoreboard">
      <div className="stage-heading"><span className="guide-icon"><Trophy size={18} aria-hidden="true" /></span><h2>Scoreboard</h2></div>
      {players.map((player) => <div className="score-line" key={player}><span className={`seat-avatar ${player.toLowerCase()}`}>{player[0]}</span><strong>{player}{room.me === player && <small> YOU</small>}</strong><span>{room.scores[player]}</span></div>)}
      {room.history.length > 0 && <div className="score-history"><h3 className="eyebrow">ROUND HISTORY</h3>{room.history.map((result, index) => <details key={index}><summary><span>{index + 1}. {result.category.name}</span><ChevronDown size={15} aria-hidden="true" /></summary><RoundPlays result={result} /></details>)}</div>}
    </aside>
  )
}

export function GameScreen({ room, busy, error, syncError, onMove, onLobby }: GameProps) {
  const stageIndex = stages.findIndex(({ phase }) => phase === room.phase)
  const latest = room.history.at(-1)
  const winner = room.scores.Dad === room.scores.Karis ? null : room.scores.Dad > room.scores.Karis ? 'Dad' : 'Karis'
  const stageProps = { room, busy, onMove }

  if (!room.joined) return <div className="invite-wrap"><Invite room={room} />{syncError && <p role="status" className="bird-error">{syncError}</p>}</div>

  return (
    <div className="game-layout">
      <section className="round-banner" aria-labelledby="round-title">
        <div><span className="eyebrow"><Leaf size={14} aria-hidden="true" /> {room.phase === 'finished' ? 'FINISH LINE' : `ROUND ${room.round} OF 4`}</span><h1 id="round-title">{room.phase === 'finished' ? winner ? `${winner} wins Birdle!` : 'It’s a tie!' : room.category.name}</h1>{room.bonus && room.phase !== 'finished' && <p>{room.category.advantage} advantage · {room.bonus} gets five bonus tiles.</p>}</div>
        <div className="round-progress" aria-label={`${room.history.length} of 4 rounds scored`}>{[1, 2, 3, 4].map((round) => <span aria-hidden="true" key={round} className={room.history.length >= round ? 'done' : room.round === round ? 'current' : ''}>{round}</span>)}</div>
      </section>
      <div className="game-columns">
        <section className="game-card play-panel" aria-label="Game board" aria-busy={busy}>
          {room.phase !== 'finished' && <ol className="stage-list">{stages.map(({ phase, name }, index) => <li key={phase} aria-current={index === stageIndex ? 'step' : undefined}><span>{stageIndex === -1 || index < stageIndex ? <Check size={12} aria-hidden="true" /> : index + 1}</span>{name}</li>)}</ol>}
          {syncError && <p className="bird-error" role="status">{syncError}</p>}
          {error && <p className="bird-error" role="alert">{error}</p>}
          {room.phase === 'poison' && <PoisonStage key={room.round} {...stageProps} />}
          {room.phase === 'draft' && <DraftStage {...stageProps} />}
          {(room.phase === 'play' || room.phase === 'discard') && <HandStage key={`${room.round}:${room.phase}`} {...stageProps} />}
          {room.phase === 'review' && <ReviewStage key={room.round} {...stageProps} />}
          {latest && ['results', 'finished'].includes(room.phase) && <>
            <div className="stage-heading"><span className="guide-icon"><Trophy size={21} aria-hidden="true" /></span><div><h2>{room.phase === 'finished' ? 'Final round' : 'Round results'}</h2><p>{latest.category.name}</p></div></div>
            <RoundPlays result={latest} />
            <div className="stage-actions">{room.phase === 'results' ? <Button className="bird-button primary" disabled={busy} onClick={() => { void onMove({ type: 'next' }) }}>Next round <ArrowRight aria-hidden="true" /></Button> : <Button className="bird-button primary" onClick={onLobby}>New game <ArrowRight aria-hidden="true" /></Button>}</div>
          </>}
        </section>
        <ScorePanel room={room} />
      </div>
    </div>
  )
}

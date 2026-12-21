import '@tanstack/react-start/server-only'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../../db'
import { rooms } from '../../db/schema'
import { applyMove, createGame, finishReviewIfReady, GameError, startGame, viewGame } from './engine.server'
import { otherPlayer, players } from './types'
import type { Player } from './types'

type Room = typeof rooms.$inferSelect
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const roomCode = z.string().trim().toUpperCase().regex(/^[2-9A-HJ-NP-Z]{8}$/)
const playerName = z.enum(players)
const tile = z.number().int().min(0).max(99)
const fiveTiles = z.array(tile).length(5)
const move = z.discriminatedUnion('type', [
  z.object({ type: z.literal('poison'), words: z.array(z.string().max(24)).length(3) }),
  z.object({ type: z.literal('draft'), tile }),
  z.object({ type: z.literal('play'), tiles: fiveTiles, word: z.string().max(24) }),
  z.object({ type: z.literal('pass'), tiles: fiveTiles }),
  z.object({ type: z.literal('vote'), fits: z.boolean() }),
  z.object({ type: z.literal('discard'), tiles: fiveTiles }),
  z.object({ type: z.literal('next') }),
])
const requestData = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), player: playerName }),
  z.object({ action: z.literal('join'), code: roomCode, player: playerName }),
  z.object({ action: z.literal('move'), code: roomCode, round: z.number().int().min(1).max(4), move }),
])

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function cookies(request: Request) {
  return new Map((request.headers.get('cookie') ?? '').split(';').map((entry) => {
    const [key, value = ''] = entry.trim().split('=', 2)
    return [key, value] as const
  }))
}

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function seatKey(player: Player) {
  return player === 'Dad' ? 'dadKey' : 'karisKey'
}

function getPlayer(room: Room, request: Request): Player | undefined {
  const key = cookies(request).get(`birdle_${room.code}`)
  if (!key || !/^[a-zA-Z0-9_-]{43}$/.test(key)) return undefined
  const digest = hash(key)
  return players.find((player) => room[seatKey(player)] === digest)
}

function roomReply(room: Room, player: Player, request: Request, token?: string) {
  const response = reply({ room: viewGame(room.game, room.code, room.revision, player) })
  if (token) {
    const secure = new URL(request.url).protocol === 'https:'
    const options = `Path=/api/birdle; HttpOnly; Max-Age=2592000; ${secure ? 'Secure; SameSite=None; Partitioned' : 'SameSite=Lax'}`
    response.headers.append('Set-Cookie', `birdle_${room.code}=${token}; ${options}`)
    response.headers.append('Set-Cookie', `birdle_room=${room.code}; ${options}`)
  }
  return response
}

async function readRoom(code: string) {
  const [room] = await db.select().from(rooms).where(eq(rooms.code, code)).limit(1)
  if (room) finishReviewIfReady(room.game)
  return room
}

async function saveRoom(room: Room, seat?: { player: Player; token: string }) {
  const [updated] = await db.update(rooms).set({
    revision: room.revision + 1,
    game: room.game,
    ...(seat && { [seatKey(seat.player)]: hash(seat.token) }),
  }).where(and(eq(rooms.code, room.code), eq(rooms.revision, room.revision))).returning()
  return updated
}

async function handle(request: Request): Promise<Response> {
  const url = new URL(request.url)

  if (request.method === 'GET') {
    const code = roomCode.safeParse(url.searchParams.get('room') ?? cookies(request).get('birdle_room'))
    if (!code.success || !cookies(request).has(`birdle_${code.data}`)) return reply({ room: null })
    const room = await readRoom(code.data)
    const player = room && getPlayer(room, request)
    return player ? roomReply(room, player, request) : reply({ room: null })
  }

  const origin = request.headers.get('origin')
  if ((origin && origin !== url.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Open Birdle directly or through its Telegram bot.' }, 403)
  }
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return reply({ error: 'Birdle expects a JSON request.' }, 415)
  }
  if (Number(request.headers.get('content-length')) > 4096) return reply({ error: 'Request is too large.' }, 413)
  const body = await request.text()
  if (body.length > 4096) return reply({ error: 'Request is too large.' }, 413)
  let decoded: unknown
  try { decoded = JSON.parse(body) } catch { return reply({ error: 'Could not read this request.' }, 400) }
  const parsed = requestData.safeParse(decoded)
  if (!parsed.success) return reply({ error: 'Check the room code or your selections and try again.' }, 400)
  const input = parsed.data

  if (input.action === 'create') {
    const token = randomBytes(32).toString('base64url')
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('')
      const [room] = await db.insert(rooms).values({ code, [seatKey(input.player)]: hash(token), game: createGame() }).onConflictDoNothing().returning()
      if (room) return roomReply(room, input.player, request, token)
    }
    return reply({ error: 'Could not make a room. Try again.' }, 503)
  }

  for (let attempt = 0; attempt < 4; attempt++) {
    const room = await readRoom(input.code)
    if (!room) return reply({ error: 'That room wasn’t found. Check the code and try again.' }, 404)
    const player = getPlayer(room, request)
    if (input.action === 'join') {
      if (player === input.player) return roomReply(room, player, request)
      if (player) return reply({ error: `You’re already playing as ${player} in this room.` }, 409)
      if (room[seatKey(input.player)]) {
        const message = room.game.phase === 'lobby'
          ? `${input.player} is taken. Join as ${otherPlayer(input.player)} instead.`
          : 'Both seats are taken. Reopen the original Telegram app or browser to resume your seat.'
        return reply({ error: message }, 409)
      }
      const token = randomBytes(32).toString('base64url')
      startGame(room.game)
      const updated = await saveRoom(room, { player: input.player, token })
      if (updated) return roomReply(updated, input.player, request, token)
    } else {
      if (!player) return reply({ error: 'This device isn’t seated in that room.' }, 403)
      if (room.game.round !== input.round) return reply({ error: 'The round changed. Refreshing the board.' }, 409)
      applyMove(room.game, player, input.move)
      const updated = await saveRoom(room)
      if (updated) return roomReply(updated, player, request)
    }
  }
  return reply({ error: 'The board changed. Try your move again.' }, 409)
}

export async function birdleRequest(request: Request) {
  try {
    return await handle(request)
  } catch (error) {
    if (error instanceof GameError) return reply({ error: error.message }, 409)
    return reply({ error: 'Birdle couldn’t reach the game room. Please try again.' }, 500)
  }
}

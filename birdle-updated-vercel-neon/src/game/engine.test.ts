import { describe, expect, it } from 'vitest'
import { applyMove, createGame, finishReviewIfReady, viewGame } from './engine.server'
import type { Game } from './engine.server'
import type { Player } from './types'

function gameInPlay() {
  const game = createGame()
  game.phase = 'play'
  game.categories[0] = { name: 'Plants' }
  game.hands = {
    Dad: Array.from('APPLE', (letter, id) => ({ id, letter })),
    Karis: Array.from('BERRY', (letter, id) => ({ id: id + 5, letter })),
  }
  return game
}

function submit(game: Game, player: Player, word?: string) {
  const tiles = game.hands[player].map(({ id }) => id)
  applyMove(game, player, word ? { type: 'play', word, tiles } : { type: 'pass', tiles })
}

function view(game: Game, player: Player) {
  return viewGame(game, 'ROOMCODE', 0, player)
}

describe('category review', () => {
  it('shows only the opponent’s eligible word and uses that vote to score it', () => {
    const game = gameInPlay()
    submit(game, 'Dad', 'APPLE')
    expect(view(game, 'Karis').review).toBeNull()
    submit(game, 'Karis', 'BERRY')

    expect(view(game, 'Dad').review).toEqual({ player: 'Karis', word: 'BERRY' })
    expect(view(game, 'Karis').review).toEqual({ player: 'Dad', word: 'APPLE' })
    applyMove(game, 'Dad', { type: 'vote', fits: false })
    expect(game.phase).toBe('review')
    applyMove(game, 'Karis', { type: 'vote', fits: true })

    expect(game.phase).toBe('results')
    expect(view(game, 'Dad').scores).toEqual({ Dad: 5, Karis: 3 })
  })

  it.each(['pass', 'trap'])('only needs one vote when one player hits a trap or passes (%s)', (outcome) => {
    const game = gameInPlay()
    game.poison.Dad = ['BERRY', 'CRANE', 'GRAPE']
    submit(game, 'Dad', 'APPLE')
    submit(game, 'Karis', outcome === 'trap' ? 'BERRY' : undefined)

    expect(view(game, 'Dad').review).toBeNull()
    expect(() => applyMove(game, 'Dad', { type: 'vote', fits: true })).toThrow('You don’t have a word to review.')
    applyMove(game, 'Karis', { type: 'vote', fits: false })

    expect(game.phase).toBe('results')
    expect(view(game, 'Dad').scores).toEqual({ Dad: 3, Karis: 0 })
  })

  it('scores immediately when neither player has a word to review', () => {
    const game = gameInPlay()
    submit(game, 'Dad')
    submit(game, 'Karis')

    expect(game.phase).toBe('results')
    expect(view(game, 'Dad').scores).toEqual({ Dad: 0, Karis: 0 })
  })

  it('finishes a saved review whose only needed vote was already cast', () => {
    const game = gameInPlay()
    submit(game, 'Dad', 'APPLE')
    submit(game, 'Karis')
    game.votes.Karis = { Dad: true, Karis: false }
    finishReviewIfReady(game)

    expect(game.phase).toBe('results')
    expect(view(game, 'Dad').scores).toEqual({ Dad: 5, Karis: 0 })
  })
})

it('shows the cognates category in saved rooms without changing its advantage', () => {
  const game = gameInPlay()
  game.categories[0] = { name: 'Spanish Words', advantage: 'Dad' }

  expect(view(game, 'Dad').category).toEqual({ name: 'Spanish/English Cognates', advantage: 'Dad' })
})

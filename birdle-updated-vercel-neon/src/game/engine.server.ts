import { randomInt } from 'node:crypto'
import lexicon from './enable-five.txt?raw'
import { otherPlayer, players } from './types'
import type { Category, Move, Phase, Player, RoomView, RoundResult, Seats, Tile } from './types'

type Submission = { word: string | null }

export type Game = {
  phase: Phase
  round: number
  categories: Category[]
  bag: Tile[]
  board: Tile[]
  hands: Seats<Tile[]>
  first: Player
  turn: Player
  poison: Seats<string[] | null>
  submissions: Seats<Submission | null>
  votes: Seats<Partial<Seats<boolean>> | null>
  history: RoundResult[]
}

const dictionary = new Set(lexicon.trim().split(/\s+/).map((word) => word.toUpperCase()))
const distribution = { A: 9, B: 2, C: 2, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4, M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 4, T: 6, U: 4, V: 2, W: 2, X: 1, Y: 2, Z: 1, '*': 2 }
const cognates = 'Spanish/English Cognates'
const categories: Category[] = [
  ...['Colors', 'Things You’d Find at the Hardware Store', 'Words Found on a Map or World Atlas', 'Weather Words', 'Clothing or Fabrics', 'Words Coined Since 1950', 'Onomatopoeia', 'Fairy Tale Characters or Roles'].map((name) => ({ name })),
  ...['Sports Words', cognates, 'Instruments', 'Words with Only One Vowel'].map((name) => ({ name, advantage: 'Dad' as const })),
  ...['Plants', 'Birds', 'Types of Produce', 'Herbs and Spices'].map((name) => ({ name, advantage: 'Karis' as const })),
]

export class GameError extends Error {}

function shuffle<Value>(values: Value[]) {
  for (let index = values.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1)
    ;[values[index], values[swap]] = [values[swap], values[index]]
  }
  return values
}

function bonusPlayer(game: Game) {
  const advantage = game.categories[game.round - 1].advantage
  return advantage ? otherPlayer(advantage) : null
}

function beginRound(game: Game) {
  game.phase = 'poison'
  game.board = game.bag.splice(0, 10)
  game.turn = game.round % 2 === 1 ? game.first : otherPlayer(game.first)
  game.poison = { Dad: null, Karis: null }
  game.submissions = { Dad: null, Karis: null }
  game.votes = { Dad: null, Karis: null }
  const bonus = bonusPlayer(game)
  if (bonus) game.hands[bonus].push(...game.bag.splice(0, 5))
}

export function createGame(): Game {
  const bag = shuffle(Object.entries(distribution).flatMap(([letter, quantity]) => Array<string>(quantity).fill(letter)))
    .map((letter, id) => ({ id, letter }))
  const first = players[randomInt(players.length)]
  return {
    phase: 'lobby', round: 1, categories: shuffle([...categories]).slice(0, 4), bag,
    board: [], hands: { Dad: [], Karis: [] }, first, turn: first,
    poison: { Dad: null, Karis: null }, submissions: { Dad: null, Karis: null },
    votes: { Dad: null, Karis: null }, history: [],
  }
}

export function startGame(game: Game) {
  game.hands = { Dad: game.bag.splice(0, 10), Karis: game.bag.splice(0, 10) }
  beginRound(game)
}

function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new GameError(message)
}

function wordFrom(raw: string) {
  const word = raw.trim().toUpperCase()
  requireRule(/^[A-Z]{5}$/.test(word), 'Enter a word with exactly five letters.')
  requireRule(dictionary.has(word), `${word} isn’t in the game dictionary.`)
  return word
}

function takeFromHand(game: Game, player: Player, ids: number[]) {
  requireRule(ids.length === 5 && new Set(ids).size === 5, 'Select five different tiles from your hand.')
  const tiles = ids.map((id) => game.hands[player].find((tile) => tile.id === id))
  requireRule(tiles.every((tile) => tile !== undefined), 'One of those tiles is no longer in your hand.')
  game.hands[player] = game.hands[player].filter((tile) => !ids.includes(tile.id))
  return tiles
}

function reviewWord(game: Game, voter: Player) {
  const player = otherPlayer(voter)
  const word = game.submissions[player]?.word
  return word && !game.poison[voter]?.includes(word) ? { player, word } : null
}

function categoryView(category: Category): Category {
  return category.name === 'Spanish Words' ? { ...category, name: cognates } : category
}

function scoreRound(game: Game) {
  const tally = (player: Player): RoundResult['plays'][Player] => {
    const word = game.submissions[player]?.word ?? null
    if (!word) return { word, points: 0, outcome: 'skipped' }
    if (game.poison[otherPlayer(player)]?.includes(word)) return { word, points: 0, outcome: 'poisoned' }
    if (game.votes[otherPlayer(player)]?.[player]) return { word, points: 5, outcome: 'category' }
    return { word, points: 3, outcome: 'valid' }
  }
  game.history.push({ category: categoryView(game.categories[game.round - 1]), plays: { Dad: tally('Dad'), Karis: tally('Karis') } })
  game.phase = bonusPlayer(game) ? 'discard' : game.round === 4 ? 'finished' : 'results'
}

export function finishReviewIfReady(game: Game) {
  if (game.phase === 'review' && players.every((voter) => {
    return !reviewWord(game, voter) || game.votes[voter]?.[otherPlayer(voter)] !== undefined
  })) scoreRound(game)
}

export function applyMove(game: Game, player: Player, move: Move) {
  switch (move.type) {
    case 'poison': {
      requireRule(game.phase === 'poison' && !game.poison[player], 'Trap words are already locked.')
      const words = move.words.map(wordFrom)
      requireRule(new Set(words).size === 3, 'Choose three different trap words.')
      game.poison[player] = words
      if (game.poison.Dad && game.poison.Karis) game.phase = 'draft'
      return
    }
    case 'draft': {
      requireRule(game.phase === 'draft' && game.turn === player, 'It isn’t your turn to pick a tile.')
      const tile = game.board.find((candidate) => candidate.id === move.tile)
      requireRule(tile, 'That tile has already been picked.')
      game.hands[player].push(tile)
      game.board = game.board.filter((candidate) => candidate.id !== tile.id)
      game.turn = otherPlayer(player)
      if (!game.board.length) game.phase = 'play'
      return
    }
    case 'play':
    case 'pass': {
      requireRule(game.phase === 'play' && !game.submissions[player], 'Your play is already locked.')
      const word = move.type === 'play' ? wordFrom(move.word) : null
      const tiles = takeFromHand(game, player, move.tiles)
      requireRule(!word || tiles.every((tile, index) => tile.letter === '*' || tile.letter === word[index]), 'This word must match your chosen tiles in order.')
      game.submissions[player] = { word }
      if (game.submissions.Dad && game.submissions.Karis) {
        game.phase = 'review'
        finishReviewIfReady(game)
      }
      return
    }
    case 'vote': {
      requireRule(game.phase === 'review' && !game.votes[player], 'Your vote is already locked.')
      const review = reviewWord(game, player)
      requireRule(review, 'You don’t have a word to review.')
      game.votes[player] = { [review.player]: move.fits }
      finishReviewIfReady(game)
      return
    }
    case 'discard': {
      requireRule(game.phase === 'discard' && bonusPlayer(game) === player, 'No bonus tiles to discard on your turn.')
      takeFromHand(game, player, move.tiles)
      game.phase = game.round === 4 ? 'finished' : 'results'
      return
    }
    case 'next':
      requireRule(game.phase === 'results', 'This round isn’t over yet.')
      game.round++
      beginRound(game)
  }
}

export function viewGame(game: Game, code: string, revision: number, player: Player): RoomView {
  const opponent = otherPlayer(player)
  return {
    code, revision, me: player, opponent, joined: game.phase !== 'lobby',
    round: game.round, phase: game.phase, category: categoryView(game.categories[game.round - 1]),
    board: game.board, hand: game.hands[player], turn: game.turn, bonus: bonusPlayer(game),
    poison: game.poison[player], opponentPoisonReady: !!game.poison[opponent],
    submission: game.submissions[player], opponentPlayed: !!game.submissions[opponent],
    review: game.phase === 'review' ? reviewWord(game, player) : null, voted: !!game.votes[player],
    history: game.history.map((result) => ({ ...result, category: categoryView(result.category) })),
    scores: {
      Dad: game.history.reduce((sum, result) => sum + result.plays.Dad.points, 0),
      Karis: game.history.reduce((sum, result) => sum + result.plays.Karis.points, 0),
    },
  }
}

import { Feather, FishingHook, Grid2X2, Sparkles } from 'lucide-react'

export function BirdMark() {
  return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path fill="currentColor" d="M5 23c4.3.9 5.4-4 7.6-5.7 1.8-1.4 3.9-1.5 4.8-4.4 1.1-3.7 3-5.4 5.6-5 2 .3 3.2 1.8 3.5 3.9l3 2-3.6 1.1c-.7 5.8-5.2 9.3-11 9.3-2.5 0-5.2.6-7.8 2.6L5 23Z"/><circle cx="23.1" cy="11.9" r="1.25" fill="#254235"/><path d="M14 21c3.3-.2 5.3-1.5 6.3-3.5" stroke="#254235" strokeWidth="1.2" strokeLinecap="round"/></svg>
}

export function CoverArt() {
  return (
    <figure className="bird-cover" aria-labelledby="cover-caption">
      <img src="/birdle-cover.svg" alt="Illustration of a yellow songbird perched among leaves" width="520" height="510" />
      <span className="cover-label"><span /> THE BIRDLE CLUB</span>
      <span className="cover-edition">NO. 01</span>
      <div className="cover-tiles" aria-label="BIRDS" role="img">
        {'BIRDS'.split('').map((letter) => <span key={letter} aria-hidden="true">{letter}<small>{letter === 'B' ? 3 : letter === 'D' ? 2 : 1}</small></span>)}
      </div>
      <figcaption id="cover-caption">FIELD NOTES <span /> A GAME FOR TWO</figcaption>
    </figure>
  )
}

export const guide = [
  { icon: FishingHook, title: 'Set your traps', text: 'Choose three secret words that fit the category.' },
  { icon: Grid2X2, title: 'Draft your letters', text: 'Take turns picking from the shared board.' },
  { icon: Feather, title: 'Play a word', text: 'Build a five-letter word and dodge the traps.' },
  { icon: Sparkles, title: 'Score together', text: 'Vote on your opponent’s word to decide if it earns five points.' },
]

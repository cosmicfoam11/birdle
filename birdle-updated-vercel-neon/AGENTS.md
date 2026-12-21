# Birdle Architecture

Birdle is a React/TypeScript two-player Telegram Mini App using TanStack Start and Netlify Database. Use pnpm and keep game rules on the server.

- `src/routes/index.tsx` is the lobby, Telegram initialization, and polling client. `src/components/birdle-game.tsx` contains round controls. `src/birdle.css` is the product theme and responsive layout.
- `src/routes/api.birdle.ts` exposes the TanStack server endpoint. `src/game/rooms.server.ts` handles validation, room cookies, and revision-checked writes. Always return player-specific views; never send an opponent’s hand, poison words, pending play, or votes.
- `src/game/engine.server.ts` is the game state machine. `src/game/types.ts` contains the client-safe views and move types. The bundled ENABLE lexicon is imported on the server only.
- `db/schema.ts` defines the Drizzle schema; generated migrations belong in `netlify/database/migrations/`. Run `pnpm exec drizzle-kit generate --name <change>` after schema changes. Avoid destructive value changes to room JSON without migrating existing data.
- Fast polling is sufficient for this turn-based game. The database remains authoritative. A successful write increments the revision; the client must not replace a newer view with a stale poll result.
- Both players carry ten tiles into the next round, even on a pass. The five bonus tiles are drawn by the disadvantaged player and balanced by a five-tile discard after scoring. Round number and phase guard every gameplay move.

Use the public HTTPS deployment as the existing bot’s menu button URL. Access to an occupied seat is bound to the browser or Telegram client with an HTTP-only cookie, not a Telegram profile. `src/routeTree.gen.ts` is generated; do not edit it directly.

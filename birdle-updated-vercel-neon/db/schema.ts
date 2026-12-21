import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type { Game } from '../src/game/engine.server'

export const rooms = pgTable('birdle_rooms', {
  code: text().primaryKey(),
  dadKey: text('dad_key'),
  karisKey: text('karis_key'),
  game: jsonb().$type<Game>().notNull(),
  revision: integer().notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

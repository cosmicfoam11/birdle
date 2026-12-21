import { createFileRoute } from '@tanstack/react-router'
import { birdleRequest } from '@/game/rooms.server'

export const Route = createFileRoute('/api/birdle')({
  server: { handlers: {
    GET: ({ request }) => birdleRequest(request),
    POST: ({ request }) => birdleRequest(request),
  } },
})

import { z } from 'zod';
const point = z.object({ lat: z.number().min(6).max(37.5), lon: z.number().min(68).max(97.5) });
const text = (n) => z.string().max(n).transform((s) => s.replace(/[\u0000-\u001f]+/g, ' ').trim());

export const Card = z.object({
  exam: text(120), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reporting: text(20).nullish(), gateClose: text(20), examStart: text(20).nullish(),
  centre: text(200), address: text(400), pin: z.string().regex(/^[1-9]\d{5}$/),
  city: text(80), state: text(80).nullish(), parts: z.array(text(80)).max(6).default([]),
});
export const State = z.object({
  card: Card,
  pin: point.nullish(),
  start: point.extend({ label: text(160) }),
  transport: z.enum(['car', 'bike', 'auto', 'bus']).default('car'),
  force: z.object({ rain: z.boolean().optional(), fog: z.boolean().optional() }).default({}),
  leaveAt: z.number().int().min(-1440).max(1440).nullish(),
  pinStatus: z.enum(['mismatch', 'unconfirmed', 'consistent', 'nopin']).nullish(),
});
export const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read'), image: z.string().max(4_000_000).regex(/^data:image\/(png|jpeg|webp);base64,/) }),
  z.object({ action: z.literal('run'), state: State }),
  z.object({ action: z.literal('chat'), state: State, message: text(400), history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: text(700) })).max(8).default([]) }),
  z.object({ action: z.literal('place'), q: text(160), near: point.nullish() }),
  z.object({ action: z.literal('link'), url: z.string().max(2000) }),
]);

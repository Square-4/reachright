# ReachRight

**An AI agent that gets exam candidates from admit card to exam gate before it closes.**

In India, a student who reaches the exam centre one minute after the gate closes loses the attempt, often a whole year. Map pins make this worse. The National Testing Agency warned NEET (UG) 2026 candidates that "map applications may show incorrect pins for some centres".

ReachRight reads the admit card, doubts the map pin, works back from the gate-closing time and plans again when the morning goes wrong.

**Live app:** https://reachright-sage.vercel.app
**Demo video:** shared in the hackathon submission form

No admit card is needed. Three invented samples are on the first page.

## Why not just use Google Maps?

Use both. Google Maps is better at directions and live traffic, and ReachRight opens it for you once the pin has been checked. But Google Maps takes you to whatever pin you give it. It has never seen your admit card, so it cannot tell you that the pin is in the wrong place, that the gate closes before the exam starts, or that you should travel the day before.

## What the agent does

1. **Reads the card** (photo, screenshot or PDF). The student checks the details before anything else happens.
2. **Checks the pin.** It compares the pin with the printed address using state, district, PIN code, distance from the PIN area, and roads or areas named in the address.
3. **Reacts to what it finds.** If the pin looks wrong, it refuses to route there, times the trip to the PIN area instead, and searches the map for the centre.
4. **Plans backwards from the gate**, counting rush hour, rain, fog, waiting time and a safety buffer. If the morning would start too early, it says to travel the day before.
5. **Plans again.** "My bus is 40 min late", "I am already in Patna" or "I overslept" changes the plan. If the student will be late, it says so plainly.

It also gives calendar alarms, a message for parents, a call script for the centre and a list of what to carry.

## Why it is an agent and not a form

The model gets eight tools and decides which to call, in what order, and what to do with the result:

`check_pin` · `search_place` · `set_start` · `get_route` · `get_weather` · `make_plan` · `exam_rules` · `ask_user`

The page shows every step as it happens.

The model never does the maths. Times and distances come from tested code, and a guard checks the model's final message: if it contains a clock time that no tool produced, the message is replaced. When a student may miss the gate, the warning text is fixed so a model cannot soften it.

```
admit card ──> vision model ──> student checks the details
                                        │
                                        ▼
              ┌──────── agent loop (model chooses tools) ────────┐
              │  pin check · map search · route · weather · plan │
              └───────────────┬──────────────────────────────────┘
                              ▼
        guard on times ──> live steps, map, plan ──> "something changed" ──> loop again
```

## How well does the pin check work?

We tested it on 24 real colleges across India. For each one we used the correct location and five wrong pins, 2 to 10 km away.

| Pin given | Called wrong | "Cannot confirm" | Said it fits |
|---|---|---|---|
| Correct location (24) | 0 | 16 | 8 |
| 2 km away (48) | 11 | 37 | 0 |
| 5 km away (48) | 33 | 15 | 0 |
| About 10 km away (24) | 21 | 3 | 0 |

- **None of the 120 wrong pins was said to fit**, and no correct pin was called wrong.
- The cost of being careful: 16 of 24 correct pins got "cannot confirm", which asks the student to call or visit.
- Limits of this test: 24 colleges is a small set. We started from 30: four could not be found on the map, and we left out two where the map returned a different campus. We chose the final rule after looking at these results, so expect somewhat worse on new places.

Run it yourself, offline: `npm run eval`

## Are the travel times safe?

The free route service assumes empty roads, so we slow it down. We compared five routes with Google Maps on a Saturday afternoon (26 December 2026), by car:

| Route | Free router | Google Maps | ReachRight |
|---|---|---|---|
| Rampur to Moradabad | 28 min | 60 min | 80 min |
| Muzaffarpur to Patna | 54 min | 111 min | 147 min |
| Hinjawadi to Shivajinagar, Pune | 18 min | 43 min | 56 min |
| Hajipur to Boring Road, Patna | 20 min | 57 min | 71 min |
| Gurugram to New Delhi | 35 min | 62 min | 85 min |

These are careful estimates, not live traffic, and the app says so.

## When things break

- **AI model busy:** it tries the next model. If all are down, a backup planner runs the same checks in a fixed order.
- **Map or weather service down:** the plan still finishes and says what is missing.
- **Samples:** map answers are stored, so the demo works with every outside service off. `tests/offline.test.js` checks this.

## Privacy and safety

- The card picture goes to an AI model to be read. This app does not store it, and does not ask for the name or roll number.
- Text on the card and from the map is treated as data, not instructions.
- Shared links are opened only on Google Maps addresses.
- The app never says a centre is verified. It says what fits, what does not, and what to do next.

## Run it

Needs Node 22 or newer.

```
npm install
cp .env.example .env.local   # add at least one model key
npm run dev                  # http://localhost:5178
npm test
```

Without a key the app runs in backup mode, and card details are typed by hand.

**Built with:** React, Vite, Leaflet, zod, pdf.js, one Vercel function, Gemini and DeepSeek models.
**Data:** OpenStreetMap (Nominatim, Photon), OSRM, Open-Meteo, India Post PIN codes.

```
core/    planner, pin check, exam rules (plain functions, no network)
server/  agent loop, tools, model and map clients
api/     the one endpoint, streams the agent's steps
src/     the web app
eval/    the 24-college test and its data
tests/   automated tests
```

## Honest limits

- It cannot prove where a centre is. Only the centre or a visit can.
- Small schools are often missing from the open map, so "cannot confirm" is common.
- Other tools help students find exam centres. ReachRight's focus is checking the pin against the card and planning the morning around the gate.
- Rule lists cover NEET (UG) and JEE Main. Other exams get a general list, and the admit card always wins.

Built with AI coding help for the AI Agent Hackathon 2026. Not connected to NTA or any exam body.

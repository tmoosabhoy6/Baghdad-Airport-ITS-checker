# ITS Checker

Type an ITS number and see at once whether that person has an NKERP tour ID, what it is, and their name, first city (Najaf or Karbala), arrival and departure. Type or paste several and they become a green/red table.

Live at https://its-checker.tmoosabhoy6.workers.dev. It opens only with the team's access code.

## How it works

- **Every 10 minutes** the Worker's cron logs in to NKERP, reads General Search > Passengers for every tour arriving from 30 days ago to 30 days ahead (Baghdad dates), keeps eight fields per person (ITS, name, tour ID, arrival, departure, tour status, live or cancelled, first city) and stores that list in Workers KV. If NKERP fails or returns a partial list, the last good list stays.
- **The app** downloads the list once (about 1 MB, compressed on the wire), saves it on the device and answers every lookup from memory, so results are instant and work offline. While open it asks the Worker for changes every 3 minutes; an unchanged list costs one tiny `304`.
- **Green** means the person is on a live tour. **Red** means no tour arriving in that 60-day window, or only a cancelled booking (the app says which).
- **First city** is the earliest stay in the tour's NKERP sub-venue plan. It reads "Not set" while a tour is pending and has no plan yet.
- The NKERP calls are read-only: `api/accounts/Login` and `api/tours/GeneralSearchPassengers`, nothing else.

## Files

| Path                   | What it is                                                       |
| ---------------------- | ---------------------------------------------------------------- |
| `src/index.ts`         | Worker: the cron sync and the protected `/api/data` endpoint     |
| `src/nkerp.ts`         | NKERP login, paged passenger pull, row trimming                  |
| `src/site.ts`          | Serves `site/` from inside the Worker bundle                     |
| `site/`                | The app: `index.html`, `app.css`, `app.js`, `lookup.js`, `sw.js` |
| `test/`                | Tests for the lookup logic, the data endpoint and the trimming   |
| `cloudflare.config.ts` | Worker name, cron, KV and secret bindings                        |
| `DESIGN.md`            | The visual system                                                |

## Run it locally

```sh
npm install
# .dev.vars (never committed):
#   NKERP_LOGIN_ID="..."
#   NKERP_PASSWORD="..."
#   APP_PASSCODE="dev-code"
npm run dev          # http://localhost:5173/#dev-code
npm test
npm run check        # format, lint, types
```

To fill the local list, run the cron once from the dev server:

```sh
curl -X POST "http://localhost:5173/cdn-cgi/local/explorer/api/local/scheduled?worker=its-checker" \
  -H 'Content-Type: application/json' -d '{"cron":"*/10 * * * *"}'
```

## Deploy

Every push to `main` deploys by itself: Cloudflare Workers Builds runs `npm test`, then `npx cf deploy`. If a test fails, the live app stays as it was. Builds and their logs are in the Cloudflare dashboard under its-checker > Deployments.

The Worker needs three secrets, set once: `NKERP_LOGIN_ID`, `NKERP_PASSWORD` and `APP_PASSCODE`.

## The access code

Share the app as `https://its-checker.tmoosabhoy6.workers.dev/#<code>`: opening that link once unlocks the device. The code sits after the `#`, so it is never sent in a request line or written to a server log.

To change it (every device then has to enter the new one, and drops its saved list until it does):

```sh
npx cf workers secrets update APP_PASSCODE
```

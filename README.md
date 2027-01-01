# Launchpad client portal

A demo onboarding portal for a fictional studio that builds websites, custom software, integrations and automations. Clients work through a checklist built from what they bought. Staff track every client, and a simulated HubSpot stays up to date in both directions.

All companies and people in it are made up, and nothing is sent to the real HubSpot.

## What to try

1. Open the start page and pick **Harbor & Pine Coffee** to see the portal as a new client.
2. Submit the first form, then switch to **Launchpad staff** at the top right and open **HubSpot sync → Sync log** to see the update that was sent.
3. Create a ticket under **HubSpot sync → New client**. It calls the portal's webhook, and the **Sync log** tab shows each thing that happened. The new portal has only the steps that client needs, with known answers filled in.
4. Keep a client portal open in a second tab and change a ticket's status under **HubSpot sync → Tickets**. The portal follows within a few seconds.
5. As **Northside Dental Group**, approve the website or ask for changes. Requested changes start a conversation that staff see under **Messages**.
6. On the staff **Clients** page, send a nudge to a client who has gone quiet.
7. Edit a form under **Steps**, then look at it as a client.

## Run it

You need Node 22 or newer and Docker.

```bash
npm install
cp server/.env.example server/.env
npm run setup   # starts Postgres on port 5434 and loads the sample clients
npm run dev     # http://localhost:5180
```

`npm test` runs the tests and `npm run typecheck` checks types. `npm run seed` restores the sample data.

## How it works

- **React, Vite, Tailwind and TanStack Query** on the front end; **Express, Prisma and Postgres** on the back end, all in TypeScript.
- **HubSpot is simulated.** `server/src/crm.ts` stands in for it, with tickets in their own table. Creating a ticket makes a real HTTP call to the portal's webhook, as a HubSpot workflow would.
- **HubSpot owns delivery status; the portal owns client answers.** Staff status changes are written to HubSpot first, then read back.
- **Webhooks are only a nudge.** They can arrive late or out of order, so the portal re-reads the ticket instead of trusting the payload. Calls need a secret key.
- **A HubSpot outage never loses client work.** Answers are saved first. A failed update appears in the sync log and is sent on the next sync.

## Before hosting it publicly

There is no login, on purpose, so visitors can switch between views. Anyone with the link can change the data.

On a public demo, the sample data comes back once nothing has been saved or sent for 30 minutes, and at least daily. **Reset demo** is hidden, and the oldest visitor-added client gives way once there are 10. None of this happens locally, so your own data is never cleared.

### Deploy to Railway

1. Create a project from this GitHub repository. If Railway splits it into client and server services, delete the client one. On the other, clear the root directory and watch paths, then set the build command to `npm run build` and the start command to `npm run start`.
2. Add a PostgreSQL database to the project.
3. On the app service, add the variable `DATABASE_URL` with the value `${{Postgres.DATABASE_URL}}`.
4. Under **Settings**, **Networking**, generate a domain, then redeploy so the app picks it up.
5. Optionally, set the healthcheck path to `/api/health`.

The app creates its tables and sample clients the first time it starts. Each deploy also updates the tables to match the code, dropping columns that were removed, so keep only demo data in this database. Leave serverless (app sleeping) off, and run one copy, because request limits are counted in memory.

On another host, also set `PUBLIC_URL`, `DEMO_RESET_MINUTES=30` and `CLIENT_IP_HEADER`. See `server/.env.example`.

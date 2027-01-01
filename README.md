# Launchpad client portal

A demo onboarding portal for a fictional studio that builds websites, custom software, integrations and automations. Clients work through a checklist built from what they bought. Staff track every client, and HubSpot stays up to date in both directions.

All companies and people in it are made up.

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
- **One CRM interface, two versions.** `server/src/crm` has a simulator and a real HubSpot client. The rest of the app does not know which one is running.
- **HubSpot owns delivery status; the portal owns client answers.** Staff status changes are written to HubSpot first, then read back.
- **Webhooks are only a nudge.** They can arrive late or out of order, so the portal re-reads the ticket instead of trusting the payload. Signatures are verified.
- **A HubSpot outage never loses client work.** Answers are saved first. A failed update appears in the sync log and is sent on the next sync.

## Connect a real HubSpot account

Use a free [developer test account](https://developers.hubspot.com/docs/getting-started/account-types). The portal adds 8 custom ticket properties.

1. In the test account, create a private app with read and write access to tickets, companies and contacts.
2. Put its access token in `server/.env` as `HUBSPOT_TOKEN`.
3. Run `npm run hubspot:setup` to create the ticket properties, then `npm run dev`.
4. Create a client from **HubSpot sync**, or set **Launchpad services** on any ticket and press **Sync now**.

For instant updates, host the app at a public HTTPS address, set `PUBLIC_URL` and `HUBSPOT_CLIENT_SECRET`, and subscribe the app to ticket creation and property changes at `/webhooks/hubspot`. Without webhooks, **Sync now** does the same job.

### Start onboarding from a HubSpot workflow

A workflow can create the client's portal when their ticket is ready. This needs the app hosted at a public HTTPS address.

1. Set `HUBSPOT_WORKFLOW_KEY` to a long random value.
2. In HubSpot, create a ticket-based workflow that enrolls tickets when **Launchpad services** is known. Make sure the company and contact are already attached to the ticket.
3. Add a **Send a webhook** action: `POST` to `https://your-app/webhooks/hubspot/workflow`, with the key in a request header named `x-api-key`.
4. Send one body field, `ticketId`, set to the ticket's record ID.

The portal reads the client and purchased services from the ticket. If the workflow runs again, it updates the same project.

Remove the token to go back to the simulator. Live and simulated clients are stored separately.

## Before hosting it publicly

There is no login, on purpose, so visitors can switch between views. Anyone with the link can change the data. Host it with the simulator, and never connect a HubSpot account that holds real customers.

On a public demo, the sample data comes back once nothing has been saved or sent for 30 minutes, and at least daily. **Reset demo** is hidden, and the oldest visitor-added client gives way once there are 10. None of this happens locally, so your own data is never cleared.

### Deploy to Railway

1. Create a project from this GitHub repository. Keep the root directory and the default build and start commands.
2. Add a PostgreSQL database to the project.
3. On the app service, add the variable `DATABASE_URL` with the value `${{Postgres.DATABASE_URL}}`.
4. Under **Settings**, **Networking**, generate a domain, then redeploy so the app picks it up.
5. Optionally, set the healthcheck path to `/api/health`.

The app creates its tables and sample clients the first time it starts. Leave serverless (app sleeping) off, and run one copy, because request limits are counted in memory.

On another host, also set `PUBLIC_URL`, `DEMO_RESET_MINUTES=30` and `CLIENT_IP_HEADER`. See `server/.env.example`.

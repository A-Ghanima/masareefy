# Masareefy server

## Why
The iPhone app keeps its data on one phone. This server keeps it in one place that every browser reaches.
Without it there is no second device, no payment links for split bills, and losing the phone loses the data.
It is one Node process and one SQLite file with no npm packages (the alternative, Postgres and a framework, pays off only with many users).

## Run
    cp .env.example .env        # set SECURE_COOKIE=0 if you first try it on http://localhost
    docker compose up -d --build
    docker compose logs -f      # the account code appears here when SMTP is empty

Without Docker: `DATA_DIR=./data node server.js` (Node 22.13 or newer).

After creating your account, set `SIGNUP=0` in `.env` and run `docker compose up -d`.

## HTTPS
The port listens on 127.0.0.1 only, so passwords never cross the network in clear text.
With Tailscale on the host: `tailscale serve --bg 3000`, then open the https address it prints.
Split-bill payment links only open for people who can reach that address. For friends outside your tailnet
you need a public HTTPS address (a domain with a reverse proxy, or Tailscale Funnel); keep `SIGNUP=0` then, because the sign-in page becomes public too.

## Move your data from the iPhone
In the app: Data, then Export JSON. On the website: Data, then the backup file row, and choose that file.
This replaces what the website has. The iPhone app and the server do not sync by themselves.

## Backup
    docker compose stop && docker compose cp masareefy:/data ./backup && docker compose start

## Limits
Needs a connection (no offline mode on the web). Rate limits count the proxy's address, so all users share them.
Email delivery has not been tried against a real provider.

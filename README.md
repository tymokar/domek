# Domek

Domek (“small house” in Polish) is a self-hosted alternative to Splitwise and Tricount, built for couples. Add a shared expense, pick who paid and set each person’s share. Domek keeps a running balance so you can see who owes whom and how much to send when you settle up.

> [!CAUTION]
> **Keep it off the public internet.** The app has no authentication. Anyone who can reach it can choose either profile, read your spending history, and change or delete expenses.
>
> For access away from home, I recommend using Tailscale and granting access only to yourself and your partner.

## Expenses and balances

| Expenses and balance | Spending statistics |
| --- | --- |
| <a href="docs/screenshots/expenses.png"><img src="docs/screenshots/expenses.png" alt="Polish expenses screen showing a couple’s balance and recent shared purchases" width="240"></a> | <a href="docs/screenshots/statistics.png"><img src="docs/screenshots/statistics.png" alt="Polish statistics screen showing a spending breakdown by category" width="240"></a> |

The expenses view shows your running balance alongside the purchases behind it. You can also set up recurring monthly expenses, such as an internet bill. In the statistics view, choose a month or a settlement to see how much went to each category, how much each person paid, and their share of the costs.

**The interface is in Polish and amounts are shown in PLN.** If you’d like Domek in your own language and currency, feel free to fork the repo and make the changes you need with your coding agent.

## Run with Docker Compose

With Docker Compose installed, open a terminal in your copy of the repository. On first installation, create your local configuration and start the app:

```sh
cp compose.example.yaml compose.yaml
cp .env.example .env
docker compose up -d --build
docker compose exec app bun run setup
```

Setup asks for two different names. Open [Domek on localhost](http://localhost:3000) and choose your profile. The example binds port 3000 to the host’s loopback interface. Expenses are stored in SQLite on the named volume mounted at `/data`. You can stop the app with `docker compose down` and start it again with `docker compose up -d`. Adding `--volumes` to the stop command deletes the database volume.

### Access from your tailnet

On a host connected to your tailnet, keep the loopback binding and use [Tailscale Serve](https://tailscale.com/kb/1312/serve) to proxy to the app:

```sh
tailscale serve --bg http://127.0.0.1:3000
```


Copy the HTTPS origin printed by Serve into `APP_ORIGIN` in your local `.env`, then run `docker compose up -d` to apply it. Domek checks this origin when saving changes. Restrict access to the service to your two identities in your tailnet’s access policy, then open the HTTPS address on your devices.

### Install Domek as a PWA

Open Domek’s HTTPS address on your phone and choose “Install app” or “Add to Home Screen” in your browser. You can then launch Domek as a progressive web app (PWA) from its own icon. Viewing and updating expenses requires a connection to your server.

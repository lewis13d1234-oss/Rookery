# Moving Rookery to a free host

Rookery is one Node 22 server plus one SQLite file. Your accounts are copied to a private GitHub repo by the built-in backup (see DEPLOY.md), so moving only means starting the server somewhere new with the same settings.

## Pick one

| Option | Cost | Always on | Card needed | Effort |
|---|---|---|---|---|
| **A. Oracle Cloud Always Free VM** | free forever | yes | yes, for identity check only | 15 min |
| **B. Your own PC / Raspberry Pi + Cloudflare tunnel** | free | only while the PC is on | no | 5 min |
| **C. Render again on 1 Jan** | free | sleeps when idle | no | 0 min |

No free host is always on, keeps data, and needs no card. Option A is the closest. Oracle can reclaim a VM that sits idle for 7 days, and it cut its free allowance in June 2026, so check their page before you start.

## A. Oracle VM (or any Ubuntu server)
1. Create an Always Free account at cloud.oracle.com and a VM with the Ubuntu image (the Ampere A1 shape if available, otherwise the AMD micro).
2. In the VM's network settings, open ports 80 and 443.
3. Get a free name at duckdns.org and point it at the VM's public IP.
4. SSH in and run:
   `curl -fsSL https://raw.githubusercontent.com/lewis13d1234-oss/Rookery/main/deploy/install-vm.sh | sudo bash`
5. Answer the questions: admin username, your DuckDNS name, backup repo, token and key. Use the same backup values as before and your old accounts come back.
6. Check `https://<your-name>.duckdns.org/api/healthz`.

Update later: `sudo git -C /opt/rookery pull && sudo systemctl restart rookery`

## B. Your own computer
`export ROOKERY_ADMIN_USERNAME=yourname && ./deploy/home-tunnel.sh`
It prints a public `trycloudflare.com` address. Set the same backup variables first if you want your data kept.

## Any container host (Fly.io, Koyeb, Railway, Cloud Run)
Use the `Dockerfile`. Set `ROOKERY_ADMIN_USERNAME` and the three backup variables. Most of these now ask for a card or charge after a trial.

## Staying on Render
The free plan gives 750 instance hours a month for the whole account, and a service that never sleeps uses all of them. Anything that pings the site every few minutes keeps it awake. Auto-deploy also uses build time. Turn auto-deploy off and avoid keep-alive pings.

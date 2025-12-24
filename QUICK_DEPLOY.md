# Quick Deployment Guide to Cloudflare

## Prerequisites
- GitHub repository: `git@github.com:Johannsch1812/film_scan.git`
- A VPS/server (DigitalOcean, AWS EC2, Linode, etc.)
- A domain name (e.g., `yourdomain.com`)
- Cloudflare account (free tier works)

## Step-by-Step Deployment

### 1. Set Up Your Server

**Connect to your server:**
```bash
ssh user@your-server-ip
```

**Install dependencies:**
```bash
sudo apt update
sudo apt install -y python3-pip python3-venv git curl
```

**Clone your repository:**
```bash
cd /opt/astrodata
git clone git@github.com:Johannsch1812/film_scan.git
cd film_scan/webportal
```

**Set up Python environment:**
```bash
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

### 2. Configure Environment Variables

**Create environment file:**
```bash
nano .env
```

**Add these variables:**
```bash
FLASK_ENV=production
TAP_SERVICE_URL=http://localhost:5051
ADSQ_SERVICE_URL=http://localhost:5052
POSTGRES_PASSWORD=your_password_here
```

**Or set them in systemd service (see step 3)**

### 3. Set Up Gunicorn Service

**Create systemd service:**
```bash
sudo nano /etc/systemd/system/webportal.service
```

**Add this configuration:**
```ini
[Unit]
Description=Webportal Flask Application
After=network.target

[Service]
User=your-username
Group=your-username
WorkingDirectory=/opt/astrodata/film_scan/webportal
Environment="PATH=/opt/astrodata/film_scan/webportal/venv/bin"
Environment="FLASK_ENV=production"
Environment="TAP_SERVICE_URL=http://localhost:5051"
Environment="ADSQ_SERVICE_URL=http://localhost:5052"
ExecStart=/opt/astrodata/film_scan/webportal/venv/bin/gunicorn \
    --workers 4 \
    --bind 127.0.0.1:5050 \
    --timeout 120 \
    --access-logfile /var/log/webportal/access.log \
    --error-logfile /var/log/webportal/error.log \
    app:app

[Install]
WantedBy=multi-user.target
```

**Create log directory and start service:**
```bash
sudo mkdir -p /var/log/webportal
sudo chown your-username:your-username /var/log/webportal
sudo systemctl daemon-reload
sudo systemctl enable webportal
sudo systemctl start webportal
sudo systemctl status webportal
```

### 4. Install Cloudflare Tunnel

**Install cloudflared:**
```bash
wget https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared-linux-amd64.deb
```

**Authenticate:**
```bash
cloudflared tunnel login
# Opens browser - log in and authorize
```

**Create tunnel:**
```bash
cloudflared tunnel create webportal
# Note the tunnel ID (e.g., abc123-def456-...)
```

### 5. Configure Cloudflare Tunnel

**Create config file:**
```bash
sudo mkdir -p /etc/cloudflared
sudo nano /etc/cloudflared/config.yml
```

**Add configuration (replace `<tunnel-id>` with your actual ID):**
```yaml
tunnel: <tunnel-id>
credentials-file: /home/your-username/.cloudflared/<tunnel-id>.json

ingress:
  - hostname: yourdomain.com
    service: http://127.0.0.1:5050
  - hostname: www.yourdomain.com
    service: http://127.0.0.1:5050
  - service: http_status:404
```

**Install and start tunnel service:**
```bash
sudo cloudflared service install
sudo systemctl start cloudflared
sudo systemctl enable cloudflared
sudo systemctl status cloudflared
```

### 6. Configure Cloudflare DNS

1. **Go to Cloudflare Dashboard:** https://dash.cloudflare.com
2. **Select your domain**
3. **Go to DNS → Records**
4. **Add CNAME record:**
   - **Name:** `@` (or leave blank for root domain)
   - **Target:** `<tunnel-id>.cfargotunnel.com`
   - **Proxy status:** Proxied (orange cloud ☁️)
5. **Add another CNAME for www:**
   - **Name:** `www`
   - **Target:** `<tunnel-id>.cfargotunnel.com`
   - **Proxy status:** Proxied (orange cloud ☁️)

### 7. Configure Cloudflare Settings

**SSL/TLS:**
- Go to **SSL/TLS → Overview**
- Set to **"Full"** or **"Full (strict)"**

**Speed:**
- Go to **Speed → Optimization**
- Enable: **Auto Minify** (CSS, JavaScript, HTML)
- Enable: **Brotli**

**Caching:**
- Go to **Caching → Configuration**
- Set **Browser Cache TTL:** 4 hours
- Create **Page Rule:**
  - **URL:** `yourdomain.com/static/*`
  - **Cache Level:** Cache Everything
  - **Edge Cache TTL:** 1 month

**Security:**
- Go to **Security → Settings**
- **Security Level:** Medium
- Enable: **Always Use HTTPS**

### 8. Verify Deployment

**Check services:**
```bash
sudo systemctl status webportal
sudo systemctl status cloudflared
```

**Check logs:**
```bash
sudo journalctl -u webportal -f
sudo journalctl -u cloudflared -f
```

**Test locally:**
```bash
curl http://127.0.0.1:5050/health
```

**Test via domain:**
- Visit: `https://yourdomain.com`
- Should see your webportal

## Troubleshooting

### Application not starting:
```bash
sudo journalctl -u webportal -n 50
# Check for Python errors, missing dependencies
```

### Tunnel not connecting:
```bash
sudo journalctl -u cloudflared -n 50
cloudflared tunnel info webportal
```

### DNS not resolving:
- Wait 5-10 minutes for DNS propagation
- Check Cloudflare DNS records are correct
- Verify tunnel ID matches

### Database connection issues:
- Ensure PostgreSQL is running
- Check connection settings in dataset configs
- Verify environment variables

## Quick Commands Reference

```bash
# Restart webportal
sudo systemctl restart webportal

# Restart tunnel
sudo systemctl restart cloudflared

# View webportal logs
sudo journalctl -u webportal -f

# View tunnel logs
sudo journalctl -u cloudflared -f

# Update code from GitHub
cd /opt/astrodata/film_scan
git pull origin master
cd webportal
source venv/bin/activate
pip install -r requirements.txt
sudo systemctl restart webportal
```

## Next Steps

1. Set up automated backups
2. Configure monitoring/alerting
3. Set up CI/CD for automatic deployments
4. Configure rate limiting in Cloudflare
5. Set up error tracking (e.g., Sentry)


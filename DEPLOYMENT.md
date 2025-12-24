# Webportal Deployment Guide for Cloudflare Tunnel

This guide covers deploying your existing Flask webportal to Cloudflare using Cloudflare Tunnel.

## Prerequisites

- **Webportal already installed** on your server at `/opt/astrodata/film_scan/webportal`
- **PostgreSQL database** running in Docker on the server (e.g., container ID: `405d24a07d71`)
- **FITS images** stored locally on the server
- A **domain name** (e.g., `yourdomain.com`)
- **Cloudflare account** (free tier works)
- **Server access** via SSH

## Why Cloudflare Tunnel?

**Perfect for your setup because:**
- ✅ Your PostgreSQL database runs in Docker on the server
- ✅ FITS images are stored locally on the server
- ✅ Everything stays on the same server (no data transfer issues)
- ✅ No need to open firewall ports (more secure)
- ✅ Automatic SSL/TLS from Cloudflare
- ✅ DDoS protection included
- ✅ Free tier available

## Deployment Steps

### Step 1: Verify Your Webportal is Running

**Since your webportal is already installed, verify it's working:**:q


1. **Connect to your server:**
   ```bash
   ssh user@your-server-ip
   ```

2. **Navigate to webportal directory:**
   ```bash
   cd /opt/astrodata/film_scan/webportal
   ```

3. **Verify Python environment:**
   ```bash
   # Use your conda environment
   source ~/.conda/envs/dataweb/bin/activate
   # Or if using venv:
   # source venv/bin/activate
   ```

4. **Test the application locally:**
   ```bash
   # Test with your Python interpreter
   ~/.conda/envs/dataweb/bin/python app.py
   # Or use gunicorn:
   ~/.conda/envs/dataweb/bin/gunicorn -w 4 -b 127.0.0.1:5050 app:app
   # Should see: "Listening at: http://127.0.0.1:5050"
   # Press Ctrl+C to stop
   ```

5. **Verify database and FITS file access:**
   ```bash
   # Test database connection
   docker exec 405d24a07d71 psql -U postgres -d astrodb -c "SELECT COUNT(*) FROM images;"
   
   # Verify FITS files are accessible
   ls -lh /opt/astrodata/film_scan/webportal/static/fits/legacy_plate/
   ```

### Step 2: Set Up Systemd Service (If Not Already Running)

**If your webportal is not already running as a service, set it up:**

1. **Create systemd service file:**
   ```bash
   sudo nano /etc/systemd/system/webportal.service
   ```

2. **Add the following content (adjust paths as needed):**
   ```ini
   [Unit]
   Description=Webportal Flask Application
   After=network.target

   [Service]
   User=your-username
   Group=your-username
   WorkingDirectory=/opt/astrodata/film_scan/webportal
   Environment="PATH=/home/your-username/.conda/envs/dataweb/bin"
   Environment="FLASK_ENV=production"
   Environment="TAP_SERVICE_URL=http://localhost:5051"
   Environment="ADSQ_SERVICE_URL=http://localhost:5052"
   ExecStart=/home/your-username/.conda/envs/dataweb/bin/gunicorn \
       --workers 4 \
       --bind 127.0.0.1:5050 \
       --timeout 120 \
       --access-logfile /var/log/webportal/access.log \
       --error-logfile /var/log/webportal/error.log \
       app:app

   [Install]
   WantedBy=multi-user.target
   ```

3. **Create log directory:**
   ```bash
   sudo mkdir -p /var/log/webportal
   sudo chown your-username:your-username /var/log/webportal
   ```

4. **Start and enable the service:**
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable webportal
   sudo systemctl start webportal
   sudo systemctl status webportal
   ```

**Note:** If you're already running the webportal manually or with a different method, you can skip this step and proceed to Cloudflare Tunnel setup.

### Step 3: Install and Configure Cloudflare Tunnel

1. **Install cloudflared:**
   ```bash
   wget https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
   sudo dpkg -i cloudflared-linux-amd64.deb
   ```

2. **Authenticate with Cloudflare:**
   ```bash
   cloudflared tunnel login
   # This will open a browser - log in and authorize
   ```

3. **Create a tunnel:**
   ```bash
   cloudflared tunnel create webportal
   # Note the tunnel ID (e.g., abc123-def456-...)
   ```

4. **Create tunnel configuration:**
   ```bash
   sudo mkdir -p /etc/cloudflared
   sudo nano /etc/cloudflared/config.yml
   ```

5. **Add configuration (replace `<tunnel-id>` with your actual ID):**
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

6. **Install tunnel as a service:**
   ```bash
   sudo cloudflared service install
   sudo systemctl start cloudflared
   sudo systemctl enable cloudflared
   sudo systemctl status cloudflared
   ```

### Step 4: Configure Cloudflare DNS

1. **Go to Cloudflare Dashboard:** https://dash.cloudflare.com
2. **Select your domain**
3. **Go to DNS → Records**
4. **Add CNAME record for root domain:**
   - **Name:** `@` (or leave blank for root domain)
   - **Target:** `<tunnel-id>.cfargotunnel.com`
   - **Proxy status:** Proxied (orange cloud ☁️)
5. **Add another CNAME for www:**
   - **Name:** `www`
   - **Target:** `<tunnel-id>.cfargotunnel.com`
   - **Proxy status:** Proxied (orange cloud ☁️)

### Step 5: Configure Cloudflare Settings

1. **SSL/TLS:**
   - Go to **SSL/TLS → Overview**
   - Set to **"Full"** or **"Full (strict)"**

2. **Speed Optimization:**
   - Go to **Speed → Optimization**
   - Enable: **Auto Minify** (CSS, JavaScript, HTML)
   - Enable: **Brotli**

3. **Caching:**
   - Go to **Caching → Configuration**
   - Set **Browser Cache TTL:** 4 hours
   - Create **Page Rule:**
     - **URL:** `yourdomain.com/static/*`
     - **Cache Level:** Cache Everything
     - **Edge Cache TTL:** 1 month

4. **Security:**
   - Go to **Security → Settings**
   - **Security Level:** Medium
   - Enable: **Bot Fight Mode**
   - Enable: **Always Use HTTPS**

## Post-Deployment Configuration

### 1. Update Flask App Configuration

Ensure `app.py` is configured for production:

```python
# At the end of app.py, ensure debug is False:
if __name__ == '__main__':
    # Production: use gunicorn instead
    # Development only:
    app.run(host='0.0.0.0', port=5050, debug=False)
```

### 2. Configure Database Connection

Ensure your PostgreSQL database is accessible:

```bash
# Verify Docker container is running
docker ps | grep postgres

# Test connection
docker exec 405d24a07d71 psql -U postgres -d astrodb -c "SELECT COUNT(*) FROM images;"
```

### 3. Set Up Logging

Monitor your application:

```bash
# View webportal logs
sudo journalctl -u webportal -f

# View Cloudflare Tunnel logs
sudo journalctl -u cloudflared -f
```

### 4. Set Up Firewall

**With Cloudflare Tunnel, you don't need to open ports, but you can restrict access:**

```bash
# Only allow SSH (port 22)
sudo ufw allow 22/tcp
sudo ufw enable

# No need to open port 5050 - Cloudflare Tunnel handles it
```

## Environment Variables

Ensure these are set in your systemd service or `.env` file:

```bash
# Database (from /opt/astrodata/db/.env)
POSTGRES_PASSWORD=your_password
POSTGRES_HOST=localhost
POSTGRES_PORT=5462
POSTGRES_DB=astrodb

# Services
TAP_SERVICE_URL=http://localhost:5051
ADSQ_SERVICE_URL=http://localhost:5052

# Flask
FLASK_ENV=production
```

## Monitoring and Maintenance

### Health Check Endpoint

Add to `app.py`:

```python
@app.route('/health')
def health():
    return jsonify({'status': 'healthy', 'service': 'webportal'}), 200
```

Test: `https://yourdomain.com/health`

### Backup Strategy

1. **Database backups:**
   ```bash
   # Add to crontab
   0 2 * * * docker exec 405d24a07d71 pg_dump -U postgres astrodb > /backup/db_$(date +\%Y\%m\%d).sql
   ```

2. **Application backups:**
   ```bash
   # Backup webportal directory
   0 3 * * * tar -czf /backup/webportal_$(date +\%Y\%m\%d).tar.gz /opt/astrodata/film_scan/webportal
   ```

## Troubleshooting

### Application not starting:
```bash
sudo systemctl status webportal
sudo journalctl -u webportal -n 50
# Check for Python errors, missing dependencies
```

### Cloudflare Tunnel not connecting:
```bash
sudo systemctl status cloudflared
sudo journalctl -u cloudflared -n 50
cloudflared tunnel info webportal
```

### DNS not resolving:
- Wait 5-10 minutes for DNS propagation
- Check Cloudflare DNS records are correct
- Verify tunnel ID matches in config.yml

### Database connection issues:
```bash
# Test connection
docker exec 405d24a07d71 psql -U postgres -d astrodb -c "SELECT 1;"

# Check if container is running
docker ps | grep 405d24a07d71
```

### Static files not loading:
- Check Cloudflare caching rules
- Verify static file paths in templates
- Check tunnel configuration points to correct port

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

# Update code (if using git)
cd /opt/astrodata/film_scan
git pull origin master
cd webportal
sudo systemctl restart webportal
```

## Performance Optimization

1. **Increase Gunicorn workers:**
   - Edit `/etc/systemd/system/webportal.service`
   - Change `--workers 4` to `--workers 8` (for 4 CPU cores)

2. **Database optimization:**
   - Ensure indexes are created
   - Monitor slow queries

3. **Cloudflare Workers** (optional, Pro plan):
   - Use Workers for edge computing
   - Cache API responses at edge

## Security Checklist

- [ ] SSL/TLS enabled (Full or Full Strict)
- [ ] Firewall configured (only SSH open)
- [ ] Strong database passwords
- [ ] Environment variables secured
- [ ] Regular security updates
- [ ] Cloudflare WAF enabled (Pro plan)
- [ ] Rate limiting configured
- [ ] CORS properly configured

## Support

For issues or questions:
- Check logs: `sudo journalctl -u webportal -f`
- Cloudflare status: https://www.cloudflarestatus.com/
- Application health: `https://yourdomain.com/health`

# Webportal Deployment Guide for Cloudflare

This guide covers deploying the Flask webportal with Cloudflare as a reverse proxy/CDN.

## Prerequisites

- A domain name (e.g., `yourdomain.com`)
- A VPS/server (DigitalOcean, AWS EC2, Linode, etc.) with:
  - Ubuntu 20.04+ or similar Linux distribution
  - Python 3.8+ installed
  - PostgreSQL database (if using Docker, ensure it's accessible)
  - At least 2GB RAM, 2 CPU cores recommended
- Cloudflare account (free tier works)

## Deployment Options

### Option 1: Cloudflare Tunnel (Recommended - Most Secure)

This method uses Cloudflare Tunnel (formerly Argo Tunnel) to securely expose your Flask app without opening ports.

#### Step 1: Deploy Flask App to Server

1. **Connect to your server:**
   ```bash
   ssh user@your-server-ip
   ```

2. **Install dependencies:**
   ```bash
   sudo apt update
   sudo apt install -y python3-pip python3-venv nginx git
   ```

3. **Clone or upload your webportal:**
   ```bash
   cd /opt/astrodata
   # If using git:
   git clone <your-repo-url> film_scan
   # Or upload via scp/rsync
   ```

4. **Set up Python virtual environment:**
   ```bash
   cd /opt/astrodata/film_scan/webportal
   python3 -m venv venv
   source venv/bin/activate
   pip install --upgrade pip
   pip install flask flask-cors gunicorn psycopg2-binary astropy requests
   ```

5. **Create requirements.txt:**
   ```bash
   cat > requirements.txt << EOF
   Flask==3.0.0
   flask-cors==4.0.0
   gunicorn==21.2.0
   psycopg2-binary==2.9.9
   astropy==6.0.0
   requests==2.31.0
   EOF
   pip install -r requirements.txt
   ```

6. **Configure environment variables:**
   ```bash
   # Create .env file or set environment variables
   export FLASK_ENV=production
   export TAP_SERVICE_URL=http://localhost:5051
   export ADSQ_SERVICE_URL=http://localhost:5052
   export POSTGRES_PASSWORD=your_password_here
   ```

7. **Test the application:**
   ```bash
   gunicorn -w 4 -b 127.0.0.1:5050 app:app
   # Should see: "Listening at: http://127.0.0.1:5050"
   ```

#### Step 2: Set Up Systemd Service

1. **Create systemd service file:**
   ```bash
   sudo nano /etc/systemd/system/webportal.service
   ```

2. **Add the following content:**
   ```ini
   [Unit]
   Description=Webportal Flask Application
   After=network.target postgresql.service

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

#### Step 3: Install and Configure Cloudflare Tunnel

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

5. **Add configuration:**
   ```yaml
   tunnel: <your-tunnel-id>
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

7. **Configure DNS in Cloudflare Dashboard:**
   - Go to Cloudflare Dashboard → Your Domain → DNS
   - Add CNAME record:
     - Name: `@` (or `www`)
     - Target: `<tunnel-id>.cfargotunnel.com`
     - Proxy status: Proxied (orange cloud)

#### Step 4: Configure Cloudflare Settings

1. **SSL/TLS Settings:**
   - Go to SSL/TLS → Overview
   - Set to "Full" or "Full (strict)"

2. **Speed Optimization:**
   - Go to Speed → Optimization
   - Enable: Auto Minify (CSS, JavaScript, HTML)
   - Enable: Brotli compression

3. **Caching:**
   - Go to Caching → Configuration
   - Set Browser Cache TTL: 4 hours
   - Create Page Rule for static files:
     - URL: `yourdomain.com/static/*`
     - Cache Level: Cache Everything
     - Edge Cache TTL: 1 month

4. **Security:**
   - Go to Security → Settings
   - Security Level: Medium
   - Enable: Bot Fight Mode
   - Enable: Always Use HTTPS

### Option 2: Traditional Reverse Proxy (Alternative)

If you prefer not to use Cloudflare Tunnel, you can use Nginx as a reverse proxy.

#### Step 1: Install and Configure Nginx

1. **Install Nginx:**
   ```bash
   sudo apt install nginx
   ```

2. **Create Nginx configuration:**
   ```bash
   sudo nano /etc/nginx/sites-available/webportal
   ```

3. **Add configuration:**
   ```nginx
   server {
       listen 80;
       server_name yourdomain.com www.yourdomain.com;

       # Redirect HTTP to HTTPS
       return 301 https://$server_name$request_uri;
   }

   server {
       listen 443 ssl http2;
       server_name yourdomain.com www.yourdomain.com;

       ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
       ssl_protocols TLSv1.2 TLSv1.3;
       ssl_ciphers HIGH:!aNULL:!MD5;

       # Increase timeouts for large FITS files
       proxy_connect_timeout 300s;
       proxy_send_timeout 300s;
       proxy_read_timeout 300s;
       send_timeout 300s;

       # Increase body size for file uploads
       client_max_body_size 100M;

       location / {
           proxy_pass http://127.0.0.1:5050;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_set_header X-Forwarded-Host $host;
           proxy_set_header X-Forwarded-Port $server_port;
           
           # WebSocket support (if needed)
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
       }

       # Cache static files
       location /static/ {
           proxy_pass http://127.0.0.1:5050;
           proxy_cache_valid 200 1d;
           proxy_cache_use_stale error timeout updating http_500 http_502 http_503 http_504;
           add_header X-Cache-Status $upstream_cache_status;
       }
   }
   ```

4. **Enable the site:**
   ```bash
   sudo ln -s /etc/nginx/sites-available/webportal /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl reload nginx
   ```

5. **Install SSL certificate (Let's Encrypt):**
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
   ```

6. **Configure Cloudflare DNS:**
   - Add A record pointing to your server IP
   - Set Proxy status: Proxied (orange cloud)

## Post-Deployment Configuration

### 1. Update Flask App Configuration

Update `app.py` to use production settings:

```python
# At the end of app.py, replace:
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5050, debug=True)

# With:
if __name__ == '__main__':
    # Production: use gunicorn instead
    # Development only:
    app.run(host='0.0.0.0', port=5050, debug=False)
```

### 2. Configure Database Connection

Ensure your PostgreSQL database is accessible:

```bash
# If using Docker:
docker ps  # Check container is running
# Update connection settings in your dataset configs
```

### 3. Set Up Logging

Monitor your application:

```bash
# View logs
sudo journalctl -u webportal -f

# View Cloudflare Tunnel logs
sudo journalctl -u cloudflared -f

# View Nginx logs (if using)
sudo tail -f /var/log/nginx/access.log
sudo tail -f /var/log/nginx/error.log
```

### 4. Set Up Firewall

```bash
# If using Cloudflare Tunnel, only allow SSH
sudo ufw allow 22/tcp
sudo ufw enable

# If using Nginx, allow HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

## Environment Variables

Create a `.env` file or set systemd environment variables:

```bash
# Database
POSTGRES_PASSWORD=your_password
POSTGRES_HOST=localhost
POSTGRES_PORT=5462
POSTGRES_DB=astrodb

# Services
TAP_SERVICE_URL=http://localhost:5051
ADSQ_SERVICE_URL=http://localhost:5052

# Flask
FLASK_ENV=production
SECRET_KEY=your-secret-key-here
```

## Monitoring and Maintenance

### Health Check Endpoint

Add to `app.py`:

```python
@app.route('/health')
def health():
    return jsonify({'status': 'healthy', 'service': 'webportal'}), 200
```

### Backup Strategy

1. **Database backups:**
   ```bash
   # Add to crontab
   0 2 * * * docker exec astro-postgres pg_dump -U postgres astrodb > /backup/db_$(date +\%Y\%m\%d).sql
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
```

### Cloudflare Tunnel not connecting:
```bash
sudo systemctl status cloudflared
sudo journalctl -u cloudflared -n 50
cloudflared tunnel info webportal
```

### Database connection issues:
```bash
# Test connection
psql -h localhost -p 5462 -U postgres -d astrodb
```

### Static files not loading:
- Check Cloudflare caching rules
- Verify static file paths in templates
- Check Nginx/Cloudflare proxy settings

## Performance Optimization

1. **Enable Cloudflare Workers** (optional):
   - Use Workers for edge computing
   - Cache API responses at edge

2. **Database optimization:**
   - Ensure indexes are created
   - Use connection pooling
   - Monitor slow queries

3. **Application optimization:**
   - Increase Gunicorn workers: `--workers 8`
   - Use async workers: `--worker-class gevent`
   - Enable response compression

## Security Checklist

- [ ] SSL/TLS enabled (Full or Full Strict)
- [ ] Firewall configured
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


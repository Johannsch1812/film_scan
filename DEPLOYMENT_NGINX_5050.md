# Webportal Deployment via Docker Nginx (external :5150 → webportal :5050)

## Summary

The nginx configuration in Docker is set up to expose the webportal via **port 5150**, proxying to the Flask/gunicorn process on **port 5050** on the host. Here's what is currently configured:

### ✅ Completed Steps

1. **Added nginx server block** for port **5150** in `/opt/webportal/nginx/conf/default.conf`
   - Listens on port **5150**
   - Proxies to `http://172.17.0.1:5050` (Docker container → host via docker bridge gateway)
   - Configured with appropriate timeouts for large FITS files
   - Includes security headers

2. **Updated docker-compose.yml** to expose port **5150**
   - Port mapping is `"5150:5150"` in `/opt/webportal/nginx/nginx-compose.yml`

3. **Recreated nginx container** with new port mapping
   - Container `web-portal-nginx` is now listening on port **5150**

### ⚠️ Next Steps Required

**The webportal application needs to be running on the host at `:5050` and be reachable from Docker via `172.17.0.1:5050`.**

Practically, that means binding gunicorn to **`0.0.0.0:5050`** (or specifically the docker bridge interface IP), not only `127.0.0.1`.

#### Option 1: Run with Gunicorn (Recommended for Production)

```bash
cd /opt/astrodata/film_scan/webportal

# Activate your conda environment
source ~/.conda/envs/dataweb/bin/activate

# Run with gunicorn (binds to 0.0.0.0:5050 so Docker can reach it via 172.17.0.1)
~/.conda/envs/dataweb/bin/gunicorn \
    --workers 4 \
    --bind 0.0.0.0:5050 \
    --timeout 120 \
    --access-logfile - \
    --error-logfile - \
    --log-level info \
    app:app
```

#### Option 2: Create a Systemd Service (Recommended for Persistent Deployment)

Create `/etc/systemd/system/webportal.service`:

```ini
[Unit]
Description=Webportal Flask Application
After=network.target

[Service]
User=johann
Group=johann
WorkingDirectory=/opt/astrodata/film_scan/webportal
Environment="PATH=/home/johann/.conda/envs/dataweb/bin"
Environment="FLASK_ENV=production"
Environment="TAP_SERVICE_URL=http://localhost:5051"
Environment="ADSQ_SERVICE_URL=http://localhost:5052"
ExecStart=/home/johann/.conda/envs/dataweb/bin/gunicorn \
    --workers 4 \
    --bind 0.0.0.0:5050 \
    --timeout 120 \
    --access-logfile /var/log/webportal/access.log \
    --error-logfile /var/log/webportal/error.log \
    app:app

[Install]
WantedBy=multi-user.target
```

Then:
```bash
sudo mkdir -p /var/log/webportal
sudo chown johann:johann /var/log/webportal
sudo systemctl daemon-reload
sudo systemctl enable webportal
sudo systemctl start webportal
sudo systemctl status webportal
```

#### Option 3: Run in Background with nohup

```bash
cd /opt/astrodata/film_scan/webportal
source ~/.conda/envs/dataweb/bin/activate
nohup ~/.conda/envs/dataweb/bin/gunicorn \
    --workers 4 \
    --bind 0.0.0.0:5050 \
    --timeout 120 \
    app:app > webportal.log 2>&1 &
```

## Configuration Details

### Nginx Configuration

The nginx configuration in `/opt/webportal/nginx/conf/default.conf` includes:

- **Server block** listening on port **5150**
- **Proxy settings** pointing to `http://172.17.0.1:5050` (Docker bridge gateway to host)
- **Static file handling** with caching
- **Large file support** with extended timeouts (600s for FITS files)
- **Security headers** (X-Frame-Options, X-Content-Type-Options, X-XSS-Protection)

### Port Mapping

- **External access**: `<SERVER_IP>:5150` → Docker nginx (port 5150)
- **Internal proxy**: Docker nginx → `172.17.0.1:5050` (host machine)
- **Webportal binding**: Should be `0.0.0.0:5050` (or the docker bridge interface) on the host

## Testing

Once the webportal is running:

1. **Test direct access** (from host):
   ```bash
   curl http://localhost:5050/
   ```

2. **Test through nginx** (from host):
   ```bash
   curl http://localhost:5150/
   ```

3. **Test from external machine**:
   ```bash
   curl http://<SERVER_IP>:5150/
   ```

## Troubleshooting

### 502 Bad Gateway

If you see a 502 error:
- **Check if webportal is running**: `ss -tlnp | grep 5050`
- **Check webportal logs**: Look at gunicorn output or systemd logs
- **Verify binding**: Webportal must be reachable from Docker at `172.17.0.1:5050` (binding to `0.0.0.0:5050` is the simplest way)

### Port Already in Use

If port 5050 is already in use:
- Check what's using it: `sudo lsof -i :5050` or `sudo ss -tlnp | grep 5050`
- Stop the conflicting service or change the port

### Nginx Configuration Errors

Test nginx config:
```bash
docker exec web-portal-nginx nginx -t
```

Reload nginx:
```bash
docker exec web-portal-nginx nginx -s reload
```

## Notes

- If you need the webportal to be reachable from a Docker nginx container via `172.17.0.1:5050`, binding to `127.0.0.1` **will not work**.
- Nginx in Docker uses `172.17.0.1` to reach the host machine
- The docker nginx container is already running and configured
- System nginx is not running (ports 80/443 are used by docker nginx)

## Files Modified

1. `/opt/webportal/nginx/conf/default.conf` - Added server block for port 5150 (proxies to host :5050)
2. `/opt/webportal/nginx/nginx-compose.yml` - Added port 5150 mapping


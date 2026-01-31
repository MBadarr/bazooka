# Deployment and Configuration Guide

## Overview

This guide covers the deployment and configuration of the Subscription Management System for the Buzoku marketplace platform.

## Prerequisites

### System Requirements

- Node.js 18+ with npm
- MongoDB 4.4+
- Redis 6.0+
- SSL certificate (for production)

### External Services

- MyFatoorah merchant account
- Email service (SMTP or AWS SES)
- SMS service (optional)

## Environment Configuration

### Required Environment Variables

Create a `.env` file based on `.env.example`:

```bash
# Core Server Configuration
PORT=3000
PUBLIC_URL=https://yourdomain.com
TRUST_PROXY=1

# Database Configuration
ENABLE_DB=1
MONGO_URI=mongodb://localhost:27017
MONGO_DB=buzoku

# Redis Configuration
REDIS_URL=redis://127.0.0.1:6379
# Alternative Redis configuration
# REDIS_HOST=127.0.0.1
# REDIS_PORT=6379
# REDIS_PASSWORD=your_password
# REDIS_DB=0

# JWT Configuration
JWT_SECRET=your_secure_jwt_secret_here
JWT_EXPIRY=150m
JWT_REFRESH_EXPIRY=7d
BCRYPT_SALT_ROUNDS=12

# MyFatoorah Payment Gateway
MYFATOORAH_API_BASE_URL=https://api.myfatoorah.com  # Production
# MYFATOORAH_API_BASE_URL=https://apitest.myfatoorah.com  # Sandbox
MYFATOORAH_API_KEY=your_myfatoorah_api_key
MYFATOORAH_WEBHOOK_SECRET=your_webhook_secret

# Subscription System Configuration
SUBSCRIPTION_TRIAL_PERIOD_DAYS=14
SUBSCRIPTION_GRACE_PERIOD_DAYS=3
SUBSCRIPTION_MAX_RETRY_ATTEMPTS=3
SUBSCRIPTION_RETRY_DELAY_HOURS=24
SUBSCRIPTION_ANALYTICS_RETENTION_DAYS=365
SUBSCRIPTION_METRICS_AGGREGATION_INTERVAL=3600
SUBSCRIPTION_NOTIFICATION_ENABLED=true
SUBSCRIPTION_TRIAL_EXPIRY_NOTIFICATION_DAYS=3,1
SUBSCRIPTION_PAYMENT_FAILURE_NOTIFICATION_ENABLED=true

# Email Configuration
MAIL_USER=your_email@domain.com
MAIL_PASS=your_email_password
MAIL_FROM="Buzoku <no-reply@yourdomain.com>"

# SMS Configuration (Optional)
SMS_BASE_URL=http://smsbox.com/SMSGateway/Services/Messaging.asmx/Http_SendSMS
SMS_STATUS_URL=http://smsbox.com/SMSGateway/Services/Messaging.asmx/Http_GetSmsStatus
SMS_USERNAME=your_sms_username
SMS_PASSWORD=your_sms_password
SMS_CUSTOMERID=your_customer_id
SMS_SENDER=YourBrand
```

### Security Configuration

```bash
# Generate secure JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate webhook secret
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Database Setup

### MongoDB Configuration

1. **Install MongoDB:**
   ```bash
   # Ubuntu/Debian
   sudo apt-get install mongodb

   # macOS with Homebrew
   brew install mongodb-community

   # Docker
   docker run -d -p 27017:27017 --name mongodb mongo:latest
   ```

2. **Create Database and User:**
   ```javascript
   // Connect to MongoDB shell
   use buzoku;
   
   // Create user with appropriate permissions
   db.createUser({
     user: "buzoku_user",
     pwd: "secure_password",
     roles: [
       { role: "readWrite", db: "buzoku" }
     ]
   });
   ```

3. **Update Connection String:**
   ```bash
   MONGO_URI=mongodb://buzoku_user:secure_password@localhost:27017/buzoku
   ```

### Redis Configuration

1. **Install Redis:**
   ```bash
   # Ubuntu/Debian
   sudo apt-get install redis-server

   # macOS with Homebrew
   brew install redis

   # Docker
   docker run -d -p 6379:6379 --name redis redis:alpine
   ```

2. **Configure Redis (optional):**
   ```bash
   # /etc/redis/redis.conf
   maxmemory 256mb
   maxmemory-policy allkeys-lru
   save 900 1
   save 300 10
   save 60 10000
   ```

## Application Deployment

### Development Setup

1. **Clone and Install:**
   ```bash
   git clone <repository-url>
   cd buzoku-backend
   npm install
   ```

2. **Database Seeding:**
   ```bash
   # Seed initial data including subscription plans
   npm run seed
   ```

3. **Start Development Server:**
   ```bash
   npm run start:dev
   ```

### Production Deployment

#### Option 1: PM2 (Recommended)

1. **Install PM2:**
   ```bash
   npm install -g pm2
   ```

2. **Create PM2 Configuration:**
   ```javascript
   // ecosystem.config.js
   module.exports = {
     apps: [{
       name: 'buzoku-backend',
       script: 'dist/main.js',
       instances: 'max',
       exec_mode: 'cluster',
       env: {
         NODE_ENV: 'production',
         PORT: 3000
       },
       env_production: {
         NODE_ENV: 'production',
         PORT: 3000
       },
       error_file: './logs/err.log',
       out_file: './logs/out.log',
       log_file: './logs/combined.log',
       time: true
     }]
   };
   ```

3. **Deploy:**
   ```bash
   # Build application
   npm run build

   # Start with PM2
   pm2 start ecosystem.config.js --env production

   # Save PM2 configuration
   pm2 save
   pm2 startup
   ```

#### Option 2: Docker

1. **Create Dockerfile:**
   ```dockerfile
   FROM node:18-alpine

   WORKDIR /app

   COPY package*.json ./
   RUN npm ci --only=production

   COPY dist ./dist
   COPY .env ./

   EXPOSE 3000

   CMD ["node", "dist/main.js"]
   ```

2. **Create docker-compose.yml:**
   ```yaml
   version: '3.8'
   services:
     app:
       build: .
       ports:
         - "3000:3000"
       environment:
         - NODE_ENV=production
       depends_on:
         - mongodb
         - redis
       restart: unless-stopped

     mongodb:
       image: mongo:5.0
       ports:
         - "27017:27017"
       environment:
         - MONGO_INITDB_ROOT_USERNAME=admin
         - MONGO_INITDB_ROOT_PASSWORD=password
       volumes:
         - mongodb_data:/data/db
       restart: unless-stopped

     redis:
       image: redis:alpine
       ports:
         - "6379:6379"
       volumes:
         - redis_data:/data
       restart: unless-stopped

   volumes:
     mongodb_data:
     redis_data:
   ```

3. **Deploy:**
   ```bash
   docker-compose up -d
   ```

## SSL/HTTPS Configuration

### Option 1: Let's Encrypt with Certbot

```bash
# Install Certbot
sudo apt-get install certbot

# Generate certificate
sudo certbot certonly --standalone -d yourdomain.com

# Copy certificates to project
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem ./certs/key.pem
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem ./certs/cert.pem
sudo chown $USER:$USER ./certs/*.pem
```

### Option 2: Custom SSL Certificate

```bash
# Create certs directory
mkdir certs

# Copy your SSL certificate files
cp your-private-key.pem ./certs/key.pem
cp your-certificate.pem ./certs/cert.pem
```

## Reverse Proxy Configuration

### Nginx Configuration

```nginx
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name yourdomain.com;

    ssl_certificate /path/to/your/certificate.pem;
    ssl_certificate_key /path/to/your/private-key.pem;

    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-RSA-AES256-GCM-SHA512:DHE-RSA-AES256-GCM-SHA512:ECDHE-RSA-AES256-GCM-SHA384:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    # Security headers
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload";

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        
        # Increase timeout for webhook processing
        proxy_read_timeout 300;
        proxy_connect_timeout 300;
        proxy_send_timeout 300;
    }

    # Special handling for webhook endpoints
    location /api/subscriptions/webhooks/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Preserve raw body for signature verification
        proxy_request_buffering off;
        proxy_buffering off;
    }
}
```

## Monitoring and Logging

### Application Monitoring

1. **Health Check Endpoint:**
   ```bash
   curl https://yourdomain.com/api/health
   ```

2. **PM2 Monitoring:**
   ```bash
   pm2 monit
   pm2 logs buzoku-backend
   ```

### Log Configuration

```javascript
// Add to main.ts or create separate logging configuration
import { Logger } from '@nestjs/common';

const logger = new Logger('Bootstrap');

// Log important events
logger.log('Application started successfully');
logger.error('Critical error occurred', error.stack);
```

### Database Monitoring

```bash
# MongoDB monitoring
mongo --eval "db.stats()"
mongo --eval "db.runCommand({serverStatus: 1})"

# Redis monitoring
redis-cli info
redis-cli monitor
```

## Backup and Recovery

### Database Backup

```bash
# MongoDB backup
mongodump --uri="mongodb://username:password@localhost:27017/buzoku" --out=/backup/mongodb/$(date +%Y%m%d)

# Redis backup
redis-cli --rdb /backup/redis/dump-$(date +%Y%m%d).rdb
```

### Automated Backup Script

```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/backup"
DATE=$(date +%Y%m%d_%H%M%S)

# Create backup directory
mkdir -p $BACKUP_DIR/mongodb/$DATE
mkdir -p $BACKUP_DIR/redis/$DATE

# MongoDB backup
mongodump --uri="$MONGO_URI" --out=$BACKUP_DIR/mongodb/$DATE

# Redis backup
redis-cli --rdb $BACKUP_DIR/redis/$DATE/dump.rdb

# Compress backups
tar -czf $BACKUP_DIR/buzoku-backup-$DATE.tar.gz -C $BACKUP_DIR mongodb/$DATE redis/$DATE

# Clean up old backups (keep last 7 days)
find $BACKUP_DIR -name "buzoku-backup-*.tar.gz" -mtime +7 -delete

echo "Backup completed: buzoku-backup-$DATE.tar.gz"
```

### Cron Job for Automated Backups

```bash
# Add to crontab (crontab -e)
0 2 * * * /path/to/backup.sh >> /var/log/buzoku-backup.log 2>&1
```

## Performance Optimization

### Database Optimization

```javascript
// Add indexes for subscription queries
db.vendorsubscriptions.createIndex({ "vendorId": 1, "status": 1 });
db.vendorsubscriptions.createIndex({ "planId": 1 });
db.invoices.createIndex({ "vendorId": 1, "status": 1 });
db.invoices.createIndex({ "dueDate": 1 });
db.subscriptionauditlogs.createIndex({ "subscriptionId": 1, "createdAt": -1 });
```

### Redis Optimization

```bash
# Redis configuration for better performance
maxmemory-policy allkeys-lru
tcp-keepalive 300
timeout 0
```

### Application Optimization

```javascript
// Enable compression
app.use(compression());

// Set appropriate cache headers
app.use((req, res, next) => {
  if (req.method === 'GET' && req.url.startsWith('/api/subscription-plans')) {
    res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
  }
  next();
});
```

## Troubleshooting

### Common Issues

1. **Application won't start:**
   - Check environment variables
   - Verify database connections
   - Check port availability

2. **Webhook not working:**
   - Verify webhook URL is publicly accessible
   - Check SSL certificate validity
   - Verify webhook secret configuration

3. **Payment processing fails:**
   - Check MyFatoorah API credentials
   - Verify network connectivity
   - Check API rate limits

4. **High memory usage:**
   - Monitor Redis memory usage
   - Check for memory leaks in application
   - Optimize database queries

### Debug Commands

```bash
# Check application status
pm2 status

# View application logs
pm2 logs buzoku-backend --lines 100

# Check database connectivity
mongo $MONGO_URI --eval "db.runCommand('ping')"

# Check Redis connectivity
redis-cli -u $REDIS_URL ping

# Test webhook endpoint
curl -X POST https://yourdomain.com/api/subscriptions/webhooks/myfatoorah \
  -H "Content-Type: application/json" \
  -d '{"test": true}'
```

## Security Checklist

- [ ] Environment variables are properly secured
- [ ] Database access is restricted
- [ ] SSL/HTTPS is properly configured
- [ ] Webhook signatures are verified
- [ ] API rate limiting is enabled
- [ ] Security headers are configured
- [ ] Regular security updates are applied
- [ ] Backup and recovery procedures are tested
- [ ] Monitoring and alerting are configured
- [ ] Access logs are maintained

## Support and Maintenance

### Regular Maintenance Tasks

1. **Weekly:**
   - Review application logs
   - Check system resource usage
   - Verify backup integrity

2. **Monthly:**
   - Update dependencies
   - Review security patches
   - Analyze performance metrics

3. **Quarterly:**
   - Security audit
   - Performance optimization review
   - Disaster recovery testing

### Getting Help

- Check application logs first
- Review this documentation
- Contact development team
- Check MyFatoorah documentation for payment-related issues
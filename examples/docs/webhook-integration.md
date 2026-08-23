# Webhook Integration Guide

## Overview
Webhooks deliver real-time event notifications to your endpoint when events occur in the platform.

## Configuration
1. Register your webhook URL in the admin dashboard under **Integrations → Webhooks**
2. Set the signing secret for HMAC verification
3. Configure timeout (default: 30s, recommended: 60s for slow endpoints)

## Retry Policy
Failed deliveries retry at: 30s, 2min, 10min, 1hr, 4hr (5 attempts max).

## Troubleshooting Timeouts
- Increase your endpoint timeout to at least 60 seconds
- Ensure your server responds with HTTP 200 within the timeout window
- Check firewall rules allow inbound from our IP ranges
- Use FieldKit probes to validate webhook health before go-live

## Common Issues
| Symptom | Cause | Fix |
|---------|-------|-----|
| 504 timeout | Slow endpoint | Optimize handler, increase timeout |
| 401 error | Invalid signature | Verify HMAC secret matches |
| SSL error | Expired certificate | Renew TLS certificate |

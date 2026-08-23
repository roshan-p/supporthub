# API Authentication

## API Keys
Generate API keys from **Settings → API Keys**. Keys can be scoped to read/write permissions.

## Token Lifecycle
- Staging keys: 90-day expiry
- Production keys: 365-day expiry (rotate annually)
- Use the `/api/v1/token/refresh` endpoint before expiry

## Troubleshooting 401 Errors
1. Verify `Authorization: Bearer <token>` header is present
2. Check token has not expired in the admin dashboard
3. After rotation, clear cached tokens in your middleware
4. Ensure correct environment (staging vs production keys are different)

## Best Practices
- Store keys in environment variables, never in source code
- Rotate keys after team member departures
- Use separate keys per environment

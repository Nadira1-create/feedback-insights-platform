# Deployment Guide - Feedback Insights Platform

## Prerequisites

1. **Cloudflare Account** - Sign up at https://dash.cloudflare.com
2. **Node.js** - Version 18+ (download from https://nodejs.org)
3. **Git** - For version control
4. **Wrangler CLI** - Cloudflare's command-line tool

## Step 1: Install Wrangler CLI

```bash
npm install -g wrangler
```

Verify installation:
```bash
wrangler --version
```

## Step 2: Authenticate with Cloudflare

```bash
wrangler login
```

This will open a browser window for authentication. Click "Allow" to grant access.

## Step 3: Clone and Setup Project

```bash
# Clone the repository
git clone <your-repository-url>
cd feedback-insights-platform

# Install dependencies
npm install
```

## Step 4: Create Cloudflare Resources

### Create D1 Database

```bash
wrangler d1 create feedback-insights-db
```

**IMPORTANT**: Copy the database ID from the output and update `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "feedback-insights-db"
database_id = "your-database-id-here"  # ← Paste your ID here
```

### Create KV Namespace

```bash
wrangler kv:namespace create CACHE
```

**IMPORTANT**: Copy the namespace ID and update `wrangler.toml`:

```toml
[[kv_namespaces]]
binding = "CACHE"
id = "your-kv-id-here"  # ← Paste your ID here
```

## Step 5: Run Database Migrations

Apply the schema to your D1 database:

```bash
wrangler d1 migrations apply feedback-insights-db
```

Confirm the migration when prompted.

## Step 6: Test Locally (Optional)

```bash
wrangler dev
```

This starts a local development server at `http://localhost:8787`

To test with local database:
```bash
wrangler d1 migrations apply feedback-insights-db --local
```

## Step 7: Deploy to Production

```bash
wrangler deploy
```

You'll see output like:
```
✨ Built successfully
🌍 Deployed to: https://feedback-insights-platform.your-account.workers.dev
```

**Save your deployment URL!** This is your live application.

## Step 8: Initialize with Mock Data

Once deployed, initialize the database with sample feedback:

```bash
curl -X POST https://your-deployment-url.workers.dev/api/seed
```

Or click the "Generate Mock Data" button in the dashboard.

## Step 9: Access Your Dashboard

Open your browser and navigate to:
```
https://feedback-insights-platform.your-account.workers.dev
```

You should see:
- Stats overview with total feedback counts
- Sentiment distribution chart
- Source breakdown chart
- Recent feedback table

## Verification Checklist

✅ Wrangler CLI installed and authenticated  
✅ D1 database created and migrated  
✅ KV namespace created  
✅ wrangler.toml updated with IDs  
✅ Application deployed successfully  
✅ Mock data seeded  
✅ Dashboard accessible and showing data  

## Troubleshooting

### Error: "Database not found"
- Verify database ID in wrangler.toml matches output from `wrangler d1 create`
- Run migrations: `wrangler d1 migrations apply feedback-insights-db`

### Error: "KV namespace not found"
- Verify KV namespace ID in wrangler.toml
- Create namespace: `wrangler kv:namespace create CACHE`

### Error: "AI binding not available"
- Workers AI is automatically available, no setup needed
- Check Cloudflare dashboard for AI availability in your account

### Dashboard shows "No data"
- Seed mock data: `POST /api/seed`
- Check browser console for errors
- Verify API endpoints are working: `GET /api/feedback`

### Deployment fails
- Check wrangler.toml syntax
- Verify you're authenticated: `wrangler whoami`
- Check Cloudflare dashboard for any service issues

## API Endpoints Reference

- `GET /` - Dashboard UI
- `POST /api/feedback` - Create new feedback
- `GET /api/feedback` - Get all feedback (supports filtering)
- `GET /api/analytics` - Get aggregated analytics
- `GET /api/themes` - Get top themes
- `POST /api/seed` - Generate mock data

## Useful Commands

```bash
# View live logs
wrangler tail

# List all Workers
wrangler list

# Delete Worker (if needed)
wrangler delete feedback-insights-platform

# View D1 data
wrangler d1 execute feedback-insights-db --command="SELECT * FROM feedback LIMIT 10"

# Clear KV cache
wrangler kv:key delete analytics:summary --binding=CACHE
```

## Next Steps

1. **Customize**: Modify mock data templates in `src/index.js`
2. **Integrate**: Connect real feedback sources (Discord, GitHub, etc.)
3. **Enhance**: Add more AI models for better analysis
4. **Export**: Implement CSV/PDF export functionality
5. **Alerts**: Set up notifications for P0 issues

## Support

- Cloudflare Docs: https://developers.cloudflare.com
- Workers AI: https://developers.cloudflare.com/workers-ai
- D1 Database: https://developers.cloudflare.com/d1
- Community: https://discord.gg/cloudflaredev

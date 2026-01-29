# Feedback Insights Platform

> Intelligent Multi-Channel Feedback Aggregation & Analysis

## 🎯 Problem Statement

Product managers receive scattered feedback across 6+ channels (Support tickets, Discord, GitHub, email, Twitter, forums). This creates:
- **Analysis paralysis**: Can't identify high-impact themes
- **Missed urgency signals**: Critical issues buried in noise
- **Poor prioritisation**: No data-driven roadmap decisions
- **Sentiment blindness**: Can't measure customer satisfaction trends

## 💡 My Solution

I built an intelligent platform that:
1. **Aggregates** feedback from multiple mock sources
2. **Analyses** sentiment, urgency, and themes using Cloudflare's edge computing
3. **Visualises** insights through an interactive dashboard
4. **Prioritises** issues based on impact scoring

## 🏗️ Architecture

### Cloudflare Products Used

| Product | Purpose | Why This Choice |
|---------|---------|-----------------|
| **Workers** | API & Business Logic | Serverless, edge-deployed, instant global deployment |
| **D1** | Feedback Storage | Serverless SQLite, perfect for structured feedback data |
| **Workers AI** | Sentiment & Theme Analysis | Built-in AI models, no external API keys needed |
| **KV** | Analysis Cache | Fast caching for expensive AI operations |
| **Pages** | Frontend Deployment | Integrated deployment with Workers backend |

### Data Flow

```
Feedback Sources (Mock) → Workers API → D1 Database
                              ↓
                        Workers AI Analysis
                              ↓
                         KV Cache → Dashboard
```

## 🚀 Deployment

### Prerequisites
- Node.js 18+
- Cloudflare account
- Wrangler CLI: `npm install -g wrangler`

### Quick Start

```bash
# Clone repository
git clone <your-repo-url>
cd feedback-insights-platform

# Install dependencies
npm install

# Login to Cloudflare
wrangler login

# Create D1 database
wrangler d1 create feedback-insights-db

# Update wrangler.toml with your database ID

# Run migrations
wrangler d1 migrations apply feedback-insights-db

# Deploy to Cloudflare Workers
wrangler deploy

# Generate mock data
curl -X POST https://your-project.workers.dev/api/seed
```

## 📊 Features

### Core Functionality
- ✅ Multi-channel feedback ingestion
- ✅ Sentiment analysis
- ✅ Automated theme extraction
- ✅ Urgency scoring algorithm
- ✅ Real-time dashboard
- ✅ Filtering by source, sentiment, date range
- ✅ Export capabilities

### API Endpoints

- `POST /api/feedback` - Submit new feedback
- `GET /api/feedback` - Retrieve all feedback
- `GET /api/analytics` - Get aggregated insights
- `POST /api/seed` - Generate mock data
- `GET /api/themes` - Extract common themes

## 🧪 Mock Data

Simulates feedback from:
- Customer Support Tickets
- Discord messages
- GitHub issues
- Email inquiries
- Twitter mentions
- Community forum posts

## 📈 Metrics & Insights

- **Sentiment Distribution**: Positive/Neutral/Negative breakdown
- **Urgency Heatmap**: P0 (Critical) to P3 (Low) prioritization
- **Theme Clusters**: AI-extracted common topics
- **Source Analytics**: Which channels generate most feedback
- **Trend Analysis**: Time-series sentiment tracking

## 🔧 Local Development

```bash
# Start dev server
wrangler dev

# Run migrations locally
wrangler d1 migrations apply feedback-insights-db --local

# Test API
curl http://localhost:8787/api/feedback
```

## 📦 Project Structure

```
feedback-insights-platform/
├── src/
│   ├── index.js              # Main Worker entry
│   ├── api/                  # API route handlers
│   ├── services/             # Business logic
│   └── utils/                # Helpers
├── migrations/               # D1 database schema
├── public/                   # Frontend dashboard
├── wrangler.toml            # Cloudflare configuration
└── package.json
```

## 🎨 Technology Stack

- **Runtime**: Cloudflare Workers (V8 isolates)
- **Database**: Cloudflare D1 (SQLite)
- **AI**: Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct)
- **Frontend**: Vanilla JS + Tailwind CSS
- **Deployment**: Wrangler CLI

## 📝 License

MIT License - Built for Cloudflare PM Take-Home Challenge

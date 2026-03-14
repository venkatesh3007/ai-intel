# 🧠 AI Intelligence Feed Bot

**Autonomous AI monitoring system that scans multiple sources, uses Claude AI to filter signal from noise, and sends curated summaries to Telegram.**

## Overview

The AI Intel Bot monitors top AI/dev repositories, news sites, and discussions to deliver high-signal intelligence briefings 4x daily. It uses Claude AI to separate breaking news from noise and provides concise summaries explaining why each development matters.

## Features

- **Multi-Source Monitoring**: GitHub, Hacker News, Reddit, AI company blogs
- **AI-Powered Analysis**: Claude AI categorizes items by importance
- **Smart Deduplication**: Never sends the same story twice
- **Curated Summaries**: Explains WHY each development matters
- **Telegram Integration**: Clean, formatted messages with links
- **CLI Interface**: Full command-line control and testing
- **Robust Error Handling**: Continues scanning if individual sources fail

## Monitored Sources

### 🐙 GitHub
- **Trending repositories** (daily)
- **Key AI organizations**: OpenAI, Anthropic, Meta LLaMA, Google DeepMind
- **Popular tools**: Hugging Face, LangChain, Vercel AI, OpenClaw
- **New releases** from major AI projects

### 🔥 Hacker News
- **Top stories** with AI/ML keywords
- **Ask HN & Show HN** posts about AI
- **Minimum threshold**: 50+ points

### 📱 Reddit
- **AI Subreddits**: r/MachineLearning, r/LocalLLaMA, r/artificial
- **Tool Communities**: r/OpenAI, r/StableDiffusion, r/ChatGPT  
- **Minimum threshold**: 50+ upvotes

### 📰 Blogs & Research
- **Company blogs**: OpenAI, Anthropic, Google AI, Meta AI
- **Research publications**: DeepMind, Microsoft Research
- **Platform updates**: Hugging Face, Stability AI

## AI Analysis Categories

**🔴 BREAKING** — Major releases, paradigm shifts (max 3)
- Model releases (GPT-5, Claude-4, etc.)
- Company acquisitions >$50M
- Critical safety/alignment developments

**🟡 NOTABLE** — Important developments (max 6)
- Significant tool launches
- Research breakthroughs  
- API/platform announcements

**🟢 TRENDING** — Popular but not critical (max 6)
- Viral open source projects
- Popular discussions
- Tool updates

**⚪ NOISE** — Filtered out entirely
- Tutorials and how-tos
- Opinion pieces
- Minor version updates

## Installation & Setup

```bash
# Navigate to project directory
cd /home/openclaw/.openclaw/workspace/ai-intel-bot

# Install dependencies
npm install

# Test connections
node index.js test

# Run a dry scan (preview without sending)
node index.js scan --dry

# Run full scan and send to Telegram
node index.js scan
```

## CLI Commands

```bash
# Primary command - full intelligence scan
node index.js scan

# Preview mode - analyze but don't send
node index.js scan --dry

# Show all monitored sources
node index.js sources

# View recent scan history
node index.js history

# Test API connections
node index.js test
```

## Configuration

### Environment Variables

```bash
# AI Analysis
ANTHROPIC_API_KEY=your_claude_api_key

# Telegram Delivery  
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id

# Reddit API (optional)
REDDIT_CLIENT_ID=your_reddit_client_id
REDDIT_CLIENT_SECRET=your_reddit_secret
```

### Schedule (Cron)

Designed to run **4x daily** via OpenClaw cron:
- **10:00 AM IST** (04:30 UTC)
- **2:00 PM IST** (08:30 UTC)
- **6:00 PM IST** (12:30 UTC)  
- **11:30 PM IST** (18:00 UTC)

## Data Management

### Deduplication
- Tracks last 500 sent URLs in `data/last-scan.json`
- Prevents duplicate stories across scans
- Automatic cleanup of old tracking data

### Scan History
- Stores last 20 scan results
- Performance metrics per scanner
- Signal vs noise ratios

## Output Format

```
🧠 AI Intel Brief — 14 Mar, 02:00 PM IST

🔴 BREAKING
• OpenAI GPT-5 Released — Major advancement in reasoning capabilities with 50% improvement in complex problem-solving tasks.

🟡 NOTABLE  
• Anthropic Claude 3.5 Update — Enhanced code generation and math reasoning, now competitive with GPT-4 on technical benchmarks.

🟢 TRENDING
• Open Source Llama 3 Achieves 70B Parameters — Meta's latest model approaches proprietary performance in open source form.

📊 Scanned: 4 sources | 127 items | 8 signal
Next scan: 6:00 PM
```

## Error Handling

- **Graceful degradation**: If one source fails, others continue
- **Rate limit respect**: Built-in delays and monitoring
- **API failures**: Fallback analysis when Claude is unavailable
- **Network timeouts**: Configurable timeouts per service

## Technical Architecture

```
index.js              # Main orchestrator + CLI
├── modules/
│   ├── github-scanner.js    # GitHub trending + org releases  
│   ├── hn-scanner.js        # Hacker News stories
│   ├── reddit-scanner.js    # AI subreddit monitoring
│   ├── blog-scanner.js      # RSS feeds + blog scraping
│   ├── analyzer.js          # Claude AI analysis
│   └── messenger.js         # Telegram message formatting
└── data/
    └── last-scan.json       # Deduplication + history
```

## Performance

- **Scan duration**: ~30-60 seconds
- **Items processed**: 50-150 per scan
- **Signal ratio**: ~5-15% (highly filtered)
- **Memory usage**: <100MB
- **Rate limits**: Respects all API limits

## Monitoring

### Success Metrics
- Items scanned vs signal detected
- Scanner success/failure rates  
- Message delivery confirmation
- Response time per source

### Health Checks
- API connectivity tests
- Telegram bot functionality
- Deduplication file integrity
- Error rate monitoring

## Security

- **Environment variables** for all credentials
- **No data persistence** of sensitive information
- **Rate limiting** to prevent API abuse
- **Error logging** without exposing keys

## Development

Built with:
- **Node.js 18+** with async/await
- **@anthropic-ai/sdk** for Claude AI analysis
- **axios** for HTTP requests
- **node-html-parser** for web scraping  
- **rss-parser** for blog feeds
- **commander** for CLI interface

## Deployment

Designed for **OpenClaw cron** integration:
1. Deploy bot to `/home/openclaw/.openclaw/workspace/ai-intel-bot/`
2. Test with `node index.js scan --dry`
3. Set up cron jobs via OpenClaw main agent
4. Monitor via scan history and Telegram delivery

---

**🎯 Mission**: Transform information overload into actionable intelligence.**

Built by Backend Engineer for autonomous AI industry monitoring.
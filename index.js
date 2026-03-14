#!/usr/bin/env node

const { Command } = require('commander');
const path = require('path');
const fs = require('fs').promises;
require('dotenv').config();

// Import modules
const GitHubScanner = require('./modules/github-scanner');
const HackerNewsScanner = require('./modules/hn-scanner');
const RedditScanner = require('./modules/reddit-scanner');
const BlogScanner = require('./modules/blog-scanner');
const Analyzer = require('./modules/analyzer');
const Messenger = require('./modules/messenger');

class AIIntelBot {
  constructor() {
    this.dataFile = path.join(__dirname, 'data', 'last-scan.json');
    this.scanners = {
      github: new GitHubScanner(),
      hackernews: new HackerNewsScanner(), 
      reddit: new RedditScanner(),
      blogs: new BlogScanner()
    };
    this.analyzer = new Analyzer();
    this.messenger = new Messenger();
  }

  async scan(isDryRun = false) {
    const startTime = new Date();
    console.log(`🚀 Starting AI Intelligence scan... ${isDryRun ? '(DRY RUN)' : ''}`);
    console.log(`⏰ Start time: ${startTime.toISOString()}`);

    try {
      // Load deduplication data
      const dedupData = await this.loadDedupData();
      
      // Run all scanners in parallel
      console.log('\n📡 Running scanners...');
      const scanPromises = Object.entries(this.scanners).map(async ([name, scanner]) => {
        try {
          console.log(`\n--- ${name.toUpperCase()} SCANNER ---`);
          const results = await scanner.scan();
          console.log(`✅ ${name}: ${results.length} items collected`);
          return { scanner: name, results };
        } catch (error) {
          console.error(`❌ ${name} scanner failed:`, error.message);
          return { scanner: name, results: [], error: error.message };
        }
      });

      const scanResults = await Promise.allSettled(scanPromises);
      
      // Collect all items
      let allItems = [];
      const scannerStats = {};
      
      for (const result of scanResults) {
        if (result.status === 'fulfilled') {
          const { scanner, results, error } = result.value;
          scannerStats[scanner] = {
            items: results.length,
            error: error || null
          };
          allItems.push(...results);
        }
      }

      console.log('\n📊 SCAN RESULTS:');
      for (const [scanner, stats] of Object.entries(scannerStats)) {
        const status = stats.error ? '❌' : '✅';
        console.log(`   ${status} ${scanner}: ${stats.items} items${stats.error ? ` (${stats.error})` : ''}`);
      }
      console.log(`   📈 Total items: ${allItems.length}`);

      // Deduplicate
      const newItems = this.deduplicateItems(allItems, dedupData.sent_urls);
      console.log(`   🆕 New items: ${newItems.length}`);

      if (newItems.length === 0) {
        console.log('\n📭 No new items to analyze.');
        if (!isDryRun) {
          await this.messenger.sendSummary({
            breaking: [],
            notable: [],
            trending: [],
            total_items: allItems.length,
            signal_items: 0
          }, false);
        }
        return;
      }

      // Analyze with Claude
      console.log('\n🧠 Analyzing items...');
      const analysis = await this.analyzer.analyze(newItems);

      // Send summary
      console.log('\n📤 Sending summary...');
      const sendResult = await this.messenger.sendSummary(analysis, isDryRun);

      // Update deduplication data
      if (!isDryRun && sendResult.success) {
        await this.updateDedupData(dedupData, newItems, analysis, scannerStats);
      }

      const endTime = new Date();
      const duration = Math.round((endTime - startTime) / 1000);
      
      console.log(`\n✅ Scan completed in ${duration}s`);
      console.log(`📊 Final stats: ${analysis.total_items} total, ${analysis.signal_items} signal`);

    } catch (error) {
      console.error('\n❌ Scan failed:', error.message);
      console.error(error.stack);
    }
  }

  async loadDedupData() {
    try {
      const data = await fs.readFile(this.dataFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      console.log('📄 Creating new deduplication file...');
      return {
        last_scan_time: null,
        sent_urls: [],
        scan_history: []
      };
    }
  }

  async updateDedupData(dedupData, newItems, analysis, scannerStats) {
    // Add new URLs to sent list
    const newUrls = newItems.map(item => item.url);
    dedupData.sent_urls.push(...newUrls);

    // Keep only last 500 URLs to prevent file from growing too large
    if (dedupData.sent_urls.length > 500) {
      dedupData.sent_urls = dedupData.sent_urls.slice(-500);
    }

    // Update scan history
    const scanRecord = {
      timestamp: new Date().toISOString(),
      total_items: newItems.length,
      signal_items: analysis.signal_items,
      breaking: analysis.breaking.length,
      notable: analysis.notable.length,
      trending: analysis.trending.length,
      scanner_stats: scannerStats
    };

    dedupData.scan_history.push(scanRecord);

    // Keep only last 20 scan records
    if (dedupData.scan_history.length > 20) {
      dedupData.scan_history = dedupData.scan_history.slice(-20);
    }

    dedupData.last_scan_time = new Date().toISOString();

    // Save updated data
    await fs.writeFile(this.dataFile, JSON.stringify(dedupData, null, 2));
    console.log('💾 Deduplication data updated');
  }

  deduplicateItems(items, sentUrls) {
    const sentUrlSet = new Set(sentUrls);
    return items.filter(item => !sentUrlSet.has(item.url));
  }

  async showSources() {
    console.log('📡 AI INTEL BOT - MONITORED SOURCES\n');

    console.log('🐙 GITHUB:');
    console.log('   • GitHub Trending (daily)');
    console.log('   • OpenAI, Anthropic, Meta LLaMA, Google DeepMind');
    console.log('   • Hugging Face, LangChain, Vercel AI, OpenClaw');
    console.log('   • New releases from key AI organizations\n');

    console.log('🔥 HACKER NEWS:');
    console.log('   • Top stories with AI keywords');
    console.log('   • Ask HN and Show HN posts about AI');
    console.log('   • Minimum 50 points for inclusion\n');

    console.log('📱 REDDIT:');
    console.log('   • r/MachineLearning, r/LocalLLaMA');
    console.log('   • r/artificial, r/OpenAI, r/singularity');
    console.log('   • r/StableDiffusion, r/ChatGPT');
    console.log('   • Minimum 50 upvotes for inclusion\n');

    console.log('📰 BLOGS & RESEARCH:');
    console.log('   • OpenAI Blog, Anthropic Research');
    console.log('   • Google AI Blog, Hugging Face Blog');
    console.log('   • Meta AI Blog, Microsoft AI Blog');
    console.log('   • DeepMind Blog, Stability AI News\n');

    console.log('🧠 ANALYSIS:');
    console.log('   • Claude AI filters signal from noise');
    console.log('   • Categories: Breaking, Notable, Trending');
    console.log('   • Focus on releases, research, funding, tools');
  }

  async showHistory() {
    try {
      const data = await this.loadDedupData();
      
      console.log('📊 AI INTEL BOT - SCAN HISTORY\n');

      if (!data.scan_history || data.scan_history.length === 0) {
        console.log('📭 No scan history available yet.');
        return;
      }

      const recentScans = data.scan_history.slice(-5);
      
      for (const scan of recentScans) {
        const date = new Date(scan.timestamp);
        const timeStr = date.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour12: true,
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        });

        console.log(`⏰ ${timeStr} IST`);
        console.log(`   📊 Total: ${scan.total_items} items | Signal: ${scan.signal_items}`);
        console.log(`   🎯 Breaking: ${scan.breaking} | Notable: ${scan.notable} | Trending: ${scan.trending}`);
        
        if (scan.scanner_stats) {
          const scannerSummary = Object.entries(scan.scanner_stats)
            .map(([name, stats]) => `${name}: ${stats.items}`)
            .join(', ');
          console.log(`   📡 Scanners: ${scannerSummary}`);
        }
        console.log();
      }

      console.log(`📈 Last scan: ${new Date(data.last_scan_time).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`);
      console.log(`💾 Tracking ${data.sent_urls.length} sent URLs for deduplication`);

    } catch (error) {
      console.error('❌ Failed to load history:', error.message);
    }
  }

  async testConnection() {
    console.log('🧪 Testing connections...\n');

    console.log('📤 Testing Telegram connection...');
    const telegramOk = await this.messenger.testConnection();

    if (telegramOk) {
      console.log('\n📨 Sending test message...');
      await this.messenger.sendTestMessage();
    }

    console.log('\n🧠 Testing Claude API...');
    try {
      const testAnalysis = await this.analyzer.analyze([
        {
          source: 'test',
          title: 'Test item for connection verification',
          url: 'https://example.com',
          signal_score: 5
        }
      ]);
      console.log('✅ Claude API connection successful');
    } catch (error) {
      console.error('❌ Claude API connection failed:', error.message);
    }
  }
}

// CLI setup
const program = new Command();
const bot = new AIIntelBot();

program
  .name('ai-intel-bot')
  .description('AI Intelligence Feed Bot - Monitors AI sources and sends curated summaries')
  .version('1.0.0');

program
  .command('scan')
  .description('Run full intelligence scan and send summary')
  .option('--dry', 'Scan and analyze but don\'t send to Telegram')
  .action(async (options) => {
    await bot.scan(options.dry);
  });

program
  .command('sources')
  .description('List all monitored sources')
  .action(async () => {
    await bot.showSources();
  });

program
  .command('history')
  .description('Show recent scan history')
  .action(async () => {
    await bot.showHistory();
  });

program
  .command('test')
  .description('Test connections to APIs and Telegram')
  .action(async () => {
    await bot.testConnection();
  });

// Handle no command
if (process.argv.length < 3) {
  console.log('🧠 AI Intelligence Feed Bot\n');
  console.log('Usage:');
  console.log('  node index.js scan        # Run full scan and send summary');
  console.log('  node index.js scan --dry  # Scan but don\'t send (preview)');
  console.log('  node index.js sources     # Show monitored sources');
  console.log('  node index.js history     # Show recent scan history');
  console.log('  node index.js test        # Test API connections');
  console.log('');
  process.exit(0);
}

program.parse(process.argv);
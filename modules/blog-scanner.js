const Parser = require('rss-parser');
const axios = require('axios');
const { parse } = require('node-html-parser');

class BlogScanner {
  constructor() {
    this.parser = new Parser({
      timeout: 10000,
      headers: {
        'User-Agent': 'AI-Intel-Bot/1.0'
      }
    });

    this.sources = [
      {
        name: 'OpenAI Blog',
        url: 'https://openai.com/blog/rss.xml',
        type: 'rss',
        org: 'OpenAI'
      },
      {
        name: 'Anthropic Research',
        url: 'https://www.anthropic.com/research',
        type: 'scrape',
        org: 'Anthropic'
      },
      {
        name: 'Google AI Blog',
        url: 'https://ai.googleblog.com/feeds/posts/default',
        type: 'rss',
        org: 'Google AI'
      },
      {
        name: 'Hugging Face Blog',
        url: 'https://huggingface.co/blog.rss',
        type: 'rss',
        org: 'Hugging Face'
      },
      {
        name: 'Meta AI Blog',
        url: 'https://ai.meta.com/blog/feed/',
        type: 'rss',
        org: 'Meta AI'
      },
      {
        name: 'DeepMind Blog',
        url: 'https://deepmind.google/discover/blog/',
        type: 'scrape',
        org: 'Google DeepMind'
      },
      {
        name: 'Microsoft AI Blog',
        url: 'https://blogs.microsoft.com/ai/feed/',
        type: 'rss',
        org: 'Microsoft AI'
      },
      {
        name: 'Stability AI Blog',
        url: 'https://stability.ai/news',
        type: 'scrape',
        org: 'Stability AI'
      }
    ];
  }

  async scan() {
    const results = [];

    try {
      console.log('🔍 Scanning AI blogs and research pages...');

      for (const source of this.sources) {
        try {
          console.log(`  📰 Scanning ${source.name}...`);
          
          let posts = [];
          if (source.type === 'rss') {
            posts = await this.scanRSSFeed(source);
          } else if (source.type === 'scrape') {
            posts = await this.scrapeBlogPage(source);
          }
          
          results.push(...posts);
          await this.delay(1000); // Rate limiting

        } catch (error) {
          console.warn(`⚠️ Failed to scan ${source.name}:`, error.message);
        }
      }

    } catch (error) {
      console.error('❌ Blog scanner error:', error.message);
    }

    console.log(`✅ Blog scan complete: ${results.length} items`);
    return results.sort((a, b) => new Date(b.published_at) - new Date(a.published_at));
  }

  async scanRSSFeed(source) {
    const results = [];

    try {
      const feed = await this.parser.parseURL(source.url);
      
      // Check posts from last 14 days
      const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

      for (const item of feed.items) {
        const pubDate = new Date(item.pubDate || item.isoDate);
        
        if (pubDate > twoWeeksAgo) {
          results.push({
            source: 'blog',
            type: 'blog_post',
            title: item.title,
            url: item.link,
            description: this.cleanDescription(item.contentSnippet || item.content || ''),
            org: source.org,
            blog_name: source.name,
            author: item.creator || item.author || '',
            published_at: pubDate.toISOString(),
            signal_score: this.calculateSignalScore(item, source.org)
          });
        }
      }

    } catch (error) {
      console.warn(`⚠️ RSS feed error for ${source.name}:`, error.message);
    }

    return results;
  }

  async scrapeBlogPage(source) {
    const results = [];

    try {
      const response = await axios.get(source.url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
      });

      const root = parse(response.data);
      
      // Different scraping strategies per site
      if (source.org === 'Anthropic') {
        results.push(...this.scrapeAnthropicResearch(root, source));
      } else if (source.org === 'Google DeepMind') {
        results.push(...this.scrapeDeepMindBlog(root, source));
      } else if (source.org === 'Stability AI') {
        results.push(...this.scrapeStabilityNews(root, source));
      }

    } catch (error) {
      console.warn(`⚠️ Scraping error for ${source.name}:`, error.message);
    }

    return results;
  }

  scrapeAnthropicResearch(root, source) {
    const results = [];
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    try {
      // Look for research papers/posts
      const articles = root.querySelectorAll('article, .research-item, .post-item');
      
      for (const article of articles.slice(0, 10)) {
        const titleEl = article.querySelector('h2, h3, .title, a[href*="/research/"]');
        const linkEl = article.querySelector('a[href*="/research/"]') || titleEl;
        const dateEl = article.querySelector('.date, time, .published');
        
        if (titleEl && linkEl) {
          const title = titleEl.text?.trim();
          let url = linkEl.getAttribute('href');
          
          if (url && !url.startsWith('http')) {
            url = 'https://www.anthropic.com' + url;
          }
          
          if (title && url) {
            // Assume recent if no date found
            const pubDate = dateEl ? this.parseDate(dateEl.text?.trim()) : new Date();
            
            if (pubDate > twoWeeksAgo) {
              results.push({
                source: 'blog',
                type: 'research',
                title: title,
                url: url,
                description: '',
                org: source.org,
                blog_name: source.name,
                published_at: pubDate.toISOString(),
                signal_score: this.calculateSignalScore({ title }, source.org) + 2 // Research bonus
              });
            }
          }
        }
      }
    } catch (error) {
      console.warn('⚠️ Anthropic scraping error:', error.message);
    }

    return results;
  }

  scrapeDeepMindBlog(root, source) {
    const results = [];
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    try {
      // Look for blog posts
      const articles = root.querySelectorAll('article, .blog-post, .post-card');
      
      for (const article of articles.slice(0, 10)) {
        const titleEl = article.querySelector('h1, h2, h3, .title');
        const linkEl = article.querySelector('a[href*="/discover/blog/"]') || article.querySelector('a');
        const dateEl = article.querySelector('.date, time, .published');
        
        if (titleEl && linkEl) {
          const title = titleEl.text?.trim();
          let url = linkEl.getAttribute('href');
          
          if (url && !url.startsWith('http')) {
            url = 'https://deepmind.google' + url;
          }
          
          if (title && url) {
            const pubDate = dateEl ? this.parseDate(dateEl.text?.trim()) : new Date();
            
            if (pubDate > twoWeeksAgo) {
              results.push({
                source: 'blog',
                type: 'blog_post',
                title: title,
                url: url,
                description: '',
                org: source.org,
                blog_name: source.name,
                published_at: pubDate.toISOString(),
                signal_score: this.calculateSignalScore({ title }, source.org) + 1
              });
            }
          }
        }
      }
    } catch (error) {
      console.warn('⚠️ DeepMind scraping error:', error.message);
    }

    return results;
  }

  scrapeStabilityNews(root, source) {
    const results = [];
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    try {
      // Look for news items
      const articles = root.querySelectorAll('article, .news-item, .post-card');
      
      for (const article of articles.slice(0, 10)) {
        const titleEl = article.querySelector('h1, h2, h3, .title');
        const linkEl = article.querySelector('a') || titleEl?.closest('a');
        const dateEl = article.querySelector('.date, time, .published');
        
        if (titleEl && linkEl) {
          const title = titleEl.text?.trim();
          let url = linkEl.getAttribute('href');
          
          if (url && !url.startsWith('http')) {
            url = 'https://stability.ai' + url;
          }
          
          if (title && url) {
            const pubDate = dateEl ? this.parseDate(dateEl.text?.trim()) : new Date();
            
            if (pubDate > twoWeeksAgo) {
              results.push({
                source: 'blog',
                type: 'news',
                title: title,
                url: url,
                description: '',
                org: source.org,
                blog_name: source.name,
                published_at: pubDate.toISOString(),
                signal_score: this.calculateSignalScore({ title }, source.org)
              });
            }
          }
        }
      }
    } catch (error) {
      console.warn('⚠️ Stability AI scraping error:', error.message);
    }

    return results;
  }

  parseDate(dateStr) {
    if (!dateStr) return new Date();
    
    // Try to parse various date formats
    const date = new Date(dateStr);
    if (!isNaN(date.getTime())) {
      return date;
    }
    
    // Fallback to current date if parsing fails
    return new Date();
  }

  cleanDescription(text) {
    if (!text) return '';
    
    return text
      .replace(/<[^>]*>/g, '') // Remove HTML tags
      .replace(/\s+/g, ' ')     // Normalize whitespace
      .trim()
      .substring(0, 300);       // Limit length
  }

  calculateSignalScore(item, org) {
    let score = 2; // Base score for blog posts

    // Org importance
    const criticalOrgs = ['OpenAI', 'Anthropic', 'Google AI', 'Google DeepMind', 'Meta AI'];
    if (criticalOrgs.includes(org)) score += 3;

    // Title analysis
    const title = (item.title || '').toLowerCase();
    
    // High-impact keywords
    const highImpactKeywords = [
      'release', 'announcement', 'breakthrough', 'research', 'paper',
      'model', 'gpt', 'claude', 'gemini', 'llama', 'open source',
      'safety', 'alignment', 'agi', 'multimodal', 'reasoning'
    ];
    
    const keywordMatches = highImpactKeywords.filter(kw => title.includes(kw)).length;
    score += keywordMatches;

    // Research/paper bonus
    if (title.includes('paper') || title.includes('research') || title.includes('study')) {
      score += 2;
    }

    return Math.min(score, 10);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = BlogScanner;
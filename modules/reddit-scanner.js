const axios = require('axios');

class RedditScanner {
  constructor() {
    this.clientId = process.env.REDDIT_CLIENT_ID;
    this.clientSecret = process.env.REDDIT_CLIENT_SECRET;
    this.accessToken = null;
    this.tokenExpiry = null;
    
    this.subreddits = [
      'MachineLearning',
      'LocalLLaMA', 
      'artificial',
      'OpenAI',
      'singularity',
      'MediaSynthesis',
      'comfyui',
      'StableDiffusion',
      'ChatGPT',
      'ArtificialIntelligence'
    ];
  }

  async scan() {
    const results = [];

    try {
      console.log('🔍 Scanning AI subreddits...');

      // Get Reddit access token
      await this.authenticate();

      if (!this.accessToken) {
        console.warn('⚠️ Reddit authentication failed, skipping Reddit scan');
        return results;
      }

      // Scan each subreddit
      for (const subreddit of this.subreddits) {
        try {
          const posts = await this.getSubredditPosts(subreddit);
          results.push(...posts);
          await this.delay(1000); // Rate limiting
        } catch (error) {
          console.warn(`⚠️ Failed to scan r/${subreddit}:`, error.message);
        }
      }

    } catch (error) {
      console.error('❌ Reddit scanner error:', error.message);
    }

    console.log(`✅ Reddit scan complete: ${results.length} items`);
    return results.sort((a, b) => b.signal_score - a.signal_score);
  }

  async authenticate() {
    try {
      // Check if we have a valid token
      if (this.accessToken && this.tokenExpiry && Date.now() < this.tokenExpiry) {
        return;
      }

      const response = await axios.post('https://www.reddit.com/api/v1/access_token', 
        'grant_type=client_credentials',
        {
          auth: {
            username: this.clientId,
            password: this.clientSecret
          },
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'AI-Intel-Bot/1.0 by OpenClaw'
          }
        }
      );

      this.accessToken = response.data.access_token;
      this.tokenExpiry = Date.now() + (response.data.expires_in * 1000) - 300000; // 5min buffer
      
      console.log('✅ Reddit authentication successful');
    } catch (error) {
      console.error('❌ Reddit authentication failed:', error.message);
      this.accessToken = null;
    }
  }

  async getSubredditPosts(subreddit) {
    const results = [];

    try {
      // Get top posts from last week
      const response = await axios.get(`https://oauth.reddit.com/r/${subreddit}/top`, {
        params: {
          t: 'week', // Last week
          limit: 25
        },
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'User-Agent': 'AI-Intel-Bot/1.0 by OpenClaw'
        },
        timeout: 10000
      });

      const posts = response.data.data.children;

      for (const postData of posts) {
        const post = postData.data;
        
        // Filter criteria
        if (post.score < 50 || post.stickied || post.is_self === false && !post.url) {
          continue;
        }

        // Additional AI relevance check for broader subreddits
        if (['artificial', 'singularity'].includes(subreddit.toLowerCase())) {
          if (!this.isAIRelevant(post.title + ' ' + (post.selftext || ''))) {
            continue;
          }
        }

        const postUrl = post.is_self ? 
          `https://reddit.com${post.permalink}` : 
          (post.url || `https://reddit.com${post.permalink}`);

        results.push({
          source: 'reddit',
          type: 'post',
          title: post.title,
          url: postUrl,
          reddit_url: `https://reddit.com${post.permalink}`,
          subreddit: post.subreddit,
          score: post.score,
          comments: post.num_comments,
          author: post.author,
          self_text: post.selftext ? post.selftext.substring(0, 300) : '',
          is_self: post.is_self,
          created_utc: post.created_utc,
          published_at: new Date(post.created_utc * 1000).toISOString(),
          signal_score: this.calculateSignalScore(post, subreddit)
        });
      }

    } catch (error) {
      console.warn(`⚠️ Failed to fetch r/${subreddit} posts:`, error.message);
    }

    return results;
  }

  isAIRelevant(text) {
    const aiKeywords = [
      'ai', 'artificial intelligence', 'machine learning', 'ml', 'llm', 'gpt',
      'claude', 'anthropic', 'openai', 'neural', 'transformer', 'deep learning',
      'nlp', 'natural language', 'chatbot', 'agent', 'embedding', 'vector',
      'generative', 'diffusion', 'stable diffusion', 'midjourney', 'dall-e',
      'huggingface', 'langchain', 'pytorch', 'tensorflow', 'keras',
      'computer vision', 'reinforcement learning', 'fine-tuning', 'rag',
      'prompt engineering', 'ai tools', 'copilot', 'cursor', 'automation',
      'agi', 'superintelligence', 'alignment', 'safety'
    ];

    const textLower = text.toLowerCase();
    return aiKeywords.some(keyword => textLower.includes(keyword));
  }

  calculateSignalScore(post, subreddit) {
    let score = 1;

    // Score weighting
    if (post.score > 1000) score += 4;
    else if (post.score > 500) score += 3;
    else if (post.score > 200) score += 2;
    else if (post.score > 100) score += 1;

    // Comments engagement
    if (post.num_comments > 100) score += 2;
    else if (post.num_comments > 50) score += 1;

    // Subreddit authority weighting
    const authoritySubreddits = {
      'MachineLearning': 3,
      'OpenAI': 3,
      'LocalLLaMA': 2,
      'artificial': 1,
      'singularity': 1,
      'MediaSynthesis': 2,
      'StableDiffusion': 2,
      'ChatGPT': 2,
      'ArtificialIntelligence': 1
    };

    score += authoritySubreddits[subreddit] || 1;

    // Title analysis
    const title = post.title.toLowerCase();
    
    // High-impact keywords
    const highImpactKeywords = [
      'breakthrough', 'release', 'announcement', 'paper', 'research',
      'openai', 'anthropic', 'google', 'meta', 'microsoft',
      'gpt-4', 'gpt-5', 'claude', 'gemini', 'llama',
      'open source', 'model', 'dataset', 'benchmark'
    ];
    
    const keywordMatches = highImpactKeywords.filter(kw => title.includes(kw)).length;
    score += keywordMatches;

    // Recency bonus
    const hoursAgo = (Date.now() - (post.created_utc * 1000)) / (1000 * 60 * 60);
    if (hoursAgo < 24) score += 1; // Posted in last 24 hours

    // Self-post vs link
    if (post.is_self && post.selftext && post.selftext.length > 200) {
      score += 1; // Original content bonus
    }

    return Math.min(score, 10);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = RedditScanner;
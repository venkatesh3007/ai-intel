const axios = require('axios');

class HackerNewsScanner {
  constructor() {
    this.apiBase = 'https://hacker-news.firebaseio.com/v0';
    this.aiKeywords = [
      'ai', 'artificial intelligence', 'machine learning', 'ml', 'llm', 'gpt',
      'claude', 'anthropic', 'openai', 'google ai', 'deepmind', 'meta ai',
      'neural', 'transformer', 'bert', 'chatgpt', 'gemini', 'palm',
      'stable diffusion', 'midjourney', 'dall-e', 'generative ai',
      'hugging face', 'langchain', 'vector database', 'embedding',
      'rag', 'fine-tuning', 'prompt engineering', 'ai agent',
      'copilot', 'cursor', 'codex', 'coding assistant', 'ai tools',
      'deep learning', 'pytorch', 'tensorflow', 'nlp', 'computer vision',
      'reinforcement learning', 'neural network', 'ai startup', 'ai funding'
    ];
  }

  async scan() {
    const results = [];

    try {
      console.log('🔍 Scanning Hacker News...');

      // Get top stories
      const topStoriesResponse = await axios.get(`${this.apiBase}/topstories.json`, {
        timeout: 10000
      });

      const topStoryIds = topStoriesResponse.data.slice(0, 50); // Check top 50

      // Fetch story details in parallel (but limited)
      const storyPromises = topStoryIds.slice(0, 30).map(id => 
        this.getStoryDetails(id)
      );

      const stories = await Promise.allSettled(storyPromises);
      
      for (const result of stories) {
        if (result.status === 'fulfilled' && result.value) {
          const story = result.value;
          
          if (this.isAIRelevant(story.title) && story.score >= 50) {
            results.push({
              source: 'hn',
              type: 'story',
              title: story.title,
              url: story.url || `https://news.ycombinator.com/item?id=${story.id}`,
              hn_url: `https://news.ycombinator.com/item?id=${story.id}`,
              points: story.score,
              comments: story.descendants || 0,
              author: story.by,
              published_at: new Date(story.time * 1000).toISOString(),
              signal_score: this.calculateSignalScore(story)
            });
          }
        }
      }

      // Also check "Ask HN" and "Show HN" specifically for AI
      console.log('🔍 Scanning Ask HN and Show HN...');
      const askShowResults = await this.scanAskShowHN();
      results.push(...askShowResults);

    } catch (error) {
      console.error('❌ Hacker News scanner error:', error.message);
    }

    console.log(`✅ Hacker News scan complete: ${results.length} items`);
    return results.sort((a, b) => b.signal_score - a.signal_score);
  }

  async getStoryDetails(storyId) {
    try {
      const response = await axios.get(`${this.apiBase}/item/${storyId}.json`, {
        timeout: 5000
      });

      const story = response.data;
      
      // Only return if it's a story (not job, comment, etc.)
      if (story && story.type === 'story' && story.title && !story.deleted && !story.dead) {
        return story;
      }
      
      return null;
    } catch (error) {
      console.warn(`⚠️ Failed to fetch HN story ${storyId}:`, error.message);
      return null;
    }
  }

  async scanAskShowHN() {
    const results = [];
    
    try {
      // Search for recent Ask HN and Show HN about AI
      const response = await axios.get('http://hn.algolia.com/api/v1/search', {
        params: {
          query: 'AI OR "machine learning" OR GPT OR LLM OR Claude OR OpenAI',
          tags: '(ask_hn,show_hn)',
          numericFilters: 'created_at_i>' + Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000), // Last 7 days
          hitsPerPage: 20
        },
        timeout: 10000
      });

      for (const hit of response.data.hits) {
        if (hit.points >= 20 && this.isAIRelevant(hit.title)) {
          results.push({
            source: 'hn',
            type: hit._tags.includes('ask_hn') ? 'ask_hn' : 'show_hn',
            title: hit.title,
            url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
            hn_url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
            points: hit.points,
            comments: hit.num_comments,
            author: hit.author,
            published_at: new Date(hit.created_at).toISOString(),
            signal_score: this.calculateSignalScore({
              title: hit.title,
              score: hit.points,
              descendants: hit.num_comments,
              url: hit.url
            })
          });
        }
      }
    } catch (error) {
      console.warn('⚠️ Ask/Show HN search failed:', error.message);
    }

    return results;
  }

  isAIRelevant(title) {
    if (!title) return false;
    
    const titleLower = title.toLowerCase();
    
    // Direct AI keyword match
    const hasAIKeyword = this.aiKeywords.some(keyword => 
      titleLower.includes(keyword.toLowerCase())
    );

    if (hasAIKeyword) return true;

    // Company/product name patterns
    const aiCompanies = [
      'anthropic', 'openai', 'deepmind', 'stability ai', 'cohere',
      'inflection', 'character ai', 'replica', 'jasper', 'copy.ai',
      'midjourney', 'runway', 'synthesia', 'perplexity'
    ];

    return aiCompanies.some(company => titleLower.includes(company));
  }

  calculateSignalScore(story) {
    let score = 1;

    // Points/engagement weighting
    if (story.score > 500) score += 4;
    else if (story.score > 200) score += 3;
    else if (story.score > 100) score += 2;
    else if (story.score > 50) score += 1;

    // Comments engagement
    const comments = story.descendants || 0;
    if (comments > 100) score += 2;
    else if (comments > 50) score += 1;

    // Title analysis
    const title = story.title.toLowerCase();
    
    // High-impact keywords
    const highImpactKeywords = [
      'openai', 'anthropic', 'gpt-5', 'gpt-4', 'claude', 'gemini',
      'breakthrough', 'release', 'announces', 'launch', 'funding',
      'acquisition', 'agi', 'superintelligence'
    ];
    
    const highImpactMatches = highImpactKeywords.filter(kw => title.includes(kw)).length;
    score += highImpactMatches * 2;

    // Show HN/Ask HN bonus for original content
    if (title.startsWith('show hn') || title.startsWith('ask hn')) {
      score += 1;
    }

    // URL analysis - prioritize major sites
    if (story.url) {
      const majorSites = [
        'openai.com', 'anthropic.com', 'deepmind.com', 'arxiv.org',
        'github.com', 'techcrunch.com', 'venturebeat.com', 'wired.com',
        'theverge.com', 'arstechnica.com'
      ];
      
      if (majorSites.some(site => story.url.includes(site))) {
        score += 1;
      }
    }

    return Math.min(score, 10);
  }
}

module.exports = HackerNewsScanner;
const axios = require('axios');

class GitHubScanner {
  constructor() {
    this.rateLimitRemaining = 60;
    this.keyOrgs = [
      'openai',
      'anthropics', 
      'meta-llama',
      'google-deepmind',
      'huggingface',
      'langchain-ai',
      'vercel',
      'openclaw',
      'getcursor'
    ];
  }

  async scan() {
    const results = [];
    
    try {
      // Scan GitHub trending
      console.log('🔍 Scanning GitHub trending...');
      const trending = await this.getTrending();
      results.push(...trending);

      // Scan key organizations for new releases
      console.log('🔍 Scanning key AI orgs for releases...');
      for (const org of this.keyOrgs) {
        if (this.rateLimitRemaining < 5) {
          console.log(`⚠️ GitHub rate limit low (${this.rateLimitRemaining}), skipping remaining orgs`);
          break;
        }
        
        try {
          const releases = await this.getOrgReleases(org);
          results.push(...releases);
          await this.delay(200); // Rate limiting
        } catch (error) {
          console.warn(`⚠️ Failed to scan ${org}:`, error.message);
        }
      }

    } catch (error) {
      console.error('❌ GitHub scanner error:', error.message);
    }

    console.log(`✅ GitHub scan complete: ${results.length} items`);
    return results;
  }

  async getTrending() {
    try {
      // Use GitHub trending API
      const response = await axios.get('https://api.gitterapp.com/repositories?since=daily', {
        timeout: 10000,
        headers: {
          'User-Agent': 'AI-Intel-Bot/1.0'
        }
      });

      const trending = response.data.slice(0, 20); // Top 20
      
      return trending
        .filter(repo => this.isAIRelevant(repo.name + ' ' + repo.description))
        .map(repo => ({
          source: 'github',
          type: 'trending',
          title: `${repo.name} (⭐${this.formatNumber(repo.stars)})`,
          url: repo.url,
          description: repo.description || '',
          stars: repo.stars,
          language: repo.language,
          signal_score: this.calculateSignalScore(repo)
        }));

    } catch (error) {
      console.warn('⚠️ GitHub trending fetch failed:', error.message);
      return [];
    }
  }

  async getOrgReleases(org) {
    try {
      // Get recent releases from org repos
      const reposResponse = await axios.get(`https://api.github.com/orgs/${org}/repos`, {
        params: {
          sort: 'updated',
          per_page: 10
        },
        timeout: 10000,
        headers: {
          'User-Agent': 'AI-Intel-Bot/1.0'
        }
      });

      this.updateRateLimit(reposResponse.headers);
      const repos = reposResponse.data;
      const results = [];

      for (const repo of repos.slice(0, 5)) { // Check top 5 repos per org
        try {
          const releasesResponse = await axios.get(`https://api.github.com/repos/${org}/${repo.name}/releases`, {
            params: { per_page: 3 },
            timeout: 10000,
            headers: {
              'User-Agent': 'AI-Intel-Bot/1.0'
            }
          });

          this.updateRateLimit(releasesResponse.headers);
          const releases = releasesResponse.data;

          // Check for releases in last 7 days
          const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
          
          for (const release of releases) {
            const releaseDate = new Date(release.published_at);
            if (releaseDate > weekAgo && !release.prerelease) {
              results.push({
                source: 'github',
                type: 'release',
                title: `${org}/${repo.name} ${release.tag_name} Released`,
                url: release.html_url,
                description: release.body ? release.body.substring(0, 200) + '...' : '',
                org: org,
                repo: repo.name,
                version: release.tag_name,
                published_at: release.published_at,
                signal_score: this.calculateReleaseSignalScore(org, repo, release)
              });
            }
          }

          await this.delay(100);

        } catch (error) {
          console.warn(`⚠️ Failed to get releases for ${org}/${repo.name}:`, error.message);
        }
      }

      return results;

    } catch (error) {
      console.warn(`⚠️ Failed to scan org ${org}:`, error.message);
      return [];
    }
  }

  isAIRelevant(text) {
    const aiKeywords = [
      'ai', 'artificial intelligence', 'machine learning', 'ml', 'llm', 'gpt',
      'claude', 'anthropic', 'openai', 'neural', 'transformer', 'deep learning',
      'nlp', 'natural language', 'chatbot', 'agent', 'embedding', 'vector',
      'generative', 'diffusion', 'stable diffusion', 'huggingface', 'langchain',
      'pytorch', 'tensorflow', 'keras', 'scikit', 'jupyter', 'notebook',
      'coding assistant', 'copilot', 'cursor', 'codex', 'automation'
    ];

    const textLower = text.toLowerCase();
    return aiKeywords.some(keyword => textLower.includes(keyword));
  }

  calculateSignalScore(repo) {
    let score = 1;
    
    // Stars weighting
    if (repo.stars > 10000) score += 3;
    else if (repo.stars > 1000) score += 2;
    else if (repo.stars > 100) score += 1;

    // Language bonus
    const highValueLanguages = ['python', 'javascript', 'typescript', 'rust', 'go'];
    if (highValueLanguages.includes(repo.language?.toLowerCase())) score += 1;

    // AI keyword density
    const description = (repo.description || '').toLowerCase();
    const highValueKeywords = ['gpt', 'llm', 'anthropic', 'openai', 'claude', 'agent'];
    const keywordMatches = highValueKeywords.filter(kw => description.includes(kw)).length;
    score += keywordMatches;

    return Math.min(score, 10);
  }

  calculateReleaseSignalScore(org, repo, release) {
    let score = 3; // Base score for releases
    
    // Org importance
    const criticalOrgs = ['openai', 'anthropics', 'meta-llama', 'huggingface'];
    if (criticalOrgs.includes(org.toLowerCase())) score += 3;

    // Version type
    if (release.tag_name.includes('v1.') || release.tag_name.includes('2.') || release.tag_name.includes('3.')) {
      score += 2; // Major version
    }

    // Repo stars
    if (repo.stargazers_count > 1000) score += 2;

    // Release recency
    const releaseDate = new Date(release.published_at);
    const hoursAgo = (Date.now() - releaseDate.getTime()) / (1000 * 60 * 60);
    if (hoursAgo < 24) score += 2; // Very recent
    else if (hoursAgo < 72) score += 1; // Recent

    return Math.min(score, 10);
  }

  formatNumber(num) {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toString();
  }

  updateRateLimit(headers) {
    if (headers['x-ratelimit-remaining']) {
      this.rateLimitRemaining = parseInt(headers['x-ratelimit-remaining']);
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = GitHubScanner;
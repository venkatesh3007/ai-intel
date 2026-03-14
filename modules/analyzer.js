const Anthropic = require('@anthropic-ai/sdk');

class Analyzer {
  constructor() {
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
    });
    this.model = 'claude-sonnet-4-20250514';
  }

  async analyze(items) {
    try {
      console.log(`🧠 Analyzing ${items.length} items with Claude...`);

      if (items.length === 0) {
        return {
          breaking: [],
          notable: [],
          trending: [],
          total_items: 0,
          signal_items: 0
        };
      }

      // Sort by signal score and limit to top items to avoid token limits
      const topItems = items
        .sort((a, b) => b.signal_score - a.signal_score)
        .slice(0, 100); // Max 100 items to analyze

      // Prepare items for Claude analysis
      const itemsText = topItems.map((item, index) => {
        return `${index + 1}. [${item.source.toUpperCase()}] ${item.title}
   URL: ${item.url}
   Source: ${item.source === 'github' ? `GitHub (${item.type})` : 
           item.source === 'hn' ? `Hacker News (${item.points} points, ${item.comments} comments)` :
           item.source === 'reddit' ? `Reddit r/${item.subreddit} (${item.score} upvotes)` :
           item.source === 'blog' ? `${item.org} Blog` : item.source}
   Description: ${this.getItemDescription(item)}
   Signal Score: ${item.signal_score}/10`;
      }).join('\n\n');

      const message = await this.anthropic.messages.create({
        model: this.model,
        max_tokens: 4000,
        temperature: 0.1,
        system: `You are an AI industry analyst who filters signal from noise in tech news. Your job is to categorize items by importance and write concise summaries explaining WHY each item matters.

CATEGORIES:
🔴 BREAKING — Major releases, paradigm shifts, critical industry news (max 3 items)
🟡 NOTABLE — Important developments worth knowing (max 6 items)  
🟢 TRENDING — Popular but not critical (max 6 items)
⚪ NOISE — Skip these entirely (don't include in output)

FOCUS ON:
- New model releases (GPT-5, Claude-4, Gemini updates, etc.)
- Major tool/product launches
- Significant research papers with breakthroughs  
- Company acquisitions/funding rounds >$50M
- Open source releases with >10K stars
- Safety/alignment developments
- API/platform announcements

IGNORE:
- Tutorials and how-to guides
- Opinion pieces without news value
- Minor version updates
- Beginner-level content
- Duplicate stories from different sources
- Personal blogs without significant news

For each categorized item, write a 1-2 sentence summary explaining its significance. Be specific about what changed, was released, or was announced.`,

        messages: [{
          role: 'user',
          content: `Analyze these AI/tech items and categorize them by importance. Return ONLY a JSON response with this exact structure:

{
  "breaking": [
    {
      "title": "Original title",
      "url": "URL",
      "source": "source type",
      "summary": "1-2 sentence explanation of why this matters"
    }
  ],
  "notable": [
    {
      "title": "Original title", 
      "url": "URL",
      "source": "source type",
      "summary": "1-2 sentence explanation of significance"
    }
  ],
  "trending": [
    {
      "title": "Original title",
      "url": "URL", 
      "source": "source type",
      "summary": "1-2 sentence explanation"
    }
  ]
}

Items to analyze:

${itemsText}`
        }]
      });

      const responseText = message.content[0].text;
      
      // Extract JSON from response
      let analysisResult;
      try {
        // Try to find JSON in the response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          analysisResult = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('No JSON found in Claude response');
        }
      } catch (parseError) {
        console.warn('⚠️ Failed to parse Claude JSON response, using fallback analysis');
        analysisResult = this.fallbackAnalysis(topItems);
      }

      // Validate and clean the response
      const cleanedResult = this.validateAndCleanAnalysis(analysisResult, topItems);
      
      console.log(`✅ Analysis complete: ${cleanedResult.breaking.length} breaking, ${cleanedResult.notable.length} notable, ${cleanedResult.trending.length} trending`);
      
      return {
        ...cleanedResult,
        total_items: items.length,
        signal_items: cleanedResult.breaking.length + cleanedResult.notable.length + cleanedResult.trending.length
      };

    } catch (error) {
      console.error('❌ Analysis error:', error.message);
      
      // Fallback to simple signal score based categorization
      return this.fallbackAnalysis(items);
    }
  }

  getItemDescription(item) {
    if (item.description) return item.description.substring(0, 200);
    
    switch (item.source) {
      case 'github':
        return `${item.language || 'Unknown'} project with ${item.stars || 0} stars`;
      case 'hn':
        return `Hacker News discussion with ${item.points} points`;
      case 'reddit':
        return `Reddit post on r/${item.subreddit} with ${item.score} upvotes`;
      case 'blog':
        return `Blog post from ${item.org}`;
      default:
        return 'No description available';
    }
  }

  validateAndCleanAnalysis(result, originalItems) {
    const cleaned = {
      breaking: [],
      notable: [],
      trending: []
    };

    // Create a map for quick URL lookups
    const itemMap = new Map();
    originalItems.forEach(item => {
      itemMap.set(item.url, item);
    });

    // Validate each category
    ['breaking', 'notable', 'trending'].forEach(category => {
      if (result[category] && Array.isArray(result[category])) {
        cleaned[category] = result[category]
          .filter(item => item && item.url && item.title && item.summary)
          .map(item => {
            const originalItem = itemMap.get(item.url);
            return {
              title: item.title.substring(0, 200),
              url: item.url,
              source: item.source || (originalItem ? originalItem.source : 'unknown'),
              summary: item.summary.substring(0, 300),
              original_score: originalItem ? originalItem.signal_score : 0
            };
          })
          .slice(0, category === 'breaking' ? 3 : 6); // Enforce limits
      }
    });

    return cleaned;
  }

  fallbackAnalysis(items) {
    console.log('🔄 Using fallback analysis based on signal scores...');
    
    const sortedItems = items
      .sort((a, b) => b.signal_score - a.signal_score)
      .slice(0, 50);

    const breaking = sortedItems
      .filter(item => item.signal_score >= 8)
      .slice(0, 3)
      .map(item => ({
        title: item.title,
        url: item.url,
        source: item.source,
        summary: this.generateFallbackSummary(item),
        original_score: item.signal_score
      }));

    const notable = sortedItems
      .filter(item => item.signal_score >= 5 && item.signal_score < 8)
      .slice(0, 6)
      .map(item => ({
        title: item.title,
        url: item.url,
        source: item.source,
        summary: this.generateFallbackSummary(item),
        original_score: item.signal_score
      }));

    const trending = sortedItems
      .filter(item => item.signal_score >= 3 && item.signal_score < 5)
      .slice(0, 6)
      .map(item => ({
        title: item.title,
        url: item.url,
        source: item.source,
        summary: this.generateFallbackSummary(item),
        original_score: item.signal_score
      }));

    return {
      breaking,
      notable,
      trending,
      total_items: items.length,
      signal_items: breaking.length + notable.length + trending.length
    };
  }

  generateFallbackSummary(item) {
    const source = item.source;
    
    if (source === 'github') {
      return `GitHub ${item.type} with ${item.signal_score}/10 signal score from ${item.org || 'unknown org'}.`;
    } else if (source === 'hn') {
      return `Hacker News story with ${item.points} points and ${item.comments} comments.`;
    } else if (source === 'reddit') {
      return `Popular Reddit post on r/${item.subreddit} with ${item.score} upvotes.`;
    } else if (source === 'blog') {
      return `New blog post from ${item.org} published recently.`;
    } else {
      return `High-signal item from ${source} worth reviewing.`;
    }
  }
}

module.exports = Analyzer;
const axios = require('axios');

class Messenger {
  constructor() {
    this.botToken = process.env.TELEGRAM_BOT_TOKEN;
    this.chatId = process.env.TELEGRAM_CHAT_ID;
    
    if (!this.botToken || !this.chatId) {
      throw new Error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID environment variables');
    }
  }

  async sendSummary(analysis, isDryRun = false) {
    try {
      const message = this.formatMessage(analysis);
      
      if (isDryRun) {
        console.log('\n' + '='.repeat(60));
        console.log('DRY RUN - TELEGRAM MESSAGE PREVIEW:');
        console.log('='.repeat(60));
        console.log(message);
        console.log('='.repeat(60));
        return { success: true, dry_run: true };
      }

      // Split message if too long for Telegram (4096 char limit)
      const messages = this.splitMessage(message);
      
      for (let i = 0; i < messages.length; i++) {
        await this.sendTelegramMessage(messages[i]);
        
        // Small delay between messages to avoid rate limits
        if (i < messages.length - 1) {
          await this.delay(1000);
        }
      }

      console.log(`✅ Summary sent to Telegram (${messages.length} message${messages.length > 1 ? 's' : ''})`);
      return { success: true, messages_sent: messages.length };

    } catch (error) {
      console.error('❌ Failed to send Telegram message:', error.message);
      return { success: false, error: error.message };
    }
  }

  formatMessage(analysis) {
    const now = new Date();
    const istTime = new Date(now.getTime() + (5.5 * 60 * 60 * 1000)); // UTC + 5:30
    const timeStr = istTime.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour12: true,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });

    // Calculate next scan time (every 6 hours)
    const nextScan = new Date(now.getTime() + (6 * 60 * 60 * 1000));
    const nextScanIST = new Date(nextScan.getTime() + (5.5 * 60 * 60 * 1000));
    const nextTimeStr = nextScanIST.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour12: true,
      hour: '2-digit',
      minute: '2-digit'
    });

    let message = `🧠 <b>AI Intel Brief — ${timeStr} IST</b>\n\n`;

    // Breaking news section
    if (analysis.breaking && analysis.breaking.length > 0) {
      message += '🔴 <b>BREAKING</b>\n';
      for (const item of analysis.breaking) {
        message += `• <a href="${item.url}">${this.escapeHtml(item.title)}</a> — ${this.escapeHtml(item.summary)}\n`;
      }
      message += '\n';
    }

    // Notable section
    if (analysis.notable && analysis.notable.length > 0) {
      message += '🟡 <b>NOTABLE</b>\n';
      for (const item of analysis.notable) {
        message += `• <a href="${item.url}">${this.escapeHtml(item.title)}</a> — ${this.escapeHtml(item.summary)}\n`;
      }
      message += '\n';
    }

    // Trending section
    if (analysis.trending && analysis.trending.length > 0) {
      message += '🟢 <b>TRENDING</b>\n';
      for (const item of analysis.trending) {
        message += `• <a href="${item.url}">${this.escapeHtml(item.title)}</a> — ${this.escapeHtml(item.summary)}\n`;
      }
      message += '\n';
    }

    // No signal found message
    if (!analysis.breaking?.length && !analysis.notable?.length && !analysis.trending?.length) {
      message += '📭 <b>No significant AI developments detected in this scan.</b>\n\n';
    }

    // Footer with stats
    message += `📊 Scanned: 4 sources | ${analysis.total_items || 0} items | ${analysis.signal_items || 0} signal\n`;
    message += `Next scan: ${nextTimeStr}`;

    return message;
  }

  splitMessage(message) {
    const maxLength = 4000; // Leave some buffer under Telegram's 4096 limit
    
    if (message.length <= maxLength) {
      return [message];
    }

    const messages = [];
    let currentMessage = '';
    const lines = message.split('\n');

    for (const line of lines) {
      if ((currentMessage + line + '\n').length > maxLength) {
        if (currentMessage.trim()) {
          messages.push(currentMessage.trim());
          currentMessage = '';
        }
        
        // If single line is too long, truncate it
        if (line.length > maxLength) {
          messages.push(line.substring(0, maxLength - 20) + '...');
        } else {
          currentMessage = line + '\n';
        }
      } else {
        currentMessage += line + '\n';
      }
    }

    if (currentMessage.trim()) {
      messages.push(currentMessage.trim());
    }

    return messages;
  }

  async sendTelegramMessage(text) {
    const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
    
    const response = await axios.post(url, {
      chat_id: this.chatId,
      text: text,
      parse_mode: 'HTML',
      disable_web_page_preview: false,
      disable_notification: false
    }, {
      timeout: 10000
    });

    return response.data;
  }

  escapeHtml(text) {
    if (!text) return '';
    
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async testConnection() {
    try {
      const url = `https://api.telegram.org/bot${this.botToken}/getMe`;
      const response = await axios.get(url, { timeout: 5000 });
      
      if (response.data.ok) {
        console.log(`✅ Telegram bot connected: @${response.data.result.username}`);
        return true;
      } else {
        console.error('❌ Telegram bot test failed:', response.data);
        return false;
      }
    } catch (error) {
      console.error('❌ Telegram connection test failed:', error.message);
      return false;
    }
  }

  async sendTestMessage() {
    try {
      const testMessage = `🧠 <b>AI Intel Bot Test</b>\n\nConnection test successful!\n\n📊 Bot is ready to send AI intelligence summaries.`;
      
      await this.sendTelegramMessage(testMessage);
      console.log('✅ Test message sent successfully');
      return true;
    } catch (error) {
      console.error('❌ Test message failed:', error.message);
      return false;
    }
  }
}

module.exports = Messenger;
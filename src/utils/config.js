require('dotenv').config();

const config = {
  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN || '',
    enabled: !!process.env.TELEGRAM_BOT_TOKEN,
  },
  discord: {
    token: process.env.DISCORD_BOT_TOKEN || '',
    clientId: process.env.DISCORD_CLIENT_ID || '',
    enabled: !!process.env.DISCORD_BOT_TOKEN,
  },
  x: {
    bearerToken: process.env.X_BEARER_TOKEN || '',
    enabled: !!process.env.X_BEARER_TOKEN,
  },
  coingecko: {
    apiUrl: process.env.COINGECKO_API_URL || 'https://api.coingecko.com/api/v3',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    enabled: !!process.env.OPENAI_API_KEY,
  },
  trackedCoins: (process.env.TRACKED_COINS || 'bitcoin,ethereum,solana').split(',').map(s => s.trim()),
  analysisCron: process.env.ANALYSIS_CRON || '0 */4 * * *',
  language: process.env.BOT_LANGUAGE || 'zh',
  logLevel: process.env.LOG_LEVEL || 'info',
};

module.exports = config;

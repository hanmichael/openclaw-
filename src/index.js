/**
 * OpenClaw — Crypto Market Analysis Bot
 *
 * Entry point: starts Telegram bot, Discord bot, and scheduled analysis.
 */
const config = require('./utils/config');
const logger = require('./utils/logger');
const telegramBot = require('./bots/telegramBot');
const discordBot = require('./bots/discordBot');
const scheduler = require('./services/scheduler');

async function main() {
  logger.info('=== OpenClaw Crypto Analysis Bot ===');
  logger.info(`Tracked coins: ${config.trackedCoins.join(', ')}`);
  logger.info(`Language: ${config.language}`);
  logger.info(`AI analysis: ${config.openai.enabled ? 'enabled' : 'disabled (rule-based)'}`);
  logger.info(`X/Twitter API: ${config.x.enabled ? 'enabled' : 'disabled (nitter fallback)'}`);

  // Start bots
  const startPromises = [];

  if (config.telegram.enabled) {
    logger.info('Starting Telegram bot...');
    startPromises.push(telegramBot.start());
  } else {
    logger.warn('Telegram bot not configured — set TELEGRAM_BOT_TOKEN in .env');
  }

  if (config.discord.enabled) {
    logger.info('Starting Discord bot...');
    startPromises.push(discordBot.start());
  } else {
    logger.warn('Discord bot not configured — set DISCORD_BOT_TOKEN in .env');
  }

  if (startPromises.length === 0) {
    logger.error('No bot platform configured! Set at least one of TELEGRAM_BOT_TOKEN or DISCORD_BOT_TOKEN');
    logger.info('You can copy .env.example to .env and fill in your tokens.');
    process.exit(1);
  }

  await Promise.allSettled(startPromises);

  // Start scheduler
  scheduler.startScheduler(
    config.telegram.enabled ? telegramBot.sendToChat : null,
    config.discord.enabled ? discordBot.sendToChannel : null,
  );

  logger.info('OpenClaw is running! Press Ctrl+C to stop.');
}

// Graceful shutdown
function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down...`);
  telegramBot.stop();
  discordBot.stop();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

main().catch(err => {
  logger.error(`Fatal error: ${err.message}`);
  process.exit(1);
});

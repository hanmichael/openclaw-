/**
 * Scheduled task runner — periodically fetches data, runs analysis,
 * and pushes reports to subscribed channels.
 */
const cron = require('node-cron');
const config = require('../utils/config');
const logger = require('../utils/logger');
const { analysisReport } = require('../utils/formatter');
const marketData = require('./marketData');
const xScraper = require('./xScraper');
const analyzer = require('./analyzer');

// Stores: { platform: { channelId: true } }
const subscribers = {
  telegram: {},
  discord: {},
};

function subscribe(platform, channelId) {
  if (!subscribers[platform]) return false;
  subscribers[platform][channelId] = true;
  logger.info(`${platform} channel ${channelId} subscribed to auto-reports`);
  return true;
}

function unsubscribe(platform, channelId) {
  if (subscribers[platform]) {
    delete subscribers[platform][channelId];
  }
}

/**
 * Run analysis and return formatted report text.
 */
async function generateReport() {
  const [coins, tweetMap, fgi] = await Promise.all([
    marketData.getMarketData(),
    xScraper.fetchTweetsForCoins(config.trackedCoins),
    marketData.getFearGreedIndex(),
  ]);

  const analysis = await analyzer.analyze(coins, tweetMap, fgi);
  if (fgi) {
    analysis.summary = (analysis.summary || '') +
      `\n📈 恐惧贪婪指数: ${fgi.value} (${fgi.value_classification})`;
  }

  return analysisReport(analysis, config.language);
}

/**
 * Broadcast report to all subscribers.
 * @param {Function} telegramSend  (chatId, text) => void
 * @param {Function} discordSend   (channelId, text) => void
 */
function startScheduler(telegramSend, discordSend) {
  const schedule = config.analysisCron;

  if (!cron.validate(schedule)) {
    logger.error(`Invalid cron schedule: ${schedule}`);
    return;
  }

  cron.schedule(schedule, async () => {
    logger.info('Scheduled analysis triggered');
    try {
      const report = await generateReport();

      // Send to Telegram subscribers
      for (const chatId of Object.keys(subscribers.telegram)) {
        if (telegramSend) telegramSend(chatId, report);
      }

      // Send to Discord subscribers
      for (const channelId of Object.keys(subscribers.discord)) {
        if (discordSend) discordSend(channelId, report);
      }

      logger.info('Scheduled report broadcast complete');
    } catch (err) {
      logger.error(`Scheduled analysis failed: ${err.message}`);
    }
  });

  logger.info(`Scheduler started with cron: ${schedule}`);
}

module.exports = {
  subscribe,
  unsubscribe,
  generateReport,
  startScheduler,
};

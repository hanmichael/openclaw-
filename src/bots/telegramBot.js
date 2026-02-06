/**
 * Telegram bot using Telegraf.
 *
 * Commands:
 *  /start     — Welcome message
 *  /price     — Current prices for tracked coins
 *  /analyze   — Full AI analysis
 *  /trending  — Trending coins
 *  /fear      — Fear & Greed Index
 *  /track <coin> — Add coin to track
 *  /help      — Command list
 */
const { Telegraf } = require('telegraf');
const config = require('../utils/config');
const logger = require('../utils/logger');
const { marketReport, analysisReport } = require('../utils/formatter');
const marketData = require('../services/marketData');
const xScraper = require('../services/xScraper');
const analyzer = require('../services/analyzer');

let bot = null;

function create() {
  if (!config.telegram.enabled) {
    logger.warn('Telegram bot disabled (no TELEGRAM_BOT_TOKEN)');
    return null;
  }

  bot = new Telegraf(config.telegram.token);

  // ── /start ──
  bot.start(ctx => {
    const lang = config.language;
    const isZh = lang === 'zh';
    ctx.reply(
      isZh
        ? '🐾 欢迎使用 OpenClaw 加密市场分析机器人！\n\n'
          + '可用命令:\n'
          + '/price - 查看实时行情\n'
          + '/analyze - AI智能分析\n'
          + '/trending - 热门币种\n'
          + '/fear - 恐惧贪婪指数\n'
          + '/track <coin> - 添加追踪币种\n'
          + '/help - 帮助信息\n\n'
          + '输入任意币种名称也可以快速查询！'
        : '🐾 Welcome to OpenClaw Crypto Analysis Bot!\n\n'
          + 'Commands:\n'
          + '/price - Market prices\n'
          + '/analyze - AI analysis\n'
          + '/trending - Trending coins\n'
          + '/fear - Fear & Greed Index\n'
          + '/track <coin> - Track a coin\n'
          + '/help - Help'
    );
  });

  // ── /help ──
  bot.help(ctx => {
    ctx.reply(
      '🐾 OpenClaw 命令列表:\n\n'
      + '/price — 查看追踪币种实时行情\n'
      + '/analyze — 获取AI智能分析报告（含X社交情绪）\n'
      + '/trending — 当前热门币种\n'
      + '/fear — 恐惧贪婪指数\n'
      + '/track <coin> — 添加追踪币种（如 /track cardano）\n'
      + '/ask <问题> — 向AI提问加密相关问题\n'
    );
  });

  // ── /price ──
  bot.command('price', async ctx => {
    try {
      await ctx.reply('⏳ 正在获取行情数据...');
      const data = await marketData.getMarketData();
      ctx.reply(marketReport(data, config.language));
    } catch (err) {
      logger.error(`Telegram /price error: ${err.message}`);
      ctx.reply('❌ 获取行情失败，请稍后重试。');
    }
  });

  // ── /analyze ──
  bot.command('analyze', async ctx => {
    try {
      await ctx.reply('🔍 正在分析市场数据和社交情绪，请稍候...');

      const [coins, tweetMap, fgi] = await Promise.all([
        marketData.getMarketData(),
        xScraper.fetchTweetsForCoins(config.trackedCoins),
        marketData.getFearGreedIndex(),
      ]);

      const analysis = await analyzer.analyze(coins, tweetMap, fgi);

      // Add Fear & Greed if available
      if (fgi) {
        const fgiLine = `\n📈 恐惧贪婪指数: ${fgi.value} (${fgi.value_classification})`;
        analysis.summary = (analysis.summary || '') + fgiLine;
      }

      ctx.reply(analysisReport(analysis, config.language));
    } catch (err) {
      logger.error(`Telegram /analyze error: ${err.message}`);
      ctx.reply('❌ 分析失败，请稍后重试。');
    }
  });

  // ── /trending ──
  bot.command('trending', async ctx => {
    try {
      await ctx.reply('⏳ 正在获取热门币种...');
      const trending = await marketData.getTrending();
      if (!trending.length) {
        return ctx.reply('暂无热门币种数据。');
      }
      const lines = ['🔥 当前热门币种:', '─'.repeat(30)];
      trending.slice(0, 10).forEach((coin, i) => {
        lines.push(`${i + 1}. ${coin.name} (${coin.symbol}) — 市值排名 #${coin.market_cap_rank || 'N/A'}`);
      });
      ctx.reply(lines.join('\n'));
    } catch (err) {
      logger.error(`Telegram /trending error: ${err.message}`);
      ctx.reply('❌ 获取热门币种失败。');
    }
  });

  // ── /fear ──
  bot.command('fear', async ctx => {
    try {
      const fgi = await marketData.getFearGreedIndex();
      if (!fgi) return ctx.reply('暂无恐惧贪婪指数数据。');

      const bar = '█'.repeat(Math.round(fgi.value / 5)) + '░'.repeat(20 - Math.round(fgi.value / 5));
      ctx.reply(
        `📈 恐惧贪婪指数\n\n`
        + `数值: ${fgi.value}/100\n`
        + `状态: ${fgi.value_classification}\n`
        + `[${bar}]\n\n`
        + `0 = 极度恐惧 → 可能是买入机会\n`
        + `100 = 极度贪婪 → 可能需要谨慎`
      );
    } catch (err) {
      ctx.reply('❌ 获取恐惧贪婪指数失败。');
    }
  });

  // ── /track <coin> ──
  bot.command('track', ctx => {
    const coin = ctx.message.text.split(' ').slice(1).join(' ').trim().toLowerCase();
    if (!coin) return ctx.reply('用法: /track <coin_id>\n例如: /track cardano');
    if (!config.trackedCoins.includes(coin)) {
      config.trackedCoins.push(coin);
      ctx.reply(`✅ 已添加 ${coin} 到追踪列表。当前追踪: ${config.trackedCoins.join(', ')}`);
    } else {
      ctx.reply(`ℹ️ ${coin} 已在追踪列表中。`);
    }
  });

  // ── Quick coin lookup via plain text ──
  bot.on('text', async ctx => {
    const text = ctx.message.text.trim().toLowerCase();
    if (text.startsWith('/')) return; // skip unhandled commands

    // Check if user typed a coin name or symbol
    const symbolMap = {
      btc: 'bitcoin', eth: 'ethereum', sol: 'solana',
      doge: 'dogecoin', xrp: 'ripple', ada: 'cardano',
      dot: 'polkadot', avax: 'avalanche', bnb: 'binancecoin',
      matic: 'polygon', link: 'chainlink',
    };
    const coinId = symbolMap[text] || text;

    try {
      const data = await marketData.getMarketData([coinId]);
      if (data && data.length > 0) {
        ctx.reply(marketReport(data, config.language));
      }
    } catch {
      // Silently ignore — not every message is a coin query
    }
  });

  logger.info('Telegram bot created');
  return bot;
}

async function start() {
  if (!bot) create();
  if (!bot) return;

  try {
    await bot.launch();
    logger.info('Telegram bot started');
  } catch (err) {
    logger.error(`Telegram bot failed to start: ${err.message}`);
  }
}

function stop() {
  if (bot) {
    bot.stop('SIGTERM');
    logger.info('Telegram bot stopped');
  }
}

/**
 * Send a message to a specific chat (used by scheduled tasks).
 */
async function sendToChat(chatId, text) {
  if (!bot) return;
  try {
    await bot.telegram.sendMessage(chatId, text);
  } catch (err) {
    logger.error(`Failed to send Telegram message: ${err.message}`);
  }
}

module.exports = { create, start, stop, sendToChat };

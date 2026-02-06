/**
 * Discord bot using discord.js v14.
 *
 * Slash commands:
 *  /price     — Current prices
 *  /analyze   — Full AI analysis
 *  /trending  — Trending coins
 *  /fear      — Fear & Greed Index
 *  /track     — Add coin to track
 */
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
} = require('discord.js');
const config = require('../utils/config');
const logger = require('../utils/logger');
const { marketReport, analysisReport } = require('../utils/formatter');
const marketData = require('../services/marketData');
const xScraper = require('../services/xScraper');
const analyzer = require('../services/analyzer');

let client = null;

// ──────────────── Slash command definitions ────────────────

const commands = [
  new SlashCommandBuilder()
    .setName('price')
    .setDescription('查看追踪币种实时行情 / View tracked coin prices'),
  new SlashCommandBuilder()
    .setName('analyze')
    .setDescription('AI智能分析报告 / AI market analysis report'),
  new SlashCommandBuilder()
    .setName('trending')
    .setDescription('热门币种 / Trending coins'),
  new SlashCommandBuilder()
    .setName('fear')
    .setDescription('恐惧贪婪指数 / Fear & Greed Index'),
  new SlashCommandBuilder()
    .setName('track')
    .setDescription('添加追踪币种 / Add coin to track')
    .addStringOption(opt =>
      opt.setName('coin').setDescription('Coin ID (e.g. cardano)').setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName('ask')
    .setDescription('查询单个币种 / Query a single coin')
    .addStringOption(opt =>
      opt.setName('coin').setDescription('Coin ID or symbol (e.g. btc, ethereum)').setRequired(true)
    ),
];

// ──────────────── Register slash commands ────────────────

async function registerCommands() {
  if (!config.discord.clientId) {
    logger.warn('Discord CLIENT_ID not set, skipping slash command registration');
    return;
  }
  const rest = new REST({ version: '10' }).setToken(config.discord.token);
  try {
    await rest.put(Routes.applicationCommands(config.discord.clientId), {
      body: commands.map(c => c.toJSON()),
    });
    logger.info('Discord slash commands registered');
  } catch (err) {
    logger.error(`Failed to register Discord commands: ${err.message}`);
  }
}

// ──────────────── Helper: split long messages ────────────────

function splitMessage(text, maxLen = 2000) {
  if (text.length <= maxLen) return [text];
  const parts = [];
  let remaining = text;
  while (remaining.length > 0) {
    let splitAt = remaining.lastIndexOf('\n', maxLen);
    if (splitAt <= 0) splitAt = maxLen;
    parts.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }
  return parts;
}

// ──────────────── Command handlers ────────────────

const handlers = {
  async price(interaction) {
    await interaction.deferReply();
    try {
      const data = await marketData.getMarketData();
      const report = marketReport(data, config.language);
      const parts = splitMessage(report);
      await interaction.editReply(parts[0]);
      for (let i = 1; i < parts.length; i++) {
        await interaction.followUp(parts[i]);
      }
    } catch (err) {
      logger.error(`Discord /price error: ${err.message}`);
      await interaction.editReply('❌ 获取行情失败，请稍后重试。');
    }
  },

  async analyze(interaction) {
    await interaction.deferReply();
    try {
      const [coins, tweetMap, fgi] = await Promise.all([
        marketData.getMarketData(),
        xScraper.fetchTweetsForCoins(config.trackedCoins),
        marketData.getFearGreedIndex(),
      ]);

      const analysis = await analyzer.analyze(coins, tweetMap, fgi);
      if (fgi) {
        analysis.summary = (analysis.summary || '') + `\n📈 恐惧贪婪指数: ${fgi.value} (${fgi.value_classification})`;
      }

      const report = analysisReport(analysis, config.language);
      const parts = splitMessage(report);
      await interaction.editReply(parts[0]);
      for (let i = 1; i < parts.length; i++) {
        await interaction.followUp(parts[i]);
      }
    } catch (err) {
      logger.error(`Discord /analyze error: ${err.message}`);
      await interaction.editReply('❌ 分析失败，请稍后重试。');
    }
  },

  async trending(interaction) {
    await interaction.deferReply();
    try {
      const trending = await marketData.getTrending();
      if (!trending.length) {
        return interaction.editReply('暂无热门币种数据。');
      }

      const embed = new EmbedBuilder()
        .setTitle('🔥 热门币种 / Trending Coins')
        .setColor(0xff6600)
        .setTimestamp();

      trending.slice(0, 10).forEach((coin, i) => {
        embed.addFields({
          name: `${i + 1}. ${coin.name} (${coin.symbol})`,
          value: `市值排名: #${coin.market_cap_rank || 'N/A'}`,
          inline: true,
        });
      });

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      logger.error(`Discord /trending error: ${err.message}`);
      await interaction.editReply('❌ 获取热门币种失败。');
    }
  },

  async fear(interaction) {
    await interaction.deferReply();
    try {
      const fgi = await marketData.getFearGreedIndex();
      if (!fgi) return interaction.editReply('暂无恐惧贪婪指数数据。');

      const bar = '█'.repeat(Math.round(fgi.value / 5)) + '░'.repeat(20 - Math.round(fgi.value / 5));
      const embed = new EmbedBuilder()
        .setTitle('📈 恐惧贪婪指数 / Fear & Greed Index')
        .setColor(fgi.value > 50 ? 0x00ff00 : 0xff0000)
        .addFields(
          { name: '数值', value: `${fgi.value}/100`, inline: true },
          { name: '状态', value: fgi.value_classification, inline: true },
          { name: '图表', value: `\`[${bar}]\`` },
        )
        .setFooter({ text: '0=极度恐惧 → 买入机会 | 100=极度贪婪 → 需要谨慎' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (err) {
      await interaction.editReply('❌ 获取恐惧贪婪指数失败。');
    }
  },

  async track(interaction) {
    const coin = interaction.options.getString('coin').toLowerCase();
    if (!config.trackedCoins.includes(coin)) {
      config.trackedCoins.push(coin);
      await interaction.reply(`✅ 已添加 **${coin}** 到追踪列表。\n当前追踪: ${config.trackedCoins.join(', ')}`);
    } else {
      await interaction.reply(`ℹ️ **${coin}** 已在追踪列表中。`);
    }
  },

  async ask(interaction) {
    await interaction.deferReply();
    const input = interaction.options.getString('coin').toLowerCase();
    const symbolMap = {
      btc: 'bitcoin', eth: 'ethereum', sol: 'solana',
      doge: 'dogecoin', xrp: 'ripple', ada: 'cardano',
    };
    const coinId = symbolMap[input] || input;

    try {
      const data = await marketData.getMarketData([coinId]);
      if (data && data.length > 0) {
        await interaction.editReply(marketReport(data, config.language));
      } else {
        await interaction.editReply(`未找到币种: ${input}`);
      }
    } catch (err) {
      await interaction.editReply(`❌ 查询失败: ${err.message}`);
    }
  },
};

// ──────────────── Bot lifecycle ────────────────

function create() {
  if (!config.discord.enabled) {
    logger.warn('Discord bot disabled (no DISCORD_BOT_TOKEN)');
    return null;
  }

  client = new Client({
    intents: [GatewayIntentBits.Guilds],
  });

  client.once('ready', () => {
    logger.info(`Discord bot logged in as ${client.user.tag}`);
    registerCommands();
  });

  client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    const handler = handlers[interaction.commandName];
    if (handler) {
      try {
        await handler(interaction);
      } catch (err) {
        logger.error(`Discord command error: ${err.message}`);
        const reply = { content: '❌ 命令执行失败', ephemeral: true };
        if (interaction.deferred) await interaction.editReply(reply.content);
        else await interaction.reply(reply);
      }
    }
  });

  logger.info('Discord bot created');
  return client;
}

async function start() {
  if (!client) create();
  if (!client) return;

  try {
    await client.login(config.discord.token);
  } catch (err) {
    logger.error(`Discord bot failed to start: ${err.message}`);
  }
}

function stop() {
  if (client) {
    client.destroy();
    logger.info('Discord bot stopped');
  }
}

/**
 * Send a message to a specific channel (used by scheduled tasks).
 */
async function sendToChannel(channelId, text) {
  if (!client) return;
  try {
    const channel = await client.channels.fetch(channelId);
    if (channel) {
      const parts = splitMessage(text);
      for (const part of parts) {
        await channel.send(part);
      }
    }
  } catch (err) {
    logger.error(`Failed to send Discord message: ${err.message}`);
  }
}

module.exports = { create, start, stop, sendToChannel };

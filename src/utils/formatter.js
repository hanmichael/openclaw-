/**
 * Format helpers for bot messages.
 */

const COIN_EMOJI = {
  bitcoin: '₿',
  ethereum: 'Ξ',
  solana: '◎',
  dogecoin: 'Ð',
};

function formatUSD(value) {
  if (value == null) return 'N/A';
  if (value >= 1) return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${value.toPrecision(4)}`;
}

function formatPercent(value) {
  if (value == null) return 'N/A';
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

function formatMarketCap(value) {
  if (value == null) return 'N/A';
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  return formatUSD(value);
}

function coinIcon(coinId) {
  return COIN_EMOJI[coinId] || '🪙';
}

/**
 * Build a single-coin price summary line.
 */
function priceLine(coin) {
  const icon = coinIcon(coin.id);
  const name = coin.name || coin.id;
  const price = formatUSD(coin.current_price);
  const change24h = formatPercent(coin.price_change_percentage_24h);
  const change7d = formatPercent(coin.price_change_percentage_7d_in_currency);
  return `${icon} ${name} (${coin.symbol?.toUpperCase()})  ${price}  24h: ${change24h}  7d: ${change7d}`;
}

/**
 * Build full market report text.
 */
function marketReport(coins, lang = 'zh') {
  const isZh = lang === 'zh';
  const title = isZh ? '📊 加密市场行情概览' : '📊 Crypto Market Overview';
  const lines = [title, '─'.repeat(36)];

  for (const coin of coins) {
    lines.push(priceLine(coin));
    lines.push(`   市值: ${formatMarketCap(coin.market_cap)}  |  24h量: ${formatMarketCap(coin.total_volume)}`);
  }

  lines.push('─'.repeat(36));
  lines.push(isZh ? `⏰ 更新时间: ${new Date().toLocaleString('zh-CN')}` : `⏰ Updated: ${new Date().toISOString()}`);
  return lines.join('\n');
}

/**
 * Format analysis result for chat output.
 */
function analysisReport(analysis, lang = 'zh') {
  const isZh = lang === 'zh';
  const lines = [];

  lines.push(isZh ? '🤖 AI 市场分析报告' : '🤖 AI Market Analysis Report');
  lines.push('═'.repeat(36));

  if (analysis.summary) {
    lines.push('');
    lines.push(isZh ? '📋 综合摘要:' : '📋 Summary:');
    lines.push(analysis.summary);
  }

  if (analysis.coins && analysis.coins.length) {
    for (const c of analysis.coins) {
      lines.push('');
      lines.push(`── ${c.name} ──`);
      if (c.trend) lines.push(`${isZh ? '趋势' : 'Trend'}: ${c.trend}`);
      if (c.sentiment) lines.push(`${isZh ? '情绪' : 'Sentiment'}: ${c.sentiment}`);
      if (c.recommendation) lines.push(`${isZh ? '建议' : 'Recommendation'}: ${c.recommendation}`);
      if (c.reason) lines.push(`${isZh ? '理由' : 'Reason'}: ${c.reason}`);
    }
  }

  if (analysis.risk_warning) {
    lines.push('');
    lines.push(isZh ? '⚠️ 风险提示:' : '⚠️ Risk Warning:');
    lines.push(analysis.risk_warning);
  }

  lines.push('');
  lines.push('═'.repeat(36));
  lines.push(isZh
    ? '⚠️ 以上分析仅供参考，不构成投资建议。投资有风险，入市需谨慎。'
    : '⚠️ For reference only. Not financial advice. DYOR.');

  return lines.join('\n');
}

module.exports = {
  formatUSD,
  formatPercent,
  formatMarketCap,
  coinIcon,
  priceLine,
  marketReport,
  analysisReport,
};

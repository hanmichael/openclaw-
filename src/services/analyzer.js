/**
 * AI-powered market analysis engine.
 *
 * Two modes:
 *  1. OpenAI (GPT) — if OPENAI_API_KEY is set.
 *  2. Rule-based fallback — built-in heuristics.
 */
const axios = require('axios');
const config = require('../utils/config');
const logger = require('../utils/logger');
const { quickSentiment } = require('./xScraper');

// ──────────────── Rule-based analysis ────────────────

function ruleBasedAnalysis(marketData, tweetMap) {
  const coins = marketData.map(coin => {
    const tweets = tweetMap[coin.id] || [];
    const sentiment = quickSentiment(tweets);
    const change24h = coin.price_change_percentage_24h || 0;
    const change7d = coin.price_change_percentage_7d_in_currency || 0;

    // Scoring: combine price momentum + social sentiment
    let score = 0;

    // Price momentum (weight: 60%)
    if (change24h > 5) score += 2;
    else if (change24h > 2) score += 1;
    else if (change24h < -5) score -= 2;
    else if (change24h < -2) score -= 1;

    if (change7d > 10) score += 1.5;
    else if (change7d > 5) score += 0.5;
    else if (change7d < -10) score -= 1.5;
    else if (change7d < -5) score -= 0.5;

    // Social sentiment (weight: 40%)
    score += sentiment.score * 2;

    // Determine trend
    let trend, recommendation, reason;
    if (score >= 2) {
      trend = '🟢 强势上涨';
      recommendation = '可考虑适量买入，但注意设置止损';
      reason = `24h涨幅${change24h.toFixed(1)}%，社交情绪${sentiment.label}（${sentiment.count}条推文）`;
    } else if (score >= 0.5) {
      trend = '🟡 温和看涨';
      recommendation = '观望为主，等待回调或突破确认后再入场';
      reason = `短期偏多，24h变化${change24h.toFixed(1)}%，市场情绪偏正面`;
    } else if (score <= -2) {
      trend = '🔴 强势下跌';
      recommendation = '建议规避或轻仓，等待企稳信号';
      reason = `24h跌幅${change24h.toFixed(1)}%，社交情绪${sentiment.label}，恐慌情绪蔓延`;
    } else if (score <= -0.5) {
      trend = '🟠 温和看跌';
      recommendation = '谨慎操作，不宜追涨';
      reason = `短期偏空，24h变化${change24h.toFixed(1)}%，市场情绪偏负面`;
    } else {
      trend = '⚪ 横盘震荡';
      recommendation = '观望等待方向明确';
      reason = `多空分歧，24h变化${change24h.toFixed(1)}%，无明显方向信号`;
    }

    return {
      name: `${coin.name} (${coin.symbol?.toUpperCase()})`,
      trend,
      sentiment: `${sentiment.label} (${sentiment.count} tweets)`,
      recommendation,
      reason,
    };
  });

  // Overall summary
  const avgChange = marketData.reduce((s, c) => s + (c.price_change_percentage_24h || 0), 0) / marketData.length;
  let summary;
  if (avgChange > 3) summary = '市场整体处于上涨趋势，多数币种表现强势，但注意追高风险。';
  else if (avgChange > 0) summary = '市场温和偏多，部分币种有上涨动能，建议精选标的。';
  else if (avgChange > -3) summary = '市场偏弱震荡，观望为主，等待明确信号。';
  else summary = '市场整体下跌，建议控制仓位，防范进一步回调风险。';

  return {
    summary,
    coins,
    risk_warning: '加密市场波动极大，以上分析基于历史数据和社交情绪，不能预测未来走势。请根据自身风险承受能力做出投资决策。',
    generated_at: new Date().toISOString(),
    method: 'rule_based',
  };
}

// ──────────────── OpenAI analysis ────────────────

async function aiAnalysis(marketData, tweetMap, fgi) {
  const coinSummaries = marketData.map(coin => {
    const tweets = tweetMap[coin.id] || [];
    const sentiment = quickSentiment(tweets);
    const topTweets = tweets
      .sort((a, b) => (b.likes + b.retweets) - (a.likes + a.retweets))
      .slice(0, 5)
      .map(t => t.text.slice(0, 200));

    return {
      name: coin.name,
      symbol: coin.symbol,
      price: coin.current_price,
      change_24h: coin.price_change_percentage_24h,
      change_7d: coin.price_change_percentage_7d_in_currency,
      market_cap: coin.market_cap,
      volume_24h: coin.total_volume,
      social_sentiment: sentiment.label,
      tweet_count: sentiment.count,
      sample_tweets: topTweets,
    };
  });

  const prompt = `你是一个专业的加密货币市场分析师。请基于以下市场数据和社交媒体情绪，给出详细的中文分析报告。

## 市场数据
${JSON.stringify(coinSummaries, null, 2)}

## 恐惧贪婪指数
${fgi ? `当前值: ${fgi.value} (${fgi.value_classification})` : '暂无数据'}

请按照以下JSON格式输出（不要输出其他内容）:
{
  "summary": "50字以内的市场总体概述",
  "coins": [
    {
      "name": "币种名",
      "trend": "趋势判断（用emoji+文字）",
      "sentiment": "情绪描述",
      "recommendation": "操作建议",
      "reason": "理由说明"
    }
  ],
  "risk_warning": "风险提示"
}`;

  try {
    const { data } = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model: config.openai.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.3,
        max_tokens: 2000,
      },
      {
        headers: {
          Authorization: `Bearer ${config.openai.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 30_000,
      }
    );

    const content = data.choices?.[0]?.message?.content || '';
    // Extract JSON from response (may be wrapped in markdown code block)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('AI response did not contain valid JSON');

    const result = JSON.parse(jsonMatch[0]);
    result.generated_at = new Date().toISOString();
    result.method = 'ai';
    return result;
  } catch (err) {
    logger.error(`AI analysis failed: ${err.message}, falling back to rule-based`);
    return ruleBasedAnalysis(marketData, tweetMap);
  }
}

// ──────────────── Public interface ────────────────

/**
 * Run a full market analysis.
 * @param {Array} marketData  CoinGecko market data
 * @param {Object} tweetMap   { coinId: tweets[] }
 * @param {Object|null} fgi   Fear & Greed Index
 * @returns {Object} Analysis report object
 */
async function analyze(marketData, tweetMap, fgi = null) {
  if (config.openai.enabled) {
    logger.info('Running AI-powered analysis...');
    return aiAnalysis(marketData, tweetMap, fgi);
  }
  logger.info('Running rule-based analysis...');
  return ruleBasedAnalysis(marketData, tweetMap);
}

module.exports = { analyze };

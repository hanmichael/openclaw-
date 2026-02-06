/**
 * X (Twitter) scraper service.
 *
 * Strategy:
 *  1. If X_BEARER_TOKEN is set → use official X API v2 (recent search).
 *  2. Fallback → scrape Nitter (public, no auth needed) or return empty.
 *
 * Exposes a unified `fetchCryptoTweets(query)` interface.
 */
const axios = require('axios');
const cheerio = require('cheerio');
const config = require('../utils/config');
const logger = require('../utils/logger');

// ---------- X API v2 ----------

async function searchWithAPI(query, maxResults = 20) {
  const url = 'https://api.twitter.com/2/tweets/search/recent';
  const { data } = await axios.get(url, {
    headers: { Authorization: `Bearer ${config.x.bearerToken}` },
    params: {
      query: `${query} lang:en -is:retweet`,
      max_results: Math.min(maxResults, 100),
      'tweet.fields': 'created_at,public_metrics,author_id,text',
    },
    timeout: 15_000,
  });

  return (data.data || []).map(t => ({
    id: t.id,
    text: t.text,
    created_at: t.created_at,
    likes: t.public_metrics?.like_count || 0,
    retweets: t.public_metrics?.retweet_count || 0,
    replies: t.public_metrics?.reply_count || 0,
    source: 'x_api',
  }));
}

// ---------- Nitter fallback ----------

const NITTER_INSTANCES = [
  'https://nitter.privacydev.net',
  'https://nitter.poast.org',
];

async function searchWithNitter(query, maxResults = 20) {
  for (const base of NITTER_INSTANCES) {
    try {
      const { data: html } = await axios.get(`${base}/search`, {
        params: { f: 'tweets', q: query },
        timeout: 15_000,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OpenClaw/1.0)' },
      });

      const $ = cheerio.load(html);
      const tweets = [];

      $('.timeline-item .tweet-content').each((i, el) => {
        if (i >= maxResults) return false;
        tweets.push({
          id: String(i),
          text: $(el).text().trim(),
          created_at: null,
          likes: 0,
          retweets: 0,
          replies: 0,
          source: 'nitter',
        });
      });

      if (tweets.length > 0) {
        logger.info(`Nitter (${base}): fetched ${tweets.length} tweets for "${query}"`);
        return tweets;
      }
    } catch (err) {
      logger.warn(`Nitter instance ${base} failed: ${err.message}`);
    }
  }
  return [];
}

// ---------- Public interface ----------

/**
 * Fetch tweets about a crypto topic.
 * @param {string} query  Search keyword, e.g. "$BTC" or "bitcoin".
 * @param {number} maxResults
 * @returns {Promise<Array>} Array of tweet objects.
 */
async function fetchCryptoTweets(query, maxResults = 20) {
  try {
    if (config.x.enabled) {
      return await searchWithAPI(query, maxResults);
    }
    return await searchWithNitter(query, maxResults);
  } catch (err) {
    logger.error(`X scraper failed for "${query}": ${err.message}`);
    return [];
  }
}

/**
 * Fetch tweets for a list of coin symbols.
 * Returns a map: { symbol: tweets[] }
 */
async function fetchTweetsForCoins(coins) {
  const symbolMap = {
    bitcoin: '$BTC',
    ethereum: '$ETH',
    solana: '$SOL',
    dogecoin: '$DOGE',
    ripple: '$XRP',
    cardano: '$ADA',
    polkadot: '$DOT',
    avalanche: '$AVAX',
  };

  const results = {};
  const queries = coins.map(id => ({ id, q: symbolMap[id] || `$${id.toUpperCase()}` }));

  // Fetch in batches of 3 to avoid rate limits
  for (let i = 0; i < queries.length; i += 3) {
    const batch = queries.slice(i, i + 3);
    const batchResults = await Promise.allSettled(
      batch.map(({ q }) => fetchCryptoTweets(q, 15))
    );
    batch.forEach(({ id }, idx) => {
      results[id] = batchResults[idx].status === 'fulfilled' ? batchResults[idx].value : [];
    });
  }

  return results;
}

/**
 * Simple sentiment score from tweet text (-1 to +1).
 */
function quickSentiment(tweets) {
  if (!tweets || tweets.length === 0) return { score: 0, label: 'neutral', count: 0 };

  const bullish = /\b(bull|moon|pump|buy|long|breakout|ath|rocket|gem|100x|hodl|bullish|surge|soar|rally)\b/i;
  const bearish = /\b(bear|dump|sell|short|crash|rug|scam|drop|plunge|bearish|collapse|tank|rekt)\b/i;

  let score = 0;
  for (const t of tweets) {
    const text = t.text || '';
    const weight = 1 + Math.log1p((t.likes || 0) + (t.retweets || 0));
    if (bullish.test(text)) score += weight;
    if (bearish.test(text)) score -= weight;
  }

  const normalized = Math.max(-1, Math.min(1, score / (tweets.length * 2)));
  let label = 'neutral';
  if (normalized > 0.2) label = 'bullish';
  if (normalized > 0.5) label = 'very bullish';
  if (normalized < -0.2) label = 'bearish';
  if (normalized < -0.5) label = 'very bearish';

  return { score: normalized, label, count: tweets.length };
}

module.exports = {
  fetchCryptoTweets,
  fetchTweetsForCoins,
  quickSentiment,
};

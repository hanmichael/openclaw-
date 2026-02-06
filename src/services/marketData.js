/**
 * Market data service — fetches price, volume, market cap from CoinGecko.
 */
const axios = require('axios');
const config = require('../utils/config');
const logger = require('../utils/logger');

const BASE = config.coingecko.apiUrl;

// Simple in-memory cache (key -> { data, ts })
const cache = new Map();
const CACHE_TTL = 60_000; // 60s

function cached(key) {
  const entry = cache.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.data;
  return null;
}

function setCache(key, data) {
  cache.set(key, { data, ts: Date.now() });
}

/**
 * Fetch current prices for tracked coins.
 * Returns array of coin objects from CoinGecko /coins/markets.
 */
async function getMarketData(coinIds = config.trackedCoins) {
  const cacheKey = `market:${coinIds.join(',')}`;
  const hit = cached(cacheKey);
  if (hit) return hit;

  try {
    const { data } = await axios.get(`${BASE}/coins/markets`, {
      params: {
        vs_currency: 'usd',
        ids: coinIds.join(','),
        order: 'market_cap_desc',
        per_page: coinIds.length,
        page: 1,
        sparkline: false,
        price_change_percentage: '1h,24h,7d',
      },
      timeout: 15_000,
    });

    setCache(cacheKey, data);
    logger.info(`Fetched market data for ${data.length} coins`);
    return data;
  } catch (err) {
    logger.error(`Market data fetch failed: ${err.message}`);
    throw err;
  }
}

/**
 * Fetch trending coins.
 */
async function getTrending() {
  const hit = cached('trending');
  if (hit) return hit;

  try {
    const { data } = await axios.get(`${BASE}/search/trending`, { timeout: 15_000 });
    const coins = (data.coins || []).map(c => c.item);
    setCache('trending', coins);
    logger.info(`Fetched ${coins.length} trending coins`);
    return coins;
  } catch (err) {
    logger.error(`Trending fetch failed: ${err.message}`);
    throw err;
  }
}

/**
 * Fetch global market stats.
 */
async function getGlobalStats() {
  const hit = cached('global');
  if (hit) return hit;

  try {
    const { data } = await axios.get(`${BASE}/global`, { timeout: 15_000 });
    setCache('global', data.data);
    return data.data;
  } catch (err) {
    logger.error(`Global stats fetch failed: ${err.message}`);
    throw err;
  }
}

/**
 * Get Fear & Greed Index (alternative.me).
 */
async function getFearGreedIndex() {
  const hit = cached('fgi');
  if (hit) return hit;

  try {
    const { data } = await axios.get('https://api.alternative.me/fng/', {
      params: { limit: 1 },
      timeout: 10_000,
    });
    const fgi = data.data?.[0];
    setCache('fgi', fgi);
    return fgi;
  } catch (err) {
    logger.error(`Fear & Greed index fetch failed: ${err.message}`);
    return null;
  }
}

module.exports = {
  getMarketData,
  getTrending,
  getGlobalStats,
  getFearGreedIndex,
};

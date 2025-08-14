
/**
 * Модуль с вспомогательными инструментами
 * 
 * Содержит утилиты для работы с профилями, прокси и логирования.
 */

const config = require('./config');
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { mkdirSync, existsSync } = require('fs');

// Создание директорий, если они не существуют
if (!existsSync(config.LOGS_DIR)) {
  mkdirSync(config.LOGS_DIR, { recursive: true });
}

if (!existsSync(config.PROFILES_DIR)) {
  mkdirSync(config.PROFILES_DIR, { recursive: true });
}

/**
 * Загружает профиль аккаунта
 * 
 * @param {string} accountId - ID аккаунта
 * @returns {Object|null} Данные профиля или null, если профиль не найден
 */
function loadProfile(accountId) {
  const profilePath = path.join(config.PROFILES_DIR, `${accountId}.json`);
  
  try {
    if (fs.existsSync(profilePath)) {
      const profileData = fs.readFileSync(profilePath, 'utf8');
      return JSON.parse(profileData);
    }
    
    log('warn', `Profile not found for account ${accountId}`);
    return null;
  } catch (error) {
    log('error', `Error loading profile for account ${accountId}`, { error: error.message });
    return null;
  }
}

/**
 * Сохраняет профиль аккаунта
 * 
 * @param {string} accountId - ID аккаунта
 * @param {Object} profileData - Данные профиля
 * @returns {boolean} Успешность операции
 */
function saveProfile(accountId, profileData) {
  const profilePath = path.join(config.PROFILES_DIR, `${accountId}.json`);
  
  try {
    const profileJson = JSON.stringify(profileData, null, 2);
    fs.writeFileSync(profilePath, profileJson, 'utf8');
    log('info', `Profile saved for account ${accountId}`);
    return true;
  } catch (error) {
    log('error', `Error saving profile for account ${accountId}`, { error: error.message });
    return false;
  }
}


async function rotateProxy(accountId) {
  // Get the appropriate proxy configuration
  let proxyConfig;
  
  if (accountId && config.PROXY.accounts && config.PROXY.accounts[accountId]) {
    // Use account-specific proxy if available
    proxyConfig = config.PROXY.accounts[accountId];
    log('info', `Using account-specific proxy configuration for ${accountId}`);
  } else {
    // Fallback to default proxy
    proxyConfig = config.PROXY.default;
    log('info', `Using default proxy configuration${accountId ? ` for ${accountId}` : ''}`);
  }
  
  if (!proxyConfig || !proxyConfig.rotationUrl) {
    log('warn', `No rotation URL provided for ${accountId || 'default'}, skipping proxy rotation`);
    return false;
  }
  
  try {
    log('info', `Rotating proxy IP for ${accountId || 'default'}...`);
    
    const rotationUrl = proxyConfig.rotationUrl;
    const auth = proxyConfig.auth;
    
    const response = await axios.get(rotationUrl, {
      auth: auth ? {
        username: auth.username,
        password: auth.password
      } : undefined
    });
    
    if (response.status === 200) {
      log('info', `Proxy IP rotated successfully for ${accountId || 'default'}`);
      // Give time for IP update
      await sleep(3000);
      return true;
    } else {
      log('warn', `Failed to rotate proxy for ${accountId || 'default'}: ${response.status} ${response.statusText}`);
      return false;
    }
  } catch (error) {
    log('error', `Error rotating proxy for ${accountId || 'default'}`, { error: error.message });
    return false;
  }
}

/**
 * Gets the proxy URL for a specific account
 * 
 * @param {string} accountId - ID of the account (optional, uses default if not provided)
 * @returns {string} URL of the proxy
 */

/**
 * Gets the proxy URL for a specific account
 * 
 * @param {string} accountId - ID of the account (optional, uses default if not provided)
 * @returns {string} URL of the proxy
 */
function getCurrentProxyUrl(accountId) {
  // If no accountId provided or no config, return null
  if (!config.PROXY) {
    return null;
  }
  
  // Determine which proxy configuration to use
  let proxyConfig;
  
  if (accountId && config.PROXY.accounts && config.PROXY.accounts[accountId]) {
    // Use account-specific proxy if available
    proxyConfig = config.PROXY.accounts[accountId];
    log('info', `Using account-specific proxy for ${accountId}`);
  } else {
    // Fallback to default proxy
    proxyConfig = config.PROXY.default;
    log('info', `Using default proxy${accountId ? ` for ${accountId}` : ''}`);
  }
  
  if (!proxyConfig || !proxyConfig.url) {
    return null;
  }
  
  const { url, auth } = proxyConfig;
  
  // Include authentication if provided
  if (auth && auth.username) {
    const authPart = `${auth.username}:${auth.password}@`;
    if (url.includes('://')) {
      const [protocol, rest] = url.split('://');
      return `${protocol}://${authPart}${rest}`;
    } else {
      return `http://${authPart}${url}`;
    }
  }
  
  return url;
}

/**
 * Логирует сообщение
 * 
 * @param {string} type - Тип сообщения ('info', 'warn', 'error')
 * @param {string} message - Текст сообщения
 * @param {Object} data - Дополнительные данные
 */
function log(type, message, data = {}) {
  const timestamp = new Date().toISOString();
  const logLevel = type.toUpperCase();
  
  // Формирование сообщения для консоли
  const consoleMessage = `[${timestamp}] [${logLevel}] ${message}`;
  
  // Вывод в консоль с цветом в зависимости от типа
  switch (type) {
    case 'error':
      console.error('\x1b[31m%s\x1b[0m', consoleMessage, data);
      break;
    case 'warn':
      console.warn('\x1b[33m%s\x1b[0m', consoleMessage, data);
      break;
    default:
      console.log('\x1b[36m%s\x1b[0m', consoleMessage, data);
      break;
  }
  
  // Запись в файл
  try {
    const dataString = JSON.stringify(data);
    const logEntry = `[${timestamp}] [${logLevel}] ${message} ${dataString !== '{}' ? dataString : ''}\n`;
    
    const logFile = path.join(config.LOGS_DIR, `${new Date().toISOString().split('T')[0]}.log`);
    fs.appendFileSync(logFile, logEntry);
  } catch (error) {
    console.error('Failed to write to log file:', error);
  }
}

/**
 * Конвертирует файл cookies в профиль Ulixee Hero
 * 
 * @param {string} cookiesFilePath - Путь к файлу с cookies (JSON формат)
 * @param {string} accountId - ID аккаунта для сохранения профиля
 * @returns {boolean} Успешность операции
 */
function convertCookiesToProfile(cookiesFilePath, accountId) {
  try {
    log('info', `Converting cookies to Hero profile for account ${accountId}`);
    
    // Проверяем существование файла
    if (!fs.existsSync(cookiesFilePath)) {
      log('error', `Cookies file not found: ${cookiesFilePath}`);
      return false;
    }
    
    // Загружаем cookies из файла
    const cookiesData = fs.readFileSync(cookiesFilePath, 'utf8');
    let cookies = JSON.parse(cookiesData);
    
    // Проверяем наличие основных cookies для Badoo
    const hasBadooCookies = cookies.some(cookie => 
      cookie.domain.includes('badoo.com') && 
      cookie.name === 'session'
    );
    
    if (!hasBadooCookies) {
      log('warn', 'No Badoo session cookies found in the file. Profile might not work.');
    }
    
    // Обновляем время истечения для cookies
    cookies = cookies.map(cookie => {
      // Если cookie имеет флаг session: true или expires отсутствует, 
      // устанавливаем expires на 1 год вперед
      if (cookie.session || !cookie.expires) {
        const oneYearFromNow = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
        cookie.expires = oneYearFromNow;
      }
      return cookie;
    });
    
    // Фильтруем только релевантные cookies для Badoo
    const badooCookies = cookies.filter(cookie => 
      cookie.domain.includes('badoo.com') || 
      cookie.domain === '.badoo.com'
    );
    
    log('info', `Found ${badooCookies.length} Badoo cookies`);
    
    // Создаем структуру профиля для Hero
    const heroProfile = {
      cookies: cookies, // используем все cookies, включая Google и другие
      origins: {
        'https://badoo.com': {
          indexedDB: [],
          localStorage: [],
          sessionStorage: []
        }
      }
    };
    
    // Создаем директорию профилей, если она не существует
    if (!fs.existsSync(config.PROFILES_DIR)) {
      fs.mkdirSync(config.PROFILES_DIR, { recursive: true });
    }
    
    // Сохраняем профиль
    const profilePath = path.join(config.PROFILES_DIR, `${accountId}.json`);
    fs.writeFileSync(profilePath, JSON.stringify(heroProfile, null, 2), 'utf8');
    
    log('info', `Successfully converted cookies to Hero profile for account ${accountId}`);
    return true;
  } catch (error) {
    log('error', `Error converting cookies to profile: ${error.message}`, { error });
    return false;
  }
}



/**
 * Пауза выполнения
 * 
 * @param {number} ms - Время паузы в миллисекундах
 * @returns {Promise} Promise, который разрешится через указанное время
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Генерирует случайное число в заданном диапазоне
 * 
 * @param {number} min - Минимальное значение
 * @param {number} max - Максимальное значение
 * @returns {number} Случайное число
 */
function getRandomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Получает случайный интервал из конфигурации
 * 
 * @param {Object} range - Диапазон { min, max }
 * @returns {number} Случайный интервал
 */
function getRandomInterval(range) {
  return getRandomInt(range.min, range.max);
}

module.exports = {
  loadProfile,
  saveProfile,
  rotateProxy,
  getCurrentProxyUrl,
  log,
  sleep,
  getRandomInt,
  getRandomInterval,
  convertCookiesToProfile
};
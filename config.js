require('dotenv').config();
const fs = require('fs');

// =============================================
// Operation Modes Configuration
// =============================================
const OPERATION_MODES = {
  // Navigation
  NAV_TO_DIALOGS: 'operator',
  RETURN_TO_DIALOG_LIST: 'operator',
  NAV_TO_MATCHES: 'operator',
  NAV_TO_PROFILE: 'operator',
  
  // Dialog Interactions
  OPEN_DIALOG: 'operator',
  CLOSE_DIALOG: 'operator',
  SCROLL_DIALOG_LIST: 'auto',
  SELECT_DIALOG: 'operator',
  
  // Message Actions
  INPUT_MESSAGE_TEXT: 'operator',
  SEND_MESSAGE: 'operator',
  EDIT_MESSAGE: 'operator',
  DELETE_MESSAGE: 'operator',
  
  // Profile Actions
  VIEW_PROFILE: 'operator',
  LIKE_PROFILE: 'operator',
  SUPER_LIKE: 'operator',
  REPORT_PROFILE: 'operator',
  
  // Match Actions
  SEND_LIKE: 'auto',
  SEND_SUPER_LIKE: 'auto',
  SEND_MESSAGE_TO_MATCH: 'operator',
  
  // System Actions
  HANDLE_VERIFICATION: 'auto',
  RELOAD_PAGE: 'auto',
  HANDLE_POPUPS: 'auto',
  AUTO_HANDLE_POPUPS: 'auto',
  RECOVER_FROM_ERROR: 'auto',
  
  // Media Actions
  UPLOAD_PHOTO: 'operator',
  DELETE_PHOTO: 'operator',
  
  // Settings
  CHANGE_SETTINGS: 'operator',
  
  // Debug Actions
  TAKE_SCREENSHOT: 'auto',
  COLLECT_LOGS: 'auto'
};

// =============================================
// Database Configuration
// =============================================
const DB_CONFIG = {
  // Use environment variables with fallback to SQLite
  client: process.env.DB_CLIENT || 'sqlite3',
  connection: process.env.DATABASE_URL || {
    filename: process.env.SQLITE_PATH || 'database.sqlite'
  },
  migrations: {
    tableName: 'knex_migrations',
    directory: './migrations'
  },
  pool: {
    min: 2,
    max: 10
  },
  useNullAsDefault: true
};

// Add MySQL specific configuration if using MySQL
if (DB_CONFIG.client === 'mysql2') {
  DB_CONFIG.connection = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'automessenger',
    port: process.env.DB_PORT || 3306,
    charset: 'utf8mb4'
  };
}

// =============================================
// General Configuration
// =============================================
const GENERAL_CONFIG = {
  // File paths
  DATABASE_PATH: 'database.sqlite',
  LOGS_DIR: 'logs/',
  PROFILES_DIR: 'profiles/',
  
  // Account settings
  ACCOUNTS: {
    female: process.env.FEMALE_ACCOUNTS ? process.env.FEMALE_ACCOUNTS.split(',') : ['female1'],
    male: process.env.MALE_ACCOUNTS ? process.env.MALE_ACCOUNTS.split(',') : ['male1']
  },
  
  // Scan settings
  ACCOUNT_SCAN_SETTINGS: {
    fullScanOnNextRun: [],
    fullScanCompleted: []
  },
  
  // Timing settings (in milliseconds)
  TIMINGS: {
    betweenActions: { min: 500, max: 1500 },
    betweenDialogs: { min: 1000, max: 2500 },
    betweenCycles: { min: 30000, max: 60000 },
    waitForElement: 15000,
    errorRetryDelay: 300000,  // 5 minutes
    blockRetryDelay: 900000   // 15 minutes
  },
  
  // Action configuration
  ACTION_CONFIG: {
    openMainPage: true,
    navigateToDialogs: true,
    openDialog: true,
    returnToDialogsList: true,
    sendMessage: true,
    createMatch: true,
    handleCaptcha: false,
    handlePopup: true
  },
  
  // Scroll configuration
  SCROLL_CONFIG: {
    method: 'mousewheel',  // 'instant', 'gradual', 'mousewheel'
    scrollSteps: 25,
    scrollDelay: 300,
    maxScrollAttempts: 15,
    checkMoreThreshold: 3
  },
  
  // Message sending configuration
  MESSAGE_SENDING: {
    method: 'tab'  // 'coordinates' or 'tab'
  },
  
  // Display configuration
  DISPLAY_CONFIG: {
    showBrowser: process.env.SHOW_BROWSER !== 'false',
    showInteractions: process.env.SHOW_INTERACTIONS !== 'false',
    width: 1280,
    height: 800,
    headless: process.env.HEADLESS === 'true'
  }
};

// =============================================
// Proxy Configuration
// =============================================
const PROXY_CONFIG = {
  // Default proxy (fallback)
  default: {
    url: process.env.DEFAULT_PROXY_URL || '',
    auth: {
      username: process.env.DEFAULT_PROXY_USERNAME || '',
      password: process.env.DEFAULT_PROXY_PASSWORD || ''
    },
    rotationUrl: process.env.DEFAULT_PROXY_ROTATION_URL || ''
  },
  
  // Account-specific proxies
  accounts: {
    // Will be populated dynamically based on account names
  }
};

// Initialize account-specific proxies
Object.keys(GENERAL_CONFIG.ACCOUNTS).forEach(gender => {
  GENERAL_CONFIG.ACCOUNTS[gender].forEach(account => {
    const prefix = account.toUpperCase() + '_PROXY_';
    PROXY_CONFIG.accounts[account] = {
      url: process.env[`${prefix}URL`] || '',
      auth: {
        username: process.env[`${prefix}USERNAME`] || '',
        password: process.env[`${prefix}PASSWORD`] || ''
      },
      rotationUrl: process.env[`${prefix}ROTATION_URL`] || ''
    };
  });
});

// =============================================
// Message Processing Configuration
// =============================================
const MESSAGE_PROCESSING = {
  useAI: process.env.MESSAGE_PROCESSING_USE_AI !== 'false', // Defaults to true unless explicitly 'false'
  aiSettings: {
    apiKey: process.env.GEMINI_API_KEY || 'AIzaSyCmASHCiosJDBH72hTkVz0cTg12Yxj6NdI',
    model: process.env.GEMINI_MODEL || 'gemini-1.5-flash-latest', // Default model
    // Add other AI related settings here if needed
    // e.g., temperature, topK, topP
  },
  // Other message processing settings can go here
  // e.g., translation service keys, profanity filters
};

if (MESSAGE_PROCESSING.aiSettings.apiKey === 'AIzaSyCmASHCiosJDBH72hTkVz0cTg12Yxj6NdI' && !process.env.GEMINI_API_KEY) {
  console.warn('\x1b[33m%s\x1b[0m', '[SECURITY WARNING] Using a hardcoded fallback GEMINI_API_KEY. This is NOT recommended. Please set GEMINI_API_KEY in your .env file.');
}

// =============================================
// Fingerprint Configuration
// =============================================
const FINGERPRINT_PROFILES = {
  // Default profile (for all accounts without a specific profile)
  default: {
    userAgent: process.env.USER_AGENT || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false
    },
    timezoneId: 'Europe/Kiev',
    locale: 'en-US',
    languages: ['en-US', 'en'],
    platform: 'Win32',
    hardwareConcurrency: 4,
    deviceMemory: 8,
    maxTouchPoints: 0,
    webglVendor: 'Google Inc. (NVIDIA)',
    webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)'
  },
  accounts: {} // Initialize accounts object
};

// =============================================
// Dynamic Profiles Loading
// =============================================
const PROFILES = {};
Object.keys(GENERAL_CONFIG.ACCOUNTS).forEach(gender => {
  GENERAL_CONFIG.ACCOUNTS[gender].forEach(account => {
    const profilePath = `./profiles/${account}.json`;
    if (fs.existsSync(profilePath)) {
      PROFILES[account] = require(profilePath);
    } else {
      console.warn(`Profile file not found for account ${account}: ${profilePath}. Using empty profile.`);
      PROFILES[account] = { cookies: [] }; // Fallback to empty profile
    }
  });
});

// =============================================
// Export Configuration
// =============================================
module.exports = {
  ...GENERAL_CONFIG,
  PROFILES,
  OPERATION_MODES,
  DB_CONFIG,
  PROXY: PROXY_CONFIG,
  FINGERPRINT_PROFILES,
  MESSAGE_PROCESSING
};

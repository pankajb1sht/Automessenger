require('dotenv').config();

/**
 * Скрипт для запуска всей системы
 * 
 * Запускает процессы аккаунтов и оператора.
 */

const { spawn } = require('child_process');
const path = require('path');
const config = require('./config');
const tools = require('./tools');
const fs = require('fs');
const readline = require('readline');
const LiveOperatorMode = require('./operator-live');
const browserActions = require('./browser-actions');

// Массив для хранения запущенных процессов
const processes = [];

/**
 * Prompts user to select operation mode and profiles to run
 */
async function promptForSettings() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  // Helper function to ask questions
  const question = (query) => new Promise(resolve => {
    rl.question(query, answer => resolve(answer.trim().toLowerCase()));
  });

  try {
    // Ask for mode
    const mode = await question('Select mode (operator/auto): ');
    const selectedMode = mode === 'operator' ? 'operator' : 'auto';
    
    // Ask which profiles to run
    console.log('\nWhich profiles would you like to run?');
    console.log('1. Male accounts only');
    console.log('2. Female accounts only');
    console.log('3. Both male and female accounts');
    
    let profilesChoice;
    while (true) {
      const choice = await question('Enter your choice (1-3): ');
      if (['1', '2', '3'].includes(choice)) {
        profilesChoice = parseInt(choice);
        break;
      }
      console.log('Invalid choice. Please enter 1, 2, or 3.');
    }
    
    // Map choice to profile types
    const profiles = [];
    if (profilesChoice === 1 || profilesChoice === 3) profiles.push('male');
    if (profilesChoice === 2 || profilesChoice === 3) profiles.push('female');
    
    return {
      mode: selectedMode,
      profiles
    };
  } finally {
    rl.close();
  }
}

/**
 * Запускает всю систему
 */
async function startSystem() {
  let liveBrowser = null; // For operator mode browser instance
  tools.log('info', 'Starting auto-messenger system');
  
  // Prompt for settings
  const { mode, profiles } = await promptForSettings();
  tools.log('info', `Starting in ${mode} mode with profiles: ${profiles.join(', ')}`);
  
  // Set mode in environment
  process.env.OPERATOR_MODE = mode === 'operator' ? 'true' : 'false';
  
  // Проверка наличия директорий
  ensureDirectoriesExist();
  
  // Main logic wrapped in try-finally to ensure browser cleanup for operator mode
  try {
    if (mode === 'operator') {
      tools.log('info', 'Starting in Live Operator Mode...');
      // Operator mode runs for the first selected profile type and first account in that type.
      const firstProfileType = profiles[0];
      if (!firstProfileType) {
          tools.log('error', 'No profile type selected for operator mode. Exiting.');
          return;
      }
      
      const accountList = config.ACCOUNTS[firstProfileType];
      if (!accountList || accountList.length === 0) {
          tools.log('error', `No accounts found for profile type '${firstProfileType}' in config.js. Exiting.`);
          return;
      }
      const accountId = accountList[0];
      const accountType = firstProfileType;

      tools.log('info', `Initializing browser for Live Operator Mode with account: ${accountId} (${accountType})`);
      
      const profileData = config.PROFILES && config.PROFILES[accountId] ? config.PROFILES[accountId] : { cookies: [] };
      const proxyUrl = process.env.PROXY_URL || (config.PROXIES && config.PROXIES[accountId]);

      liveBrowser = await browserActions.initBrowser(profileData, proxyUrl, accountId);
      
      if (!liveBrowser) {
        tools.log('error', 'Failed to initialize browser for Live Operator Mode. Exiting.');
        return;
      }

      await liveBrowser.goto(config.BASE_URL || 'https://badoo.com');
      await liveBrowser.waitForPaintingStable();

      if (!await browserActions.checkIfLoggedIn(liveBrowser)) {
          tools.log('warn', `User ${accountId} does not appear to be logged in. Live Operator Mode will continue, but functionality may be limited.`);
      } else {
          tools.log('info', `User ${accountId} is logged in.`);
      }

      const liveOperator = new LiveOperatorMode(liveBrowser, accountId, accountType);
      await liveOperator.run(); // This blocks until the operator mode session ends

      tools.log('info', 'Live Operator Mode session finished.');

    } else { // Auto mode
      tools.log('info', 'Starting in Auto Mode...');
      for (const profileType of profiles) {
        const accountList = config.ACCOUNTS[profileType];
        if (accountList && accountList.length > 0) {
          for (const accId of accountList) {
            const process = startAccount(accId, 'auto'); // startAccount handles env vars for OPERATOR_MODE=false
            processes.push(process);
            await tools.sleep(config.DELAY_BETWEEN_ACCOUNT_LAUNCH || 5000);
          }
        }
      }
      
      if (processes.length > 0) {
        setupSignalHandlers(); // Setup signal handlers for child processes
        monitorProcesses();    // Monitor child processes
        tools.log('info', 'All auto mode processes initiated.');
        console.log(`
    =================================================================
    АВТОМЕССЕНДЖЕР ЗАПУЩЕН (АВТОМАТИЧЕСКИЙ РЕЖИМ)
    =================================================================
    Запущено ${processes.length} процессов аккаунтов.
    Для завершения работы нажмите Ctrl+C
    =================================================================
  `);
      } else {
        tools.log('warn', 'Auto mode selected, but no accounts were started. Check config.js and profile selection.');
      }
    }
  } catch (error) {
    tools.log('error', `Error in startSystem: ${error.message}`, { stack: error.stack });
    // In auto mode, stopAllProcesses might be called by signal handlers or monitor.
    // For operator mode, liveBrowser cleanup is in finally.
  } finally {
    if (liveBrowser && !liveBrowser.isClosed) {
      tools.log('info', 'Closing browser from startSystem finally block (operator mode).');
      await liveBrowser.close().catch(e => tools.log('error', 'Error closing liveBrowser in finally:', e.message));
    }
    // stopAllProcesses(); // This is generally handled by signal handlers for child processes in auto mode
    tools.log('info', 'startSystem execution completed.');
  }
}

/**
 * Убеждается, что необходимые директории существуют
 */
function ensureDirectoriesExist() {
  const dirs = [
    config.LOGS_DIR,
    config.PROFILES_DIR
  ];
  
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      tools.log('info', `Creating directory: ${dir}`);
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

/**
 * Настраивает обработчики сигналов для корректного завершения
 */
function setupSignalHandlers() {
  process.on('SIGINT', () => {
    tools.log('info', 'Received SIGINT, stopping all processes');
    stopAllProcesses();
    process.exit(0);
  });
  
  process.on('SIGTERM', () => {
    tools.log('info', 'Received SIGTERM, stopping all processes');
    stopAllProcesses();
    process.exit(0);
  });
  
  // Предотвращение завершения процесса при ошибке
  process.on('uncaughtException', (error) => {
    tools.log('error', 'Uncaught exception in main process', { error: error.message });
    console.error('Uncaught exception:', error);
  });
}

/**
 * Останавливает все запущенные процессы
 */
function stopAllProcesses() {
  tools.log('info', `Stopping ${processes.length} processes...`);
  
  for (const proc of processes) {
    try {
      if (proc && !proc.killed) {
        proc.kill('SIGTERM');
        tools.log('info', `Sent SIGTERM to process ${proc.pid}`);
      }
    } catch (error) {
      tools.log('error', `Error stopping process ${proc.pid}`, { error: error.message });
    }
  }
}

/**
 * Мониторит запущенные процессы и перезапускает упавшие
 */
function monitorProcesses() {
  // Проверка процессов каждые 30 секунд
  setInterval(() => {
    for (let i = 0; i < processes.length; i++) {
      const proc = processes[i];
      
      // Проверка, завершился ли процесс
      if (proc.killed || proc.exitCode !== null) {
        const pid = proc.pid;
        const exitCode = proc.exitCode;
        
        tools.log('warn', `Process ${pid} has exited with code ${exitCode}, restarting...`);
        
        // Если это процесс аккаунта, определяем, какой аккаунт был запущен
        if (proc.spawnargs && proc.spawnargs.length > 2) {
          const scriptName = path.basename(proc.spawnargs[1]);
          
          if (scriptName === 'account-processor.js' && proc.spawnargs[2]) {
            const accountId = proc.spawnargs[2];
            // Перезапуск процесса аккаунта
            processes[i] = startAccount(accountId);
            tools.log('info', `Restarted account ${accountId} with new PID ${processes[i].pid}`);
          }
        }
      }
    }
  }, 30000);
}

/**
 * Запускает процесс обработки аккаунта
 * 
 * @param {string} accountId - ID аккаунта
 * @param {string} mode - Режим работы ('operator' или 'auto')
 * @returns {ChildProcess} Дочерний процесс
 */
function startAccount(accountId, mode = 'auto') {
  tools.log('info', `Starting account processor for ${accountId} in ${mode} mode`);
  
  // Get account type from config
  const accountType = config.ACCOUNTS.female.includes(accountId) ? 'female' : 'male';
  const isOperatorMode = mode === 'operator';
  
  // Create environment variables object
  const env = {
    ...process.env,
    ACCOUNT_ID: accountId,
    OPERATOR_MODE: isOperatorMode ? 'true' : 'false',
    ACCOUNT_TYPE: accountType,
    // Force browser to show in operator mode
    SHOW_BROWSER: 'true',
    SHOW_CHROME: 'true',
    SHOW_DEVTOOLS: 'true'
  };
  
  // Log environment for debugging
  tools.log('debug', 'Environment for child process:', {
    OPERATOR_MODE: env.OPERATOR_MODE,
    ACCOUNT_TYPE: env.ACCOUNT_TYPE,
    SHOW_BROWSER: env.SHOW_BROWSER
  });
  
  // Start the account processor
  const proc = spawn('node', [
    'account-processor.js',
    accountId,
    '--mode', mode,
    '--account-type', accountType
  ], {
    stdio: 'inherit',
    shell: true,
    env: env
  });
  
  tools.log('info', `Account processor started for ${accountId} with PID ${proc.pid}`);
  
  // Обработка завершения процесса
  proc.on('exit', (code, signal) => {
    tools.log('warn', `Account processor for ${accountId} exited with code ${code} and signal ${signal}`);
  });
  
  return proc;
}

// Если запускается напрямую (не как модуль)
if (require.main === module) {
  startSystem().catch(error => {
    console.error('Fatal error starting system:', error);
    process.exit(1);
  });
}

// Ensure stopAllProcesses is available for signal handlers if they are outside startSystem's direct scope
// and if they need to be called from elsewhere, though typically they manage 'processes' array.
module.exports = {
  startSystem,
  startAccount,
  stopAllProcesses
};
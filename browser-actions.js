/**
 * Модуль для работы с браузером
 * 
 * Обеспечивает взаимодействие с браузером через библиотеку Ulixee Hero.
 * Содержит функции для навигации, получения данных и выполнения действий.
 */

const config = require('./config');
const tools = require('./tools');
const database = require('./database');
//const coordinates = require('./coordinates');

const Hero = require('@ulixee/hero');
const { ConnectionToHeroCore } = require('@ulixee/hero');
const HeroCore = require('@ulixee/hero-core');
const { TransportBridge } = require('@ulixee/net');
const { KeyboardKey } = require('@ulixee/unblocked-specification/agent/interact/IKeyboardLayoutUS');

/**
 * Инициализирует экземпляр браузера
 * 
 * @param {Object} profileData - Данные профиля пользователя
 * @param {string} proxyUrl - URL прокси
 * @returns {Object} Экземпляр браузера
 */
// async function initBrowser(profileData, proxyUrl) {
//   try {
//     tools.log('info', 'Initializing browser', { proxyUrl: proxyUrl ? 'Set' : 'None' });
    
//     // Создание мостов для взаимодействия (из badoo_clicker2.js)
//     const bridge = new TransportBridge();
//     const connectionToCore = new ConnectionToHeroCore(bridge.transportToCore);
    
//     // Инициализация ядра (из badoo_clicker2.js)
//     const heroCore = new HeroCore();
//     heroCore.addConnection(bridge.transportToClient);
    
//     // Конфигурация для Hero
//     const heroOptions = {
//       connectionToCore,  // Добавляем подключение к ядру
//       userProfile: profileData,
//     //   showChrome: process.env.SHOW_BROWSER === 'true',
//       showChrome: true,
//       showChromeInteractions: process.env.SHOW_INTERACTIONS === 'true',
//       viewport: { width: 1280, height: 800 },
//       defaultNavigationTimeout: 30000
//     };
    
//     // Добавление прокси, если указан
//     if (proxyUrl) {
//       heroOptions.upstreamProxyUrl = proxyUrl;
//       heroOptions.upstreamProxyIpMask = {
//         ipLookupService: "https://api.ipify.org"
//       };
//     }
    
//     // Создание экземпляра Hero
//     const browser = new Hero(heroOptions);
    
//     tools.log('info', 'Browser initialized successfully');
//     return browser;
//   } catch (error) {
//     tools.log('error', 'Failed to initialize browser', { error: error.message });
//     throw error;
//   }
// }

/**
 * Инициализирует экземпляр браузера с учетом фингерпринтинга
 * 
 * @param {string} accountId - ID аккаунта для выбора правильного профиля
 * @param {Object} savedUserProfile - Опционально: сохраненный пользовательский профиль
 * @returns {Object} Экземпляр браузера
 */
/**
 * Инициализирует экземпляр браузера с учетом фингерпринтинга
 * и явными настройками отображения
 * 
 * @param {string} accountId - ID аккаунта для выбора правильного профиля
 * @param {Object} savedUserProfile - Опционально: сохраненный пользовательский профиль
 * @param {Object} options - Опциональные переопределения настроек
 * @returns {Object} Экземпляр браузера
 */
/**
 * Инициализирует экземпляр браузера
 * 
 * @param {Object} profileData - Данные профиля пользователя
 * @param {string} proxyUrl - URL прокси
 * @param {string} accountId - ID аккаунта для выбора правильного профиля фингерпринта (опционально)
 * @returns {Object} Экземпляр браузера
 */
async function initBrowser(profileData, proxyUrl, accountId = null) {
  try {
    tools.log('info', 'Initializing browser', { 
      proxyUrl: proxyUrl ? 'Set' : 'None',
      accountId: accountId || 'Not specified'
    });
    
    // Создание мостов для взаимодействия (из badoo_clicker2.js)
    const bridge = new TransportBridge();
    const connectionToCore = new ConnectionToHeroCore(bridge.transportToCore);
    
    // Инициализация ядра (из badoo_clicker2.js)
    const heroCore = new HeroCore();
    heroCore.addConnection(bridge.transportToClient);
    
    // Базовая конфигурация для Hero (как в оригинальном коде)
    const heroOptions = {
      connectionToCore,  // Добавляем подключение к ядру
      userProfile: profileData, // Используем переданный профиль
      defaultNavigationTimeout: 30000
    };
    
    // Добавление настроек отображения из конфигурации
    heroOptions.showChrome = config.DISPLAY_CONFIG.showBrowser;
    heroOptions.showChromeInteractions = config.DISPLAY_CONFIG.showInteractions;
    heroOptions.showDevtools = config.DISPLAY_CONFIG.showDevtools;
    heroOptions.showChromeAlive = config.DISPLAY_CONFIG.showChromeAlive;
    
    // Если указан ID аккаунта, добавляем настройки фингерпринта
    if (accountId) {
      const accountProfile = config.FINGERPRINT_PROFILES.accounts[accountId] || {};
      const defaultProfile = config.FINGERPRINT_PROFILES.default;
      
      // Объединяем профили с приоритетом: accountProfile > defaultProfile
      const fingerprint = {
        ...defaultProfile,
        ...accountProfile
      };
      
      // Добавляем настройки фингерпринта в опции браузера
      heroOptions.userAgent = fingerprint.userAgent;
      heroOptions.browserEmulatorId = fingerprint.browserEmulatorId;
      heroOptions.humanEmulatorId = fingerprint.humanEmulatorId;
      heroOptions.viewport = fingerprint.viewport;
      heroOptions.blockedResourceTypes = fingerprint.blockedResourceTypes;
      heroOptions.blockedResourceUrls = fingerprint.blockedResourceUrls;
      heroOptions.geolocation = fingerprint.geolocation;
      heroOptions.timezoneId = fingerprint.timezoneId;
      heroOptions.locale = fingerprint.locale;
      heroOptions.sessionPersistence = fingerprint.sessionPersistence;
    } else {
      // Используем базовые настройки viewport из оригинального кода
      heroOptions.viewport = { width: 1280, height: 800 };
    }
    
    // Добавление прокси, если указан
    if (proxyUrl) {
      heroOptions.upstreamProxyUrl = proxyUrl;
      heroOptions.upstreamProxyIpMask = {
        ipLookupService: "https://api.ipify.org"
      };
    }
    
    // Создание экземпляра Hero
    const browser = new Hero(heroOptions);
    
    // Добавляем метаданные для удобства
    if (accountId) {
      browser._accountId = accountId;
    }
    
    tools.log('info', 'Browser initialized successfully');
    return browser;
  } catch (error) {
    tools.log('error', 'Failed to initialize browser', { error: error.message });
    throw error;
  }
}


async function navigateToDialogs(browser) {
  try {
    tools.log('info', 'Navigating to main page');

    // Проверяем, находимся ли мы уже на странице диалогов
    const isOnDialogsPage = await browser.activeTab.getJsValue(`
      window.location.href.includes('/connections') && 
      !!document.querySelector('[data-qa="connections-item"], .csms-connections-item')
    `);

    if (!isOnDialogsPage) {
      // Если не на странице диалогов, навигируем
      tools.log('info', 'Not on dialogs page, navigating');
      await browser.goto('https://badoo.com/connections');
      await browser.waitForPaintingStable();
      await tools.sleep(3000); // Additional wait for dynamic content

    } else {
      tools.log('info', 'Already on dialogs page, continuing');
    }
    
    // Open the site - direct navigation to connections page
    // await browser.goto('https://badoo.com/connections');
    // await browser.waitForPaintingStable();
    // await tools.sleep(3000); 
    
    // Handle any cookie popups first
    await handlePopups(browser);
    
    // Check if login is needed
    const isLoggedIn = await checkIfLoggedIn(browser);
    
    if (!isLoggedIn) {
      tools.log('warn', 'Not logged in, attempting to login');
      const loginSuccess = await attemptLogin(browser);
      if (!loginSuccess) {
        tools.log('error', 'Failed to login');
        return false;
      }
    }
    
    // Check if we're already on the dialogs page
    let dialogsLoaded = false;
    const dialogSelectors = [
      '[data-qa="connections-item"]',
      '.csms-connections-item',
      '[data-qa="connections-list"]',
      '.csms-connections-list'
    ];
    
    for (const selector of dialogSelectors) {
      try {
        const element = await browser.querySelector(selector);
        if (element) {
          dialogsLoaded = true;
          tools.log('info', `Dialogs section loaded with selector: ${selector}`);
          break;
        }
      } catch (err) {
        // Continue to next selector
      }
    }
    
    if (!dialogsLoaded) {
      tools.log('error', 'Dialogs section did not load');
      return false;
    }
    
    tools.log('info', 'Successfully navigated to dialogs section');
    return true;
  } catch (error) {
    tools.log('error', 'Error navigating to dialogs', { error: error.message });
    return false;
  }
}

/**
 * Проверяет, выполнен ли вход
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Выполнен ли вход
 */
async function checkIfLoggedIn(browser) {
  try {
    // Try multiple selectors for better reliability
    const selectors = [
      'div[data-qa="sidebar-profile-info"]',
      'div[data-qa="user-menu"]',
      '[data-qa="logout-button"]',
      '.profile-icon'
    ];
    
    for (const selector of selectors) {
      try {
        const element = await browser.querySelector(selector);
        if (element) {
          tools.log('info', `User is logged in (detected ${selector})`);
          return true;
        }
      } catch (err) {
        // Continue to next selector
      }
    }
    
    // Also check if login button is absent
    try {
      const loginButton = await browser.querySelector('a[data-qa="landing-login"]');
      if (!loginButton) {
        tools.log('info', 'User is logged in (login button absent)');
        return true;
      }
    } catch (err) {
      // Ignore error
    }
    
    return false;
  } catch (error) {
    tools.log('error', 'Error checking login status', { error: error.message });
    return false;
  }
}

/**
 * Выполняет попытку входа
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Успешность входа
 */
async function attemptLogin(browser) {
  try {
    // Здесь будет код для входа через логин/пароль
    // Для простоты примера предполагаем, что это не требуется,
    // т.к. используем сохраненные профили с кукисами
    
    // Поскольку в реальности может потребоваться, отметим это как ручное действие
    tools.log('warn', 'Login required, but not implemented in this version');
    return false;
  } catch (error) {
    tools.log('error', 'Error attempting login', { error: error.message });
    return false;
  }
}

/**
 * Выполняет прокрутку страницы для загрузки всех диалогов
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {number} Количество найденных диалогов
 */
async function scrollToLoadAllDialogs(browser) {
  try {
    tools.log('info', 'Scrolling to load all dialogs');
    
    // Get initial dialog count
    const initialDialogCount = await browser.activeTab.getJsValue(`
      document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item').length
    `);
    
    tools.log('info', `Initial dialog count: ${initialDialogCount}`);
    
    // Since mousewheel method works best, use it directly
    tools.log('info', 'Using mousewheel scrolling method (proven most effective)');
    
    // Simulate mouse wheel
    await browser.activeTab.getJsValue(`
      (function simulateMouseWheel() {
        const totalScrolls = 25; // Enough scrolls to reach bottom
        let scrollCount = 0;
        
        function scroll() {
          if (scrollCount >= totalScrolls) return;
          
          // Scroll down with natural-feeling increments
          window.scrollBy(0, 300);
          
          // Simulate natural scrolling with random delays
          const delay = 100 + Math.random() * 150;
          setTimeout(() => {
            scrollCount++;
            scroll();
          }, delay);
        }
        
        scroll();
      })();
    `);
    
    // Wait for scrolling and content loading
    await tools.sleep(4000);
    
    // One final explicit check - scroll to absolute bottom
    await browser.activeTab.getJsValue(`
      // Force scroll to absolute bottom with a slight delay
      setTimeout(() => {
        window.scrollTo(0, 999999);
      }, 500);
    `);
    
    await tools.sleep(2000);
    
    // Get final count
    const finalCount = await browser.activeTab.getJsValue(`
      document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item').length
    `);
    
    tools.log('info', `Total dialogs loaded after scrolling: ${finalCount}`);
    return finalCount;
  } catch (error) {
    tools.log('error', 'Error scrolling to load dialogs', { error: error.message });
    return 0;
  }
}

/**
 * Получает список всех диалогов
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Array} Массив объектов диалогов с данными для идентификации
 */
async function getAllDialogs(browser) {
  try {
    tools.log('info', 'Getting all dialogs');
    
    // Scroll to load all dialogs
    const totalDialogsLoaded = await scrollToLoadAllDialogs(browser);
    
    if (totalDialogsLoaded === 0) {
      tools.log('warn', 'Failed to load dialogs during scrolling');
    }
    
    // Use JavaScript to extract dialog information
    const dialogsData = await browser.activeTab.getJsValue(`
      (function() {
        // Find all user dialogs (connections) on the page
        const userDialogs = Array.from(document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item'));
        console.log("Found " + userDialogs.length + " dialogs on page");
        
        // Extract info from each dialog
        return userDialogs.map((dialog, index) => {
          try {
            // Get user name
            const nameElement = dialog.querySelector('.csms-profile-info__name-inner, [data-qa="profile-info__name-inner"]');
            const userName = nameElement ? nameElement.innerText.trim() : 'Unknown';
            
            // Check for unread indicator
            const hasUnread = dialog.querySelector('.connections-dot-counter-notification, [data-qa="dot-counter-notification"], .connections-item__dot-counter, [data-qa="connections-item__dot-counter"]') !== null;
            
            // Get unique ID from various attributes
            let externalUserId = dialog.getAttribute('data-qa-connection-id') || dialog.getAttribute('data-connection-id');
            
            // Fallback to avatar URL parsing if no direct ID
            if (!externalUserId) {
              const avatar = dialog.querySelector('.csms-avatar__image, [data-qa="avatar__image"]');
              if (avatar && avatar.src) {
                // Extract ID from avatar URL
                externalUserId = avatar.src.split('?')[0].split('/').pop();
              }
            }
            
            // Get the latest message text
            const messageElement = dialog.querySelector('.csms-connections-item__message, [data-qa="connections-item__message"]');
            const messageText = messageElement ? messageElement.innerText.trim() : '';
            
            return {
              index,
              externalUserId,
              userName,
              messageText,
              hasUnread
            };
          } catch (err) {
            console.error("Error processing dialog:", err);
            return null;
          }
        }).filter(Boolean); // Remove null entries
      })()
    `);
    
    // Convert the JS data to proper objects with element references
    const dialogs = [];
    
    if (dialogsData && dialogsData.length > 0) {
      // Get all dialog elements
      const elements = await browser.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
      
      // Map the dialog data to include actual element references
      for (const dialog of dialogsData) {
        if (elements[dialog.index]) {
          dialogs.push({
            element: elements[dialog.index],
            externalUserId: dialog.externalUserId,
            userName: dialog.userName,
            messageText: dialog.messageText,
            hasUnread: dialog.hasUnread,
            index: dialog.index
          });
        }
      }
    }
    
    tools.log('info', `Found ${dialogs.length} total dialogs`);
    return dialogs;
  } catch (error) {
    tools.log('error', 'Error getting all dialogs', { error: error.message });
    return [];
  }
}

/**
 * Получает список непрочитанных диалогов
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Array} Массив объектов диалогов с данными для идентификации
 */
async function getUnreadDialogs(browser) {
  try {
    tools.log('info', 'Getting unread dialogs');
    
    // Scroll to load all dialogs
    const totalDialogsLoaded = await scrollToLoadAllDialogs(browser);
    
    if (totalDialogsLoaded === 0) {
      tools.log('warn', 'Failed to load dialogs during scrolling');
    }
    
    // Use JavaScript to extract dialog information
    const dialogsData = await browser.activeTab.getJsValue(`
      (function() {
        // Find all user dialogs (connections) on the page
        const userDialogs = Array.from(document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item'));
        console.log("Found " + userDialogs.length + " dialogs on page");
        
        // Extract info from each dialog
        return userDialogs.map((dialog, index) => {
          try {
            // Get user name
            const nameElement = dialog.querySelector('.csms-profile-info__name-inner, [data-qa="profile-info__name-inner"]');
            const userName = nameElement ? nameElement.innerText.trim() : 'Unknown';
            
            // Check for unread indicator
            const hasUnread = dialog.querySelector('.connections-dot-counter-notification, [data-qa="dot-counter-notification"], .connections-item__dot-counter, [data-qa="connections-item__dot-counter"]') !== null;
            
            // Get unique ID from various attributes
            let externalUserId = dialog.getAttribute('data-qa-connection-id') || dialog.getAttribute('data-connection-id');
            
            // Fallback to avatar URL parsing if no direct ID
            if (!externalUserId) {
              const avatar = dialog.querySelector('.csms-avatar__image, [data-qa="avatar__image"]');
              if (avatar && avatar.src) {
                // Extract ID from avatar URL
                externalUserId = avatar.src.split('?')[0].split('/').pop();
              }
            }
            
            // Get the latest message text
            const messageElement = dialog.querySelector('.csms-connections-item__message, [data-qa="connections-item__message"]');
            const messageText = messageElement ? messageElement.innerText.trim() : '(no message)';
            
            return {
              index,
              userName,
              externalUserId,
              hasUnread,
              messagePreview: messageText
            };
          } catch (err) {
            console.error("Error processing dialog:", err);
            return { 
              index, 
              userName: 'Unknown', 
              hasUnread: false,
              messagePreview: '(error processing)' 
            };
          }
        });
      })()
    `);
    
    // Convert the JS data to proper objects
    const allDialogs = dialogsData || [];
    
    // Log all dialogs details
    // tools.log('info', 'All dialogs details:', allDialogs);
    tools.log('info', 'All dialogs length: ', allDialogs.length);
    
    // Filter for unread dialogs only, excluding system dialogs
    const unreadDialogs = allDialogs.filter(dialog => 
      dialog.hasUnread && 
      dialog.userName !== 'Unknown' && 
      dialog.userName !== 'Badoo'
    );
    
    // Log unread dialogs details
    tools.log('info', 'Unread dialogs details:', unreadDialogs);
    
    return unreadDialogs;
  } catch (error) {
    tools.log('error', 'Error getting unread dialogs', { error: error.message });
    return [];
  }
}




async function openDialog(browser, dialog) {
  try {
    const userName = dialog.userName || 'Unknown';
    
    // Пропускаем системные диалоги "Unknown" и "Badoo"
    if (userName === 'Unknown' || userName === 'Badoo') {
      tools.log('info', `Skipping system dialog: ${userName}`);
      return false;
    }
    
    tools.log('info', `Opening dialog with user ${userName}`);
    
    // 1. Сначала скроллим страницу, чтобы диалог был виден
    await browser.activeTab.getJsValue(`
      (function() {
        // Плавный скролл к началу списка для предсказуемости
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return true;
      })()
    `);
    
    await tools.sleep(1000);
    
    // 2. Добавляем уникальный идентификатор к диалогу для надежной идентификации
    const targetSelector = await browser.activeTab.getJsValue(`
      (function() {
        // Находим все диалоги
        const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
        
        // Ищем нужный диалог по имени
        for (let i = 0; i < dialogs.length; i++) {
          const nameElement = dialogs[i].querySelector('.csms-profile-info__name-inner, [data-qa="profile-info__name-inner"]');
          if (nameElement && nameElement.innerText.trim() === '${userName}') {
            // Добавляем уникальный атрибут
            const uniqueId = 'dialog-target-' + Date.now();
            dialogs[i].setAttribute('data-test-id', uniqueId);
            
            // Скроллим к этому диалогу
            dialogs[i].scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            return '[data-test-id="' + uniqueId + '"]';
          }
        }
        
        // Если не нашли по имени, пробуем найти по порядковому номеру
        if (typeof ${dialog.index} === 'number' && ${dialog.index} >= 0 && ${dialog.index} < dialogs.length) {
          const uniqueId = 'dialog-index-' + Date.now();
          dialogs[${dialog.index}].setAttribute('data-test-id', uniqueId);
          
          // Скроллим к этому диалогу
          dialogs[${dialog.index}].scrollIntoView({ behavior: 'smooth', block: 'center' });
          
          return '[data-test-id="' + uniqueId + '"]';
        }
        
        return null;
      })()
    `);
    
    // Пауза для завершения скролла
    await tools.sleep(2000);
    
    if (!targetSelector) {
      tools.log('warn', `Dialog with ${userName} not found in the list, trying Tab navigation`);
      
      // Резервный метод: Tab-навигация
      const tabResult = await openDialogUsingTab(browser, dialog);
      if (tabResult) {
        tools.log('info', `Successfully opened dialog with ${userName} using Tab navigation`);
        return true;
      }
      
      tools.log('error', `All methods to find dialog with ${userName} failed`);
      return false;
    }
    
    // 3. Получаем элемент используя querySelector
    tools.log('info', `Dialog found, using selector: ${targetSelector}`);
    const dialogElement = await browser.querySelector(targetSelector);
    
    if (!dialogElement) {
      tools.log('error', `Element not found with selector: ${targetSelector}`);
      return false;
    }
    
    // 4. Используем стратегию INTERACT WITH ELEMENT (elementAtPath)
    tools.log('info', 'Using INTERACT WITH ELEMENT (elementAtPath) strategy');
    
    // Добавляем немного человекоподобного поведения - сначала наведение, потом клик
    await browser.interact({ 
      move: { 
        element: dialogElement,
        verification: 'elementAtPath'
      } 
    });
    
    // Небольшая пауза перед кликом
    await tools.sleep(tools.getRandomInterval({ min: 100, max: 300 }));
    
    // Клик по элементу
    await browser.interact({ 
      click: { 
        element: dialogElement,
        verification: 'elementAtPath'
      } 
    });
    
    // 5. Ждем загрузки диалога
    await tools.sleep(5000);
    
    // 6. Проверяем, что диалог открылся
    const isDialogPage = await browser.activeTab.getJsValue(`
      window.location.href.includes('/messages/') || 
      !!document.querySelector('.csms-profile-info__name-inner')
    `);
    
    if (!isDialogPage) {
      tools.log('error', 'Failed to open dialog page');
      return false;
    }
    
    // Получаем имя открытого диалога для информации
    const actualName = await browser.activeTab.getJsValue(`
      document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || 'Unknown'
    `);
    
    tools.log('info', `Successfully opened dialog with ${actualName}`);
    return true;
  } catch (error) {
    tools.log('error', `Error opening dialog: ${error.message}`);
    
    // Пробуем вернуться к списку диалогов
    try {
      await browser.goto('https://badoo.com/connections');
      await browser.waitForPaintingStable();
      await tools.sleep(3000);
      await handlePopups(browser);
    } catch (navError) {
      tools.log('error', `Error returning to dialogs list: ${navError.message}`);
    }
    
    return false;
  }
}


// async function openDialog(browser, dialog) {
//     try {
//       const userName = dialog.userName || 'Unknown';
//       const index = typeof dialog.index === 'number' ? dialog.index : 0;
      
//       // Логирование параметров диалога
//       tools.log('info', `Opening dialog with user ${userName} at position ${index}`);
      
//       // Получаем координаты для этой позиции (напрямую используя индекс)
//       if (!coordinates.DIALOG_COORDINATES[index]) {
//         tools.log('error', `No coordinates found for dialog position ${index}`);
//         return false;
//       }
      
//       const clickCoords = coordinates.DIALOG_COORDINATES[index];
//       tools.log('info', `Click coordinates: x=${clickCoords.x}, y=${clickCoords.y} (${clickCoords.comment})`);
      
//       // Прокручиваем, чтобы диалог был виден
//       await browser.activeTab.getJsValue(`
//         window.scrollTo(0, ${Math.max(0, clickCoords.y - 300)});
//       `);
//       await tools.sleep(1000);
      
//       // Кликаем по диалогу
//       await browser.interact({ move: [clickCoords.x, clickCoords.y] });
//       await tools.sleep(500);
//       await browser.interact({ click: [clickCoords.x, clickCoords.y] });
//       await tools.sleep(2000);
      
//       // Ждем загрузки диалога
//       await tools.sleep(5000);
      
//       // Проверяем, находимся ли мы на странице диалога по URL
//       const currentUrl = await browser.activeTab.getJsValue('window.location.href');
//       const isDialogPage = currentUrl.includes('/messages/');
      
//       if (!isDialogPage) {
//         tools.log('error', 'Not on a dialog page after click');
//         return false;
//       }
      
//       // Получаем имя пользователя
//       const actualName = await browser.activeTab.getJsValue(`
//         document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || null
//       `);
      
//       // Проверяем наличие сообщений любого типа
//       const hasMessages = await browser.activeTab.getJsValue(`
//         document.querySelectorAll('[data-qa="message-container"], [data-qa="chat-message"], .csms-message-item, .csms-chat-message-item, .message, [data-qa="message"]').length > 0
//       `);
      
//       tools.log('info', `Opened dialog page: URL=${currentUrl}, userName=${actualName}, hasMessages=${hasMessages}`);
      
//       // Если открылся другой диалог, все равно продолжаем работу
//       if (actualName && actualName !== userName) {
//         tools.log('warning', `Opened dialog with ${actualName}, but expected ${userName}`);
//         tools.log('info', `Will continue anyway as we successfully opened a dialog`);
//       }
      
//       // Успех, если мы на странице диалога
//       return true;
//     } catch (error) {
//       tools.log('error', 'Error opening dialog', { error: error.message });
      
//       // Возврат к списку диалогов при ошибке
//       try {
//         tools.log('info', 'Emergency return to dialog list after error');
//         await browser.interact({ move: [coordinates.DIALOG_ACTIONS.BACK_BUTTON.x, coordinates.DIALOG_ACTIONS.BACK_BUTTON.y] });
//         await tools.sleep(500);
//         await browser.interact({ click: [coordinates.DIALOG_ACTIONS.BACK_BUTTON.x, coordinates.DIALOG_ACTIONS.BACK_BUTTON.y] });
//         await tools.sleep(3000);
//       } catch (e) {
//         tools.log('error', 'Error during emergency return', { error: e.message });
//       }
      
//       return false;
//     }
// }




  /**
 * Открывает диалог с использованием клавиши Tab и Enter
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {Object} targetDialog - Информация о целевом диалоге
 * @returns {boolean} Успешность операции
 */
async function openDialogUsingTab(browser, targetDialog) {
    try {
      const userName = targetDialog.userName || 'Unknown';
      
      tools.log('info', `Opening dialog with user ${userName} using Tab navigation`);
      
      // Сначала скроллим наверх для начала с первого элемента
      await browser.activeTab.getJsValue(`window.scrollTo(0, 0);`);
      await tools.sleep(1000);
      
      // Добавляем визуализацию для отладки
      await browser.activeTab.getJsValue(`
        (function() {
          // Удаляем предыдущие маркеры
          const oldMarkers = document.querySelectorAll('.tab-debug-marker');
          oldMarkers.forEach(m => m.remove());
          
          // Добавляем стили для визуализации
          const style = document.createElement('style');
          style.textContent = \`
            .tab-debug-panel {
              position: fixed;
              top: 10px;
              right: 10px;
              background: rgba(0,0,0,0.8);
              color: white;
              padding: 10px;
              border-radius: 5px;
              z-index: 10000;
              font-size: 14px;
              width: 300px;
            }
            .tab-debug-highlight {
              outline: 3px solid #00ff00 !important;
              box-shadow: 0 0 10px #00ff00 !important;
              position: relative;
              z-index: 9999;
            }
            .tab-debug-cursor {
              position: fixed;
              width: 20px;
              height: 20px;
              background: red;
              border-radius: 50%;
              z-index: 9998;
              pointer-events: none;
              transition: all 0.3s ease;
            }
          \`;
          document.head.appendChild(style);
          
          // Добавляем панель информации
          const panel = document.createElement('div');
          panel.className = 'tab-debug-marker tab-debug-panel';
          panel.id = 'tabDebugPanel';
          panel.innerHTML = '<h3>Tab Navigation</h3><div id="tabStatus">Looking for dialog with: ${userName}</div>';
          document.body.appendChild(panel);
          
          // Добавляем курсор
          const cursor = document.createElement('div');
          cursor.className = 'tab-debug-marker tab-debug-cursor';
          cursor.id = 'tabDebugCursor';
          cursor.style.left = '50%';
          cursor.style.top = '50%';
          document.body.appendChild(cursor);
          
          return true;
        })()
      `);
      
      // Снимаем текущий фокус, если есть
      await browser.activeTab.getJsValue(`
        if (document.activeElement) {
          document.activeElement.blur();
        }
      `);
      
      // Максимальное количество нажатий Tab
      const maxTabPresses = 50;
      let tabPressCount = 0;
      let dialogFound = false;
      
      // Цикл поиска диалога с помощью Tab
      while (tabPressCount < maxTabPresses && !dialogFound) {
        // Нажимаем Tab
        await browser.interact({ keyPress: 'Tab' });
        await tools.sleep(500);
        
        tabPressCount++;
        
        // Получаем информацию о текущем активном элементе
        const focusInfo = await browser.activeTab.getJsValue(`
          (function() {
            const activeElement = document.activeElement;
            
            // Удаляем предыдущие подсветки
            document.querySelectorAll('.tab-debug-highlight').forEach(el => {
              el.classList.remove('tab-debug-highlight');
            });
            
            if (!activeElement || activeElement === document.body) {
              // Обновляем статус
              const tabStatus = document.getElementById('tabStatus');
              if (tabStatus) {
                tabStatus.innerHTML = '<div>Tab press #${tabPressCount}: No element focused</div>';
              }
              
              return { focused: false };
            }
            
            // Добавляем класс подсветки
            activeElement.classList.add('tab-debug-highlight');
            
            // Получаем позицию элемента
            const rect = activeElement.getBoundingClientRect();
            const centerX = Math.floor(rect.left + rect.width / 2);
            const centerY = Math.floor(rect.top + rect.height / 2);
            
            // Обновляем курсор
            const cursor = document.getElementById('tabDebugCursor');
            if (cursor) {
              cursor.style.left = centerX + 'px';
              cursor.style.top = centerY + 'px';
            }
            
            // Скроллим, если элемент за пределами экрана
            if (rect.top < 0 || rect.bottom > window.innerHeight) {
              activeElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            
            // Проверяем, является ли это диалогом
            const dialog = activeElement.closest('[data-qa="connections-item"], .csms-connections-item');
            const isDialog = dialog !== null;
            
            // Если это диалог, получаем имя пользователя
            let foundUserName = 'Unknown';
            let isTargetDialog = false;
            
            if (isDialog) {
              const nameElement = dialog.querySelector('.csms-profile-info__name-inner, [data-qa="profile-info__name-inner"]');
              if (nameElement) {
                foundUserName = nameElement.innerText.trim();
                isTargetDialog = foundUserName === '${userName}';
              }
            }
            
            // Обновляем статус
            const tabStatus = document.getElementById('tabStatus');
            if (tabStatus) {
              tabStatus.innerHTML = '<div>Tab press #${tabPressCount}:</div>' +
                                   '<div>Element: ' + activeElement.tagName + '</div>' +
                                   '<div>IsDialog: ' + (isDialog ? 'YES' : 'No') + '</div>' +
                                   (isDialog ? '<div>User: ' + foundUserName + '</div>' : '') +
                                   (isDialog ? '<div>Target Match: ' + (isTargetDialog ? 'YES!' : 'No') + '</div>' : '') +
                                   '<div>Position: ' + centerX + 'x' + centerY + '</div>';
            }
            
            return {
              focused: true,
              isDialog,
              userName: foundUserName,
              isTargetDialog,
              position: { x: centerX, y: centerY }
            };
          })()
        `);
        
        // Проверяем, нашли ли мы целевой диалог
        if (focusInfo && focusInfo.focused && focusInfo.isDialog) {
          if (focusInfo.isTargetDialog) {
            dialogFound = true;
            tools.log('info', `Found target dialog with ${userName} after ${tabPressCount} Tab presses`);
            
            // Обновляем визуализацию
            await browser.activeTab.getJsValue(`
              const tabStatus = document.getElementById('tabStatus');
              if (tabStatus) {
                tabStatus.innerHTML += '<div style="color: lightgreen; font-weight: bold;">Target dialog found! Pressing Enter to open.</div>';
              }
            `);
            
            await tools.sleep(1000);
            
            // Нажимаем Enter для открытия диалога
            await browser.interact({ keyPress: 'Enter' });
            await tools.sleep(5000);
            
            // Проверяем, открылся ли диалог
            const currentUrl = await browser.activeTab.getJsValue('window.location.href');
            const isDialogPage = currentUrl.includes('/messages/');
            
            if (isDialogPage) {
              // Получаем имя пользователя для проверки
              const actualName = await browser.activeTab.getJsValue(`
                document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || null
              `);
              
              tools.log('info', `Successfully opened dialog with ${actualName} using Tab+Enter`);
              
              // Очищаем визуализацию
              await browser.activeTab.getJsValue(`
                const markers = document.querySelectorAll('.tab-debug-marker');
                markers.forEach(m => m.remove());
              `);
              
              return true;
            } else {
              tools.log('error', `Failed to open dialog with ${userName} using Tab+Enter`);
            }
          } else {
            // Нашли диалог, но не с целевым пользователем
            tools.log('info', `Found dialog with ${focusInfo.userName}, continuing Tab navigation`);
          }
        }
      }
      
      if (!dialogFound) {
        tools.log('warn', `Target dialog with ${userName} not found after ${maxTabPresses} Tab presses`);
        
        // Очищаем визуализацию
        await browser.activeTab.getJsValue(`
          const markers = document.querySelectorAll('.tab-debug-marker');
          markers.forEach(m => m.remove());
        `);
        
        return false;
      }
      
      // Очищаем визуализацию
      await browser.activeTab.getJsValue(`
        const markers = document.querySelectorAll('.tab-debug-marker');
        markers.forEach(m => m.remove());
      `);
      
      return false;
    } catch (error) {
      tools.log('error', `Error opening dialog with Tab navigation`, { error: error.message });
      
      // Очищаем визуализацию при ошибке
      try {
        await browser.activeTab.getJsValue(`
          const markers = document.querySelectorAll('.tab-debug-marker');
          markers.forEach(m => m.remove());
        `);
      } catch (e) {
        // Игнорируем ошибки при очистке
      }
      
      return false;
    }
  }

  
  // Вспомогательная функция для обработки попапов
  async function handlePopups(browser) {
    try {
      const popupExists = await browser.activeTab.getJsValue(`
        !!document.querySelector('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"],[class*="popup"],[class*="modal"]')
      `);
      
      if (popupExists) {
        tools.log('info', 'Popup detected, handling it');
        
        // Устанавливаем куки согласия
        await browser.activeTab.getJsValue(`
          (function() {
            const now = new Date();
            const expiryDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
            
            document.cookie = "ccpaConsentAll=true; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
            document.cookie = "consentStatus=consentedAll; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
            document.cookie = "consentUUID=cc943502-7f84-428c-b49e-fd130e1770fc_43; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
            document.cookie = "euconsent-v2=CQQrhAAQQrhAAAGABCENBlFgAP_gAABAACJwF5wBgAFABFACYAFIApoC8wAKACAKEgBABMAXmOgBABMAXmSgBABMAXmUgBABMAXmVAAgAKAA.YAAAAAAAAAAA; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
            
            // Скрываем все попапы
            const containers = document.querySelectorAll('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"],[class*="popup"],[class*="modal"]');
            containers.forEach(container => {
              container.style.display = 'none';
            });
            
            return true;
          })()
        `);
        
        tools.log('info', 'Popup handled');
      }
    } catch (error) {
      tools.log('error', 'Error handling popups', { error: error.message });
    }
  }

/**
 * Собирает сообщения из открытого диалога с улучшенным извлечением ID из URL
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Object} Объект с данными диалога и сообщениями
 */

// async function collectMessages(browser) {
//   try {
//     tools.log('info', 'Collecting messages from dialog with enhanced identification');
    
//     // Извлечение идентификаторов пользователя (оставляем без изменений)
//     const userInfo = await browser.activeTab.getJsValue(`
//       // ...существующий код извлечения userInfo...
//     `);
    
//     // Изменяем часть кода, отвечающую за формирование messageId
//     const messages = await browser.activeTab.getJsValue(`
//       (function() {
//         // Функция для извлечения времени в формате timestamp (оставляем без изменений)
//         function extractTimestamp(timeString) {
//           // ...существующий код...
//         }
        
//         // Найти все элементы сообщений с расширенными селекторами (оставляем без изменений)
//         const messageElements = document.querySelectorAll(
//           '[data-qa="message-container"], ' +
//           '[data-qa="chat-message"], ' +
//           '.csms-message-item, ' +
//           '.csms-chat-message-item, ' +
//           '.message, ' +
//           '[data-qa="message"]'
//         );
        
//         console.log("Found " + messageElements.length + " messages in dialog");
        
//         // Извлечь информацию из каждого сообщения
//         return Array.from(messageElements).map((message, index) => {
//           try {
//             // Определить направление сообщения (оставляем без изменений)
//             let direction = message.getAttribute('data-qa-message-direction');
            
//             const isOutgoing = 
//               direction === 'out' ||
//               message.classList.contains('csms-message-item--outgoing') ||
//               message.classList.contains('message--outgoing') ||
//               message.classList.contains('csms-chat-message-item--out') ||
//               message.getAttribute('data-qa-message-position') === 'outgoing' ||
//               message.getAttribute('data-qa-direction') === 'outgoing';
            
//             // Получить текст сообщения (оставляем без изменений)
//             let text = '';
//             const textElement = message.querySelector(
//               // ...существующий код...
//             );
            
//             if (textElement) {
//               text = textElement.innerText.trim();
//             }
            
//             // Получить время сообщения (оставляем без изменений)
//             let timestamp = '';
//             let rawTime = '';
//             const timeElement = message.querySelector(
//               // ...существующий код...
//             );
            
//             if (timeElement) {
//               rawTime = timeElement.innerText.trim();
//               timestamp = extractTimestamp(rawTime);
//             } else {
//               timestamp = new Date().toISOString();
//             }
            
//             // Проверить, есть ли вложения (оставляем без изменений)
//             const hasAttachment = !!message.querySelector(
//               // ...существующий код...
//             );
            
//             // ИЗМЕНЕНО: Получить или создать messageId, используя только индекс
//             let messageId = message.getAttribute('data-qa-message-id') ||
//                             message.getAttribute('data-message-id') ||
//                             message.getAttribute('id');
            
//             // Если ID не найден, создаем простой ID, основанный только на индексе
//             if (!messageId) {
//               messageId = 'msg_' + index;
//             }
            
//             return {
//               messageId,
//               text,
//               isOutgoing,
//               isIncoming: !isOutgoing,
//               timestamp,
//               rawTime,
//               hasAttachment,
//               index
//             };
//           } catch (error) {
//             console.error("Error processing message:", error);
//             return null;
//           }
//         }).filter(Boolean); // Удаляем null значения
//       })()
//     `);
    
//     // Оставшаяся часть функции без изменений
    
//     return {
//       userInfo,
//       messages
//     };
//   } catch (error) {
//     tools.log('error', 'Error collecting messages with enhanced identification', { error: error.message });
//     return {
//       userInfo: null,
//       messages: []
//     };
//   }
// }

/**
 * Собирает сообщения из открытого диалога с улучшенной идентификацией пользователя
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Object} Объект с данными диалога и сообщениями
 */
async function collectMessages(browser) {
  try {
    tools.log('info', 'Collecting messages from dialog with enhanced identification');
    
    // Логируем полный URL страницы
    const currentUrl = await browser.activeTab.getJsValue(`window.location.href`);
    tools.log('info', `Current dialog URL: ${currentUrl}`);
    
    // Wait for DOM content to be loaded
    await browser.waitForLoad('DomContentLoaded', { timeoutMs: 5000 });
    
    // Извлекаем и логируем подробную информацию об URL и ID пользователя
    const userIdData = await browser.activeTab.getJsValue(`
      (function() {
        const urlPath = window.location.pathname;
        const pathParts = urlPath.split('/');
        let userId = null;
        
        // Проверяем стандартную структуру: /messages/[userId]
        if (pathParts.length > 2 && pathParts[1] === 'messages') {
          userId = pathParts[2];
          console.log('Found userId in standard URL path:', userId);
        }
        
        // Проверяем структуру с локализацией: /uk/messages/[userId] или другой язык
        else if (pathParts.length > 3 && pathParts[2] === 'messages') {
          userId = pathParts[3];
          console.log('Found userId in localized URL path:', userId);
        }
        
        // Дополнительно пытаемся извлечь ID из URL, если он имеет формат zAhMAC...
        if (!userId) {
          for (const part of pathParts) {
            if (part && part.startsWith('zAhMAC')) {
              userId = part;
              console.log('Found userId by pattern zAhMAC in URL:', userId);
              break;
            }
          }
        }
        
        // Способ 2: Извлечение из data-атрибутов
        let dataUserId = null;
        const userIdElements = document.querySelectorAll('[data-user-id], [data-userId], [data-userid]');
        for (const el of userIdElements) {
          const potentialId = el.getAttribute('data-user-id') || 
                             el.getAttribute('data-userId') ||
                             el.getAttribute('data-userid');
          if (potentialId && potentialId.length > 5) {
            dataUserId = potentialId;
            console.log('Found userId in data attribute:', dataUserId);
            break;
          }
        }
        
        // Способ 3: Поиск в meta-тегах
        let metaUserId = null;
        const metaTags = document.querySelectorAll('meta[property], meta[name]');
        for (const meta of metaTags) {
          const property = meta.getAttribute('property') || meta.getAttribute('name');
          if (property && (property.includes('user') || property.includes('profile'))) {
            metaUserId = meta.getAttribute('content');
            console.log('Found userId in meta tag:', metaUserId);
            break;
          }
        }
        
        // Способ 4: Извлечение из JavaScript-объектов на странице
        let jsUserId = null;
        try {
          // Проверяем наличие глобальных объектов с данными пользователя
          if (window.Badoo && window.Badoo.currentUser) {
            jsUserId = window.Badoo.currentUser.id;
            console.log('Found userId in Badoo object:', jsUserId);
          }
        } catch (e) {
          console.error('Error checking JS objects:', e);
        }
        
        // Определяем лучший ID из найденных
        const bestUserId = userId || dataUserId || metaUserId || jsUserId || null;
        
        return {
          fullUrl: window.location.href,
          urlPath: urlPath,
          pathParts: pathParts,
          extractedIdFromUrl: userId,
          extractedIdFromData: dataUserId,
          extractedIdFromMeta: metaUserId,
          extractedIdFromJs: jsUserId,
          bestUserId: bestUserId
        };
      })()
    `);
    
    tools.log('info', `URL analysis: ${JSON.stringify(userIdData)}`);
    
    // Извлекаем информацию о пользователе
    const userInfo = await browser.activeTab.getJsValue(`
      (function() {
        try {
          // Get profile info from header
          const nameElement = document.querySelector('.csms-profile-info__name-inner');
          const userName = nameElement ? nameElement.innerText.trim() : 'Unknown';
          
          // Get avatar if available
          const avatarElement = document.querySelector('.csms-avatar__image');
          const avatarSrc = avatarElement ? avatarElement.getAttribute('src') : null;
          
          // Check online status
          const onlineIndicator = document.querySelector('.csms-profile-status--online');
          const isOnline = !!onlineIndicator;
          
          // Additional info for debugging
          const profileElements = {};
          const profileAttrs = ['data-user-id', 'data-profile-id', 'data-connection-id'];
          document.querySelectorAll('[data-user-id], [data-profile-id], [data-connection-id]').forEach(el => {
            profileAttrs.forEach(attr => {
              if (el.hasAttribute(attr)) {
                profileElements[attr] = el.getAttribute(attr);
              }
            });
          });
          
          return {
            userName,
            avatarSrc,
            isOnline,
            profileElements
          };
        } catch (error) {
          console.error("Error extracting user info:", error);
          return { userName: 'Unknown' };
        }
      })()
    `);
    
    // Присваиваем лучший найденный ID
    userInfo.userId = userIdData.bestUserId;
    tools.log('info', `User info: ${JSON.stringify(userInfo)}`);
    
    // Извлекаем сообщения
    const messages = await browser.activeTab.getJsValue(`
      (function() {
        // Helper function to extract timestamp
        function extractTimestamp(timeString) {
          if (!timeString) return new Date().toISOString();
          
          // Handle various time formats
          if (timeString.includes('сьогодні') || timeString.includes('сегодня') || timeString.includes('today')) {
            const today = new Date();
            return today.toISOString();
          } else if (timeString.includes('вчора') || timeString.includes('вчера') || timeString.includes('yesterday')) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            return yesterday.toISOString();
          } else if (timeString.match(/\\d+ год/)) {
            // Hours ago
            const hours = parseInt(timeString.match(/\\d+/)[0]);
            const date = new Date();
            date.setHours(date.getHours() - hours);
            return date.toISOString();
          } else if (timeString.match(/\\d+ хв/)) {
            // Minutes ago
            const minutes = parseInt(timeString.match(/\\d+/)[0]);
            const date = new Date();
            date.setMinutes(date.getMinutes() - minutes);
            return date.toISOString();
          }
          
          return new Date().toISOString();
        }
        
        // Find all message elements
        const messageElements = document.querySelectorAll(
          '.chat-message .csms-chat-message-item, ' +
          '[data-qa="chat-message"], ' + 
          '.csms-chat-message-item'
        );
        
        console.log("Found " + messageElements.length + " message elements");
        
        // Process each message
        return Array.from(messageElements).map((message, index) => {
          try {
            // Determine message direction
            const direction = message.getAttribute('data-qa-message-direction');
            
            const isOutgoing = 
              direction === 'out' ||
              message.classList.contains('csms-chat-message-item--out') ||
              message.classList.contains('csms-message-item--outgoing');
            
            // Get message text
            let text = '';
            const textElement = message.querySelector('.csms-chat-message-content-text__message span, .csms-p-1');
            
            if (textElement) {
              text = textElement.innerText.trim();
            }
            
            // Get timestamp
            let timestamp = '';
            let rawTime = '';
            const timeElement = message.closest('.chat-message')?.querySelector('.csms-chat-date');
            
            if (timeElement) {
              rawTime = timeElement.innerText.trim();
              timestamp = extractTimestamp(rawTime);
            } else {
              timestamp = new Date().toISOString();
            }
            
            // Use index only for message ID
            const messageId = 'msg_' + index;
            
            return {
              messageId,
              text,
              isOutgoing,
              isIncoming: !isOutgoing,
              timestamp,
              rawTime,
              index
            };
          } catch (error) {
            console.error("Error processing message:", error);
            return null;
          }
        }).filter(Boolean); // Remove null entries
      })()
    `);
    
    // Логируем детали сообщений
    if (messages && messages.length > 0) {
      tools.log('info', `Extracted ${messages.length} messages from dialog with ${userInfo.userName}`);
      tools.log('info', `First message: ${JSON.stringify(messages[0])}`);
      tools.log('info', `Last message: ${JSON.stringify(messages[messages.length - 1])}`);
    } else {
      tools.log('info', `No messages found in dialog with ${userInfo.userName}`);
    }
    
    return {
      userInfo,
      messages
    };
  } catch (error) {
    tools.log('error', 'Error collecting messages with enhanced identification', { error: error.message });
    return {
      userInfo: { userName: 'Unknown' },
      messages: []
    };
  }
}

/**
 * Отправляет сообщение в открытом диалоге используя только координаты
 * Имплементация из старого скрипта с фиксированными координатами
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {string} message - Текст сообщения
 * @returns {boolean} Успешность операции
 */
async function sendMessage(browser, message) {
  try {
    tools.log('info', `Sending message: "${message}"`);
    
    // Проверяем, требуется ли ручное действие для отправки сообщения
    if (!config.ACTION_CONFIG.sendMessage) {
      tools.log('info', 'Send message configured as manual action');
      return false;
    }
    
    // Фиксированные координаты для действий в диалоге из старого скрипта
    const DIALOG_ACTIONS = {
      messageInput: { x: 600, y: 750, comment: "Ввод сообщения" },
      sendButton: { x: 936, y: 752, comment: "Отправка сообщения" },
      closeNotify: { x: 580, y: 733, comment: "Закрыть уведомление" }
    };
    
    // 1. Начальная пауза
    await tools.sleep(1000);
    
    // 2. Клик по области ввода сообщения по координатам
    tools.log('info', 'Clicking on message input field');
    await browser.interact({ move: [DIALOG_ACTIONS.messageInput.x, DIALOG_ACTIONS.messageInput.y] });
    await tools.sleep(500);
    await browser.interact({ click: [DIALOG_ACTIONS.messageInput.x, DIALOG_ACTIONS.messageInput.y] });
    await tools.sleep(2000);
    
    // 3. Пауза перед вводом текста
    await tools.sleep(tools.getRandomInterval({ min: 500, max: 800 }));
    
    // 4. Вводим текст сообщения
    tools.log('info', 'Typing message');
    await browser.interact({ type: message });
    
    
    // 5. Пауза перед отправкой
    await tools.sleep(tools.getRandomInterval({ min: 800, max: 1000 }));
    
    // 6. Клик по кнопке отправки по координатам
    tools.log('info', 'Clicking send button');
    await browser.interact({ move: [DIALOG_ACTIONS.sendButton.x, DIALOG_ACTIONS.sendButton.y] });
    await tools.sleep(tools.getRandomInterval({ min: 300, max: 500 }));
    await browser.interact({ click: [DIALOG_ACTIONS.sendButton.x, DIALOG_ACTIONS.sendButton.y] });
    
    // 7. Ожидание отправки
    await tools.sleep(2000);
    
    // 8. Закрытие уведомления по координатам, если появилось
    tools.log('info', 'Closing notification if present');
    await browser.interact({ move: [DIALOG_ACTIONS.closeNotify.x, DIALOG_ACTIONS.closeNotify.y] });
    await tools.sleep(tools.getRandomInterval({ min: 200, max: 400 }));
    await browser.interact({ click: [DIALOG_ACTIONS.closeNotify.x, DIALOG_ACTIONS.closeNotify.y] });
    
    tools.log('info', 'Message sent successfully');
    return true;
  } catch (error) {
    tools.log('error', 'Error sending message', { error: error.message });
    return false;
  }
}

/**
 * Отправляет сообщение в открытом диалоге, используя Tab-навигацию
 * Альтернативный метод к стандартному sendMessage
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {string} message - Текст сообщения
 * @returns {boolean} Успешность операции
 */

async function sendMessageUsingTab(browser, message) {
  try {
    const { KeyboardKey } = require('@ulixee/unblocked-specification/agent/interact/IKeyboardLayoutUS');
    tools.log('info', `Starting sendMessageUsingTab function for message: "${message}"`);
    
    // Расширенное логирование для анализа текущего состояния страницы
    const pageAnalysis = await browser.activeTab.getJsValue(`
      (function() {
        const analysis = {
          url: window.location.href,
          title: document.title,
          activeElement: null,
          visibleModals: [],
          inputFields: [],
          buttons: [],
          messageElements: []
        };
        
        // Анализ активного элемента
        if (document.activeElement && document.activeElement !== document.body) {
          analysis.activeElement = {
            tagName: document.activeElement.tagName,
            id: document.activeElement.id || 'none',
            className: document.activeElement.className || 'none',
            textContent: document.activeElement.textContent?.substring(0, 50) || 'none',
            attributes: {}
          };
          
          // Собираем атрибуты активного элемента
          for (const attr of document.activeElement.attributes) {
            analysis.activeElement.attributes[attr.name] = attr.value;
          }
        }
        
        // Поиск модальных окон
        const modalSelectors = [
          '.csms-action-sheet', 
          '.csms-modal',
          '.popup',
          '.dialog',
          '.csms-overlay',
          '.csms-backdrop'
        ];
        
        for (const selector of modalSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              analysis.visibleModals.push({
                selector: selector,
                className: element.className,
                text: element.textContent?.substring(0, 100).trim().replace(/\\s+/g, ' ') || 'empty',
                buttons: Array.from(element.querySelectorAll('button')).map(btn => ({
                  text: btn.textContent?.trim() || 'no-text',
                  className: btn.className
                }))
              });
            }
          }
        }
        
        // Поиск кнопок действий (action-row)
        const actionRows = document.querySelectorAll('.csms-action-row, [data-qa="action-sheet-item"]');
        if (actionRows.length > 0) {
          analysis.actionRows = Array.from(actionRows).map(row => ({
            text: row.textContent?.trim().replace(/\\s+/g, ' ') || 'empty',
            className: row.className,
            attributes: {
              'data-qa': row.getAttribute('data-qa') || 'none'
            }
          }));
        }
        
        // Поиск полей ввода
        const inputSelectors = [
          '#chat-composer-input-message',
          '.csms-chat-controls-base-input-message__field',
          '[data-qa="chat-input-textarea"]',
          'textarea',
          'input[type="text"]',
          '[contenteditable="true"]'
        ];
        
        for (const selector of inputSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              analysis.inputFields.push({
                selector: selector,
                id: element.id || 'none',
                className: element.className || 'none',
                placeholder: element.placeholder || 'none',
                visible: element.offsetWidth > 0 && element.offsetHeight > 0,
                attributes: {
                  'data-qa': element.getAttribute('data-qa') || 'none'
                }
              });
            }
          }
        }
        
        // Поиск кнопок отправки
        const buttonSelectors = [
          '[data-qa="messenger-chat-send-circle"]',
          '.csms-chat-composer-action--active',
          'button[type="submit"]',
          '.send-button',
          '.message-send-button'
        ];
        
        for (const selector of buttonSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              analysis.buttons.push({
                selector: selector,
                text: element.textContent?.trim() || 'no-text',
                className: element.className || 'none',
                visible: element.offsetWidth > 0 && element.offsetHeight > 0,
                attributes: {
                  'data-qa': element.getAttribute('data-qa') || 'none',
                  'type': element.getAttribute('type') || 'none'
                }
              });
            }
          }
        }
        
        // Поиск сообщений
        const messageSelectors = [
          '[data-qa="message-container"]',
          '[data-qa="chat-message"]',
          '.csms-message-item',
          '.csms-chat-message-item',
          '.message'
        ];
        
        for (const selector of messageSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            // Ограничиваем до последних 3 сообщений
            const lastMessages = Array.from(elements).slice(-3);
            for (const element of lastMessages) {
              let messageText = '';
              
              // Пытаемся извлечь текст сообщения из различных возможных элементов
              const textElements = element.querySelectorAll('.csms-p-1, [data-qa="message-text"], .csms-message-item__text, .csms-chat-message-content-text__message span');
              for (const textEl of textElements) {
                messageText = textEl.textContent?.trim() || '';
                if (messageText) break;
              }
              
              if (!messageText) {
                messageText = element.textContent?.trim().substring(0, 100) || 'empty';
              }
              
              analysis.messageElements.push({
                selector: selector,
                text: messageText,
                isOutgoing: element.classList.contains('csms-chat-message-item--out') || 
                           element.getAttribute('data-qa-message-direction') === 'out',
                className: element.className || 'none'
              });
            }
          }
        }
        
        return analysis;
      })()
    `);
    
    // tools.log('info', `Page analysis: ${JSON.stringify(pageAnalysis, null, 2)}`);
    
    // Проверяем наличие модального окна и закрываем его
    if (pageAnalysis.visibleModals.length > 0 || (pageAnalysis.actionRows && pageAnalysis.actionRows.length > 0)) {
      tools.log('info', 'Found modal dialog or action sheet, attempting to close it');
      
      // Нажимаем ESC для закрытия модального окна
      await browser.interact({ keyPress: KeyboardKey.Escape });
      tools.log('info', 'Pressed Escape key to close modal');
      
      // Ждем закрытия модального окна
      await tools.sleep(2000);
    }
    
    // 1. First reset focus
    try {
      await browser.activeTab.getJsValue(`
        if (document.activeElement) {
          document.activeElement.blur();
        }
        console.log('Focus reset successfully');
      `);
      tools.log('info', 'Focus reset successfully');
    } catch (focusError) {
      tools.log('warn', `Error resetting focus: ${focusError.message}`);
    }
    
    await tools.sleep(500);
    
    // 2. Start Tab navigation to find the input field
    let foundInputField = false;
    const maxTabPresses = 30; // Maximum Tab presses
    
    tools.log('info', 'Starting Tab navigation to find input field');
    for (let i = 0; i < maxTabPresses; i++) {
      // Press Tab - используем только KeyboardKey.Tab
      await browser.interact({ keyPress: KeyboardKey.Tab });
      await tools.sleep(300);
      
      // Check if we're on an input field
      try {
        const activeElementInfo = await browser.activeTab.getJsValue(`
          (function() {
            const activeElement = document.activeElement;
            
            if (!activeElement || activeElement === document.body) {
              return { 
                isInput: false, 
                tagName: 'none', 
                id: 'none',
                className: 'none'
              };
            }
            
            // Check if element is a message input field
            const isInputField = 
              activeElement && 
              (activeElement.tagName === 'TEXTAREA' || 
               activeElement.tagName === 'INPUT' ||
               activeElement.getAttribute('contenteditable') === 'true' ||
               activeElement.classList.contains('csms-chat-controls-base-input-message__field') ||
               activeElement.hasAttribute('data-qa') && activeElement.getAttribute('data-qa').includes('input') ||
               activeElement.classList.contains('message-input') ||
               activeElement.placeholder && activeElement.placeholder.toLowerCase().includes('message'));
            
            return {
              isInput: isInputField,
              tagName: activeElement.tagName,
              id: activeElement.id || 'none',
              className: activeElement.className || 'none',
              placeholder: activeElement.placeholder || 'none',
              attributes: {
                contenteditable: activeElement.getAttribute('contenteditable') || 'none',
                'data-qa': activeElement.getAttribute('data-qa') || 'none'
              }
            };
          })()
        `);
        
        // tools.log('info', `Tab #${i+1} active element: ${JSON.stringify(activeElementInfo)}`);
        
        if (activeElementInfo.isInput) {
          foundInputField = true;
          tools.log('info', `Found input field with Tab after ${i+1} presses. Element details: ${JSON.stringify(activeElementInfo)}`);
          break;
        }
      } catch (checkError) {
        tools.log('error', `Error checking active element on Tab #${i+1}: ${checkError.message}`);
      }
    }
    
    if (!foundInputField) {
      tools.log('error', 'Could not find message input field using Tab navigation');
      return false;
    }
    
    // 3. Type message
    tools.log('info', `Typing message text: "${message}"`);
    await tools.sleep(500);
    
    try {
      tools.log('info', 'Attempting to type message with interact({ type }) method');
      await browser.interact({ type: message });
      tools.log('info', 'Message typing completed successfully');
    } catch (typeError) {
      tools.log('warn', `Error typing message: ${typeError.message}`);
      
      // Alternative approach - type character by character
      tools.log('info', 'Trying character-by-character typing as fallback');
      try {
        for (const char of message) {
          await browser.interact({ type: char });
          await tools.sleep(50);
        }
        tools.log('info', 'Character-by-character typing completed');
      } catch (charTypeError) {
        tools.log('error', `Error typing character-by-character: ${charTypeError.message}`);
        return false;
      }
    }
    
    // 4. Press Tab to move to send button
    tools.log('info', 'Pressing Tab to move to send button');
    await tools.sleep(500);
    
    // Используем только KeyboardKey.Tab
    await browser.interact({ keyPress: KeyboardKey.Tab });
    tools.log('info', 'Tab pressed successfully to move to send button');
    
    await tools.sleep(500);
    
    // 5. Check if we're on the send button
    let isSendButton = false;
    let sendButtonInfo = {};
    
    try {
      sendButtonInfo = await browser.activeTab.getJsValue(`
        (function() {
          const activeElement = document.activeElement;
          
          if (!activeElement || activeElement === document.body) {
            return { 
              isSendButton: false, 
              tagName: 'none', 
              id: 'none',
              className: 'none'
            };
          }
          
          // Check if element is a send button
          const isSendButton = 
            activeElement && 
            ((activeElement.tagName === 'BUTTON' && 
              (activeElement.textContent.includes('Send') || 
               activeElement.textContent.includes('Trimite') ||
               activeElement.hasAttribute('data-qa') && activeElement.getAttribute('data-qa').includes('send'))) ||
             activeElement.classList.contains('message-send-button') ||
             activeElement.classList.contains('send-button') ||
             activeElement.classList.contains('csms-chat-composer-action--active'));
          
          return {
            isSendButton: isSendButton,
            tagName: activeElement.tagName,
            id: activeElement.id || 'none',
            className: activeElement.className || 'none',
            textContent: activeElement.textContent || 'none',
            attributes: {
              type: activeElement.getAttribute('type') || 'none',
              'data-qa': activeElement.getAttribute('data-qa') || 'none'
            }
          };
        })()
      `);
      
      isSendButton = sendButtonInfo.isSendButton;
      tools.log('info', `Send button check result: ${JSON.stringify(sendButtonInfo)}`);
    } catch (checkError) {
      tools.log('error', `Error checking if on send button: ${checkError.message}`);
    }
    
    // 6. Press Enter to send the message
    if (!isSendButton) {
      tools.log('warn', 'Could not find send button with Tab, trying Enter key directly on input field');
      // If we didn't find the send button, go back to the input field and use Enter
      try {
        await browser.interact({ keyPress: KeyboardKey.ShiftLeft });
        await tools.sleep(200);
        await browser.interact({ keyPress: KeyboardKey.Tab });
        tools.log('info', 'Successfully shifted focus back to input field');
      } catch (shiftFocusError) {
        tools.log('error', `Error shifting focus back to input: ${shiftFocusError.message}`);
      }
      await tools.sleep(500);
    } else {
      tools.log('info', `Found send button, details: ${JSON.stringify(sendButtonInfo)}`);
    }
    
    // 7. Send the message - используем только KeyboardKey.Enter
    tools.log('info', 'Pressing Enter to send message...');
    let enterKeySuccess = false;
    
    await browser.interact({ keyPress: KeyboardKey.Enter });
    tools.log('info', 'Enter key pressed successfully with KeyboardKey.Enter');
    enterKeySuccess = true;
    
    // 8. Wait for the message to be sent
    tools.log('info', 'Waiting for message to be sent...');
    await tools.sleep(3000);
    
    // 9. Check message status with more robust approach
    tools.log('info', 'Starting message verification in DOM');
    
    try {
      const messageSuccess = await browser.activeTab.getJsValue(`
        (function() {
          try {
            // Get text of message for comparison
            const messageText = ${JSON.stringify(message)};
            console.log('Verifying message: ' + messageText);
            
            // Using the SAME selectors that work in collectMessages
            const messageElements = document.querySelectorAll(
              '[data-qa="message-container"], ' +
              '[data-qa="chat-message"], ' +
              '.csms-message-item, ' +
              '.csms-chat-message-item, ' +
              '.message, ' +
              '[data-qa="message"]'
            );
            
            console.log('Found ' + messageElements.length + ' message elements');
            
            let messagesInfo = [];
            
            // Iterate from the end (most recent messages first)
            for (let i = messageElements.length - 1; i >= Math.max(0, messageElements.length - 5); i--) {
              try {
                const msgElement = messageElements[i];
                
                // Using the SAME direction detection from collectMessages
                const direction = msgElement.getAttribute('data-qa-message-direction');
                
                const isOutgoing = 
                  direction === 'out' ||
                  msgElement.classList.contains('csms-message-item--outgoing') ||
                  msgElement.classList.contains('message--outgoing') ||
                  msgElement.classList.contains('csms-chat-message-item--out') ||
                  msgElement.getAttribute('data-qa-message-position') === 'outgoing' ||
                  msgElement.getAttribute('data-qa-direction') === 'outgoing';
                
                // Using the SAME text selection logic from collectMessages
                let content = null;
                const textElement = msgElement.querySelector(
                  '[data-qa="message-text"], ' +
                  '.csms-message-item__text, ' +
                  '.csms-chat-message-content-text__message span, ' +
                  '.csms-p-1, ' +
                  '.message__text, ' +
                  '.text-content'
                );
                
                if (textElement) {
                  content = textElement.innerText.trim();
                }
                
                // If text still not found, try a more aggressive approach
                if (!content) {
                  // Collect text from all spans and divs in the message
                  const allTextElements = msgElement.querySelectorAll('span, div');
                  for (const element of allTextElements) {
                    const elementText = element.textContent.trim();
                    if (elementText && elementText.length > 3) {
                      content = elementText;
                      break;
                    }
                  }
                }
                
                messagesInfo.push({
                  index: i,
                  isOutgoing: isOutgoing,
                  content: content,
                  matchesTarget: content && content.includes(messageText)
                });
                
                if (isOutgoing && content && content.includes(messageText)) {
                  return { 
                    found: true, 
                    exact: content === messageText,
                    messagesInfo: messagesInfo
                  };
                }
              } catch (err) {
                console.error('Error checking message ' + i + ': ' + err.message);
                messagesInfo.push({
                  index: i,
                  error: err.message
                });
                continue; // Skip this message if error
              }
            }
            
            return { 
              found: false,
              messagesInfo: messagesInfo
            };
          } catch (mainError) {
            console.error('Main verification error: ' + mainError.message);
            return { 
              found: false, 
              error: mainError.message 
            };
          }
        })()
      `);
      
      if (messageSuccess && messageSuccess.found) {
        tools.log('info', `Message sent and found in DOM! Details: ${JSON.stringify(messageSuccess)}`);
        return true;
      } else {
        tools.log('warn', `Message not found in DOM. Details: ${JSON.stringify(messageSuccess)}`);
        // Consider as success anyway if Enter key press was successful
        if (enterKeySuccess) {
          tools.log('info', 'Considering as success anyway since Enter key press was successful');
          return true;
        }
        return false;
      }
    } catch (verificationError) {
      tools.log('error', `Error during message verification: ${verificationError.message}`);
      
      // Return true anyway if Enter key press was successful
      if (enterKeySuccess) {
        tools.log('info', 'Considering as success anyway since Enter key press was successful');
        return true;
      }
      return false;
    }
  } catch (error) {
    tools.log('error', `MAIN ERROR in sendMessageUsingTab function: ${error.message}`);
    
    // Create a try-catch block to get the full error with stack trace
    try {
      throw error;
    } catch (e) {
      tools.log('error', `Full error details: ${e.stack || e.message}`);
    }
    
    return false;
  } finally {
    tools.log('info', 'Completed sendMessageUsingTab function execution');
  }
}


/**
 * Возвращается к списку диалогов используя только координаты
 * Имплементация из старого скрипта
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Успешность операции
 */
async function returnToDialogsList(browser) {
  try {
    tools.log('info', 'Returning to dialogs list');
    
    // Фиксированные координаты для кнопки "Назад"
    const DIALOG_ACTIONS = {
      backToList: { x: 350, y: 30, comment: "Возврат к списку" }
    };
    
    // Клик по кнопке "Назад" по координатам
    await browser.interact({ move: [DIALOG_ACTIONS.backToList.x, DIALOG_ACTIONS.backToList.y] });
    await tools.sleep(500);
    await browser.interact({ click: [DIALOG_ACTIONS.backToList.x, DIALOG_ACTIONS.backToList.y] });
    
    // Ожидание завершения навигации
    await tools.sleep(3000);
    
    // Проверка, успешно ли вернулись к списку
    const isDialogsList = await browser.activeTab.getJsValue(`
      !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
    `);
    
    // Если не успешно, делаем вторую попытку с немного другими координатами
    if (!isDialogsList) {
      await browser.interact({ move: [DIALOG_ACTIONS.backToList.x - 10, DIALOG_ACTIONS.backToList.y + 5] });
      await tools.sleep(500);
      await browser.interact({ click: [DIALOG_ACTIONS.backToList.x - 10, DIALOG_ACTIONS.backToList.y + 5] });
      
      // Ожидание завершения навигации после второй попытки
      await tools.sleep(3000);
      
      // Если и это не помогло, прямая навигация
      const currentUrl = await browser.activeTab.getJsValue('window.location.href');
      if (!currentUrl.includes('/connections')) {
        tools.log('info', 'Direct navigation to connections page');
        await browser.goto('https://badoo.com/connections');
        await browser.waitForPaintingStable();
        await tools.sleep(3000);
      }
    }
    
    tools.log('info', 'Successfully returned to dialogs list');
    return true;
  } catch (error) {
    tools.log('error', 'Error returning to dialogs list', { error: error.message });
    
    // Альтернативный способ возврата в случае ошибки через прямую навигацию
    try {
      tools.log('info', 'Attempting direct navigation to connections page after error');
      await browser.goto('https://badoo.com/connections');
      await browser.waitForPaintingStable();
      await tools.sleep(3000);
      return true;
    } catch (e) {
      tools.log('error', 'Failed to navigate to connections page', { error: e.message });
      return false;
    }
  }
}

/**
 * Возвращается к списку диалогов используя Tab-навигацию
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Успешность операции
 */
async function returnToDialogsListUsingTab(browser) {
  try {
    const { KeyboardKey } = require('@ulixee/unblocked-specification/agent/interact/IKeyboardLayoutUS');
    tools.log('info', 'Returning to dialogs list using Tab navigation');
    
    // Расширенное логирование текущего состояния страницы
    const pageAnalysis = await browser.activeTab.getJsValue(`
      (function() {
        const analysis = {
          url: window.location.href,
          title: document.title,
          activeElement: null,
          navigationButtons: []
        };
        
        // Анализ активного элемента
        if (document.activeElement && document.activeElement !== document.body) {
          analysis.activeElement = {
            tagName: document.activeElement.tagName,
            id: document.activeElement.id || 'none',
            className: document.activeElement.className || 'none',
            textContent: document.activeElement.textContent?.substring(0, 50) || 'none'
          };
        }
        
        // Поиск кнопок навигации
        const navButtonSelectors = [
          '.csms-navigation-bar__icon', 
          '[data-qa="navbar-icon"]',
          '.back-button',
          '.navigation-back',
          '.csms-navigation-bar__back',
          'button.csms-a11y-stretched-touch'
        ];
        
        for (const selector of navButtonSelectors) {
          const elements = document.querySelectorAll(selector);
          if (elements.length > 0) {
            for (const element of elements) {
              // Получаем координаты для потенциального клика
              const rect = element.getBoundingClientRect();
              analysis.navigationButtons.push({
                selector: selector,
                text: element.textContent?.trim() || 'no-text',
                className: element.className || 'none',
                x: Math.floor(rect.left + rect.width / 2),
                y: Math.floor(rect.top + rect.height / 2),
                visible: element.offsetWidth > 0 && element.offsetHeight > 0
              });
            }
          }
        }
        
        return analysis;
      })()
    `);
    
    // tools.log('info', `Page analysis: ${JSON.stringify(pageAnalysis, null, 2)}`);
    
    // Проверяем, находимся ли мы на странице диалога
    const isDialogPage = await browser.activeTab.getJsValue(`
      window.location.href.includes('/messages/') || 
      !!document.querySelector('.csms-chat-controls-base-input-message__field, [data-qa="chat-input-textarea"]')
    `);
    
    if (!isDialogPage) {
      tools.log('info', 'Already on dialogs list or other page');
      return true;
    }
    
    // ПРИОРИТЕТ 1: Tab-навигация для поиска кнопки "Назад"
    tools.log('info', 'Priority 1: Using Tab navigation to find back button');
    
    // 1. First reset focus
    try {
      await browser.activeTab.getJsValue(`
        if (document.activeElement) {
          document.activeElement.blur();
        }
        console.log('Focus reset successfully');
      `);
      tools.log('info', 'Focus reset successfully');
    } catch (focusError) {
      tools.log('warn', `Error resetting focus: ${focusError.message}`);
    }
    
    await tools.sleep(500);
    
    // 2. Start Tab navigation to find the back button
    let foundBackButton = false;
    const maxTabPresses = 20; // Maximum Tab presses
    
    tools.log('info', 'Starting Tab navigation to find back button');
    for (let i = 0; i < maxTabPresses; i++) {
      // Press Tab - используем только KeyboardKey.Tab
      await browser.interact({ keyPress: KeyboardKey.Tab });
      await tools.sleep(300);
      
      // Check if we're on a back button
      try {
        const activeElementInfo = await browser.activeTab.getJsValue(`
          (function() {
            const activeElement = document.activeElement;
            
            if (!activeElement || activeElement === document.body) {
              return { 
                isBackButton: false, 
                tagName: 'none', 
                id: 'none',
                className: 'none'
              };
            }
            
            // Check if element is a back button
            const isBackButton = 
              activeElement && 
              ((activeElement.tagName === 'BUTTON' || activeElement.tagName === 'A') && 
               (activeElement.classList.contains('csms-navigation-bar__icon') ||
                activeElement.classList.contains('back-button') ||
                activeElement.classList.contains('navigation-back') ||
                activeElement.classList.contains('csms-navigation-bar__back') ||
                activeElement.hasAttribute('data-qa') && (
                  activeElement.getAttribute('data-qa') === 'navbar-icon' ||
                  activeElement.getAttribute('data-qa') === 'back-button'
                )));
            
            return {
              isBackButton: isBackButton,
              tagName: activeElement.tagName,
              id: activeElement.id || 'none',
              className: activeElement.className || 'none',
              attributes: {
                'data-qa': activeElement.getAttribute('data-qa') || 'none'
              }
            };
          })()
        `);
        
        // tools.log('info', `Tab #${i+1} active element: ${JSON.stringify(activeElementInfo)}`);
        
        if (activeElementInfo.isBackButton) {
          foundBackButton = true;
          tools.log('info', `Found back button with Tab after ${i+1} presses. Element details: ${JSON.stringify(activeElementInfo)}`);
          break;
        }
      } catch (checkError) {
        tools.log('error', `Error checking active element on Tab #${i+1}: ${checkError.message}`);
      }
    }
    
    if (foundBackButton) {
      // Нажимаем Enter для клика по кнопке "Назад"
      tools.log('info', 'Pressing Enter to click back button');
      await browser.interact({ keyPress: KeyboardKey.Enter });
      await tools.sleep(3000);
      
      // Проверяем, успешно ли вернулись к списку
      const isDialogsList = await browser.activeTab.getJsValue(`
        !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
      `);
      
      if (isDialogsList) {
        tools.log('info', 'Successfully returned to dialogs list using Tab navigation');
        return true;
      }
      
      tools.log('warn', 'Tab+Enter did not return to dialogs list, trying next method');
    } else {
      tools.log('warn', 'Could not find back button using Tab navigation, trying next method');
    }
    
    // ПРИОРИТЕТ 2: Использование координат для клика по кнопке назад
    tools.log('info', 'Priority 2: Using coordinates from navigation buttons or fixed coordinates');
    
    // Если есть найденные кнопки навигации, пытаемся кликнуть по ним
    if (pageAnalysis.navigationButtons && pageAnalysis.navigationButtons.length > 0) {
      const visibleButtons = pageAnalysis.navigationButtons.filter(btn => btn.visible);
      
      if (visibleButtons.length > 0) {
        // Берем первую видимую кнопку
        const firstButton = visibleButtons[0];
        tools.log('info', `Clicking on navigation button at coordinates: ${firstButton.x}, ${firstButton.y}`);
        
        await browser.interact({ move: [firstButton.x, firstButton.y] });
        await tools.sleep(500);
        await browser.interact({ click: [firstButton.x, firstButton.y] });
        
        // Ожидание завершения навигации
        await tools.sleep(3000);
        
        // Проверяем, успешно ли вернулись к списку
        const isDialogsList = await browser.activeTab.getJsValue(`
          !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
        `);
        
        if (isDialogsList) {
          tools.log('info', 'Successfully returned to dialogs list using dynamic coordinates');
          return true;
        }
        
        tools.log('warn', 'Dynamic coordinates click did not return to dialogs list, trying fixed coordinates');
      }
    }
    
    // Используем фиксированные координаты как резервный вариант
    tools.log('info', 'Using fixed coordinates for back button');
    const DIALOG_ACTIONS = {
      backToList: { x: 350, y: 30, comment: "Возврат к списку" }
    };
    
    // Клик по кнопке "Назад" по координатам
    await browser.interact({ move: [DIALOG_ACTIONS.backToList.x, DIALOG_ACTIONS.backToList.y] });
    await tools.sleep(500);
    await browser.interact({ click: [DIALOG_ACTIONS.backToList.x, DIALOG_ACTIONS.backToList.y] });
    
    // Ожидание завершения навигации
    await tools.sleep(3000);
    
    // Проверка, успешно ли вернулись к списку
    const isDialogsList = await browser.activeTab.getJsValue(`
      !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
    `);
    
    if (isDialogsList) {
      tools.log('info', 'Successfully returned to dialogs list using fixed coordinates');
      return true;
    }
    
    // Если не успешно, делаем вторую попытку с немного другими координатами
    tools.log('info', 'Trying alternative fixed coordinates');
    await browser.interact({ move: [DIALOG_ACTIONS.backToList.x - 10, DIALOG_ACTIONS.backToList.y + 5] });
    await tools.sleep(500);
    await browser.interact({ click: [DIALOG_ACTIONS.backToList.x - 10, DIALOG_ACTIONS.backToList.y + 5] });
    
    // Ожидание завершения навигации после второй попытки
    await tools.sleep(3000);
    
    // Проверяем снова
    const isDialogsListAfterSecondClick = await browser.activeTab.getJsValue(`
      !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
    `);
    
    if (isDialogsListAfterSecondClick) {
      tools.log('info', 'Successfully returned to dialogs list using alternative fixed coordinates');
      return true;
    }
    
    // ПРИОРИТЕТ 3: Прямая навигация по URL
    tools.log('info', 'Priority 3: Using direct navigation to connections page');
    
    // Прямая навигация на страницу диалогов
    await browser.goto('https://badoo.com/connections');
    await browser.waitForPaintingStable();
    await tools.sleep(3000);
    
    // Проверка результата
    const finalCheck = await browser.activeTab.getJsValue(`
      !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
    `);
    
    if (finalCheck) {
      tools.log('info', 'Successfully returned to dialogs list using direct navigation');
      return true;
    } else {
      tools.log('error', 'Failed to return to dialogs list after all attempts');
      return false;
    }
  } catch (error) {
    tools.log('error', `Error in returnToDialogsListUsingTab: ${error.message}`);
    
    // В случае любой ошибки, пытаемся перейти напрямую
    try {
      tools.log('info', 'Attempting direct navigation after error');
      await browser.goto('https://badoo.com/connections');
      await browser.waitForPaintingStable();
      await tools.sleep(3000);
      return true;
    } catch (navError) {
      tools.log('error', `Failed direct navigation after error: ${navError.message}`);
      return false;
    }
  }
}

/**
 * Создает новый матч (диалог) для мужского аккаунта
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {Object} matchRequest - Данные запроса на матч
 * @returns {Object} Данные созданного диалога
 */
async function createMatch(browser, matchRequest) {
  try {
    tools.log('info', `Creating match for request ${matchRequest.id}`);
    
    // Проверяем, требуется ли ручное действие для создания матча
    if (!config.ACTION_CONFIG.createMatch) {
      tools.log('info', 'Create match configured as manual action');
      // Если ручное действие - возвращаем null, чтобы вызывающий код обработал
      return null;
    }
    
    // Переходим к разделу новых матчей
    await navigateToMatches(browser);
    
    // Ищем потенциальную собеседницу
    const potentialMatchElement = await browser.querySelector('.match-card');
    
    if (!potentialMatchElement) {
      tools.log('error', 'No potential matches found');
      return null;
    }
    
    // Получаем имя собеседницы
    const userName = await potentialMatchElement.querySelector('.user-name').$text();
    
    // Получаем ID (из атрибута или URL)
    const externalUserId = await potentialMatchElement.getAttribute('data-user-id');
    
    // Кликаем, чтобы создать матч
    await potentialMatchElement.querySelector('.like-button').$click();
    
    // Ожидаем открытия диалога
    await browser.waitForPaintingStable();
    
    // Проверяем, что диалог открылся
    const chatContainer = await browser.querySelector('.chat-container').$waitForVisible({
      timeoutMs: config.TIMINGS.waitForElement
    });
    
    if (!chatContainer) {
      tools.log('error', 'Chat container did not load after creating match');
      return null;
    }
    
    tools.log('info', `Match created successfully with user ${userName}`);
    
    return {
      externalUserId,
      userName
    };
  } catch (error) {
    tools.log('error', 'Error creating match', { error: error.message });
    return null;
  }
}

/**
 * Переходит к разделу новых матчей
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Успешность операции
 */
async function navigateToMatches(browser) {
  try {
    tools.log('info', 'Navigating to matches section');
    
    // Переход на главную страницу, если мы в диалоге
    const backButton = await browser.querySelector('.back-button');
    if (backButton) {
      await backButton.$click();
      await browser.waitForPaintingStable();
    }
    
    // Находим кнопку/вкладку "Матчи"
    const matchesTab = await browser.querySelector('.matches-tab');
    
    if (!matchesTab) {
      tools.log('error', 'Matches tab not found');
      return false;
    }
    
    // Кликаем по вкладке
    await matchesTab.$click();
    
    // Ожидаем загрузки раздела
    await browser.waitForPaintingStable();
    
    // Проверяем, что раздел загрузился
    const matchesContainer = await browser.querySelector('.matches-container').$waitForVisible({
      timeoutMs: config.TIMINGS.waitForElement
    });
    
    if (!matchesContainer) {
      tools.log('error', 'Matches container did not load');
      return false;
    }
    
    tools.log('info', 'Successfully navigated to matches section');
    return true;
  } catch (error) {
    tools.log('error', 'Error navigating to matches section', { error: error.message });
    return false;
  }
}

/**
 * Запрашивает ручное действие оператора
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {string} accountId - ID аккаунта
 * @param {string} actionType - Тип действия
 * @param {string} content - Содержимое (например, текст сообщения)
 * @param {string} instructions - Инструкции для оператора
 * @returns {boolean} Успешность выполнения действия
 */
async function requestManualAction(browser, accountId, actionType, content, instructions) {
  try {
    tools.log('info', `Requesting manual action ${actionType} for account ${accountId}`);
    
    // Создаем задачу в БД
    const db = await database.initDatabase();
    const actionId = await database.createOperatorAction(accountId, actionType, content, instructions);
    
    tools.log('info', `Created operator action with ID ${actionId}`);
    
    // Ожидаем завершения действия
    let status = null;
    const startTime = Date.now();
    const maxWaitTime = 10 * 60 * 1000; // 10 минут
    
    while (Date.now() - startTime < maxWaitTime) {
      // Проверяем статус каждые 2 секунды
      status = await database.checkOperatorActionStatus(actionId);
      
      if (status === 'completed') {
        tools.log('info', `Action ${actionId} completed by operator`);
        return true;
      } else if (status === 'cancelled') {
        tools.log('warn', `Action ${actionId} cancelled by operator`);
        return false;
      }
      
      // Пауза перед следующей проверкой
      await tools.sleep(2000);
    }
    
    tools.log('error', `Action ${actionId} timed out after ${maxWaitTime / 1000} seconds`);
    return false;
  } catch (error) {
    tools.log('error', `Error requesting manual action ${actionType}`, { error: error.message });
    return false;
  }
}

/**
 * Проверяет состояние браузера
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Object} Статус и дополнительная информация
 */
async function checkBrowserStatus(browser) {
  try {
    tools.log('info', 'Checking browser status');
    
    // Проверка, загружена ли страница
    const isLoaded = await browser.isPaintingStable;
    
    // Проверка на блокировку
    let isBlocked = false;
    
    try {
      // Проверяем наличие признаков блокировки
      // Например, сообщение о блокировке или перенаправление на страницу блокировки
      const blockMessage = await browser.querySelector('.block-message');
      if (blockMessage) {
        isBlocked = true;
      }
      
      // Или проверка по URL
      const currentUrl = await browser.url;
      if (currentUrl.includes('blocked') || currentUrl.includes('captcha')) {
        isBlocked = true;
      }
    } catch (error) {
      // Игнорируем ошибки при проверке на блокировку
    }
    
    // Проверка наличия ошибок соединения
    let connectionError = false;
    
    try {
      // Проверяем наличие ошибок сети
      const errorMessage = await browser.querySelector('.error-message');
      if (errorMessage) {
        const errorText = await errorMessage.$text();
        if (errorText.includes('connection') || errorText.includes('network')) {
          connectionError = true;
        }
      }
    } catch (error) {
      // Игнорируем ошибки при проверке на ошибки соединения
    }
    
    const status = {
      isLoaded,
      isBlocked,
      connectionError
    };
    
    tools.log('info', 'Browser status checked', status);
    return status;
  } catch (error) {
    tools.log('error', 'Error checking browser status', { error: error.message });
    return {
      isLoaded: false,
      isBlocked: false,
      connectionError: true
    };
  }
}


/**
 * Тестирование стратегий клика на последнем диалоге
 * с встроенной функцией скролла
 * 
 * @param {Object} browser - Экземпляр браузера Ulixee Hero
 * @returns {Promise<boolean>} Успешность выполнения всех тестов
 */
async function testClickStrategies(browser) {
  try {
    tools.log('info', '=== STARTING CLICK STRATEGY TEST ON LAST DIALOG ===');
    
    // Навигация к странице диалогов
    tools.log('info', 'Navigating to dialogs page...');
    await browser.goto('https://badoo.com/connections');
    await browser.waitForPaintingStable();
    await tools.sleep(3000);
    await handlePopups(browser);
    
    // Встроенная функция скролла для загрузки всех диалогов
    tools.log('info', 'Scrolling to load ALL dialogs...');
    
    // Получаем начальное количество диалогов
    const initialDialogCount = await browser.activeTab.getJsValue(`
      document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item').length
    `);
    
    tools.log('info', `Initial dialog count: ${initialDialogCount}`);
    
    // Используем mousewheel метод для скролла
    tools.log('info', 'Using mousewheel scrolling method');
    
    // Симулируем скролл колесом мыши
    await browser.activeTab.getJsValue(`
      (function simulateMouseWheel() {
        const totalScrolls = 25; // Достаточное количество скроллов
        let scrollCount = 0;
        
        function scroll() {
          if (scrollCount >= totalScrolls) return;
          
          // Скролл вниз
          window.scrollBy(0, 300);
          
          // Небольшая случайная задержка
          const delay = 100 + Math.random() * 150;
          setTimeout(() => {
            scrollCount++;
            scroll();
          }, delay);
        }
        
        scroll();
      })()
    `);
    
    // Ждем окончания скролла и загрузки контента
    await tools.sleep(4000);
    
    // Финальный скролл до самого конца
    await browser.activeTab.getJsValue(`
      window.scrollTo(0, 999999);
    `);
    
    await tools.sleep(2000);
    
    // Получаем общее количество загруженных диалогов
    const totalDialogsLoaded = await browser.activeTab.getJsValue(`
      document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item').length
    `);
    
    tools.log('info', `Total dialogs loaded after scrolling: ${totalDialogsLoaded}`);
    
    if (totalDialogsLoaded === 0) {
      tools.log('error', 'No dialogs found after scrolling');
      return false;
    }
    
    // Получаем полный список диалогов после скролла
    const dialogsList = await browser.activeTab.getJsValue(`
      (function() {
        const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
        return Array.from(dialogs).map((dialog, index) => {
          const nameElem = dialog.querySelector('.csms-profile-info__name-inner');
          return {
            index,
            name: nameElem ? nameElem.innerText.trim() : 'Unknown'
          };
        });
      })()
    `);
    
    // Определяем индекс последнего диалога
    const lastIndex = dialogsList.length - 1;
    const targetName = dialogsList[lastIndex].name;
    
    tools.log('info', `Testing on LAST dialog: ${targetName} (index ${lastIndex})`);
    
    // Скролл к последнему диалогу
    await browser.activeTab.getJsValue(`
      (function() {
        const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
        if (dialogs.length > ${lastIndex}) {
          dialogs[${lastIndex}].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return true;
      })()
    `);
    
    await tools.sleep(1000);
    
    // Добавляем визуальную маркировку
    await browser.activeTab.getJsValue(`
      (function() {
        // Очищаем предыдущие маркеры
        document.querySelectorAll('.debug-marker').forEach(el => el.remove());
        
        // Создаем панель отладки
        const debugPanel = document.createElement('div');
        debugPanel.className = 'debug-marker';
        debugPanel.style = 'position: fixed; top: 10px; right: 10px; background: rgba(0,0,0,0.7); color: white; padding: 10px; z-index: 10000; font-family: monospace; max-height: 80vh; overflow: auto;';
        debugPanel.innerHTML = '<h3>Click Strategy Test</h3><div id="debugLog"></div>';
        document.body.appendChild(debugPanel);
        
        // Маркируем целевой диалог (последний)
        const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
        if (dialogs.length > ${lastIndex}) {
          const target = dialogs[${lastIndex}];
          target.style.border = '3px solid red';
          target.style.position = 'relative';
          target.style.zIndex = '1000';
          target.setAttribute('data-test-target', 'true');
          
          const nameElement = target.querySelector('.csms-profile-info__name-inner');
          document.getElementById('debugLog').innerHTML += '<div>Target dialog (LAST): <b>' + 
            (nameElement?.innerText || 'Unknown') + '</b></div>';
          document.getElementById('debugLog').innerHTML += '<div>Total dialogs: ${dialogsList.length}</div>';
        } else {
          document.getElementById('debugLog').innerHTML += '<div>Target dialog not found at index ${lastIndex}</div>';
        }
        
        return true;
      })()
    `);
    
    // Пауза для наблюдения маркированного диалога
    tools.log('info', `Last dialog (${targetName}) marked for testing - pausing for observation`);
    await tools.sleep(3000);
    
    //=== СТРАТЕГИЯ 1: QUERYSELECTOR + HERO $CLICK ===
    await testQuerySelectorClick(browser, lastIndex);
    
    //=== СТРАТЕГИЯ 2: INTERACT WITH ELEMENT (elementAtPath) ===
    await testInteractElementAtPath(browser, lastIndex);
    
    //=== СТРАТЕГИЯ 3: INTERACT WITH ELEMENT (exactElement) ===
    await testInteractExactElement(browser, lastIndex);
    
    // Пропускаем стратегию 4 (INTERACT WITH ELEMENT (none))
    
    //=== СТРАТЕГИЯ 5: TAB NAVIGATION WITH KEYBOARD KEY ===
    await testTabNavigationWithKeyboardKey(browser, lastIndex);
    
    //=== СТРАТЕГИЯ 6: COMBINED COMMANDS (MOVE + CLICK) ===
    await testCombinedCommands(browser, lastIndex);
    
    //=== СТРАТЕГИЯ 7: COMMAND SHORTCUTS ===
    await testCommandShortcuts(browser, lastIndex);
    
    tools.log('info', '=== CLICK STRATEGY TEST COMPLETED ===');
    
    return true;
  } catch (error) {
    tools.log('error', 'Error in click strategy test', { error: error.message });
    return false;
  }
}
  
// СТРАТЕГИЯ 1: QUERYSELECTOR + HERO $CLICK
async function testQuerySelectorClick(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 1: QUERYSELECTOR + HERO $CLICK</div>';
    `);
    tools.log('info', '=== STRATEGY 1: QUERYSELECTOR + HERO $CLICK ===');
    
    try {
      // Находим элемент с помощью querySelector
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          dialogs[${targetIndex}].setAttribute('data-test-target-dialog', 'true');
          document.getElementById('debugLog').innerHTML += '<div>Added unique selector: data-test-target-dialog</div>';
          
          return '[data-test-target-dialog="true"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found with querySelector, attempting to click');
          
          // Используем метод $click Hero
          await dialogElement.$click();
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 1');
        } else {
          tools.log('info', 'Strategy 1 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 1 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 1: ${error.message}`);
    }
  }
  
  // СТРАТЕГИЯ 2: INTERACT WITH ELEMENT (elementAtPath)
  async function testInteractElementAtPath(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 2: INTERACT WITH ELEMENT (elementAtPath)</div>';
    `);
    tools.log('info', '=== STRATEGY 2: INTERACT WITH ELEMENT (elementAtPath) ===');
    
    try {
      // Находим элемент с помощью уникального атрибута
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          const uniqueId = 'dialog-elementAtPath-' + Date.now();
          dialogs[${targetIndex}].setAttribute('data-test-id', uniqueId);
          document.getElementById('debugLog').innerHTML += '<div>Added unique ID: ' + uniqueId + '</div>';
          
          return '[data-test-id="' + uniqueId + '"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found, using interact with elementAtPath verification');
          
          // Используем метод interact с проверкой elementAtPath
          await browser.interact({ 
            click: { 
              element: dialogElement, 
              verification: 'elementAtPath' 
            } 
          });
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 2');
        } else {
          tools.log('info', 'Strategy 2 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 2 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 2: ${error.message}`);
    }
  }
  
  // СТРАТЕГИЯ 3: INTERACT WITH ELEMENT (exactElement)
  async function testInteractExactElement(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 3: INTERACT WITH ELEMENT (exactElement)</div>';
    `);
    tools.log('info', '=== STRATEGY 3: INTERACT WITH ELEMENT (exactElement) ===');
    
    try {
      // Находим элемент с помощью уникального атрибута
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          const uniqueId = 'dialog-exactElement-' + Date.now();
          dialogs[${targetIndex}].setAttribute('data-test-exact', uniqueId);
          document.getElementById('debugLog').innerHTML += '<div>Added unique ID: ' + uniqueId + '</div>';
          
          return '[data-test-exact="' + uniqueId + '"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found, using interact with exactElement verification');
          
          // Используем метод interact с проверкой exactElement
          await browser.interact({ 
            click: { 
              element: dialogElement, 
              verification: 'exactElement' 
            } 
          });
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 3');
        } else {
          tools.log('info', 'Strategy 3 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 3 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 3: ${error.message}`);
    }
  }
  
  // СТРАТЕГИЯ 4: INTERACT WITH ELEMENT (none)
  async function testInteractNoVerification(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 4: INTERACT WITH ELEMENT (none)</div>';
    `);
    tools.log('info', '=== STRATEGY 4: INTERACT WITH ELEMENT (none) ===');
    
    try {
      // Находим элемент с помощью уникального атрибута
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          const uniqueId = 'dialog-none-' + Date.now();
          dialogs[${targetIndex}].setAttribute('data-test-none', uniqueId);
          document.getElementById('debugLog').innerHTML += '<div>Added unique ID: ' + uniqueId + '</div>';
          
          return '[data-test-none="' + uniqueId + '"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found, using interact with none verification');
          
          // Используем метод interact без проверки
          await browser.interact({ 
            click: { 
              element: dialogElement, 
              verification: 'none' 
            } 
          });
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 4');
        } else {
          tools.log('info', 'Strategy 4 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 4 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 4: ${error.message}`);
    }
  }
  
  async function testTabNavigationWithKeyboardKey(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 5: TAB NAVIGATION WITH KEYBOARD KEY</div>';
    `);
    tools.log('info', '=== STRATEGY 5: TAB NAVIGATION WITH KEYBOARD KEY ===');
    
    try {
      tools.log('info', 'Attempting Tab navigation with proper KeyboardKey.Tab');
      
      // Сбрасываем фокус
      await browser.activeTab.getJsValue(`
        document.activeElement?.blur();
        document.getElementById('debugLog').innerHTML += '<div>Reset focus</div>';
      `);
      
      // Навигация к целевому диалогу с помощью Tab
      let reachedTargetDialog = false;
      const maxTabs = 300; // Ограничиваем количество нажатий Tab
      
      for (let i = 0; i < maxTabs; i++) {
        await browser.activeTab.getJsValue(`
          document.getElementById('debugLog').innerHTML += '<div>Tab press #${i+1}</div>';
        `);
        
        try {
          // Используем правильный KeyboardKey.Tab
          await browser.interact({ keyPress: KeyboardKey.Tab });
          
          await tools.sleep(500);
          
          // Проверяем, попали ли на диалог
          const focusCheck = await browser.activeTab.getJsValue(`
            (function() {
              const activeElement = document.activeElement;
              
              // Проверяем, является ли это диалогом
              const dialog = activeElement.closest ? 
                activeElement.closest('[data-qa="connections-item"], .csms-connections-item') : null;
              
              if (!dialog) return { found: false };
              
              // Считаем, какой это диалог
              const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
              const dialogArray = Array.from(dialogs);
              const index = dialogArray.indexOf(dialog);
              
              // Проверяем, является ли это нашей целью (10-й диалог)
              const isTarget = index === ${targetIndex};
              
              // Подсвечиваем его
              if (isTarget) {
                dialog.style.border = '5px solid green';
                dialog.style.boxShadow = '0 0 10px green';
                document.getElementById('debugLog').innerHTML += '<div style="color:lime">Found target dialog with Tab!</div>';
              } else {
                dialog.style.border = '1px solid yellow';
              }
              
              return { 
                found: true, 
                isTarget,
                index, 
                name: dialog.querySelector('.csms-profile-info__name-inner')?.innerText || 'Unknown'
              };
            })()
          `);
          
          if (focusCheck.found) {
            tools.log('info', `Tab found dialog ${focusCheck.index}: ${focusCheck.name}`);
            
            if (focusCheck.isTarget) {
              reachedTargetDialog = true;
              tools.log('info', `Found target dialog (10th) with Tab key!`);
              
              // Нажимаем Enter чтобы открыть диалог
              await browser.interact({ keyPress: KeyboardKey.Enter });
              
              await tools.sleep(5000);
              
              // Проверяем результат и возвращаемся к списку
              await checkResultAndReturn(browser, 'Strategy 5');
              break;
            }
          }
        } catch (error) {
          tools.log('error', `Tab key error: ${error.message}`);
          break; // Прекращаем попытки, если возникла ошибка
        }
      }
      
      if (!reachedTargetDialog) {
        tools.log('info', 'Strategy 5 FAILED: Could not reach target dialog with Tab navigation');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 5: ${error.message}`);
    }
  }
  
  // СТРАТЕГИЯ 6: COMBINED COMMANDS (MOVE + CLICK)
  async function testCombinedCommands(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 6: COMBINED COMMANDS (MOVE + CLICK)</div>';
    `);
    tools.log('info', '=== STRATEGY 6: COMBINED COMMANDS (MOVE + CLICK) ===');
    
    try {
      // Находим элемент с помощью уникального атрибута
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          const uniqueId = 'dialog-combined-' + Date.now();
          dialogs[${targetIndex}].setAttribute('data-test-combined', uniqueId);
          document.getElementById('debugLog').innerHTML += '<div>Added unique ID: ' + uniqueId + '</div>';
          
          return '[data-test-combined="' + uniqueId + '"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found, using combined commands (move + click)');
          
          // Используем комбинированные команды в одном вызове interact
          await browser.interact({ move: dialogElement, click: dialogElement });
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 6');
        } else {
          tools.log('info', 'Strategy 6 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 6 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 6: ${error.message}`);
    }
  }
  
  // СТРАТЕГИЯ 7: COMMAND SHORTCUTS
  async function testCommandShortcuts(browser, targetIndex) {
    await browser.activeTab.getJsValue(`
      document.getElementById('debugLog').innerHTML += '<div style="color:#ffcc00; font-weight:bold;">STRATEGY 7: COMMAND SHORTCUTS</div>';
    `);
    tools.log('info', '=== STRATEGY 7: COMMAND SHORTCUTS ===');
    
    try {
      // Находим элемент с помощью уникального атрибута
      const dialogSelector = await browser.activeTab.getJsValue(`
        (function() {
          const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
          if (dialogs.length <= ${targetIndex}) return null;
          
          // Создаем уникальный селектор для этого элемента
          const uniqueId = 'dialog-shortcut-' + Date.now();
          dialogs[${targetIndex}].setAttribute('data-test-shortcut', uniqueId);
          document.getElementById('debugLog').innerHTML += '<div>Added unique ID: ' + uniqueId + '</div>';
          
          return '[data-test-shortcut="' + uniqueId + '"]';
        })()
      `);
      
      if (dialogSelector) {
        tools.log('info', `Using selector: ${dialogSelector}`);
        
        // Получаем элемент с помощью querySelector Hero
        const dialogElement = await browser.querySelector(dialogSelector);
        
        if (dialogElement) {
          tools.log('info', 'Element found, using command shortcuts');
          
          // Используем последовательность move + shortcut 'click'
          await browser.interact({ move: dialogElement }, 'click');
          
          // Ждем, пока диалог откроется
          await tools.sleep(5000);
          
          // Проверяем результат и возвращаемся к списку
          await checkResultAndReturn(browser, 'Strategy 7');
        } else {
          tools.log('info', 'Strategy 7 FAILED: Element not found with querySelector');
        }
      } else {
        tools.log('info', 'Strategy 7 SKIPPED: Could not create selector');
      }
    } catch (error) {
      tools.log('error', `Error in Strategy 7: ${error.message}`);
    }
  }
  
  // Вспомогательная функция для проверки результата и возврата к списку диалогов

  
  // Helper function to check result and return to connections list
// Обновленная функция проверки результата и возврата к списку диалогов
async function checkResultAndReturn(browser, strategyName) {
    try {
      // Проверяем, открылся ли диалог
      const isDialogPage = await browser.activeTab.getJsValue(`window.location.href.includes('/messages/')`);
      
      if (isDialogPage) {
        // Получаем имя открытого диалога
        const dialogName = await browser.activeTab.getJsValue(`
          document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || 'Unknown'
        `);
        
        tools.log('info', `${strategyName} SUCCESS: Opened dialog with ${dialogName}`);
        await browser.activeTab.getJsValue(`
          document.getElementById('debugLog').innerHTML += '<div style="color:lime; font-weight:bold;">${strategyName} SUCCESS: Opened dialog with ${dialogName}</div>';
        `);
        
        // Используем надежный метод возврата по координатам
        tools.log('info', `Returning to dialogs list using coordinates click (350, 30)`);
        
        // Ждем немного, чтобы диалог полностью загрузился
        await tools.sleep(1000);
        
        // Перемещаем курсор на кнопку "Назад" и кликаем
        await browser.interact({ move: [350, 30] });
        await tools.sleep(500);
        await browser.interact({ click: [350, 30] });
        
        // Ждем загрузки списка диалогов
        await tools.sleep(3000);
        
        // Проверяем, вернулись ли мы к списку диалогов
        const backToList = await browser.activeTab.getJsValue(`
          !!document.querySelector('[data-qa="connections-list"], .csms-connections-list')
        `);
        
        if (!backToList) {
          // Если возврат не удался, пробуем прямую навигацию
          tools.log('warn', `Coordinate click return failed, using direct navigation`);
          await browser.goto('https://badoo.com/connections');
          await browser.waitForPaintingStable();
          await tools.sleep(3000);
          await handlePopups(browser);
        }
        
      } else {
        tools.log('info', `${strategyName} FAILED: Did not open dialog`);
        await browser.activeTab.getJsValue(`
          document.getElementById('debugLog').innerHTML += '<div style="color:red; font-weight:bold;">${strategyName} FAILED: Did not open dialog</div>';
        `);
      }
      
      // Убедимся, что мы на странице списка диалогов перед следующей стратегией
      const currentUrl = await browser.activeTab.getJsValue(`window.location.href`);
      if (!currentUrl.includes('/connections')) {
        tools.log('warn', `Not on connections page, navigating directly`);
        await browser.goto('https://badoo.com/connections');
        await browser.waitForPaintingStable();
        await tools.sleep(3000);
        await handlePopups(browser);
      }
      
    } catch (error) {
      tools.log('error', `Error checking result for ${strategyName}: ${error.message}`);
      
      // В случае ошибки - прямая навигация к списку диалогов
      try {
        tools.log('warn', `Error occurred, using emergency direct navigation`);
        await browser.goto('https://badoo.com/connections');
        await browser.waitForPaintingStable();
        await tools.sleep(3000);
        await handlePopups(browser);
      } catch (navError) {
        tools.log('error', `Failed emergency navigation: ${navError.message}`);
      }
    }
  }

/**
 * Обрабатывает всплывающие окна
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {boolean} Успешность операции
 */
async function handlePopups(browser) {
  try {
    tools.log('info', 'Checking for popups');
    
    // Check for cookie popup
    const popupExists = await browser.activeTab.getJsValue(`
      !!document.querySelector('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"]')
    `);
    
    if (popupExists) {
      tools.log('info', 'Cookie popup detected, setting consent cookies');
      
      // Set consent cookies
      const result = await browser.activeTab.getJsValue(`
        (function() {
          const now = new Date();
          const expiryDate = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
          
          document.cookie = "ccpaConsentAll=true; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
          document.cookie = "consentStatus=consentedAll; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
          document.cookie = "consentUUID=cc943502-7f84-428c-b49e-fd130e1770fc_43; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
          document.cookie = "euconsent-v2=CQQrhAAQQrhAAAGABCENBlFgAP_gAABAACJwF5wBgAFABFACYAFIApoC8wAKACAKEgBABMAXmOgBABMAXmSgBABMAXmUgBABMAXmVAAgAKAA.YAAAAAAAAAAA; expires=" + expiryDate.toUTCString() + "; path=/; domain=.badoo.com";
          
          // Hide popup
          const containers = document.querySelectorAll('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"]');
          containers.forEach(container => {
            container.style.display = 'none';
          });
          
          return true;
        })()
      `);
      
      if (result) {
        tools.log('info', 'Consent cookies set, popup hidden');
        
        // Wait for potential page reload after consent
        await tools.sleep(2000);
        await browser.waitForPaintingStable();
        
        // Check if popup appears again after reload
        const popupExistsAgain = await browser.activeTab.getJsValue(`
          !!document.querySelector('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"]')
        `);
        
        if (popupExistsAgain) {
          tools.log('info', 'Popup appeared again after reload, handling it again');
          
          // Handle the popup again with the same code
          await browser.activeTab.getJsValue(`
            (function() {
              const containers = document.querySelectorAll('[id*="sp_message_container"],[class*="cookie-banner"],[class*="consent-banner"],[class*="gdpr"]');
              containers.forEach(container => {
                container.style.display = 'none';
              });
              return true;
            })()
          `);
          
          tools.log('info', 'Second popup hidden');
        }
      }
    } else {
      tools.log('info', 'No popup detected');
    }
    
    return true;
  } catch (error) {
    tools.log('error', 'Error handling popups', { error: error.message });
    return false;
  }
}

/**
 * Получает список доступных матчей из верхней ленты на странице диалогов
 * 
 * @param {Object} browser - Экземпляр браузера
 * @returns {Array} Массив объектов с информацией о матчах
 */
async function getAvailableMatchesFromBar(browser) {
  try {
    tools.log('info', 'Getting available matches from top bar');
    
    // Убедимся, что мы на странице диалогов
    const isDialogsPage = await browser.activeTab.getJsValue(`
      window.location.href.includes('/connections') ||
      !!document.querySelector('.csms-scroll-list, [data-qa="scroll-list"]')
    `);
    
    if (!isDialogsPage) {
      tools.log('info', 'Not on dialogs page, navigating there first');
      await navigateToDialogs(browser);
      await tools.sleep(3000);
    }
    
    // Получаем список доступных матчей
    const matchesData = await browser.activeTab.getJsValue(`
      (function() {
        // Находим все элементы матчей в верхней ленте
        const matchItems = document.querySelectorAll('[data-qa="match-bar-user"]');
        
        if (!matchItems.length) {
          return [];
        }
        
        // Собираем информацию о каждом матче
        const matches = [];
        
        for (let i = 0; i < matchItems.length; i++) {
          try {
            const matchItem = matchItems[i];
            
            // Получаем имя
            const nameElement = matchItem.querySelector('.csms-p-3, [data-qa="csms-p-3"]');
            const name = nameElement ? nameElement.textContent.trim() : 'Unknown';
            
            // Получаем элемент изображения
            const imgElement = matchItem.querySelector('.csms-avatar__image');
            
            // Получаем URL изображения
            const imgUrl = imgElement ? imgElement.getAttribute('src') : null;
            
            // Извлекаем ID из URL аватара
            let userId = null;
            if (imgUrl) {
              // В URL вида "//eu1.ecdn2.badoocdn.com/p51/hidden?euri=AAAAAAAAAAIQ..." ID содержится в параметре euri
              const euriMatch = imgUrl.match(/euri=([^&]+)/);
              if (euriMatch && euriMatch[1]) {
                const euri = decodeURIComponent(euriMatch[1]);
                
                // Извлечение короткого уникального ID из euri
                if (euri.includes('AAAAAAAAAAIQ')) {
                  const euriParts = euri.split('AAAAAAAAAAIQ');
                  userId = euriParts[1].substring(0, 30);
                } else {
                  userId = euri.substring(0, 30);
                }
              }
            }
            
            // Определяем, есть ли непрочитанные сообщения
            const hasUnread = !!matchItem.querySelector('.match-bar-dot-counter-notification, .petal');
            
            // Добавляем элемент в список
            matches.push({
              name,
              imgUrl,
              userId,
              hasUnread,
              index: i
            });
          } catch (err) {
            // Пропускаем элемент, если возникла ошибка
            console.error('Error processing match item:', err);
          }
        }
        
        return matches;
      })()
    `);
    
    tools.log('info', `Found ${matchesData.length} available matches in top bar`);
    
    // Выводим информацию о найденных матчах для отладки
    if (matchesData.length > 0) {
      const matchesInfo = matchesData.map(m => `${m.name} (unread: ${m.hasUnread}, id: ${m.userId ? m.userId.substring(0, 10) + '...' : 'none'})`);
      tools.log('info', `Matches found: ${matchesInfo.join(', ')}`);
    }
    
    return matchesData;
  } catch (error) {
    tools.log('error', 'Error getting available matches from top bar', { error: error.message });
    return [];
  }
}

/**
 * Открывает диалог с выбранным матчем из верхней ленты
 * Использует селекторы для выбора матча
 * Добавлена улучшенная обработка ID из URL
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {Object} match - Информация о матче (из getAvailableMatchesFromBar)
 * @returns {Object} Результат с информацией о доступности отправки сообщений
 */
async function openMatchDialog(browser, match) {
  try {
    tools.log('info', `Opening dialog with match: ${match.name} (index: ${match.index})`);
    
    // Находим элемент матча и добавляем уникальный атрибут для надежного выбора
    const matchSelector = await browser.activeTab.getJsValue(`
      (function() {
        const matchItems = document.querySelectorAll('[data-qa="match-bar-user"] .csms-brick');
        
        if (!matchItems.length || ${match.index} >= matchItems.length) {
          return null;
        }
        
        // Проверяем, содержит ли название нашего пользователя
        let targetElement = matchItems[${match.index}];
        const nameElement = targetElement.closest('.column-box').querySelector('.csms-p-3');
        
        // Если индекс не совпадает, пробуем найти по имени
        if (nameElement && nameElement.textContent.trim() !== '${match.name}') {
          for (let i = 0; i < matchItems.length; i++) {
            const item = matchItems[i];
            const name = item.closest('.column-box').querySelector('.csms-p-3')?.textContent.trim();
            if (name === '${match.name}') {
              targetElement = item;
              break;
            }
          }
        }
        
        // Добавляем уникальный селектор для этого элемента
        const uniqueId = 'match-element-' + Date.now();
        targetElement.setAttribute('data-test-id', uniqueId);
        
        return '[data-test-id="' + uniqueId + '"]';
      })()
    `);
    
    if (!matchSelector) {
      tools.log('error', 'Could not find match element or create selector');
      return { success: false, canSendMessage: false };
    }
    
    tools.log('info', `Using selector: ${matchSelector}`);
    
    // Получаем элемент с помощью querySelector
    const matchElement = await browser.querySelector(matchSelector);
    
    if (!matchElement) {
      tools.log('error', 'Match element not found with querySelector');
      return { success: false, canSendMessage: false };
    }
    
    // Используем стратегию elementAtPath для клика
    tools.log('info', 'Element found, using interact with elementAtPath verification');
    
    // Сначала наведение для более естественного взаимодействия
    await browser.interact({ 
      move: { 
        element: matchElement, 
        verification: 'elementAtPath' 
      } 
    });
    
    // Небольшая пауза перед кликом
    await tools.sleep(tools.getRandomInterval({ min: 100, max: 300 }));
    
    // Клик на элемент
    await browser.interact({ 
      click: { 
        element: matchElement, 
        verification: 'elementAtPath' 
      } 
    });
    
    // Ждем открытия диалога
    await tools.sleep(5000);
    
    // Проверяем, находимся ли мы на странице диалога
    const isDialogOpen = await browser.activeTab.getJsValue(`
      window.location.href.includes('/messages/') || 
      !!document.querySelector('.message-input, [data-qa="message-input"], .chat-message-input, [data-qa="chat-message-input"]')
    `);
    
    if (!isDialogOpen) {
      tools.log('error', 'Failed to open dialog with match');
      return { success: false, canSendMessage: false };
    }
    
    // ИСПРАВЛЕНО: получаем полный ID из URL
    const profileInfo = await browser.activeTab.getJsValue(`
      (function() {
        return {
          // Полный ID после /messages/
          fullId: window.location.pathname.includes('/messages/') ? 
                  window.location.pathname.split('/messages/')[1] : null,
          
          // Полный URL
          fullUrl: window.location.href,
          
          // Проверка наличия поля ввода сообщения
          canSendMessage: !!document.querySelector('.csms-chat-controls-base-input-message__field, #chat-composer-input-message, [data-qa="chat-input-textarea"]'),
          
          // Имя пользователя
          userName: document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || 'Unknown'
        };
      })()
    `);
    
    tools.log('info', `Dialog URL: ${profileInfo.fullUrl}`);
    tools.log('info', `Full profile ID: ${profileInfo.fullId}`);
    
    // Если поле ввода отсутствует, запоминаем этот профиль
    if (!profileInfo.canSendMessage) {
      tools.log('warn', `Profile ${profileInfo.userName} requires verification, cannot send messages`);
      
      return { 
        success: true, 
        canSendMessage: false, 
        userName: profileInfo.userName, 
        profileId: profileInfo.fullId 
      };
    }
    
    tools.log('info', `Successfully opened dialog with ${profileInfo.userName}`);
    
    return { 
      success: true, 
      canSendMessage: true, 
      userName: profileInfo.userName,
      profileId: profileInfo.fullId
    };
  } catch (error) {
    tools.log('error', `Error opening match dialog: ${error.message}`);
    return { success: false, canSendMessage: false };
  }
}

/**
 * Открывает диалог с выбранным матчем из верхней ленты, используя Tab-навигацию
 * Дубликат функции для тестирования альтернативного подхода
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {Object} match - Информация о матче (из getAvailableMatchesFromBar)
 * @returns {Object} Результат с информацией о доступности отправки сообщений
 */
async function openMatchDialogWithTab(browser, match) {
  try {
    tools.log('info', `Opening dialog with match using Tab navigation: ${match.name}`);
    
    // 1. Сбрасываем фокус для начала Tab-навигации с начала страницы
    await browser.activeTab.getJsValue(`
      if (document.activeElement) {
        document.activeElement.blur();
      }
      // Сначала скроллим вверх
      window.scrollTo(0, 0);
    `);
    
    await tools.sleep(1000);
    
    // 2. Инициализируем переменные для Tab-навигации
    let foundMatch = false;
    const maxTabPresses = 50; // Максимальное количество нажатий Tab
    
    // 3. Проходимся по элементам Tab'ом
    for (let i = 0; i < maxTabPresses; i++) {
      // Нажимаем Tab
      await browser.interact({ keyPress: KeyboardKey.Tab });
      await tools.sleep(300);
      
      // Проверяем, находимся ли мы на элементе матча
      const currentFocus = await browser.activeTab.getJsValue(`
        (function() {
          const activeElement = document.activeElement;
          
          // Если нет активного элемента, продолжаем
          if (!activeElement || activeElement === document.body) {
            return { isMatch: false };
          }
          
          // Проверяем, является ли элемент (или его родитель) матчем
          const matchElement = activeElement.closest ? 
                              activeElement.closest('[data-qa="match-bar-user"], .match-card, .match-user') : null;
          
          if (!matchElement) {
            return { isMatch: false };
          }
          
          // Получаем имя пользователя
          const nameElement = matchElement.querySelector('.csms-p-3, [data-qa="csms-p-3"], .user-name, .name');
          const name = nameElement ? nameElement.textContent.trim() : 'Unknown';
          
          // Подсвечиваем элемент для отладки
          matchElement.style.border = '2px solid green';
          
          // Проверяем, совпадает ли имя с целевым
          const isTargetMatch = name === '${match.name}';
          
          return {
            isMatch: true,
            name,
            isTargetMatch
          };
        })()
      `);
      
      // Если это матч
      if (currentFocus.isMatch) {
        tools.log('info', `Tab found match: ${currentFocus.name}, isTarget: ${currentFocus.isTargetMatch}`);
        
        // Если это наш целевой матч
        if (currentFocus.isTargetMatch) {
          foundMatch = true;
          tools.log('info', `Found target match with Tab navigation: ${match.name}`);
          
          // Нажимаем Enter для открытия диалога
          await browser.interact({ keyPress: KeyboardKey.Enter });
          await tools.sleep(5000);
          
          // Проверяем, открылся ли диалог
          const isDialogOpen = await browser.activeTab.getJsValue(`
            window.location.href.includes('/messages/') || 
            !!document.querySelector('.message-input, [data-qa="message-input"], .chat-message-input, [data-qa="chat-message-input"]')
          `);
          
          if (isDialogOpen) {
            // Получаем информацию о диалоге
            const profileInfo = await browser.activeTab.getJsValue(`
              (function() {
                return {
                  // Полный ID после /messages/
                  fullId: window.location.pathname.includes('/messages/') ? 
                          window.location.pathname.split('/messages/')[1] : null,
                  
                  // Полный URL
                  fullUrl: window.location.href,
                  
                  // Проверка наличия поля ввода сообщения
                  canSendMessage: !!document.querySelector('.csms-chat-controls-base-input-message__field, #chat-composer-input-message, [data-qa="chat-input-textarea"]'),
                  
                  // Имя пользователя
                  userName: document.querySelector('.csms-profile-info__name-inner')?.innerText.trim() || 'Unknown'
                };
              })()
            `);
            
            tools.log('info', `Dialog URL: ${profileInfo.fullUrl}`);
            tools.log('info', `Full profile ID: ${profileInfo.fullId}`);
            
            return { 
              success: true, 
              canSendMessage: profileInfo.canSendMessage, 
              userName: profileInfo.userName,
              profileId: profileInfo.fullId
            };
          } else {
            tools.log('error', 'Failed to open dialog after pressing Enter');
            return { success: false, canSendMessage: false };
          }
        }
        
        // Если это не целевой матч, продолжаем Tab-навигацию
      }
    }
    
    if (!foundMatch) {
      tools.log('error', `Target match ${match.name} not found after ${maxTabPresses} Tab presses`);
      return { success: false, canSendMessage: false };
    }
    
    // Этот код не должен выполниться, если все идет по плану
    return { success: false, canSendMessage: false };
    
  } catch (error) {
    tools.log('error', `Error opening match dialog with Tab: ${error.message}`);
    return { success: false, canSendMessage: false };
  }
}

/**
 * Универсальная функция отправки сообщений,
 * выбирающая метод на основе конфигурации
 * 
 * @param {Object} browser - Экземпляр браузера
 * @param {string} message - Текст сообщения
 * @returns {boolean} Успешность операции
 */
async function sendMessageUniversal(browser, message) {
  // Выбираем метод отправки на основе конфигурации
  const sendMethod = config.MESSAGE_SENDING.method;

  return await sendMessageUsingTab(browser, message);
  
  // if (sendMethod === 'tab') {
  //   return await sendMessageUsingTab(browser, message);
  // } else {
  //   // По умолчанию используем метод с координатами
  //   return await sendMessage(browser, message);
  // }
}


// Scrolls through all messages in the currently open dialog
// @param {Object} browser - Hero browser instance
// @returns {number} Number of messages loaded
async function scrollToLoadAllMessagesInDialog(browser) {
  try {
    tools.log('info', 'Scrolling to load all messages in dialog');

    // Get initial message count
    const initialMessageCount = await browser.activeTab.getJsValue(`
      (function() {
        return document.querySelectorAll('.chat-message .csms-chat-message-item, [data-qa="chat-message"], .csms-chat-message-item').length;
      })()
    `);
    tools.log('info', `Initial message count: ${initialMessageCount}`);

    // Scroll the message container up to load older messages
    await browser.activeTab.getJsValue(`
      (function scrollMessages() {
        const container = document.querySelector('.chat-message-list, [data-qa="chat-messages-list"], .csms-chat-messages-list, .messages, .csms-chat-messages');
        if (!container) return;
        let scrolls = 0;
        const maxScrolls = 30;
        function scrollUp() {
          if (scrolls >= maxScrolls) return;
          container.scrollTop = 0; // Scroll to top to trigger loading older messages
          scrolls++;
          setTimeout(scrollUp, 180 + Math.random() * 120);
        }
        scrollUp();
      })();
    `);

    // Wait for loading
    await tools.sleep(4000);

    // One final scroll to absolute top
    await browser.activeTab.getJsValue(`
      setTimeout(() => {
        const container = document.querySelector('.chat-message-list, [data-qa="chat-messages-list"], .csms-chat-messages-list, .messages, .csms-chat-messages');
        if (container) container.scrollTop = 0;
      }, 500);
    `);
    await tools.sleep(2000);

    // Get final message count
    const finalCount = await browser.activeTab.getJsValue(`
      (function() {
        return document.querySelectorAll('.chat-message .csms-chat-message-item, [data-qa="chat-message"], .csms-chat-message-item').length;
      })()
    `);
    tools.log('info', `Total messages loaded after scrolling: ${finalCount}`);
    return finalCount;
  } catch (error) {
    tools.log('error', 'Error scrolling to load messages in dialog', { error: error.message });
    return 0;
  }
}

module.exports = {
  initBrowser,
  navigateToDialogs,
  getUnreadDialogs,
  getAllDialogs,
  openDialog,
  collectMessages,
  returnToDialogsList,
  returnToDialogsListUsingTab,
  openDialogUsingTab,
  sendMessage,
  sendMessageUsingTab,
  navigateToMatches,
  createMatch,
  requestManualAction,
  checkBrowserStatus,
  handlePopups,
  testClickStrategies,
  scrollToLoadAllDialogs,
  scrollToLoadAllMessagesInDialog,
  getAvailableMatchesFromBar,
  openMatchDialog,
  openMatchDialogWithTab,
  sendMessageUniversal,
  checkIfLoggedIn // <-- ADDED EXPORT
};
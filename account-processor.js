/**
 * Основной процессор аккаунтов
 * 
 * Управляет обработкой одного аккаунта в бесконечном цикле.
 * Собирает сообщения, создает матчи и отправляет сообщения.
 * 
 * 
 */




const config = require('./config');
const database = require('./database');
const browserActions = require('./browser-actions');
const tools = require('./tools');
const messageProcessor = require('./message_processor');
const { v4: uuidv4 } = require('uuid');


async function processAccount(accountId) {
  // Получение типа аккаунта ('female' или 'male')
  const accountType = getAccountType(accountId);
  
  // Проверяем, запущен ли скрипт в мануальном режиме
  const manualMode = process.env.MANUAL_MODE === 'true';
  
  if (manualMode) {
    tools.log('info', `Starting processing for account ${accountId} (${accountType}) in MANUAL MODE`);
  } else {
    tools.log('info', `Starting processing for account ${accountId} (${accountType})`);
  }
  
  try {
    // Инициализация сессии
    let { browser, db } = await initSession(accountId);

    // Add this block to run the test
    if (process.env.DEBUG_CLICKS === 'true') {
      tools.log('info', 'Running click strategy test...');
      await browserActions.testClickStrategies(browser);
      tools.log('info', 'Click strategy test completed.');
      // You might want to exit here if you only want to test
      // process.exit(0);
    }
    
    // Проверка необходимости полного сканирования
    const needFullScan = config.ACCOUNT_SCAN_SETTINGS.fullScanOnNextRun.includes(accountId) &&
                       !config.ACCOUNT_SCAN_SETTINGS.fullScanCompleted.includes(accountId);
    
    if (needFullScan) {
      tools.log('info', `Performing full scan for account ${accountId}`);
      try {
        await performFullScan(browser, accountId);
        
        // Обновляем настройки сканирования в конфигурации
        const index = config.ACCOUNT_SCAN_SETTINGS.fullScanOnNextRun.indexOf(accountId);
        if (index !== -1) {
          config.ACCOUNT_SCAN_SETTINGS.fullScanOnNextRun.splice(index, 1);
        }
        if (!config.ACCOUNT_SCAN_SETTINGS.fullScanCompleted.includes(accountId)) {
          config.ACCOUNT_SCAN_SETTINGS.fullScanCompleted.push(accountId);
        }
        
        tools.log('info', `Full scan completed for account ${accountId}`);
      } catch (fullScanError) {
        tools.log('error', `Error during full scan for account ${accountId}`, { error: fullScanError.message });
      }
    }
    
    // Основной цикл
    while (true) {
      try {
        if (manualMode) {
          // В мануальном режиме - просто открываем диалоги и ждём действий пользователя
          await processDialogsManually(browser, accountId);
        } else {
          // В автоматическом режиме - обрабатываем диалоги по очереди
          // Обработка диалогов (сбор сообщений и обмен между аккаунтами)
          await processDialogsWithQueue(browser, accountId);
          
          // Обработка матчей (только для фейкового мужского аккаунта)
          if (accountType === 'male') {
            await processMatches(browser, db, accountId);
          }
        }
        
        // Пауза между циклами
        const interval = tools.getRandomInterval(config.TIMINGS.betweenCycles);
        tools.log('info', `Pausing for ${interval / 1000} seconds before next cycle`);
        await tools.sleep(interval);
      } catch (error) {
        // Обработка ошибок в цикле
        const canContinue = await handleError(error, browser, accountId);
        if (!canContinue) {
          // Создание нового браузера
          browser = await browserActions.initBrowser(tools.loadProfile(accountId), tools.getCurrentProxyUrl());
        }
      }
    }
  } catch (error) {
    // Критическая ошибка, завершаем процесс
    tools.log('error', `Critical error in account ${accountId}`, { error: error.message });
    process.exit(1);
  }
}
  



  
async function checkAndCreateMatchRequest(accountId, dialogData) {
    try {
      // Проверяем, что это женский аккаунт
      if (!config.ACCOUNTS.female.includes(accountId)) {
        return;
      }
      
      if (!dialogData || !dialogData.userInfo || !dialogData.messages || dialogData.messages.length === 0) {
        return;
      }
      
      const { userInfo, messages } = dialogData;
      
      // Проверяем, есть ли входящие сообщения и нет исходящих
      const hasIncomingMessages = messages.some(msg => msg.isIncoming);
      const hasOutgoingMessages = messages.some(msg => !msg.isIncoming);
      
      if (hasIncomingMessages && !hasOutgoingMessages) {
        // У нас есть входящие сообщения, но нет исходящих - кандидат на создание матча
        tools.log('info', `Found potential match candidate: dialog with ${userInfo.userName}`);
        
        try {
          // Получаем ID диалога
          const externalUserId = userInfo.userId || userInfo.euriUniqueId || 'unknown_' + userInfo.userName;
          
          // Получаем или создаем диалог в базе данных
          const conversationId = await database.ensureConversation(accountId, externalUserId, userInfo.userName);
          
          if (!conversationId) {
            tools.log('error', 'Failed to create or get conversation record');
            return;
          }
          
          // Получаем полную информацию о диалоге
          const conversation = await database.getConversation(conversationId);
          
          if (!conversation) {
            tools.log('warn', `Conversation not found for ${userInfo.userName}, cannot create match request`);
            return;
          }
          
          // Проверяем, существует ли уже запрос на матч для этого диалога
          const existingRequest = await database.getMatchRequestByFemaleConversationId(conversation.id);
          
          if (existingRequest) {
            tools.log('info', `Match request already exists for dialog with ${userInfo.userName}`);
            return;
          }
          
          // Проверяем, не связан ли уже этот диалог с мужским
          if (conversation.paired_conversation_id) {
            tools.log('info', `Conversation already paired with male dialog for ${userInfo.userName}`);
            return;
          }
          
          // Создаем запрос на матч без указания конкретного мужского аккаунта
          // Вместо выбора конкретного мужского аккаунта, просто создаем запрос
          // Мужской аккаунт будет выбран позже, когда он будет обрабатывать запросы
          const requestId = await database.createMatchRequest(conversation.id, null);
          tools.log('info', `Created match request ${requestId} for dialog with ${userInfo.userName} (will be assigned to a male account later)`);
          
        } catch (error) {
          tools.log('error', `Error creating match request for dialog with ${userInfo.userName}`, { error: error.message });
        }
      }
    } catch (error) {
      tools.log('error', `Unexpected error in checkAndCreateMatchRequest`, { error: error.message });
    }
  }


  async function performFullScan(browser, accountId) {
    tools.log('info', `Starting full scan with improved strategies for account ${accountId}`);
    
    // Navigate to dialogs
    const dialogsLoaded = await browserActions.navigateToDialogs(browser);
    
    if (!dialogsLoaded) {
      tools.log('error', 'Failed to navigate to dialogs section for full scan');
      return false;
    }
    
    // Process counter
    let processedCount = 0;
    
    // Maximum execution time (10 minutes)
    const startTime = Date.now();
    const maxTime = 10 * 60 * 1000;
    
    // Maximum dialogs to process
    const maxDialogsToProcess = 100;
    
    // Array to track processed dialog IDs
    const processedDialogIds = [];
    
    try {
      // Scroll to load all dialogs
      const totalDialogsLoaded = await browserActions.scrollToLoadAllDialogs(browser);
      tools.log('info', `Loaded ${totalDialogsLoaded} dialogs for full scan`);
      
      // Get all dialogs
      const allDialogs = await browserActions.getAllDialogs(browser);
      
      // Filter out "Unknown" and "Badoo" dialogs - важная часть!
      const filteredDialogs = allDialogs.filter(dialog => 
        dialog.userName !== 'Unknown' && 
        dialog.userName !== 'Badoo' && 
        dialog.userName // проверка, что имя вообще есть
      );
      
      tools.log('info', `Filtered out ${allDialogs.length - filteredDialogs.length} system dialogs, remaining: ${filteredDialogs.length}`);
      
      // Process only maxDialogsToProcess dialogs
      const dialogsToProcess = filteredDialogs.slice(0, maxDialogsToProcess);
      
      tools.log('info', `Will process ${dialogsToProcess.length} dialogs during full scan`);
      
      // Process each dialog
      for (const dialog of dialogsToProcess) {
        // Check if we're exceeding time limit
        if (Date.now() - startTime > maxTime) {
          tools.log('info', `Reached maximum time limit for full scan (${maxTime/1000} seconds)`);
          break;
        }
        
        try {
          tools.log('info', `Processing dialog with ${dialog.userName} in full scan`);
          
          // Open dialog using improved method
          const dialogOpened = await browserActions.openDialog(browser, dialog);
          
          if (!dialogOpened) {
            tools.log('warn', `Could not open dialog with user ${dialog.userName}, skipping`);
            continue;
          }
          
          // Collect messages
          const dialogData = await browserActions.collectMessages(browser);
          
          if (dialogData && dialogData.messages && dialogData.messages.length > 0) {
            try {
              // Store messages in database
              await storeDialogMessages(accountId, dialogData);
              tools.log('info', `[FullScan] Stored ${dialogData.messages.length} messages from dialog with ${dialogData.userInfo.userName}`);
              
              // Check if match request needs to be created
              await checkAndCreateMatchRequest(accountId, dialogData);
              
              processedCount++;
            } catch (storeError) {
              tools.log('error', `Error storing messages for ${dialogData.userInfo.userName}`, { error: storeError.message });
            }
          } else {
            tools.log('info', `No messages found in dialog with ${dialog.userName}`);
          }
          
          // Return to dialogs list
          await browserActions.returnToDialogsListUsingTab(browser);
          
          // Pause between dialogs
          await tools.sleep(tools.getRandomInterval(config.TIMINGS.betweenDialogs));
          
        } catch (error) {
          tools.log('error', `Error processing dialog in full scan: ${error.message}`);
          
          // Try to return to dialogs list
          try {
            await browserActions.returnToDialogsListUsingTab(browser);
          } catch (navError) {
            tools.log('error', 'Error returning to dialogs list', { error: navError.message });
          }
        }
      }
      
    } catch (error) {
      tools.log('error', `Error during full scan: ${error.message}`);
    }
    
    tools.log('info', `Full scan completed. Processed ${processedCount} dialogs.`);
    return processedCount > 0;
  }
  
  // Вспомогательная функция для поиска и подсветки диалогов
  async function findAndHighlightDialog(browser) {
    const dialogInfo = await browser.activeTab.getJsValue(`
      (function() {
        // Находим все диалоги в видимой области
        const dialogs = document.querySelectorAll('[data-qa="connections-item"], .csms-connections-item');
        const visible = [];
        
        // Проверяем каждый диалог
        for (let i = 0; i < dialogs.length; i++) {
          const dialog = dialogs[i];
          const rect = dialog.getBoundingClientRect();
          
          // Если диалог полностью виден в области просмотра
          if (rect.top >= 0 && rect.bottom <= window.innerHeight) {
            // Получаем имя пользователя
            const nameElement = dialog.querySelector('.csms-profile-info__name-inner');
            const userName = nameElement ? nameElement.innerText.trim() : 'Unknown';
            
            // Координаты центра диалога для клика
            const centerX = Math.floor(rect.left + rect.width / 2);
            const centerY = Math.floor(rect.top + rect.height / 2);
            
            visible.push({
              index: i,
              userName,
              centerX,
              centerY,
              top: rect.top,
              bottom: rect.bottom
            });
          }
        }
        
        // Если нашли видимые диалоги, выбираем первый
        if (visible.length > 0) {
          const selected = visible[0];
          
          // Обновляем курсор
          const cursor = document.getElementById('testCursor');
          if (cursor) {
            cursor.style.left = selected.centerX + 'px';
            cursor.style.top = selected.centerY + 'px';
            cursor.style.width = '30px';
            cursor.style.height = '30px';
            cursor.style.background = 'green';
          }
          
          // Создаем подсветку для диалога
          const highlight = document.createElement('div');
          highlight.className = 'test-marker dialog-highlight';
          highlight.style.position = 'fixed';
          highlight.style.left = '0';
          highlight.style.top = selected.top + 'px';
          highlight.style.width = '100%';
          highlight.style.height = (selected.bottom - selected.top) + 'px';
          highlight.style.border = '2px solid green';
          highlight.style.zIndex = '9997';
          highlight.style.pointerEvents = 'none';
          document.body.appendChild(highlight);
          
          // Обновляем панель
          const testResults = document.getElementById('testResults');
          if (testResults) {
            testResults.innerHTML += '<div>Found dialog: <b>' + selected.userName + '</b> at position ' + 
              selected.centerX + 'x' + selected.centerY + '</div>';
          }
          
          return {
            found: true,
            userName: selected.userName,
            centerX: selected.centerX,
            centerY: selected.centerY
          };
        } else {
          // Обновляем панель, если не нашли диалоги
          const testResults = document.getElementById('testResults');
          if (testResults) {
            testResults.innerHTML += '<div class="fail-mark">No visible dialogs found in viewport!</div>';
          }
          
          return { found: false };
        }
      })()
    `);
    
    return dialogInfo;
  }
  
  // Вспомогательная функция для клика по видимому диалогу
  async function clickOnVisibleDialog(browser) {
    const dialogInfo = await findAndHighlightDialog(browser);
    
    if (!dialogInfo.found) {
      tools.log('warn', 'No visible dialogs found to click');
      return { success: false };
    }
    
    try {
      // Кликаем по координатам диалога
      await browser.interact({ click: [dialogInfo.centerX, dialogInfo.centerY] });
      await tools.sleep(3000);
      
      // Проверяем, открылся ли диалог
      const isDialogPage = await browser.activeTab.getJsValue(`
        window.location.href.includes('/messages/') || 
        !!document.querySelector('.csms-profile-info__name-inner')
      `);
      
      if (isDialogPage) {
        tools.log('info', `Successfully clicked and opened dialog with ${dialogInfo.userName}`);
        return { success: true, userName: dialogInfo.userName };
      } else {
        tools.log('warn', `Click was performed but dialog did not open`);
        return { success: false };
      }
    } catch (error) {
      tools.log('error', 'Error clicking on dialog', { error: error.message });
      return { success: false, error: error.message };
    }
  }
  
  // Вспомогательная функция для восстановления визуализации после навигации
  async function restoreVisualization(browser, methodName, statusMessage) {
    await browser.activeTab.getJsValue(`
      (function() {
        // Удаляем старые элементы
        const oldMarkers = document.querySelectorAll('.test-marker');
        oldMarkers.forEach(m => m.remove());
        
        // Добавляем стили для визуализации
        const style = document.createElement('style');
        style.textContent = \`
          .test-panel {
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
          .test-cursor {
            position: fixed;
            width: 20px;
            height: 20px;
            background: red;
            border-radius: 50%;
            z-index: 9999;
            pointer-events: none;
            transition: all 0.2s ease;
          }
          .test-horizon {
            position: absolute;
            left: 0;
            right: 0;
            height: 2px;
            background: rgba(255,0,0,0.7);
            z-index: 9998;
            pointer-events: none;
          }
          .success-mark {
            color: lightgreen;
            font-weight: bold;
          }
          .fail-mark {
            color: red;
            font-weight: bold;
          }
        \`;
        document.head.appendChild(style);
        
        // Создаем панель для информации
        const panel = document.createElement('div');
        panel.className = 'test-marker test-panel';
        panel.id = 'testPanel';
        panel.innerHTML = '<h3>Testing Scroll Methods</h3>' +
                          '<div><b>Current test:</b> ${methodName}</div>' +
                          '<div><b>Status:</b> ${statusMessage}</div>' +
                          '<div id="testResults"></div>';
        document.body.appendChild(panel);
        
        // Создаем курсор
        const cursor = document.createElement('div');
        cursor.className = 'test-marker test-cursor';
        cursor.id = 'testCursor';
        cursor.style.left = '50%';
        cursor.style.top = '50%';
        document.body.appendChild(cursor);
        
        // Создаем линию горизонта
        const horizonLine = document.createElement('div');
        horizonLine.className = 'test-marker test-horizon';
        horizonLine.id = 'horizonLine';
        horizonLine.style.top = window.scrollY + 'px';
        document.body.appendChild(horizonLine);
        
        return true;
      })()
    `);
  }
  
  // Функция для обработки попапов (необходимо добавить, если ее нет)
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
 * Инициализирует сессию для аккаунта
 * 
 * @param {string} accountId - ID аккаунта
 * @returns {Object} Объекты для работы (browser, db)
 */

async function initSession(accountId) {
  tools.log('info', `Initializing session for account ${accountId}`);
  
  // Database initialization
  const db = await database.initDatabase();
  
  // Load profile
  let profileData = tools.loadProfile(accountId);
  
  // If profile not found, create an empty one
  if (!profileData) {
    profileData = {};
    tools.log('warn', `Profile not found for account ${accountId}, using empty profile`);
  }
  
  // Account-specific proxy rotation
  // await tools.rotateProxy(accountId);
  const proxyUrl = tools.getCurrentProxyUrl(accountId);
  
  // Browser initialization
  const browser = await browserActions.initBrowser(profileData, proxyUrl);
  
  tools.log('info', `Session initialized for account ${accountId} with account-specific proxy`);
  return { browser, db };
}

async function processDialogs(browser, accountId) {
    tools.log('info', 'Processing dialogs for account ' + accountId);
    
    // 1. Navigate to dialogs section
    const dialogsLoaded = await browserActions.navigateToDialogs(browser);
    
    if (!dialogsLoaded) {
      tools.log('error', 'Failed to navigate to dialogs section, skipping processing');
      return;
    }
    
    // 2. Find all unread dialogs with improved detection
    const unreadDialogs = await browserActions.getUnreadDialogs(browser);
    tools.log('info', `Found ${unreadDialogs.length} unread dialogs for account ${accountId}`);
    
    // Фильтруем диалоги, пропуская "Unknown" и "Badoo"
    const dialogsToProcess = unreadDialogs
      .filter(dialog => dialog.userName !== 'Unknown' && dialog.userName !== 'Badoo' && dialog.externalUserId)
      // .slice(0, 3); // Ограничиваем для тестирования
    
    tools.log('info', `Testing with ${dialogsToProcess.length} filtered dialogs using fixed coordinates`);
    
    // 3. Process each unread dialog
    for (const dialog of dialogsToProcess) {
      try {
        // Scroll back to top before processing each dialog
        await browser.activeTab.getJsValue(`window.scrollTo(0, 0);`);
        await tools.sleep(1000);
        
        // Open the dialog using fixed coordinates
        const dialogOpened = await browserActions.openDialog(browser, dialog);
        
        if (!dialogOpened) {
          tools.log('warn', `Could not open dialog with user ${dialog.userName}, skipping`);
          continue;
        }
        
        // Collect messages with enhanced identification
        const dialogData = await browserActions.collectMessages(browser);
        
        if (dialogData && dialogData.messages && dialogData.messages.length > 0) {
          try {
            // Store messages in database with enhanced identification
            await storeDialogMessages(accountId, dialogData);
            tools.log('info', `Stored ${dialogData.messages.length} messages from dialog with ${dialog.userName}`);
          } catch (storeError) {
            tools.log('error', `Error storing messages for ${dialog.userName}`, { error: storeError.message });
          }
        } else {
          tools.log('info', `No messages found in dialog with ${dialog.userName}`);
        }
        
        // Return to dialogs list using fixed coordinates
        await browserActions.returnToDialogsListUsingTab(browser);
        
        // Add a small delay between processing dialogs
        await tools.sleep(2000);
        
      } catch (error) {
        tools.log('error', `Error processing dialog with user ${dialog.userName}`, { error: error.message });
        
        // Try to return to dialogs list in case of error
        try {
          await browserActions.returnToDialogsListUsingTab(browser);
        } catch (returnError) {
          tools.log('error', 'Error returning to dialogs list', { error: returnError.message });
        }
      }
    }
    
    tools.log('info', `Finished processing dialogs for account ${accountId}`);
}


async function processDialogsWithQueue(browser, accountId) {
  tools.log('info', `Processing dialogs for account ${accountId} using queue approach`);
  
  // Импортируем модуль для обработки сообщений сразу
  const messageProcessor = require('./message_processor');
  
  // 1. Навигация к диалогам
  const dialogsLoaded = await browserActions.navigateToDialogs(browser);
  
  if (!dialogsLoaded) {
    tools.log('error', 'Failed to navigate to dialogs section, skipping processing');
    return;
  }

  const needFullScan = config.ACCOUNT_SCAN_SETTINGS.fullScanOnNextRun.includes(accountId) &&
  !config.ACCOUNT_SCAN_SETTINGS.fullScanCompleted.includes(accountId);

  if (needFullScan) {
    tools.log('info', `Performing full scan for account ${accountId}`);
    try {
      // Передаем флаг, что навигация уже выполнена
      await performFullScan(browser, accountId, true);

      // ... обновление настроек сканирования
    } catch (fullScanError) {
      tools.log('error', `Error during full scan for account ${accountId}`, { error: fullScanError.message });
    }
  }
  
  // 2. Поддерживаем очередь диалогов между циклами
  if (!global.dialogQueues) {
    global.dialogQueues = {};
  }
  
  if (!global.dialogQueues[accountId]) {
    global.dialogQueues[accountId] = [];
  }
  
  let dialogQueue = global.dialogQueues[accountId];
  
  // 3. Загружаем все диалоги
  const totalDialogsLoaded = await browserActions.scrollToLoadAllDialogs(browser);
  tools.log('info', `Loaded ${totalDialogsLoaded} total dialogs`);
  
  // 4. Добавляем непрочитанные диалоги в очередь
  const unreadDialogs = await browserActions.getUnreadDialogs(browser);
  tools.log('info', `Found ${unreadDialogs.length} unread dialogs for account ${accountId}`);
  
  // Получаем все диалоги для сопоставления
  const allDialogs = await browserActions.getAllDialogs(browser);
  
  // Фильтруем непрочитанные диалоги
  const newUnreadDialogs = unreadDialogs
    .filter(dialog => dialog.userName !== 'Unknown' && dialog.userName !== 'Badoo' && dialog.userName)
    .filter(dialog => {
      // Проверяем, что этого диалога еще нет в очереди
      return !dialogQueue.some(queuedDialog => 
        (dialog.externalUserId && queuedDialog.externalUserId === dialog.externalUserId) || 
        (dialog.userName === queuedDialog.userName && dialog.messagePreview === queuedDialog.messagePreview)
      );
    });
  
  // Добавляем новые непрочитанные диалоги в начало очереди
  dialogQueue.unshift(...newUnreadDialogs);
  tools.log('info', `Added ${newUnreadDialogs.length} new unread dialogs to queue. Queue size: ${dialogQueue.length}`);
  
  // 5. Проверяем парные диалоги на наличие непрочитанных сообщений
  const db = await database.initDatabase();
  
  // Получаем все диалоги этого аккаунта, у которых есть парные
  const paired = await db.all(`
    SELECT c.*, m.id AS paired_id 
    FROM conversations c
    JOIN conversations m ON c.paired_conversation_id = m.id
    WHERE c.account_id = ?
  `, [accountId]);
  
  if (paired.length > 0) {
    tools.log('info', `Found ${paired.length} paired conversations for account ${accountId}`);
    
    // Проверяем каждый парный диалог
    let addedCount = 0;
    for (const dialog of paired) {
      // Проверяем, что диалог еще не в очереди
      const alreadyQueued = dialogQueue.some(queuedDialog => 
        (queuedDialog.externalUserId === dialog.external_user_id) || 
        (queuedDialog.userName === dialog.external_user_name)
      );
      
      if (!alreadyQueued) {
        // В зависимости от типа аккаунта проверяем разные сценарии
        if (config.ACCOUNTS.female.includes(accountId)) {
          // Для фейкового женского аккаунта: проверяем входящие сообщения в фейковом мужском диалоге
          const hasUnprocessedIncomingInMale = await db.get(`
            SELECT COUNT(*) AS count
            FROM messages 
            WHERE conversation_id = ? 
              AND is_incoming = 1 
              AND processed = 0
          `, [dialog.paired_id]);
          
          if (hasUnprocessedIncomingInMale && hasUnprocessedIncomingInMale.count > 0) {
            // Находим этот диалог в текущем списке на странице
            const dialogInList = allDialogs.find(d => 
              (d.externalUserId === dialog.external_user_id) || 
              (d.userName === dialog.external_user_name)
            );
            
            if (dialogInList) {
              // Добавляем в очередь с флагом, что нужно отправить сообщения
              dialogInList.needsReply = true;
              dialogQueue.unshift(dialogInList); // Добавляем с высоким приоритетом
              addedCount++;
              
              tools.log('info', `Added female dialog to queue: ${hasUnprocessedIncomingInMale.count} incoming messages to forward from male dialog`);
            }
          }
        } else if (config.ACCOUNTS.male.includes(accountId)) {
          // Для фейкового мужского аккаунта: проверяем непрочитанные сообщения в фейковом женском диалоге
          const hasUnprocessedInFemale = await db.get(`
            SELECT COUNT(*) AS count
            FROM messages 
            WHERE conversation_id = ? 
              AND is_incoming = 1 
              AND processed = 0
          `, [dialog.paired_id]);
          
          if (hasUnprocessedInFemale && hasUnprocessedInFemale.count > 0) {
            // Находим этот диалог в текущем списке на странице
            const dialogInList = allDialogs.find(d => 
              (d.externalUserId === dialog.external_user_id) || 
              (d.userName === dialog.external_user_name)
            );
            
            if (dialogInList) {
              // Добавляем в очередь с флагом, что нужно показать сообщения
              dialogInList.needsReply = true;
              dialogQueue.unshift(dialogInList);
              addedCount++;
              
              tools.log('info', `Added male dialog to queue: ${hasUnprocessedInFemale.count} incoming messages to show from female dialog`);
            }
          }
        }
      }
    }
    
    if (addedCount > 0) {
      tools.log('info', `Added ${addedCount} paired dialogs to queue. Total queue size: ${dialogQueue.length}`);
    }
  }
  
  // 6. Обрабатываем диалоги в очереди
  const maxDialogsPerCycle = 5; // Ограничиваем количество диалогов за один цикл
  let processedCount = 0;
  
  while (dialogQueue.length > 0 && processedCount < maxDialogsPerCycle) {
    // Берем диалог из начала очереди
    const currentDialog = dialogQueue[0];
    tools.log('info', `Processing dialog with ${currentDialog.userName} from queue (${dialogQueue.length - 1} remaining)`);
    
    try {
      // Проверяем, находимся ли мы уже на странице диалогов
      const isOnDialogsPage = await browser.activeTab.getJsValue(`
        window.location.href.includes('/connections') && 
        !!document.querySelector('[data-qa="connections-item"], .csms-connections-item')
      `);

      if (!isOnDialogsPage) {
        // Если не на странице диалогов, навигируем
        tools.log('info', 'Not on dialogs page, navigating');
        await browserActions.navigateToDialogs(browser);
        await tools.sleep(1000);
      } else {
        tools.log('info', 'Already on dialogs page, continuing');
      }
      
      // Обновляем список диалогов
      const updatedDialogs = await browserActions.getAllDialogs(browser);
      
      // Находим диалог в обновленном списке
      const updatedDialog = findDialogInList(updatedDialogs, currentDialog);
      
      if (!updatedDialog) {
        tools.log('warn', `Dialog with ${currentDialog.userName} not found in updated list, skipping`);
        dialogQueue.shift();
        continue;
      }
      
      // Открываем диалог
      const dialogOpened = await browserActions.openDialog(browser, updatedDialog);
      
      if (!dialogOpened) {
        tools.log('warn', `Could not open dialog with user ${currentDialog.userName}, skipping`);
        dialogQueue.shift();
        continue;
      }
      
      // Проверяем, что открылся ожидаемый диалог
      const openedDialogInfo = await getOpenedDialogInfo(browser);
      const isExpectedDialog = isMatchingDialog(openedDialogInfo, currentDialog);
      
      if (!isExpectedDialog) {
        tools.log('warn', `Opened unexpected dialog with ${openedDialogInfo.userName}, but expected ${currentDialog.userName}`);
      }
      
      // Собираем сообщения
      const dialogData = await browserActions.collectMessages(browser);
      
      if (dialogData && dialogData.messages && dialogData.messages.length > 0) {
        try {
          // Сохраняем сообщения в базу
          await database.storeMessages(accountId, dialogData);
          tools.log('info', `Stored ${dialogData.messages.length} messages from dialog with ${dialogData.userInfo.userName}`);
          
          // Проверяем, нужно ли создать запрос на матч (только для фейкового женского аккаунта)
          if (config.ACCOUNTS.female.includes(accountId)) {
            await checkAndCreateMatchRequest(accountId, dialogData);
          }
        } catch (storeError) {
          tools.log('error', `Error storing messages`, { error: storeError.message });
        }
      } else {
        tools.log('info', `No messages found in dialog`);
      }
      
      // Если это диалог с флагом needsReply
      if (currentDialog.needsReply) {
        try {
          // Получаем ID диалога из базы
          const conversation = await database.getConversationByExternalUserId(
            accountId, 
            dialogData.userInfo.userId || dialogData.userInfo.euriUniqueId
          );
          
          if (conversation) {
            // Получаем парный диалог
            const pairedDialog = await database.getConversation(conversation.paired_conversation_id);
            
            if (pairedDialog) {
              if (config.ACCOUNTS.female.includes(accountId)) {
                // ДЛЯ ФЕЙКОВОГО ЖЕНСКОГО АККАУНТА: находим входящие сообщения в фейковом мужском диалоге, которые нужно отправить реальному мужчине
                const messagesToSend = await db.all(`
                  SELECT * 
                  FROM messages 
                  WHERE conversation_id = ? 
                    AND is_incoming = 1
                    AND processed = 0
                  ORDER BY created_at ASC
                `, [pairedDialog.id]);
                
                if (messagesToSend.length > 0) {
                  tools.log('info', `Found ${messagesToSend.length} incoming messages to forward from male dialog to real man`);
                  
                  // Получаем имена для замены
                  const realManName = dialogData.userInfo.userName;
                  const maleAccountInfo = await db.get(
                    `SELECT a.id, a.name FROM conversations c 
                     JOIN accounts a ON c.account_id = a.id
                     WHERE c.id = ?`,
                    [pairedDialog.id]
                  );
                  const maleAccountName = maleAccountInfo ? maleAccountInfo.name : "Partner";
                  
                  // Отправляем каждое сообщение
                  for (const message of messagesToSend) {
                    if (!message.content) {
                      tools.log('warn', `Message has no content, skipping`);
                      continue;
                    }
                    
                    // ИЗМЕНЕНО: Обрабатываем текст через ИИ
                    const processedContent = await messageProcessor.processMessage(message.content, {
                      originalName: maleAccountName,
                      targetName: realManName,
                      direction: 'female_to_male' // направление: от женского к мужскому
                    });
                    
                    // Логируем обработку, если текст изменился
                    if (processedContent !== message.content) {
                      tools.log('info', `Message processed (F→M): "${message.content.substring(0, 30)}${message.content.length > 30 ? '...' : ''}" → "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    }
                    
                    // Отправляем обработанное сообщение реальному мужчине
                    const success = await browserActions.sendMessageUniversal(browser, processedContent);
                    
                    if (success) {
                      // Отмечаем сообщение как обработанное
                      await db.run(
                        `UPDATE messages SET processed = 1 WHERE id = ?`,
                        [message.id]
                      );
                      
                      tools.log('info', `Successfully forwarded message from real woman to real man: "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    } else {
                      tools.log('warn', `Failed to send message: "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    }
                    
                    // Пауза между отправкой сообщений
                    await tools.sleep(tools.getRandomInterval(config.TIMINGS.betweenActions));
                  }
                }
              } else if (config.ACCOUNTS.male.includes(accountId)) {
                // ДЛЯ ФЕЙКОВОГО МУЖСКОГО АККАУНТА: находим сообщения из женского диалога и отправляем их
                const messagesToSend = await db.all(`
                  SELECT * 
                  FROM messages 
                  WHERE conversation_id = ? 
                    AND is_incoming = 1
                    AND processed = 0
                  ORDER BY created_at ASC
                `, [pairedDialog.id]);
                
                if (messagesToSend.length > 0) {
                  tools.log('info', `Found ${messagesToSend.length} incoming messages to forward from female dialog (real man)`);
                  
                  // Получаем имена для замены
                  const realWomanName = dialogData.userInfo.userName;
                  const femaleAccountInfo = await db.get(
                    `SELECT a.id, a.name FROM conversations c 
                     JOIN accounts a ON c.account_id = a.id
                     WHERE c.id = ?`,
                    [pairedDialog.id]
                  );
                  const femaleAccountName = femaleAccountInfo ? femaleAccountInfo.name : "Partner";
                  
                  // Отправляем каждое сообщение
                  for (const message of messagesToSend) {
                    if (!message.content) {
                      tools.log('warn', `Message has no content, skipping`);
                      continue;
                    }
                    
                    // ИЗМЕНЕНО: Обрабатываем текст через ИИ
                    const processedContent = await messageProcessor.processMessage(message.content, {
                      originalName: femaleAccountName,
                      targetName: realWomanName,
                      direction: 'male_to_female' // направление: от мужского к женскому
                    });
                    
                    // Логируем обработку, если текст изменился
                    if (processedContent !== message.content) {
                      tools.log('info', `Message processed (M→F): "${message.content.substring(0, 30)}${message.content.length > 30 ? '...' : ''}" → "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    }
                    
                    // Отправляем обработанное сообщение реальной женщине
                    const success = await browserActions.sendMessageUniversal(browser, processedContent);
                    
                    if (success) {
                      // Отмечаем сообщение как обработанное
                      await db.run(
                        `UPDATE messages SET processed = 1 WHERE id = ?`,
                        [message.id]
                      );
                      
                      tools.log('info', `Successfully forwarded message from real man to real woman: "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    } else {
                      tools.log('warn', `Failed to send message from real man: "${processedContent.substring(0, 30)}${processedContent.length > 30 ? '...' : ''}"`);
                    }
                    
                    // Пауза между отправкой сообщений
                    await tools.sleep(tools.getRandomInterval(config.TIMINGS.betweenActions));
                  }
                }
              }
            }
          }
        } catch (processError) {
          tools.log('error', `Error processing paired dialog messages`, { error: processError.message });
        }
      }
      
      // Возвращаемся к списку диалогов
      await browserActions.returnToDialogsListUsingTab(browser);
      
      // Удаляем обработанный диалог из очереди
      dialogQueue.shift();
      processedCount++;
      
      // Пауза между обработкой диалогов
      await tools.sleep(tools.getRandomInterval(config.TIMINGS.betweenDialogs));
    } catch (error) {
      tools.log('error', `Error processing dialog with user ${currentDialog.userName}`, { error: error.message });
      
      // Удаляем диалог из очереди при ошибке
      dialogQueue.shift();
      
      // Пытаемся вернуться к списку диалогов
      try {
        await browserActions.returnToDialogsListUsingTab(browser);
      } catch (returnError) {
        tools.log('error', 'Error returning to dialogs list', { error: returnError.message });
      }
    }
  }
  
  // Сохраняем обновленную очередь
  global.dialogQueues[accountId] = dialogQueue;
  
  tools.log('info', `Finished processing dialogs for account ${accountId}. Queue has ${dialogQueue.length} remaining items.`);
}


/**
 * Находит диалог в списке по совпадению различных атрибутов
 * Минимальное улучшение для исправления проблемы с выбором неправильного диалога
 * 
 * @param {Array} dialogsList - Список всех диалогов
 * @param {Object} targetDialog - Целевой диалог для поиска
 * @returns {Object|null} Найденный диалог или null
 */
function findDialogInList(dialogsList, targetDialog) {
  // Логируем поиск для отладки
  tools.log('info', `Looking for dialog: ${targetDialog.userName}`);
  
  // 1. Поиск ТОЛЬКО по имени (самый надежный)
  if (targetDialog.userName) {
    const byName = dialogsList.find(d => d.userName === targetDialog.userName);
    if (byName) {
      tools.log('info', `Found dialog by userName: ${byName.userName}`);
      return byName;
    }
  }
  
  // 2. Поиск по индексу (если указан)
  if (typeof targetDialog.index === 'number' && targetDialog.index >= 0 && targetDialog.index < dialogsList.length) {
    const byIndex = dialogsList[targetDialog.index];
    tools.log('info', `Found dialog by index: ${byIndex.userName}`);
    return byIndex;
  }
  
  // Не нашли подходящего диалога - возвращаем null
  tools.log('warn', `Dialog not found: ${targetDialog.userName}`);
  return null;
}
  
  /**
   * Получает информацию об открытом диалоге
   * 
   * @param {Object} browser - Экземпляр браузера
   * @returns {Object} Информация о диалоге
   */
  async function getOpenedDialogInfo(browser) {
    try {
      return await browser.activeTab.getJsValue(`
        (function() {
          // Получаем имя пользователя
          const nameElement = document.querySelector('.csms-profile-info__name-inner');
          const userName = nameElement ? nameElement.innerText.trim() : 'Unknown';
          
          // Получаем ID из URL
          const userId = window.location.pathname.split('/').filter(Boolean)[1] || null;
          
          // Получаем последнее сообщение, если есть
          const messages = document.querySelectorAll('[data-qa="message-container"], [data-qa="chat-message"], .csms-message-item');
          let lastMessage = '';
          if (messages.length > 0) {
            const textElement = messages[messages.length - 1].querySelector('[data-qa="message-text"], .csms-message-item__text');
            if (textElement) {
              lastMessage = textElement.innerText.trim();
            }
          }
          
          return {
            userName,
            userId,
            lastMessage
          };
        })()
      `);
    } catch (error) {
      tools.log('error', 'Error getting opened dialog info', { error: error.message });
      return { userName: 'Unknown', userId: null, lastMessage: '' };
    }
  }
  
  /**
   * Проверяет, соответствует ли открытый диалог ожидаемому
   * 
   * @param {Object} openedDialog - Информация об открытом диалоге 
   * @param {Object} expectedDialog - Ожидаемый диалог
   * @returns {boolean} Соответствует ли
   */
  function isMatchingDialog(openedDialog, expectedDialog) {
    // Проверка по ID (самый надежный способ)
    if (openedDialog.userId && expectedDialog.externalUserId && 
        openedDialog.userId === expectedDialog.externalUserId) {
      return true;
    }
    
    // Проверка по имени
    if (openedDialog.userName === expectedDialog.userName) {
      return true;
    }
    
    // Диалоги не совпадают
    return false;
  }


async function storeDialogMessages(accountId, dialogData) {
  try {
    tools.log('info', 'Storing dialog messages in database');
    
    if (!dialogData || !dialogData.userInfo || !dialogData.messages || dialogData.messages.length === 0) {
      tools.log('warn', 'No valid dialog data to store');
      return false;
    }
    
    const { userInfo, messages } = dialogData;
    
    // Извлекаем информацию о пользователе
    // ИСПРАВЛЕНО: теперь используем полный ID из URL в первую очередь
    const externalUserId = userInfo.userId || userInfo.euriUniqueId || 'unknown_' + userInfo.userName;
    const userName = userInfo.userName;
    
    tools.log('info', `Using external user ID: ${externalUserId} for user ${userName}`);
    
    // Создаем или получаем запись диалога в базе данных
    const conversationId = await database.ensureConversation(accountId, externalUserId, userName);
    
    if (!conversationId) {
      tools.log('error', 'Failed to create or get conversation record');
      return false;
    }
    
    // Сохраняем дополнительную информацию о пользователе
    if (userInfo.userAge || userInfo.avatarSrc || userInfo.isOnline !== undefined) {
      await database.updateUserDetails(conversationId, {
        age: userInfo.userAge,
        avatarUrl: userInfo.avatarSrc,
        isOnline: userInfo.isOnline || false,
        lastSeen: new Date().toISOString()
      });
    }
    
    // Сохраняем каждое сообщение
    let savedCount = 0;
    let skippedCount = 0;
    
    for (const message of messages) {
      // Проверяем, существует ли уже сообщение с таким ID
      if (message.messageId) {
        const existingMessage = await database.getMessageByExternalId(conversationId, message.messageId);
        
        if (existingMessage) {
          // Сообщение уже существует, пропускаем
          skippedCount++;
          continue;
        }
      }
      
      // Сохраняем новое сообщение
      await database.saveMessage(
        conversationId, 
        message.text, 
        message.isIncoming, 
        message.timestamp || new Date().toISOString(),
        message.messageId
      );
      savedCount++;
    }
    
    if (skippedCount > 0) {
      tools.log('info', `Skipped ${skippedCount} already existing messages`);
    }
    
    tools.log('info', `Successfully stored ${savedCount} messages for dialog with ${userName} (external ID: ${externalUserId})`);
    return true;
  } catch (error) {
    tools.log('error', 'Error storing dialog messages', { error: error.message });
    return false;
  }
}


  async function processMatches(browser, db, accountId) {
    // Проверяем, что это фейковый мужской аккаунт
    if (!config.ACCOUNTS.male.includes(accountId)) {
      tools.log('info', `Account ${accountId} is not male, skipping match processing`);
      return;
    }
    
    tools.log('info', `Processing match requests for male account ${accountId}`);
    
    try {
      // Инициализация глобального хранилища для профилей, требующих верификации
      if (!global.verificationRequiredProfiles) {
        global.verificationRequiredProfiles = {};
      }
      
      // Получение открытых запросов на матчи (без назначенного аккаунта)
      const matchRequests = await db.all(
        `SELECT mr.*, c.external_user_name as female_user_name
         FROM match_requests mr
         JOIN conversations c ON mr.female_conversation_id = c.id
         WHERE mr.target_male_account_id IS NULL
           AND mr.status = 'pending'
           AND mr.skip = false
         ORDER BY mr.created_at ASC
         LIMIT 5`,
        []
      );
      
      if (matchRequests.length === 0) {
        tools.log('info', 'No pending match requests found, skipping');
        return;
      }
      
      tools.log('info', `Found ${matchRequests.length} pending match requests`);
      
      // Получаем список доступных матчей из верхней ленты
      const availableMatches = await browserActions.getAvailableMatchesFromBar(browser);
      
      if (availableMatches.length === 0) {
        tools.log('warn', 'No available matches found to pair with requests');
        return;
      }
      
      tools.log('info', `Found ${availableMatches.length} available matches to create connections`);
      
      // Фильтруем доступные матчи, исключая те, что требуют верификации
      const filteredMatches = availableMatches.filter(match => {
        if (match.userId && global.verificationRequiredProfiles[match.userId]) {
          return false;
        }
        if (match.name && global.verificationRequiredProfiles[match.name]) {
          return false;
        }
        return true;
      });
      
      if (filteredMatches.length === 0) {
        tools.log('info', 'No valid matches available after filtering verification-required profiles');
        return;
      }
      
      // Импортируем модуль для обработки сообщений
      // const messageProcessor = require('./message_processor');
      
      // Обрабатываем каждый запрос на матч
      for (const request of matchRequests) {
        try {
          tools.log('info', `Processing match request ${request.id} for female user ${request.female_user_name}`);
          
          // Назначаем запрос текущему аккаунту
          const claimResult = await db.run(
            `UPDATE match_requests SET target_male_account_id = ? WHERE id = ? AND target_male_account_id IS NULL`,
            [accountId, request.id]
          );
          
          if (claimResult.changes === 0) {
            tools.log('info', `Match request ${request.id} was already claimed by another account, skipping`);
            continue;
          }
          
          tools.log('info', `Claimed match request ${request.id} for male account ${accountId}`);
          
          // Если не осталось доступных матчей, останавливаемся
          if (filteredMatches.length === 0) {
            tools.log('info', 'No more available matches left, stopping processing');
            break;
          }
          
          // Выбираем случайный матч из доступных
          const randomIndex = Math.floor(Math.random() * filteredMatches.length);
          const selectedMatch = filteredMatches[randomIndex];
          
          tools.log('info', `Selected match: ${selectedMatch.name}`);
          
          // Открываем диалог с выбранным матчем
          // const dialogResult = await browserActions.openMatchDialog(browser, selectedMatch);
          const dialogResult = await browserActions.openMatchDialogWithTab(browser, selectedMatch);
          
          if (!dialogResult.success) {
            tools.log('error', `Failed to open dialog with match ${selectedMatch.name}`);
            await db.run(
              `UPDATE match_requests SET target_male_account_id = NULL WHERE id = ? AND target_male_account_id = ?`,
              [request.id, accountId]
            );
            filteredMatches.splice(randomIndex, 1);
            continue;
          }
          
          // Проверяем, можно ли отправлять сообщения
          if (!dialogResult.canSendMessage) {
            tools.log('warn', `Profile ${dialogResult.userName} requires verification, cannot send messages`);
            
            // Запоминаем профиль как требующий верификации
            if (dialogResult.profileId) {
              global.verificationRequiredProfiles[dialogResult.profileId] = true;
            }
            if (dialogResult.userName) {
              global.verificationRequiredProfiles[dialogResult.userName] = true;
            }
            
            await db.run(
              `UPDATE match_requests SET target_male_account_id = NULL WHERE id = ? AND target_male_account_id = ?`,
              [request.id, accountId]
            );
            
            await browserActions.returnToDialogsListUsingTab(browser);
            filteredMatches.splice(randomIndex, 1);
            continue;
          }
          
          // Создаем запись для мужского диалога
          const maleConversationId = await database.ensureConversation(
            accountId,
            dialogResult.profileId || selectedMatch.userId || `unknown_${selectedMatch.name}`,
            selectedMatch.name
          );
          
          if (!maleConversationId) {
            tools.log('error', 'Failed to create or get conversation record');
            await db.run(
              `UPDATE match_requests SET target_male_account_id = NULL WHERE id = ? AND target_male_account_id = ?`,
              [request.id, accountId]
            );
            await browserActions.returnToDialogsListUsingTab(browser);
            continue;
          }
    
          tools.log('info', `Match created with external_user_id: ${dialogResult.profileId || selectedMatch.userId || `unknown_${selectedMatch.name}`}`);
          
          // Связываем диалоги
          await database.pairConversations(request.female_conversation_id, maleConversationId);
          
          // Обновляем статус запроса
          await database.updateMatchRequest(request.id, maleConversationId);
          
          // Получаем непрочитанные сообщения из фейкового женского диалога
          const unprocessedMessages = await db.all(`
            SELECT * FROM messages 
            WHERE conversation_id = ? 
              AND is_incoming = 1
              AND processed = 0
            ORDER BY created_at ASC
          `, [request.female_conversation_id]);
          
          if (unprocessedMessages && unprocessedMessages.length > 0) {
            // Получаем имя фейкового женского аккаунта для замены
            const femaleAccountInfo = await db.get(
              `SELECT a.id, a.name FROM conversations c 
               JOIN accounts a ON c.account_id = a.id
               WHERE c.id = ?`,
              [request.female_conversation_id]
            );
            
            const femaleAccountName = femaleAccountInfo ? femaleAccountInfo.name : null;
            const maleUserName = selectedMatch.name || dialogResult.userName;
            
            tools.log('info', `Found ${unprocessedMessages.length} unprocessed messages to forward from female dialog`);
            
            // Обрабатываем каждое непрочитанное сообщение
            for (const message of unprocessedMessages) {
              // Проверяем наличие текста
              const originalText = message.content;
              if (!originalText || originalText.trim() === '') {
                tools.log('warn', `Empty message found, skipping`);
                continue;
              }
              
              // Обрабатываем текст (замена имен и т.д.)
              const processedText = await messageProcessor.processMessage(originalText, {
                originalName: femaleAccountName,
                targetName: maleUserName,
                direction: 'female_to_male' // ДОБАВЛЕНО: направление от женского к мужскому
              });
              
              // Логируем обработку
              if (originalText !== processedText) {
                tools.log('info', `Message processed: "${originalText}" -> "${processedText}"`);
              }
              
              // Отправляем обработанное сообщение
              const sendSuccess = await browserActions.sendMessage(browser, processedText);
              
              if (sendSuccess) {
                // Отмечаем исходное сообщение как обработанное
                await db.run(
                  `UPDATE messages SET processed = 1 WHERE id = ?`,
                  [message.id]
                );
                
                tools.log('info', `Message from real man processed and sent to real woman: "${processedText}"`);
                
                // Пауза между сообщениями
                await tools.sleep(tools.getRandomInterval({ min: 2000, max: 5000 }));
              } else {
                tools.log('warn', `Failed to send message: "${processedText}"`);
              }
            }
          } else {
            tools.log('info', 'No unprocessed messages found in female dialog');
          }
          
          // Удаляем обработанный матч из списка
          filteredMatches.splice(randomIndex, 1);
          
          // Возврат к списку диалогов
          await browserActions.returnToDialogsListUsingTab(browser);
          
          // Пауза между обработкой запросов
          await tools.sleep(tools.getRandomInterval(config.TIMINGS.betweenDialogs));
        } catch (error) {
          tools.log('error', `Error processing match request ${request.id}`, { error: error.message });
          
          // Освобождаем запрос при ошибке
          await db.run(
            `UPDATE match_requests SET target_male_account_id = NULL WHERE id = ? AND target_male_account_id = ?`,
            [request.id, accountId]
          );
          
          // Возврат к списку диалогов
          try {
            await browserActions.returnToDialogsListUsingTab(browser);
          } catch (navError) {
            tools.log('error', 'Could not return to dialogs list after error', { error: navError.message });
          }
        }
      }
      
      tools.log('info', `Finished processing match requests for account ${accountId}`);
    } catch (error) {
      tools.log('error', `Error in match processing: ${error.message}`);
      
      // Возврат к списку диалогов при ошибке
      try {
        await browserActions.returnToDialogsListUsingTab(browser);
      } catch (navError) {
        tools.log('error', 'Error returning to dialogs list after match processing error', { error: navError.message });
    }
    if (task.status === 'completed') {
      return { success: true, result: task.result_data };
    }
    if (task.status === 'cancelled') {
      return { success: false, error: task.error || 'Operator cancelled the task.' };
    }
    if (task.status !== lastStatus) {
      tools.log('info', `Operator task status updated: ${task.status}`);
      lastStatus = task.status;
    }
    await tools.sleep(POLL_INTERVAL);
  }
  // Timeout
  await database.cancelOperatorAction(action.id, 'Timed out waiting for operator.');
  return { success: false, error: 'Timed out waiting for operator.' };
}

/**
 * Displays instructions to the operator and waits for confirmation
 * @param {string} title - The title of the instruction
 * @param {string} details - Additional details about the instruction
 * @param {string} [prompt] - The prompt to display (optional)
 * @returns {Promise<string>} User's input or empty string
 */
async function displayInstructions(title, details, prompt = '') {
  // Implementation of displayInstructions function
}

/**
 * Обрабатывает ошибки
 * 
 * @param {Error} error - Объект ошибки
 * @param {Object} browser - Экземпляр браузера
 * @param {string} accountId - ID аккаунта
 * @returns {boolean} Можно ли продолжить работу с текущим браузером
 */
async function handleError(error, browser, accountId) {
  tools.log('error', 'Error during processing', { accountId, error: error.message });
  
  // Проверка состояния браузера
  let status;
  try {
    status = await browserActions.checkBrowserStatus(browser);
  } catch (statusError) {
    tools.log('error', 'Error checking browser status', { error: statusError.message });
    // Если не удалось проверить статус, предполагаем, что нужно пересоздать браузер
    return false;
  }
  
  if (status.isBlocked) {
    // Если аккаунт заблокирован, нужно создать новый экземпляр браузера
    tools.log('warn', 'Account appears to be blocked, will rotate proxy and restart browser');
    return false;
  }
  
  if (status.connectionError) {
    // Если проблема с соединением, также пересоздаем браузер
    tools.log('warn', 'Connection error detected, will restart browser');
    return false;
  }
  
  // Если ошибка связана с DOM или навигацией, но статус браузера нормальный,
  // можно попробовать продолжить
  tools.log('info', 'Error appears to be non-critical, will attempt to continue with current browser');
  return true;
}

/**
 * Определяет тип аккаунта по ID
 * 
 * @param {string} accountId - ID аккаунта
 * @returns {string} Тип аккаунта ('female' или 'male')
 */
function getAccountType(accountId) {
  return config.ACCOUNTS.female.includes(accountId) ? 'female' : 'male';
}

// Если запускается напрямую (не как модуль)
if (require.main === module) {
  // Получение ID аккаунта из аргументов командной строки
  const accountId = process.argv[2];
  
  if (!accountId) {
    console.error('Account ID must be provided as argument');
    process.exit(1);
  }
  
  // Запуск обработки аккаунта
  processAccount(accountId).catch(error => {
    console.error('Fatal error in account processor:', error);
    process.exit(1);
  });
}


async function processDialogsManually(browser, accountId) {
  tools.log('info', `Manual processing mode for account ${accountId}`);
  
  // Навигация к диалогам
  const dialogsLoaded = await browserActions.navigateToDialogs(browser);
  
  if (!dialogsLoaded) {
    tools.log('error', 'Failed to navigate to dialogs section in manual mode');
    return;
  }
  
  tools.log('info', 'Dialogs page loaded. You can now interact with the browser manually.');
  
  // Create an operator task and wait for completion/cancellation
  const taskResult = await createOperatorTaskAndWait({
    accountId,
    actionType: 'manual_dialog_action',
    instructions: 'Please process the dialogs manually in the browser. Click "Complete" in the operator UI when done, or "Cancel" to exit.',
    content: { note: 'Manual dialog processing requested.' }
  });

  if (!taskResult.success) {
    tools.log('info', `Operator cancelled or failed manual dialog processing: ${taskResult.error}`);
    await browser.close();
    process.exit(0);
  } else {
    tools.log('info', 'Operator confirmed manual dialog processing. Continuing to next cycle...');
  }
  return;

}

module.exports = {
  processAccount,
  initSession,
  processDialogs,
  processDialogsWithQueue,
  processDialogsManually, // Добавьте новую функцию здесь
  findDialogInList,
  getOpenedDialogInfo,
  isMatchingDialog,
  processMatches,
  handleError
};
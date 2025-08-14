/**
 * Модуль для работы с базой данных
 * 
 * Управляет всеми операциями чтения/записи в базу данных SQLite.
 * Обеспечивает синхронизацию данных между процессами аккаунтов и оператора.
 */

const knex = require('knex');
const { v4: uuidv4 } = require('uuid');
const config = require('./config');
const path = require('path');
const tools = require('./tools');

// Initialize knex instance based on config
let knexInstance = null;

function getKnexInstance() {
  if (knexInstance) return knexInstance;
  if (config.DATABASE_CLIENT === 'mysql') {
    knexInstance = knex({
      client: 'mysql2',
      connection: config.DATABASE_MYSQL,
      pool: { min: 0, max: 10 }
    });
  } else {
    knexInstance = knex({
      client: 'sqlite3',
      connection: {
        filename: path.resolve(config.DATABASE_PATH)
      },
      useNullAsDefault: true
    });
  }
  return knexInstance;
}

let db = null;

/**
 * Инициализирует подключение к базе данных и создает схему, если необходимо
 * 
 * @returns {Object} Объект базы данных для использования в других функциях
 */

// Инициализация базы данных через knex
async function initDatabase() {
  const knex = getKnexInstance();
  // Создание схемы базы данных (если нужно)
  await createSchema();
  // Убедиться, что аккаунты существуют (оставим реализацию ниже)
  await ensureAccountsExist();
  return knex;
}

/**
 * Создает схему базы данных
 */
async function createSchema() {
  const knex = getKnexInstance();
  // Create 'accounts' table
  const hasAccounts = await knex.schema.hasTable('accounts');
  if (!hasAccounts) {
    await knex.schema.createTable('accounts', table => {
      table.string('id').primary();
      table.string('name').notNullable();
      table.string('type').notNullable();
      table.string('profile_path');
      table.string('status').defaultTo('active');
    });
  }

  // Create 'conversations' table
  const hasConversations = await knex.schema.hasTable('conversations');
  if (!hasConversations) {
    await knex.schema.createTable('conversations', table => {
      table.string('id').primary();
      table.string('account_id').notNullable();
      table.string('external_user_id').notNullable();
      table.string('external_user_name');
      table.string('paired_conversation_id');
      table.boolean('has_unread').defaultTo(false);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('last_activity').defaultTo(knex.fn.now());
      table.string('user_age');
      table.string('avatar_url');
      table.boolean('is_online').defaultTo(false);
      table.timestamp('last_seen');
    });
  }

  // Create 'messages' table
  const hasMessages = await knex.schema.hasTable('messages');
  if (!hasMessages) {
    await knex.schema.createTable('messages', table => {
      table.string('id').primary();
      table.string('conversation_id').notNullable();
      table.text('content').notNullable();
      table.boolean('is_incoming').notNullable();
      table.boolean('processed').defaultTo(false);
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.string('external_id');
      table.boolean('has_attachment').defaultTo(false);
      table.string('attachment_type');
      table.string('attachment_url');
    });
  }

  // Create 'match_requests' table
  const hasMatchRequests = await knex.schema.hasTable('match_requests');
  if (!hasMatchRequests) {
    await knex.schema.createTable('match_requests', table => {
      table.string('id').primary();
      table.string('female_conversation_id').notNullable();
      table.string('target_male_account_id');
      table.string('status').defaultTo('pending');
      table.string('male_conversation_id');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('completed_at');
    });
  }

  // Create 'operator_actions' table
  const hasOperatorActions = await knex.schema.hasTable('operator_actions');
  if (!hasOperatorActions) {
    await knex.schema.createTable('operator_actions', table => {
      table.string('id').primary();
      table.string('account_id').notNullable();
      table.string('browser_id');
      table.string('action_type').notNullable();
      table.string('status').notNullable().defaultTo('pending');
      table.text('instructions').notNullable();
      table.text('content');
      table.text('result_data');
      table.text('error');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('updated_at').defaultTo(knex.fn.now());
      table.timestamp('completed_at');
      table.foreign('account_id').references('accounts.id').onDelete('CASCADE');
    });
  }

  // Indexes for operator_actions
  await knex.schema.alterTable('operator_actions', table => {
    table.index('status', 'idx_operator_actions_status');
    table.index('account_id', 'idx_operator_actions_account_id');
    table.index('browser_id', 'idx_operator_actions_browser_id');
    table.index('created_at', 'idx_operator_actions_created_at');
  });

  // Indexes for other tables
  await knex.schema.alterTable('conversations', table => {
    table.index('account_id', 'idx_conversations_account_id');
    table.index('paired_conversation_id', 'idx_conversations_paired_id');
  });
  await knex.schema.alterTable('messages', table => {
    table.index('conversation_id', 'idx_messages_conversation_id');
    table.index('processed', 'idx_messages_processed');
  });
  await knex.schema.alterTable('match_requests', table => {
    table.index('target_male_account_id', 'idx_match_requests_male_account');
    table.index('status', 'idx_match_requests_status');
  });
}


  async function saveMessage(conversationId, content, isIncoming, timestamp, externalId = null) {
    try {
      // Проверка, что conversationId является строкой, а не объектом
      if (typeof conversationId === 'object' && conversationId !== null) {
        if (conversationId.id) {
          conversationId = conversationId.id; // Извлекаем ID из объекта
        } else {
          throw new Error('Invalid conversation ID: Expected string, received object without id property');
        }
      }
      
      // Создание локальной метки времени с коррекцией на UTC+3
      const currentDate = timestamp ? new Date(timestamp) : new Date();
      currentDate.setHours(currentDate.getHours() + 3); // Добавляем 3 часа для UTC+3
      const localTimestamp = currentDate.toISOString();
      
      // Стандартизируем formат external_id если он представляет собой индекс сообщения
      if (externalId && externalId.match(/^msg_\d+_.+$/)) {
        // Если есть суффикс, удаляем его
        const match = externalId.match(/^(msg_\d+)/);
        if (match) {
          externalId = match[1];
        }
      }
      
      const id = uuidv4();
      const knex = getKnexInstance();
      await knex('messages').insert({
        id,
        conversation_id: conversationId,
        content,
        is_incoming: !!isIncoming,
        processed: false,
        created_at: localTimestamp,
        external_id: externalId
      });
      tools.log('info', 'Message saved successfully', { messageId: id, conversationId });
      return id;
    } catch (error) {
      tools.log('error', `Error saving message for conversation ${conversationId}: ${error.message}`, { error });
      throw error; // Rethrow to allow calling function to handle
    }
  }



/**
 * Создает запрос на матч для женского диалога без указания мужского аккаунта
 * 
 * @param {string} femaleDialogId - ID женского диалога
 * @returns {string} ID созданного запроса
 */
async function createMatchRequestWithoutMaleAccount(femaleDialogId) {
    try {
      const id = uuidv4();
      const knex = getKnexInstance();
      await knex('match_requests').insert({
        id,
        female_conversation_id: femaleDialogId,
        status: 'pending'
      });
      tools.log('info', 'Match request created successfully', { requestId: id, femaleDialogId });
      return id;
    } catch (error) {
      tools.log('error', `Error creating match request for female dialog ${femaleDialogId}: ${error.message}`, { error });
      throw error;
    }
  }


/**
 * Получает непереданные сообщения для диалога, учитывая их порядок
 * 
 * @param {string} dialogId - ID диалога
 * @returns {Array} Массив объектов сообщений
 */
async function getUnprocessedMessages(dialogId) {
    try {
      // Получаем все сообщения для диалога
      const allMessages = await getMessagesForConversation(dialogId);
      
      if (allMessages.length === 0) {
        tools.log('info', 'No messages found for dialog', { dialogId });
        return [];
      }
      
      // Находим индекс последнего исходящего сообщения
      let lastOutgoingIndex = -1;
      for (let i = allMessages.length - 1; i >= 0; i--) {
        if (!allMessages[i].is_incoming) {
          lastOutgoingIndex = i;
          break;
        }
      }
      
      // Выбираем только неотправленные входящие сообщения после последнего исходящего
      const messagesToProcess = [];
      
      if (lastOutgoingIndex === -1) {
        // Если нет исходящих сообщений, берем только 3 последних входящих
        for (let i = Math.max(0, allMessages.length - 3); i < allMessages.length; i++) {
          if (allMessages[i].is_incoming && !allMessages[i].processed) {
            messagesToProcess.push({
              id: allMessages[i].id,
              content: allMessages[i].content,
              is_incoming: true
            });
          }
        }
      } else {
        // Берем все входящие после последнего исходящего
        for (let i = lastOutgoingIndex + 1; i < allMessages.length; i++) {
          if (allMessages[i].is_incoming && !allMessages[i].processed) {
            messagesToProcess.push({
              id: allMessages[i].id,
              content: allMessages[i].content,
              is_incoming: true
            });
          }
        }
      }
      tools.log('info', `Found ${messagesToProcess.length} unprocessed messages for dialog ${dialogId}`);
      return messagesToProcess;
    } catch (error) {
      tools.log('error', `Error getting unprocessed messages for dialog ${dialogId}: ${error.message}`, { error });
      throw error;
    }
  }


/**
 * Получает диалог по external_user_id
 * 
 * @param {string} accountId - ID аккаунта
 * @param {string} externalUserId - Внешний ID пользователя
 * @returns {Object|null} Объект диалога или null
 */
async function getConversationByExternalUserId(accountId, externalUserId) {
    const knex = getKnexInstance();
    return await knex('conversations')
      .where({ account_id: accountId, external_user_id: externalUserId })
      .first();
  }


/**
 * Отмечает сообщение как обработанное
 * 
 * @param {string} messageId - ID сообщения
 * @returns {boolean} Успешность операции
 */
async function markMessageAsProcessed(messageId) {
  const knex = getKnexInstance();
  const result = await knex('messages')
    .where({ id: messageId })
    .update({ processed: true });
  return result > 0;
}

/**
 * Создает новый диалог или возвращает существующий
 * 
 * @param {string} accountId - ID аккаунта
 * @param {string} externalUserId - ID собеседника на платформе
 * @param {string} userName - Имя собеседника
 * @returns {string} ID созданного или существующего диалога
 */
async function ensureConversation(accountId, externalUserId, userName) {
    // Проверка наличия существующего диалога
    const knex = getKnexInstance();
  const existing = await knex('conversations')
    .select('id')
    .where({ account_id: accountId, external_user_id: externalUserId })
    .first();
    
    if (existing) return existing.id; // Возвращаем только ID, не весь объект
    
    // Создание нового диалога
    const id = uuidv4();
    await knex('conversations').insert({
    id,
    account_id: accountId,
    external_user_id: externalUserId,
    external_user_name: userName
  });
    
    return id; // Возвращаем только строку ID
  }


/**
 * Получает диалог по ID
 * 
 * @param {string} conversationId - ID диалога
 * @returns {Object|null} Объект диалога или null, если не найден
 */
async function getConversation(conversationId) {
  const knex = getKnexInstance();
  return await knex('conversations')
    .where({ id: conversationId })
    .first();
}

/**
 * Устанавливает связь между женским и мужским диалогами
 * 
 * @param {string} femaleDialogId - ID женского диалога
 * @param {string} maleDialogId - ID мужского диалога
 * @returns {boolean} Успешность операции
 */
async function pairConversations(femaleDialogId, maleDialogId) {
  const knex = getKnexInstance();
  // Update female dialog
  const result1 = await knex('conversations')
    .where({ id: femaleDialogId })
    .update({ paired_conversation_id: maleDialogId });
  // Update male dialog
  const result2 = await knex('conversations')
    .where({ id: maleDialogId })
    .update({ paired_conversation_id: femaleDialogId });
  return result1 > 0 && result2 > 0;
}

/**
 * Получает парный диалог
 * 
 * @param {string} conversationId - ID диалога
 * @returns {Object|null} Парный диалог или null
 */
async function getPairedConversation(conversationId) {
  // Сначала получаем ID парного диалога
  const knex = getKnexInstance();
  const conversation = await knex('conversations')
    .select('paired_conversation_id')
    .where({ id: conversationId })
    .first();
  
  if (!conversation || !conversation.paired_conversation_id) return null;
  
  // Затем получаем парный диалог
  return await knex('conversations')
    .where({ id: conversation.paired_conversation_id })
    .first();
}

async function getPendingMatchRequests(maleAccountId) {
  // Выбираем ВСЕ запросы со статусом pending, у которых нет назначенного мужского аккаунта
  const knex = getKnexInstance();
  return await knex('match_requests as mr')
    .join('conversations as c', 'mr.female_conversation_id', 'c.id')
    .select('mr.*', knex.raw('c.external_user_name as female_user_name'))
    .whereNull('mr.target_male_account_id')
    .andWhere('mr.status', 'pending')
    .andWhere('mr.skip', false)
    .orderBy('mr.created_at', 'asc')
    .limit(5);
}

/**
 * Создает запрос на матч для женского диалога
 * 
 * @param {string} femaleDialogId - ID женского диалога
 * @param {string} maleAccountId - ID мужского аккаунта
 * @returns {string} ID созданного запроса
 */
/**
 * Создает запрос на матч для женского диалога
 * 
 * @param {string} femaleDialogId - ID женского диалога
 * @param {string|null} maleAccountId - ID мужского аккаунта (может быть null)
 * @returns {string} ID созданного запроса
 */
async function createMatchRequest(femaleDialogId, maleAccountId) {
    const id = uuidv4();
    const knex = getKnexInstance();
    await knex('match_requests').insert({
        id,
        female_conversation_id: femaleDialogId,
        target_male_account_id: maleAccountId
    });
    return id;
}

/**
 * Обновляет запрос на матч после создания мужского диалога
 * 
 * @param {string} requestId - ID запроса
 * @param {string} maleConversationId - ID созданного мужского диалога
 * @returns {boolean} Успешность операции
 */
async function updateMatchRequest(requestId, maleConversationId) {
    const knex = getKnexInstance();
    const result = await knex('match_requests')
        .where({ id: requestId })
        .update({
            status: 'completed',
            male_conversation_id: maleConversationId,
            completed_at: knex.fn.now()
        });
    return result > 0;
}

/**
 * Получает доступный мужской аккаунт для матча
 * 
 * @returns {Object|null} Объект аккаунта или null
 */
async function getAvailableMaleAccount() {
    // Получение мужского аккаунта с наименьшим количеством активных диалогов
    const knex = getKnexInstance();
    const account = await knex('accounts as a')
        .leftJoin('conversations as c', 'a.id', 'c.account_id')
        .select('a.id', 'a.name')
        .count('c.id as dialog_count')
        .where('a.type', 'male')
        .andWhere('a.status', 'active')
        .groupBy('a.id')
        .orderBy('dialog_count', 'asc')
        .first();
    return account;
}

/**
 * Получает диалоги с непереданными сообщениями
 * 
 * @param {string} accountId - ID аккаунта
 * @returns {Array} Массив объектов диалогов
 */
async function getDialogsWithPendingMessages(accountId) {
    const knex = getKnexInstance();
    return await knex('conversations as c')
        .join('messages as m', 'c.id', 'm.conversation_id')
        .select('c.*')
        .where('c.account_id', accountId)
        .andWhere('m.processed', false)
        .andWhere('m.is_incoming', false)
        .groupBy('c.id');
}

/**
 * Получает все сообщения для диалога в правильном порядке
 * 
 * @param {string} conversationId - ID диалога
 * @returns {Array} Массив объектов сообщений
 */
async function getMessagesForConversation(conversationId) {
    const knex = getKnexInstance();
    const messages = await knex('messages')
        .where({ conversation_id: conversationId });

    // Преобразуем сообщения
    const processedMessages = messages.map(msg => ({
        ...msg,
        is_incoming: Boolean(msg.is_incoming),
        numericIndex: msg.external_id ? 
            parseInt(msg.external_id.replace(/[^\d]/g, '')) || 0 : 0
      }));
    
    // Сортируем сообщения по числовому индексу
    processedMessages.sort((a, b) => a.numericIndex - b.numericIndex);
    
    return processedMessages;
  }

/**
 * Создает задачу для оператора
 * 
 * @param {Object} action - Объект с данными задачи
 * @param {string} action.id - ID задачи (если не указан, будет сгенерирован)
 * @param {string} action.account_id - ID аккаунта
 * @param {string} action.browser_id - ID браузера (опционально)
 * @param {string} action.action_type - Тип действия
 * @param {string} action.instructions - Инструкции для оператора
 * @param {string|Object} [action.content] - Дополнительные данные задачи
 * @param {string} [action.status=pending] - Статус задачи (по умолчанию 'pending')
 * @returns {Promise<string>} ID созданной задачи
 */
async function createOperatorAction(action) {
  const id = action.id || uuidv4();
  const now = new Date().toISOString();
  
  const knex = getKnexInstance();
  await knex('operator_actions').insert({
    id,
    account_id: action.account_id,
    browser_id: action.browser_id || null,
    action_type: action.action_type,
    instructions: action.instructions,
    content: typeof action.content === 'string' ? action.content : JSON.stringify(action.content || {}),
    status: action.status || 'pending',
    created_at: now,
    updated_at: now
  });
  return id;
}

/**
 * Получает действие оператора по ID
 * 
 * @param {string} actionId - ID действия
 * @returns {Promise<Object|null>} Объект действия или null, если не найдено
 */
async function getOperatorAction(actionId) {
  const knex = getKnexInstance();
  const action = await knex('operator_actions')
    .where({ id: actionId })
    .first();
  
  if (!action) return null;
  
  // Пытаемся распарсить content как JSON, если это возможно
  try {
    if (action.content) {
      action.content = JSON.parse(action.content);
    }
  } catch (e) {
    // Оставляем как есть, если не удалось распарсить
  }
  
  return action;
}

/**
 * Обновляет действие оператора
 * 
 * @param {string} actionId - ID действия
 * @param {Object} updates - Обновляемые поля
 * @returns {Promise<boolean>} Успешность операции
 */
async function updateOperatorAction(actionId, updates) {
  const allowedFields = ['status', 'result', 'content', 'browser_id'];
  const setClauses = [];
  const params = [];
  
  // Собираем поля для обновления
  for (const [key, value] of Object.entries(updates)) {
    if (allowedFields.includes(key)) {
      setClauses.push(`${key} = ?`);
      params.push(typeof value === 'object' ? JSON.stringify(value) : value);
    }
  }
  
  if (setClauses.length === 0) return false;
  
  // Добавляем обновление updated_at
  setClauses.push('updated_at = ?');
  params.push(new Date().toISOString());
  
  // Если статус обновляется на completed или cancelled, обновляем completed_at
  if (updates.status === 'completed' || updates.status === 'cancelled') {
    setClauses.push('completed_at = ?');
    params.push(new Date().toISOString());
  }
  
  params.push(actionId);
  
  const result = await db.run(
    `UPDATE operator_actions 
     SET ${setClauses.join(', ')}
     WHERE id = ?`,
    params
  );
  
  return result.changes > 0;
}

/**
 * Проверяет статус действия оператора
 * 
 * @param {string} actionId - ID действия
 * @returns {Promise<string>} Статус действия ('pending', 'completed', 'cancelled', 'failed')
 */
async function checkOperatorActionStatus(actionId) {
  const action = await getOperatorAction(actionId);
  return action ? action.status : null;
}

/**
 * Получает ожидающие действия оператора
 * 
 * @param {Object} [options] - Опции фильтрации
 * @param {string} [options.accountId] - Фильтр по ID аккаунта
 * @param {string} [options.browserId] - Фильтр по ID браузера
 * @param {string} [options.actionType] - Фильтр по типу действия
 * @returns {Promise<Array>} Массив объектов действий
 */
async function getPendingOperatorActions(options = {}) {
  const whereClauses = ["status = 'pending'"];
  const params = [];
  
  if (options.accountId) {
    whereClauses.push('account_id = ?');
    params.push(options.accountId);
  }
  
  if (options.browserId) {
    whereClauses.push('browser_id = ?');
    params.push(options.browserId);
  }
  
  if (options.actionType) {
    whereClauses.push('action_type = ?');
    params.push(options.actionType);
  }
  
  const actions = await db.all(
    `SELECT * FROM operator_actions 
     WHERE ${whereClauses.join(' AND ')}
     ORDER BY created_at ASC`,
    params
  );
  
  // Парсим content для каждого действия
  return actions.map(action => {
    try {
      if (action.content) {
        action.content = JSON.parse(action.content);
      }
    } catch (e) {
      // Оставляем как есть, если не удалось распарсить
    }
    return action;
  });
}

/**
 * Получает последние действия оператора
 * 
 * @param {number} [limit=10] - Максимальное количество записей
 * @param {Object} [filters] - Фильтры
 * @param {string} [filters.status] - Статус действия (completed, pending, cancelled, failed)
 * @param {string} [filters.accountId] - ID аккаунта
 * @param {string} [filters.actionType] - Тип действия
 * @returns {Promise<Array>} Массив последних действий
 */
async function getRecentOperatorActions(limit = 10, filters = {}) {
  try {
    let query = `
      SELECT * FROM operator_actions 
      WHERE 1=1
    `;
    const params = [];
    
    // Apply filters
    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    
    if (filters.accountId) {
      query += ' AND account_id = ?';
      params.push(filters.accountId);
    }
    
    if (filters.actionType) {
      query += ' AND action_type = ?';
      params.push(filters.actionType);
    }
    
    // Order and limit
    query += ' ORDER BY updated_at DESC, created_at DESC LIMIT ?';
    params.push(limit);
    
    const actions = await db.all(query, params);
    
    // Parse JSON fields
    return actions.map(action => {
      try {
        if (action.content) {
          action.content = JSON.parse(action.content);
        }
        if (action.result) {
          action.result = JSON.parse(action.result);
        }
      } catch (e) {
        // Оставляем как есть, если не удалось распарсить
      }
      return action;
    });
  } catch (error) {
    console.error('Error getting recent operator actions:', error);
    throw error;
  }
}

/**
 * Завершает действие оператора
 * 
 * @param {string} actionId - ID действия
 * @param {Object} [resultData] - Дополнительные данные результата
 * @returns {Promise<boolean>} Успешность операции
 */
async function completeOperatorAction(actionId, resultData = {}) {
  return updateOperatorAction(actionId, {
    status: 'completed',
    result: resultData
  });
}

/**
 * Отменяет действие оператора
 * 
 * @param {string} actionId - ID действия
 * @param {string} [reason] - Причина отмены
 * @returns {Promise<boolean>} Успешность операции
 */
async function cancelOperatorAction(actionId, reason = '') {
  return updateOperatorAction(actionId, {
    status: 'cancelled',
    result: { reason }
  });
}

/**
 * Помечает действие как невыполненное из-за ошибки
 * 
 * @param {string} actionId - ID действия
 * @param {string|Error} error - Ошибка или сообщение об ошибке
 * @returns {Promise<boolean>} Успешность операции
 */
async function failOperatorAction(actionId, error) {
  const errorMessage = error instanceof Error ? error.message : String(error);
  return updateOperatorAction(actionId, {
    status: 'failed',
    result: { error: errorMessage }
  });
}

/**
 * Удаляет устаревшие завершенные действия
 * 
 * @param {number} [daysToKeep=7] - Количество дней хранения завершенных действий
 * @returns {Promise<number>} Количество удаленных записей
 */
async function cleanupOldOperatorActions(daysToKeep = 7) {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
  
  const result = await db.run(
    `DELETE FROM operator_actions 
     WHERE status IN ('completed', 'cancelled', 'failed')
     AND completed_at < ?`,
    [cutoffDate.toISOString()]
  );
  
  return result.changes;
}

/**
 * Получает сообщение по внешнему ID
 * 
 * @param {string} conversationId - ID диалога
 * @param {string} externalMessageId - Внешний ID сообщения
 * @returns {Object|null} Объект сообщения или null, если не найден
 */
async function getMessageByExternalId(conversationId, externalMessageId) {
  return await db.get(
    `SELECT * FROM messages WHERE conversation_id = ? AND external_id = ?`,
    [conversationId, externalMessageId]
  );
}

/**
 * Извлекает индекс позиции из external_id сообщения
 * 
 * @param {string} externalId - Внешний идентификатор сообщения
 * @returns {number|null} Индекс позиции или null
 */
function extractPositionFromMessageId(externalId) {
  if (!externalId) return null;
  
  const match = externalId.match(/^msg_(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

/**
 * Получает сообщение по позиции в диалоге
 * 
 * @param {string} conversationId - ID диалога
 * @param {number} position - Позиция сообщения
 * @returns {Object|null} Объект сообщения или null, если не найден
 */
async function getMessageByPosition(conversationId, position) {
  return await db.get(
    `SELECT * FROM messages 
     WHERE conversation_id = ? 
     AND external_id = ?`,
    [conversationId, `msg_${position}`]
  );
}

/**
 * Обновляет дополнительную информацию о пользователе
 * 
 * @param {string} conversationId - ID диалога
 * @param {Object} details - Объект с деталями пользователя
 * @returns {boolean} Успешность операции
 */
async function updateUserDetails(conversationId, details) {
  try {
    // Проверка, что conversationId является строкой, а не объектом
    if (typeof conversationId === 'object' && conversationId !== null) {
      if (conversationId.id) {
        conversationId = conversationId.id; // Извлекаем ID из объекта
      } else {
        throw new Error('Invalid conversation ID: Expected string, received object without id property');
      }
    }
    
    // Создаем динамический запрос обновления на основе предоставленных деталей
    const updateFields = [];
    const values = [];
    
    if (details.age) {
      updateFields.push('user_age = ?');
      values.push(details.age.toString());
    }
    
    if (details.avatarUrl) {
      updateFields.push('avatar_url = ?');
      values.push(details.avatarUrl);
    }
    
    if (details.isOnline !== undefined) {
      updateFields.push('is_online = ?');
      values.push(details.isOnline ? 1 : 0);
    }
    
    if (details.lastSeen) {
      // Корректируем время на UTC+3
      const date = new Date(details.lastSeen);
      date.setHours(date.getHours() + 3);
      updateFields.push('last_seen = ?');
      values.push(date.toISOString());
    }
    
    if (updateFields.length === 0) {
      return false; // Нет данных для обновления
    }
    
    // Добавляем ID диалога в значения
    values.push(conversationId);
    
    // Выполняем запрос
    const result = await db.run(
      `UPDATE conversations SET ${updateFields.join(', ')} WHERE id = ?`,
      values
    );
    
    return result.changes > 0;
  } catch (error) {
    tools.log('error', 'Error updating user details', { error: error.message });
    return false;
  }
}

/**
 * Отмечает диалог как содержащий непрочитанные сообщения
 * 
 * @param {string} conversationId - ID диалога
 * @returns {boolean} Успешность операции
 */
async function markConversationAsUnread(conversationId) {
  const result = await db.run(
    `UPDATE conversations SET has_unread = 1 WHERE id = ?`,
    [conversationId]
  );
  return result.changes > 0;
}

/**
 * Обновляет время последней активности диалога
 * 
 * @param {string} conversationId - ID диалога
 * @returns {boolean} Успешность операции
 */
async function updateConversationLastActivity(conversationId) {
  const result = await db.run(
    `UPDATE conversations SET last_activity = CURRENT_TIMESTAMP WHERE id = ?`,
    [conversationId]
  );
  return result.changes > 0;
}

/**
 * Сохраняет сообщения из диалога в базу данных
 * 
 * @param {string} accountId - Идентификатор аккаунта
 * @param {string} externalUserId - Внешний идентификатор пользователя
 * @param {Array} messages - Массив сообщений для сохранения
 * @returns {boolean} Успешно ли сохранены сообщения
 */
/**
 * Сохраняет сообщения из диалога в базу данных с улучшенной идентификацией
 * 
 * @param {string} accountId - Идентификатор аккаунта
 * @param {Object} dialogData - Данные диалога (userInfo и messages)
 * @returns {boolean} Успешно ли сохранены сообщения
 */

// Функция добавления в database.js
/**
 * Обеспечивает наличие аккаунтов в базе данных
 */
async function ensureAccountsExist() {
    try {
      tools.log('info', 'Checking if accounts exist in database');
      
      // Проверка наличия мужских аккаунтов
      for (const maleId of config.ACCOUNTS.male) {
        const account = await db.get(`SELECT * FROM accounts WHERE id = ?`, [maleId]);
        
        if (!account) {
          tools.log('info', `Creating male account record for ${maleId}`);
          await db.run(
            `INSERT INTO accounts (id, name, type, status) VALUES (?, ?, ?, ?)`,
            [maleId, `Male Account ${maleId}`, 'male', 'active']
          );
        }
      }
      
      // Проверка наличия женских аккаунтов
      for (const femaleId of config.ACCOUNTS.female) {
        const account = await db.get(`SELECT * FROM accounts WHERE id = ?`, [femaleId]);
        
        if (!account) {
          tools.log('info', `Creating female account record for ${femaleId}`);
          await db.run(
            `INSERT INTO accounts (id, name, type, status) VALUES (?, ?, ?, ?)`,
            [femaleId, `Female Account ${femaleId}`, 'female', 'active']
          );
        }
      }
      
      tools.log('info', 'Account check completed');
    } catch (error) {
      tools.log('error', 'Error ensuring accounts exist', { error: error.message });
    }
  }

/**
 * Получает последние действия оператора
 * 
 * @param {number} [limit=10] - Максимальное количество записей
 * @param {Object} [filters] - Фильтры
 * @param {string} [filters.status] - Статус действия (completed, pending, cancelled, failed)
 * @param {string} [filters.accountId] - ID аккаунта
 * @param {string} [filters.actionType] - Тип действия
 * @returns {Promise<Array>} Массив последних действий
 */
async function getRecentOperatorActions(limit = 10, filters = {}) {
  try {
    let query = `
      SELECT * FROM operator_actions 
      WHERE 1=1
    `;
    const params = [];
    
    // Apply filters
    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    
    if (filters.accountId) {
      query += ' AND account_id = ?';
      params.push(filters.accountId);
    }
    
    if (filters.actionType) {
      query += ' AND action_type = ?';
      params.push(filters.actionType);
    }
    
    // Order and limit
    query += ' ORDER BY updated_at DESC, created_at DESC LIMIT ?';
    params.push(limit);
    
    const actions = await db.all(query, params);
    
    // Parse JSON fields
    return actions.map(action => ({
      ...action,
      content: action.content ? JSON.parse(action.content) : null,
      result: action.result ? JSON.parse(action.result) : null
    }));
  } catch (error) {
    console.error('Error getting recent operator actions:', error);
    throw error;
  }
}

/**
 * Получает запрос на матч по ID женского диалога
 * 
 * @param {string} femaleConversationId - ID женского диалога
 * @returns {Object|null} Объект запроса или null
 */
async function getMatchRequestByFemaleConversationId(femaleConversationId) {
  return await db.get(
    `SELECT * FROM match_requests WHERE female_conversation_id = ? AND skip = false`,
    [femaleConversationId]
  );
}


async function storeMessages(accountId, dialogData) {
    try {
      tools.log('info', 'Storing dialog messages in database');
      
      if (!dialogData || !dialogData.userInfo || !dialogData.messages || dialogData.messages.length === 0) {
        tools.log('warn', 'No valid dialog data to store');
        return false;
      }
      
      const { userInfo, messages } = dialogData;
      
      // Check if we have a valid user ID from URL
      let externalUserId = userInfo.userId;
      if (!externalUserId || externalUserId === 'messages' || externalUserId === 'undefined') {
        // Fallback to generated ID based on username if no valid ID from URL
        externalUserId = 'user_' + encodeURIComponent(userInfo.userName);
        tools.log('warn', `Invalid user ID from URL, using generated ID: ${externalUserId}`);
      }
      
      const userName = userInfo.userName;
      
      tools.log('info', `Using external user ID: ${externalUserId} for user ${userName}`);
      
      // Get or create conversation record
      const conversationId = await ensureConversation(accountId, externalUserId, userName);
      
      if (!conversationId) {
        tools.log('error', 'Failed to create or get conversation record');
        return false;
      }
      
      // Update user details if available
      if (userInfo.userAge || userInfo.avatarSrc || userInfo.isOnline !== undefined) {
        await updateUserDetails(conversationId, {
          age: userInfo.userAge,
          avatarUrl: userInfo.avatarSrc,
          isOnline: userInfo.isOnline || false,
          lastSeen: new Date().toISOString()
        });
      }
      
      // Get existing messages for this conversation
      const existingMessages = await getMessagesForConversation(conversationId);
      
      // Create a set of existing message indices for quick lookup
      const existingIndices = new Set();
      for (const msg of existingMessages) {
        if (msg.external_id && msg.external_id.startsWith('msg_')) {
          const match = msg.external_id.match(/msg_(\d+)/);
          if (match && match[1]) {
            existingIndices.add(parseInt(match[1]));
          }
        }
      }
      
      // Counters for stats
      let savedCount = 0;
      let skippedCount = 0;
      
      // Process each message
      for (const message of messages) {
        try {
          // Extract index from message ID
          let messageIndex = -1;
          if (message.messageId && message.messageId.startsWith('msg_')) {
            const match = message.messageId.match(/msg_(\d+)/);
            if (match && match[1]) {
              messageIndex = parseInt(match[1]);
            }
          } else if (message.index !== undefined) {
            messageIndex = message.index;
          }
          
          // Skip if message with this index already exists
          if (messageIndex !== -1 && existingIndices.has(messageIndex)) {
            skippedCount++;
            continue;
          }
          
          // Standardize message ID
          const externalId = messageIndex !== -1 ? `msg_${messageIndex}` : null;
          
          // Save new message
          await saveMessage(
            conversationId, 
            message.text, 
            message.isIncoming, 
            message.timestamp || new Date().toISOString(),
            externalId
          );
          
          savedCount++;
          
          // Add to existing indices set
          if (messageIndex !== -1) {
            existingIndices.add(messageIndex);
          }
        } catch (error) {
          // Ignore unique constraint errors, log others
          if (!error.message.includes('UNIQUE constraint failed')) {
            tools.log('error', `Error saving message: ${error.message}`);
          } else {
            skippedCount++;
          }
        }
      }
      
      // Update unread flag if there are incoming messages
      const hasUnread = messages.some(msg => msg.isIncoming);
      if (hasUnread) {
        await markConversationAsUnread(conversationId);
      }
      
      // Update last activity timestamp
      await updateConversationLastActivity(conversationId);
      
      tools.log('info', `Successfully stored ${savedCount} new messages, skipped ${skippedCount} existing for dialog with ${userName} (external ID: ${externalUserId})`);
      return true;
    } catch (error) {
      tools.log('error', 'Error storing dialog messages', { error: error.message });
      return false;
    }
  }




module.exports = {
  initDatabase,
  createSchema,
  saveMessage,
  getUnprocessedMessages,
  markMessageAsProcessed,
  ensureConversation,
  getConversation,
  pairConversations,
  getPairedConversation,
  getPendingMatchRequests,
  createMatchRequest,
  updateMatchRequest,
  getAvailableMaleAccount,
  getDialogsWithPendingMessages,
  getMessagesForConversation,
  createOperatorAction,
  checkOperatorActionStatus,
  getPendingOperatorActions,
  getRecentOperatorActions,
  completeOperatorAction,
  cancelOperatorAction,
  getMessageByExternalId,
  updateUserDetails,
  markConversationAsUnread,
  getConversationByExternalUserId,
  getMatchRequestByFemaleConversationId,
  updateConversationLastActivity,
  storeMessages,
  ensureAccountsExist
};
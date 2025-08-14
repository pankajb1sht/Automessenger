// message_processor.js
// Модуль для обработки сообщений и генерации ответов с использованием AI

const { GoogleGenerativeAI } = require('@google/generative-ai');
const tools = require('./tools');
const config = require('./config');

// API ключ и модель Gemini из config.js
// Инициализация API Gemini
const genAI = new GoogleGenerativeAI(config.MESSAGE_PROCESSING.aiSettings.apiKey);

// Кэш для хранения контекста диалогов
const dialogContexts = new Map();

// Максимальное количество сообщений в истории диалога
const MAX_HISTORY_MESSAGES = 10;

// Промпт для обработки сообщений
const MESSAGE_PROCESSING_PROMPT = `
Ты должен обработать сообщение пользователя с сайта знакомств, следуя этим правилам:

1. Если сообщение на румынском или другом языке (не русский/украинский), переведи его на русский.

2. Если в сообщении упоминается имя "ORIGINAL_NAME", замени его на "TARGET_NAME".

3. Контактные данные обрабатывай следующим образом:

4. Если в сообщении есть конкретные никнеймы (например, @username) или номера телефонов, удали их

НЕ ЗАМЕНЯЙ общие слова "телеграм", "инстаграм", "вайбер", "ватсап" и т.д., когда они используются просто как слова без реальных идентификаторов

Замени только если это конкретный идентификатор аккаунта или номер.

5.Сохрани исходный смысл и тон сообщения! Не меняй содержание, кроме указанных выше случаев.

Если сообщение не содерждит ни один из критериев выше, то не обрабатывай сообщение верни как оно есть 1 в 1.

Верни только обработанный текст, без пояснений.
`;

/**
 * Базовая функция обработки сообщения без ИИ
 * 
 * @param {string} message - Исходное сообщение
 * @param {Object} options - Дополнительные параметры
 * @returns {string} Обработанное сообщение
 */
function basicProcessMessage(message, options = {}) {
  try {
    tools.log('info', `Используем базовую обработку для сообщения`);
    
    // Если сообщение пустое, возвращаем его как есть
    if (!message || message.trim() === '') {
      return message;
    }
    
    // Базовая замена имени
    if (options.originalName && options.targetName && 
        options.originalName !== options.targetName) {
      const nameRegex = new RegExp(`\\b${options.originalName}\\b`, 'gi');
      message = message.replace(nameRegex, options.targetName);
    }
    
    // Базовое удаление контактных данных
    // Телефоны (международный формат)
    message = message.replace(/\+\d{9,15}/g, '[контакт удален]');
    // Телефоны (без плюса)
    message = message.replace(/\b\d{9,15}\b/g, (match) => {
      if (match.length >= 9 && match.length <= 15) return '[контакт удален]';
      return match;
    });
    // Юзернеймы соцсетей
    message = message.replace(/@[\w\d_]+/g, '[контакт удален]');
    // Ссылки
    message = message.replace(/https?:\/\/\S+/g, '[ссылка удалена]');
    message = message.replace(/(?:t\.me|instagram\.com|tg\.me|facebook\.com|vk\.com)\/[\w\d_]+/g, '[контакт удален]');
    
    return message;
  } catch (error) {
    tools.log('error', `Ошибка в базовой обработке сообщения: ${error.message}`);
    return message;
  }
}

/**
 * Обрабатывает сообщение перед отправкой
 * 
 * @param {string} message - Исходное сообщение
 * @param {Object} options - Дополнительные параметры
 * @param {string} options.originalName - Имя в оригинальном диалоге (для замены)
 * @param {string} options.targetName - Имя в целевом диалоге (на которое заменяем)
 * @param {string} options.direction - Направление сообщения (female_to_male/male_to_female)
 * @returns {Promise<string>} Обработанное сообщение
 */
async function processMessage(message, options = {}) {
  try {
    // Загружаем конфигурацию
    const config = require('./config');
    
    // Если сообщение пустое, возвращаем его как есть
    if (!message || message.trim() === '') {
      return message;
    }
    
    tools.log('info', `Начинаю обработку сообщения: "${message.substring(0, 50)}${message.length > 50 ? '...' : ''}"`);
    
    // Проверяем настройки ИИ-обработки
    const useAI = config.MESSAGE_PROCESSING && config.MESSAGE_PROCESSING.useAI !== false;
    const direction = options.direction || 'unknown';
    
    // Проверяем, нужно ли обрабатывать сообщение в этом направлении
    if (config.MESSAGE_PROCESSING && config.MESSAGE_PROCESSING.directions) {
      const dirSettings = config.MESSAGE_PROCESSING.directions;
      if ((direction === 'female_to_male' && dirSettings.female_to_male === false) ||
          (direction === 'male_to_female' && dirSettings.male_to_female === false)) {
        // Для этого направления обработка отключена
        tools.log('info', `Обработка сообщений для направления ${direction} отключена`);
        return message;
      }
    }
    
    // Базовая замена имени без AI (для скорости и надежности)
    if (options.originalName && options.targetName && 
        options.originalName !== options.targetName) {
      const nameRegex = new RegExp(`\\b${options.originalName}\\b`, 'gi');
      message = message.replace(nameRegex, options.targetName);
      
      // Если в сообщении было только имя (приветствие), то можно вернуть без использования AI
      if (message.trim().toLowerCase() === options.targetName.toLowerCase() + ',') {
        return message;
      }
      if (message.trim().toLowerCase() === options.targetName.toLowerCase() + '!') {
        return message;
      }
      if (message.trim().toLowerCase() === options.targetName.toLowerCase()) {
        return message;
      }
    }
    
    // Если ИИ отключен, используем базовую обработку
    if (!useAI) {
      tools.log('info', `ИИ-обработка отключена, используем базовую обработку`);
      return basicProcessMessage(message, options);
    }
    
    // Получаем настройки ИИ из конфигурации или используем значения по умолчанию
    const aiSettings = config.MESSAGE_PROCESSING && config.MESSAGE_PROCESSING.aiSettings || {};
    const modelName = aiSettings.model;
    const temperature = aiSettings.temperature !== undefined ? aiSettings.temperature : 0.0;
    const maxTokens = aiSettings.maxTokens || 1024;
    
    tools.log('info', `Используем модель ${modelName} для обработки сообщения`);
    
    // Формируем промпт с конкретными именами для замены
    let customPrompt = MESSAGE_PROCESSING_PROMPT
      .replace('ORIGINAL_NAME', options.originalName || '[любое другое имя]')
      .replace('TARGET_NAME', options.targetName || '[имя аккаунта]');
    
    // Добавляем к промпту информацию о направлении
    if (direction === 'female_to_male') {
      customPrompt += "\n\nЭто сообщение от женщины к мужчине.";
    } else if (direction === 'male_to_female') {
      customPrompt += "\n\nЭто сообщение от мужчины к женщине.";
    }
    
    // Инициализация модели
    const model = genAI.getGenerativeModel({ model: modelName });
    
    // Генерация ответа
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: customPrompt + "\n\nСообщение: " + message }] }],
      safetySettings: [
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
      ],
      generationConfig: {
        temperature: temperature,
        maxOutputTokens: maxTokens
      }
    });
    
    // Извлекаем обработанный текст
    const processedText = result.response.text().trim();
    
    // Если модель вернула пустой результат, используем базовую обработку
    if (!processedText) {
      tools.log('warn', `AI вернул пустой результат, используем базовую обработку`);
      return basicProcessMessage(message, options);
    }
    
    // Логирование изменений, если текст изменился
    if (processedText !== message) {
      tools.log('info', `Сообщение изменено AI: "${message.substring(0, 30)}${message.length > 30 ? '...' : ''}" → "${processedText.substring(0, 30)}${processedText.length > 30 ? '...' : ''}"`);
    } else {
      tools.log('info', `Сообщение не требует изменений по мнению AI`);
    }
    
    return processedText;
  } catch (error) {
    tools.log('error', `Ошибка при обработке сообщения с AI: ${error.message}`);
    
    // В случае ошибки используем базовую обработку вместо возврата исходного сообщения
    return basicProcessMessage(message, options);
  }
}

/**
 * Генерирует ответ на основе истории сообщений
 * 
 * @param {string} accountId - ID аккаунта
 * @param {Array} messages - Массив сообщений в формате {content: string, isIncoming: boolean, timestamp: number}
 * @param {string} accountType - Тип аккаунта (male/female)
 * @returns {Promise<Object>} Объект с полем text, содержащим сгенерированный ответ
 */
async function generateResponse(accountId, messages, accountType) {
  try {
    tools.log('info', `Генерация ответа для аккаунта ${accountId} (${accountType})`);
    
    // Получаем или инициализируем контекст диалога
    if (!dialogContexts.has(accountId)) {
      dialogContexts.set(accountId, {
        history: [],
        lastUpdated: Date.now()
      });
    }
    
    const dialogContext = dialogContexts.get(accountId);
    
    // Обновляем историю диалога
    dialogContext.history = [
      ...dialogContext.history,
      ...messages
    ].slice(-MAX_HISTORY_MESSAGES);
    dialogContext.lastUpdated = Date.now();
    
    // Формируем контекст для промпта
    const conversationContext = dialogContext.history
      .map(msg => `${msg.isIncoming ? 'Them' : 'You'}: ${msg.content}`)
      .join('\n');
    
    // Получаем настройки ИИ из конфигурации
    const aiSettings = config.MESSAGE_PROCESSING?.aiSettings || {};
    const modelName = aiSettings.model;
    const temperature = aiSettings.temperature ?? 0.7;
    const maxTokens = aiSettings.maxTokens || 1024;
    
    // Создаем промпт для генерации ответа
    const prompt = `You are having a conversation on a dating site. Your role is ${
      accountType === 'female' ? 'a woman' : 'a man'
    }. Here's the recent conversation (most recent messages last):\n\n${
      conversationContext
    }\n\nGenerate a friendly, engaging response that continues the conversation naturally. Keep it casual and appropriate for a dating context.`;
    
    tools.log('debug', `Генерация ответа с промптом: ${prompt.substring(0, 100)}...`);
    
    try {
      // Try direct generation first
      const model = genAI.getGenerativeModel({ 
        model: modelName,
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 500,
          topP: 0.9,
          topK: 40
        }
      });

      // Try direct generation first
      const generationResult = await model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [{
              text: `You are a ${accountType === 'female' ? 'woman' : 'man'} on a dating site. ` +
                    `Here's the conversation:\n\n${conversationContext}\n\n` +
                    `Generate a friendly, natural response that continues the conversation. ` +
                    `Keep it casual and engaging.`
            }]
          }
        ]
      });

      let responseText = '';
      
      // Try to get the response text
      try {
        const response = await generationResult.response;
        responseText = generationResult.response.candidates[0].content.parts[0].text.trim();
      } catch (e) {
        tools.log('warn', 'Error getting text from response, trying alternative method', { error: e.message });
        // Fallback to stringifying the response
        responseText = JSON.stringify(generationResult).substring(0, 200);
      }

      // If we still don't have a response, try the chat API
      if (!responseText) {
        tools.log('debug', 'Trying chat API as fallback');
        const chat = model.startChat({
          history: [
            {
              role: 'user',
              parts: [{ 
                text: `You are ${accountType === 'female' ? 'a woman' : 'a man'} ` +
                      'having a friendly conversation on a dating site. ' +
                      'Keep responses natural and engaging.'
              }],
            },
            {
              role: 'model',
              parts: [{ 
                text: 'I understand. I will respond naturally and appropriately for the context.'
              }],
            },
          ],
        });
        
        const chatResult = await chat.sendMessage(prompt);
        responseText = chatResult.response.text().trim();
      }

      // If we still don't have a response, generate a fallback
      if (!responseText) {
        tools.log('warn', 'Generated empty response, using fallback');
        responseText = generateFallbackResponse(conversationContext, accountType);
      }
      
      tools.log('info', `Generated response: ${responseText.substring(0, 50)}${responseText.length > 50 ? '...' : ''}`);
      
      return {
        text: responseText,
        context: {
          history: dialogContext.history
        },
        isFallback: !responseText
      };
      
    } catch (apiError) {
      tools.log('error', `Gemini API error: ${apiError.message}`, { 
        stack: apiError.stack,
        response: apiError.response?.status
      });
      
      // Generate a fallback response
      const fallbackResponse = generateFallbackResponse(conversationContext, accountType);
      
      return {
        text: fallbackResponse,
        context: {
          history: dialogContext.history
        },
        isFallback: true,
        error: apiError.message
      };
    }
  } catch (error) {
    tools.log('error', `Ошибка при генерации ответа: ${error.message}`);
    
    // Возвращаем запасной вариант в случае ошибки
    return {
      text: 'Привет! Как твои дела?',
      error: error.message
    };
  }
}

/**
 * Generates a fallback response when AI generation fails
 * 
 * @param {string} conversationContext - The conversation history
 * @param {string} accountType - Type of account (male/female)
 * @returns {string} A fallback response
 */
function generateFallbackResponse(conversationContext, accountType) {
  const lastMessage = conversationContext.split('\n').pop() || '';
  const isQuestion = lastMessage.trim().endsWith('?');
  
  const responses = [
    "That's an interesting point! What made you think of that?",
    "I'd love to hear more about your thoughts on this.",
    "Thanks for sharing! What else is on your mind?",
    "I appreciate your message. How's your day going?",
    "That's a great question! Let me think about it..."
  ];
  
  // If the last message was a question, add some question-specific responses
  if (isQuestion) {
    responses.push(
      "I'm not entirely sure, what do you think?",
      "That's a really good question. I'd love to hear your perspective first.",
      "Hmm, I haven't thought about it that way before. What's your take?"
    );
  }
  
  // Add some gender-specific responses
  if (accountType === 'female') {
    responses.push(
      "I've been enjoying getting to know you! 😊",
      "That's so interesting! Tell me more about yourself.",
      "I'd love to continue our conversation. What are you passionate about?"
    );
  } else {
    responses.push(
      "I've been enjoying our chat! What's new with you?",
      "That's really interesting. I'd love to hear more about your experiences.",
      "I appreciate you sharing that. What else would you like to talk about?"
    );
  }
  
  // Return a random response
  return responses[Math.floor(Math.random() * responses.length)];
}

// Очистка старых контекстов
setInterval(() => {
  const now = Date.now();
  const timeout = 30 * 60 * 1000; // 30 минут
  
  for (const [accountId, context] of dialogContexts.entries()) {
    if (now - context.lastUpdated > timeout) {
      dialogContexts.delete(accountId);
      // tools.log('debug', `Удален устаревший контекст для аккаунта ${accountId}`);
    }
  }
}, 5 * 60 * 1000); // Проверяем каждые 5 минут

module.exports = {
  processMessage,
  basicProcessMessage,
  generateResponse
};
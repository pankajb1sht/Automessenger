/**
 * Enhanced Database Module
 * 
 * This module provides a unified interface for database operations,
 * supporting both SQLite and MySQL via Knex.js query builder.
 * It maintains backward compatibility with the existing database.js API.
 */

const knex = require('knex');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const config = require('./config');
const tools = require('./tools');

// Initialize Knex instance
let db = null;
let knexInstance = null;

/**
 * Initializes the database connection using Knex
 * @returns {Promise<Object>} Initialized Knex instance
 */
async function initKnex() {
  if (knexInstance) return knexInstance;
  
  try {
    // Create a Knex instance based on configuration
    knexInstance = knex(config.DB_CONFIG);
    
    // Test the connection
    await knexInstance.raw('SELECT 1');
    
    // Run migrations if needed
    if (config.DB_CONFIG.migrations && config.DB_CONFIG.migrations.runMigrations !== false) {
      await knexInstance.migrate.latest({
        directory: path.join(__dirname, 'migrations')
      });
    }
    
    return knexInstance;
  } catch (error) {
    console.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Initializes the database connection
 * @returns {Promise<Object>} Database instance
 */
async function initDatabase() {
  if (db) return db;
  
  try {
    // Initialize Knex
    await initKnex();
    
    // For backward compatibility, create a proxy object that mimics the old db interface
    db = new Proxy({}, {
      get(target, prop) {
        // If the method exists in this module, return it
        if (typeof module.exports[prop] === 'function') {
          return module.exports[prop].bind(module.exports);
        }
        // Otherwise, delegate to Knex
        return knexInstance(prop);
      }
    });
    
    // Ensure accounts exist
    await ensureAccountsExist();
    
    return db;
  } catch (error) {
    console.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Ensures that all configured accounts exist in the database
 */
async function ensureAccountsExist() {
  try {
    // Create accounts table if it doesn't exist
    await knexInstance.schema.hasTable('accounts').then(async (exists) => {
      if (!exists) {
        await knexInstance.schema.createTable('accounts', (table) => {
          table.string('id', 50).primary();
          table.enum('type', ['male', 'female']).notNullable();
          table.string('username', 100).notNullable();
          table.string('password', 255).notNullable();
          table.boolean('is_active').defaultTo(true);
          table.json('metadata').defaultTo('{}');
          table.timestamp('last_active_at').defaultTo(knexInstance.fn.now());
          table.timestamps(true, true);
        });
      }
    });

    // Insert accounts from config
    const accounts = [];
    
    // Add female accounts
    for (const username of config.ACCOUNTS.female || []) {
      accounts.push({
        id: `female_${username}`,
        type: 'female',
        username,
        password: process.env[`${username.toUpperCase()}_PASSWORD`] || '',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
    
    // Add male accounts
    for (const username of config.ACCOUNTS.male || []) {
      accounts.push({
        id: `male_${username}`,
        type: 'male',
        username,
        password: process.env[`${username.toUpperCase()}_PASSWORD`] || '',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
    
    // Insert or update accounts
    for (const account of accounts) {
      const exists = await knexInstance('accounts').where('id', account.id).first();
      if (exists) {
        await knexInstance('accounts')
          .where('id', account.id)
          .update({
            username: account.username,
            is_active: account.is_active,
            updated_at: new Date().toISOString()
          });
      } else {
        await knexInstance('accounts').insert(account);
      }
    }
    
    return true;
  } catch (error) {
    console.error('Error ensuring accounts exist:', error);
    throw error;
  }
}

/**
 * Creates a new operator action
 * @param {Object} action - Action details
 * @returns {Promise<string>} Action ID
 */
async function createOperatorAction(action) {
  try {
    const actionId = action.id || uuidv4();
    const now = new Date().toISOString();
    
    await knexInstance('operator_actions').insert({
      id: actionId,
      account_id: action.account_id,
      browser_id: action.browser_id || null,
      action_type: action.action_type,
      status: action.status || 'pending',
      instructions: action.instructions,
      content: action.content ? JSON.stringify(action.content) : null,
      result: null,
      error: null,
      created_at: now,
      updated_at: now
    });
    
    return actionId;
  } catch (error) {
    console.error('Error creating operator action:', error);
    throw error;
  }
}

/**
 * Gets an operator action by ID
 * @param {string} actionId - Action ID
 * @returns {Promise<Object|null>} Action object or null if not found
 */
async function getOperatorAction(actionId) {
  try {
    const action = await knexInstance('operator_actions')
      .where('id', actionId)
      .first();
    
    if (!action) return null;
    
    // Parse JSON fields
    if (action.content) {
      try {
        action.content = JSON.parse(action.content);
      } catch (e) {
        console.error('Error parsing action content:', e);
      }
    }
    
    if (action.result) {
      try {
        action.result = JSON.parse(action.result);
      } catch (e) {
        console.error('Error parsing action result:', e);
      }
    }
    
    return action;
  } catch (error) {
    console.error('Error getting operator action:', error);
    throw error;
  }
}

/**
 * Updates an operator action
 * @param {string} actionId - Action ID
 * @param {Object} updates - Fields to update
 * @returns {Promise<boolean>} Success status
 */
async function updateOperatorAction(actionId, updates) {
  try {
    const updateData = { ...updates, updated_at: new Date().toISOString() };
    
    // Stringify JSON fields
    if (updateData.content && typeof updateData.content === 'object') {
      updateData.content = JSON.stringify(updateData.content);
    }
    
    if (updateData.result && typeof updateData.result === 'object') {
      updateData.result = JSON.stringify(updateData.result);
    }
    
    const result = await knexInstance('operator_actions')
      .where('id', actionId)
      .update(updateData);
    
    return result > 0;
  } catch (error) {
    console.error('Error updating operator action:', error);
    throw error;
  }
}

/**
 * Gets pending operator actions
 * @param {Object} options - Filter options
 * @returns {Promise<Array>} Array of pending actions
 */
async function getPendingOperatorActions(options = {}) {
  try {
    let query = knexInstance('operator_actions')
      .where('status', 'pending')
      .orderBy('created_at', 'asc');
    
    if (options.accountId) {
      query = query.where('account_id', options.accountId);
    }
    
    if (options.browserId) {
      query = query.where('browser_id', options.browserId);
    }
    
    if (options.actionType) {
      query = query.where('action_type', options.actionType);
    }
    
    const actions = await query;
    
    // Parse JSON fields
    return actions.map(action => {
      if (action.content) {
        try {
          action.content = JSON.parse(action.content);
        } catch (e) {
          console.error('Error parsing action content:', e);
        }
      }
      return action;
    });
  } catch (error) {
    console.error('Error getting pending operator actions:', error);
    throw error;
  }
}

/**
 * Completes an operator action
 * @param {string} actionId - Action ID
 * @param {Object} resultData - Result data
 * @returns {Promise<boolean>} Success status
 */
async function completeOperatorAction(actionId, resultData = {}) {
  try {
    const result = await knexInstance('operator_actions')
      .where('id', actionId)
      .update({
        status: 'completed',
        result: JSON.stringify(resultData),
        updated_at: new Date().toISOString()
      });
    
    return result > 0;
  } catch (error) {
    console.error('Error completing operator action:', error);
    throw error;
  }
}

/**
 * Cancels an operator action
 * @param {string} actionId - Action ID
 * @param {string} reason - Reason for cancellation
 * @returns {Promise<boolean>} Success status
 */
async function cancelOperatorAction(actionId, reason = '') {
  try {
    const result = await knexInstance('operator_actions')
      .where('id', actionId)
      .update({
        status: 'cancelled',
        error: reason || 'Action cancelled by operator',
        updated_at: new Date().toISOString()
      });
    
    return result > 0;
  } catch (error) {
    console.error('Error cancelling operator action:', error);
    throw error;
  }
}

/**
 * Fails an operator action
 * @param {string} actionId - Action ID
 * @param {string|Error} error - Error message or object
 * @returns {Promise<boolean>} Success status
 */
async function failOperatorAction(actionId, error) {
  try {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    const result = await knexInstance('operator_actions')
      .where('id', actionId)
      .update({
        status: 'failed',
        error: errorMessage,
        updated_at: new Date().toISOString()
      });
    
    return result > 0;
  } catch (err) {
    console.error('Error failing operator action:', err);
    throw err;
  }
}

// Export all functions
module.exports = {
  // Core functions
  initDatabase,
  initKnex,
  
  // Operator action functions
  createOperatorAction,
  getOperatorAction,
  updateOperatorAction,
  getPendingOperatorActions,
  completeOperatorAction,
  cancelOperatorAction,
  failOperatorAction,
  
  // For backward compatibility
  ensureAccountsExist,
  
  // Add other functions from the original database.js as needed
  // ...
};

// Auto-initialize if this is the main module
if (require.main === module) {
  (async () => {
    try {
      await initDatabase();
      console.log('Database initialized successfully');
      process.exit(0);
    } catch (error) {
      console.error('Failed to initialize database:', error);
      process.exit(1);
    }
  })();
}

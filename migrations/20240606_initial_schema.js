const fs = require('fs');
const path = require('path');

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function(knex) {
  // Create operator_actions table
  await knex.schema.createTable('operator_actions', (table) => {
    table.increments('id').primary();
    table.string('account_id', 50).notNullable();
    table.string('action_type', 50).notNullable();
    table.string('status', 20).notNullable().defaultTo('pending'); // pending, in_progress, completed, cancelled, failed
    table.text('instructions').notNullable();
    table.json('content').defaultTo(null);
    table.json('result').defaultTo(null);
    table.text('error').defaultTo(null);
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['status', 'created_at']);
    table.index(['account_id', 'status']);
  });

  // Create accounts table
  await knex.schema.createTable('accounts', (table) => {
    table.string('id', 50).primary();
    table.enum('type', ['male', 'female']).notNullable();
    table.string('username', 100).notNullable();
    table.string('password', 255).notNullable();
    table.boolean('is_active').defaultTo(true);
    table.json('metadata').defaultTo('{}');
    table.timestamp('last_active_at').defaultTo(knex.fn.now());
    table.timestamps(true, true);
  });

  // Create dialogs table
  await knex.schema.createTable('dialogs', (table) => {
    table.string('id', 100).primary();
    table.string('account_id', 50).notNullable();
    table.string('user_id', 100).notNullable();
    table.string('user_name', 100).notNullable();
    table.text('user_photo').defaultTo(null);
    table.text('last_message').defaultTo(null);
    table.timestamp('last_message_at').defaultTo(knex.fn.now());
    table.boolean('is_read').defaultTo(false);
    table.boolean('is_archived').defaultTo(false);
    table.json('metadata').defaultTo('{}');
    table.timestamps(true, true);
    
    // Foreign key
    table.foreign('account_id').references('id').inTable('accounts').onDelete('CASCADE');
    
    // Indexes
    table.index(['account_id', 'last_message_at']);
    table.unique(['account_id', 'user_id']);
  });

  // Create messages table
  await knex.schema.createTable('messages', (table) => {
    table.string('id', 100).primary();
    table.string('dialog_id', 100).notNullable();
    table.string('sender_id', 100).notNullable();
    table.boolean('is_outgoing').defaultTo(false);
    table.text('content').notNullable();
    table.json('original_content').defaultTo(null);
    table.boolean('is_processed').defaultTo(false);
    table.boolean('is_forwarded').defaultTo(false);
    table.timestamp('sent_at').defaultTo(knex.fn.now());
    table.timestamps(true, true);
    
    // Foreign key
    table.foreign('dialog_id').references('id').inTable('dialogs').onDelete('CASCADE');
    
    // Indexes
    table.index(['dialog_id', 'sent_at']);
    table.index(['is_processed', 'is_forwarded']);
  });

  // Create matches table
  await knex.schema.createTable('matches', (table) => {
    table.increments('id').primary();
    table.string('account_id', 50).notNullable();
    table.string('user_id', 100).notNullable();
    table.string('user_name', 100).notNullable();
    table.string('dialog_id', 100).defaultTo(null);
    table.boolean('is_matched').defaultTo(false);
    table.boolean('is_contacted').defaultTo(false);
    table.json('metadata').defaultTo('{}');
    table.timestamps(true, true);
    
    // Foreign key
    table.foreign('account_id').references('id').inTable('accounts').onDelete('CASCADE');
    
    // Indexes
    table.index(['account_id', 'is_matched', 'is_contacted']);
    table.unique(['account_id', 'user_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function(knex) {
  // Drop tables in reverse order of creation
  await knex.schema.dropTableIfExists('matches');
  await knex.schema.dropTableIfExists('messages');
  await knex.schema.dropTableIfExists('dialogs');
  await knex.schema.dropTableIfExists('accounts');
  await knex.schema.dropTableIfExists('operator_actions');
};

// This is needed to make the migration work with both CommonJS and ES modules
if (require.main === module) {
  const config = require('../config').DB_CONFIG;
  const knex = require('knex')(config);
  
  // Run migrations
  knex.migrate.latest()
    .then(() => {
      console.log('Migrations completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Error running migrations:', error);
      process.exit(1);
    });
}

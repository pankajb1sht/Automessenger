/**
 * Initial database schema migration
 * Creates all required tables for the application
 */

exports.up = async function(knex) {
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
    
    // Indexes
    table.index(['type', 'is_active']);
    table.unique(['username']);
  });

  // Create dialogs table
  await knex.schema.createTable('dialogs', (table) => {
    table.string('id', 100).primary();
    table.string('account_id', 50).notNullable();
    table.string('user_id', 100).notNullable();
    table.string('user_name', 100).notNullable();
    table.text('user_photo').nullable();
    table.text('last_message').nullable();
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
    table.string('external_id', 255).nullable();
    table.string('sender_id', 100).notNullable();
    table.boolean('is_outgoing').defaultTo(false);
    table.text('content').notNullable();
    table.json('original_content').nullable();
    table.boolean('is_processed').defaultTo(false);
    table.boolean('is_forwarded').defaultTo(false);
    table.integer('position').nullable();
    table.timestamp('sent_at').defaultTo(knex.fn.now());
    table.timestamps(true, true);
    
    // Foreign key
    table.foreign('dialog_id').references('id').inTable('dialogs').onDelete('CASCADE');
    
    // Indexes
    table.index(['dialog_id', 'sent_at']);
    table.index(['is_processed', 'is_forwarded']);
    table.index(['external_id']);
    table.index(['position']);
  });

  // Create matches table
  await knex.schema.createTable('matches', (table) => {
    table.increments('id').primary();
    table.string('account_id', 50).notNullable();
    table.string('user_id', 100).notNullable();
    table.string('user_name', 100).notNullable();
    table.string('dialog_id', 100).nullable();
    table.boolean('is_matched').defaultTo(false);
    table.boolean('is_contacted').defaultTo(false);
    table.json('metadata').defaultTo('{}');
    table.timestamps(true, true);
    
    // Foreign key
    table.foreign('account_id').references('id').inTable('accounts').onDelete('CASCADE');
    table.foreign('dialog_id').references('id').inTable('dialogs').onDelete('SET NULL');
    
    // Indexes
    table.index(['account_id', 'is_matched', 'is_contacted']);
    table.unique(['account_id', 'user_id']);
  });

  // Create match_requests table
  await knex.schema.createTable('match_requests', (table) => {
    table.string('id', 36).primary();
    table.string('female_dialog_id', 100).notNullable();
    table.string('male_account_id', 50).nullable();
    table.string('male_dialog_id', 100).nullable();
    table.string('status', 20).defaultTo('pending'); // pending, completed, failed
    table.text('error').nullable();
    table.timestamps(true, true);
    
    // Foreign keys
    table.foreign('female_dialog_id').references('id').inTable('dialogs').onDelete('CASCADE');
    table.foreign('male_account_id').references('id').inTable('accounts').onDelete('SET NULL');
    table.foreign('male_dialog_id').references('id').inTable('dialogs').onDelete('SET NULL');
    
    // Indexes
    table.index(['status', 'created_at']);
    table.index(['female_dialog_id']);
    table.index(['male_account_id']);
  });
  
  console.log('Created initial database schema');
};

exports.down = async function(knex) {
  // Drop tables in reverse order of creation
  await knex.schema.dropTableIfExists('match_requests');
  await knex.schema.dropTableIfExists('messages');
  await knex.schema.dropTableIfExists('matches');
  await knex.schema.dropTableIfExists('dialogs');
  await knex.schema.dropTableIfExists('accounts');
  
  console.log('Dropped all tables');
};

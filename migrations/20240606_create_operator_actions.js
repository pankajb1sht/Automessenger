/**
 * Migration to create the operator_actions table
 */

exports.up = async function(knex) {
  // Create operator_actions table
  await knex.schema.createTable('operator_actions', (table) => {
    table.string('id', 36).primary();
    table.string('account_id', 50).notNullable();
    table.string('browser_id', 50).nullable();
    table.string('action_type', 50).notNullable();
    table.string('status', 20).notNullable().defaultTo('pending');
    table.text('instructions').notNullable();
    table.json('content').nullable();
    table.json('result').nullable();
    table.text('error').nullable();
    table.timestamp('created_at').defaultTo(knex.fn.now());
    table.timestamp('updated_at').defaultTo(knex.fn.now());
    
    // Indexes
    table.index(['status', 'created_at']);
    table.index(['account_id', 'status']);
    table.index(['browser_id', 'status']);
  });
  
  console.log('Created operator_actions table');
};

exports.down = async function(knex) {
  await knex.schema.dropTableIfExists('operator_actions');
  console.log('Dropped operator_actions table');
};

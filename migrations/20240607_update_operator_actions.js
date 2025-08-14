/**
 * Migration to update the operator_actions table structure
 * to match the existing database schema
 */

exports.up = async function(knex) {
  // Check if operator_actions table exists
  const hasOperatorActions = await knex.schema.hasTable('operator_actions');
  
  if (!hasOperatorActions) {
    // Create operator_actions table with the existing schema
    await knex.schema.createTable('operator_actions', (table) => {
      table.string('id', 36).primary();
      table.string('account_id', 50).notNullable();
      table.string('browser_id', 50).nullable();
      table.string('action_type', 50).notNullable();
      table.text('content').nullable();
      table.text('instructions').notNullable();
      table.string('status', 20).defaultTo('pending');
      table.timestamp('created_at').defaultTo(knex.fn.now());
      table.timestamp('completed_at').nullable();
      
      // Add result and error columns if they don't exist
      table.json('result').nullable();
      table.text('error').nullable();
      table.timestamp('updated_at').defaultTo(knex.fn.now());
    });
    
    console.log('Created operator_actions table');
  } else {
    // Add missing columns if they don't exist
    const hasResultColumn = await knex.schema.hasColumn('operator_actions', 'result');
    const hasErrorColumn = await knex.schema.hasColumn('operator_actions', 'error');
    const hasUpdatedAtColumn = await knex.schema.hasColumn('operator_actions', 'updated_at');
    
    if (!hasResultColumn) {
      await knex.schema.table('operator_actions', (table) => {
        table.json('result').nullable();
      });
      console.log('Added result column to operator_actions table');
    }
    
    if (!hasErrorColumn) {
      await knex.schema.table('operator_actions', (table) => {
        table.text('error').nullable();
      });
      console.log('Added error column to operator_actions table');
    }
    
    if (!hasUpdatedAtColumn) {
      await knex.schema.table('operator_actions', (table) => {
        table.timestamp('updated_at').defaultTo(knex.fn.now());
      });
      console.log('Added updated_at column to operator_actions table');
    }
  }
  
  // Create indexes if they don't exist
  const indexes = await knex.raw("PRAGMA index_list('operator_actions')");
  const indexNames = indexes.map(idx => idx.name);
  
  if (!indexNames.includes('idx_operator_actions_status')) {
    await knex.schema.table('operator_actions', (table) => {
      table.index(['status'], 'idx_operator_actions_status');
    });
    console.log('Created status index on operator_actions table');
  }
  
  if (!indexNames.includes('idx_operator_actions_account_id')) {
    await knex.schema.table('operator_actions', (table) => {
      table.index(['account_id'], 'idx_operator_actions_account_id');
    });
    console.log('Created account_id index on operator_actions table');
  }
  
  if (!indexNames.includes('idx_operator_actions_browser_id')) {
    await knex.schema.table('operator_actions', (table) => {
      table.index(['browser_id'], 'idx_operator_actions_browser_id');
    });
    console.log('Created browser_id index on operator_actions table');
  }
  
  if (!indexNames.includes('idx_operator_actions_created_at')) {
    await knex.schema.table('operator_actions', (table) => {
      table.index(['created_at'], 'idx_operator_actions_created_at');
    });
    console.log('Created created_at index on operator_actions table');
  }
};

exports.down = async function(knex) {
  // This is a one-way migration - we don't want to drop tables or columns
  // as they might be in use by the existing application
  console.log('Migration 20240607_update_operator_actions does not support rollback');
  return true;
};

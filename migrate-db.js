#!/usr/bin/env node

/**
 * Database Migration Script
 * 
 * This script handles database migrations for the Autochat Script.
 * It's designed to work with the existing database structure.
 */

const knex = require('knex');
const path = require('path');
const config = require('./config');
const fs = require('fs').promises;

// Database connection
const db = knex(config.DB_CONFIG);

// Track applied migrations
const appliedMigrations = new Set();

// Migration functions
const migrations = [
  {
    name: '20240607_ensure_operator_actions_columns',
    up: async (db) => {
      // Check if operator_actions table exists
      const hasTable = await db.schema.hasTable('operator_actions');
      if (!hasTable) {
        console.log('✓ operator_actions table does not exist, creating...');
        await db.schema.createTable('operator_actions', (table) => {
          table.string('id', 36).primary();
          table.string('account_id', 50).notNullable();
          table.string('browser_id', 50).nullable();
          table.string('action_type', 50).notNullable();
          table.text('content').nullable();
          table.text('instructions').notNullable();
          table.string('status', 20).defaultTo('pending');
          table.timestamp('created_at').defaultTo(db.fn.now());
          table.timestamp('completed_at').nullable();
          
          // Add indexes
          table.index(['status'], 'idx_operator_actions_status');
          table.index(['account_id'], 'idx_operator_actions_account_id');
          table.index(['browser_id'], 'idx_operator_actions_browser_id');
          table.index(['created_at'], 'idx_operator_actions_created_at');
        });
        console.log('✓ Created operator_actions table');
      } else {
        console.log('✓ operator_actions table already exists');
      }
      
      // Ensure all columns exist
      const columns = await db.raw(`PRAGMA table_info(operator_actions)`);
      const columnNames = columns.map(col => col.name);
      
      // Add missing columns
      const columnsToAdd = [
        { name: 'result', type: 'TEXT' },
        { name: 'error', type: 'TEXT' },
        { name: 'updated_at', type: 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP' }
      ];
      
      for (const column of columnsToAdd) {
        if (!columnNames.includes(column.name)) {
          console.log(`✓ Adding column ${column.name} to operator_actions`);
          await db.schema.alterTable('operator_actions', (table) => {
            if (column.type.includes('TIMESTAMP')) {
              table.timestamp(column.name).defaultTo(db.fn.now());
            } else {
              table.text(column.name).nullable();
            }
          });
        }
      }
      
      // Ensure indexes exist
      const indexes = await db.raw(`PRAGMA index_list('operator_actions')`);
      const indexNames = indexes.map(idx => idx.name);
      
      const indexesToAdd = [
        { name: 'idx_operator_actions_status', columns: ['status'] },
        { name: 'idx_operator_actions_account_id', columns: ['account_id'] },
        { name: 'idx_operator_actions_browser_id', columns: ['browser_id'] },
        { name: 'idx_operator_actions_created_at', columns: ['created_at'] }
      ];
      
      for (const idx of indexesToAdd) {
        if (!indexNames.includes(idx.name)) {
          console.log(`✓ Creating index ${idx.name} on operator_actions`);
          await db.schema.table('operator_actions', (table) => {
            table.index(idx.columns, idx.name);
          });
        }
      }
    },
    down: async () => {
      // No down migration - we don't want to drop tables or columns
      console.log('✓ Skipping down migration (not supported)');
      return true;
    }
  }
];

// Run migrations
async function runMigrations() {
  try {
    // Ensure migrations table exists
    const hasMigrationsTable = await db.schema.hasTable('knex_migrations');
    if (!hasMigrationsTable) {
      console.log('Creating migrations table...');
      await db.schema.createTable('knex_migrations', (table) => {
        table.increments('id').primary();
        table.string('name').notNullable();
        table.integer('batch').notNullable();
        table.timestamp('migration_time').defaultTo(db.fn.now());
      });
    }
    
    // Get already applied migrations
    const applied = await db('knex_migrations').select('name');
    applied.forEach(m => appliedMigrations.add(m.name));
    
    // Get the latest batch number
    const latestBatch = await db('knex_migrations')
      .max('batch as max_batch')
      .first()
      .then(r => r?.max_batch || 0);
    
    const currentBatch = latestBatch + 1;
    let migrationsRun = 0;
    
    // Run pending migrations
    for (const migration of migrations) {
      if (!appliedMigrations.has(migration.name)) {
        console.log(`\nRunning migration: ${migration.name}`);
        
        try {
          await migration.up(db);
          
          // Record the migration
          await db('knex_migrations').insert({
            name: migration.name,
            batch: currentBatch,
            migration_time: new Date()
          });
          
          console.log(`✓ Successfully applied migration: ${migration.name}`);
          migrationsRun++;
          
        } catch (error) {
          if (error.message.includes('already exists') || 
              error.message.includes('duplicate') ||
              error.message.includes('SQLITE_ERROR: table') && error.message.includes('already exists')) {
            console.log(`✓ Skipping migration ${migration.name} (tables/columns already exist)`);
            
            // Record as completed to avoid running again
            await db('knex_migrations').insert({
              name: migration.name,
              batch: currentBatch,
              migration_time: new Date()
            });
            
            migrationsRun++;
          } else {
            console.error(`✗ Failed to run migration ${migration.name}:`, error.message);
            throw error;
          }
        }
      }
    }
    
    if (migrationsRun === 0) {
      console.log('\n✓ No new migrations to run');
    } else {
      console.log(`\n✓ Successfully ran ${migrationsRun} migration(s)`);
    }
    
  } catch (error) {
    console.error('\n✗ Migration failed:', error);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

// Run the migrations
runMigrations().catch(console.error);

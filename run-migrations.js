#!/usr/bin/env node

/**
 * Database Migration Runner
 * 
 * This script runs database migrations using Knex.js
 * Usage: node run-migrations.js [command]
 * 
 * Commands:
 *   up        - Run all pending migrations (default)
 *   down      - Rollback the last batch of migrations
 *   latest    - Run all pending migrations (same as 'up')
 *   rollback  - Rollback the last batch of migrations (same as 'down')
 *   list      - List all migrations with their status
 *   make name - Create a new migration file
 */

const knex = require('knex');
const path = require('path');
const config = require('./config');

// Helper function to check if a table exists
async function tableExists(db, tableName) {
  if (config.DB_CONFIG.client === 'sqlite3') {
    const result = await db.raw(
      "SELECT name FROM sqlite_master WHERE type='table' AND name=?", 
      [tableName]
    );
    return result.length > 0 && result[0].name === tableName;
  } else {
    const result = await db.raw(
      'SELECT table_name FROM information_schema.tables WHERE table_schema = ? AND table_name = ?',
      [config.DB_CONFIG.connection.database, tableName]
    );
    return result.length > 0 && result[0].table_name === tableName;
  }
}

// Custom migration function that skips existing tables
async function migrateLatestSafely(db) {
  // Get the migration source from the config
  const migrationSource = new (require('knex/lib/migrations/migration-source/umzug-migration-source'))(db.client.config.migrations);
  
  // Get all migrations and completed migrations
  const [allMigrations, completedMigrations] = await Promise.all([
    migrationSource.getMigrations(),
    db('knex_migrations').select('name').then(rows => rows.map(r => r.name))
  ]);
  
  let batchNo = 1;
  const runMigrations = [];
  
  // Get the latest batch number
  const latestBatch = await db('knex_migrations')
    .max('batch as max_batch')
    .first()
    .then(r => r?.max_batch || 0);
  
  batchNo = latestBatch + 1;
  
  // Process each migration
  for (const migration of allMigrations) {
    if (!completedMigrations.includes(migration.file)) {
      try {
        console.log(`Running migration: ${migration.file}`);
        
        // Run the migration
        const migrationModule = require(path.join(__dirname, 'migrations', migration.file));
        await migrationModule.up(db);
        
        // Record the migration as completed
        await db('knex_migrations').insert({
          name: migration.file,
          batch: batchNo,
          migration_time: new Date()
        });
        
        runMigrations.push(migration.file);
        console.log(`✓ Completed migration: ${migration.file}`);
        
      } catch (error) {
        if (error.message.includes('already exists') || 
            error.message.includes('duplicate') ||
            error.message.includes('SQLITE_ERROR: table') && error.message.includes('already exists')) {
          console.log(`✓ Skipping migration ${migration.file} (tables already exist)`);
          
          // Record as completed to avoid running again
          await db('knex_migrations').insert({
            name: migration.file,
            batch: batchNo,
            migration_time: new Date()
          });
          
          runMigrations.push(`${migration.file} (skipped - already exists)`);
        } else {
          console.error(`✗ Failed to run migration ${migration.file}:`, error.message);
          throw error; // Re-throw other errors
        }
      }
    }
  }
  
  return [batchNo, runMigrations];
}

async function runMigrations() {
  // Initialize Knex
  const db = knex(config.DB_CONFIG);
  
  try {
    // Ensure migrations table exists
    await db.raw(`
      CREATE TABLE IF NOT EXISTS knex_migrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(255),
        batch INTEGER,
        migration_time DATETIME
      )
    `);
    
    const command = process.argv[2] || 'latest';
    
    switch (command.toLowerCase()) {
      case 'up':
      case 'latest':
        console.log('Running pending migrations safely...');
        const [batchNo, log] = await migrateLatestSafely(db);
        if (log.length === 0) {
          console.log('No pending migrations to run');
        } else {
          console.log(`Batch ${batchNo} ran the following migrations:`);
          console.log(log.join('\n'));
        }
        break;
        
      case 'down':
      case 'rollback':
        console.log('Rolling back the last batch of migrations...');
        const [rollbackBatchNo, rollbackLog] = await db.migrate.rollback();
        if (rollbackLog.length === 0) {
          console.log('No migrations to roll back');
        } else {
          console.log(`Batch ${rollbackBatchNo} rolled back the following migrations:`);
          console.log(rollbackLog.join('\n'));
        }
        break;
        
      case 'list':
        console.log('Migration Status');
        console.log('===============');
        const [completed, pending] = await Promise.all([
          db.migrate.list(),
          db.migrate.list({ directory: path.join(__dirname, 'migrations') })
        ]);
        
        console.log('Completed Migrations:');
        console.log(completed[1].length > 0 ? completed[1].join('\n') : '  No completed migrations');
        
        console.log('\nPending Migrations:');
        console.log(pending[1].length > 0 ? pending[1].join('\n') : '  No pending migrations');
        break;
        
      case 'make':
        const name = process.argv[3];
        if (!name) {
          console.error('Please provide a name for the migration');
          process.exit(1);
        }
        
        console.log('Creating migration file...');
        const [filename] = await db.migrate.make(name, {
          directory: path.join(__dirname, 'migrations')
        });
        console.log(`Created migration: ${filename}`);
        break;
        
      default:
        console.log(`Unknown command: ${command}`);
        console.log('\nAvailable commands:');
        console.log('  up, latest   - Run all pending migrations');
        console.log('  down, rollback - Rollback the last batch of migrations');
        console.log('  list         - List all migrations with their status');
        console.log('  make <name>  - Create a new migration file');
        break;
    }
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await db.destroy();
  }
}

// Run the migrations
runMigrations().catch(console.error);

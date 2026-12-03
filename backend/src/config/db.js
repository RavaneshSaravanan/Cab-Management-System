const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

let memoryServer = null;

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (uri && uri.trim() && !uri.includes('<user>') && !uri.includes('<pass>')) {
    try {
      console.log(`Connecting to MongoDB at: ${uri.replace(/\/\/([^:]+):([^@]+)@/, '//***:***@')} ...`);
      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 1200,
      });
      console.log(`MongoDB connected successfully to host: ${conn.connection.host}`);
      return conn;
    } catch (err) {
      console.warn(`Standard MongoDB connection to "${uri}" failed: ${err.message}`);
      console.log('Falling back to local persistent embedded MongoDB instance for development...');
    }
  } else {
    console.log('MONGODB_URI not set. Initializing local persistent embedded MongoDB instance...');
  }

  const { MongoMemoryServer } = require('mongodb-memory-server');
  const dbDir = path.resolve(__dirname, '../../.mongodb_data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Check and safely clean up stale lock files from previous abrupt shutdowns
  const lockFile = path.join(dbDir, 'mongod.lock');
  if (fs.existsSync(lockFile)) {
    try {
      fs.unlinkSync(lockFile);
      console.log('Cleaned up stale mongod.lock file from previous session');
    } catch (e) {
      // If actively locked by another process, let MongoMemoryServer attempt or fall back
    }
  }

  // Attempt to start with persistent storage path
  try {
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbPath: dbDir,
        storageEngine: 'wiredTiger',
      },
    });
    console.log('Embedded MongoDB initialized with persistent storage directory');
  } catch (err) {
    console.warn(`Storage directory locked by another process (${err.message}).`);
    console.log('Falling back to clean in-memory instance for nodemon session...');
    memoryServer = await MongoMemoryServer.create();
  }

  try {
    const memUri = memoryServer.getUri();
    const conn = await mongoose.connect(memUri);
    console.log(`Embedded MongoDB connected successfully at: ${memUri}`);
    return conn;
  } catch (memErr) {
    console.error('Failed to initialize MongoDB connection:', memErr.message);
    throw memErr;
  }
}

async function closeDB() {
  try {
    await mongoose.connection.close();
    if (memoryServer) {
      await memoryServer.stop();
      memoryServer = null;
    }
    console.log('MongoDB connection closed cleanly');
  } catch (err) {
    console.error('Error closing MongoDB connection:', err.message);
  }
}

// Graceful cleanup hooks for nodemon restarts and termination
const onProcessShutdown = async (signal) => {
  if (memoryServer) {
    try {
      await memoryServer.stop();
      memoryServer = null;
    } catch (_) {}
  }
  if (signal === 'SIGUSR2') {
    process.kill(process.pid, 'SIGUSR2');
  } else {
    process.exit(0);
  }
};

process.once('SIGINT', () => onProcessShutdown('SIGINT'));
process.once('SIGTERM', () => onProcessShutdown('SIGTERM'));
process.once('SIGUSR2', () => onProcessShutdown('SIGUSR2'));

module.exports = connectDB;
module.exports.connectDB = connectDB;
module.exports.closeDB = closeDB;

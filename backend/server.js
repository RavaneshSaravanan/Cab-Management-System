require('dotenv').config();
require('express-async-errors');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const connectDB = require('./src/config/db');
const User = require('./src/models/User');

['uploads/profile', 'uploads/files'].forEach((d) => fs.mkdirSync(path.join(__dirname, d), { recursive: true }));
const app = express();
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/uploads/profile', express.static(path.join(__dirname, 'uploads/profile')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Permissive rate limiting for local dev
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 200 }));
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 1000 }));

app.get('/api/health', (req, res) => res.json({
  ok: true,
  status: 'online',
  database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
  time: new Date().toISOString(),
}));

app.use('/api/auth', require('./src/routes/auth.routes'));
app.use('/api/users', require('./src/routes/user.routes'));
app.use('/api/settings', require('./src/routes/settings.routes'));
app.use('/api', require('./src/routes/fleet.routes'));
app.use('/api', require('./src/routes/ops.routes'));
app.use('/api', require('./src/routes/finance.routes'));

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join(', ') });
  if (err.code === 11000) return res.status(409).json({ message: `Duplicate value: ${Object.keys(err.keyValue || {}).join(', ')}` });
  if (err.name === 'CastError') return res.status(400).json({ message: `Invalid ${err.path}` });
  if (err.name === 'MulterError') return res.status(400).json({ message: err.message });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
});

connectDB().then(async () => {
  try {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      console.log('Database empty. Running initial development seed...');
      const seed = require('./src/scripts/seed');
      await seed(false);
    }
  } catch (seedErr) {
    console.warn('Auto-seed check failed:', seedErr.message);
  }

  require('./src/services/jobs').start();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`✓ Fleet Management API running on http://localhost:${port}`));
}).catch((err) => {
  console.error('Fatal database connection error:', err);
  process.exit(1);
});

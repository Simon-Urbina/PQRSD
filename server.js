const express = require('express');
const session = require('express-session');
const path = require('path');
require('dotenv').config();
const axios = require('axios');

const db = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const pqrsdRoutes = require('./routes/pqrsdRoutes');
const userRoutes = require('./routes/userRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const aiRoutes = require('./routes/aiRoutes');
const { ensureSchema } = require('./config/bootstrap');

const app = express();
const PORT = process.env.PORT || 3000;

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Configuración de sesión (MemoryStore por defecto)
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000 // 24 horas
  }
}));

// Static files
app.use(express.static(path.join(__dirname, 'public')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/pqrsd', pqrsdRoutes);
app.use('/api/users', userRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/ai', aiRoutes);

// Serve main application
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'index.html'));
});

// Map view pages
app.get('/login.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'login.html'));
});
app.get('/admin.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'admin.html'));
});
app.get('/empleado.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'empleado.html'));
});
app.get('/formulario.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'formulario.html'));
});
app.get('/hub.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'hub.html'));
});
app.get('/iddy.html', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'view', 'iddy.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Algo salió mal!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Error interno del servidor',
    code: process.env.NODE_ENV === 'development' ? err.code : undefined,
    detail: process.env.NODE_ENV === 'development' ? err.detail : undefined
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.listen(PORT, async () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
  console.log(`Entorno: ${process.env.NODE_ENV || 'development'}`);
  // Apply schema in development if core tables are missing
  try { await ensureSchema(); } catch (err) { console.error('Bootstrap schema error:', err.message); }
  // Diagnostic: verify DB identity
  db.query('SELECT current_user, current_database()')
    .then(r => {
      const row = r.rows[0];
      console.log(`DB current_user: ${row.current_user}, current_database: ${row.current_database}`);
    })
    .catch(err => console.error('DB identity check failed:', err.message));
});

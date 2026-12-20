// backend/server.js
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const documentRoutes = require('./routes/documentRoutes');

const { initYjsSocketServer } = require('./services/yjsSyncService');


const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/documents', documentRoutes);


const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: 'http://localhost:3000',
    methods: ['GET', 'POST', 'PUT'],
  },
});

initYjsSocketServer(io);


const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/syncdoc';

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected for SyncDoc');
    server.listen(PORT, () => console.log(`HTTP + Yjs Socket server running on port ${PORT}`));
  })
  .catch((err) => console.error('MongoDB connection error:', err));
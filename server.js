const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

// Configuration de Socket.IO avec CORS pour éviter les blocages en production
const io = new Server(server, {
  cors: {
    origin: "*", // En production, tu pourras remplacer "*" par l'URL de ton site pour plus de sécurité
    methods: ["GET", "POST"]
  }
});

app.use(express.static('public'));

let waitingUser = null;

function matchUsers(socketA, socketB) {
  socketA.partner = socketB.id;
  socketB.partner = socketA.id;
  
  io.to(socketA.id).emit('matched', { partnerId: socketB.id, initiator: true });
  io.to(socketB.id).emit('matched', { partnerId: socketA.id, initiator: false });
}

io.on('connection', (socket) => {
  socket.on('find-partner', () => {
    if (waitingUser && waitingUser !== socket.id) {
      const partner = io.sockets.sockets.get(waitingUser);
      if (partner) {
        matchUsers(socket, partner);
        waitingUser = null;
      } else {
        waitingUser = socket.id;
      }
    } else {
      waitingUser = socket.id;
    }
  });

  socket.on('signal', (data) => {
    if (data.to) {
      io.to(data.to).emit('signal', {
        from: socket.id,
        signal: data.signal
      });
    }
  });

  socket.on('next', () => {
    if (socket.partner) {
      io.to(socket.partner).emit('partner-left');
      const p = io.sockets.sockets.get(socket.partner);
      if (p) p.partner = null;
      socket.partner = null;
    }
    
    if (waitingUser === socket.id) waitingUser = null;

    if (waitingUser) {
      const partner = io.sockets.sockets.get(waitingUser);
      if (partner && partner.id !== socket.id) {
        matchUsers(socket, partner);
        waitingUser = null;
      } else {
        waitingUser = socket.id;
      }
    } else {
      waitingUser = socket.id;
    }
  });

  socket.on('disconnect', () => {
    if (waitingUser === socket.id) waitingUser = null;
    if (socket.partner) {
      io.to(socket.partner).emit('partner-left');
      const p = io.sockets.sockets.get(socket.partner);
      if (p) p.partner = null;
    }
  });
});

// Utilisation stricte de la variable PORT requise par l'hébergeur
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Serveur démarré sur le port ${PORT}`));
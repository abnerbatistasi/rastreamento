const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Armazena localizações por ID único
const locations = new Map(); // id → { lat, lng, timestamp }

// Servir arquivos estáticos
app.use(express.static('public'));

// Página inicial: gera um novo link
app.get('/generate', (req, res) => {
  const id = uuidv4().substring(0, 8); // Ex: a1b2c3d4
  const deviceLink = `${req.protocol}://${req.get('host')}/device.html?id=${id}`;
  const viewLink = `${req.protocol}://${req.get('host')}/view.html?id=${id}`;
  
  res.json({
    id,
    deviceLink,
    viewLink
  });
});

// WebSocket: /ws?id=abc123
wss.on('connection', (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const id = url.searchParams.get('id');

  if (!id) {
    ws.close(4001, 'ID não fornecido');
    return;
  }

  const isDevice = url.pathname === '/device';
  const isViewer = url.pathname === '/viewer';

  if (isDevice) {
    console.log(`📱 Dispositivo conectado: ${id}`);
    
    ws.on('message', (data) => {
      try {
        const loc = JSON.parse(data);
        locations.set(id, {
          latitude: loc.latitude,
          longitude: loc.longitude,
          timestamp: Date.now()
        });

        // Enviar para todos os viewers desse ID
        wss.clients.forEach(client => {
          if (
            client.readyState === WebSocket.OPEN &&
            client.trackingId === id
          ) {
            client.send(JSON.stringify({
              type: 'location',
              data: locations.get(id)
            }));
          }
        });
      } catch (e) {
        console.error('Erro ao processar localização:', e);
      }
    });

  } else if (isViewer) {
    ws.trackingId = id;
    console.log(`👁️ Viewer conectado para: ${id}`);

    // Enviar localização atual, se existir
    if (locations.has(id)) {
      ws.send(JSON.stringify({
        type: 'location',
        data: locations.get(id)
      }));
    }
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`✅ Servidor rodando em http://localhost:${PORT}`);
  console.log(`➡️ Acesse http://localhost:${PORT} para gerar um link`);
});

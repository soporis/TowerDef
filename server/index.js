// Serveur TowerDef multijoueur, sans dépendance.
// - Sert le client dans public/
// - Salons coopératifs 1 à 4 joueurs, simulation autoritaire côté serveur
// - Intentions des joueurs en POST, état diffusé en Server-Sent Events

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { GameRoom } from './game.js';

const publicDir = fileURLToPath(new URL('../public/', import.meta.url));
const port = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

// roomId -> { room: GameRoom, clients: Set<res> }
const rooms = new Map();

function newRoomId() {
  return randomBytes(3).toString('hex').toUpperCase(); // ex. A3F9C1, facile à partager
}

function broadcast(entry) {
  const data = `data: ${JSON.stringify(entry.room.state())}\n\n`;
  for (const res of entry.clients) res.write(data);
}

// Boucle de simulation : 10 ticks par seconde pour chaque salon actif.
setInterval(() => {
  for (const entry of rooms.values()) {
    if (entry.clients.size === 0) continue;
    entry.room.tick(0.1);
    broadcast(entry);
  }
}, 100);

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (url.pathname === '/health') {
      sendJson(res, 200, { ok: true, game: 'TowerDef', mode: 'multijoueur-coop-et-versus', rooms: rooms.size });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const { name, mode } = await readJson(req);
      const roomId = newRoomId();
      const room = new GameRoom(roomId, mode);
      const joined = room.addPlayer(name);
      rooms.set(roomId, { room, clients: new Set() });
      sendJson(res, 201, { roomId, playerId: joined.player.id, state: room.state() });
      return;
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Za-z0-9]+)\/(join|action|events|state)$/);
    if (match) {
      const [, roomIdRaw, kind] = match;
      const entry = rooms.get(roomIdRaw.toUpperCase());
      if (!entry) {
        sendJson(res, 404, { ok: false, error: 'Salon introuvable. Vérifiez le code.' });
        return;
      }
      const { room } = entry;

      if (req.method === 'POST' && kind === 'join') {
        const { name } = await readJson(req);
        const joined = room.addPlayer(name);
        if (!joined.ok) {
          sendJson(res, 409, joined);
          return;
        }
        broadcast(entry);
        sendJson(res, 200, { roomId: room.id, playerId: joined.player.id, state: room.state() });
        return;
      }

      if (req.method === 'POST' && kind === 'action') {
        const body = await readJson(req);
        let result;
        if (body.type === 'place_tower') result = room.placeTower(body.playerId, body.x, body.y, body.towerType || 'basic');
        else if (body.type === 'start_wave') result = room.startWave(body.playerId);
        else if (body.type === 'send_enemy') result = room.sendEnemy(body.playerId, body.enemyType);
        else if (body.type === 'upgrade_tower') result = room.upgradeTower(body.playerId, body.x, body.y);
        else if (body.type === 'sell_tower') result = room.sellTower(body.playerId, body.x, body.y);
        else result = { ok: false, error: `Action inconnue : ${body.type}` };
        broadcast(entry);
        sendJson(res, result.ok ? 200 : 400, { ...result, state: room.state() });
        return;
      }

      if (req.method === 'GET' && kind === 'state') {
        sendJson(res, 200, room.state());
        return;
      }

      if (req.method === 'GET' && kind === 'events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        res.write(`data: ${JSON.stringify(room.state())}\n\n`);
        entry.clients.add(res);
        req.on('close', () => entry.clients.delete(res));
        return;
      }
    }

    // Fichiers statiques du client.
    const requested = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const filePath = normalize(join(publicDir, requested));
    if (!filePath.startsWith(publicDir)) {
      res.writeHead(403);
      res.end('Interdit');
      return;
    }
    const content = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Page introuvable');
    } else {
      sendJson(res, 500, { ok: false, error: 'Erreur serveur.' });
    }
  }
});

server.listen(port, () => {
  console.log(`TowerDef multijoueur : http://localhost:${port}`);
});

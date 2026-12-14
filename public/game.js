// Client multijoueur TowerDef.
// Le serveur simule la partie et diffuse l'état ; ce client affiche et envoie des intentions.

const CELL = 40;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const lobbyEl = document.getElementById('lobby');
const gameUiEl = document.getElementById('game-ui');
const messageEl = document.getElementById('message');
const nameInput = document.getElementById('player-name');
const codeInput = document.getElementById('room-code');

let roomId = null;
let playerId = null;
let state = null;
let eventSource = null;
let selectedTowerType = 'basic';
let selectedCell = null;
const TOWER_COLORS = { basic: '#3a6ea5', rapid: '#e67e22', heavy: '#7d3c98', frost: '#48c9e5' };
const TOWER_ICONS = { basic: '🗼', rapid: '⚡', heavy: '💥', frost: '❄️' };

function playerName() {
  return nameInput.value.trim() || 'Joueur';
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}

function enterRoom(data) {
  roomId = data.roomId;
  playerId = data.playerId;
  state = data.state;
  lobbyEl.hidden = true;
  gameUiEl.hidden = false;
  document.getElementById('room-id').textContent = roomId;
  eventSource = new EventSource(`/api/rooms/${roomId}/events`);
  eventSource.onmessage = (event) => {
    state = JSON.parse(event.data);
    render();
  };
  render();
}

async function createRoom(mode) {
  const data = await postJson('/api/rooms', { name: playerName(), mode });
  enterRoom(data);
  messageEl.textContent = `Salon ${mode === 'versus' ? 'versus' : 'coop'} ${data.roomId} créé. Partagez ce code pour inviter vos ${mode === 'versus' ? 'adversaires' : 'coéquipiers'} !`;
}
document.getElementById('create-room').addEventListener('click', () => createRoom('coop'));
document.getElementById('create-versus').addEventListener('click', () => createRoom('versus'));

document.getElementById('join-room').addEventListener('click', async () => {
  const code = codeInput.value.trim().toUpperCase();
  if (!code) {
    messageEl.textContent = 'Entrez le code du salon à rejoindre.';
    return;
  }
  const data = await postJson(`/api/rooms/${code}/join`, { name: playerName() });
  if (data.error) {
    messageEl.textContent = data.error;
    return;
  }
  enterRoom(data);
});

async function sendAction(action) {
  const data = await postJson(`/api/rooms/${roomId}/action`, { playerId, ...action });
  if (data.state) {
    state = data.state;
    render();
  }
  if (!data.ok && data.error) messageEl.textContent = data.error;
}

document.getElementById('start-wave').addEventListener('click', () => {
  sendAction({ type: 'start_wave' });
});

canvas.addEventListener('click', (event) => {
  if (!state) return;
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - rect.left) / rect.width) * state.cols);
  const y = Math.floor(((event.clientY - rect.top) / rect.height) * state.rows);
  const existing = myBoard().towers.find((t) => t.cellX === x && t.cellY === y);
  if (existing) {
    selectedCell = { x, y };
    render();
    return;
  }
  selectedCell = null;
  sendAction({ type: 'place_tower', x, y, towerType: selectedTowerType });
});

function myBoard() {
  return state.mode === 'versus' ? state.boards[playerId] : state;
}

function render() {
  if (!state) return;
  const board = myBoard();
  if (!board) return;
  document.getElementById('gold').textContent = board.gold;
  document.getElementById('lives').textContent = board.lives;
  document.getElementById('wave').textContent = state.mode === 'versus'
    ? `${board.wave} (prochaine dans ${state.nextWaveIn}s, revenu +${board.income})`
    : board.wave;
  document.getElementById('players').textContent = state.players.map((p) => p.name).join(', ');
  const startBtn = document.getElementById('start-wave');
  startBtn.hidden = state.mode === 'versus';
  startBtn.disabled = board.waveActive || board.lives <= 0;
  renderVersusPanel(board);
  if (state.message) messageEl.textContent = state.message;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#24382a';
  for (let x = 0; x < state.cols; x++) {
    for (let y = 0; y < state.rows; y++) {
      if ((x + y) % 2 === 0) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }
  ctx.fillStyle = '#c9a86a';
  for (const [x, y] of state.path) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);

  ctx.font = '24px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const base = state.path[state.path.length - 1];
  ctx.fillText('🏰', base[0] * CELL + CELL / 2, base[1] * CELL + CELL / 2);

  renderTowerPicker();
  for (const tower of board.towers) {
    ctx.fillStyle = TOWER_COLORS[tower.type] || '#3a6ea5';
    ctx.beginPath();
    ctx.arc(tower.x * CELL, tower.y * CELL, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.arc(tower.x * CELL, tower.y * CELL, 7, 0, Math.PI * 2);
    ctx.fill();
    if (selectedCell && selectedCell.x === tower.cellX && selectedCell.y === tower.cellY) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.strokeRect(tower.cellX * CELL + 2, tower.cellY * CELL + 2, CELL - 4, CELL - 4);
    }
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < tower.level; i++) {
      ctx.beginPath();
      ctx.arc(tower.x * CELL - 8 + i * 8, tower.y * CELL + 17, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  renderTowerPanel(board);

  for (const enemy of board.enemies) {
    const ex = enemy.x * CELL;
    const ey = enemy.y * CELL;
    const radius = enemy.radius * CELL;
    ctx.fillStyle = enemy.color;
    ctx.beginPath();
    ctx.arc(ex, ey, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(ex - radius, ey - radius - 8, radius * 2, 4);
    ctx.fillStyle = '#2e9e5b';
    ctx.fillRect(ex - radius, ey - radius - 8, (radius * 2 * Math.max(enemy.hp, 0)) / enemy.maxHp, 4);
  }

  ctx.strokeStyle = 'rgba(255, 209, 102, 0.9)';
  ctx.lineWidth = 2;
  for (const shot of board.shots) {
    ctx.beginPath();
    ctx.moveTo(shot.x1 * CELL, shot.y1 * CELL);
    ctx.lineTo(shot.x2 * CELL, shot.y2 * CELL);
    ctx.stroke();
  }
}

function renderTowerPicker() {
  const picker = document.getElementById('tower-picker');
  if (!state?.towerTypes) return;
  const signature = Object.keys(state.towerTypes).join(',') + myBoard().gold + selectedTowerType;
  if (picker.dataset.signature === signature) return;
  picker.dataset.signature = signature;
  picker.innerHTML = '';
  for (const [type, spec] of Object.entries(state.towerTypes)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tower-choice' + (type === selectedTowerType ? ' selected' : '');
    button.disabled = myBoard().gold < spec.cost;
    const detail = spec.slowFactor ? 'ralentit les ennemis' : `${spec.damage} dégâts, ${spec.fireRate} tirs/s`;
    button.textContent = `${TOWER_ICONS[type] || '🗼'} ${spec.name} — ${spec.cost} or (${detail})`;
    button.addEventListener('click', () => {
      selectedTowerType = type;
      picker.dataset.signature = '';
      render();
    });
    picker.appendChild(button);
  }
}

const ENEMY_LABELS = { grunt: '👹 Fantassin', runner: '🏃 Coureur', tank: '🛡️ Blindé' };

function renderVersusPanel(board) {
  const panel = document.getElementById('versus-panel');
  if (state.mode !== 'versus') {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;
  const opponents = state.players.filter((p) => p.id !== playerId);
  document.getElementById('opponents').textContent = opponents.length === 0
    ? 'En attente d\'adversaires… partagez le code du salon !'
    : opponents.map((p) => {
        const b = state.boards[p.id];
        return b.alive
          ? `⚔️ ${p.name} : ❤️ ${b.lives} · 💰 ${b.gold} · 🗼 ${b.towers.length} tours`
          : `💀 ${p.name} : éliminé`;
      }).join('   ');

  const picker = document.getElementById('send-picker');
  const signature = board.gold + '|' + board.alive + '|' + opponents.length;
  if (picker.dataset.signature === signature) return;
  picker.dataset.signature = signature;
  picker.innerHTML = '';
  for (const [type, offer] of Object.entries(state.sendable)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tower-choice';
    button.disabled = !board.alive || board.gold < offer.cost || opponents.length === 0;
    button.textContent = `Envoyer ${ENEMY_LABELS[type]} — ${offer.cost} or (revenu +${offer.income}/vague)`;
    button.addEventListener('click', () => sendAction({ type: 'send_enemy', enemyType: type }));
    picker.appendChild(button);
  }
}

function renderTowerPanel(board) {
  const panel = document.getElementById('tower-panel');
  const tower = selectedCell
    ? board.towers.find((t) => t.cellX === selectedCell.x && t.cellY === selectedCell.y)
    : null;
  if (!tower) {
    panel.hidden = true;
    panel.dataset.signature = '';
    return;
  }
  const signature = [tower.id, tower.level, board.gold].join('|');
  if (panel.dataset.signature === signature) return;
  panel.dataset.signature = signature;
  panel.hidden = false;
  const spec = state.towerTypes[tower.type];
  panel.innerHTML = '';
  const label = document.createElement('span');
  label.textContent = `${TOWER_ICONS[tower.type] || '🗼'} ${spec.name} niveau ${tower.level}/${state.maxTowerLevel} (à ${tower.owner})`;
  panel.appendChild(label);
  if (tower.upgradeCost !== null) {
    const upgrade = document.createElement('button');
    upgrade.type = 'button';
    upgrade.className = 'tower-choice';
    upgrade.disabled = board.gold < tower.upgradeCost;
    upgrade.textContent = `⬆️ Améliorer — ${tower.upgradeCost} or`;
    upgrade.addEventListener('click', () => sendAction({ type: 'upgrade_tower', x: tower.cellX, y: tower.cellY }));
    panel.appendChild(upgrade);
  }
  const sell = document.createElement('button');
  sell.type = 'button';
  sell.className = 'tower-choice';
  sell.textContent = `💰 Revendre — +${tower.sellValue} or`;
  sell.addEventListener('click', () => {
    selectedCell = null;
    sendAction({ type: 'sell_tower', x: tower.cellX, y: tower.cellY });
  });
  panel.appendChild(sell);
}

// PWA : installation sur Android et lancement depuis l'écran d'accueil.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
let installPrompt = null;
const installBtn = document.getElementById('install-app');
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  installBtn.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  installBtn.hidden = true;
});

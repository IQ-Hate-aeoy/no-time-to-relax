// UI Controller, SVG Town Board Renderer, AI Loop & Online Sync
(function () {
  const D = window.GAME_DATA;
  const E = window.Engine;
  const Net = window.Net;

  let game = null;
  let activeTab = 'loc'; // 'loc' | 'stats' | 'log'
  let aiTimer = null;
  let localSlots = [
    { name: 'You', isAI: false, aiStyle: 'balanced' },
    { name: 'Bot Chad', isAI: true, aiStyle: 'grinder' },
  ];

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function toast(msg, type = 'info') {
    const wrap = $('toastWrap');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  function floatPop(locId, text) {
    const loc = E.getLocationById(locId);
    const layer = $('floatLayer');
    if (!layer || !loc) return;
    const el = document.createElement('div');
    el.className = 'float-pop';
    el.style.left = `${(loc.x / 1000) * 100}%`;
    el.style.top = `${(loc.y / 680) * 100}%`;
    el.textContent = text;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Check if local client is allowed to act for current turn
  function canControlCurrentTurn() {
    if (!game || game.turnPhase !== 'playing') return false;
    const cur = game.players[game.turnIndex];
    if (cur.isAI) return false;
    if (game.mode === 'online') {
      return cur.peerId === Net.myPeerId;
    }
    return true;
  }

  // =================== LOBBY ===================
  function renderLocalSlots() {
    const root = $('localSlots');
    root.innerHTML = '';
    localSlots.forEach((slot, i) => {
      const col = D.PLAYER_COLORS[i % D.PLAYER_COLORS.length];
      const row = document.createElement('div');
      row.className = 'slot-row';
      row.innerHTML = `
        <div class="p-dot" style="background:${col.hex}">${col.avatar}</div>
        <input type="text" value="${escapeHtml(slot.name)}" maxlength="16" data-idx="${i}" class="slot-name" />
        <select data-idx="${i}" class="slot-type">
          <option value="human" ${!slot.isAI ? 'selected' : ''}>Human</option>
          <option value="grinder" ${slot.isAI && slot.aiStyle === 'grinder' ? 'selected' : ''}>AI Grinder</option>
          <option value="scholar" ${slot.isAI && slot.aiStyle === 'scholar' ? 'selected' : ''}>AI Scholar</option>
          <option value="chaos" ${slot.isAI && slot.aiStyle === 'chaos' ? 'selected' : ''}>AI Chaos</option>
        </select>
        <button class="btn-soft danger slot-del" data-idx="${i}" ${localSlots.length <= 2 ? 'disabled' : ''}>✕</button>
      `;
      root.appendChild(row);
    });

    root.querySelectorAll('.slot-name').forEach((inp) => {
      inp.oninput = (e) => (localSlots[Number(e.target.dataset.idx)].name = e.target.value);
    });
    root.querySelectorAll('.slot-type').forEach((sel) => {
      sel.onchange = (e) => {
        const s = localSlots[Number(e.target.dataset.idx)];
        if (e.target.value === 'human') {
          s.isAI = false;
        } else {
          s.isAI = true;
          s.aiStyle = e.target.value;
        }
      };
    });
    root.querySelectorAll('.slot-del').forEach((btn) => {
      btn.onclick = (e) => {
        if (localSlots.length > 2) {
          localSlots.splice(Number(e.target.dataset.idx), 1);
          renderLocalSlots();
        }
      };
    });
    $('addSlotBtn').disabled = localSlots.length >= 4;
  }

  function renderOnlineLobby(snap) {
    if (!snap.active) {
      $('onlineInit').hidden = false;
      $('onlineRoomBox').hidden = true;
      return;
    }
    $('onlineInit').hidden = true;
    $('onlineRoomBox').hidden = false;
    $('roomCodeDisplay').textContent = snap.roomCode;
    const list = $('connectedList');
    list.innerHTML = snap.lobbyPlayers
      .map(
        (p, i) => `
      <div class="conn-pill">
        <span>${D.PLAYER_COLORS[i % 4].avatar} ${escapeHtml(p.name)}</span>
        <span class="muted-sm">${p.isHost ? 'HOST' : 'READY'}${p.peerId === snap.myPeerId ? ' (YOU)' : ''}</span>
      </div>`
      )
      .join('');
    $('hostControls').hidden = snap.role !== 'host';
    $('clientWaiting').hidden = snap.role === 'host';
  }

  function enterGameView() {
    $('lobbyOverlay').hidden = true;
    $('topbar').hidden = false;
    $('gameShell').hidden = false;
    $('winOverlay').hidden = true;
    const nb = $('netBadge');
    if (game.mode === 'online') {
      nb.hidden = false;
      nb.textContent = `ONLINE • ${Net.roomCode}`;
    } else {
      nb.hidden = true;
    }
    buildBoardSVG();
    renderAll();
    maybeScheduleAI();
  }

  // =================== SVG BOARD ===================
  function buildBoardSVG() {
    const svg = $('boardSvg');
    const locs = D.LOCATIONS;
    const roadPath =
      'M 108 100 L 892 100 Q 902 100 902 115 L 902 575 Q 902 590 885 590 L 115 590 Q 98 590 98 575 L 98 115 Q 98 100 108 100 Z';

    const trees = [
      [255, 225], [745, 225], [255, 465], [745, 465],
      [350, 275], [650, 275], [350, 415], [650, 415],
      [500, 190], [500, 500], [220, 340], [780, 340],
    ];

    svg.innerHTML = `
      <defs>
        <pattern id="grassDots" width="36" height="36" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="12" r="2.2" fill="#c7e4be" />
          <circle cx="28" cy="27" r="1.8" fill="#cde8c4" />
        </pattern>
      </defs>

      <!-- Ground lawn -->
      <rect width="1000" height="680" fill="#dff0d8" />
      <rect width="1000" height="680" fill="url(#grassDots)" />

      <!-- Outer cobblestone road ring -->
      <path d="${roadPath}" fill="none" stroke="#222831" stroke-width="64" stroke-linejoin="round" />
      <path d="${roadPath}" fill="none" stroke="#d8cfc0" stroke-width="58" stroke-linejoin="round" />
      <path d="${roadPath}" fill="none" stroke="#fff8e8" stroke-width="4" stroke-dasharray="14 14" stroke-linejoin="round" />

      <!-- Inner Park Courtyard -->
      <rect x="195" y="175" width="610" height="330" rx="34" fill="#c9e8bd" stroke="#222831" stroke-width="3.5" />
      <line x1="500" y1="175" x2="500" y2="505" stroke="#efe4cc" stroke-width="26" />
      <line x1="195" y1="340" x2="805" y2="340" stroke="#efe4cc" stroke-width="26" />
      <circle cx="500" cy="340" r="88" fill="#efe4cc" stroke="#222831" stroke-width="3" />
      <circle cx="500" cy="340" r="74" fill="#b7e1fb" stroke="#222831" stroke-width="2.5" />

      <!-- Center Town Clock Tower -->
      <circle cx="500" cy="340" r="46" fill="#fffdf7" stroke="#222831" stroke-width="3.5" />
      <text x="500" y="330" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="13" font-weight="700" fill="#596270">METROVILLE</text>
      <text x="500" y="357" text-anchor="middle" id="svgClockWeek" font-family="Fredoka, sans-serif" font-size="21" font-weight="700" fill="#222831">WK 1</text>

      <!-- Park Trees -->
      ${trees
        .map(
          ([tx, ty]) => `
        <g transform="translate(${tx},${ty})">
          <ellipse cx="0" cy="10" rx="14" ry="7" fill="rgba(0,0,0,0.12)" />
          <circle cx="0" cy="0" r="14" fill="#68b66f" stroke="#222831" stroke-width="2.2" />
          <circle cx="-4" cy="-5" r="5" fill="#8ad08e" />
        </g>`
        )
        .join('')}

      <!-- Goal Legend Badge inside park -->
      <g transform="translate(500, 466)">
        <rect x="-195" y="-18" width="390" height="32" rx="16" fill="#222831" />
        <text id="svgGoalLegend" x="0" y="3" text-anchor="middle" font-family="Nunito, sans-serif" font-size="12.5" font-weight="800" fill="#ffe08a"></text>
      </g>

      <!-- Locations Layer -->
      <g id="locsLayer"></g>
      <!-- Tokens Layer -->
      <g id="tokensLayer"></g>
    `;

    const locsLayer = svg.querySelector('#locsLayer');
    locs.forEach((loc) => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'loc-node');
      g.setAttribute('data-loc', loc.id);
      g.setAttribute('transform', `translate(${loc.x},${loc.y})`);
      g.innerHTML = `
        <rect class="loc-ring" x="-64" y="-44" width="128" height="88" rx="16" fill="${loc.color}" stroke="#222831" stroke-width="3.2" />
        <rect x="-64" y="-44" width="128" height="22" rx="12" fill="${loc.roof}" stroke="#222831" stroke-width="2.5" />
        <text x="0" y="-29" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="11.5" font-weight="700" fill="#fff">${loc.short.toUpperCase()}</text>
        <text x="0" y="9" text-anchor="middle" font-size="28">${loc.icon}</text>
        <text x="0" y="32" text-anchor="middle" font-family="Nunito, sans-serif" font-size="10.8" font-weight="800" fill="#222831">${loc.tag}</text>
        <g class="cost-badge" transform="translate(46, -42)" hidden>
          <rect x="-22" y="-10" width="44" height="20" rx="10" fill="#222831" stroke="#fff" stroke-width="1.5" />
          <text class="loc-cost-tag" x="0" y="4" text-anchor="middle">0h</text>
        </g>
      `;
      g.addEventListener('click', () => handleLocationClick(loc.id));
      locsLayer.appendChild(g);
    });
  }

  function updateBoard() {
    if (!game) return;
    const svg = $('boardSvg');
    const cur = game.players[game.turnIndex];
    const clk = svg.querySelector('#svgClockWeek');
    if (clk) clk.textContent = `WK ${game.week}/${game.maxWeeks}`;
    const leg = svg.querySelector('#svgGoalLegend');
    if (leg) {
      leg.textContent = `💰 $${game.goals.wealth}  •  😊 ${game.goals.happiness}  •  🎓 ${game.goals.education}  •  💼 ${game.goals.career}`;
    }

    // Highlight current location & show walk costs
    svg.querySelectorAll('.loc-node').forEach((node) => {
      const id = node.getAttribute('data-loc');
      node.classList.toggle('current', id === cur.location);
      const badge = node.querySelector('.cost-badge');
      const txt = node.querySelector('.loc-cost-tag');
      if (id === cur.location || !canControlCurrentTurn()) {
        badge.setAttribute('hidden', '');
      } else {
        const mc = E.getMoveCost(cur, id);
        badge.removeAttribute('hidden');
        txt.textContent = `-${mc}h`;
      }
    });

    // Place player tokens grouped neatly around each building
    const tokensLayer = svg.querySelector('#tokensLayer');
    const byLoc = {};
    game.players.forEach((p, idx) => {
      if (!byLoc[p.location]) byLoc[p.location] = [];
      byLoc[p.location].push({ p, idx });
    });

    game.players.forEach((p, idx) => {
      let el = tokensLayer.querySelector(`[data-token="${p.id}"]`);
      if (!el) {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        el.setAttribute('class', 'token-group');
        el.setAttribute('data-token', p.id);
        el.innerHTML = `
          <circle r="19" fill="${p.color}" stroke="#222831" stroke-width="3" />
          <text x="0" y="6" text-anchor="middle" font-size="18">${p.avatar}</text>
        `;
        tokensLayer.appendChild(el);
      }
      const loc = E.getLocationById(p.location);
      const group = byLoc[p.location];
      const pos = group.findIndex((x) => x.p.id === p.id);
      const offsets = [
        [-40, 44], [40, 44], [-40, -52], [40, -52],
      ];
      const [ox, oy] = offsets[pos % 4];
      const activeRing = el.querySelector('circle');
      activeRing.setAttribute('stroke', idx === game.turnIndex ? '#fff' : '#222831');
      activeRing.setAttribute('stroke-width', idx === game.turnIndex ? '4.5' : '3');
      el.setAttribute('transform', `translate(${loc.x + ox},${loc.y + oy})`);
    });
  }

  // =================== RENDER HUD ===================
  function renderTopBar() {
    $('weekPill').textContent = `Week ${game.week} / ${game.maxWeeks}`;
    $('newsTicker').textContent = game.news;
    $('muteBtn').textContent = window.SFX.isMuted() ? '🔇' : '🔊';
  }

  function renderPlayersList() {
    const root = $('playersList');
    root.innerHTML = game.players
      .map((p, idx) => {
        const st = E.calcStats(game, p);
        const isActive = idx === game.turnIndex && game.turnPhase === 'playing';
        const loc = E.getLocationById(p.location);
        const hungerIcon = p.hunger <= 0 ? '🥵' : p.hunger === 1 ? '😋' : '🍔';
        return `
          <div class="p-card ${isActive ? 'active' : ''}" style="border-color:${isActive ? p.color : '#222831'}; background:${isActive ? p.lightColor : '#fff'}">
            <div class="p-card-head">
              <div class="p-id">
                <span class="p-dot" style="background:${p.color}">${p.avatar}</span>
                <div>
                  <div>${escapeHtml(p.name)}${p.isAI ? ' 🤖' : ''}</div>
                  <div style="font-size:0.71rem;color:#596270">${loc.icon} ${loc.short} • ${st.totalPct}%</div>
                </div>
              </div>
              <div class="p-cash">$${p.cash}</div>
            </div>
            <div class="p-meta">
              <span>${hungerIcon} ${p.hunger}/3</span>
              <span>😤 ${p.stress}%</span>
              <span>🏠 T${p.housingTier + 1}</span>
              ${p.pendingHexes.map(() => `<span class="hex-pill">HEX</span>`).join('')}
            </div>
            <div class="goal-bars">
              <div class="g-row"><span>💰</span><div class="g-track"><div class="g-fill wealth" style="width:${st.pct.wealth}%"></div></div><span>${Math.round(st.pct.wealth)}%</span></div>
              <div class="g-row"><span>😊</span><div class="g-track"><div class="g-fill happiness" style="width:${st.pct.happiness}%"></div></div><span>${Math.round(st.pct.happiness)}%</span></div>
              <div class="g-row"><span>🎓</span><div class="g-track"><div class="g-fill education" style="width:${st.pct.education}%"></div></div><span>${Math.round(st.pct.education)}%</span></div>
              <div class="g-row"><span>💼</span><div class="g-track"><div class="g-fill career" style="width:${st.pct.career}%"></div></div><span>${Math.round(st.pct.career)}%</span></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function renderTurnBar() {
    const p = game.players[game.turnIndex];
    const mine = canControlCurrentTurn();
    $('turnOwnerLabel').textContent = mine ? `${p.avatar} ${p.name}'s Turn` : `Waiting: ${p.name}`;
    $('timeLabel').textContent = `${p.time} / ${p.maxTime}h`;
    const pct = Math.max(0, Math.min(100, (p.time / p.maxTime) * 100));
    $('timeFill').style.width = `${pct}%`;

    const job = p.jobId ? D.JOBS.find((j) => j.id === p.jobId) : null;
    $('quickStats').innerHTML = `
      <span class="q-stat">💵 $${p.cash}</span>
      <span class="q-stat ${p.hunger <= 1 ? 'warn' : ''}">🍽️ ${p.hunger}/3 (Fridge: ${p.foodStock})</span>
      <span class="q-stat ${p.stress >= 70 ? 'warn' : ''}">😤 ${p.stress}%</span>
      <span class="q-stat">💼 ${job ? job.title : 'Unemployed'}</span>
      <span class="q-stat">🏠 Rent in ${p.rentDueIn}w</span>
    `;
    $('endTurnBtn').disabled = !mine;
    $('aiBanner').hidden = !p.isAI || game.turnPhase !== 'playing';
  }

  function renderActionPanel() {
    const root = $('actionBody');
    const p = game.players[game.turnIndex];
    const mine = canControlCurrentTurn();
    const dis = mine ? '' : 'disabled';

    if (activeTab === 'log') {
      root.innerHTML = game.log
        .map((l) => `<div class="log-item"><strong>W${l.week}:</strong> ${escapeHtml(l.text)}</div>`)
        .join('');
      return;
    }

    if (activeTab === 'stats') {
      const st = E.calcStats(game, p);
      const housing = D.HOUSING[p.housingTier];
      const clothes = D.CLOTHES[p.clothesTier];
      root.innerHTML = `
        <div class="act-card">
          <div class="act-title">Goal Progress (${st.totalPct}%)</div>
          <div class="act-desc">💰 Wealth: $${st.wealth} / $${game.goals.wealth}</div>
          <div class="act-desc">😊 Happiness: ${st.happiness} / ${game.goals.happiness}</div>
          <div class="act-desc">🎓 Education: ${st.education} / ${game.goals.education}</div>
          <div class="act-desc">💼 Career: ${st.career} / ${game.goals.career}</div>
        </div>
        <div class="act-card">
          <div class="act-title">${housing.icon} ${housing.name}</div>
          <div class="act-desc">Rent: $${housing.rent} every 2 weeks • +${housing.happyBonus} Happy</div>
        </div>
        <div class="act-card">
          <div class="act-title">${clothes.icon} ${clothes.name}</div>
          <div class="act-desc">Outfit Tier ${p.clothesTier} • +${clothes.happy} Happy</div>
        </div>
        <div class="act-card">
          <div class="act-title">🎓 Degrees (${p.degrees.length})</div>
          <div class="act-desc">${p.degrees.length ? p.degrees.map((id) => D.DEGREES.find((d) => d.id === id)?.name).join(', ') : 'None yet. Visit State Uni!'}</div>
        </div>
        <div class="act-card">
          <div class="act-title">Appliances & Tech (${p.appliances.length})</div>
          <div class="act-desc">${p.appliances.length ? p.appliances.map((id) => D.APPLIANCES.find((a) => a.id === id)?.name).join(', ') : 'None yet. Visit Fresh Mart / Byte Barn!'}</div>
        </div>
        <div class="act-card">
          <div class="act-title">Finances</div>
          <div class="act-desc">Savings: $${p.savings} (+5%/w) • Debt: $${p.loan} (+10%/w)</div>
          <div class="act-desc">Stocks: ${D.STOCKS.map((s) => `${s.id}: ${p.stocks[s.id] || 0}`).join(' • ')}</div>
        </div>
      `;
      return;
    }

    // Location actions
    const loc = E.getLocationById(p.location);
    let html = `
      <div class="loc-banner">
        <div class="big-ico" style="background:${loc.color}">${loc.icon}</div>
        <div>
          <h3>${loc.name}</h3>
          <p>${loc.tag} ${!mine ? '• Viewing turn' : ''}</p>
        </div>
      </div>
    `;

    switch (loc.id) {
      case 'home': {
        html += `
          <div class="act-card">
            <div class="act-title">🛋️ Chill & Relax</div>
            <div class="act-desc">Drop stress fast and boost Happiness (better with Smart TV & nicer homes).</div>
            <div class="act-badges"><span class="badge time">8h</span><span class="badge">Stress ↓</span></div>
            <button class="act-btn green" ${dis} data-act='{"type":"home_rest"}'>Relax at Home</button>
          </div>
          <div class="act-card">
            <div class="act-title">🍳 Cook From Fridge</div>
            <div class="act-desc">Meals in fridge: <strong>${p.foodStock}</strong>. Restores hunger & +3 Happy.</div>
            <div class="act-badges"><span class="badge time">3h</span></div>
            <button class="act-btn" ${dis} ${p.foodStock <= 0 ? 'disabled' : ''} data-act='{"type":"home_eat"}'>Eat Home Meal</button>
          </div>
        `;
        break;
      }
      case 'rent': {
        const next = D.HOUSING[p.housingTier + 1];
        const curH = D.HOUSING[p.housingTier];
        html += `
          <div class="act-card">
            <div class="act-title">Current: ${curH.icon} ${curH.name}</div>
            <div class="act-desc">${curH.desc} Rent: $${curH.rent} every 2 weeks.</div>
          </div>
        `;
        if (next) {
          const dep = Math.round(next.rent * 0.5);
          html += `
            <div class="act-card">
              <div class="act-title">Upgrade: ${next.icon} ${next.name}</div>
              <div class="act-desc">${next.desc} (+${next.happyBonus} Happy, Rent $${next.rent}/2w)</div>
              <div class="act-badges"><span class="badge time">6h</span><span class="badge cash">$${dep} deposit</span></div>
              <button class="act-btn green" ${dis} data-act='{"type":"housing_upgrade"}'>Move In (-$${dep})</button>
            </div>
          `;
        } else {
          html += `<div class="act-card"><div class="act-title">🏰 Max Housing Reached!</div></div>`;
        }
        break;
      }
      case 'fastfood': {
        html += `
          <div class="act-card">
            <div class="act-title">🍔 Mystery Burger</div>
            <div class="act-desc">+1 Hunger, +1 Happy, +3 Stress (greasy regret).</div>
            <div class="act-badges"><span class="badge time">4h</span><span class="badge cash">$24</span></div>
            <button class="act-btn" ${dis} data-act='{"type":"fastfood_buy","tier":"basic"}'>Buy Burger ($24)</button>
          </div>
          <div class="act-card">
            <div class="act-title">🍟 Deluxe Combo</div>
            <div class="act-desc">+2 Hunger, +5 Happy, +1 Stress.</div>
            <div class="act-badges"><span class="badge time">4h</span><span class="badge cash">$42</span></div>
            <button class="act-btn green" ${dis} data-act='{"type":"fastfood_buy","tier":"combo"}'>Buy Combo ($42)</button>
          </div>
        `;
        break;
      }
      case 'grocery': {
        html += `
          <div class="act-card">
            <div class="act-title">🥕 Quick Groceries (1 meal)</div>
            <div class="act-badges"><span class="badge time">4h</span><span class="badge cash">$22</span></div>
            <button class="act-btn" ${dis} data-act='{"type":"grocery_food","amount":1}'>Buy 1 Meal ($22)</button>
          </div>
          <div class="act-card">
            <div class="act-title">🛒 Family Bundle (3 meals)</div>
            <div class="act-badges"><span class="badge time">4h</span><span class="badge cash">$58</span></div>
            <button class="act-btn green" ${dis} data-act='{"type":"grocery_food","amount":3}'>Buy 3 Meals ($58)</button>
          </div>
        `;
        D.APPLIANCES.slice(0, 3).forEach((item) => {
          const owned = p.appliances.includes(item.id);
          html += `
            <div class="act-card">
              <div class="act-title">${item.icon} ${item.name}</div>
              <div class="act-desc">${item.effect}</div>
              <div class="act-badges">${owned ? '<span class="badge owned">OWNED</span>' : `<span class="badge time">4h</span><span class="badge cash">$${item.price}</span>`}</div>
              ${owned ? '' : `<button class="act-btn blue" ${dis} data-act='{"type":"buy_appliance","itemId":"${item.id}"}'>Buy ($${item.price})</button>`}
            </div>
          `;
        });
        break;
      }
      case 'tech': {
        D.APPLIANCES.slice(3).forEach((item) => {
          const owned = p.appliances.includes(item.id);
          html += `
            <div class="act-card">
              <div class="act-title">${item.icon} ${item.name}</div>
              <div class="act-desc">${item.effect}</div>
              <div class="act-badges">${owned ? '<span class="badge owned">OWNED</span>' : `<span class="badge time">4h</span><span class="badge cash">$${item.price}</span>`}</div>
              ${owned ? '' : `<button class="act-btn blue" ${dis} data-act='{"type":"buy_appliance","itemId":"${item.id}"}'>Buy ($${item.price})</button>`}
            </div>
          `;
        });
        break;
      }
      case 'clothes': {
        D.CLOTHES.slice(1).forEach((c) => {
          const owned = p.clothesTier >= c.tier;
          html += `
            <div class="act-card">
              <div class="act-title">${c.icon} ${c.name}</div>
              <div class="act-desc">${c.desc} (+${c.happy} Happy • Tier ${c.tier})</div>
              <div class="act-badges">${owned ? '<span class="badge owned">OWNED</span>' : `<span class="badge time">5h</span><span class="badge cash">$${c.price}</span>`}</div>
              ${owned ? '' : `<button class="act-btn purple" ${dis} data-act='{"type":"buy_clothes","outfitId":"${c.id}"}'>Buy Outfit ($${c.price})</button>`}
            </div>
          `;
        });
        break;
      }
      case 'university': {
        const discount = p.appliances.includes('laptop') ? 2 : 0;
        D.DEGREES.forEach((d) => {
          const done = p.degrees.includes(d.id);
          const locked = d.req && !p.degrees.includes(d.req);
          const prog = p.studyProgress[d.id] || 0;
          const tCost = Math.max(5, d.timeCost - discount);
          html += `
            <div class="act-card">
              <div class="act-title">${d.icon} ${d.name}</div>
              <div class="act-desc">+${d.eduPoints} Edu • Progress: ${done ? 'DONE' : `${prog}/${d.lessons}`}</div>
              <div class="act-badges">
                ${done ? '<span class="badge owned">GRADUATED</span>' : `<span class="badge time">${tCost}h</span><span class="badge cash">$${d.fee}</span>`}
                ${locked ? `<span class="badge req">Needs ${D.DEGREES.find((x) => x.id === d.req).name}</span>` : ''}
              </div>
              ${done || locked ? '' : `<button class="act-btn purple" ${dis} data-act='{"type":"study","degreeId":"${d.id}"}'>Study Lesson</button>`}
            </div>
          `;
        });
        break;
      }
      case 'jobs': {
        D.JOBS.forEach((j) => {
          const current = p.jobId === j.id;
          const chk = E.canTakeJob(p, j);
          html += `
            <div class="act-card">
              <div class="act-title">${j.icon} ${j.title}</div>
              <div class="act-desc">$${j.pay}/shift • +${j.career} Career • ${j.time}h</div>
              <div class="act-badges">
                ${current ? '<span class="badge owned">YOUR JOB</span>' : !chk.ok ? `<span class="badge req">${chk.reason}</span>` : '<span class="badge time">5h interview</span>'}
              </div>
              ${current || !chk.ok ? '' : `<button class="act-btn blue" ${dis} data-act='{"type":"apply_job","jobId":"${j.id}"}'>Apply & Interview</button>`}
            </div>
          `;
        });
        break;
      }
      case 'work': {
        const job = p.jobId ? D.JOBS.find((j) => j.id === p.jobId) : null;
        if (!job) {
          html += `<div class="act-card"><div class="act-title">No job yet!</div><div class="act-desc">Click <strong>Job Center</strong> on the board to get hired first.</div></div>`;
        } else {
          html += `
            <div class="act-card">
              <div class="act-title">${job.icon} ${job.title}</div>
              <div class="act-desc">Standard shift: +$${job.pay}, +1 Exp, +${job.stress} Stress. ${p.stress >= 75 ? '<br><strong style="color:#dc2626">Burnout penalty (-20% pay)!</strong>' : ''}</div>
              <div class="act-badges"><span class="badge time">${job.time}h</span></div>
              <button class="act-btn green" ${dis} data-act='{"type":"work_shift","overtime":false}'>Work Shift (+$${job.pay})</button>
            </div>
            <div class="act-card">
              <div class="act-title">🔥 Overtime Grind</div>
              <div class="act-desc">+45% Pay, +2 Exp, extra stress.</div>
              <div class="act-badges"><span class="badge time">${job.time + 4}h</span></div>
              <button class="act-btn" ${dis} data-act='{"type":"work_shift","overtime":true}'>Work Overtime (+$${Math.round(job.pay * 1.45)})</button>
            </div>
          `;
        }
        break;
      }
      case 'gym': {
        html += `
          <div class="act-card">
            <div class="act-title">🏋️ Quick Workout</div>
            <div class="act-desc">-20 Stress, +7 Happiness.</div>
            <div class="act-badges"><span class="badge time">7h</span><span class="badge cash">$25</span></div>
            <button class="act-btn green" ${dis} data-act='{"type":"gym_workout","spa":false}'>Work Out ($25)</button>
          </div>
          <div class="act-card">
            <div class="act-title">🧖 Spa & Sauna Pass</div>
            <div class="act-desc">-30 Stress, +12 Happiness.</div>
            <div class="act-badges"><span class="badge time">6h</span><span class="badge cash">$65</span></div>
            <button class="act-btn blue" ${dis} data-act='{"type":"gym_workout","spa":true}'>Spa Day ($65)</button>
          </div>
        `;
        break;
      }
      case 'bank': {
        html += `
          <div class="act-card">
            <div class="act-title">💰 Savings: $${p.savings} (+5%/w)</div>
            <div class="act-desc">Debt: $${p.loan} (+10%/w) • Actions cost 2h</div>
            <div class="hex-target-row">
              <button class="act-btn green" style="flex:1" ${dis} data-act='{"type":"bank_deposit","amount":200}'>Deposit $200</button>
              <button class="act-btn" style="flex:1" ${dis} data-act='{"type":"bank_withdraw","amount":200}'>Withdraw $200</button>
            </div>
            <div class="hex-target-row" style="margin-top:4px">
              <button class="act-btn red" style="flex:1" ${dis} data-act='{"type":"bank_loan"}'>Loan +$300</button>
              <button class="act-btn blue" style="flex:1" ${dis} data-act='{"type":"bank_repay","amount":200}'>Repay $200</button>
            </div>
          </div>
          <div class="act-card">
            <div class="act-title">📈 Stock Market (2h/trade)</div>
            ${D.STOCKS.map((s) => {
              const st = game.stocks[s.id];
              const diff = st.price - st.prev;
              const held = p.stocks[s.id] || 0;
              return `
                <div class="stock-row">
                  <div>
                    <div class="act-title">${s.icon} ${s.id} • $${st.price}</div>
                    <div class="${diff >= 0 ? 'stock-up' : 'stock-down'}">${diff >= 0 ? '▲' : '▼'} $${Math.abs(diff)} • Own: ${held}</div>
                  </div>
                  <button class="btn-soft" ${dis} data-act='{"type":"stock_buy","stockId":"${s.id}"}'>Buy</button>
                  <button class="btn-soft" ${dis} ${held <= 0 ? 'disabled' : ''} data-act='{"type":"stock_sell","stockId":"${s.id}"}'>Sell</button>
                </div>
              `;
            }).join('')}
          </div>
        `;
        break;
      }
      case 'voodoo': {
        const rivals = game.players.filter((x) => x.id !== p.id);
        html += `
          <div class="act-card">
            <div class="act-title">🎟️ Scratch Ticket</div>
            <div class="act-desc">Win $85 or the $350 Jackpot!</div>
            <div class="act-badges"><span class="badge time">2h</span><span class="badge cash">$30</span></div>
            <button class="act-btn" ${dis} data-act='{"type":"lotto"}'>Try Luck ($30)</button>
          </div>
        `;
        if (rivals.length) {
          html += `
            <div class="act-card">
              <div class="act-title">Target Rival</div>
              <div class="hex-target-row">
                <select id="hexTargetSel">${rivals.map((r) => `<option value="${r.id}">${escapeHtml(r.name)}</option>`).join('')}</select>
              </div>
            </div>
          `;
          D.HEXES.forEach((h) => {
            html += `
              <div class="act-card">
                <div class="act-title">${h.icon} ${h.name}</div>
                <div class="act-desc">${h.desc}</div>
                <div class="act-badges"><span class="badge time">4h</span><span class="badge cash">$${h.price}</span></div>
                <button class="act-btn purple hex-cast-btn" ${dis} data-hex="${h.id}">Cast Hex ($${h.price})</button>
              </div>
            `;
          });
        }
        break;
      }
    }

    root.innerHTML = html;

    root.querySelectorAll('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = JSON.parse(btn.getAttribute('data-act'));
        submitCmd({ kind: 'action', action: act });
      });
    });
    root.querySelectorAll('.hex-cast-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = $('hexTargetSel');
        if (!sel) return;
        submitCmd({ kind: 'action', action: { type: 'cast_hex', hexId: btn.dataset.hex, targetId: sel.value } });
      });
    });
  }

  function renderAll() {
    if (!game) return;
    renderTopBar();
    renderPlayersList();
    updateBoard();
    renderTurnBar();
    renderActionPanel();

    if (game.turnPhase === 'gameover') {
      showWinModal();
    }
  }

  // =================== COMMAND DISPATCH ===================
  function handleLocationClick(locId) {
    if (!canControlCurrentTurn()) return;
    const cur = game.players[game.turnIndex];
    if (cur.location === locId) {
      activeTab = 'loc';
      updateTabButtons();
      renderActionPanel();
      return;
    }
    submitCmd({ kind: 'move', toId: locId });
  }

  function submitCmd(cmd) {
    if (!game) return;
    if (game.mode === 'online' && Net.role === 'client') {
      Net.sendCmd(cmd);
      return;
    }
    executeCmd(game.turnIndex, cmd);
  }

  function executeCmd(playerIdx, cmd) {
    if (cmd.kind === 'move') {
      const res = E.applyMove(game, playerIdx, cmd.toId);
      if (!res.ok) {
        window.SFX.bad();
        return toast(res.msg, 'bad');
      }
      window.SFX.move();
      activeTab = 'loc';
      updateTabButtons();
      floatPop(cmd.toId, `-${res.cost}h`);
      if (game.mode === 'online' && Net.role === 'host') Net.broadcastState(game);
      renderAll();
    } else if (cmd.kind === 'action') {
      const res = E.applyAction(game, playerIdx, cmd.action);
      if (!res.ok) {
        window.SFX.bad();
        return toast(res.msg, 'bad');
      }
      window.SFX[res.sfx || 'click']();
      const locId = game.players[playerIdx].location;
      if (res.floatText) floatPop(locId, res.floatText);
      toast(res.msg, 'good');
      if (game.mode === 'online' && Net.role === 'host') Net.broadcastState(game, res.msg);
      renderAll();
    } else if (cmd.kind === 'endTurn') {
      const res = E.endTurn(game, playerIdx);
      if (!res.ok) return toast(res.msg, 'bad');
      window.SFX.bell();
      if (game.mode === 'online' && Net.role === 'host') Net.broadcastState(game);
      renderAll();
      if (!res.gameover && game.lastPopup && !game.players[game.turnIndex].isAI) {
        showSummaryModal(game.lastPopup);
      }
      maybeScheduleAI();
    }
  }

  // =================== AI RUNNER ===================
  function maybeScheduleAI() {
    clearTimeout(aiTimer);
    if (!game || game.turnPhase !== 'playing') return;
    if (game.mode === 'online' && Net.role !== 'host') return;
    const cur = game.players[game.turnIndex];
    if (!cur.isAI) return;

    aiTimer = setTimeout(() => {
      if (!game || game.turnPhase !== 'playing' || !game.players[game.turnIndex].isAI) return;
      const step = E.chooseAIStep(game, game.turnIndex);
      if (step.endTurn) {
        executeCmd(game.turnIndex, { kind: 'endTurn' });
        return;
      }
      if (step.moveTo && game.players[game.turnIndex].location !== step.moveTo) {
        executeCmd(game.turnIndex, { kind: 'move', toId: step.moveTo });
        aiTimer = setTimeout(() => {
          if (game && game.turnPhase === 'playing' && game.players[game.turnIndex].isAI) {
            executeCmd(game.turnIndex, { kind: 'action', action: step.action });
            maybeScheduleAI();
          }
        }, 420);
        return;
      }
      if (step.action) {
        executeCmd(game.turnIndex, { kind: 'action', action: step.action });
        maybeScheduleAI();
      }
    }, 650);
  }

  // =================== MODALS ===================
  function showSummaryModal(pop) {
    $('summaryTag').textContent = `WEEK ${game.week} • TURN HANDOFF`;
    $('summaryTitle').textContent = `${pop.prevName}'s week wrapped up!`;
    const items = [];
    pop.summary.forEach((s) => items.push(s));
    if (pop.event) items.push(`${pop.event.icon} ${pop.event.text}`);
    if (pop.hexMsgs && pop.hexMsgs.length) {
      pop.hexMsgs.forEach((h) => items.push(`Incoming on ${pop.nextName}: ${h}`));
    }
    if (!items.length) items.push('Quiet week! No surprises or fines.');
    $('summaryList').innerHTML = items.map((t) => `<li>${escapeHtml(t)}</li>`).join('');
    $('summaryNext').textContent = `Up next: ${pop.nextName}!`;
    $('summaryOverlay').hidden = false;
  }

  function showWinModal() {
    window.SFX.win();
    const sorted = [...game.players]
      .map((p) => ({ p, st: E.calcStats(game, p) }))
      .sort((a, b) => b.st.totalPct - a.st.totalPct);
    const winner = sorted.find((x) => x.p.id === game.winnerId) || sorted[0];
    $('winTitle').textContent = `${winner.p.avatar} ${winner.p.name} Wins!`;
    $('winSub').textContent = winner.st.wonAll
      ? `Completed all 4 goals in Week ${game.week}!`
      : `Finished highest at ${winner.st.totalPct}% total goal progress!`;
    $('standingsList').innerHTML = sorted
      .map(
        (x, i) => `
      <div class="stand-row">
        <span>#${i + 1} ${x.p.avatar} ${escapeHtml(x.p.name)}</span>
        <span>${x.st.totalPct}% • $${x.st.wealth}</span>
      </div>`
      )
      .join('');
    $('winOverlay').hidden = false;
  }

  function updateTabButtons() {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === activeTab);
    });
  }

  // =================== WIRE EVENTS ===================
  function init() {
    renderLocalSlots();

    // Mode tabs
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.mode-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        $('localSetup').hidden = tab.dataset.mode !== 'local';
        $('onlineSetup').hidden = tab.dataset.mode !== 'online';
      });
    });

    // Right panel tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        updateTabButtons();
        renderActionPanel();
      });
    });

    $('addSlotBtn').addEventListener('click', () => {
      if (localSlots.length < 4) {
        localSlots.push({
          name: `Bot ${['Ava', 'Leo', 'Mia'][localSlots.length - 1] || 'X'}`,
          isAI: true,
          aiStyle: ['scholar', 'chaos', 'grinder'][localSlots.length % 3],
        });
        renderLocalSlots();
      }
    });

    $('startLocalBtn').addEventListener('click', () => {
      window.SFX.bell();
      game = E.createGame({
        mode: 'local',
        preset: $('presetSelect').value,
        players: localSlots.map((s, i) => ({
          id: `p${i}`,
          name: s.name || `Player ${i + 1}`,
          isAI: s.isAI,
          aiStyle: s.aiStyle,
        })),
      });
      enterGameView();
    });

    $('endTurnBtn').addEventListener('click', () => {
      if (!canControlCurrentTurn()) return;
      submitCmd({ kind: 'endTurn' });
    });

    $('muteBtn').addEventListener('click', () => {
      window.SFX.toggleMute();
      renderTopBar();
    });

    $('menuBtn').addEventListener('click', () => {
      clearTimeout(aiTimer);
      $('lobbyOverlay').hidden = false;
    });

    $('summaryOkBtn').addEventListener('click', () => {
      $('summaryOverlay').hidden = true;
    });

    $('playAgainBtn').addEventListener('click', () => {
      clearTimeout(aiTimer);
      $('winOverlay').hidden = true;
      $('lobbyOverlay').hidden = false;
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key.toLowerCase() === 'm') {
        window.SFX.toggleMute();
        if (game) renderTopBar();
      }
      if ((e.key === ' ' || e.key === 'Enter') && !$('summaryOverlay').hidden) {
        e.preventDefault();
        $('summaryOverlay').hidden = true;
      }
    });

    // Online Networking
    Net.onUpdate = renderOnlineLobby;
    Net.onToast = toast;
    Net.onRemoteCmd = (peerId, cmd) => {
      if (!game || game.turnPhase !== 'playing') return;
      const cur = game.players[game.turnIndex];
      if (cur.peerId !== peerId) return; // Authoritative guard
      executeCmd(game.turnIndex, cmd);
    };
    Net.onState = (state, msg) => {
      const wasLobby = !$('lobbyOverlay').hidden;
      game = state;
      if (wasLobby) enterGameView();
      else renderAll();
      if (msg) toast(msg, 'good');
    };

    $('hostBtn').addEventListener('click', async () => {
      try {
        await Net.hostRoom($('onlineName').value.trim() || 'Host');
        toast('Room created! Share your code or link.', 'good');
      } catch (e) {
        toast(e.message || 'Failed to host room.', 'bad');
      }
    });

    $('joinBtn').addEventListener('click', async () => {
      try {
        await Net.joinRoom($('joinCodeInput').value, $('onlineName').value.trim() || 'Player');
        toast('Connected to room!', 'good');
      } catch (e) {
        toast(e.message || 'Failed to join room.', 'bad');
      }
    });

    $('copyCodeBtn').addEventListener('click', () => {
      const url = Net.getSnapshot().shareUrl;
      navigator.clipboard?.writeText(url).then(() => toast('Invite link copied!', 'good')).catch(() => toast(url));
    });

    $('leaveRoomBtn').addEventListener('click', () => {
      Net.cleanup();
      toast('Left room.');
    });

    $('startOnlineBtn').addEventListener('click', () => {
      const snap = Net.getSnapshot();
      const players = snap.lobbyPlayers.map((lp, i) => ({
        id: `p${i}`,
        peerId: lp.peerId,
        name: lp.name,
        isAI: false,
      }));
      if (players.length < 2 && $('fillAiCheck').checked) {
        players.push({ id: 'p1', peerId: null, name: 'Bot Rival', isAI: true, aiStyle: 'grinder' });
      }
      game = E.createGame({
        mode: 'online',
        preset: $('onlinePreset').value,
        players,
      });
      Net.broadcastState(game);
      enterGameView();
    });

    // Auto-fill join code from ?room=XXXXXX URL parameter
    const params = new URLSearchParams(location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      document.querySelector('.mode-tab[data-mode="online"]').click();
      $('joinCodeInput').value = roomParam.toUpperCase();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();

// Core game state & deterministic rules engine for No Time to Relax
(function () {
  const D = window.GAME_DATA;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function createPlayer(cfg, idx) {
    const color = D.PLAYER_COLORS[idx % D.PLAYER_COLORS.length];
    return {
      id: cfg.id || `p${idx}`,
      peerId: cfg.peerId || null,
      name: (cfg.name || `Player ${idx + 1}`).slice(0, 16),
      isAI: Boolean(cfg.isAI),
      aiStyle: cfg.aiStyle || ['grinder', 'scholar', 'balanced', 'chaos'][idx % 4],
      color: color.hex,
      lightColor: color.light,
      avatar: color.avatar,
      location: 'home',
      time: D.TIME_PER_WEEK,
      maxTime: D.TIME_PER_WEEK,
      cash: 220,
      savings: 0,
      loan: 0,
      hunger: 2, // 0 = starving, 1 = hungry, 2 = fed, 3 = stuffed
      foodStock: 2, // meals at home/groceries
      stress: 10, // 0..100
      happiness: 18, // bonus/dynamic happiness from events/relax/food
      housingTier: 0,
      clothesTier: 0,
      jobId: null,
      exp: 0,
      degrees: [], // completed degree ids
      studyProgress: {}, // degreeId -> lessons completed
      appliances: [], // owned appliance ids
      stocks: { BYTE: 0, BUNZ: 0, GOLD: 0 },
      pendingHexes: [], // hex ids that trigger at start of next week
      pendingTimeDelta: 0,
      rentDueIn: 2, // rent billed every 2 weeks
      shiftsThisWeek: 0,
      lastEvent: null,
      finished: false,
    };
  }

  function createGame(config) {
    const preset = D.PRESETS[config.preset] || D.PRESETS.standard;
    const stockState = {};
    D.STOCKS.forEach((s) => {
      stockState[s.id] = { price: s.price, prev: s.price, history: [s.price] };
    });

    const players = config.players.map((p, i) => createPlayer(p, i));

    return {
      mode: config.mode || 'local', // 'local' | 'online'
      presetKey: config.preset || 'standard',
      maxWeeks: preset.maxWeeks,
      goals: { ...preset.goals },
      week: 1,
      turnIndex: 0,
      turnPhase: 'playing', // 'playing' | 'gameover'
      players,
      stocks: stockState,
      news: 'Welcome to Metroville! Earn cash, stay fed, hit all 4 goals before time runs out!',
      log: [{ week: 1, text: 'Game started. Race to complete Wealth, Happiness, Education & Career!' }],
      winnerId: null,
      lastPopup: null,
      actionCounter: 0,
    };
  }

  function getLocationById(id) {
    return D.LOCATIONS.find((l) => l.id === id) || D.LOCATIONS[0];
  }

  function getStepCost(player) {
    return player.appliances.includes('ebike') ? 1 : D.BASE_MOVE_COST;
  }

  function getMovePath(fromId, toId) {
    const n = D.LOCATIONS.length;
    const a = getLocationById(fromId).index;
    const b = getLocationById(toId).index;
    if (a === b) return [];
    const cw = (b - a + n) % n;
    const ccw = (a - b + n) % n;
    const dir = cw <= ccw ? 1 : -1;
    const steps = Math.min(cw, ccw);
    const path = [];
    for (let i = 1; i <= steps; i++) {
      const idx = (a + dir * i + n) % n;
      path.push(D.LOCATIONS[idx].id);
    }
    return path;
  }

  function getMoveCost(player, toId) {
    const path = getMovePath(player.location, toId);
    return path.length * getStepCost(player);
  }

  function getStockValue(game, player) {
    return D.STOCKS.reduce((sum, s) => sum + (player.stocks[s.id] || 0) * game.stocks[s.id].price, 0);
  }

  function calcStats(game, player) {
    const housing = D.HOUSING[player.housingTier];
    const clothes = D.CLOTHES[player.clothesTier];
    const appHappy = player.appliances.reduce((s, id) => {
      const a = D.APPLIANCES.find((x) => x.id === id);
      return s + (a ? a.happy : 0);
    }, 0);
    const watchCareer = player.appliances.includes('watch') ? 5 : 0;

    const wealth = Math.round(player.cash + player.savings + getStockValue(game, player) - player.loan);
    const stressPenalty = Math.floor(Math.max(0, player.stress - 25) * 0.25);
    const happiness = Math.max(
      0,
      Math.round(player.happiness + housing.happyBonus + clothes.happy + appHappy - stressPenalty)
    );
    const education = Math.round(
      player.degrees.reduce((s, id) => {
        const d = D.DEGREES.find((x) => x.id === id);
        return s + (d ? d.eduPoints : 0);
      }, 0) +
        Object.entries(player.studyProgress).reduce((s, [id, lessons]) => {
          if (player.degrees.includes(id)) return s;
          const d = D.DEGREES.find((x) => x.id === id);
          if (!d) return s;
          return s + Math.floor((lessons / d.lessons) * (d.eduPoints * 0.45));
        }, 0)
    );
    const job = player.jobId ? D.JOBS.find((j) => j.id === player.jobId) : null;
    const career = Math.round((job ? job.career : 0) + Math.min(20, player.exp * 1.5) + watchCareer);

    const g = game.goals;
    const pct = {
      wealth: clamp((wealth / g.wealth) * 100, 0, 100),
      happiness: clamp((happiness / g.happiness) * 100, 0, 100),
      education: clamp((education / g.education) * 100, 0, 100),
      career: clamp((career / g.career) * 100, 0, 100),
    };
    const totalPct = Math.round((pct.wealth + pct.happiness + pct.education + pct.career) / 4);
    const wonAll = pct.wealth >= 100 && pct.happiness >= 100 && pct.education >= 100 && pct.career >= 100;

    return { wealth, happiness, education, career, pct, totalPct, wonAll };
  }

  function addLog(game, text) {
    game.log.unshift({ week: game.week, text });
    if (game.log.length > 40) game.log.pop();
  }

  function canAffordTime(player, cost) {
    return player.time >= cost;
  }

  function canTakeJob(player, job) {
    if (job.reqEdu && !player.degrees.includes(job.reqEdu)) return { ok: false, reason: 'Needs degree' };
    if (player.exp < job.reqExp) return { ok: false, reason: `Needs ${job.reqExp} Exp` };
    if (player.clothesTier < job.reqClothes) return { ok: false, reason: `Needs ${D.CLOTHES[job.reqClothes].name}` };
    return { ok: true };
  }

  function applyMove(game, playerIdx, toId) {
    if (game.turnPhase !== 'playing' || game.turnIndex !== playerIdx) {
      return { ok: false, msg: 'Not your turn.' };
    }
    const p = game.players[playerIdx];
    const path = getMovePath(p.location, toId);
    if (!path.length) return { ok: true, path: [], cost: 0, msg: 'Already there.' };
    const cost = path.length * getStepCost(p);
    if (p.time < cost) {
      return { ok: false, msg: `Not enough time (need ${cost}h, have ${p.time}h).` };
    }
    p.time -= cost;
    p.location = toId;
    game.actionCounter++;
    return { ok: true, path, cost, msg: `Walked to ${getLocationById(toId).name} (-${cost}h)` };
  }

  function applyAction(game, playerIdx, action) {
    if (game.turnPhase !== 'playing' || game.turnIndex !== playerIdx) {
      return { ok: false, msg: 'Not your turn.' };
    }
    const p = game.players[playerIdx];
    const housing = D.HOUSING[p.housingTier];
    let msg = '';
    let sfx = 'click';
    let floatText = '';

    const fail = (m) => ({ ok: false, msg: m });
    const spendTime = (h) => {
      if (p.time < h) return false;
      p.time -= h;
      return true;
    };

    switch (action.type) {
      case 'home_rest': {
        if (!spendTime(8)) return fail('Need 8h to rest.');
        const tvBonus = p.appliances.includes('tv') ? 4 : 0;
        const hGain = 5 + housing.stressBonus + tvBonus;
        p.stress = clamp(p.stress - (18 + housing.stressBonus), 0, 100);
        p.happiness = clamp(p.happiness + hGain, 0, 140);
        msg = `${p.name} chilled at home (+${hGain} Happy, stress way down).`;
        floatText = `+${hGain} 😊`;
        sfx = 'buy';
        break;
      }
      case 'home_eat': {
        if (p.foodStock <= 0) return fail('Fridge is empty! Visit Fresh Mart or Burglar Burger.');
        if (!spendTime(3)) return fail('Need 3h to cook.');
        p.foodStock -= 1;
        p.hunger = Math.min(3, p.hunger + 1);
        p.happiness = clamp(p.happiness + 3, 0, 140);
        msg = `${p.name} ate a home-cooked meal (+3 Happy).`;
        floatText = 'Fed! +3 😊';
        sfx = 'food';
        break;
      }
      case 'housing_upgrade': {
        const nextTier = p.housingTier + 1;
        if (nextTier >= D.HOUSING.length) return fail('Already in the Sky Penthouse!');
        const nextHome = D.HOUSING[nextTier];
        const deposit = Math.round(nextHome.rent * 0.5);
        if (p.cash < deposit) return fail(`Need $${deposit} deposit.`);
        if (!spendTime(6)) return fail('Need 6h to move in.');
        p.cash -= deposit;
        p.housingTier = nextTier;
        p.rentDueIn = 2;
        msg = `${p.name} moved into ${nextHome.name}! (-$${deposit})`;
        floatText = `Upgraded!`;
        sfx = 'degree';
        break;
      }
      case 'fastfood_buy': {
        const price = action.tier === 'combo' ? 42 : 24;
        const hGain = action.tier === 'combo' ? 5 : 1;
        const sGain = action.tier === 'combo' ? 1 : 3;
        if (p.cash < price) return fail(`Need $${price}.`);
        if (!spendTime(4)) return fail('Need 4h for burgers.');
        p.cash -= price;
        p.hunger = Math.min(3, p.hunger + (action.tier === 'combo' ? 2 : 1));
        p.happiness = clamp(p.happiness + hGain, 0, 140);
        p.stress = clamp(p.stress + sGain, 0, 100);
        msg = `${p.name} grabbed ${action.tier === 'combo' ? 'a Deluxe Combo' : 'a Mystery Burger'}.`;
        floatText = `-$${price} 🍔`;
        sfx = 'food';
        break;
      }
      case 'grocery_food': {
        const bundle = action.amount === 3 ? { qty: 3, cost: 58 } : { qty: 1, cost: 22 };
        if (p.cash < bundle.cost) return fail(`Need $${bundle.cost}.`);
        if (!spendTime(4)) return fail('Need 4h to shop.');
        p.cash -= bundle.cost;
        p.foodStock += bundle.qty;
        msg = `${p.name} bought ${bundle.qty} groceries for $${bundle.cost}.`;
        floatText = `+${bundle.qty} Meals`;
        sfx = 'buy';
        break;
      }
      case 'buy_appliance': {
        const item = D.APPLIANCES.find((a) => a.id === action.itemId);
        if (!item) return fail('Item not found.');
        if (p.appliances.includes(item.id)) return fail('Already owned!');
        if (p.cash < item.price) return fail(`Need $${item.price}.`);
        if (!spendTime(4)) return fail('Need 4h to buy & set up.');
        p.cash -= item.price;
        p.appliances.push(item.id);
        msg = `${p.name} bought ${item.name}!`;
        floatText = `${item.icon} Owned!`;
        sfx = 'buy';
        break;
      }
      case 'buy_clothes': {
        const outfit = D.CLOTHES.find((c) => c.id === action.outfitId);
        if (!outfit) return fail('Outfit not found.');
        if (p.clothesTier >= outfit.tier) return fail('Already own this tier or better.');
        if (p.cash < outfit.price) return fail(`Need $${outfit.price}.`);
        if (!spendTime(5)) return fail('Need 5h to shop.');
        p.cash -= outfit.price;
        p.clothesTier = outfit.tier;
        msg = `${p.name} dripped out in ${outfit.name}!`;
        floatText = `${outfit.icon} Fresh!`;
        sfx = 'buy';
        break;
      }
      case 'study': {
        const deg = D.DEGREES.find((d) => d.id === action.degreeId);
        if (!deg) return fail('Degree not found.');
        if (p.degrees.includes(deg.id)) return fail('Already graduated!');
        if (deg.req && !p.degrees.includes(deg.req)) return fail('Missing prerequisite degree.');
        const timeCost = Math.max(5, deg.timeCost - (p.appliances.includes('laptop') ? 2 : 0));
        if (p.cash < deg.fee) return fail(`Need $${deg.fee} tuition.`);
        if (!spendTime(timeCost)) return fail(`Need ${timeCost}h to study.`);
        p.cash -= deg.fee;
        p.stress = clamp(p.stress + 5, 0, 100);
        const cur = (p.studyProgress[deg.id] || 0) + 1;
        p.studyProgress[deg.id] = cur;
        if (cur >= deg.lessons) {
          p.degrees.push(deg.id);
          p.happiness = clamp(p.happiness + 10, 0, 140);
          msg = `🎓 ${p.name} graduated with ${deg.name}!`;
          floatText = `GRADUATED!`;
          sfx = 'degree';
        } else {
          msg = `${p.name} studied ${deg.name} (${cur}/${deg.lessons}).`;
          floatText = `${cur}/${deg.lessons} 📚`;
          sfx = 'study';
        }
        break;
      }
      case 'apply_job': {
        const job = D.JOBS.find((j) => j.id === action.jobId);
        if (!job) return fail('Job not found.');
        if (p.jobId === job.id) return fail('Already working here.');
        const check = canTakeJob(p, job);
        if (!check.ok) return fail(check.reason);
        if (!spendTime(5)) return fail('Need 5h for interview.');
        p.jobId = job.id;
        p.happiness = clamp(p.happiness + 6, 0, 140);
        msg = `${p.name} was hired as ${job.title} ($${job.pay}/shift)!`;
        floatText = `HIRED!`;
        sfx = 'degree';
        break;
      }
      case 'work_shift': {
        const job = p.jobId ? D.JOBS.find((j) => j.id === p.jobId) : null;
        if (!job) return fail('No job yet! Visit the Job Center first.');
        const overtime = Boolean(action.overtime);
        const tCost = overtime ? job.time + 4 : job.time;
        if (!spendTime(tCost)) return fail(`Need ${tCost}h to work.`);
        const burnoutPenalty = p.stress >= 75 ? 0.8 : 1;
        const pay = Math.round((overtime ? job.pay * 1.45 : job.pay) * burnoutPenalty);
        p.cash += pay;
        p.exp += overtime ? 2 : 1;
        p.stress = clamp(p.stress + (overtime ? job.stress + 6 : job.stress), 0, 100);
        p.shiftsThisWeek += 1;
        msg = `${p.name} worked ${overtime ? 'overtime' : 'a shift'} as ${job.title} (+$${pay}).`;
        floatText = `+$${pay} 💵`;
        sfx = 'coin';
        break;
      }
      case 'gym_workout': {
        const spa = Boolean(action.spa);
        const cost = spa ? 65 : 25;
        const tCost = spa ? 6 : 7;
        if (p.cash < cost) return fail(`Need $${cost}.`);
        if (!spendTime(tCost)) return fail(`Need ${tCost}h.`);
        p.cash -= cost;
        p.stress = clamp(p.stress - (spa ? 30 : 20), 0, 100);
        p.happiness = clamp(p.happiness + (spa ? 12 : 7), 0, 140);
        msg = `${p.name} hit the ${spa ? 'Spa & Sauna' : 'Gym'}! Stress crushed.`;
        floatText = spa ? `+12 😊` : `+7 💪`;
        sfx = 'buy';
        break;
      }
      case 'bank_deposit': {
        const amt = Math.min(p.cash, Math.max(0, Math.round(action.amount || 0)));
        if (amt <= 0) return fail('No cash to deposit.');
        if (!spendTime(2)) return fail('Need 2h at the bank.');
        p.cash -= amt;
        p.savings += amt;
        msg = `${p.name} deposited $${amt} into savings.`;
        floatText = `Saved $${amt}`;
        sfx = 'coin';
        break;
      }
      case 'bank_withdraw': {
        const amt = Math.min(p.savings, Math.max(0, Math.round(action.amount || 0)));
        if (amt <= 0) return fail('No savings to withdraw.');
        if (!spendTime(2)) return fail('Need 2h at the bank.');
        p.savings -= amt;
        p.cash += amt;
        msg = `${p.name} withdrew $${amt}.`;
        floatText = `+$${amt} Cash`;
        sfx = 'coin';
        break;
      }
      case 'bank_loan': {
        if (p.loan >= 1000) return fail('Max loan reached ($1,000).');
        const amt = Math.min(300, 1000 - p.loan);
        if (!spendTime(2)) return fail('Need 2h at the bank.');
        p.loan += amt;
        p.cash += amt;
        msg = `${p.name} took a $${amt} loan (10% weekly interest!).`;
        floatText = `+$${amt} Loan`;
        sfx = 'coin';
        break;
      }
      case 'bank_repay': {
        const amt = Math.min(p.cash, p.loan, Math.max(0, Math.round(action.amount || 200)));
        if (amt <= 0) return fail('Nothing to repay.');
        if (!spendTime(2)) return fail('Need 2h at the bank.');
        p.cash -= amt;
        p.loan -= amt;
        msg = `${p.name} repaid $${amt} of loan debt!`;
        floatText = `Debt -$${amt}`;
        sfx = 'buy';
        break;
      }
      case 'stock_buy': {
        const stock = game.stocks[action.stockId];
        if (!stock) return fail('Stock not found.');
        if (p.cash < stock.price) return fail(`Need $${stock.price} per share.`);
        if (!spendTime(2)) return fail('Need 2h to trade.');
        p.cash -= stock.price;
        p.stocks[action.stockId] = (p.stocks[action.stockId] || 0) + 1;
        msg = `${p.name} bought 1 ${action.stockId} @ $${stock.price}.`;
        floatText = `+1 ${action.stockId}`;
        sfx = 'coin';
        break;
      }
      case 'stock_sell': {
        const stock = game.stocks[action.stockId];
        if (!stock || (p.stocks[action.stockId] || 0) <= 0) return fail('No shares to sell.');
        if (!spendTime(2)) return fail('Need 2h to trade.');
        p.stocks[action.stockId] -= 1;
        p.cash += stock.price;
        msg = `${p.name} sold 1 ${action.stockId} @ $${stock.price}.`;
        floatText = `+$${stock.price}`;
        sfx = 'coin';
        break;
      }
      case 'lotto': {
        if (p.cash < 30) return fail('Need $30 for a scratch ticket.');
        if (!spendTime(2)) return fail('Need 2h to scratch.');
        p.cash -= 30;
        const r = Math.random();
        if (r > 0.9) {
          p.cash += 350;
          p.happiness = clamp(p.happiness + 14, 0, 140);
          msg = `🎰 ${p.name} hit the JACKPOT for $350!!`;
          floatText = `+$350 JACKPOT!`;
          sfx = 'degree';
        } else if (r > 0.6) {
          p.cash += 85;
          msg = `🎟️ ${p.name} won $85 on a scratch ticket!`;
          floatText = `+$85 Win!`;
          sfx = 'coin';
        } else {
          p.stress = clamp(p.stress + 3, 0, 100);
          msg = `${p.name} scratched a dud. Better luck next week!`;
          floatText = `Dud -$30`;
          sfx = 'bad';
        }
        break;
      }
      case 'cast_hex': {
        const hex = D.HEXES.find((h) => h.id === action.hexId);
        const target = game.players.find((pl) => pl.id === action.targetId);
        if (!hex || !target || target.id === p.id) return fail('Pick a valid rival.');
        if (p.cash < hex.price) return fail(`Need $${hex.price}.`);
        if (!spendTime(4)) return fail('Need 4h to scheme.');
        p.cash -= hex.price;
        if (hex.id === 'renthike') {
          const fine = Math.min(target.cash, 110);
          target.cash -= fine;
          target.stress = clamp(target.stress + 6, 0, 100);
          msg = `🔮 ${p.name} hit ${target.name} with Surprise Fee (-$${fine})!`;
        } else {
          target.pendingHexes.push(hex.id);
          msg = `🔮 ${p.name} cursed ${target.name} with ${hex.name}!`;
        }
        floatText = `HEXED!`;
        sfx = 'hex';
        break;
      }
      default:
        return fail('Unknown action.');
    }

    game.actionCounter++;
    addLog(game, msg);

    // Instant win check if a player completes all 4 goals!
    const stats = calcStats(game, p);
    if (stats.wonAll) {
      game.turnPhase = 'gameover';
      game.winnerId = p.id;
      addLog(game, `🏆 ${p.name} reached ALL FOUR GOALS and wins in Week ${game.week}!`);
      sfx = 'win';
    }

    return { ok: true, msg, sfx, floatText };
  }

  function advanceStocks(game) {
    let biggest = { id: 'BYTE', delta: 0 };
    D.STOCKS.forEach((s) => {
      const st = game.stocks[s.id];
      st.prev = st.price;
      const pct = (Math.random() * 2 - 1) * s.vol + 0.015;
      st.price = clamp(Math.round(st.price * (1 + pct)), 25, 320);
      st.history.push(st.price);
      if (st.history.length > 10) st.history.shift();
      const d = ((st.price - st.prev) / st.prev) * 100;
      if (Math.abs(d) > Math.abs(biggest.delta)) biggest = { id: s.id, delta: Math.round(d) };
    });
    const dir = biggest.delta >= 0 ? 'surges' : 'tumbles';
    game.news = `Market Ticker: ${biggest.id} ${dir} ${biggest.delta >= 0 ? '+' : ''}${biggest.delta}%!`;
  }

  function endTurn(game, playerIdx) {
    if (game.turnPhase !== 'playing' || game.turnIndex !== playerIdx) {
      return { ok: false, msg: 'Not your turn.' };
    }
    const p = game.players[playerIdx];
    const summary = [];

    // End-of-week personal upkeep
    // 1. Hunger check
    p.hunger -= 1;
    if (p.hunger <= 0) {
      p.hunger = 0;
      p.pendingTimeDelta -= 10;
      p.happiness = clamp(p.happiness - 6, 0, 140);
      p.stress = clamp(p.stress + 8, 0, 100);
      summary.push('🍽️ Starving! -10h next week');
    }

    // 2. Rent cycle
    p.rentDueIn -= 1;
    if (p.rentDueIn <= 0) {
      p.rentDueIn = 2;
      const rent = D.HOUSING[p.housingTier].rent;
      if (p.cash >= rent) {
        p.cash -= rent;
        summary.push(`🏠 Paid $${rent} rent`);
      } else {
        const shortfall = rent - p.cash;
        p.cash = 0;
        p.loan += Math.round(shortfall * 1.15);
        p.stress = clamp(p.stress + 12, 0, 100);
        summary.push(`🚨 Missed rent! +$${Math.round(shortfall * 1.15)} debt`);
      }
    }

    // 3. Bank interest
    if (p.savings > 0) {
      const interest = Math.round(p.savings * 0.05);
      p.savings += interest;
      if (interest > 0) summary.push(`🏦 +$${interest} interest`);
    }
    if (p.loan > 0) {
      const fee = Math.round(p.loan * 0.1);
      p.loan += fee;
      summary.push(`📉 +$${fee} loan interest`);
    }

    // 4. Random life event (70% chance)
    p.lastEvent = null;
    if (Math.random() < 0.7) {
      const ev = D.EVENTS[Math.floor(Math.random() * D.EVENTS.length)];
      if (ev.fx.cash) p.cash = Math.max(0, p.cash + ev.fx.cash);
      if (ev.fx.happy) p.happiness = clamp(p.happiness + ev.fx.happy, 0, 140);
      if (ev.fx.stress) p.stress = clamp(p.stress + ev.fx.stress, 0, 100);
      if (ev.fx.exp) p.exp += ev.fx.exp;
      if (ev.fx.timeNext) p.pendingTimeDelta += ev.fx.timeNext;
      p.lastEvent = ev;
      summary.push(`${ev.icon} ${ev.title}`);
    }

    // Advance to next player
    const nextIdx = (game.turnIndex + 1) % game.players.length;
    if (nextIdx === 0) {
      // Full round completed -> next week!
      if (game.week >= game.maxWeeks) {
        // Scoreboard winner!
        let best = null;
        let bestScore = -1;
        game.players.forEach((pl) => {
          const st = calcStats(game, pl);
          if (st.totalPct > bestScore) {
            bestScore = st.totalPct;
            best = pl;
          }
        });
        game.turnPhase = 'gameover';
        game.winnerId = best ? best.id : game.players[0].id;
        addLog(game, `🏁 Final Week ended! ${best.name} wins with ${bestScore}% total goal progress!`);
        return { ok: true, gameover: true, summary };
      }
      game.week += 1;
      advanceStocks(game);
    }

    game.turnIndex = nextIdx;
    const np = game.players[nextIdx];
    const coffeeBonus = np.appliances.includes('coffee') ? 4 : 0;
    let timeDelta = np.pendingTimeDelta + coffeeBonus;
    const hexMsgs = [];

    // Resolve incoming hexes on next player
    np.pendingHexes.forEach((hid) => {
      if (hid === 'flattire') {
        timeDelta -= 10;
        hexMsgs.push('🛞 Flat Tire (-10h)');
      } else if (hid === 'spam') {
        np.stress = clamp(np.stress + 12, 0, 100);
        hexMsgs.push('📵 Spam Calls (+12 Stress)');
      } else if (hid === 'flu') {
        timeDelta -= 6;
        np.happiness = clamp(np.happiness - 8, 0, 140);
        hexMsgs.push('🤧 Office Cold (-6h, -8 Happy)');
      }
    });
    np.pendingHexes = [];
    np.pendingTimeDelta = 0;
    np.shiftsThisWeek = 0;
    np.maxTime = D.TIME_PER_WEEK + coffeeBonus;
    np.time = Math.max(20, D.TIME_PER_WEEK + timeDelta);

    if (hexMsgs.length) {
      addLog(game, `${np.name} was hit by: ${hexMsgs.join(', ')}`);
    }
    game.lastPopup = {
      prevName: p.name,
      summary,
      nextName: np.name,
      hexMsgs,
      event: p.lastEvent,
    };
    game.actionCounter++;

    return { ok: true, gameover: false, summary, hexMsgs };
  }

  // Smart heuristic AI planner that returns a single step { moveTo, action } or { endTurn: true }
  function chooseAIStep(game, playerIdx) {
    const p = game.players[playerIdx];
    const stats = calcStats(game, p);

    // 1. Feed if starving/hungry
    if (p.hunger <= 1) {
      if (p.foodStock > 0) {
        if (p.location !== 'home' && p.time >= getMoveCost(p, 'home') + 3) {
          return { moveTo: 'home', action: { type: 'home_eat' } };
        }
        if (p.location === 'home' && p.time >= 3) {
          return { action: { type: 'home_eat' } };
        }
      } else if (p.cash >= 24) {
        const mc = getMoveCost(p, 'fastfood');
        if (p.time >= mc + 4) {
          return { moveTo: 'fastfood', action: { type: 'fastfood_buy', tier: p.cash >= 50 ? 'combo' : 'basic' } };
        }
      }
    }

    // 2. De-stress if high stress
    if (p.stress >= 68) {
      if (p.cash >= 25 && p.time >= getMoveCost(p, 'gym') + 7) {
        return { moveTo: 'gym', action: { type: 'gym_workout', spa: p.cash >= 80 } };
      }
      if (p.time >= getMoveCost(p, 'home') + 8) {
        return { moveTo: 'home', action: { type: 'home_rest' } };
      }
    }

    // 3. Get a first job immediately
    if (!p.jobId) {
      const mc = getMoveCost(p, 'jobs');
      if (p.time >= mc + 5) {
        return { moveTo: 'jobs', action: { type: 'apply_job', jobId: 'frycook' } };
      }
    }

    // 4. Upgrade job if eligible
    const currentJob = p.jobId ? D.JOBS.find((j) => j.id === p.jobId) : null;
    const betterJob = [...D.JOBS]
      .reverse()
      .find((j) => (!currentJob || j.pay > currentJob.pay) && canTakeJob(p, j).ok);
    if (betterJob && p.time >= getMoveCost(p, 'jobs') + 5) {
      return { moveTo: 'jobs', action: { type: 'apply_job', jobId: betterJob.id } };
    }

    // 5. Upgrade clothes if it unlocks something or boosts happiness
    const nextClothes = D.CLOTHES[p.clothesTier + 1];
    if (nextClothes && p.cash >= nextClothes.price + 80 && p.time >= getMoveCost(p, 'clothes') + 5) {
      if (p.aiStyle !== 'grinder' || p.clothesTier < 2) {
        return { moveTo: 'clothes', action: { type: 'buy_clothes', outfitId: nextClothes.id } };
      }
    }

    // 6. Study toward lowest missing degree if Education < 100%
    if (stats.pct.education < 100) {
      const availDeg = D.DEGREES.find(
        (d) => !p.degrees.includes(d.id) && (!d.req || p.degrees.includes(d.req))
      );
      if (availDeg && p.cash >= availDeg.fee + 40) {
        const tCost = Math.max(5, availDeg.timeCost - (p.appliances.includes('laptop') ? 2 : 0));
        if (p.time >= getMoveCost(p, 'university') + tCost) {
          if (p.aiStyle === 'scholar' || stats.pct.education <= stats.pct.wealth + 10 || p.shiftsThisWeek >= 1) {
            return { moveTo: 'university', action: { type: 'study', degreeId: availDeg.id } };
          }
        }
      }
    }

    // 7. Upgrade housing if rich
    const nextHome = D.HOUSING[p.housingTier + 1];
    if (nextHome && stats.pct.happiness < 100 && p.cash >= nextHome.rent * 1.4 && p.time >= getMoveCost(p, 'rent') + 6) {
      return { moveTo: 'rent', action: { type: 'housing_upgrade' } };
    }

    // 8. Chaos bot occasionally casts a hex
    if (p.aiStyle === 'chaos' && p.cash >= 160 && Math.random() < 0.25 && p.time >= getMoveCost(p, 'voodoo') + 4) {
      const rivals = game.players.filter((x) => x.id !== p.id);
      if (rivals.length) {
        const target = rivals[Math.floor(Math.random() * rivals.length)];
        const hex = D.HEXES[Math.floor(Math.random() * D.HEXES.length)];
        if (p.cash >= hex.price) {
          return { moveTo: 'voodoo', action: { type: 'cast_hex', hexId: hex.id, targetId: target.id } };
        }
      }
    }

    // 9. Work a shift for cash & exp
    if (currentJob && p.time >= getMoveCost(p, 'work') + currentJob.time) {
      const overtime = p.stress < 45 && p.time >= getMoveCost(p, 'work') + currentJob.time + 4;
      return { moveTo: 'work', action: { type: 'work_shift', overtime } };
    }

    // 10. Deposit extra cash at bank if near it
    if (p.cash >= 350 && p.time >= getMoveCost(p, 'bank') + 2) {
      return { moveTo: 'bank', action: { type: 'bank_deposit', amount: Math.floor(p.cash * 0.5) } };
    }

    return { endTurn: true };
  }

  window.Engine = {
    createGame,
    getLocationById,
    getStepCost,
    getMovePath,
    getMoveCost,
    calcStats,
    canTakeJob,
    applyMove,
    applyAction,
    endTurn,
    chooseAIStep,
    clamp,
  };
})();

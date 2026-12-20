// All game content, locations, degrees, jobs, items, stocks, hexes, and events
window.GAME_DATA = {
  TIME_PER_WEEK: 60,
  BASE_MOVE_COST: 3,

  PLAYER_COLORS: [
    { name: 'Coral', hex: '#ef5b5b', light: '#fde8e8', avatar: '🧑‍💼' },
    { name: 'Sky', hex: '#2f80ed', light: '#e6f1fe', avatar: '👩‍🎓' },
    { name: 'Mint', hex: '#14a76c', light: '#e4f8ef', avatar: '🧑‍🔧' },
    { name: 'Amber', hex: '#e59a16', light: '#fef4df', avatar: '👩‍🎨' },
  ],

  PRESETS: {
    quick: {
      label: 'Quick (8 Weeks)',
      maxWeeks: 8,
      goals: { wealth: 2500, happiness: 55, education: 40, career: 50 },
    },
    standard: {
      label: 'Standard (12 Weeks)',
      maxWeeks: 12,
      goals: { wealth: 5000, happiness: 80, education: 70, career: 80 },
    },
    marathon: {
      label: 'Marathon (18 Weeks)',
      maxWeeks: 18,
      goals: { wealth: 9000, happiness: 100, education: 100, career: 100 },
    },
  },

  // 12 locations ordered clockwise around the rectangular board ring
  // Coordinates are in a 1000x680 SVG viewBox
  LOCATIONS: [
    { id: 'home',       index: 0,  name: 'Apartment',      short: 'Home',      icon: '🏠', color: '#84c5f4', roof: '#3b82f6', x: 105, y: 105, tag: 'Rest & Relax' },
    { id: 'rent',       index: 1,  name: 'Housing Office', short: 'Housing',   icon: '🏘️', color: '#a3e4d7', roof: '#10b981', x: 365, y: 92,  tag: 'Upgrade Home' },
    { id: 'fastfood',   index: 2,  name: 'Burglar Burger', short: 'Burgers',   icon: '🍔', color: '#fcd38d', roof: '#f59e0b', x: 635, y: 92,  tag: 'Quick Food' },
    { id: 'grocery',    index: 3,  name: 'Fresh Mart',     short: 'Market',    icon: '🛒', color: '#a8e6a3', roof: '#22c55e', x: 895, y: 105, tag: 'Food & Gear' },
    { id: 'university', index: 4,  name: 'State Uni',      short: 'College',   icon: '🎓', color: '#c4b5fd', roof: '#7c3aed', x: 905, y: 340, tag: 'Earn Degrees' },
    { id: 'jobs',       index: 5,  name: 'Job Center',     short: 'Jobs',      icon: '📋', color: '#93c5fd', roof: '#2563eb', x: 895, y: 575, tag: 'Apply Jobs' },
    { id: 'work',       index: 6,  name: 'The Office',     short: 'Work',      icon: '🏢', color: '#cbd5e1', roof: '#475569', x: 635, y: 588, tag: 'Work Shifts' },
    { id: 'bank',       index: 7,  name: 'First Bank',     short: 'Bank',      icon: '🏦', color: '#fde68a', roof: '#ca8a04', x: 365, y: 588, tag: 'Save & Stocks' },
    { id: 'clothes',    index: 8,  name: 'Threadz Shop',   short: 'Clothes',   icon: '👔', color: '#fbcfe8', roof: '#db2777', x: 105, y: 575, tag: 'Outfits' },
    { id: 'gym',        index: 9,  name: 'SweatBox Gym',   short: 'Gym',       icon: '💪', color: '#fca5a5', roof: '#dc2626', x: 95,  y: 340, tag: 'Fit & De-Stress' },
  ],

  // 2 extra inner-corner locations placed cleanly on the board ring
  // Wait: let's add Tech Store & Shady Alley right into the 12-slot ring!
  initLocations() {
    this.LOCATIONS = [
      { id: 'home',       index: 0,  name: 'Apartment',      short: 'Home',      icon: '🏠', color: '#93c5fd', roof: '#2563eb', x: 108, y: 100, tag: 'Rest & Relax' },
      { id: 'rent',       index: 1,  name: 'Housing Office', short: 'Housing',   icon: '🏘️', color: '#6ee7b7', roof: '#059669', x: 368, y: 88,  tag: 'Upgrade Home' },
      { id: 'fastfood',   index: 2,  name: 'Burglar Burger', short: 'Burgers',   icon: '🍔', color: '#fcd34d', roof: '#d97706', x: 632, y: 88,  tag: 'Quick Food' },
      { id: 'grocery',    index: 3,  name: 'Fresh Mart',     short: 'Market',    icon: '🛒', color: '#86efac', roof: '#16a34a', x: 892, y: 100, tag: 'Food & Home Gear' },
      { id: 'university', index: 4,  name: 'State Uni',      short: 'College',   icon: '🎓', color: '#c4b5fd', roof: '#6d28d9', x: 902, y: 262, tag: 'Degrees & Study' },
      { id: 'jobs',       index: 5,  name: 'Job Center',     short: 'Jobs',      icon: '📋', color: '#7dd3fc', roof: '#0284c7', x: 902, y: 422, tag: 'Hire & Careers' },
      { id: 'work',       index: 6,  name: 'The Office',     short: 'Work',      icon: '🏢', color: '#cbd5e1', roof: '#334155', x: 892, y: 580, tag: 'Work Shifts' },
      { id: 'bank',       index: 7,  name: 'First Bank',     short: 'Bank',      icon: '🏦', color: '#fde047', roof: '#a16207', x: 632, y: 592, tag: 'Bank & Stocks' },
      { id: 'tech',       index: 8,  name: 'Byte Barn',      short: 'Tech',      icon: '💻', color: '#67e8f9', roof: '#0891b2', x: 368, y: 592, tag: 'Gadgets & E-Bike' },
      { id: 'clothes',    index: 9,  name: 'Threadz Shop',   short: 'Clothes',   icon: '👔', color: '#f9a8d4', roof: '#be185d', x: 108, y: 580, tag: 'Dress Code' },
      { id: 'gym',        index: 10, name: 'SweatBox Gym',   short: 'Gym',       icon: '💪', color: '#fca5a5', roof: '#b91c1c', x: 98,  y: 422, tag: 'Cut Stress' },
      { id: 'voodoo',     index: 11, name: 'Shady Alley',    short: 'Alley',     icon: '🔮', color: '#d8b4fe', roof: '#7e22ce', x: 98,  y: 262, tag: 'Hexes & Lotto' },
    ];
  },

  HOUSING: [
    { id: 'basement', name: "Mom's Basement", rent: 60,  happyBonus: 0,  stressBonus: 0, icon: '🛏️', desc: 'Smells faintly of laundry & regret.' },
    { id: 'studio',   name: 'Cheap Studio',   rent: 150, happyBonus: 10, stressBonus: 2, icon: '🚪', desc: 'Tiny, cozy, questionable radiator.' },
    { id: 'loft',     name: 'Sunny Loft',     rent: 280, happyBonus: 24, stressBonus: 5, icon: '🪟', desc: 'Exposed brick and actual sunlight!' },
    { id: 'condo',    name: 'Luxury Condo',   rent: 460, happyBonus: 42, stressBonus: 8, icon: '🌆', desc: 'Balcony view + gym in the lobby.' },
    { id: 'penthouse',name: 'Sky Penthouse',  rent: 750, happyBonus: 65, stressBonus: 12, icon: '🏰', desc: 'Rooftop tub. You made it.' },
  ],

  CLOTHES: [
    { id: 'rags',     tier: 0, name: 'Freebie Tee',     price: 0,   happy: 0,  icon: '👕', desc: 'Slightly shrunk. Zero respect.' },
    { id: 'casual',   tier: 1, name: 'Neat Casual',     price: 90,  happy: 6,  icon: '🧥', desc: 'Clean jeans & decent sneakers.' },
    { id: 'business', tier: 2, name: 'Crisp Suit',      price: 260, happy: 14, icon: '👔', desc: 'Tailored enough to fake confidence.' },
    { id: 'luxury',   tier: 3, name: 'Designer Drip',   price: 620, happy: 28, icon: '🎩', desc: 'People hold doors open for you.' },
  ],

  DEGREES: [
    { id: 'biz1',  name: 'Junior Trade Cert',    lessons: 2, timeCost: 8,  fee: 60,  eduPoints: 18, icon: '📜', req: null },
    { id: 'cs1',   name: 'Coding Bootcamp',      lessons: 3, timeCost: 9,  fee: 100, eduPoints: 26, icon: '⌨️', req: null },
    { id: 'biz2',  name: 'Business Degree',      lessons: 3, timeCost: 10, fee: 140, eduPoints: 30, icon: '📊', req: 'biz1' },
    { id: 'cs2',   name: 'Computer Science',     lessons: 4, timeCost: 10, fee: 190, eduPoints: 36, icon: '🖥️', req: 'cs1' },
    { id: 'arts',  name: 'Media & Design',       lessons: 3, timeCost: 9,  fee: 120, eduPoints: 24, icon: '🎨', req: null },
    { id: 'mba',   name: 'Executive MBA',        lessons: 4, timeCost: 11, fee: 280, eduPoints: 45, icon: '🏆', req: 'biz2' },
  ],

  JOBS: [
    { id: 'frycook',  title: 'Fry Flipper',         pay: 55,  time: 10, stress: 5,  career: 12, reqEdu: null,   reqExp: 0,  reqClothes: 0, icon: '🍟' },
    { id: 'barista',  title: 'Indie Barista',       pay: 72,  time: 10, stress: 4,  career: 18, reqEdu: null,   reqExp: 2,  reqClothes: 1, icon: '☕' },
    { id: 'clerk',    title: 'Office Assistant',    pay: 95,  time: 10, stress: 5,  career: 28, reqEdu: 'biz1', reqExp: 2,  reqClothes: 1, icon: '📎' },
    { id: 'designer', title: 'Brand Designer',      pay: 135, time: 10, stress: 6,  career: 42, reqEdu: 'arts', reqExp: 4,  reqClothes: 1, icon: '🎨' },
    { id: 'dev',      title: 'Web Developer',       pay: 165, time: 10, stress: 7,  career: 55, reqEdu: 'cs1',  reqExp: 4,  reqClothes: 1, icon: '💻' },
    { id: 'manager',  title: 'Project Manager',     pay: 195, time: 11, stress: 9,  career: 65, reqEdu: 'biz2', reqExp: 7,  reqClothes: 2, icon: '📈' },
    { id: 'arch',     title: 'Senior Architect',    pay: 265, time: 11, stress: 10, career: 82, reqEdu: 'cs2',  reqExp: 10, reqClothes: 2, icon: '🧠' },
    { id: 'exec',     title: 'VP of Synergy',       pay: 360, time: 12, stress: 13, career: 100,reqEdu: 'mba',  reqExp: 14, reqClothes: 3, icon: '👑' },
  ],

  APPLIANCES: [
    { id: 'fridge',   name: 'Mini Fridge',     price: 120, happy: 5,  icon: '🧊', effect: 'Reduces food spoilation & +5 Happy' },
    { id: 'tv',       name: 'Smart TV',        price: 190, happy: 9,  icon: '📺', effect: 'Rest at Home gives +4 bonus Happy' },
    { id: 'coffee',   name: 'Espresso Bot',    price: 240, happy: 8,  icon: '☕', effect: '+4 bonus Time every week!' },
    { id: 'laptop',   name: 'Pro Laptop',      price: 340, happy: 10, icon: '💻', effect: 'Study costs 2 fewer hours!' },
    { id: 'ebike',    name: 'Turbo E-Bike',    price: 310, happy: 12, icon: '🛴', effect: 'Walking costs only 1h per step!' },
    { id: 'watch',    name: 'Chrono Watch',    price: 480, happy: 16, icon: '⌚', effect: 'Pure flex. +16 Happiness & +5 Career' },
  ],

  STOCKS: [
    { id: 'BYTE', name: 'ByteCorp',    price: 100, vol: 0.24, icon: '🚀' },
    { id: 'BUNZ', name: 'BurgerCo',    price: 60,  vol: 0.14, icon: '🍔' },
    { id: 'GOLD', name: 'SafeGold',    price: 140, vol: 0.08, icon: '🥇' },
  ],

  HEXES: [
    { id: 'flattire', name: 'Flat Tire',     price: 95,  icon: '🛞', desc: 'Target loses 10 Time next week.' },
    { id: 'spam',     name: 'Spam Calls',    price: 80,  icon: '📵', desc: 'Target gains +12 Stress next week.' },
    { id: 'renthike', name: 'Surprise Fee',  price: 120, icon: '💸', desc: 'Target pays an instant $110 fine.' },
    { id: 'flu',      name: 'Office Cold',   price: 110, icon: '🤧', desc: 'Target loses 8 Happy & 6 Time next week.' },
  ],

  EVENTS: [
    { title: 'Tax Refund!',        text: 'The IRS blinked first. Receive $140!',                icon: '💵', fx: { cash: 140, happy: 4 } },
    { title: 'Street Taco Regret', text: 'Delicious at 1am, tragic at 6am. -6 Time, -4 Happy.', icon: '🌮', fx: { timeNext: -6, happy: -4 } },
    { title: 'Viral Meme',         text: 'Your cat photo popped off! +10 Happiness.',           icon: '🐱', fx: { happy: 10 } },
    { title: 'Coffee Price Spike', text: 'A latte costs $14 now. Pay $55 for caffeine.',        icon: '☕', fx: { cash: -55, stress: 4 } },
    { title: 'Found $20 x4!',      text: 'Old winter coat came through clutch. +$80!',          icon: '🧥', fx: { cash: 80, happy: 3 } },
    { title: 'Side Gig Bonus',     text: 'A friend needed quick help. +$110 & +1 Exp.',         icon: '🛠️', fx: { cash: 110, exp: 1 } },
    { title: 'Wi-Fi Outage',       text: 'Stared at a wall for 3 hours. +8 Stress.',            icon: '📶', fx: { stress: 8, happy: -3 } },
    { title: 'Sunny Sunday',       text: 'Zero emails, pure vibes. -10 Stress, +6 Happy.',      icon: '☀️', fx: { stress: -10, happy: 6 } },
    { title: 'Parking Ticket',     text: 'Parked 2 inches in the red. Pay $70.',                icon: '🚗', fx: { cash: -70, stress: 3 } },
    { title: 'Free Workshop',      text: 'Learned a handy spreadsheet trick! +2 Exp.',          icon: '📊', fx: { exp: 2, happy: 2 } },
  ],
};
window.GAME_DATA.initLocations();

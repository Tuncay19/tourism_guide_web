'use strict';
// Qaydalara əsaslanan marşrut planlayıcı. Məkan bazasından gün-gün proqram qurur.
// Qeyd: məkanların qiymət və koordinat məlumatı hələ bazada yoxdur, ona görə büdcə yalnız
// "təxmini bölgü" kimi göstərilir, real qiymət hesablanmır.
const { listPlaces, normalize } = require('../places');
const { bad } = require('../http');

const TYPES = ['cultural', 'archaeological', 'nature'];

// Açar sözlər (normalize olunmuş id/ad üzərində axtarılır)
const ARCH_KW = ['qala', 'karvansaray', 'mescid', 'burc', 'turbe', 'medrese', 'hamam', 'qapi', 'kilse', 'abide', 'saray', 'malikane'];
const NATURE_KW = ['bulaq', 'park', 'bag', 'duzu', 'cay', 'gol', 'mese', 'istisu', 'su-'];

const SLOTS = [
  { slot: 'morning', time: '09:30', kind: 'attraction' },
  { slot: 'lunch', time: '13:00', kind: 'meal' },
  { slot: 'afternoon', time: '15:00', kind: 'attraction' },
  { slot: 'evening', time: '17:30', kind: 'attraction' },
  { slot: 'dinner', time: '19:30', kind: 'meal' }
];

function detectCities(to) {
  const t = normalize(to);
  const hasS = /susa|shusha|шуша/.test(t) || /suca/.test(t);
  const hasX = /xankendi|khankendi|ханкенди|stepanakert/.test(t);
  if (hasS && !hasX) return ['susa'];
  if (hasX && !hasS) return ['xankendi'];
  return ['xankendi', 'susa'];
}

function parseBudget(v) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0 || n > 1e7) throw bad('VALIDATION', 'budget must be a positive number');
  return n;
}

function intIn(v, min, max, field) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad('VALIDATION', `${field} must be an integer between ${min} and ${max}`, { field });
  return n;
}

// Daha zəngin məlumatı olan (şəkil, telefon, real təsvir) məkanlar öndə
function score(p) {
  return (p.img ? 2 : 0) + (p.phones.length || p.instagram || p.tiktok ? 1 : 0) + (p.desc.AZ && p.desc.AZ.length > 80 ? 1 : 0);
}
const ranked = list => [...list].sort((a, b) => score(b) - score(a));
const matches = (p, kws) => { const t = normalize(p.id + ' ' + (p.name.AZ || '')); return kws.some(k => t.includes(k)); };

function attractionPool(city, type) {
  const landmarks = listPlaces({ category: 'landmarks', city, limit: 500 }).items;
  const parks = listPlaces({ category: 'parks', city, limit: 500 }).items;
  let main, rest;
  if (type === 'archaeological') { main = landmarks.filter(p => matches(p, ARCH_KW)); rest = landmarks.filter(p => !main.includes(p)); }
  else if (type === 'nature') { main = [...parks, ...landmarks.filter(p => matches(p, NATURE_KW))]; rest = landmarks.filter(p => !main.includes(p)); }
  else { main = landmarks; rest = parks; }
  return [...ranked(main), ...ranked(rest)];
}

const summary = p => ({ id: p.id, category: p.category, city: p.city, name: p.name, short: p.short, img: p.img });

function createCycler(list) {
  let i = 0;
  return () => (list.length ? list[i++ % list.length] : null);
}

function buildPlan(input) {
  const days = intIn(input.days, 1, 14, 'days');
  const people = intIn(input.people, 1, 30, 'people');
  const type = TYPES.includes(input.type) ? input.type : 'cultural';
  const budget = parseBudget(input.budget);
  const cities = detectCities(input.to);

  // Günləri şəhərlərə böl (hər iki şəhər seçilibsə: əvvəl Xankəndi, sonra Şuşa)
  const dayCity = Array.from({ length: days }, (_, i) =>
    cities.length === 1 ? cities[0] : (i < Math.ceil(days / 2) ? cities[0] : cities[1]));

  const state = {};
  for (const c of new Set(dayCity)) {
    state[c] = {
      attractions: createCycler(attractionPool(c, type)),
      meals: createCycler(ranked(listPlaces({ category: 'restaurants', city: c, limit: 500 }).items)),
      hotel: ranked(listPlaces({ category: 'hotels', city: c, limit: 500 }).items)[0] || null
    };
  }

  const notes = [];
  const plan = dayCity.map((city, i) => {
    const s = state[city];
    const schedule = SLOTS.map(sl => {
      const place = sl.kind === 'meal' ? s.meals() : s.attractions();
      return place ? { slot: sl.slot, time: sl.time, kind: sl.kind, place: summary(place) } : null;
    }).filter(Boolean);
    const lastDay = i === days - 1;
    return { day: i + 1, city, schedule, stay: !lastDay && s.hotel ? summary(s.hotel) : null };
  });

  if (type === 'archaeological') notes.push('ARCHAEOLOGICAL_LIMITED_DATA'); // bazada xüsusi arxeoloji işarə yoxdur
  if (days > 1 && Object.values(state).some(s => !s.hotel)) notes.push('NO_HOTEL_DATA');

  let budgetInfo = null;
  if (budget) {
    const share = { accommodation: 0.4, food: 0.3, transport: 0.2, other: 0.1 };
    const alloc = {};
    for (const [k, v] of Object.entries(share)) alloc[k] = Math.round(budget * v * 100) / 100;
    budgetInfo = {
      currency: 'AZN', total: budget, people, perPerson: Math.round(budget / people * 100) / 100,
      perPersonPerDay: Math.round(budget / people / days * 100) / 100, allocation: alloc, isEstimate: true
    };
  }

  return {
    params: { from: String(input.from || '').slice(0, 80), to: String(input.to || '').slice(0, 80), days, people, type, budget },
    cities: [...new Set(dayCity)], days: plan, budget: budgetInfo, notes
  };
}

module.exports = { buildPlan, TYPES };

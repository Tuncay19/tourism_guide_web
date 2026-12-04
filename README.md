# AzTurizm Guide

Qarabağ regionu (Xankəndi və Şuşa) üçün turizm platforması: veb sayt + REST API. API gələcəkdə mobil tətbiq üçün də istifadə olunacaq.

```
az_tourism_guide/
├── backend/     Node.js API + SQLite (qeydiyyat, məkanlar, axtarış, SOS, abunəlik, Sİ marşrut, çat, admin)
├── frontend/    veb sayt (HTML/CSS/JS, 3 dil: AZ/ENG/RU)
├── scripts/     kök üçün köməkçi skriptlər
└── package.json kökdən hər ikisini idarə edən komandalar
```

## Sürətli başlanğıc
Tələb: **Node.js 22.13+** (`node -v` ilə yoxlayın). `npm install` lazım deyil.

```bash
cp backend/.env.example backend/.env       # Windows: copy backend\.env.example backend\.env
cp frontend/.env.example frontend/.env     # Windows: copy frontend\.env.example frontend\.env
npm start
```
- Sayt: http://localhost:5173
- API:  http://localhost:3000/api/health

`.env` fayllarını yaratmasanız da standart ayarlarla işləyir. Dayandırmaq: `Ctrl + C`.

## Komandalar (kökdən)
| Komanda | Nə edir |
|---|---|
| `npm start` | backend + frontend birlikdə |
| `npm run backend` / `npm run frontend` | yalnız biri |
| `npm test` | backend testləri |
| `npm run seed` | məkan bazasını `backend/seed/`-dən sıfırdan yükləyir (admin dəyişikliklərini silir) |

## Ətraflı
- API, mühit dəyişənləri, məhdudiyyətlər: [backend/README.md](backend/README.md)
- Quruluş, tərcümələr, API ünvanı: [frontend/README.md](frontend/README.md)

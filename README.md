# AzTurizm Guide: Qarabağ turizm platforması

Xankəndi və Şuşa üçün turizm saytı. Frontend + REST API (gələcək mobil tətbiq eyni API-ni istifadə edəcək).

## İşə salmaq

Tələb: **Node.js 22.13+** (npm install lazım DEYİL, heç bir xarici paket yoxdur).

```bash
cp .env.example .env     # istəyə görə düzəldin
npm start                # http://localhost:3000
npm test                 # API testləri
```
İlk açılışda baza (`data/azturizm.db`) yaranır və `seed/` qovluğundakı 179 məkan yüklənir.

## Production-dan əvvəl mütləq
- `NODE_ENV=production` və güclü `JWT_SECRET` (`openssl rand -hex 32`)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` təyin edin (ilk admin hesabı)
- HTTPS (nginx/Caddy arxasında), proxy varsa `TRUST_PROXY=true`
- `CORS_ORIGINS`-i öz domeninizlə məhdudlaşdırın
- Real ödəniş şlüzü qoşun (aşağıya baxın)

## Qovluqlar
```
server.js            giriş nöqtəsi
src/                 config, db (SQLite), auth (scrypt + JWT), places, routes/, services/routePlanner.js
public/              frontend (index.html, js/api.js, js/app.js, images/)
seed/                köhnə data.js / data-susa.js (ilkin məlumat)
data/missing-images.txt   faylı olmayan şəkillərin siyahısı
test/                API testləri
```

## Frontend funksiyaları və arxasındakı API
| Funksiya | API |
|---|---|
| Ana səhifə (say, seçilmiş məkanlar) | `GET /api/home` |
| Kateqoriya siyahısı, detal | `GET /api/places?category=&city=`, `GET /api/places/:id` |
| Axtarış (diakritiksiz: "susa" → Şuşa) | `GET /api/places?q=` |
| Qeydiyyat / giriş / çıxış | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Dil və tema hesabda saxlanır | `PATCH /api/auth/preferences` |
| Hesabı sil | `DELETE /api/auth/me` |
| SOS | `POST /api/sos` |
| Abunəlik | `GET /api/plans`, `POST /api/subscription`, `GET/DELETE /api/subscription` |
| Sİ marşrut | `POST /api/ai/route`, `GET /api/ai/routes` |
| Kömək mərkəzi (çat) | `GET/POST /api/support/messages` |
| Admin | `/api/admin/*` (məkan CRUD, SOS qeydləri, çat cavabları, statistika) |

Cavab formatı: uğurda JSON, xətada `{ "error": { "code", "message" } }`. Autentifikasiya: `Authorization: Bearer <token>`.
Mobil tətbiq üçün `?lang=ENG` verilərsə `name/short/desc` tək mətn kimi qayıdır.

Yeni məkan əlavə etmək: admin hesabı ilə `POST /api/admin/places` (artıq `data.js` redaktə etmək lazım deyil).
Seed-i sıfırdan yükləmək: `npm run seed` (admin dəyişikliklərini silir!).

## Vacib məhdudiyyətlər (dürüst qeydlər)
1. **SOS real təcili xidmətə zəng etmir.** Backend hadisəni (yer məlumatı ilə) qeydə alır; zəngi telefon edir (`tel:103`). Server cavab verməsə də zəng edilir. Qeydləri izləyən operator prosesi sizdə qurulmalıdır.
2. **Ödəniş yoxdur.** `PAYMENT_MODE=demo` olduqda abunəlik ödənişsiz aktivləşir (yalnız test). Real istifadə üçün Kapital Bank/Epoint kimi şlüz inteqrasiyası lazımdır; hazırda `PAYMENT_MODE=disabled` 501 qaytarır.
3. **Sİ marşrut qaydalara əsaslanır, LLM deyil.** Məkan bazasından gün-gün proqram qurur. Bazada qiymət və koordinat olmadığı üçün büdcə yalnız *təxmini bölgü* kimi göstərilir. "Arxeoloji" növü üçün xüsusi işarə yoxdur (açar sözlərlə təxmin olunur və istifadəçiyə qeyd edilir).
4. Şəkli olmayan 88 şəkil faylı var (`data/missing-images.txt`); onlar bazaya yazılmayıb, sayt placeholder göstərir. Faylları `public/images/`-ə əlavə edib admin API ilə `img/gallery` yeniləyin.
5. 57 məkanın təsviri hələ ümumi şablon mətndir ("Xankəndidə restoran və ya kafe").
6. Sessiya tokeni 7 gündür, refresh token yoxdur. Rate limit yaddaşdadır (bir server üçün).
7. `REQUIRE_SUBSCRIPTION_FOR_AI=true` etsəniz Sİ marşrut yalnız premium abunəlikdə işləyir (hazırda hamıya açıqdır, əvvəlki frontend kimi).

## Mobil tətbiqə keçid
API artıq token əsaslıdır və CORS açıqdır. Frontend-dəki `public/js/api.js` eyni məntiqlə React Native/Flutter-ə köçürülə bilər; `window.AZTURIZM_API_BASE` ilə API ünvanı dəyişir.

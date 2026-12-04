# Frontend: AzTurizm Guide veb saytı

Heç bir build addımı və xarici paket yoxdur: sadə HTML + CSS + JavaScript.

## İşə salmaq
```bash
cp .env.example .env     # Windows: copy .env.example .env
npm start                # http://localhost:5173
```
Sayt məlumatı backend API-dən alır, ona görə backend də işləməlidir (`../backend`, standart `http://localhost:3000`).
Hər ikisini birlikdə qaldırmaq üçün layihənin kökündə `npm start` yazın.

## Struktur
```
index.html        səhifələr və pəncərələr (HTML)
css/style.css     bütün üslublar (açıq/tünd tema daxil)
js/config.js      API ünvanı ayarı
js/api.js         API müştərisi (token, xəta idarəsi)
js/app.js         sayt məntiqi, 3 dilli tərcümələr (AZ/ENG/RU)
images/           məkan şəkilləri, placeholder.svg
serve.js          development üçün statik server (.env oxuyur)
.env.example      PORT və API_URL
```

## API ünvanını dəyişmək
- **Development:** `.env` faylında `API_URL=...` (`serve.js` onu `js/config.js`-ə yazır).
- **Production (statik hostinq):** `js/config.js` faylında `window.AZTURIZM_API_BASE = 'https://api.sizin-domen.az';`
  və backend-in `CORS_ORIGINS` ayarına saytınızın ünvanını əlavə edin.

## Yeni dil və ya mətn əlavə etmək
`js/app.js`-in başındakı `translations` obyektində `AZ`, `ENG`, `RU` bölmələrinə eyni açarı əlavə edin,
HTML-də elementə `data-i18n="açar"` yazın.

## Google ilə giriş
Düymə `index.html`-də Google-un skripti ilə çəkilir (`js/app.js` → `initGoogle`). Client ID backend-dən (`/api/auth/config`) gəlir, frontend-də heç nə yazmaq lazım deyil. Qurulum: `../backend/README.md`.

## Şəkillər
Məkan şəkilləri `images/` qovluğundadır. Şəkli olmayan məkanlar üçün `images/placeholder.svg` göstərilir.
Hansı şəkil fayllarının çatışmadığını `../backend/data/missing-images.txt` göstərir.

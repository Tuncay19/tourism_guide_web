# Admin API

Admin panelinin istifadə edəcəyi bütün `/api/admin/*` marşrutları. Hamısı **giriş + admin rolu** tələb edir.

## Ümumi qaydalar
- **Giriş:** admin hesabı ilə `POST /api/auth/login` → cavabdakı `token` hər sorğuda `Authorization: Bearer <token>` başlığında göndərilir.
  İlk admin hesabı `backend/.env`-dəki `ADMIN_EMAIL` / `ADMIN_PASSWORD` ilə server açılanda yaranır. Sonrakı adminlər: istifadəçini `PATCH /api/admin/users/:id {"role":"admin"}` ilə admin edin.
- **Rol hər sorğuda bazadan yoxlanır**, yəni adminlikdən çıxarılan və ya bloklanan şəxsin köhnə tokeni dərhal işləməz.
- **Siyahılar:** `?limit=50&offset=0` ilə səhifələnir, cavab `{ items, total, limit, offset }` formatındadır (standart `limit` 50, maksimum 200; məkanlar üçün 500).
- **Xəta:** `{ "error": { "code": "...", "message": "...", "details": ... } }`. Status kodları: 400 yanlış sorğu, 401 giriş yoxdur, 403 admin deyil, 404 tapılmadı, 409 ziddiyyət, 413 fayl çox böyük, 415 yanlış fayl tipi.
- **Əməliyyat jurnalı:** dəyişdirən hər əməliyyat avtomatik `GET /api/admin/audit`-ə yazılır.

## Dashboard
| Marşrut | Nə qaytarır |
|---|---|
| `GET /api/admin/stats` | `users` (total, admins, disabled, google, last7d, last30d), `places` (total, active, inactive, byCity), `subscriptions` (active, byPlan), `sos` (new, handled, last24h), `support` (threads, open, unanswered), `routes` (total, last7d) |
| `GET /api/admin/stats/timeseries?days=30` | qrafik üçün: `{ days:["2026-12-01",...], users:[..], sos:[..], routes:[..] }` (1-90 gün, UTC) |

## İstifadəçilər
| Marşrut | Təsvir |
|---|---|
| `GET /api/admin/users` | Filtrlər: `q` (ad/e-poçt), `role=user\|admin`, `disabled=1\|0`, `subscribed=1\|0`; sıralama: `sort=createdAt\|name\|email`, `dir=asc\|desc` |
| `GET /api/admin/users/:id` | `user`, `subscriptions` (tarixçə), `counts` (routePlans, sosEvents, supportMessages) |
| `PATCH /api/admin/users/:id` | `{ name?, role?, disabled? }`. `disabled:true` hesabı bloklayır (giriş və mövcud token dərhal 403 `ACCOUNT_DISABLED` alır) |
| `DELETE /api/admin/users/:id` | Hesabı və məlumatlarını silir. Admin hesabı əvvəlcə `user` rolu edilməlidir (409 `DEMOTE_FIRST`) |
| `POST /api/admin/users/:id/subscription` | Abunəliyi əl ilə ver: `{ plan:"basic\|premium", days? }` (qiymət 0, `payment_ref` = `admin-grant-<adminId>`) |
| `DELETE /api/admin/users/:id/subscription` | Aktiv abunəliyi ləğv et |

Özünüzü bloklamaq, silmək və ya rolunuzu dəyişmək olmaz (400 `CANNOT_CHANGE_SELF`).
İstifadəçi obyekti: `{ id, name, email, role, lang, theme, disabled, createdAt, google, hasPassword, plan, planExpiresAt }`. Parol hash-i heç vaxt qaytarılmır.

## Abunəliklər
`GET /api/admin/subscriptions?state=active|expired|cancelled|replaced&plan=basic|premium`
`expired` = müddəti bitmiş, amma statusu hələ "active" qalmış. Hər sətirdə `userName`, `userEmail`, `priceAzn`, `paymentRef`, `startedAt`, `expiresAt` var.

## Məkanlar
| Marşrut | Təsvir |
|---|---|
| `GET /api/admin/places` | Filtrlər: `category`, `city`, `q`, `active=0\|1`, `featured=1`. Aktiv olmayanlar da görünür |
| `GET /api/admin/places/:id` | Tək məkan (aktiv olmayan da) |
| `POST /api/admin/places` | Yeni məkan (aşağıdakı nümunə) |
| `PATCH /api/admin/places/:id` | Yalnız göndərilən sahələr dəyişir (`PUT` də eyni işləyir) |
| `DELETE /api/admin/places/:id` | Sil. Silmək əvəzinə `{ "active": false }` ilə gizlətmək daha təhlükəsizdir |
| `POST /api/admin/places/reorder` | `{ ids:["a","b","c"] }`: eyni kateqoriya və şəhərdəki məkanların yeni sırası; digərlərinin mövqeyi dəyişmir |

Məkan sahələri: `id` (kiçik hərf, rəqəm, `-`), `category` (`restaurants|hotels|parks|beauty|landmarks|shops`), `city` (`xankendi|susa`),
`name`, `short`, `desc` (hər biri `{AZ, ENG, RU}`; `AZ` məcburidir), `img`, `gallery`, `phones`, `instagram`, `tiktok`, `lat`, `lng`,
`featured` + `featured_order` (ana səhifədə göstərilənlər), `active`, `sort`.
```json
POST /api/admin/places
{ "id": "susa-yeni-kafe", "category": "restaurants", "city": "susa",
  "name": { "AZ": "Yeni Kafe", "ENG": "New Cafe", "RU": "Новое кафе" },
  "desc": { "AZ": "Şuşa mərkəzində kafe." }, "phones": ["+994 50 000 00 00"],
  "img": "images/uploads/yeni-kafe-1a2b3c4d5e.jpg" }
```

## Şəkil yükləmə
| Marşrut | Təsvir |
|---|---|
| `POST /api/admin/uploads?name=zefer-parki` | **Xam fayl** göndərilir (JSON yox): `Content-Type: image/jpeg\|png\|webp`, body = faylın özü. Maksimum 8 MB. Cavab: `{ path:"images/uploads/zefer-parki-1a2b3c4d5e.jpg", size, type }` |
| `GET /api/admin/uploads` | Yüklənmişlər, hər birində `usedBy` (hansı məkanlarda istifadə olunur) |
| `DELETE /api/admin/uploads/:file` | Sil. Məkanda istifadə olunursa 409 `IN_USE` və `details.places` |

Axın: şəkli yüklə → qaytarılan `path`-i məkanın `img` və ya `gallery` sahəsinə yaz (`PATCH /api/admin/places/:id`).
Fayl tipi başlığa yox, faylın içindəki imzaya görə yoxlanılır. Fayllar `frontend/images/uploads/` qovluğuna düşür;
frontend ayrı hostinqdə yerləşdiriləndə həmin qovluq da yerləşdirilməlidir.
```bash
curl -X POST "http://localhost:3000/api/admin/uploads?name=kafe" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: image/jpeg" --data-binary @kafe.jpg
```

## SOS qeydləri
| Marşrut | Təsvir |
|---|---|
| `GET /api/admin/sos?status=new\|handled` | Hər sətirdə `userName`, `userEmail` (giriş edibsə), `lat`, `lng`, `accuracy`, `mapUrl` (Google Maps linki) |
| `GET /api/admin/sos/:id` | Tək qeyd |
| `PATCH /api/admin/sos/:id` | `{ status: "handled" \| "new" }` |

Qeyd: SOS düyməsi yalnız hadisəni qeydə alır, təcili xidmətə zəng etmir. Qeydləri izləyən operator prosesi sizdə qurulmalıdır.

## Dəstək söhbətləri
| Marşrut | Təsvir |
|---|---|
| `GET /api/admin/support/threads` | Filtrlər: `status=open\|closed`, `unanswered=1` (cavab gözləyənlər). Hər sətirdə `awaitingReply`, `lastText`, `lastAt`, `userName`, `userEmail` |
| `GET /api/admin/support/threads/:id` | Bütün mesajlar, `status`, `user` (giriş edibsə). `:id` = `threadId` (məs. `u12` və ya `a:abc...`) |
| `POST /api/admin/support/threads/:id/reply` | `{ text }`: operator cavabı (sayt 8 saniyədən bir yoxlayır) |
| `PATCH /api/admin/support/threads/:id` | `{ status: "closed" \| "open" }`. Bağlı söhbətə istifadəçi yenə yazsa, avtomatik yenidən açılır |

"Cavab gözləyir" = sonuncu *insan* mesajı istifadəçidəndir (botun avtomatik cavabı sayılmır).

## Digər
| Marşrut | Təsvir |
|---|---|
| `GET /api/admin/audit?action=place&adminId=1` | Əməliyyat jurnalı. `action` tam ad (`place.update`) və ya prefiks (`place`) ola bilər. Hər sətirdə `adminEmail`, `action`, `target`, `details`, `createdAt` |
| `GET /api/admin/routes` | Sİ marşrut tarixçəsi (kim nə axtarıb), yalnız oxumaq üçün |

Jurnaldakı `action` dəyərləri: `user.update`, `user.delete`, `subscription.grant`, `subscription.cancel`, `place.create`, `place.update`,
`place.delete`, `place.reorder`, `upload.create`, `upload.delete`, `sos.status`, `support.reply`, `support.status`.

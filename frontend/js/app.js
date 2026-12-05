/* AzTurizm Guide - frontend məntiqi (backend API ilə işləyir) */

const IMG_FALLBACK = 'images/placeholder.svg';

let currentLang = 'AZ';
let isLoggedIn = false;
let currentUser = null;
let currentSub = null;
let authMode = 'register';
let currentPageId = 'p1_home';
let detailReturnPage = 'p1_home';
let profileReturnPage = 'p1_home';
let sosInterval = null;
let selectedPlan = 'premium';
let googleClientId = null;
let googleReady = false;
let homeData = null;
let currentList = { items: null, title: '' };   // açıq kateqoriya/axtarış siyahısı
let currentDetail = null;
let lastRoute = null;
let listReq = 0;
let searchTimer = null;
let chatPoll = null;
let chatLastId = 0;
const placeCache = new Map();

// ===================== TƏRCÜMƏLƏR =====================
const translations = {
  AZ: {
    nav_home: "Ana Səhifə", nav_explore: "Kəşf Et", nav_ai: "Sİ Marşrut",
    hero_title: "Azərbaycanı kəşf etməyin ən etibarlı yolu",
    hero_desc: "Tarixi məkanlar, restoranlar, otellər və xüsusi marşrutlar tək bir platformada.",
    stat_restaurants: "Restoranlar", stat_hotels: "Hotellər",
    hero_btn: "Kəşf etməyə başla", stat_landmarks: "Tarixi məkanlar", stat_cities: "Şəhərlər", city_xankendi: "Xankəndi", city_susa: "Şuşa", feat_xankendi: "📍 Xankəndinin məşhur məkanları", feat_susa: "🏰 Şuşanın məşhur məkanları", see_all: "Hamısına bax →",
    cat_restaurants: "Restoranlar", cat_hotels: "Hotellər", cat_parks: "Parklar", cat_beauty: "Gözəllik Salonları", cat_landmarks: "Tarixi və Mədəni Məkanlar",
    cats_xankendi: "📍 Xankəndi üzrə Kateqoriyalar", cats_susa: "🏰 Şuşa üzrə Kateqoriyalar",
    ph_search: "Axtarış edin...", search_results: "Axtarış nəticələri", no_places: "Bu kateqoriyada hələ ki məkan əlavə edilməyib.", no_results: "Heç nə tapılmadı.", loading: "Yüklənir...",
    err_network: "Serverlə əlaqə qurulmadı. İnterneti yoxlayıb yenidən cəhd edin.", err_generic: "Xəta baş verdi. Bir az sonra yenidən cəhd edin.", err_rate: "Çox sayda sorğu göndərildi, bir az gözləyin.",
    auth_name: "Ad və soyad", auth_email: "E-poçt", auth_password: "Parol", auth_no_account: "Hesabın yoxdur?", auth_have_account: "Artıq hesabın var?", auth_err_fields: "Bütün xanaları doldurun.", auth_err_email: "E-poçt ünvanı düzgün deyil.", auth_err_pass: "Parol ən azı 6 simvol olmalıdır.", auth_err_noacc: "Bu e-poçt ilə hesab tapılmadı. Əvvəlcə qeydiyyatdan keçin.",
    auth_err_invalid: "E-poçt və ya parol yanlışdır.", auth_or: "və ya", auth_err_google: "Google ilə giriş alınmadı. Yenidən cəhd edin.", auth_err_disabled: "Bu hesab bloklanıb. Dəstək ilə əlaqə saxlayın.", auth_err_taken: "Bu e-poçt artıq qeydiyyatdan keçib.",
    btn_login: "Daxil ol", btn_register: "Qeydiyyat keç", btn_back: "← Geri",
    btn_services: "Menyu / Xidmətlər", btn_contact: "Əlaqə Nömrəsi",
    ai_title: "🤖 Sİ Marşrut Planlayıcı", lbl_from: "Hardan:", lbl_to: "Haraya:",
    lbl_days: "Neçə günlük:", lbl_people: "Neçə nəfər:", lbl_type: "Hansı Turizm Növü:",
    opt_cultural: "Mədəni & Tarixi", opt_archaeological: "Arxeoloji", opt_nature: "Təbiət & İstirahət",
    lbl_budget: "Nə qədər büdcə (AZN):", btn_create_route: "Marşrut Yarat", ai_new: "Yeni marşrut", ai_creating: "Hazırlanır...",
    ai_result_title: "Marşrutunuz hazırdır", ai_day: "Gün", ai_stay: "Gecələmə", ai_budget: "Təxmini büdcə bölgüsü",
    ai_per_person_day: "Adambaşı gündə ≈ {n} AZN", ai_budget_note: "Bu yalnız təxmini bölgüdür: məkanların real qiymətləri sistemdə hələ yoxdur.",
    ai_note_arch: "Arxeoloji məkanlar üçün məlumat məhduddur, marşrut tarixi məkanlar əsasında hazırlanıb.",
    ai_note_hotel: "Bu şəhər üçün otel məlumatı tapılmadı.", ai_err_input: "Daxil etdiyiniz məlumatları yoxlayın (gün: 1-14, nəfər: 1-30).",
    slot_morning: "Səhər", slot_lunch: "Nahar", slot_afternoon: "Gündüz", slot_evening: "Axşam", slot_dinner: "Şam yeməyi",
    bud_accommodation: "Yerləşmə", bud_food: "Yemək", bud_transport: "Nəqliyyat", bud_other: "Digər",
    btn_exit: "🚪 Çıxış", btn_delete_acc: "🗑️ Hesabı sil",
    btn_cancel: "Ləğv et", btn_confirm: "Təsdiqlə", sub_title: "⭐ Abunəlik Bölməsi",
    sub_desc: "Digər səhifələrə keçmək üçün abunəlik paketi seçin.",
    plan_cheap_title: "Ucuz Abunəlik Paketi", plan_exp_title: "Bahalı Abunəlik (Sİ Marşrut)", per_month: "/ ay",
    menu_sub: "⭐ Abunəlik", sub_login_required: "Abunə olmaq üçün əvvəlcə daxil olun.", sub_activated: "Təbrik edirik! Abunəliyiniz aktivləşdirildi.",
    sub_current: "Aktiv paket: {plan} ({date} tarixinədək)", sub_none: "Aktiv abunəliyiniz yoxdur.", sub_pay_unavailable: "Ödəniş sistemi hələ aktiv deyil.",
    btn_subscribe: "Abunə Ol", chat_welcome: "Salam! 👋 Sualınızı bizə yazın, sizə kömək etməkdən şad olarıq.",
    chat_welcome_user: "Salam, {name}! 👋 Sualınızı bizə yazın, sizə kömək etməkdən şad olarıq.",
    btn_send: "Göndər", btn_close: "Bağla", del_title: "Hesabınızı silməkdən əminsiniz?",
    del_desc: "Bu əməliyyat geri qaytarıla bilməz və bütün məlumatlarınız silinəcəkdir.",
    btn_no: "Xeyr, ləğv et", btn_yes: "Bəli, sil", acc_deleted: "Hesabınız uğurla silindi.",
    sos_title: "🚨 103 SOS Çağırış", sos_desc: "Sayım bitəndən sonra bu hissə aktiv olur.",
    sos_locating: "Yeriniz müəyyən edilir...", sos_calling: "{number} nömrəsi yığılır...", sos_manual: "Zəng açılmasa, {number} nömrəsini əl ilə yığın (vahid təcili xidmət: {unified})."
  },
  ENG: {
    nav_home: "Home", nav_explore: "Explore", nav_ai: "AI Route",
    hero_title: "The most reliable way to explore Azerbaijan",
    hero_desc: "Historical places, restaurants, hotels, and custom routes all in one platform.",
    stat_restaurants: "Restaurants", stat_hotels: "Hotels",
    hero_btn: "Start exploring", stat_landmarks: "Historic places", stat_cities: "Cities", city_xankendi: "Khankendi", city_susa: "Shusha", feat_xankendi: "📍 Famous places in Khankendi", feat_susa: "🏰 Famous places in Shusha", see_all: "See all →",
    cat_restaurants: "Restaurants", cat_hotels: "Hotels", cat_parks: "Parks", cat_beauty: "Beauty Salons", cat_landmarks: "Historical & Cultural Places",
    cats_xankendi: "📍 Categories in Khankendi", cats_susa: "🏰 Categories in Shusha",
    ph_search: "Search...", search_results: "Search results", no_places: "No places have been added to this category yet.", no_results: "Nothing found.", loading: "Loading...",
    err_network: "Could not reach the server. Check your connection and try again.", err_generic: "Something went wrong. Please try again later.", err_rate: "Too many requests, please wait a moment.",
    auth_name: "Full name", auth_email: "E-mail", auth_password: "Password", auth_no_account: "Don't have an account?", auth_have_account: "Already have an account?", auth_err_fields: "Please fill in all fields.", auth_err_email: "The e-mail address is not valid.", auth_err_pass: "The password must be at least 6 characters.", auth_err_noacc: "No account found with this e-mail. Please register first.",
    auth_err_invalid: "E-mail or password is incorrect.", auth_or: "or", auth_err_google: "Google sign-in failed. Please try again.", auth_err_disabled: "This account has been blocked. Please contact support.", auth_err_taken: "This e-mail is already registered.",
    btn_login: "Log In", btn_register: "Register", btn_back: "← Back",
    btn_services: "Menu / Services", btn_contact: "Contact Number",
    ai_title: "🤖 AI Route Planner", lbl_from: "From:", lbl_to: "To:",
    lbl_days: "Number of days:", lbl_people: "Number of people:", lbl_type: "Tourism Type:",
    opt_cultural: "Cultural & Historical", opt_archaeological: "Archaeological", opt_nature: "Nature & Leisure",
    lbl_budget: "Budget (AZN):", btn_create_route: "Create Route", ai_new: "New route", ai_creating: "Creating...",
    ai_result_title: "Your route is ready", ai_day: "Day", ai_stay: "Overnight stay", ai_budget: "Estimated budget split",
    ai_per_person_day: "Per person per day ≈ {n} AZN", ai_budget_note: "This is only an estimate: real prices of places are not in the system yet.",
    ai_note_arch: "Data for archaeological sites is limited, so the route is based on historical places.",
    ai_note_hotel: "No hotel data found for this city.", ai_err_input: "Please check your input (days: 1-14, people: 1-30).",
    slot_morning: "Morning", slot_lunch: "Lunch", slot_afternoon: "Afternoon", slot_evening: "Evening", slot_dinner: "Dinner",
    bud_accommodation: "Accommodation", bud_food: "Food", bud_transport: "Transport", bud_other: "Other",
    btn_exit: "🚪 Exit", btn_delete_acc: "🗑️ Delete account",
    btn_cancel: "Cancel", btn_confirm: "Confirm", sub_title: "⭐ Subscription Section",
    sub_desc: "Select a subscription plan to access other pages.",
    plan_cheap_title: "Basic Plan", plan_exp_title: "Premium Plan (AI Route)", per_month: "/ month",
    menu_sub: "⭐ Subscription", sub_login_required: "Please log in to subscribe.", sub_activated: "Subscription activated successfully!",
    sub_current: "Active plan: {plan} (until {date})", sub_none: "You have no active subscription.", sub_pay_unavailable: "Payment is not available yet.",
    btn_subscribe: "Subscribe", chat_welcome: "Hello! 👋 Send us your question, we will be glad to help you.",
    chat_welcome_user: "Hello, {name}! 👋 Send us your question, we will be glad to help you.",
    btn_send: "Send", btn_close: "Close", del_title: "Are you sure you want to delete your account?",
    del_desc: "This action cannot be undone and all your data will be erased.",
    btn_no: "No, cancel", btn_yes: "Yes, delete", acc_deleted: "Your account has been deleted.",
    sos_title: "🚨 103 SOS Call", sos_desc: "This part becomes active when the countdown ends.",
    sos_locating: "Getting your location...", sos_calling: "Dialing {number}...", sos_manual: "If the call does not start, dial {number} manually (single emergency number: {unified})."
  },
  RU: {
    nav_home: "Главная", nav_explore: "Обзор", nav_ai: "ИИ Маршрут",
    hero_title: "Самый надежный способ исследовать Азербайджан",
    hero_desc: "Исторические места, рестораны, отели и персональные маршруты на одной платформе.",
    stat_restaurants: "Рестораны", stat_hotels: "Отели",
    hero_btn: "Начать", stat_landmarks: "Исторические места", stat_cities: "Города", city_xankendi: "Ханкенди", city_susa: "Шуша", feat_xankendi: "📍 Известные места Ханкенди", feat_susa: "🏰 Известные места Шуши", see_all: "Смотреть все →",
    cat_restaurants: "Рестораны", cat_hotels: "Отели", cat_parks: "Парки", cat_beauty: "Салоны красоты", cat_landmarks: "Исторические и культурные места",
    cats_xankendi: "📍 Категории в Ханкенди", cats_susa: "🏰 Категории в Шуше",
    ph_search: "Поиск...", search_results: "Результаты поиска", no_places: "В этой категории пока нет мест.", no_results: "Ничего не найдено.", loading: "Загрузка...",
    err_network: "Нет связи с сервером. Проверьте соединение и повторите попытку.", err_generic: "Произошла ошибка. Повторите попытку позже.", err_rate: "Слишком много запросов, подождите.",
    auth_name: "Имя и фамилия", auth_email: "Эл. почта", auth_password: "Пароль", auth_no_account: "Нет аккаунта?", auth_have_account: "Уже есть аккаунт?", auth_err_fields: "Заполните все поля.", auth_err_email: "Неверный адрес эл. почты.", auth_err_pass: "Пароль должен содержать не менее 6 символов.", auth_err_noacc: "Аккаунт с этой почтой не найден. Сначала зарегистрируйтесь.",
    auth_err_invalid: "Неверная почта или пароль.", auth_or: "или", auth_err_google: "Не удалось войти через Google. Повторите попытку.", auth_err_disabled: "Этот аккаунт заблокирован. Свяжитесь с поддержкой.", auth_err_taken: "Эта почта уже зарегистрирована.",
    btn_login: "Войти", btn_register: "Регистрация", btn_back: "← Назад",
    btn_services: "Меню / Услуги", btn_contact: "Контактный номер",
    ai_title: "🤖 ИИ Планировщик маршрута", lbl_from: "Откуда:", lbl_to: "Куда:",
    lbl_days: "Количество дней:", lbl_people: "Количество человек:", lbl_type: "Тип туризма:",
    opt_cultural: "Культурный и исторический", opt_archaeological: "Археологический", opt_nature: "Природа и отдых",
    lbl_budget: "Бюджет (AZN):", btn_create_route: "Создать маршрут", ai_new: "Новый маршрут", ai_creating: "Создаём...",
    ai_result_title: "Ваш маршрут готов", ai_day: "День", ai_stay: "Ночлег", ai_budget: "Примерное распределение бюджета",
    ai_per_person_day: "На человека в день ≈ {n} AZN", ai_budget_note: "Это лишь оценка: реальных цен мест в системе пока нет.",
    ai_note_arch: "Данных об археологических объектах мало, маршрут составлен по историческим местам.",
    ai_note_hotel: "Для этого города нет данных об отелях.", ai_err_input: "Проверьте данные (дней: 1-14, человек: 1-30).",
    slot_morning: "Утро", slot_lunch: "Обед", slot_afternoon: "День", slot_evening: "Вечер", slot_dinner: "Ужин",
    bud_accommodation: "Проживание", bud_food: "Питание", bud_transport: "Транспорт", bud_other: "Прочее",
    btn_exit: "Выход", btn_delete_acc: "🗑️ Удалить аккаунт",
    btn_cancel: "Отмена", btn_confirm: "Подтвердить", sub_title: "⭐ Раздел подписки",
    sub_desc: "Выберите пакет подписки для перехода к другим страницам.",
    plan_cheap_title: "Базовый пакет", plan_exp_title: "Премиум пакет (ИИ Маршрут)", per_month: "/ мес.",
    menu_sub: "⭐ Подписка", sub_login_required: "Войдите, чтобы оформить подписку.", sub_activated: "Подписка успешно активирована!",
    sub_current: "Активный пакет: {plan} (до {date})", sub_none: "У вас нет активной подписки.", sub_pay_unavailable: "Оплата пока недоступна.",
    btn_subscribe: "Подписаться", chat_welcome: "Здравствуйте! 👋 Напишите ваш вопрос, мы будем рады помочь.",
    chat_welcome_user: "Здравствуйте, {name}! 👋 Напишите ваш вопрос, мы будем рады помочь.",
    btn_send: "Отправить", btn_close: "Закрыть", del_title: "Вы уверены, что хотите удалить аккаунт?",
    del_desc: "Это действие нельзя отменить, все ваши данные будут удалены.",
    btn_no: "Нет, отмена", btn_yes: "Да, удалить", acc_deleted: "Ваш аккаунт удалён.",
    sos_title: "🚨 103 SOS Вызов", sos_desc: "Эта кнопка станет активной после окончания отсчёта.",
    sos_locating: "Определяем местоположение...", sos_calling: "Набираем {number}...", sos_manual: "Если звонок не начался, наберите {number} вручную (единый номер: {unified})."
  }
};

// ===================== KÖMƏKÇİLƏR =====================
function t(key, vars) {
  let s = (translations[currentLang] && translations[currentLang][key]) || translations.AZ[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function pick(o) { return (o && (o[currentLang] || o.AZ)) || ''; }
function el(id) { return document.getElementById(id); }
function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

function errMsg(e) {
  const map = {
    NETWORK: 'err_network', INVALID_CREDENTIALS: 'auth_err_invalid', EMAIL_TAKEN: 'auth_err_taken', INVALID_EMAIL: 'auth_err_email',
    WEAK_PASSWORD: 'auth_err_pass', RATE_LIMITED: 'err_rate', PAYMENT_NOT_CONFIGURED: 'sub_pay_unavailable',
    ACCOUNT_DISABLED: 'auth_err_disabled', INVALID_GOOGLE_TOKEN: 'auth_err_google', GOOGLE_UNAVAILABLE: 'auth_err_google', GOOGLE_NOT_CONFIGURED: 'auth_err_google'
  };
  return t((e && map[e.code]) || 'err_generic');
}

function cardHTML(p) {
  const title = pick(p.name);
  return `<div class="item-card" onclick="openPlace('${esc(p.id)}')">
      <img src="${esc(p.img || IMG_FALLBACK)}" alt="${esc(title)}" loading="lazy" onerror="this.onerror=null;this.src='${IMG_FALLBACK}'">
      <div class="info"><h4>${esc(title)}</h4><p>${esc(pick(p.short))}</p></div>
    </div>`;
}
function remember(items) { (items || []).forEach(p => placeCache.set(p.id, p)); }

// ===================== BAŞLANĞIC =====================
window.addEventListener('load', init);

async function init() {
  const th = load('azturizm_theme'); if (th) applyTheme(th);
  const lg = load('azturizm_lang'); if (lg && translations[lg]) currentLang = lg;
  el('searchInput').addEventListener('input', onSearchInput);
  renderHeaderRight();
  renderProfile();
  syncLangUI();
  applyLanguage(currentLang);
  await Promise.all([loadHome(), restoreSession(), initGoogle()]);
}

async function loadHome() {
  try {
    homeData = await api.get('/api/home');
    Object.values(homeData.featured).forEach(remember);
    renderHome();
  } catch (e) {
    ['featuredXankendi', 'featuredSusa'].forEach(id => { el(id).innerHTML = `<p style="grid-column:1/-1;color:var(--text-sub);">${esc(errMsg(e))}</p>`; });
  }
}

async function restoreSession() {
  if (!api.hasToken()) return;
  try {
    const me = await api.get('/api/auth/me');
    setUser(me.user, me.subscription, true);
  } catch (e) { /* token etibarsızdırsa api.js onu artıq silib; şəbəkə xətasında sessiya sonra bərpa olunar */ }
}

function setUser(user, sub, adoptPrefs) {
  const changedAccount = (currentUser && currentUser.id) !== (user && user.id);
  currentUser = user || null; isLoggedIn = !!user; currentSub = user ? (sub || null) : null;
  if (user && adoptPrefs) {
    if (user.theme) { applyTheme(user.theme); store('azturizm_theme', user.theme); }
    if (user.lang && translations[user.lang] && user.lang !== currentLang) { currentLang = user.lang; store('azturizm_lang', currentLang); syncLangUI(); applyLanguage(currentLang); }
  }
  if (changedAccount) resetChat();
  renderHeaderRight();
  renderProfile();
}

// ===================== NAVİQASİYA =====================
function switchPage(pageId) {
  if (pageId === 'p6_profile' && currentPageId !== 'p6_profile') profileReturnPage = currentPageId;
  currentPageId = pageId;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = el(pageId);
  if (target) target.classList.add('active');
  document.querySelectorAll('.nav-link').forEach(n => n.classList.remove('active'));
  if (pageId === 'p1_home') el('nav_home').classList.add('active');
  if (pageId === 'p2_explore') el('nav_search').classList.add('active');
  if (pageId === 'p5_ai') el('nav_ai').classList.add('active');
}
function handleHomeNav() { switchPage('p1_home'); }
function checkSubAndNavigate(targetPage) { switchPage(targetPage); }

function renderHeaderRight() {
  el('headerRight').innerHTML = `<div class="sos-badge" onclick="openSOS()">🚨 SOS</div>` +
    `<div class="profile-icon" onclick="switchPage('p6_profile')" style="cursor:pointer;"><i class="fa-solid fa-user"></i></div>`;
}

// ===================== ANA SƏHİFƏ =====================
function renderHome() {
  if (!homeData) return;
  const d = translations[currentLang];
  const s = homeData.stats;
  el('statRestCount').innerText = s.restaurants;
  el('statHotelsCount').innerText = s.hotels;
  el('statLandCount').innerText = s.landmarks;
  [['xankendi', 'cityStatX'], ['susa', 'cityStatS']].forEach(([city, id]) => {
    const c = homeData.cities[city];
    el(id).innerText = `${c.restaurants} ${d.stat_restaurants} · ${c.hotels} ${d.stat_hotels} · ${c.landmarks} ${d.stat_landmarks}`;
  });
  el('featuredXankendi').innerHTML = (homeData.featured.xankendi || []).map(cardHTML).join('');
  el('featuredSusa').innerHTML = (homeData.featured.susa || []).map(cardHTML).join('');
}

// ===================== KATEQORİYALAR VƏ AXTARIŞ =====================
function renderList(items, title) {
  el('catListWrap').style.display = 'block';
  el('catListTitle').innerText = title;
  el('catListContainer').innerHTML = items.length
    ? items.map(cardHTML).join('')
    : `<p style="grid-column:1/-1;text-align:center;color:#666;padding:20px;">${esc(t(currentList.empty || 'no_places'))}</p>`;
}

async function checkSubAndOpenCategory(catKey) {
  switchPage('p2_explore');
  const [category, city] = catKey.split('_');
  const title = '📍 ' + t('cat_' + category) + ' (' + t('city_' + city) + ')';
  const my = ++listReq;
  el('searchInput').value = '';
  el('catListWrap').style.display = 'block';
  el('catListTitle').innerText = title;
  el('catListContainer').innerHTML = `<p style="grid-column:1/-1;text-align:center;padding:20px;">${esc(t('loading'))}</p>`;
  try {
    const data = await api.get(`/api/places?category=${encodeURIComponent(category)}&city=${encodeURIComponent(city)}`);
    if (my !== listReq) return;
    remember(data.items);
    currentList = { items: data.items, title, catKey };
    renderList(data.items, title);
  } catch (e) {
    if (my !== listReq) return;
    el('catListContainer').innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#ef4444;padding:20px;">${esc(errMsg(e))}</p>`;
  }
  setTimeout(() => el('catListContainer').scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
}

function onSearchInput() {
  clearTimeout(searchTimer);
  const q = el('searchInput').value.trim();
  if (q.length < 2) { if (currentList.search) closeCategoryList(true); return; }
  searchTimer = setTimeout(() => runSearch(q), 300);
}

async function runSearch(q) {
  const my = ++listReq;
  const title = '🔎 ' + t('search_results') + ': ' + q;
  el('catListWrap').style.display = 'block';
  el('catListTitle').innerText = title;
  try {
    const data = await api.get('/api/places?limit=60&q=' + encodeURIComponent(q));
    if (my !== listReq) return;
    remember(data.items);
    currentList = { items: data.items, title, search: true, q, empty: 'no_results' };
    renderList(data.items, title);
  } catch (e) {
    if (my !== listReq) return;
    el('catListContainer').innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#ef4444;padding:20px;">${esc(errMsg(e))}</p>`;
  }
}

function closeCategoryList(keepScroll) {
  listReq++;
  el('catListWrap').style.display = 'none';
  el('catListContainer').innerHTML = '';
  if (!keepScroll) el('searchInput').value = '';
  currentList = { items: null, title: '' };
  if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===================== DETAL =====================
async function openPlace(id) {
  let p = placeCache.get(id);
  if (!p) {
    try { p = await api.get('/api/places/' + encodeURIComponent(id)); placeCache.set(id, p); }
    catch (e) { alert(errMsg(e)); return; }
  }
  if (currentPageId !== 'p4_detail') detailReturnPage = currentPageId;
  showDetail(p);
  switchPage('p4_detail');
}

function showDetail(p) {
  currentDetail = p;
  const title = pick(p.name);
  el('detailTitle').innerText = title;
  el('detailDesc').innerText = pick(p.desc);
  const hero = el('detailImg');
  hero.onerror = function () { this.onerror = null; this.src = IMG_FALLBACK; };
  hero.src = p.img || IMG_FALLBACK;

  let contact = '';
  (p.phones || []).forEach(ph => {
    contact += `<div><i class="fa-solid fa-phone"></i> <a href="tel:${esc(ph.replace(/[^+\d]/g, ''))}">${esc(ph)}</a></div>`;
  });
  if (p.instagram) contact += `<div><i class="fa-brands fa-instagram"></i> <a href="https://instagram.com/${encodeURIComponent(p.instagram)}" target="_blank" rel="noopener">@${esc(p.instagram)}</a></div>`;
  if (p.tiktok) contact += `<div><i class="fa-brands fa-tiktok"></i> <a href="https://tiktok.com/@${encodeURIComponent(p.tiktok)}" target="_blank" rel="noopener">@${esc(p.tiktok)}</a></div>`;
  el('detailContact').innerHTML = contact;

  const gal = p.gallery || [];
  el('detailGallery').innerHTML = gal.length > 1 ? gal.map(g =>
    `<img src="${esc(g)}" data-src="${esc(g)}" alt="${esc(title)}" loading="lazy" style="width:140px;height:100px;object-fit:cover;border-radius:10px;cursor:pointer;" onclick="el('detailImg').src=this.dataset.src" onerror="this.style.display='none'">`
  ).join('') : '';
}

function goBackFromDetail() {
  const page = detailReturnPage || 'p1_home';
  switchPage(page);
  const wrap = el('catListWrap');
  if (page === 'p2_explore' && wrap && wrap.style.display !== 'none') wrap.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}
function goBackFromProfile() {
  const page = profileReturnPage || 'p1_home';
  switchPage(page);
  const wrap = el('catListWrap');
  if (page === 'p2_explore' && wrap && wrap.style.display !== 'none') wrap.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}

// ===================== QEYDİYYAT / GİRİŞ =====================
function renderProfile() {
  const on = !!(isLoggedIn && currentUser);
  const show = (id, visible, display) => { const e = el(id); if (e) e.style.display = visible ? (display || '') : 'none'; };
  el('profileName').innerText = on ? currentUser.name : '';
  el('profileEmail').innerText = on ? currentUser.email : '';
  show('profileName', on); show('profileEmail', on);
  show('profileAuthBox', !on, 'flex');
  show('menuExit', on); show('menuDelete', on);
}

function setAuthMode(mode) {
  authMode = mode;
  const reg = mode === 'register';
  el('authTitle').innerText = reg ? t('btn_register') : t('btn_login');
  el('authSubmit').innerText = reg ? t('btn_register') : t('btn_login');
  el('authNameGroup').style.display = reg ? 'block' : 'none';
  el('authSwitchText').innerText = reg ? t('auth_have_account') : t('auth_no_account');
  el('authSwitchLink').innerText = reg ? t('btn_login') : t('btn_register');
  el('authError').innerText = '';
  renderGoogleButton();
}
function openAuthModal(mode) { setAuthMode(mode || 'register'); el('authModal').classList.add('active'); renderGoogleButton(); }
function closeAuthModal() { el('authModal').classList.remove('active'); el('authPass').value = ''; }
function toggleAuthMode() { setAuthMode(authMode === 'register' ? 'login' : 'register'); }

async function submitAuth() {
  const err = msg => { el('authError').innerText = msg; };
  const name = el('authName').value.trim();
  const email = el('authEmail').value.trim().toLowerCase();
  const pass = el('authPass').value;
  if (!email || !pass || (authMode === 'register' && !name)) return err(t('auth_err_fields'));
  if (!/^\S+@\S+\.\S+$/.test(email)) return err(t('auth_err_email'));
  if (pass.length < 6) return err(t('auth_err_pass'));

  const btn = el('authSubmit'); btn.disabled = true;
  try {
    const body = authMode === 'register'
      ? { name, email, password: pass, lang: currentLang, theme: document.body.classList.contains('dark-theme') ? 'dark' : 'light' }
      : { email, password: pass };
    const res = await api.post(authMode === 'register' ? '/api/auth/register' : '/api/auth/login', body);
    api.setToken(res.token);
    closeAuthModal();
    setUser(res.user, res.subscription, authMode === 'login');
  } catch (e) { err(errMsg(e)); }
  finally { btn.disabled = false; }
}

// ===================== GOOGLE İLƏ GİRİŞ =====================
// Backend Client ID-ni /api/auth/config ilə verir. Düymə Google-un öz skripti (accounts.google.com/gsi/client) ilə çəkilir.
async function initGoogle() {
  try { googleClientId = (await api.get('/api/auth/config')).googleClientId; } catch (e) { return; }
  if (!googleClientId) return;
  const start = () => {
    if (!window.google || !google.accounts || !google.accounts.id) return false;
    google.accounts.id.initialize({ client_id: googleClientId, callback: onGoogleCredential, auto_select: false });
    googleReady = true;
    if (el('authModal').classList.contains('active')) renderGoogleButton();
    return true;
  };
  if (!start()) { let tries = 0; const timer = setInterval(() => { if (start() || ++tries > 40) clearInterval(timer); }, 250); }
}

function renderGoogleButton() {
  const box = el('googleAuthBox');
  if (!googleClientId || !googleReady) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  const target = el('googleBtn');
  target.innerHTML = '';
  google.accounts.id.renderButton(target, {
    type: 'standard', shape: 'rectangular', size: 'large', width: 280,
    theme: document.body.classList.contains('dark-theme') ? 'filled_black' : 'outline',
    text: authMode === 'register' ? 'signup_with' : 'signin_with',
    locale: { AZ: 'az', ENG: 'en', RU: 'ru' }[currentLang]
  });
}

async function onGoogleCredential(resp) {
  try {
    const res = await api.post('/api/auth/google', {
      credential: resp.credential, lang: currentLang,
      theme: document.body.classList.contains('dark-theme') ? 'dark' : 'light'
    });
    api.setToken(res.token);
    closeAuthModal();
    setUser(res.user, res.subscription, !res.created); // mövcud hesabın dil/temasını götür, yeni hesabda cari seçim qalır
  } catch (e) { el('authError').innerText = errMsg(e); }
}

function logoutUser() {
  api.setToken(null);
  setUser(null);
  switchPage('p1_home');
}

function openDeleteAccountModal() { el('deleteAccountModal').classList.add('active'); }
function closeDeleteAccountModal() { el('deleteAccountModal').classList.remove('active'); }
async function confirmDeleteAccount() {
  try {
    await api.del('/api/auth/me');
  } catch (e) { closeDeleteAccountModal(); alert(errMsg(e)); return; }
  closeDeleteAccountModal();
  logoutUser();
  alert(t('acc_deleted'));
}

// ===================== SOS =====================
function openSOS() {
  el('sosModal').classList.add('active');
  el('sosStatus').innerHTML = '';
  let count = 15;
  const timer = el('sosTimer'), confirmBtn = el('sosConfirmBtn');
  timer.innerText = count;
  confirmBtn.disabled = true; confirmBtn.style.opacity = '0.5';
  clearInterval(sosInterval);
  sosInterval = setInterval(() => {
    count--; timer.innerText = Math.max(count, 0);
    if (count <= 0) { clearInterval(sosInterval); confirmBtn.disabled = false; confirmBtn.style.opacity = '1'; }
  }, 1000);
}
function closeSOS() { clearInterval(sosInterval); el('sosModal').classList.remove('active'); }

function getPosition(timeoutMs) {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 });
  });
}

// Təhlükəsizlik: server cavab verməsə də zəng HƏMİŞƏ edilir (103)
async function confirmSOS() {
  const btn = el('sosConfirmBtn'); btn.disabled = true; btn.style.opacity = '0.5';
  const status = el('sosStatus');
  let numbers = { ambulance: '103', unified: '112' };
  status.innerText = t('sos_locating');
  const pos = await getPosition(3000);
  try {
    const r = await api.post('/api/sos', pos || {}, { keepalive: true });
    if (r && r.emergency) numbers = r.emergency;
  } catch (e) { /* qeyd alınmasa da zəng davam edir */ }
  const num = numbers.ambulance;
  status.innerHTML = `<div style="font-weight:700;">${esc(t('sos_calling', { number: num }))}</div>` +
    `<div style="margin-top:6px;"><a href="tel:${esc(num)}" style="color:#ef4444;font-weight:800;font-size:18px;">📞 ${esc(num)}</a></div>` +
    `<div style="margin-top:6px;font-size:12px;color:var(--text-sub);">${esc(t('sos_manual', { number: num, unified: numbers.unified }))}</div>`;
  window.location.href = 'tel:' + num;
}

// ===================== ABUNƏLİK =====================
async function openSubModal() {
  el('subModal').classList.add('active');
  el('subError').innerText = '';
  renderSubStatus();
  try {
    const data = await api.get('/api/plans');
    el('planList').innerHTML = data.plans.map(p => {
      const title = p.code === 'basic' ? 'plan_cheap_title' : 'plan_exp_title';
      return `<div class="plan-box ${p.code === 'premium' ? 'popular' : ''}" data-plan="${esc(p.code)}" onclick="selectPlan(this)">
        <div style="font-size:14px;font-weight:700;color:var(--text-main);">${esc(t(title))}</div>
        <div style="font-size:13px;color:#16a34a;font-weight:800;margin-top:2px;">${p.priceAzn.toFixed(2)} AZN ${esc(t('per_month'))}</div></div>`;
    }).join('');
    selectPlan(el('planList').querySelector(`[data-plan="${selectedPlan}"]`) || el('planList').firstElementChild);
  } catch (e) { el('subError').innerText = errMsg(e); }
}
function renderSubStatus() {
  el('subStatus').innerText = currentSub
    ? t('sub_current', { plan: t(currentSub.plan === 'basic' ? 'plan_cheap_title' : 'plan_exp_title'), date: new Date(currentSub.expiresAt).toLocaleDateString() })
    : (isLoggedIn ? t('sub_none') : t('sub_login_required'));
}
function closeSubModal() { el('subModal').classList.remove('active'); }
function selectPlan(element) {
  if (!element) return;
  document.querySelectorAll('#planList .plan-box').forEach(b => { b.style.borderColor = 'var(--border-color)'; });
  element.style.borderColor = '#16a34a';
  selectedPlan = element.dataset.plan;
}
async function subscribe() {
  el('subError').innerText = '';
  if (!isLoggedIn) { closeSubModal(); openAuthModal('login'); return; }
  const btn = el('subSubmit'); btn.disabled = true;
  try {
    const r = await api.post('/api/subscription', { plan: selectedPlan });
    currentSub = r.subscription;
    renderSubStatus();
    el('subError').style.color = '#16a34a'; el('subError').innerText = t('sub_activated');
  } catch (e) { el('subError').style.color = '#ef4444'; el('subError').innerText = errMsg(e); }
  finally { btn.disabled = false; }
}

// ===================== Sİ MARŞRUT =====================
async function generateRoutes() {
  const err = el('aiError'); err.innerText = '';
  const btn = el('aiSubmit'); btn.disabled = true; const oldText = btn.innerText; btn.innerText = t('ai_creating');
  try {
    const route = await api.post('/api/ai/route', {
      from: el('aiFrom').value, to: el('aiTo').value, days: Number(el('aiDays').value),
      people: Number(el('aiPeople').value), type: el('aiType').value, budget: el('aiBudget').value
    });
    lastRoute = route;
    renderRoute(route);
    el('aiForm').style.display = 'none';
    el('aiResult').style.display = 'block';
  } catch (e) {
    if (e.status === 402) { el('subError').innerText = ''; openSubModal(); }
    else if (e.status === 401) openAuthModal('login');
    else err.innerText = e.code === 'VALIDATION' ? t('ai_err_input') : errMsg(e);
  } finally { btn.disabled = false; btn.innerText = oldText; }
}

function renderRoute(r) {
  const cityName = c => t('city_' + c);
  const days = r.days.map(d => {
    const rows = d.schedule.map(s => {
      const p = s.place;
      return `<div class="item-card" style="display:flex;gap:12px;align-items:center;margin-bottom:8px;cursor:pointer;" onclick="openPlace('${esc(p.id)}')">
        <img src="${esc(p.img || IMG_FALLBACK)}" alt="" style="width:84px;height:64px;object-fit:cover;flex-shrink:0;" onerror="this.onerror=null;this.src='${IMG_FALLBACK}'">
        <div class="info" style="padding:6px 10px 6px 0;"><div style="font-size:12px;color:#16a34a;font-weight:700;">${esc(s.time)} · ${esc(t('slot_' + s.slot))}</div><h4>${esc(pick(p.name))}</h4></div></div>`;
    }).join('');
    const stay = d.stay ? `<div style="font-size:13px;color:var(--text-sub);margin-top:4px;">🛏️ ${esc(t('ai_stay'))}: <a style="color:#16a34a;cursor:pointer;" onclick="openPlace('${esc(d.stay.id)}')">${esc(pick(d.stay.name))}</a></div>` : '';
    return `<div style="margin-bottom:22px;"><div class="section-title" style="font-size:16px;margin-bottom:10px;">${esc(t('ai_day'))} ${d.day} · ${esc(cityName(d.city))}</div>${rows}${stay}</div>`;
  }).join('');

  let budget = '';
  if (r.budget) {
    const b = r.budget;
    budget = `<div style="background:var(--card-bg);border:1px solid var(--border-color);border-radius:14px;padding:16px;margin-top:8px;">
      <div style="font-weight:800;margin-bottom:8px;">💰 ${esc(t('ai_budget'))} (${b.total} AZN)</div>
      ${Object.entries(b.allocation).map(([k, v]) => `<div style="display:flex;justify-content:space-between;font-size:14px;line-height:1.9;"><span>${esc(t('bud_' + k))}</span><b>${v} AZN</b></div>`).join('')}
      <div style="font-size:13px;margin-top:8px;">${esc(t('ai_per_person_day', { n: b.perPersonPerDay }))}</div>
      <div style="font-size:12px;color:var(--text-sub);margin-top:6px;">${esc(t('ai_budget_note'))}</div></div>`;
  }
  const notes = (r.notes || []).map(n => {
    const k = n === 'ARCHAEOLOGICAL_LIMITED_DATA' ? 'ai_note_arch' : n === 'NO_HOTEL_DATA' ? 'ai_note_hotel' : null;
    return k ? `<p style="font-size:12px;color:var(--text-sub);margin-bottom:8px;">ℹ️ ${esc(t(k))}</p>` : '';
  }).join('');

  el('aiResult').innerHTML = `<div class="section-title">🗺️ ${esc(t('ai_result_title'))}</div>${notes}${days}${budget}
    <div style="margin-top:20px;"><button class="btn-action-lg btn-outline" onclick="resetAI()">${esc(t('ai_new'))}</button></div>`;
}
function resetAI() { lastRoute = null; el('aiForm').style.display = 'block'; el('aiResult').style.display = 'none'; }

// ===================== TEMA VƏ DİL =====================
function applyTheme(theme) {
  const dark = theme === 'dark';
  document.body.classList.toggle('dark-theme', dark);
  el('btnThemeDark').classList.toggle('active', dark);
  el('btnThemeLight').classList.toggle('active', !dark);
}
function setTheme(theme) {
  applyTheme(theme);
  store('azturizm_theme', theme);
  if (isLoggedIn) api.patch('/api/auth/preferences', { theme }).catch(() => {});
}

function openLangModal() { el('langModal').classList.add('active'); }
function closeLangModal() { el('langModal').classList.remove('active'); }
function syncLangUI() {
  el('currentLangText').innerHTML = currentLang + ' <i class="fa-solid fa-chevron-right"></i>';
  ['AZ', 'ENG', 'RU'].forEach(l => { el('check' + l).style.display = l === currentLang ? 'inline-block' : 'none'; });
}
function selectLanguage(lang) {
  currentLang = lang;
  store('azturizm_lang', lang);
  if (isLoggedIn) api.patch('/api/auth/preferences', { lang }).catch(() => {});
  syncLangUI();
  applyLanguage(lang);
  closeLangModal();
}

function applyLanguage(lang) {
  const dict = translations[lang];
  document.querySelectorAll('[data-i18n]').forEach(e => { if (dict[e.dataset.i18n]) e.innerText = dict[e.dataset.i18n]; });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(e => { if (dict[e.dataset.i18nPlaceholder]) e.placeholder = dict[e.dataset.i18nPlaceholder]; });
  renderHome();
  renderWelcome();
  setAuthMode(authMode);
  // Açıq olan hissələri yeni dildə yenidən çək
  if (currentList.items) renderList(currentList.items, currentList.catKey
    ? '📍 ' + t('cat_' + currentList.catKey.split('_')[0]) + ' (' + t('city_' + currentList.catKey.split('_')[1]) + ')'
    : currentList.title);
  if (currentDetail && currentPageId === 'p4_detail') showDetail(currentDetail);
  if (lastRoute) renderRoute(lastRoute);
  if (el('subModal').classList.contains('active')) renderSubStatus();
}

// ===================== KÖMƏK MƏRKƏZİ (ÇAT) =====================
function chatThreadId() {
  let id = load('azturizm_chat_thread');
  if (!id) {
    id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    store('azturizm_chat_thread', id);
  }
  return id;
}
function renderWelcome() {
  const w = el('chatWelcome');
  if (w) w.innerText = isLoggedIn && currentUser ? t('chat_welcome_user', { name: currentUser.name }) : t('chat_welcome');
}
function addChatBubble(sender, text) {
  const box = el('chatMessages');
  const d = document.createElement('div');
  d.className = 'chat-msg ' + (sender === 'user' ? 'user' : 'bot');
  d.innerText = text;
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}
function resetChat() {
  chatLastId = 0;
  document.querySelectorAll('#chatMessages .chat-msg:not(#chatWelcome)').forEach(n => n.remove());
  renderWelcome();
}
async function loadChat() {
  try {
    const d = await api.get(`/api/support/messages?threadId=${encodeURIComponent(chatThreadId())}&after=${chatLastId}`);
    d.items.forEach(m => { chatLastId = Math.max(chatLastId, m.id); addChatBubble(m.sender, m.text); });
  } catch (e) { /* növbəti sorğuda yenidən cəhd olunacaq */ }
}
function openHelpCenter() {
  el('helpModal').classList.add('active');
  renderWelcome();
  loadChat();
  clearInterval(chatPoll);
  chatPoll = setInterval(loadChat, 8000); // operator cavabını almaq üçün
}
function closeHelpCenter() { el('helpModal').classList.remove('active'); clearInterval(chatPoll); }
function handleChatKey(e) { if (e.key === 'Enter') sendChatMessage(); }

async function sendChatMessage() {
  const input = el('chatInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  try {
    const d = await api.post('/api/support/messages', { text, threadId: chatThreadId(), lang: currentLang });
    d.items.forEach(m => { if (m.id > chatLastId) { chatLastId = m.id; addChatBubble(m.sender, m.text); } });
  } catch (e) {
    addChatBubble('bot', errMsg(e));
    input.value = text;
  }
}

/* Youtify — сайт только для скачивания приложения. */

const root = document.getElementById('app');
const DOWNLOADS = window.YOUTIFY_DOWNLOADS || {
  installer: 'https://github.com/canek565/youtify-site/releases/download/v0.1.4/Youtify-Setup.exe'
};

const LANGS = ['en', 'uk', 'ru'];
const preferredLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
const browserLanguage = preferredLanguages.map(locale => locale?.split('-')[0].toLowerCase()).find(locale => LANGS.includes(locale));
const savedLanguage = localStorage.getItem('youtify_site_lang');
let lang = LANGS.includes(savedLanguage) ? savedLanguage : browserLanguage || 'en';

const STRINGS = {
  en: {
    download: "Download",
    install: "Download for Windows (.exe)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "All your music.",
    title2: "One app.",
    desc: "Search Spotify, YouTube Music and Deezer from one Windows music player. Build playlists, find studio recordings and revisit your favorite tracks.",
    hint: "64-bit Windows 10 or 11 · 55 MB · no account required",
    features: "What you can do",
    featuresHint: "features",
    f1: "Search across services",
    f1d: "Find tracks from YouTube Music and Deezer in one search. You can also enable Spotify search in Settings.",
    f2: "Keep your library on your device",
    f2d: "Your local profile keeps your playlists, liked tracks and listening history together.",
    f3: "Play your playlists in order",
    f3d: "Drag tracks to rearrange them. Youtify preloads the next track and plays recommendations when the playlist ends.",
    f4: "Share what’s playing on Discord",
    f4d: "Show the track, cover art and playback progress in your Discord status.",
    f5: "Make it yours",
    f5d: "Set the interface scale, choose your colors and filter out concert recordings.",
    f6: "Get update notifications",
    f6d: "When a new version is available, open its download page from Settings.",
    platforms: "Platforms",
    platformsHint: "availability",
    win: "Windows",
    winState: "Available",
    linux: "Linux",
    linuxState: "Coming soon",
    yourPlaylists: "YOUR PLAYLISTS",
    heroMain: "Home",
    heroSearch: "Search",
    heroMix: "Made for you",
    heroPlaylists: "Playlists",
    heroTitle: "All your music.\nOne app.",
    heroCta: "Start searching",
    heroLiked: "Liked tracks",
    heroPlaylist: "Night drive",
    heroLibrary: "Your library",
    pageTitle: "Youtify — music without borders",
    pageDesc: "Download Youtify for Windows. Search Spotify, YouTube Music and Deezer, organize playlists and listen to studio recordings.",
    languageButton: "Change language"
  },
  uk: {
    download: "Завантажити",
    install: "Завантажити для Windows (.exe)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "Уся музика.",
    title2: "Один застосунок.",
    desc: "Шукай музику в Spotify, YouTube Music і Deezer з одного програвача для Windows. Створюй плейлисти, знаходь студійні записи й повертайся до улюблених треків.",
    hint: "64-бітна Windows 10 або 11 · 55 МБ · без реєстрації",
    features: "Можливості застосунку",
    featuresHint: "можливості",
    f1: "Пошук у кількох сервісах",
    f1d: "Знаходь треки з YouTube Music і Deezer в одному пошуку. Пошук у Spotify можна ввімкнути в налаштуваннях.",
    f2: "Медіатека на твоєму пристрої",
    f2d: "Плейлисти, улюблені треки й історія прослуховування зберігаються в локальному профілі.",
    f3: "Треки у твоєму порядку",
    f3d: "Перетягуй треки, щоб змінити порядок. Youtify завантажує наступний трек заздалегідь і вмикає рекомендації після завершення плейлиста.",
    f4: "Показуй музику в Discord",
    f4d: "У статусі Discord можна показувати трек, обкладинку й перебіг відтворення.",
    f5: "Налаштуй під себе",
    f5d: "Змінюй масштаб інтерфейсу й кольори та приховуй концертні записи.",
    f6: "Сповіщення про оновлення",
    f6d: "Коли з’явиться нова версія, відкрий сторінку завантаження з налаштувань.",
    platforms: "Платформи",
    platformsHint: "доступність",
    win: "Windows",
    winState: "Доступно",
    linux: "Linux",
    linuxState: "Незабаром",
    yourPlaylists: "ТВОЇ ПЛЕЙЛИСТИ",
    heroMain: "Головна",
    heroSearch: "Пошук",
    heroMix: "Добірка для тебе",
    heroPlaylists: "Плейлисти",
    heroTitle: "Уся музика.\nОдин застосунок.",
    heroCta: "Почати пошук",
    heroLiked: "Улюблені треки",
    heroPlaylist: "Нічна поїздка",
    heroLibrary: "Твоя медіатека",
    pageTitle: "Youtify — музика без меж",
    pageDesc: "Завантаж Youtify для Windows. Шукай музику в Spotify, YouTube Music і Deezer, впорядковуй плейлисти й слухай студійні записи.",
    languageButton: "Змінити мову"
  },
  ru: {
    download: "Скачать",
    install: "Скачать для Windows (.exe)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "Вся музыка.",
    title2: "Одно приложение.",
    desc: "Ищи музыку в Spotify, YouTube Music и Deezer из одного плеера для Windows. Собирай плейлисты, находи студийные записи и возвращайся к любимым трекам.",
    hint: "64-битная Windows 10 или 11 · 55 МБ · без регистрации",
    features: "Возможности приложения",
    featuresHint: "возможности",
    f1: "Поиск по нескольким сервисам",
    f1d: "Находи треки из YouTube Music и Deezer в одном поиске. Поиск в Spotify можно включить в настройках.",
    f2: "Медиатека на твоём устройстве",
    f2d: "Плейлисты, любимые треки и история прослушивания хранятся в локальном профиле.",
    f3: "Слушай плейлисты по порядку",
    f3d: "Перетаскивай треки, чтобы изменить порядок. Youtify заранее загружает следующий трек и включает рекомендации после окончания плейлиста.",
    f4: "Показывай музыку в Discord",
    f4d: "В статусе Discord можно показать текущий трек, обложку и ход воспроизведения.",
    f5: "Настрой под себя",
    f5d: "Меняй масштаб интерфейса и цвета, скрывай концертные записи.",
    f6: "Уведомления об обновлениях",
    f6d: "Когда появится новая версия, открой страницу скачивания из настроек плеера.",
    platforms: "Платформы",
    platformsHint: "доступность",
    win: "Windows",
    winState: "Доступно",
    linux: "Linux",
    linuxState: "Скоро",
    yourPlaylists: "ТВОИ ПЛЕЙЛИСТЫ",
    heroMain: "Главная",
    heroSearch: "Поиск",
    heroMix: "Подборка для тебя",
    heroPlaylists: "Плейлисты",
    heroTitle: "Вся музыка.\nОдно приложение.",
    heroCta: "Начать поиск",
    heroLiked: "Любимые треки",
    heroPlaylist: "Ночная поездка",
    heroLibrary: "Твоя медиатека",
    pageTitle: "Youtify — музыка без границ",
    pageDesc: "Скачай Youtify для Windows. Ищи музыку в Spotify, YouTube Music и Deezer, настраивай порядок треков в плейлистах и слушай студийные записи.",
    languageButton: "Сменить язык"
  }
};

function t(key) {
  return (STRINGS[lang] || STRINGS.en)[key] || STRINGS.en[key] || key;
}

function applyLang() {
  document.documentElement.lang = lang;
  document.title = t('pageTitle');
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', t('pageDesc'));
}

function setLang(next) {
  lang = next;
  localStorage.setItem('youtify_site_lang', lang);
  applyLang();
  render();
}

function render() {
  root.innerHTML = `
  <div class="landing">
    <header class="site-header">
      <a class="brand" href="#/">
        <img class="brand-icon" src="favicon.ico" alt="" />
        <span class="brand-name">youtify<span class="brand-dot">.</span></span>
      </a>
      <div class="header-actions">
        <button class="lang-button" id="langButton" title="${t('languageButton')}" aria-label="${t('languageButton')}">${lang.toUpperCase()}</button>
        <a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">${t('download')}</a>
      </div>
    </header>

    <main>
      <section class="hero-landing">
        <div class="hero-landing-content">
          <div class="hero-eyebrow">${t('eyebrow')}</div>
          <h1>${t('title1')}<br />${t('title2')}</h1>
          <p>${t('desc')}</p>
          <div class="landing-actions">
            <a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">${t('install')}</a>
          </div>
          <p class="hint">${t('hint')}</p>
        </div>
        <div class="landing-art" aria-hidden="true">
          <div class="art-vinyls">
            <div class="vinyl vinyl-one"></div>
            <div class="vinyl vinyl-two"></div>
          </div>
          <div class="app-window">
            <div class="mock-sidebar">
              <div class="mock-brand"><img class="brand-icon" src="favicon.ico" alt="" /> youtify<span class="brand-dot">.</span></div>
              <div class="mock-nav"><span class="active">⌂ ${t('heroMain')}</span><span>⌕ ${t('heroSearch')}</span><span>✦ ${t('heroMix')}</span><span>♫ ${t('heroPlaylists')}</span></div>
              <div class="mock-side-title">${t('yourPlaylists')}</div>
              <div class="mock-playlist"><i class="liked">♥</i><span>${t('heroLiked')}<small>12</small></span></div>
              <div class="mock-playlist"><i>▣</i><span>${t('heroPlaylist')}<small>8</small></span></div>
            </div>
            <div class="mock-main">
              <div class="mock-topbar"><span class="mock-back">‹ ›</span><span class="mock-search">⌕ ${t('heroSearch')}…</span><span class="mock-avatar">Y</span></div>
              <div class="mock-hero"><div class="mock-eyebrow">SPOTIFY + YOUTUBE MUSIC</div><h3>${t('heroTitle').replace('\n', '<br />')}</h3><span class="mock-cta">${t('heroCta')}</span></div>
              <div class="mock-section"><b>${t('heroLibrary')}</b><div class="mock-cards"><i></i><i></i><i></i><i></i></div></div>
            </div>
            <div class="mock-player"><span class="mock-cover"></span><span class="mock-track"><b>Thunderstruck</b><small>AC/DC</small></span><span class="mock-controls">‹ ▶ ›</span><span class="mock-volume">◖)))</span></div>
          </div>
        </div>
      </section>

      <section class="landing-section">
        <div class="section-title"><h2>${t('features')}</h2><span>${t('featuresHint')}</span></div>
        <div class="feature-grid">
          ${[['f1','f1d'],['f2','f2d'],['f3','f3d'],['f4','f4d'],['f5','f5d'],['f6','f6d']].map(([title, text]) => `
            <div class="feature-card">
              <div class="feature-icon">◆</div>
              <h3>${t(title)}</h3>
              <p>${t(text)}</p>
            </div>`).join('')}
        </div>
      </section>

      <section class="landing-section">
        <div class="section-title"><h2>${t('platforms')}</h2><span>${t('platformsHint')}</span></div>
        <div class="platform-grid">
          <div class="platform-card available"><b>${t('win')}</b><span>${t('winState')}</span></div>
          <div class="platform-card soon"><b>${t('linux')}</b><span>${t('linuxState')}</span></div>
        </div>
      </section>
    </main>

    <footer class="landing-footer">Youtify · <span>youtify.</span></footer>
  </div>`;

  const button = document.getElementById('langButton');
  if (button) {
    button.addEventListener('click', () => {
      const index = LANGS.indexOf(lang);
      setLang(LANGS[(index + 1) % LANGS.length]);
    });
  }
}

applyLang();
render();

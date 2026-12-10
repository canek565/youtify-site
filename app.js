/* Youtify — сайт только для скачивания приложения. */

const root = document.getElementById('app');
const DOWNLOADS = window.YOUTIFY_DOWNLOADS || {
  installer: "https://youtify-site.vercel.app/downloads/v0.4.9/Youtify-Setup.exe"
};

const LANGS = ['en', 'uk', 'ru'];
const preferredLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
const browserLanguage = preferredLanguages.map(locale => locale?.split('-')[0].toLowerCase()).find(locale => LANGS.includes(locale));
const savedLanguage = localStorage.getItem('youtify_site_lang');
let lang = LANGS.includes(savedLanguage) ? savedLanguage : browserLanguage || 'en';

const STRINGS = {
  en: {
    chooseDistro: "Choose a distribution",
    chooseHint: "Choose your Linux distribution to see installation steps.",
    closeDialog: "Close",
    distroIntro: "Install the runtime packages. Check that node --version reports 22 or newer.",
    deckGuide: "Use Desktop Mode and Konsole. The host needs Node.js 22+, GTK 3, WebKitGTK 4.1 and GStreamer with AAC and Opus support. The Youtify installer runs without sudo.",
    atomicGuide: "Run the installer on the host system. Install the desktop runtime on the host using your distribution’s instructions.",
    otherDistros: "Other distributions and compatibility",
    otherGuide: "The archive supports x86-64 and ARM64 with glibc. Install Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer with AAC and Opus, Python 3, curl and xdg-utils from your distribution.",
    troubleshoot: "If Youtify is missing from the menu, run the first command from the extracted folder. A missing libwebkit2gtk-4.1 or libjavascriptcoregtk-4.1 means you need WebKitGTK 4.1. Once installed, try the second command to open the app.",
    checkTools: "Check the required tools",
    launchCommand: "Start from the terminal",
    downloads: "Download Youtify",
    linuxRequirements: "x86-64 or ARM64 desktop · Node.js 22+ · WebKitGTK 4.1",
    linuxGuide: "Install on Linux",
    linuxExtract: "Download and extract the archive. Open a terminal in the extracted folder and run:",
    linuxLaunch: "Installation prints the launcher path. Find Youtify in the applications menu. In Omarchy, press Super + Space and type Youtify.",
    linuxUpdate: "Update through Settings → Updates. Before moving from Linux 0.6.3 or earlier, export your Youtify profile as JSON and import it after installation.",
    copyCommand: "Copy command",
    copied: "Command copied.",
    selected: "Command selected. Press Ctrl+C to copy.",
    install: "Download for Windows (.exe)",
    installLinux: "Download for Linux (.tar.gz)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "All your music.",
    title2: "One app.",
    desc: "Search Spotify, YouTube Music and Deezer from one music player. Build playlists, find studio recordings and revisit your favorite tracks.",
    hint: "64-bit Windows 10 or 11 · 55 MB · no account required",
    features: "What you can do",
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
    f6d: "Download and install new versions directly from Settings.",
    win: "Windows",
    linux: "Linux",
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
    pageDesc: "Download Youtify for Windows and Linux. Search Spotify, YouTube Music and Deezer, organize playlists and listen to studio recordings.",
    languageButton: "Change language"
  },
  uk: {
    chooseDistro: "Вибрати дистрибутив",
    chooseHint: "Вибери свій дистрибутив Linux, щоб побачити кроки встановлення.",
    closeDialog: "Закрити",
    distroIntro: "Встанови системні пакети. Перевір, що node --version показує версію 22 або новішу.",
    deckGuide: "Використай режим робочого столу та Konsole. Системі потрібні Node.js 22+, GTK 3, WebKitGTK 4.1 і GStreamer із підтримкою AAC та Opus. Встановлювач Youtify працює без sudo.",
    atomicGuide: "Запусти встановлювач на основній системі. Встанови системні бібліотеки за інструкцією дистрибутива.",
    otherDistros: "Інші дистрибутиви та сумісність",
    otherGuide: "Архів підтримує x86-64 та ARM64 з glibc. Встанови Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer із AAC та Opus, Python 3, curl і xdg-utils зі свого дистрибутива.",
    troubleshoot: "Якщо Youtify немає в меню, виконай першу команду з розпакованої папки. Якщо бракує libwebkit2gtk-4.1 або libjavascriptcoregtk-4.1, встанови WebKitGTK 4.1. Після встановлення друга команда відкриє застосунок.",
    checkTools: "Перевірити потрібні програми",
    launchCommand: "Запуск із термінала",
    downloads: "Завантажити Youtify",
    linuxRequirements: "Робочий стіл x86-64 або ARM64 · Node.js 22+ · WebKitGTK 4.1",
    linuxGuide: "Встановлення на Linux",
    linuxExtract: "Завантаж і розпакуй архів. Відкрий термінал у розпакованій папці й виконай:",
    linuxLaunch: "Після встановлення з’явиться шлях до файлу запуску. Знайди Youtify у меню застосунків. В Omarchy натисни Super + Space і введи Youtify.",
    linuxUpdate: "Оновлюй через Налаштування → Оновлення. Перед переходом з Linux 0.6.3 або старішої версії експортуй профіль Youtify у JSON та імпортуй після встановлення.",
    copyCommand: "Копіювати команду",
    copied: "Команду скопійовано.",
    selected: "Команду виділено. Натисни Ctrl+C, щоб скопіювати.",
    install: "Завантажити для Windows (.exe)",
    installLinux: "Завантажити для Linux (.tar.gz)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "Уся музика.",
    title2: "Один застосунок.",
    desc: "Шукай музику в Spotify, YouTube Music і Deezer з одного програвача. Створюй плейлисти, знаходь студійні записи й повертайся до улюблених треків.",
    hint: "64-бітна Windows 10 або 11 · 55 МБ · без реєстрації",
    features: "Можливості застосунку",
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
    f6d: "Завантажуй і встановлюй нові версії з налаштувань застосунку.",
    win: "Windows",
    linux: "Linux",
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
    pageDesc: "Завантаж Youtify для Windows і Linux. Шукай музику в Spotify, YouTube Music і Deezer, впорядковуй плейлисти й слухай студійні записи.",
    languageButton: "Змінити мову"
  },
  ru: {
    chooseDistro: "Выбрать дистрибутив",
    chooseHint: "Выбери свой дистрибутив Linux, чтобы открыть инструкцию по установке.",
    closeDialog: "Закрыть",
    distroIntro: "Установи системные пакеты. Проверь, что node --version показывает версию 22 или новее.",
    deckGuide: "Используй режим рабочего стола и Konsole. Системе нужны Node.js 22+, GTK 3, WebKitGTK 4.1 и GStreamer с поддержкой AAC и Opus. Установщик Youtify запускается без sudo.",
    atomicGuide: "Запусти установщик в основной системе. Установи системные библиотеки по инструкции дистрибутива.",
    otherDistros: "Другие дистрибутивы и совместимость",
    otherGuide: "Архив поддерживает x86-64 и ARM64 с glibc. Установи Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer с AAC и Opus, Python 3, curl и xdg-utils из своего дистрибутива.",
    troubleshoot: "Если Youtify нет в меню, выполни первую команду из распакованной папки. Если не хватает libwebkit2gtk-4.1 или libjavascriptcoregtk-4.1, установи WebKitGTK 4.1. После установки вторая команда откроет приложение.",
    checkTools: "Проверка нужных программ",
    launchCommand: "Запуск из терминала",
    downloads: "Скачать Youtify",
    linuxRequirements: "Рабочий стол x86-64 или ARM64 · Node.js 22+ · WebKitGTK 4.1",
    linuxGuide: "Установка на Linux",
    linuxExtract: "Скачай и распакуй архив. Открой терминал в распакованной папке и выполни:",
    linuxLaunch: "Установщик покажет путь к файлу запуска. Найди Youtify в меню приложений. В Omarchy нажми Super + Space и введи Youtify.",
    linuxUpdate: "Обновляй через Настройки → Обновления. Перед переходом с Linux 0.6.3 или более ранней версии экспортируй профиль Youtify в JSON и импортируй его после установки.",
    copyCommand: "Копировать команду",
    copied: "Команда скопирована.",
    selected: "Команда выделена. Нажми Ctrl+C, чтобы скопировать.",
    install: "Скачать для Windows (.exe)",
    installLinux: "Скачать для Linux (.tar.gz)",
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    title1: "Вся музыка.",
    title2: "Одно приложение.",
    desc: "Ищи музыку в Spotify, YouTube Music и Deezer из одного плеера. Собирай плейлисты, находи студийные записи и возвращайся к любимым трекам.",
    hint: "64-битная Windows 10 или 11 · 55 МБ · без регистрации",
    features: "Возможности приложения",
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
    f6d: "Скачивай и устанавливай новые версии прямо из настроек плеера.",
    win: "Windows",
    linux: "Linux",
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
    pageDesc: "Скачай Youtify для Windows и Linux. Ищи музыку в Spotify, YouTube Music и Deezer, настраивай порядок треков в плейлистах и слушай студийные записи.",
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

const LINUX_DISTROS = [
  { names: ['SteamOS (Steam Deck)'], note: 'deckGuide' },
  { names: ['Debian', 'Ubuntu', 'Linux Mint', 'Pop!_OS', 'Zorin OS', 'elementary OS', 'Kali Linux'], command: 'sudo apt install libwebkit2gtk-4.1-0 gstreamer1.0-plugins-good gstreamer1.0-libav python3 curl xdg-utils' },
  { names: ['Fedora', 'Nobara', 'RHEL', 'Rocky Linux', 'AlmaLinux'], note: 'otherGuide' },
  { names: ['Fedora Silverblue', 'Fedora Kinoite', 'Bazzite'], note: 'atomicGuide', runtime: 'otherGuide' },
  { names: ['Omarchy', 'Arch Linux', 'Manjaro', 'EndeavourOS', 'CachyOS', 'Garuda Linux'], command: 'sudo pacman -Syu --needed nodejs webkit2gtk-4.1 gst-plugins-good gst-libav python curl xdg-utils' },
  { names: ['openSUSE Leap', 'openSUSE Tumbleweed'], note: 'otherGuide' },
  { names: ['Void Linux (glibc)'], note: 'otherGuide' },
  { names: ['Gentoo (glibc)'], note: 'otherGuide' }
].flatMap(({names, ...options}) => names.map(name => ({name, ...options}))).sort((a, b) => a.name.localeCompare(b.name));
LINUX_DISTROS.push({ label: 'otherDistros', note: 'otherGuide' });

let selectedDistro = null;

function distroName(distro) {
  return distro.name || t(distro.label);
}

function distroPicker() {
  return `
    <dialog class="distro-picker" id="distro-picker" aria-labelledby="distro-picker-title">
      <form method="dialog">
        <div class="distro-picker-header">
          <h3 id="distro-picker-title">${t('chooseDistro')}</h3>
          <button type="submit" class="btn btn-outline" value="" autofocus>${t('closeDialog')}</button>
        </div>
        <div class="distro-picker-grid">
          ${LINUX_DISTROS.map((distro, index) => `
            <button type="submit" class="distro-option" value="${index}">${distroName(distro)}</button>
          `).join('')}
        </div>
      </form>
    </dialog>`;
}

function distroInstructions(distro) {
  if (!distro) return `<p class="distro-hint">${t('chooseHint')}</p>`;
  return `
    <div class="distro-guide">
      <h4 tabindex="-1" id="distro-name">${distroName(distro)}</h4>
      <ol>
        ${distro.note ? `<li>${t(distro.note)}${distro.label ? `
          <p>${t('checkTools')}</p>
          <pre><code>node --version; command -v python3 curl tar sha256sum</code></pre>` : ''}</li>` : ''}
        ${distro.runtime ? `<li>${t(distro.runtime)}</li>` : ''}
        ${distro.command ? `<li>${t('distroIntro')}<pre><code>${distro.command}</code></pre></li>` : ''}
        <li>
          <a class="btn btn-primary" href="${DOWNLOADS.linux}" download>${t('installLinux')}</a>
        </li>
        <li>
          ${t('linuxExtract')}
          <div class="install-command">
            <code id="install-command">bash install-linux.sh</code>
            <button class="btn btn-outline" type="button" id="copy-install">${t('copyCommand')}</button>
          </div>
          <span class="copy-status" id="copy-status" role="status"></span>
        </li>
        <li>${t('linuxLaunch')}</li>
      </ol>
      <p>${t('linuxUpdate')}</p>
      <p><a class="install-link" href="https://nodejs.org/en/download">Node.js 22+</a></p>
      <details>
        <summary>${t('launchCommand')}</summary>
        <p>${t('troubleshoot')}</p>
        <pre><code>bash ./youtify-linux.sh --check-runtime</code></pre>
        <pre><code>"\${XDG_DATA_HOME:-$HOME/.local/share}/youtify-linux/current/youtify-linux.sh"</code></pre>
      </details>
    </div>`;
}

function render() {
  root.innerHTML = `
  <div class="landing">
    <header class="site-header">
      <a class="brand" href="#">
        <img class="brand-icon" src="icon-180.png" alt="" />
        <span class="brand-name">youtify<span class="brand-dot">.</span></span>
      </a>
      <div class="header-actions">
        <button class="lang-button" id="langButton" title="${t('languageButton')}" aria-label="${t('languageButton')}">${lang.toUpperCase()}</button>
      </div>
    </header>

    <main>
      <section class="hero-landing">
        <div class="hero-landing-content">
          <div class="hero-eyebrow">${t('eyebrow')}</div>
          <h1>${t('title1')}<br />${t('title2')}</h1>
          <p>${t('desc')}</p>
          <div class="landing-actions">
            <a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">${t('downloads')}</a>
            ${DOWNLOADS.linux ? `<a class="btn btn-outline" href="#linux-install">${t('linuxGuide')}</a>` : ''}
          </div>
        </div>
        <div class="landing-art" aria-hidden="true">
          <div class="art-vinyls">
            <div class="vinyl vinyl-one"></div>
            <div class="vinyl vinyl-two"></div>
          </div>
          <div class="app-window">
            <div class="mock-sidebar">
              <div class="mock-brand"><img class="brand-icon" src="icon-180.png" alt="" /> youtify<span class="brand-dot">.</span></div>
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

      <section class="landing-section" id="downloads" aria-labelledby="downloads-title">
        <div class="section-title"><h2 id="downloads-title">${t('downloads')}</h2></div>
        <div class="release-grid">
          <article class="release-card">
            <h3>${t('win')}</h3>
            <p>${t('hint')}</p>
            <a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">${t('install')}</a>
          </article>
          ${DOWNLOADS.linux ? `
            <article class="release-card">
              <h3>${t('linux')}</h3>
              <p>${t('linuxRequirements')}</p>
              <a class="btn btn-primary" href="${DOWNLOADS.linux}" download>${t('installLinux')}</a>
              <a class="install-link" href="#linux-install">${t('linuxGuide')}</a>
            </article>` : ''}
        </div>
        ${DOWNLOADS.linux ? `
          <section class="install-guide" id="linux-install" aria-labelledby="linux-install-title">
            <h3 id="linux-install-title">${t('linuxGuide')}</h3>
            <button class="btn btn-primary distro-trigger" type="button" id="choose-distro" aria-haspopup="dialog" aria-controls="distro-picker">${t('chooseDistro')}</button>
            <div id="distro-instructions">${distroInstructions(selectedDistro)}</div>
            ${distroPicker()}
          </section>` : ''}
      </section>

      <section class="landing-section">
        <div class="section-title"><h2>${t('features')}</h2></div>
        <div class="feature-grid">
          ${[['f1','f1d'],['f2','f2d'],['f3','f3d'],['f4','f4d'],['f5','f5d'],['f6','f6d']].map(([title, text]) => `
            <div class="feature-card">
              <h3>${t(title)}</h3>
              <p>${t(text)}</p>
            </div>`).join('')}
        </div>
      </section>

    </main>

    <footer class="landing-footer">Youtify</footer>
  </div>`;

  const button = document.getElementById('langButton');
  if (button) {
    button.addEventListener('click', () => {
      const index = LANGS.indexOf(lang);
      setLang(LANGS[(index + 1) % LANGS.length]);
      document.getElementById('langButton')?.focus();
    });
  }
  const picker = document.getElementById('distro-picker');
  const instructions = document.getElementById('distro-instructions');
  document.getElementById('choose-distro')?.addEventListener('click', () => {
    picker.returnValue = '';
    picker.showModal();
  });
  picker?.addEventListener('close', () => {
    if (picker.returnValue === '') return;
    const distro = LINUX_DISTROS[Number(picker.returnValue)];
    if (!distro) return;
    selectedDistro = distro;
    instructions.innerHTML = distroInstructions(distro);
    document.getElementById('distro-name')?.focus();
  });
  instructions?.addEventListener('click', async (event) => {
    if (event.target.id !== 'copy-install') return;
    const command = document.getElementById('install-command');
    const status = document.getElementById('copy-status');
    try {
      await navigator.clipboard.writeText(command.textContent);
      status.textContent = t('copied');
    } catch {
      const range = document.createRange();
      range.selectNodeContents(command);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = t('selected');
    }
  });
}

applyLang();
render();

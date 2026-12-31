/* Youtify — сайт только для скачивания приложения. */

const root = document.getElementById('app');
const DOWNLOADS = window.YOUTIFY_DOWNLOADS || {
  installer: "https://github.com/canek565/youtify-site/releases/download/v2.2.5/Youtify-Setup.exe", linux: "https://github.com/canek565/youtify-site/releases/download/v2.2.5/Youtify-Linux-2.2.5.tar.gz"
};

const LANGUAGE_NAMES = { en:"English", uk:"Українська", ru:"Русский", pl:"Polski", de:"Deutsch", es:"Español", fr:"Français", it:"Italiano" };
const apkPath="https://github.com/canek565/youtify-site/releases/download/android-2.5.0-preview.44/Youtify-Android-2.5.0-preview.44.apk";
const previewLabel={ru:"Тестовая версия",uk:"Тестова версія",en:"Preview",pl:"Wersja testowa",de:"Testversion",es:"Versión de prueba",fr:"Version de test",it:"Versione di prova"};
const LANGS = Object.keys(LANGUAGE_NAMES);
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
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    title1: "All your music.",
    title2: "One app.",
    desc: "A music player for Windows and Linux. Build playlists, explore personalized mixes and follow along with synced lyrics.",
    hint: "64-bit Windows 10 or 11 · 54 MB · no account required",
    features: "What you can do",
    f1: "Search across services",
    f1d: "Search Spotify, YouTube Music, Deezer and SoundCloud in one place.",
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
    pageDesc: "Youtify — A music player for Windows and Linux. Build playlists, explore personalized mixes and follow along with synced lyrics.",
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
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    title1: "Уся музика.",
    title2: "Один застосунок.",
    desc: "Музичний програвач для Windows і Linux. Створюй плейлисти, відкривай персональні мікси та читай текст у такт музиці.",
    hint: "64-бітна Windows 10 або 11 · 54 МБ · без реєстрації",
    features: "Можливості застосунку",
    f1: "Пошук у кількох сервісах",
    f1d: "Шукай треки у Spotify, YouTube Music, Deezer і SoundCloud одним запитом.",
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
    pageDesc: "Youtify — Музичний програвач для Windows і Linux. Створюй плейлисти, відкривай персональні мікси та читай текст у такт музиці.",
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
    eyebrow: "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    title1: "Вся музыка.",
    title2: "Одно приложение.",
    desc: "Музыкальный плеер для Windows и Linux. Создавай плейлисты, открывай персональные миксы и следи за текстом в такт музыке.",
    hint: "64-битная Windows 10 или 11 · 54 МБ · без регистрации",
    features: "Возможности приложения",
    f1: "Поиск по нескольким сервисам",
    f1d: "Ищи треки в Spotify, YouTube Music, Deezer и SoundCloud одним запросом.",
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
    pageDesc: "Youtify — Музыкальный плеер для Windows и Linux. Создавай плейлисты, открывай персональные миксы и следи за текстом в такт музыке.",
    languageButton: "Сменить язык"
  }
};

Object.assign(STRINGS, {
  "pl": {
    "chooseDistro": "Wybierz dystrybucję",
    "chooseHint": "Wybierz swoją dystrybucję Linuksa, aby zobaczyć kroki instalacji.",
    "closeDialog": "Zamknij",
    "distroIntro": "Zainstaluj wymagane pakiety. Sprawdź, czy polecenie node --version pokazuje wersję 22 lub nowszą.",
    "deckGuide": "Użyj trybu pulpitu i konsoli. Host potrzebuje Node.js 22+, GTK 3, WebKitGTK 4.1 i GStreamer z obsługą AAC i Opus. Instalator Youtify działa bez sudo.",
    "atomicGuide": "Uruchom instalator w systemie hosta. Zainstaluj środowisko wykonawcze pulpitu na hoście, postępując zgodnie z instrukcjami swojej dystrybucji.",
    "otherDistros": "Inne dystrybucje i kompatybilność",
    "otherGuide": "Archiwum obsługuje x86-64 i ARM64 z glibc. Zainstaluj Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer z AAC i Opus, Python 3, curl i xdg-utils ze swojej dystrybucji.",
    "troubleshoot": "Jeśli w menu brakuje Youtify, uruchom pierwsze polecenie z wyodrębnionego folderu. Brak libwebkit2gtk-4.1 lub libjavascriptcoregtk-4.1 oznacza, że ​​potrzebujesz WebKitGTK 4.1. Po zainstalowaniu wypróbuj drugie polecenie, aby otworzyć aplikację.",
    "checkTools": "Sprawdź wymagane narzędzia",
    "launchCommand": "Uruchom w terminalu",
    "downloads": "Pobierz Youtify",
    "linuxRequirements": "Komputer stacjonarny x86-64 lub ARM64 · Node.js 22+ · WebKitGTK 4.1",
    "linuxGuide": "Zainstaluj na Linuksie",
    "linuxExtract": "Pobierz i rozpakuj archiwum. Otwórz terminal w rozpakowanym folderze i uruchom polecenie:",
    "linuxLaunch": "Instalator wyświetli ścieżkę do programu. Znajdziesz Youtify w menu aplikacji. W Omarchy naciśnij Super + Spacja i wpisz Youtify.",
    "linuxUpdate": "Aktualizuj poprzez Ustawienia → Aktualizacje. Przed przejściem z Linuksa 0.6.3 lub starszego wyeksportuj swój profil Youtify jako JSON i zaimportuj go po instalacji.",
    "copyCommand": "Kopiuj polecenie",
    "copied": "Polecenie skopiowane.",
    "selected": "Wybrano polecenie. Naciśnij Ctrl+C, aby skopiować.",
    "install": "Pobierz dla Windows (.exe)",
    "installLinux": "Pobierz dla systemu Linux (.tar.gz)",
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    "title1": "Cała Twoja muzyka.",
    "title2": "Jedna aplikacja.",
    "desc": "Odtwarzacz muzyki na Windows i Linux. Twórz playlisty, odkrywaj miksy dla siebie i śledź tekst w rytm muzyki.",
    "hint": "64-bitowy Windows 10 lub 11 · konto nie jest wymagane",
    "features": "Co możesz zrobić",
    "f1": "Szukaj w usługach",
    "f1d": "Wyszukuj utwory jednocześnie w Spotify, YouTube Music, Deezer i SoundCloud.",
    "f2": "Trzymaj swoją bibliotekę na swoim urządzeniu",
    "f2d": "Twój profil lokalny przechowuje razem Twoje playlisty, polubione utwory i historię słuchania.",
    "f3": "Odtwarzaj swoje playlisty w odpowiedniej kolejności",
    "f3d": "Przeciągnij ścieżki, aby je zmienić. Youtify ładuje wstępnie następny utwór i odtwarza rekomendacje po zakończeniu listy odtwarzania.",
    "f4": "Udostępnij to, co gra na Discordzie",
    "f4d": "Pokaż utwór, okładkę i postęp odtwarzania w swoim statusie Discord.",
    "f5": "Zrób to swoje",
    "f5d": "Ustaw skalę interfejsu, wybierz kolory i odfiltruj nagrania koncertowe.",
    "f6": "Otrzymuj powiadomienia o aktualizacjach",
    "f6d": "Pobierz i zainstaluj nowe wersje bezpośrednio z Ustawień.",
    "win": "Windows",
    "linux": "Linux",
    "yourPlaylists": "TWOJE LISTY ODTWARZANIA",
    "heroMain": "Strona główna",
    "heroSearch": "Szukaj",
    "heroMix": "Stworzone dla Ciebie",
    "heroPlaylists": "Listy odtwarzania",
    "heroTitle": "Cała Twoja muzyka. Jedna aplikacja.",
    "heroCta": "Rozpocznij wyszukiwanie",
    "heroLiked": "Lubiane utwory",
    "heroPlaylist": "Nocna przejażdżka",
    "heroLibrary": "Twoja biblioteka",
    "pageTitle": "Youtify — muzyka bez granic",
    "pageDesc": "Youtify — Odtwarzacz muzyki na Windows i Linux. Twórz playlisty, odkrywaj miksy dla siebie i śledź tekst w rytm muzyki.",
    "languageButton": "Zmień język"
  },
  "de": {
    "chooseDistro": "Wählen Sie eine Distribution",
    "chooseHint": "Wählen Sie Ihre Linux-Distribution aus, um die Installationsschritte anzuzeigen.",
    "closeDialog": "Schließen",
    "distroIntro": "Installieren Sie die benötigten Pakete. Prüfen Sie mit node --version, ob Node.js 22 oder neuer installiert ist.",
    "deckGuide": "Verwenden Sie den Desktop-Modus und Konsole. Der Host benötigt Node.js 22+, GTK 3, WebKitGTK 4.1 und GStreamer mit AAC- und Opus-Unterstützung. Der Youtify-Installer läuft ohne sudo.",
    "atomicGuide": "Führen Sie das Installationsprogramm auf dem Hostsystem aus. Installieren Sie die Desktop-Laufzeitumgebung gemäß den Anweisungen Ihrer Distribution auf dem Host.",
    "otherDistros": "Andere Distributionen und Kompatibilität",
    "otherGuide": "Das Archiv unterstützt x86-64 und ARM64 mit glibc. Installieren Sie Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer mit AAC und Opus, Python 3, Curl und xdg-utils aus Ihrer Distribution.",
    "troubleshoot": "Wenn Youtify im Menü fehlt, führen Sie den ersten Befehl aus dem extrahierten Ordner aus. Ein fehlendes libwebkit2gtk-4.1 oder libjavascriptcoregtk-4.1 bedeutet, dass Sie WebKitGTK 4.1 benötigen. Versuchen Sie nach der Installation den zweiten Befehl, um die App zu öffnen.",
    "checkTools": "Überprüfen Sie die benötigten Werkzeuge",
    "launchCommand": "Im Terminal starten",
    "downloads": "Laden Sie Youtify herunter",
    "linuxRequirements": "x86-64- oder ARM64-Desktop · Node.js 22+ · WebKitGTK 4.1",
    "linuxGuide": "Unter Linux installieren",
    "linuxExtract": "Laden Sie das Archiv herunter und extrahieren Sie es. Öffnen Sie ein Terminal im extrahierten Ordner und führen Sie Folgendes aus:",
    "linuxLaunch": "Die Installation druckt den Launcher-Pfad. Suchen Sie Youtify im Anwendungsmenü. Drücken Sie in Omarchy Super + Leertaste und geben Sie Youtify ein.",
    "linuxUpdate": "Aktualisieren Sie über Einstellungen → Updates. Bevor Sie von Linux 0.6.3 oder früher wechseln, exportieren Sie Ihr Youtify-Profil als JSON und importieren Sie es nach der Installation.",
    "copyCommand": "Befehl kopieren",
    "copied": "Befehl kopiert.",
    "selected": "Befehl ausgewählt. Drücken Sie zum Kopieren Strg+C.",
    "install": "Für Windows herunterladen (.exe)",
    "installLinux": "Für Linux herunterladen (.tar.gz)",
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    "title1": "All deine Musik.",
    "title2": "Eine App.",
    "desc": "Musikplayer für Windows und Linux. Erstelle Playlists, entdecke persönliche Mixe und lies Songtexte synchron zur Musik mit.",
    "hint": "Windows 10 oder 11 (64 Bit) · kein Konto erforderlich",
    "features": "Was Sie tun können",
    "f1": "Suchen Sie dienstübergreifend",
    "f1d": "Durchsuche Spotify, YouTube Music, Deezer und SoundCloud mit einer einzigen Anfrage.",
    "f2": "Behalten Sie Ihre Bibliothek auf Ihrem Gerät",
    "f2d": "Ihr lokales Profil speichert Ihre Playlists, Lieblingstitel und Ihren Hörverlauf.",
    "f3": "Spielen Sie Ihre Playlists der Reihe nach ab",
    "f3d": "Ziehen Sie Spuren, um sie neu anzuordnen. Youtify lädt den nächsten Titel vorab und spielt Empfehlungen ab, wenn die Wiedergabeliste endet.",
    "f4": "Teilen Sie, was auf Discord läuft",
    "f4d": "Zeigen Sie den Titel, das Cover und den Wiedergabefortschritt in Ihrem Discord-Status an.",
    "f5": "Machen Sie es zu Ihrem",
    "f5d": "Stellen Sie die Skalierung der Benutzeroberfläche ein, wählen Sie Ihre Farben und filtern Sie Konzertaufnahmen heraus.",
    "f6": "Erhalten Sie Update-Benachrichtigungen",
    "f6d": "Laden Sie neue Versionen direkt über die Einstellungen herunter und installieren Sie sie.",
    "win": "Windows",
    "linux": "Linux",
    "yourPlaylists": "DEINE PLAYLISTEN",
    "heroMain": "Startseite",
    "heroSearch": "Suchen",
    "heroMix": "Für Sie gemacht",
    "heroPlaylists": "Wiedergabelisten",
    "heroTitle": "All deine Musik. Eine App.",
    "heroCta": "Beginnen Sie mit der Suche",
    "heroLiked": "Mir gefallen die Titel",
    "heroPlaylist": "Nachtfahrt",
    "heroLibrary": "Ihre Bibliothek",
    "pageTitle": "Youtify – Musik ohne Grenzen",
    "pageDesc": "Youtify — Musikplayer für Windows und Linux. Erstelle Playlists, entdecke persönliche Mixe und lies Songtexte synchron zur Musik mit.",
    "languageButton": "Sprache ändern"
  },
  "es": {
    "chooseDistro": "Elige una distribución",
    "chooseHint": "Elija su distribución de Linux para ver los pasos de instalación.",
    "closeDialog": "Cerrar",
    "distroIntro": "Instala los paquetes necesarios. Comprueba con node --version que tienes la versión 22 o posterior.",
    "deckGuide": "Utilice el modo Escritorio y Konsole. El host necesita Node.js 22+, GTK 3, WebKitGTK 4.1 y GStreamer con soporte para AAC y Opus. El instalador de Youtify se ejecuta sin sudo.",
    "atomicGuide": "Ejecute el instalador en el sistema host. Instale el tiempo de ejecución del escritorio en el host siguiendo las instrucciones de su distribución.",
    "otherDistros": "Otras distribuciones y compatibilidad",
    "otherGuide": "El archivo admite x86-64 y ARM64 con glibc. Instale Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer con AAC y Opus, Python 3, curl y xdg-utils desde su distribución.",
    "troubleshoot": "Si Youtify no aparece en el menú, ejecute el primer comando de la carpeta extraída. Si falta libwebkit2gtk-4.1 o libjavascriptcoregtk-4.1 significa que necesita WebKitGTK 4.1. Una vez instalada, prueba el segundo comando para abrir la aplicación.",
    "checkTools": "Verifique las herramientas requeridas",
    "launchCommand": "Iniciar desde la terminal",
    "downloads": "Descargar Youtify",
    "linuxRequirements": "Escritorio x86-64 o ARM64 · Node.js 22+ · WebKitGTK 4.1",
    "linuxGuide": "Instalar en Linux",
    "linuxExtract": "Descargue y extraiga el archivo. Abra una terminal en la carpeta extraída y ejecute:",
    "linuxLaunch": "La instalación imprime la ruta del iniciador. Encuentra Youtify en el menú de aplicaciones. En Omarchy, presione Super + Espacio y escriba Youtify.",
    "linuxUpdate": "Actualice a través de Configuración → Actualizaciones. Antes de pasar de Linux 0.6.3 o anterior, exporte su perfil de Youtify como JSON e impórtelo después de la instalación.",
    "copyCommand": "comando copiar",
    "copied": "Comando copiado.",
    "selected": "Comando seleccionado. Presione Ctrl+C para copiar.",
    "install": "Descargar para Windows (.exe)",
    "installLinux": "Descargar para Linux (.tar.gz)",
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD",
    "title1": "Toda tu música.",
    "title2": "Una aplicación.",
    "desc": "Reproductor de música para Windows y Linux. Crea listas, descubre mezclas personalizadas y sigue la letra al ritmo de la música.",
    "hint": "Windows 10 u 11 de 64 bits · no se requiere cuenta",
    "features": "que puedes hacer",
    "f1": "Buscar entre servicios",
    "f1d": "Busca canciones en Spotify, YouTube Music, Deezer y SoundCloud a la vez.",
    "f2": "Mantenga su biblioteca en su dispositivo",
    "f2d": "Su perfil local mantiene juntos sus listas de reproducción, las pistas que le gustan y el historial de escucha.",
    "f3": "Reproduce tus listas de reproducción en orden",
    "f3d": "Arrastra las pistas para reorganizarlas. Youtify precarga la siguiente pista y reproduce recomendaciones cuando finaliza la lista de reproducción.",
    "f4": "Comparte lo que se está reproduciendo en Discord",
    "f4d": "Muestra la pista, la portada y el progreso de la reproducción en tu estado de Discord.",
    "f5": "Hazlo tuyo",
    "f5d": "Configure la escala de la interfaz, elija sus colores y filtre grabaciones de conciertos.",
    "f6": "Recibir notificaciones de actualizaciones",
    "f6d": "Descargue e instale nuevas versiones directamente desde Configuración.",
    "win": "Windows",
    "linux": "Linux",
    "yourPlaylists": "TUS LISTAS DE REPRODUCCIÓN",
    "heroMain": "Inicio",
    "heroSearch": "Buscar",
    "heroMix": "hecho para ti",
    "heroPlaylists": "Listas de reproducción",
    "heroTitle": "Toda tu música. Una aplicación.",
    "heroCta": "Empezar a buscar",
    "heroLiked": "Pistas que me gustan",
    "heroPlaylist": "viaje nocturno",
    "heroLibrary": "Tu biblioteca",
    "pageTitle": "Youtify: música sin fronteras",
    "pageDesc": "Youtify — Reproductor de música para Windows y Linux. Crea listas, descubre mezclas personalizadas y sigue la letra al ritmo de la música.",
    "languageButton": "Cambiar idioma"
  }
});
Object.assign(STRINGS,{"fr":{"chooseDistro":"Choisir une distribution","chooseHint":"Sélectionnez votre distribution Linux pour afficher les étapes.","closeDialog":"Fermer","distroIntro":"Installez les dépendances et vérifiez que node --version indique au moins 22.","deckGuide":"Utilisez le mode Bureau et Konsole. Installez Node.js 22+, GTK 3, WebKitGTK 4.1 et GStreamer avec AAC et Opus sur le système hôte. Youtify s’installe sans sudo.","atomicGuide":"Installez les dépendances sur le système hôte selon les instructions de votre distribution, puis lancez le programme d’installation sur cet hôte.","otherDistros":"Autres distributions et compatibilité","otherGuide":"L’archive prend en charge x86-64 et ARM64 avec glibc. Installez Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer avec AAC et Opus, Python 3, curl et xdg-utils.","troubleshoot":"Si Youtify ne figure pas dans le menu, exécutez la première commande dans le dossier extrait. Si libwebkit2gtk-4.1 ou libjavascriptcoregtk manque, installez WebKitGTK 4.1.","checkTools":"Vérifier les outils requis","launchCommand":"Démarrer depuis le terminal","downloads":"Télécharger Youtify","linuxRequirements":"Bureau x86-64 ou ARM64 · Node.js 22+ · WebKitGTK 4.1","linuxGuide":"Installer sous Linux","linuxExtract":"Téléchargez et décompressez l’archive. Ouvrez un terminal dans le dossier extrait et exécutez la commande suivante.","linuxLaunch":"Le programme affiche le chemin du lanceur. Retrouvez Youtify dans le menu des applications. Sur Omarchy, appuyez sur Super + Espace et tapez Youtify.","linuxUpdate":"Utilisez Paramètres → Mises à jour. Depuis Linux 0.6.3 ou une version antérieure, exportez votre profil en JSON puis importez-le après l’installation.","copyCommand":"Copier la commande","copied":"Commande copiée.","selected":"Commande sélectionnée. Appuyez sur Ctrl+C pour copier.","install":"Télécharger pour Windows (.exe)","installLinux":"Télécharger pour Linux (.tar.gz)","eyebrow":"SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD","title1":"Toute votre musique.","title2":"Une seule appli.","desc":"Lecteur de musique pour Windows et Linux. Créez des playlists, découvrez des mix personnalisés et suivez les paroles en rythme.","hint":"Windows 10 ou 11 64 bits · sans compte","features":"Fonctionnalités","f1":"Recherche multiservice","f1d":"Recherchez des titres sur Spotify, YouTube Music, Deezer et SoundCloud en une seule fois.","f2":"Votre bibliothèque locale","f2d":"Votre profil conserve vos playlists, vos favoris et votre historique sur cet appareil.","f3":"Lecture dans l’ordre","f3d":"Réorganisez les titres par glisser-déposer. Youtify prépare le titre suivant et propose des recommandations à la fin.","f4":"Partage sur Discord","f4d":"Affichez le titre, la pochette et la progression dans votre statut Discord.","f5":"Personnalisation","f5d":"Ajustez la taille, les couleurs et le filtre des versions live.","f6":"Notifications de mise à jour","f6d":"Téléchargez et installez les nouvelles versions depuis les paramètres.","win":"Windows","linux":"Linux","yourPlaylists":"VOS PLAYLISTS","heroMain":"Accueil","heroSearch":"Recherche","heroMix":"Pour vous","heroPlaylists":"Playlists","heroTitle":"Toute votre musique.\nUne seule appli.","heroCta":"Lancer la recherche","heroLiked":"Titres favoris","heroPlaylist":"Virée nocturne","heroLibrary":"Votre bibliothèque","pageTitle":"Youtify — musique sans frontières","pageDesc":"Youtify — Lecteur de musique pour Windows et Linux. Créez des playlists, découvrez des mix personnalisés et suivez les paroles en rythme.","languageButton":"Changer de langue"},"it":{"chooseDistro":"Scegli la distribuzione","chooseHint":"Seleziona la distribuzione Linux per vedere le istruzioni.","closeDialog":"Chiudi","distroIntro":"Installa le dipendenze e verifica che node --version indichi almeno 22.","deckGuide":"Usa la modalità desktop e Konsole. Installa Node.js 22+, GTK 3, WebKitGTK 4.1 e GStreamer con AAC e Opus sul sistema host. Youtify si installa senza sudo.","atomicGuide":"Installa le dipendenze sul sistema host seguendo le indicazioni della distribuzione, quindi avvia il programma di installazione sullo stesso sistema.","otherDistros":"Altre distribuzioni e compatibilità","otherGuide":"L’archivio supporta x86-64 e ARM64 con glibc. Installa Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer con AAC e Opus, Python 3, curl e xdg-utils.","troubleshoot":"Se Youtify non appare nel menu, esegui il primo comando nella cartella estratta. Se manca libwebkit2gtk-4.1 o libjavascriptcoregtk, installa WebKitGTK 4.1.","checkTools":"Verifica gli strumenti richiesti","launchCommand":"Avvia da terminale","downloads":"Scarica Youtify","linuxRequirements":"Desktop x86-64 o ARM64 · Node.js 22+ · WebKitGTK 4.1","linuxGuide":"Installa su Linux","linuxExtract":"Scarica ed estrai l’archivio. Apri un terminale nella cartella estratta ed esegui il comando seguente.","linuxLaunch":"L’installazione mostra il percorso di avvio. Cerca Youtify nel menu delle applicazioni. Su Omarchy premi Super + Spazio e digita Youtify.","linuxUpdate":"Usa Impostazioni → Aggiornamenti. Da Linux 0.6.3 o versioni precedenti, esporta il profilo in JSON e importalo dopo l’installazione.","copyCommand":"Copia comando","copied":"Comando copiato.","selected":"Comando selezionato. Premi Ctrl+C per copiarlo.","install":"Scarica per Windows (.exe)","installLinux":"Scarica per Linux (.tar.gz)","eyebrow":"SPOTIFY + YOUTUBE MUSIC + DEEZER + SOUNDCLOUD","title1":"Tutta la tua musica.","title2":"Una sola app.","desc":"Lettore musicale per Windows e Linux. Crea playlist, scopri mix personalizzati e segui i testi a tempo di musica.","hint":"Windows 10 o 11 a 64 bit · senza account","features":"Funzionalità","f1":"Ricerca su più servizi","f1d":"Cerca brani su Spotify, YouTube Music, Deezer e SoundCloud in un’unica ricerca.","f2":"Libreria sul dispositivo","f2d":"Il profilo locale conserva playlist, preferiti e cronologia.","f3":"Riproduzione in ordine","f3d":"Trascina i brani per riordinarli. Youtify prepara il prossimo brano e propone suggerimenti alla fine.","f4":"Condivisione su Discord","f4d":"Mostra titolo, copertina e avanzamento nello stato Discord.","f5":"Personalizzazione","f5d":"Regola le dimensioni, i colori e il filtro delle versioni dal vivo.","f6":"Notifiche di aggiornamento","f6d":"Scarica e installa le nuove versioni dalle impostazioni.","win":"Windows","linux":"Linux","yourPlaylists":"LE TUE PLAYLIST","heroMain":"Home","heroSearch":"Cerca","heroMix":"Per te","heroPlaylists":"Playlist","heroTitle":"Tutta la tua musica.\nUna sola app.","heroCta":"Inizia la ricerca","heroLiked":"Brani preferiti","heroPlaylist":"Viaggio notturno","heroLibrary":"La tua libreria","pageTitle":"Youtify — musica senza confini","pageDesc":"Youtify — Lettore musicale per Windows e Linux. Crea playlist, scopri mix personalizzati e segui i testi a tempo di musica.","languageButton":"Cambia lingua"}});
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
  { names: ['Debian'], command: 'sudo apt install libwebkit2gtk-4.1-0 gstreamer1.0-plugins-good gstreamer1.0-libav python3 curl xdg-utils' },
  { names: ['Fedora'], note: 'otherGuide' },
  { names: ['Arch Linux'], command: 'sudo pacman -Syu --needed nodejs webkit2gtk-4.1 gst-plugins-good gst-libav python curl xdg-utils' },
  { names: ['openSUSE'], note: 'otherGuide' },
  { names: ['Void Linux (glibc)'], note: 'otherGuide' },
  { names: ['Gentoo (glibc)'], note: 'otherGuide' }
].flatMap(({names, ...options}) => names.map(name => ({name, ...options}))).sort((a, b) => a.name.localeCompare(b.name));
LINUX_DISTROS.push({ label: 'otherDistros', note: 'otherGuide' });

let selectedDistro = null;

function distroName(distro) {
  return distro.name || t(distro.label);
}

const distroExamples = {
  'Arch Linux': 'CachyOS · EndeavourOS · Manjaro · Garuda Linux · Omarchy',
  'Debian': 'Ubuntu · Linux Mint · Pop!_OS · Zorin OS · elementary OS · Kali Linux',
  'Fedora': 'Nobara · Bazzite · Silverblue · Kinoite · RHEL · Rocky Linux · AlmaLinux',
  'openSUSE': 'Leap · Tumbleweed'
};

const flatInfo={
 ru:"Для x86_64. Установите Flatpak и выполните команду в терминале. Пакет и обновления поступают из репозитория Youtify. Для обновления используйте flatpak update.",
 en:"For x86_64. Install Flatpak and run the command in a terminal. The Youtify repository provides the app and updates. Use flatpak update to update.",
 uk:"Для x86_64. Встановіть Flatpak і виконайте команду в терміналі. Джерело — репозиторій Youtify. Для оновлення виконайте flatpak update.",
 de:"Für x86_64. Flatpak installieren und den Befehl im Terminal ausführen. Quelle ist das Youtify-Repository. Aktualisieren mit flatpak update.",
 fr:"Pour x86_64. Installez Flatpak et lancez la commande dans le terminal. Source : dépôt Youtify. Mise à jour avec flatpak update.",
 pl:"Dla x86_64. Zainstaluj Flatpak i uruchom polecenie w terminalu. Źródłem jest repozytorium Youtify. Aktualizuj przez flatpak update.",
 es:"Para x86_64. Instala Flatpak y ejecuta el comando en la terminal. El repositorio de Youtify ofrece la aplicación y sus actualizaciones. Usa flatpak update.",
 it:"Per x86_64. Installa Flatpak ed esegui il comando nel terminale. Il pacchetto proviene dal repository Youtify. Aggiorna con flatpak update."
};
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
            <button type="submit" class="distro-option" value="${index}"><strong>${distroName(distro)}</strong>${distroExamples[distro.name] ? `<small style="display:block;margin-top:6px;font-size:12px;line-height:1.55;color:#a9c6b5;white-space:normal">${distroExamples[distro.name]}</small>` : ''}</button>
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
        <select class="lang-button" id="langButton" aria-label="${t('languageButton')}">${LANGS.map(value => `<option value="${value}" ${value === lang ? "selected" : ""}>${LANGUAGE_NAMES[value]}</option>`).join("")}</select>
      </div>
    </header>

    <main>
      <section class="hero-landing">
        <div class="hero-landing-content">
          <div class="hero-eyebrow">${t('eyebrow')}</div>
          <h1>${t('title1')}<br /><span>${t('title2')}</span></h1>
          <p>${t('desc')}</p>
<div class="landing-actions"><a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">↓ Windows</a><a class="btn btn-outline" href="${DOWNLOADS.linux}" download>↓ Linux</a><a class="btn android-cta" href="${apkPath}" download>↓ Android <small>${previewLabel[lang]}</small></a></div><div class="edition">v2.2.5 <a class="install-link" href="#linux-install">${t('linuxGuide')} ↘</a></div></div><div class="sleeve" aria-hidden="true"><div class="disc"></div><svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#064b43"/><stop offset=".65" stop-color="#82edbb"/><stop offset="1" stop-color="#eff199"/></linearGradient><filter id="noise"><feTurbulence baseFrequency=".63" numOctaves="3" stitchTiles="stitch"/></filter></defs>
<rect width="400" height="400" fill="url(#a)"/><circle cx="254" cy="176" r="101" fill="#ff7956"/>
<path d="M0 158H400" stroke="#92e8ac" stroke-width="1"/><path d="M0 168H400" stroke="#92e8ac" stroke-width="1.5"/><path d="M0 178H400" stroke="#92e8ac" stroke-width="2"/><path d="M0 188H400" stroke="#92e8ac" stroke-width="2.5"/><path d="M0 198H400" stroke="#92e8ac" stroke-width="3"/><path d="M0 208H400" stroke="#92e8ac" stroke-width="3.5"/><path d="M0 218H400" stroke="#92e8ac" stroke-width="4"/><path d="M0 228H400" stroke="#92e8ac" stroke-width="4.5"/><path d="M0 238H400" stroke="#92e8ac" stroke-width="5"/><path d="M0 248H400" stroke="#92e8ac" stroke-width="5.5"/>
<path fill="#478873" d="M0 400 L0 215 L4 217 L8 218 L12 220 L16 223 L20 232 L24 233 L28 236 L32 236 L36 241 L40 243 L44 239 L48 244 L52 244 L56 240 L60 243 L64 242 L68 241 L72 237 L76 234 L80 236 L84 231 L88 232 L92 228 L96 231 L100 227 L104 228 L108 226 L112 228 L116 227 L120 221 L124 225 L128 224 L132 222 L136 224 L140 225 L144 223 L148 227 L152 228 L156 224 L160 229 L164 228 L168 228 L172 223 L176 221 L180 221 L184 222 L188 222 L192 219 L196 212 L200 210 L204 206 L208 207 L212 199 L216 196 L220 198 L224 190 L228 187 L232 189 L236 181 L240 179 L244 179 L248 177 L252 177 L256 173 L260 178 L264 177 L268 179 L272 174 L276 177 L280 177 L284 184 L288 182 L292 186 L296 190 L300 194 L304 197 L308 197 L312 203 L316 205 L320 205 L324 210 L328 211 L332 213 L336 212 L340 212 L344 217 L348 213 L352 216 L356 214 L360 219 L364 217 L368 219 L372 215 L376 219 L380 218 L384 214 L388 216 L392 215 L396 217 L400 216 V400Z"/><path fill="#286b5e" d="M0 400 L0 276 L4 273 L8 269 L12 266 L16 264 L20 267 L24 262 L28 261 L32 256 L36 256 L40 254 L44 246 L48 248 L52 246 L56 239 L60 241 L64 239 L68 237 L72 233 L76 231 L80 234 L84 230 L88 232 L92 229 L96 233 L100 230 L104 232 L108 231 L112 234 L116 234 L120 228 L124 232 L128 230 L132 227 L136 228 L140 227 L144 223 L148 225 L152 225 L156 218 L160 222 L164 219 L168 217 L172 211 L176 207 L180 207 L184 208 L188 208 L192 207 L196 201 L200 202 L204 201 L208 205 L212 202 L216 203 L220 210 L224 207 L228 209 L232 217 L236 215 L240 218 L244 224 L248 227 L252 232 L256 232 L260 242 L264 244 L268 248 L272 245 L276 250 L280 250 L284 258 L288 256 L292 259 L296 261 L300 262 L304 263 L308 260 L312 263 L316 262 L320 258 L324 261 L328 259 L332 258 L336 255 L340 252 L344 255 L348 251 L352 252 L356 249 L360 255 L364 252 L368 254 L372 251 L376 256 L380 255 L384 252 L388 254 L392 254 L396 257 L400 255 V400Z"/><path fill="#215951" d="M0 400 L0 255 L4 251 L8 245 L12 241 L16 240 L20 244 L24 240 L28 241 L32 238 L36 241 L40 241 L44 237 L48 242 L52 243 L56 239 L60 244 L64 245 L68 246 L72 244 L76 243 L80 248 L84 245 L88 248 L92 245 L96 249 L100 246 L104 248 L108 246 L112 248 L116 247 L120 241 L124 244 L128 242 L132 239 L136 241 L140 241 L144 238 L148 242 L152 244 L156 240 L160 247 L164 248 L168 250 L172 248 L176 249 L180 254 L184 260 L188 264 L192 267 L196 265 L200 271 L204 273 L208 280 L212 279 L216 282 L220 290 L224 288 L228 290 L232 296 L236 292 L240 293 L244 297 L248 296 L252 297 L256 293 L260 298 L264 295 L268 294 L272 286 L276 286 L280 282 L284 285 L288 279 L292 278 L296 278 L300 276 L304 275 L308 270 L312 272 L316 271 L320 266 L324 268 L328 267 L332 267 L336 264 L340 263 L344 266 L348 263 L352 265 L356 262 L360 267 L364 264 L368 266 L372 262 L376 265 L380 263 L384 258 L388 258 L392 255 L396 255 L400 251 V400Z"/><path fill="#164640" d="M0 400 L0 261 L4 262 L8 261 L12 262 L16 264 L20 272 L24 272 L28 276 L32 276 L36 281 L40 283 L44 279 L48 285 L52 286 L56 283 L60 287 L64 287 L68 287 L72 285 L76 283 L80 287 L84 283 L88 286 L92 283 L96 288 L100 285 L104 287 L108 287 L112 291 L116 292 L120 288 L124 294 L128 295 L132 295 L136 299 L140 302 L144 302 L148 308 L152 312 L156 310 L160 318 L164 319 L168 321 L172 319 L176 319 L180 321 L184 325 L188 326 L192 325 L196 319 L200 320 L204 317 L208 318 L212 312 L216 309 L220 312 L224 303 L228 300 L232 302 L236 293 L240 290 L244 289 L248 285 L252 284 L256 278 L260 281 L264 278 L268 277 L272 270 L276 270 L280 268 L284 273 L288 269 L292 270 L296 272 L300 273 L304 274 L308 271 L312 275 L316 275 L320 273 L324 276 L328 275 L332 275 L336 273 L340 271 L344 274 L348 269 L352 271 L356 267 L360 271 L364 267 L368 268 L372 263 L376 265 L380 263 L384 258 L388 259 L392 258 L396 259 L400 257 V400Z"/><path fill="#0c3531" d="M0 400 L0 329 L4 329 L8 327 L12 326 L16 327 L20 333 L24 330 L28 331 L32 329 L36 331 L40 331 L44 326 L48 330 L52 329 L56 325 L60 329 L64 328 L68 328 L72 326 L76 325 L80 329 L84 327 L88 330 L92 329 L96 334 L100 332 L104 336 L108 336 L112 340 L116 340 L120 335 L124 339 L128 339 L132 336 L136 337 L140 337 L144 333 L148 335 L152 334 L156 327 L160 329 L164 326 L168 322 L172 315 L176 310 L180 308 L184 307 L188 305 L192 301 L196 292 L200 291 L204 287 L208 288 L212 282 L216 280 L220 284 L224 278 L228 278 L232 283 L236 278 L240 278 L244 282 L248 282 L252 285 L256 284 L260 291 L264 292 L268 295 L272 291 L276 294 L280 294 L284 301 L288 298 L292 301 L296 303 L300 304 L304 305 L308 302 L312 305 L316 305 L320 302 L324 305 L328 304 L332 304 L336 301 L340 299 L344 303 L348 300 L352 303 L356 301 L360 307 L364 306 L368 310 L372 309 L376 315 L380 316 L384 315 L388 319 L392 322 L396 326 L400 327 V400Z"/><path fill="#062926" d="M0 400 L0 360 L4 356 L8 352 L12 349 L16 348 L20 352 L24 349 L28 349 L32 346 L36 349 L40 349 L44 344 L48 349 L52 349 L56 345 L60 349 L64 349 L68 348 L72 346 L76 344 L80 347 L84 343 L88 345 L92 341 L96 344 L100 338 L104 339 L108 335 L112 336 L116 332 L120 324 L124 325 L128 321 L132 316 L136 315 L140 312 L144 307 L148 308 L152 307 L156 301 L160 305 L164 303 L168 302 L172 298 L176 297 L180 300 L184 304 L188 307 L192 308 L196 305 L200 309 L204 311 L208 317 L212 316 L216 319 L220 328 L224 326 L228 328 L232 336 L236 333 L240 335 L244 340 L248 341 L252 344 L256 342 L260 348 L264 348 L268 349 L272 344 L276 345 L280 344 L284 349 L288 345 L292 346 L296 347 L300 348 L304 349 L308 346 L312 350 L316 350 L320 348 L324 352 L328 353 L332 354 L336 353 L340 353 L344 359 L348 357 L352 361 L356 360 L360 367 L364 366 L368 369 L372 367 L376 371 L380 370 L384 366 L388 367 L392 366 L396 366 L400 362 V400Z"/><path fill="#031b1b" d="M0 400 L0 355 L4 353 L8 350 L12 349 L16 349 L20 355 L24 353 L28 354 L32 352 L36 355 L40 355 L44 350 L48 354 L52 353 L56 348 L60 350 L64 348 L68 346 L72 342 L76 339 L80 341 L84 336 L88 337 L92 332 L96 335 L100 331 L104 332 L108 331 L112 333 L116 333 L120 328 L124 333 L128 334 L132 333 L136 338 L140 340 L144 341 L148 348 L152 352 L156 351 L160 360 L164 363 L168 367 L172 366 L176 368 L180 373 L184 379 L188 383 L192 385 L196 382 L200 385 L204 385 L208 389 L212 386 L216 386 L220 391 L224 386 L228 385 L232 389 L236 382 L240 381 L244 383 L248 380 L252 381 L256 377 L260 381 L264 379 L268 380 L272 373 L276 375 L280 373 L284 378 L288 375 L292 377 L296 379 L300 380 L304 381 L308 378 L312 382 L316 382 L320 379 L324 382 L328 381 L332 381 L336 377 L340 375 L344 377 L348 371 L352 371 L356 366 L360 369 L364 363 L368 362 L372 355 L376 356 L380 351 L384 344 L388 342 L392 338 L396 337 L400 332 V400Z"/>
<rect width="400" height="400" filter="url(#noise)" opacity=".22"/><g fill="#fbffdf" font-family="Manrope, sans-serif" font-weight="800"><text x="23" y="46" font-size="24">youtify.</text><text x="374" y="40" font-size="11" text-anchor="end" letter-spacing="2">STEREO</text></g><g fill="#fdffdc"><circle cx="15" cy="56" r="0.4"/><circle cx="106" cy="97" r="0.8"/><circle cx="197" cy="138" r="1.2000000000000002"/><circle cx="288" cy="85" r="1.6"/><circle cx="379" cy="126" r="0.4"/><circle cx="95" cy="73" r="0.8"/><circle cx="186" cy="114" r="1.2000000000000002"/><circle cx="277" cy="61" r="1.6"/><circle cx="368" cy="102" r="0.4"/><circle cx="84" cy="143" r="0.8"/><circle cx="175" cy="90" r="1.2000000000000002"/><circle cx="266" cy="131" r="1.6"/><circle cx="357" cy="78" r="0.4"/><circle cx="73" cy="119" r="0.8"/><circle cx="164" cy="66" r="1.2000000000000002"/><circle cx="255" cy="107" r="1.6"/><circle cx="346" cy="148" r="0.4"/><circle cx="62" cy="95" r="0.8"/><circle cx="153" cy="136" r="1.2000000000000002"/><circle cx="244" cy="83" r="1.6"/><circle cx="335" cy="124" r="0.4"/><circle cx="51" cy="71" r="0.8"/><circle cx="142" cy="112" r="1.2000000000000002"/><circle cx="233" cy="59" r="1.6"/></g></svg><div class="ticker"><b>Ⅱ</b><i><em style="height:6px"></em><em style="height:9px"></em><em style="height:30px"></em><em style="height:23px"></em><em style="height:28px"></em><em style="height:24px"></em><em style="height:10px"></em><em style="height:11px"></em><em style="height:7px"></em><em style="height:34px"></em><em style="height:16px"></em><em style="height:31px"></em><em style="height:18px"></em><em style="height:9px"></em><em style="height:14px"></em><em style="height:13px"></em><em style="height:36px"></em><em style="height:8px"></em><em style="height:31px"></em><em style="height:13px"></em><em style="height:7px"></em><em style="height:16px"></em><em style="height:19px"></em><em style="height:35px"></em><em style="height:11px"></em><em style="height:29px"></em><em style="height:8px"></em><em style="height:10px"></em><em style="height:16px"></em><em style="height:26px"></em><em style="height:32px"></em><em style="height:18px"></em><em style="height:25px"></em><em style="height:6px"></em><em style="height:15px"></em><em style="height:13px"></em><em style="height:32px"></em><em style="height:27px"></em><em style="height:22px"></em><em style="height:20px"></em><em style="height:6px"></em><em style="height:19px"></em><em style="height:8px"></em><em style="height:36px"></em><em style="height:20px"></em><em style="height:25px"></em></i><small>2:20</small></div></div></section>

      <section class="landing-section" id="downloads" aria-labelledby="downloads-title">
        <div class="section-title"><h2 id="downloads-title">${t('downloads')}</h2></div>
        <div class="release-grid">
          <article class="release-card">
            <h3>${t('win')} 2.2.5</h3>
            <p>${t('hint')}</p>
            <a class="btn btn-primary" href="${DOWNLOADS.installer}" download="Youtify-Setup.exe">${t('install')}</a>
          </article>
          ${DOWNLOADS.linux ? `
            <article class="release-card">
              <h3>${t('linux')} 2.2.5</h3>
              <p>${t('linuxRequirements')}</p>
              <a class="btn btn-primary" href="${DOWNLOADS.linux}" download>${t('installLinux')}</a>
              <a class="btn" href="#flatpak">Flatpak 2.2.0</a> <a class="install-link" href="#linux-install">${t('linuxGuide')}</a>
            </article>` : ''}
          <article class="release-card mobile-release">
            <h3>Android 2.5.0</h3>
            <small>${previewLabel[lang]} · 44</small>
            <p>Android 8.0+ · APK</p>
            <a class="btn btn-primary" href="${apkPath}" download>↓ Android (.apk)</a>
            <svg aria-hidden="true" viewBox="0 0 110 190" fill="none" stroke="currentColor" stroke-width="5"><rect x="6" y="6" width="98" height="178" rx="20"/><path d="M41 19h28M22 93h10m6-19v38m10-52v67m10-40v14m10-36v56m10-42v28m6-14h6" stroke-linecap="round"/></svg>
          </article>
        </div>
        ${DOWNLOADS.linux ? `
          <section class="install-guide" id="linux-install" aria-labelledby="linux-install-title">
            <h3 id="linux-install-title">${t('linuxGuide')}</h3>
            <h4 style="margin:24px 0 10px">01 · Linux (.tar.gz) · x86_64 / ARM64</h4><button class="btn btn-primary distro-trigger" type="button" id="choose-distro" aria-haspopup="dialog" aria-controls="distro-picker">${t('chooseDistro')}</button>
            <div id="distro-instructions">${distroInstructions(selectedDistro)}</div>
            <div id="flatpak" style="margin-top:30px;border-top:1px solid #ffffff22;padding-top:24px">
              <h4>02 · Flatpak 2.2.0 · x86_64</h4>
              <p>${flatInfo[lang]}</p>
              <div class="install-command"><code id="flat-command">flatpak install --user https://raw.githubusercontent.com/canek565/youtify-site/master/youtify.flatpakref</code>
              <button type="button" id="copy-flat" class="btn btn-outline">${t('copyCommand')}</button></div>
              <span class="copy-status" id="flat-status" role="status"></span>
              <a class="btn btn-primary" href="https://raw.githubusercontent.com/canek565/youtify-site/master/youtify.flatpakref" download>↓ Youtify.flatpakref</a>
              <a class="btn" href="https://raw.githubusercontent.com/canek565/youtify-site/master/flatpak/Youtify-2.2.0.flatpak" download>↓ .flatpak · x86_64</a>
              <details><summary>${t('launchCommand')}</summary><pre><code>flatpak run io.github.canek565.Youtify</code></pre></details>
            </div>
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
    button.addEventListener('change', event => {
      setLang(event.target.value);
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
  document.getElementById('linux-install')?.addEventListener('click', async (event) => {
    const flat=event.target.id==='copy-flat';
    if (!flat && event.target.id !== 'copy-install') return;
    const command = document.getElementById(flat?'flat-command':'install-command');
    const status = document.getElementById(flat?'flat-status':'copy-status');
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

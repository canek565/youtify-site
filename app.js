/* Youtify — сайт только для скачивания приложения. */

const root = document.getElementById('app');
const DOWNLOADS = window.YOUTIFY_DOWNLOADS || {
  installer: "https://youtify-site.vercel.app/downloads/v0.4.9/Youtify-Setup.exe"
};

const LANGUAGE_NAMES = { en:"English", uk:"Українська", ru:"Русский", pl:"Polski", de:"Deutsch", es:"Español", fr:"Français", it:"Italiano" };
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
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    "title1": "Cała Twoja muzyka.",
    "title2": "Jedna aplikacja.",
    "desc": "Wyszukaj Spotify, YouTube Music i Deezer z jednego odtwarzacza muzycznego. Twórz playlisty, znajduj nagrania studyjne i wracaj do swoich ulubionych utworów.",
    "hint": "64-bitowy Windows 10 lub 11 · konto nie jest wymagane",
    "features": "Co możesz zrobić",
    "f1": "Szukaj w usługach",
    "f1d": "Znajdź utwory z YouTube Music i Deezer w jednym wyszukiwaniu. Możesz także włączyć wyszukiwanie Spotify w Ustawieniach.",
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
    "pageDesc": "Pobierz Youtify na Windows i Linux. Przeszukuj Spotify, YouTube Music i Deezer, organizuj playlisty i słuchaj nagrań studyjnych.",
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
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    "title1": "All deine Musik.",
    "title2": "Eine App.",
    "desc": "Durchsuchen Sie Spotify, YouTube Music und Deezer von einem Musikplayer aus. Erstellen Sie Wiedergabelisten, finden Sie Studioaufnahmen und hören Sie sich Ihre Lieblingstitel noch einmal an.",
    "hint": "Windows 10 oder 11 (64 Bit) · kein Konto erforderlich",
    "features": "Was Sie tun können",
    "f1": "Suchen Sie dienstübergreifend",
    "f1d": "Finden Sie Titel von YouTube Music und Deezer in einer Suche. Sie können die Spotify-Suche auch in den Einstellungen aktivieren.",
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
    "pageDesc": "Laden Sie Youtify für Windows und Linux herunter. Durchsuchen Sie Spotify, YouTube Music und Deezer, organisieren Sie Wiedergabelisten und hören Sie sich Studioaufnahmen an.",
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
    "eyebrow": "SPOTIFY + YOUTUBE MUSIC + DEEZER",
    "title1": "Toda tu música.",
    "title2": "Una aplicación.",
    "desc": "Busque Spotify, YouTube Music y Deezer desde un solo reproductor de música. Crea listas de reproducción, encuentra grabaciones de estudio y vuelve a visitar tus pistas favoritas.",
    "hint": "Windows 10 u 11 de 64 bits · no se requiere cuenta",
    "features": "que puedes hacer",
    "f1": "Buscar entre servicios",
    "f1d": "Encuentra pistas de YouTube Music y Deezer en una sola búsqueda. También puedes habilitar la búsqueda de Spotify en Configuración.",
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
    "pageDesc": "Descarga Youtify para Windows y Linux. Busque en Spotify, YouTube Music y Deezer, organice listas de reproducción y escuche grabaciones de estudio.",
    "languageButton": "Cambiar idioma"
  }
});
Object.assign(STRINGS,{"fr":{"chooseDistro":"Choisir une distribution","chooseHint":"Sélectionnez votre distribution Linux pour afficher les étapes.","closeDialog":"Fermer","distroIntro":"Installez les dépendances et vérifiez que node --version indique au moins 22.","deckGuide":"Utilisez le mode Bureau et Konsole. Installez Node.js 22+, GTK 3, WebKitGTK 4.1 et GStreamer avec AAC et Opus sur le système hôte. Youtify s’installe sans sudo.","atomicGuide":"Installez les dépendances sur le système hôte selon les instructions de votre distribution, puis lancez le programme d’installation sur cet hôte.","otherDistros":"Autres distributions et compatibilité","otherGuide":"L’archive prend en charge x86-64 et ARM64 avec glibc. Installez Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer avec AAC et Opus, Python 3, curl et xdg-utils.","troubleshoot":"Si Youtify ne figure pas dans le menu, exécutez la première commande dans le dossier extrait. Si libwebkit2gtk-4.1 ou libjavascriptcoregtk manque, installez WebKitGTK 4.1.","checkTools":"Vérifier les outils requis","launchCommand":"Démarrer depuis le terminal","downloads":"Télécharger Youtify","linuxRequirements":"Bureau x86-64 ou ARM64 · Node.js 22+ · WebKitGTK 4.1","linuxGuide":"Installer sous Linux","linuxExtract":"Téléchargez et décompressez l’archive. Ouvrez un terminal dans le dossier extrait et exécutez la commande suivante.","linuxLaunch":"Le programme affiche le chemin du lanceur. Retrouvez Youtify dans le menu des applications. Sur Omarchy, appuyez sur Super + Espace et tapez Youtify.","linuxUpdate":"Utilisez Paramètres → Mises à jour. Depuis Linux 0.6.3 ou une version antérieure, exportez votre profil en JSON puis importez-le après l’installation.","copyCommand":"Copier la commande","copied":"Commande copiée.","selected":"Commande sélectionnée. Appuyez sur Ctrl+C pour copier.","install":"Télécharger pour Windows (.exe)","installLinux":"Télécharger pour Linux (.tar.gz)","eyebrow":"SPOTIFY + YOUTUBE MUSIC + DEEZER","title1":"Toute votre musique.","title2":"Une seule appli.","desc":"Recherchez sur Spotify, YouTube Music et Deezer. Créez des playlists et retrouvez vos enregistrements studio préférés.","hint":"Windows 10 ou 11 64 bits · sans compte","features":"Fonctionnalités","f1":"Recherche multiservice","f1d":"Recherchez sur YouTube Music et Deezer en même temps. Activez Spotify dans les paramètres.","f2":"Votre bibliothèque locale","f2d":"Votre profil conserve vos playlists, vos favoris et votre historique sur cet appareil.","f3":"Lecture dans l’ordre","f3d":"Réorganisez les titres par glisser-déposer. Youtify prépare le titre suivant et propose des recommandations à la fin.","f4":"Partage sur Discord","f4d":"Affichez le titre, la pochette et la progression dans votre statut Discord.","f5":"Personnalisation","f5d":"Ajustez la taille, les couleurs et le filtre des versions live.","f6":"Notifications de mise à jour","f6d":"Téléchargez et installez les nouvelles versions depuis les paramètres.","win":"Windows","linux":"Linux","yourPlaylists":"VOS PLAYLISTS","heroMain":"Accueil","heroSearch":"Recherche","heroMix":"Pour vous","heroPlaylists":"Playlists","heroTitle":"Toute votre musique.\nUne seule appli.","heroCta":"Lancer la recherche","heroLiked":"Titres favoris","heroPlaylist":"Virée nocturne","heroLibrary":"Votre bibliothèque","pageTitle":"Youtify — musique sans frontières","pageDesc":"Téléchargez Youtify pour Windows et Linux. Explorez Spotify, YouTube Music et Deezer, créez des playlists et écoutez des versions studio.","languageButton":"Changer de langue"},"it":{"chooseDistro":"Scegli la distribuzione","chooseHint":"Seleziona la distribuzione Linux per vedere le istruzioni.","closeDialog":"Chiudi","distroIntro":"Installa le dipendenze e verifica che node --version indichi almeno 22.","deckGuide":"Usa la modalità desktop e Konsole. Installa Node.js 22+, GTK 3, WebKitGTK 4.1 e GStreamer con AAC e Opus sul sistema host. Youtify si installa senza sudo.","atomicGuide":"Installa le dipendenze sul sistema host seguendo le indicazioni della distribuzione, quindi avvia il programma di installazione sullo stesso sistema.","otherDistros":"Altre distribuzioni e compatibilità","otherGuide":"L’archivio supporta x86-64 e ARM64 con glibc. Installa Node.js 22+, GTK 3, WebKitGTK 4.1, GStreamer con AAC e Opus, Python 3, curl e xdg-utils.","troubleshoot":"Se Youtify non appare nel menu, esegui il primo comando nella cartella estratta. Se manca libwebkit2gtk-4.1 o libjavascriptcoregtk, installa WebKitGTK 4.1.","checkTools":"Verifica gli strumenti richiesti","launchCommand":"Avvia da terminale","downloads":"Scarica Youtify","linuxRequirements":"Desktop x86-64 o ARM64 · Node.js 22+ · WebKitGTK 4.1","linuxGuide":"Installa su Linux","linuxExtract":"Scarica ed estrai l’archivio. Apri un terminale nella cartella estratta ed esegui il comando seguente.","linuxLaunch":"L’installazione mostra il percorso di avvio. Cerca Youtify nel menu delle applicazioni. Su Omarchy premi Super + Spazio e digita Youtify.","linuxUpdate":"Usa Impostazioni → Aggiornamenti. Da Linux 0.6.3 o versioni precedenti, esporta il profilo in JSON e importalo dopo l’installazione.","copyCommand":"Copia comando","copied":"Comando copiato.","selected":"Comando selezionato. Premi Ctrl+C per copiarlo.","install":"Scarica per Windows (.exe)","installLinux":"Scarica per Linux (.tar.gz)","eyebrow":"SPOTIFY + YOUTUBE MUSIC + DEEZER","title1":"Tutta la tua musica.","title2":"Una sola app.","desc":"Cerca su Spotify, YouTube Music e Deezer. Crea playlist e ritrova i tuoi brani preferiti in versione studio.","hint":"Windows 10 o 11 a 64 bit · senza account","features":"Funzionalità","f1":"Ricerca su più servizi","f1d":"Cerca su YouTube Music e Deezer insieme. Attiva Spotify nelle impostazioni.","f2":"Libreria sul dispositivo","f2d":"Il profilo locale conserva playlist, preferiti e cronologia.","f3":"Riproduzione in ordine","f3d":"Trascina i brani per riordinarli. Youtify prepara il prossimo brano e propone suggerimenti alla fine.","f4":"Condivisione su Discord","f4d":"Mostra titolo, copertina e avanzamento nello stato Discord.","f5":"Personalizzazione","f5d":"Regola le dimensioni, i colori e il filtro delle versioni dal vivo.","f6":"Notifiche di aggiornamento","f6d":"Scarica e installa le nuove versioni dalle impostazioni.","win":"Windows","linux":"Linux","yourPlaylists":"LE TUE PLAYLIST","heroMain":"Home","heroSearch":"Cerca","heroMix":"Per te","heroPlaylists":"Playlist","heroTitle":"Tutta la tua musica.\nUna sola app.","heroCta":"Inizia la ricerca","heroLiked":"Brani preferiti","heroPlaylist":"Viaggio notturno","heroLibrary":"La tua libreria","pageTitle":"Youtify — musica senza confini","pageDesc":"Scarica Youtify per Windows e Linux. Esplora Spotify, YouTube Music e Deezer, crea playlist e ascolta versioni in studio.","languageButton":"Cambia lingua"}});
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
        <select class="lang-button" id="langButton" aria-label="${t('languageButton')}">${LANGS.map(value => `<option value="${value}" ${value === lang ? "selected" : ""}>${LANGUAGE_NAMES[value]}</option>`).join("")}</select>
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

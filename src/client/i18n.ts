export type Locale = "id" | "en";

export interface Translations {
  pageTitle: string;
  skipLink: string;
  canvasLabel: string;
  headline: string;
  tagline: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchBtn: string;
  showAllBtn: string;
  pinBtn: string;
  notesListBtn: string;
  notesListShort: string;
  copyLink: string;
  linkCopied: string;
  linkReady: string;
  copyPrompt: string;
  close: string;
  dismissLabel: string;
  footerTipPrefix: string;
  footerTipSuffix: string;
  cameraGroupLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  resetView: string;
  drawerLabel: string;
  drawerTitle: string;
  closeDrawerLabel: string;
  drawerEmptyBoard: string;
  drawerEmptySearch(query: string): string;
  composerTitle: string;
  closeComposerLabel: string;
  resolutionLabel: string;
  resolutionPlaceholder: string;
  resolutionMeta: string;
  usernameLabel: string;
  usernamePlaceholder: string;
  usernameHint: string;
  paperToneLegend: string;
  paperWhite: string;
  paperMist: string;
  paperPearl: string;
  paperSlate: string;
  cancel: string;
  submitNote: string;
  submittingNote: string;
  detailDefaultTitle: string;
  closeDetailLabel: string;
  detailUsernameLabel: string;
  detailPinnedLabel: string;
  done: string;
  anonymousName: string;
  matchedTag: string;
  justNow: string;
  boardSummaryLoading: string;
  boardSummarySearching(query: string): string;
  boardSummaryEmpty: string;
  boardSummaryCount(count: number): string;
  boardSummarySearchCount(query: string, matched: number, total: number): string;
  boardSummaryUnavailable: string;
  boardPlaqueEmpty: string;
  boardPlaqueCount(count: number): string;
  boardPlaqueSearch(query: string): string;
  stateLoadingTitle: string;
  stateLoadingSearchTitle(query: string): string;
  stateLoadingBody: string;
  stateEmptyTitle: string;
  stateEmptyBody: string;
  stateEmptyCta: string;
  stateNoMatchTitle(query: string): string;
  stateNoMatchBody: string;
  stateNoMatchPinCta: string;
  stateErrorTitle: string;
  stateErrorFallback: string;
  stateErrorRetry: string;
  bannerPinnedAnon(handle: string): string;
  bannerPinnedUser(handle: string): string;
  errResolutionMin(min: number): string;
  errResolutionMax(max: number): string;
  errUsernameLength(min: number, max: number): string;
  errUsernameFormat: string;
  errDuplicateUsername(username: string): string;
  errSaveGeneric: string;
  errNetworkSave: string;
  langGroupLabel: string;
}

const ID_COPY: Translations = {
  pageTitle: "Happy New Year 2027! | Tulis Resolusimu di Sini",
  skipLink: "Langsung ke mading 3D",
  canvasLabel: "Mading 3D Resolusi 2027 interaktif dengan kembang api di belakangnya",
  headline: "Happy New Year 2027!",
  tagline: "Tulis resolusimu di sini",
  searchLabel: "Cari catatan berdasarkan username",
  searchPlaceholder: "Cari username",
  searchBtn: "Cari",
  showAllBtn: "Tampilkan semua",
  pinBtn: "Tulis resolusi",
  notesListBtn: "Daftar catatan",
  notesListShort: "Daftar",
  copyLink: "Salin tautan",
  linkCopied: "Tautan tersalin",
  linkReady: "Tautan siap",
  copyPrompt: "Salin tautan pencarian ini:",
  close: "Tutup",
  dismissLabel: "Tutup notifikasi",
  footerTipPrefix: "Geser untuk miringkan atau geser papan saat di-zoom, gulir untuk zoom, bagikan dengan",
  footerTipSuffix: "",
  cameraGroupLabel: "Kontrol kamera 3D",
  zoomInLabel: "Perbesar mading 3D",
  zoomOutLabel: "Perkecil mading 3D",
  resetView: "Reset tampilan",
  drawerLabel: "Daftar catatan tertempel",
  drawerTitle: "Catatan tertempel",
  closeDrawerLabel: "Tutup daftar catatan",
  drawerEmptyBoard: "Belum ada catatan yang tertempel di mading 3D.",
  drawerEmptySearch: (q) => `Tidak ada catatan yang cocok dengan "${q}".`,
  composerTitle: "Tulis resolusimu di sini",
  closeComposerLabel: "Tutup formulir catatan",
  resolutionLabel: "Resolusi 2027 kamu",
  resolutionPlaceholder: "Tulis satu harapan atau target untuk tahun 2027...",
  resolutionMeta: "Wajib diisi, 3 sampai 280 karakter.",
  usernameLabel: "Username (opsional)",
  usernamePlaceholder: "Kosongkan untuk tampil sebagai Anonim",
  usernameHint:
    "Harus unik agar catatanmu mudah dicari. Jika dikosongkan, namamu tampil sebagai Anonim dengan kode unik.",
  paperToneLegend: "Warna kertas",
  paperWhite: "Putih",
  paperMist: "Kabut",
  paperPearl: "Mutiara",
  paperSlate: "Kelabu",
  cancel: "Batal",
  submitNote: "Tempel ke mading",
  submittingNote: "Menempel...",
  detailDefaultTitle: "Catatan",
  closeDetailLabel: "Tutup detail catatan",
  detailUsernameLabel: "Username pencarian",
  detailPinnedLabel: "Ditempel",
  done: "Selesai",
  anonymousName: "Anonim",
  matchedTag: "Username cocok",
  justNow: "Baru saja",
  boardSummaryLoading: "Tulis resolusimu di sini (memuat catatan...)",
  boardSummarySearching: (q) => `Mencari "${q}" di mading...`,
  boardSummaryEmpty: "Tulis resolusimu di sini",
  boardSummaryCount: () => "Tulis resolusimu di sini",
  boardSummarySearchCount: (q) => `Hasil pencarian "@${q}"`,
  boardSummaryUnavailable: "Mading sedang tidak tersedia",
  boardPlaqueEmpty: "Tulis resolusimu di sini",
  boardPlaqueCount: () => "Tulis resolusimu di sini",
  boardPlaqueSearch: (q) => `Hasil pencarian @${q}`,
  stateLoadingTitle: "Memuat mading 3D 2027",
  stateLoadingSearchTitle: (q) => `Mencari "${q}"`,
  stateLoadingBody: "Mengambil catatan resolusi dari database.",
  stateEmptyTitle: "Happy New Year 2027!",
  stateEmptyBody:
    "Belum ada resolusi yang tertempel. Tulis resolusimu di sini dan tempel catatan pertama di mading 3D.",
  stateEmptyCta: "Tulis catatan pertama",
  stateNoMatchTitle: (q) => `Tidak ada catatan untuk "${q}"`,
  stateNoMatchBody:
    "Periksa ejaan username atau kode anonim, atau tampilkan semua catatan di mading.",
  stateNoMatchPinCta: "Tulis dengan nama ini",
  stateErrorTitle: "Gagal memuat mading 3D",
  stateErrorFallback: "Server tidak merespons. Periksa koneksi lalu coba lagi.",
  stateErrorRetry: "Coba lagi",
  bannerPinnedAnon: (h) => `Tertempel sebagai Anonim. Kode pencarian unikmu: @${h}.`,
  bannerPinnedUser: (h) => `Resolusimu sudah tertempel sebagai @${h}.`,
  errResolutionMin: (min) => `Tulis minimal ${min} karakter untuk resolusi 2027 kamu.`,
  errResolutionMax: (max) => `Maksimal ${max} karakter untuk resolusimu.`,
  errUsernameLength: (min, max) => `Panjang username harus ${min} sampai ${max} karakter.`,
  errUsernameFormat:
    "Gunakan huruf, angka, titik, tanda hubung, atau garis bawah, diawali huruf atau angka.",
  errDuplicateUsername: (u) =>
    `Username "${u}" sudah digunakan di mading. Pilih username lain atau kosongkan untuk tampil sebagai Anonim.`,
  errSaveGeneric: "Gagal menyimpan catatanmu.",
  errNetworkSave:
    "Terjadi gangguan jaringan saat menempel catatan. Periksa server lalu coba lagi.",
  langGroupLabel: "Pilih bahasa",
};

const EN_COPY: Translations = {
  pageTitle: "Happy New Year 2027! | Write Your Resolution Here",
  skipLink: "Skip to 3D wall magazine",
  canvasLabel: "Interactive 3D 2027 wall magazine board with fireworks behind it",
  headline: "Happy New Year 2027!",
  tagline: "Write your 2027 resolution here",
  searchLabel: "Find sticky note by username",
  searchPlaceholder: "Search username",
  searchBtn: "Find",
  showAllBtn: "Show all",
  pinBtn: "Pin a resolution",
  notesListBtn: "Notes list",
  notesListShort: "Notes",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  linkReady: "Link ready",
  copyPrompt: "Copy this search link:",
  close: "Close",
  dismissLabel: "Dismiss notification",
  footerTipPrefix: "Drag to tilt, or pan up/down/left/right when zoomed in, scroll to zoom, share with",
  footerTipSuffix: "",
  cameraGroupLabel: "3D camera controls",
  zoomInLabel: "Zoom in on 3D wall",
  zoomOutLabel: "Zoom out from 3D wall",
  resetView: "Reset view",
  drawerLabel: "Pinned sticky notes list",
  drawerTitle: "Pinned notes",
  closeDrawerLabel: "Close notes list",
  drawerEmptyBoard: "No sticky notes pinned on the 3D wall yet.",
  drawerEmptySearch: (q) => `No sticky notes match "${q}".`,
  composerTitle: "Write your 2027 resolution here",
  closeComposerLabel: "Close note form",
  resolutionLabel: "Your 2027 resolution",
  resolutionPlaceholder: "Write one goal you want to keep in 2027...",
  resolutionMeta: "Required, 3 to 280 characters.",
  usernameLabel: "Username (optional)",
  usernamePlaceholder: "Leave blank to post as Anonymous",
  usernameHint:
    "Must be unique so you can find your note with username search. Blank posts display as Anonymous with a unique handle.",
  paperToneLegend: "Paper tone",
  paperWhite: "White",
  paperMist: "Mist",
  paperPearl: "Pearl",
  paperSlate: "Slate",
  cancel: "Cancel",
  submitNote: "Pin to 3D wall",
  submittingNote: "Pinning...",
  detailDefaultTitle: "Note",
  closeDetailLabel: "Close note details",
  detailUsernameLabel: "Search username",
  detailPinnedLabel: "Pinned",
  done: "Done",
  anonymousName: "Anonymous",
  matchedTag: "Matched username",
  justNow: "Just now",
  boardSummaryLoading: "Write your 2027 resolution here (loading notes...)",
  boardSummarySearching: (q) => `Searching 3D wall for "${q}"...`,
  boardSummaryEmpty: "Write your 2027 resolution here",
  boardSummaryCount: () => "Write your 2027 resolution here",
  boardSummarySearchCount: (q) => `Search results for "@${q}"`,
  boardSummaryUnavailable: "Board unavailable",
  boardPlaqueEmpty: "Write your 2027 resolution here",
  boardPlaqueCount: () => "Write your 2027 resolution here",
  boardPlaqueSearch: (q) => `Search results for @${q}`,
  stateLoadingTitle: "Loading 2027 3D wall",
  stateLoadingSearchTitle: (q) => `Searching for "${q}"`,
  stateLoadingBody: "Fetching pinned sticky notes from the database.",
  stateEmptyTitle: "Happy New Year 2027!",
  stateEmptyBody:
    "No resolutions are pinned yet. Write your 2027 resolution here and pin the first sticky note on the 3D wall.",
  stateEmptyCta: "Write the first note",
  stateNoMatchTitle: (q) => `No sticky note matches "${q}"`,
  stateNoMatchBody:
    "Check the spelling of the username or anonymous handle, or show all notes on the board.",
  stateNoMatchPinCta: "Pin under this name",
  stateErrorTitle: "Could not load the 3D wall",
  stateErrorFallback: "The server did not respond. Check your connection and try again.",
  stateErrorRetry: "Retry",
  bannerPinnedAnon: (h) => `Pinned as Anonymous. Your unique search handle is @${h}.`,
  bannerPinnedUser: (h) => `Pinned on the 3D wall as @${h}.`,
  errResolutionMin: (min) => `Write at least ${min} characters for your 2027 resolution.`,
  errResolutionMax: (max) => `Keep your resolution within ${max} characters.`,
  errUsernameLength: (min, max) => `Username must be ${min} to ${max} characters.`,
  errUsernameFormat:
    "Use letters, numbers, dots, hyphens, or underscores, starting with a letter or number.",
  errDuplicateUsername: (u) =>
    `Username "${u}" is already pinned on the board. Choose another username or leave it blank to post as Anonymous.`,
  errSaveGeneric: "Could not save your sticky note.",
  errNetworkSave:
    "Network error while pinning your note. Check the server and try again.",
  langGroupLabel: "Choose language",
};

const STORAGE_KEY = "wall2027_lang";

export function getTranslations(locale: Locale): Translations {
  return locale === "en" ? EN_COPY : ID_COPY;
}

export function detectInitialLocale(): Locale {
  const urlLang = new URLSearchParams(window.location.search).get("lang")?.toLowerCase();
  if (urlLang === "en" || urlLang === "id") return urlLang;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "id") return saved;
  } catch {}
  return "id";
}

export function persistLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {}
}

export function formatDisplayDate(iso: string, locale: Locale, includeTime: boolean): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return getTranslations(locale).justNow;
  const intlLocale = locale === "en" ? "en-US" : "id-ID";
  return new Intl.DateTimeFormat(
    intlLocale,
    includeTime
      ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
      : { day: "numeric", month: "short", year: "numeric" },
  ).format(date);
}

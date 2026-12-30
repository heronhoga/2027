import type { WallScene3D } from "./scene3d";
import {
  detectInitialLocale,
  formatDisplayDate,
  getTranslations,
  persistLocale,
  type Locale,
} from "./i18n";
import {
  RESOLUTION_MAX_LENGTH,
  RESOLUTION_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
  type NoteColor,
  type NotesResponse,
  type StickyNoteDoc,
} from "../shared/types";

const skipLink = document.getElementById("skip-link") as HTMLAnchorElement;
const canvas = document.getElementById("stage-3d") as HTMLCanvasElement;
const hudHeadline = document.getElementById("hud-headline") as HTMLHeadingElement;
const openComposerBtn = document.getElementById("open-composer") as HTMLButtonElement;
const toggleDrawerBtn = document.getElementById("toggle-drawer") as HTMLButtonElement;
const closeDrawerBtn = document.getElementById("close-drawer") as HTMLButtonElement;
const notesDrawer = document.getElementById("notes-drawer") as HTMLElement;
const drawerTitle = document.getElementById("drawer-title") as HTMLHeadingElement;
const drawerList = document.getElementById("drawer-list") as HTMLDivElement;

const langSwitch = document.getElementById("lang-switch") as HTMLDivElement;
const langIdBtn = document.getElementById("lang-id") as HTMLButtonElement;
const langEnBtn = document.getElementById("lang-en") as HTMLButtonElement;

const searchForm = document.getElementById("search-form") as HTMLFormElement;
const searchLabel = document.getElementById("search-label") as HTMLLabelElement;
const searchInput = document.getElementById("search-username") as HTMLInputElement;
const searchSubmitBtn = document.getElementById("search-submit") as HTMLButtonElement;
const clearSearchBtn = document.getElementById("clear-search") as HTMLButtonElement;
const boardSummary = document.getElementById("board-summary") as HTMLParagraphElement;
const stateOverlay = document.getElementById("state-overlay") as HTMLDivElement;

const hudTipPrefix = document.getElementById("hud-tip-prefix") as HTMLSpanElement;
const cameraControls = document.getElementById("camera-controls") as HTMLDivElement;
const zoomInBtn = document.getElementById("zoom-in") as HTMLButtonElement;
const zoomOutBtn = document.getElementById("zoom-out") as HTMLButtonElement;
const resetViewBtn = document.getElementById("reset-view") as HTMLButtonElement;

const postBanner = document.getElementById("post-banner") as HTMLDivElement;
const postBannerText = document.getElementById("post-banner-text") as HTMLParagraphElement;
const copyPinnedLinkBtn = document.getElementById("copy-pinned-link") as HTMLButtonElement;
const dismissBannerBtn = document.getElementById("dismiss-banner") as HTMLButtonElement;

const composerDialog = document.getElementById("composer-dialog") as HTMLDialogElement;
const composerForm = document.getElementById("composer-form") as HTMLFormElement;
const composerTitle = document.getElementById("composer-title") as HTMLHeadingElement;
const closeComposerBtn = document.getElementById("close-composer") as HTMLButtonElement;
const cancelComposerBtn = document.getElementById("cancel-composer") as HTMLButtonElement;
const submitNoteBtn = document.getElementById("submit-note") as HTMLButtonElement;
const labelResolution = document.getElementById("label-resolution") as HTMLLabelElement;
const resolutionInput = document.getElementById("note-resolution") as HTMLTextAreaElement;
const resolutionMetaText = document.getElementById("resolution-meta-text") as HTMLSpanElement;
const labelUsername = document.getElementById("label-username") as HTMLLabelElement;
const usernameInput = document.getElementById("note-username") as HTMLInputElement;
const usernameHint = document.getElementById("username-hint") as HTMLParagraphElement;
const paperToneLegend = document.getElementById("paper-tone-legend") as HTMLLegendElement;
const paperWhite = document.getElementById("paper-white") as HTMLSpanElement;
const paperMist = document.getElementById("paper-mist") as HTMLSpanElement;
const paperPearl = document.getElementById("paper-pearl") as HTMLSpanElement;
const paperSlate = document.getElementById("paper-slate") as HTMLSpanElement;
const charCount = document.getElementById("char-count") as HTMLSpanElement;
const resolutionError = document.getElementById("resolution-error") as HTMLParagraphElement;
const usernameError = document.getElementById("username-error") as HTMLParagraphElement;
const formError = document.getElementById("form-error") as HTMLParagraphElement;

const detailDialog = document.getElementById("detail-dialog") as HTMLDialogElement;
const detailPaper = document.getElementById("detail-paper") as HTMLDivElement;
const detailAuthor = document.getElementById("detail-author") as HTMLHeadingElement;
const detailResolution = document.getElementById("detail-resolution") as HTMLParagraphElement;
const detailUsernameLabel = document.getElementById("detail-username-label") as HTMLElement;
const detailUsername = document.getElementById("detail-username") as HTMLElement;
const detailDateLabel = document.getElementById("detail-date-label") as HTMLElement;
const detailDate = document.getElementById("detail-date") as HTMLElement;
const closeDetailBtn = document.getElementById("close-detail") as HTMLButtonElement;
const closeDetailBottomBtn = document.getElementById("close-detail-bottom") as HTMLButtonElement;
const copyDetailLinkBtn = document.getElementById("copy-detail-link") as HTMLButtonElement;

let locale: Locale = detectInitialLocale();
let scene3d: WallScene3D | null = null;
let allBoardNotes: StickyNoteDoc[] = [];
let lastDrawerNotes: StickyNoteDoc[] = [];
let lastBoardTotal = 0;
let lastExactMatchId: string | null = null;
let lastLoadStatus: "loading" | "ready" | "error" = "loading";
let lastErrorMessage = "";

let latestRenderState: {
  allNotes: StickyNoteDoc[];
  matchedIds?: Set<string>;
  exactMatchId?: string | null;
  justPinnedId?: string;
  query: string;
} | null = null;

let activeQuery = "";
let lastPinnedNote: StickyNoteDoc | null = null;
let activeDetailNote: StickyNoteDoc | null = null;
let returnFocusEl: HTMLElement | null = null;

function displayAuthor(note: StickyNoteDoc): string {
  return note.isAnonymous ? getTranslations(locale).anonymousName : note.displayName;
}

function buildShareUrl(username: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("username", username);
  return url.toString();
}

function syncUrlQuery(username: string): void {
  const url = new URL(window.location.href);
  if (username) {
    url.searchParams.set("username", username);
  } else {
    url.searchParams.delete("username");
  }
  window.history.replaceState({}, "", url.toString());
}

async function copyShareLink(username: string, button: HTMLButtonElement): Promise<void> {
  const t = getTranslations(locale);
  const url = buildShareUrl(username);
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = t.linkCopied;
  } catch {
    window.prompt(t.copyPrompt, url);
    button.textContent = t.linkReady;
  }
  window.setTimeout(() => {
    button.textContent = getTranslations(locale).copyLink;
  }, 1800);
}

function setFieldError(el: HTMLParagraphElement, message: string): void {
  if (!message) {
    el.textContent = "";
    el.hidden = true;
  } else {
    el.textContent = message;
    el.hidden = false;
  }
}

function clearFormErrors(): void {
  setFieldError(resolutionError, "");
  setFieldError(usernameError, "");
  setFieldError(formError, "");
}

function setDrawerOpen(open: boolean): void {
  notesDrawer.hidden = !open;
  toggleDrawerBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    closeDrawerBtn.focus();
  }
}

function renderDetailContent(note: StickyNoteDoc): void {
  detailPaper.className = `dialog-panel detail-panel note-${note.color}`;
  detailAuthor.textContent = displayAuthor(note);
  detailResolution.textContent = note.resolution;
  detailUsername.textContent = `@${note.username}`;
  detailDate.textContent = formatDisplayDate(note.createdAt, locale, true);
}

function openDetailDialog(note: StickyNoteDoc, trigger?: HTMLElement): void {
  returnFocusEl = trigger ?? openComposerBtn;
  activeDetailNote = note;
  renderDetailContent(note);
  detailDialog.showModal();
  closeDetailBtn.focus();
}

function closeDetailDialog(): void {
  detailDialog.close();
  activeDetailNote = null;
  returnFocusEl?.focus();
}

function clearStateOverlay(): void {
  stateOverlay.innerHTML = "";
}

function showStateCard(
  headingText: string,
  bodyText: string,
  buttons: Array<{ label: string; className: string; onClick: (btn: HTMLButtonElement) => void }>,
  isAlert = false,
): void {
  stateOverlay.innerHTML = "";
  const card = document.createElement("div");
  card.className = "state-card";
  if (isAlert) card.setAttribute("role", "alert");

  const heading = document.createElement("h2");
  heading.textContent = headingText;

  const body = document.createElement("p");
  body.textContent = bodyText;

  card.append(heading, body);

  if (buttons.length > 0) {
    const actions = document.createElement("div");
    actions.className = "state-actions";
    for (const cfg of buttons) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = cfg.className;
      btn.textContent = cfg.label;
      btn.addEventListener("click", () => cfg.onClick(btn));
      actions.appendChild(btn);
    }
    card.appendChild(actions);
  }

  stateOverlay.appendChild(card);
}

function renderDrawerList(notes: StickyNoteDoc[], exactMatchId: string | null): void {
  const t = getTranslations(locale);
  drawerList.innerHTML = "";
  if (notes.length === 0) {
    const empty = document.createElement("p");
    empty.className = "drawer-empty";
    empty.textContent = activeQuery ? t.drawerEmptySearch(activeQuery) : t.drawerEmptyBoard;
    drawerList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const note of notes) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `drawer-note-btn note-${note.color}`;
    if (exactMatchId && note._id === exactMatchId) {
      btn.classList.add("is-exact-match");
    }

    const text = document.createElement("p");
    text.className = "drawer-note-text";
    text.textContent = note.resolution;

    const meta = document.createElement("div");
    meta.className = "drawer-note-meta";

    const author = document.createElement("strong");
    author.textContent = `${displayAuthor(note)} (@${note.username})`;

    const date = document.createElement("span");
    date.textContent = formatDisplayDate(note.createdAt, locale, true);

    meta.append(author, date);
    btn.append(text, meta);
    btn.addEventListener("click", () => {
      scene3d?.focusNote(note._id);
      openDetailDialog(note, btn);
    });
    fragment.appendChild(btn);
  }
  drawerList.appendChild(fragment);
}

function renderBoardStatusAndOverlay(): void {
  const t = getTranslations(locale);

  if (lastLoadStatus === "loading") {
    boardSummary.textContent = activeQuery
      ? t.boardSummarySearching(activeQuery)
      : t.boardSummaryLoading;
    showStateCard(
      activeQuery ? t.stateLoadingSearchTitle(activeQuery) : t.stateLoadingTitle,
      t.stateLoadingBody,
      [],
    );
    return;
  }

  if (lastLoadStatus === "error") {
    boardSummary.textContent = t.boardSummaryUnavailable;
    showStateCard(
      t.stateErrorTitle,
      lastErrorMessage || t.stateErrorFallback,
      [
        {
          label: t.stateErrorRetry,
          className: "primary-btn",
          onClick: () => {
            void loadNotes(activeQuery);
          },
        },
      ],
      true,
    );
    return;
  }

  if (activeQuery) {
    boardSummary.textContent = t.boardSummarySearchCount(
      activeQuery,
      lastDrawerNotes.length,
      lastBoardTotal,
    );
    if (lastDrawerNotes.length === 0) {
      showStateCard(t.stateNoMatchTitle(activeQuery), t.stateNoMatchBody, [
        {
          label: t.showAllBtn,
          className: "secondary-btn",
          onClick: () => {
            searchInput.value = "";
            void loadNotes("");
          },
        },
        {
          label: t.stateNoMatchPinCta,
          className: "primary-btn",
          onClick: (btn) => openComposer(btn, activeQuery),
        },
      ]);
    } else {
      clearStateOverlay();
    }
    return;
  }

  if (lastBoardTotal === 0) {
    boardSummary.textContent = t.boardSummaryEmpty;
    showStateCard(t.stateEmptyTitle, t.stateEmptyBody, [
      {
        label: t.stateEmptyCta,
        className: "primary-btn",
        onClick: (btn) => openComposer(btn),
      },
    ]);
  } else {
    boardSummary.textContent = t.boardSummaryCount(lastBoardTotal);
    clearStateOverlay();
  }
}

function setResponsiveButtonText(
  button: HTMLButtonElement,
  fullText: string,
  shortText: string,
): void {
  button.textContent = "";
  const fullSpan = document.createElement("span");
  fullSpan.className = "label-desktop";
  fullSpan.textContent = fullText;
  const shortSpan = document.createElement("span");
  shortSpan.className = "label-mobile";
  shortSpan.textContent = shortText;
  button.append(fullSpan, shortSpan);
  button.setAttribute("aria-label", fullText);
}

function showPostBanner(note: StickyNoteDoc): void {
  const t = getTranslations(locale);
  lastPinnedNote = note;
  postBannerText.textContent = note.isAnonymous
    ? t.bannerPinnedAnon(note.username)
    : t.bannerPinnedUser(note.username);
  postBanner.hidden = false;
}

function applyLocale(nextLocale: Locale): void {
  locale = nextLocale;
  persistLocale(locale);
  const t = getTranslations(locale);

  document.documentElement.lang = locale;
  document.title = t.pageTitle;
  skipLink.textContent = t.skipLink;
  canvas.setAttribute("aria-label", t.canvasLabel);
  hudHeadline.textContent = t.headline;

  searchForm.setAttribute("aria-label", t.searchLabel);
  searchLabel.textContent = t.searchLabel;
  searchInput.placeholder = t.searchPlaceholder;
  searchSubmitBtn.textContent = t.searchBtn;
  clearSearchBtn.textContent = t.showAllBtn;

  openComposerBtn.textContent = t.pinBtn;
  setResponsiveButtonText(toggleDrawerBtn, t.notesListBtn, t.notesListShort);

  langSwitch.setAttribute("aria-label", t.langGroupLabel);
  langIdBtn.setAttribute("aria-pressed", String(locale === "id"));
  langEnBtn.setAttribute("aria-pressed", String(locale === "en"));

  copyPinnedLinkBtn.textContent = t.copyLink;
  dismissBannerBtn.textContent = t.close;
  dismissBannerBtn.setAttribute("aria-label", t.dismissLabel);

  hudTipPrefix.textContent = t.footerTipPrefix;
  cameraControls.setAttribute("aria-label", t.cameraGroupLabel);
  zoomInBtn.setAttribute("aria-label", t.zoomInLabel);
  zoomOutBtn.setAttribute("aria-label", t.zoomOutLabel);
  resetViewBtn.textContent = t.resetView;

  notesDrawer.setAttribute("aria-label", t.drawerLabel);
  drawerTitle.textContent = t.drawerTitle;
  closeDrawerBtn.textContent = t.close;
  closeDrawerBtn.setAttribute("aria-label", t.closeDrawerLabel);

  composerTitle.textContent = t.composerTitle;
  closeComposerBtn.textContent = t.close;
  closeComposerBtn.setAttribute("aria-label", t.closeComposerLabel);
  labelResolution.textContent = t.resolutionLabel;
  resolutionInput.placeholder = t.resolutionPlaceholder;
  resolutionMetaText.textContent = t.resolutionMeta;
  labelUsername.textContent = t.usernameLabel;
  usernameInput.placeholder = t.usernamePlaceholder;
  usernameHint.textContent = t.usernameHint;
  paperToneLegend.textContent = t.paperToneLegend;
  paperWhite.textContent = t.paperWhite;
  paperMist.textContent = t.paperMist;
  paperPearl.textContent = t.paperPearl;
  paperSlate.textContent = t.paperSlate;
  cancelComposerBtn.textContent = t.cancel;
  submitNoteBtn.textContent = submitNoteBtn.disabled ? t.submittingNote : t.submitNote;

  if (!activeDetailNote) detailAuthor.textContent = t.detailDefaultTitle;
  closeDetailBtn.textContent = t.close;
  closeDetailBtn.setAttribute("aria-label", t.closeDetailLabel);
  detailUsernameLabel.textContent = t.detailUsernameLabel;
  detailDateLabel.textContent = t.detailPinnedLabel;
  copyDetailLinkBtn.textContent = t.copyLink;
  closeDetailBottomBtn.textContent = t.done;

  if (!postBanner.hidden && lastPinnedNote) {
    showPostBanner(lastPinnedNote);
  }
  if (activeDetailNote) {
    renderDetailContent(activeDetailNote);
  }

  renderBoardStatusAndOverlay();
  renderDrawerList(lastDrawerNotes, lastExactMatchId);
  scene3d?.setLocale(locale);
}

function pushNotesToScene(): void {
  if (!scene3d || !latestRenderState) return;
  scene3d.setNotes(latestRenderState.allNotes, {
    matchedIds: latestRenderState.matchedIds,
    exactMatchId: latestRenderState.exactMatchId,
    justPinnedId: latestRenderState.justPinnedId,
    query: latestRenderState.query,
  });
}

async function loadNotes(query: string, justPinnedId?: string): Promise<void> {
  activeQuery = query.trim();
  syncUrlQuery(activeQuery);
  clearSearchBtn.hidden = activeQuery.length === 0;
  lastLoadStatus = "loading";
  lastErrorMessage = "";
  renderBoardStatusAndOverlay();

  try {
    // Always fetch the full board so the 3D wall keeps all notes in spatial context when highlighting a search match.
    const [allRes, searchRes] = await Promise.all([
      fetch("/api/notes", { headers: { Accept: "application/json" } }),
      activeQuery
        ? fetch(`/api/notes?username=${encodeURIComponent(activeQuery)}`, {
            headers: { Accept: "application/json" },
          })
        : Promise.resolve(null),
    ]);

    if (!allRes.ok) {
      throw new Error(`HTTP ${allRes.status}`);
    }
    const allData = (await allRes.json()) as NotesResponse;
    allBoardNotes = allData.notes;
    lastBoardTotal = allData.total;

    let searchData: NotesResponse = allData;
    if (searchRes) {
      if (!searchRes.ok) {
        throw new Error(`HTTP ${searchRes.status}`);
      }
      searchData = (await searchRes.json()) as NotesResponse;
    }

    const matchedIds = activeQuery
      ? new Set(searchData.notes.map((n) => n._id))
      : undefined;
    lastExactMatchId = searchData.exactMatch?._id ?? null;
    lastDrawerNotes = activeQuery ? searchData.notes : allBoardNotes;
    lastLoadStatus = "ready";

    latestRenderState = {
      allNotes: allBoardNotes,
      matchedIds,
      exactMatchId: lastExactMatchId,
      justPinnedId,
      query: activeQuery,
    };
    pushNotesToScene();
    renderDrawerList(lastDrawerNotes, lastExactMatchId);
    renderBoardStatusAndOverlay();
  } catch (err) {
    lastLoadStatus = "error";
    lastErrorMessage = err instanceof Error ? err.message : "";
    renderBoardStatusAndOverlay();
  }
}

function openComposer(trigger: HTMLElement, prefillUsername = ""): void {
  returnFocusEl = trigger;
  clearFormErrors();
  if (prefillUsername && !usernameInput.value) {
    usernameInput.value = prefillUsername;
  }
  charCount.textContent = `${resolutionInput.value.length} / ${RESOLUTION_MAX_LENGTH}`;
  composerDialog.showModal();
  resolutionInput.focus();
}

function closeComposer(): void {
  composerDialog.close();
  returnFocusEl?.focus();
}

function validateClientForm(): { resolution: string; username: string; color: NoteColor } | null {
  const t = getTranslations(locale);
  clearFormErrors();
  const resolution = resolutionInput.value.trim();
  const username = usernameInput.value.trim();
  const selectedColor =
    (composerForm.querySelector('input[name="color"]:checked') as HTMLInputElement | null)
      ?.value ?? "ivory";

  let valid = true;
  if (resolution.length < RESOLUTION_MIN_LENGTH) {
    setFieldError(resolutionError, t.errResolutionMin(RESOLUTION_MIN_LENGTH));
    resolutionInput.focus();
    valid = false;
  } else if (resolution.length > RESOLUTION_MAX_LENGTH) {
    setFieldError(resolutionError, t.errResolutionMax(RESOLUTION_MAX_LENGTH));
    resolutionInput.focus();
    valid = false;
  }

  if (username.length > 0) {
    if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
      setFieldError(
        usernameError,
        t.errUsernameLength(USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH),
      );
      if (valid) usernameInput.focus();
      valid = false;
    } else if (!USERNAME_PATTERN.test(username)) {
      setFieldError(usernameError, t.errUsernameFormat);
      if (valid) usernameInput.focus();
      valid = false;
    }
  }

  if (!valid) return null;
  return { resolution, username, color: selectedColor as NoteColor };
}

function localizeServerError(
  payload: { error?: string; code?: string },
  submittedUsername: string,
): string {
  const t = getTranslations(locale);
  switch (payload.code) {
    case "DUPLICATE_USERNAME":
      return t.errDuplicateUsername(submittedUsername);
    case "RESOLUTION_TOO_SHORT":
      return t.errResolutionMin(RESOLUTION_MIN_LENGTH);
    case "RESOLUTION_TOO_LONG":
      return t.errResolutionMax(RESOLUTION_MAX_LENGTH);
    case "USERNAME_LENGTH":
      return t.errUsernameLength(USERNAME_MIN_LENGTH, USERNAME_MAX_LENGTH);
    case "USERNAME_FORMAT":
      return t.errUsernameFormat;
    default:
      return payload.error || t.errSaveGeneric;
  }
}

function bootstrap(): void {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  applyLocale(locale);

  langIdBtn.addEventListener("click", () => applyLocale("id"));
  langEnBtn.addEventListener("click", () => applyLocale("en"));

  // Load the Three.js 3D scene module asynchronously to keep initial JS parse fast.
  void import("./scene3d")
    .then(({ createWallScene3D }) => {
      scene3d = createWallScene3D(canvas, prefersReducedMotion, locale, {
        onSelectNote(note) {
          openDetailDialog(note, openComposerBtn);
        },
        onWebGLUnavailable() {
          setDrawerOpen(true);
        },
      });
      pushNotesToScene();

      if (document.fonts?.ready) {
        void document.fonts.ready.then(() => {
          scene3d?.refreshTextures();
        });
      }
    })
    .catch(() => {
      setDrawerOpen(true);
    });

  toggleDrawerBtn.addEventListener("click", () => {
    setDrawerOpen(notesDrawer.hidden);
  });
  closeDrawerBtn.addEventListener("click", () => {
    setDrawerOpen(false);
    toggleDrawerBtn.focus();
  });

  zoomInBtn.addEventListener("click", () => scene3d?.zoomBy(-2.6));
  zoomOutBtn.addEventListener("click", () => scene3d?.zoomBy(2.6));
  resetViewBtn.addEventListener("click", () => scene3d?.resetView());

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !notesDrawer.hidden && !composerDialog.open && !detailDialog.open) {
      setDrawerOpen(false);
      toggleDrawerBtn.focus();
      return;
    }

    const activeTag = (document.activeElement?.tagName ?? "").toLowerCase();
    if (
      activeTag === "input" ||
      activeTag === "textarea" ||
      composerDialog.open ||
      detailDialog.open
    ) {
      return;
    }

    if (event.key === "ArrowLeft") scene3d?.nudgeOrbit(-0.12, 0);
    else if (event.key === "ArrowRight") scene3d?.nudgeOrbit(0.12, 0);
    else if (event.key === "ArrowUp") scene3d?.nudgeOrbit(0, 0.08);
    else if (event.key === "ArrowDown") scene3d?.nudgeOrbit(0, -0.08);
    else if (event.key === "r" || event.key === "R") scene3d?.resetView();
  });

  openComposerBtn.addEventListener("click", () => openComposer(openComposerBtn));
  closeComposerBtn.addEventListener("click", closeComposer);
  cancelComposerBtn.addEventListener("click", closeComposer);
  composerDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeComposer();
  });

  closeDetailBtn.addEventListener("click", closeDetailDialog);
  closeDetailBottomBtn.addEventListener("click", closeDetailDialog);
  detailDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDetailDialog();
  });

  copyDetailLinkBtn.addEventListener("click", () => {
    if (!activeDetailNote) return;
    void copyShareLink(activeDetailNote.username, copyDetailLinkBtn);
  });

  copyPinnedLinkBtn.addEventListener("click", () => {
    if (!lastPinnedNote) return;
    void copyShareLink(lastPinnedNote.username, copyPinnedLinkBtn);
  });

  dismissBannerBtn.addEventListener("click", () => {
    postBanner.hidden = true;
  });

  resolutionInput.addEventListener("input", () => {
    charCount.textContent = `${resolutionInput.value.length} / ${RESOLUTION_MAX_LENGTH}`;
  });

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    postBanner.hidden = true;
    void loadNotes(searchInput.value);
  });

  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    void loadNotes("");
    searchInput.focus();
  });

  composerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const validated = validateClientForm();
    if (!validated) return;

    submitNoteBtn.disabled = true;
    submitNoteBtn.textContent = getTranslations(locale).submittingNote;

    try {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(validated),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        note?: StickyNoteDoc;
        error?: string;
        field?: string;
        code?: string;
      };

      if (!response.ok || !payload.note) {
        const message = localizeServerError(payload, validated.username);
        if (payload.field === "username") {
          setFieldError(usernameError, message);
          usernameInput.focus();
        } else if (payload.field === "resolution") {
          setFieldError(resolutionError, message);
          resolutionInput.focus();
        } else {
          setFieldError(formError, message);
        }
        return;
      }

      composerForm.reset();
      charCount.textContent = `0 / ${RESOLUTION_MAX_LENGTH}`;
      closeComposer();
      searchInput.value = "";
      showPostBanner(payload.note);
      scene3d?.triggerCelebration();
      await loadNotes("", payload.note._id);
    } catch {
      setFieldError(formError, getTranslations(locale).errNetworkSave);
    } finally {
      submitNoteBtn.disabled = false;
      submitNoteBtn.textContent = getTranslations(locale).submitNote;
    }
  });

  const initialUsername = new URLSearchParams(window.location.search).get("username") ?? "";
  searchInput.value = initialUsername;
  void loadNotes(initialUsername);
}

bootstrap();

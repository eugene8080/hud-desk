import {
  AudioInputSource,
  CreateStartUpPageContainer,
  DeviceConnectType,
  DeviceModel,
  DeviceStatus,
  ListContainerProperty,
  ListItemContainerProperty,
  MenuContainerProperty,
  MenuItemProperty,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  ImuReportPace,
  OsEventTypeList,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  formatEvenHubPageContainerValidationError,
  validateEvenHubPageContainer,
  waitForEvenAppBridge,
  type EvenAppBridge,
  type EvenHubEvent,
} from '@evenrealities/even_hub_sdk';
import { api, currentBase, isAiHandle, setApiLang, setConnection, setDemo, type ReaderDocument, type AiDetail, type AiEngine, type AiEngineId, type AiEvent, type AiItem, type AiSummary, type AiTools, type ChatFeatures, type ChatItem, type GlassImage, type ImageAnswer, type ImageRequest, type ChoiceMenu, type ChoiceOption, type MailAction, type MailThread, type Provider, type ReaderConvertEngine, type ReaderItem, type ReaderPdfSetting, type ReaderShareSource, type LibraryPage, type LibraryRecent, type LibraryRoot, type LibrarySort, type NewsFeed, type NewsHeadline, type NewsList, type SearchPage, type Thread, type Usage, type Workspace } from './api';
import { CheslyClient, cheslyErrorCode, type CheslyEvent, type CheslyModuleSource } from './chesly';
import { parseCode, parseOrigin, resolveBase, type Pairing } from './pairing';
import { enterNoPcProfile, leaveNoPcProfile } from './no-pc-profile';
import { AI_DEFAULT_ENGINE_KEY, aiColumns, aiContextLabel, aiContextSources, aiContinue, aiDefaultFallbackLine, aiEffortName, aiEfforts, aiEngineIdsInOrder, aiEngineName, aiEngineRows, aiError, aiModelId, aiModelName, aiModels, aiNewColumns, aiPhoneFailure, aiSelectModelsColumns, aiStatusModel, aiTitle, aiTranscript, aiTurnFailure, parseAiDefaultEngine, resolveAiDefault, type AiContextSource } from './ai-chat';
import type { AiEngineChoice, NewsOverview, PictureEngine, ProcessingModel } from './api';
import { calendarError, eventReviewLines, pendingEvent } from './ai-calendar';
import { applyPage, extraDimmingLabel, getLang, LANG_AUTO, LANG_NAMES, parseLangPref, resolveLang, setLang, t as tr, type Key, type Lang, type LangPref } from './i18n';
import { funnelTranscript } from './voice-funnel';
import { ASK_AI_PHRASES, matchAskAi, type AskAiCommand } from './jarvis-ask-ai';
import { assistantLabel, assistantName, clampWakeThreshold, cleanAssistantName, cleanWakePhrase, DEFAULT_ASSISTANT_NAME, DEFAULT_WAKE_PHRASE, fitWithName,
  isWakeModelPath, parseWakeModel, setAssistantIdentity, type WakeModelChoice } from './assistant-name';
import { answerHead, answerPages, catchUpAnswer, CATCH_UP_ITEMS, choiceAnswer, displayName, latestAnswer, layoutAnswer, mailFromAnswer,
  JARVIS_ANSWER_PHRASES, MAIL_FROM_ITEMS, matchJarvisAnswer, matchName, sendersOf, usageAnswer, type AnswerLine, type AnswerOpen, type AnswerView,
  type CatchUpChats, type CatchUpMail, type JarvisAnswer } from './jarvis-answers';
import { createMishearingTracker } from './voice-mishearings';
import { buildPowerLevelTimeline, createWakeWord, parseWakeFollowUp, parseWakeWait, pickWakeAck, POWER_LEVEL_HOLD_MS, POWER_LEVEL_MAX, POWER_LEVEL_OVERLOAD, randomPowerLevel, wakeCommandLabel, wakeNumberCorrection, wakeVocabulary, WAKE_COMMAND_PHRASES, WAKE_NUMBER_PHRASES, type WakeCommand, type WakePhase, wakeTimingLine } from './wake-word';
import { createPowerLevelSound } from './power-level-sound';
import { createPowerExplosionAudio, createPowerExplosionSound } from './power-level-explosion-sound';
import { createPowerLevelSecret, POWER_LEVEL_TAP_WINDOW_MS } from './power-level-secret';
import { createPowerExplosion, isPowerExplosionCancel, POWER_BUILDUP_FRAME_MS, POWER_BUILDUP_MS, POWER_EXPLOSION_MS, POWER_EXTERNAL_BUILDUP_GRACE_MS,
  POWER_FIRST_FRAME_GRACE_MS, TAKEOVER_CAPTURE, TAKEOVER_TILES, explosionScene, powerLevelRunPlan, renderExplosionGray, type TakeoverLayout } from './power-level-explosion';
import { intentFailureFromError, intentMessages, parseUnderstanding, readIntentFailure, understandVoice, voiceIntentAutoRunScore,
  type ActiveUnderstanding, type IntentAction, type IntentFailure, type IntentProvider, type IntentRanking, type IntentScreen, type Understanding } from './voice-intent';
import { createKeyField, type KeyFieldHandle } from './phone-key-field';
import { VOICE_JARVIS_ORDER, voiceCommandRows, type VoiceJarvisId } from './voice-commands';
import type { MarketLookup } from './markets-lookup';
import { batteryRate, createWakeBattery } from './wake-word-battery';
import { BATTERY_GROUPS, BATTERY_SAMPLE_MS, batteryPercent, createBatteryRecorder, createBatteryStore, summarizeBatteryLog } from './battery-log';
import { markWakeTiles, standbyForRoom, paintMarketWakeHome, paintPixelListWakeHome, paintPixelTextWakeHome, pixelTextWakeSlot, WAKE_HOME_LIST_NATIVE, WAKE_HOME_LIST_PIXEL, WAKE_HOME_TEXT_NATIVE, WAKE_HOME_TEXT_SLOT_NATIVE } from './wake-targets';
import { followupSlotText, hudJarvisStateOf, jarvisOneLine, jarvisPopupBacking, jarvisPopupLines, paintJarvisPopupTiles, JARVIS_POPUP, JARVIS_POPUP_NATIVE, JARVIS_POPUP_PIXEL_TEXT, type JarvisView } from './jarvis-display';
import { guardErrorScreen } from './guard-error';
import { runG2SpeedTest } from './g2-speed-test';
import { createHeadMotionTest, mountHeadMotionTest } from './head-motion-test';
import { createImuControl, DEFAULT_G2_IMU, IMU_CALIBRATION_KEY, IMU_CENTER,
  imuHudAvailability, imuVector, restoreImuConfig, type ImuHudStreamFactory, type ImuConfig, type ImuHudStatus, type ImuVector } from './imu';
import { checkPage, describePage, fitPage, PAGE_LIMITS, type PageLike } from './page-limits';
import { clipBytes, tailBytes, textSections, plainMarkdown, readerPages, ROW_BREAK, NO_ROWS, latestResponseStart, choiceNumber, readerContent, askOptionRow, glassTextWidth, type ReaderPage } from './text';
import { readerStatus, statusPixels, SPINNER, workingLabels } from './reader-status';
import { statusRight } from './footer-hint';
import { formatReset, RESET_MODES, resetModeLabel, usageProviders, usageSectionLabel, usageSections, type ResetMode } from './usage-reset';
import { filterAgents, agentFilterName, codingThreads, originLabel, originToggleRow, nextSessionOrigin, parseSessionOrigin, SESSION_ORIGIN_KEY, workspaceScopes, workspaceSections, toggleWorkspace, workspaceSummary, pruneFilter, availableAgent, availableWorkspaces, type PickerRow, type SessionOrigin, type WorkspaceScope, type WorkspaceSelections } from './filters';
import { createPhone, keepInPlace, type Connection, type GlassesList, type ListModule } from './phone';
import { bridgeUpdateAvailable } from './bridge-version';
import { createWhatsNew, type WhatsNew } from './whats-new';
import { installExternalUrls } from './external-url';
import { createHelpLinks, phoneOsFromUserAgent } from './help-links';
import { createLastPage, type LastPageController } from './last-page';
import { PHONE_CHAT_PAGE, sendToChatView } from './phone-chat';
import { fitHeader, keyButtonClass, type KeyState } from './phone-header';
import { AWAKE_TEXT, createAwakeVideo, createKeyAwake, KEY_AWAKE_KEY, type AwakeStatus, type WakeLockLike } from './key-awake';
import { createBlackCover } from './black-cover';
import { createTheme, THEME_KEY } from './theme';
import { COLOUR_THEME_KEY, createColourTheme } from './colour-theme';
import { DEMO_CODE, HUD_LICENCE_KEY, HUD_LICENCE_PICKS_KEY, enterDemo, isDemoCode, leaveDemo, preferenceStore, readSlot, type PairingStore } from './demo-mode';
import {
  PREMIUM_BUY_URL, PREMIUM_PACK_PRICES, parseLicencePicks, premiumStylePrice,
  serializeLicencePicks, togglePackPick, verifyLicence, type LicenceResult,
} from './licence';
import { applyPage as applyMirrorPage, emptyMirror, isBlank, NATIVE_LINE, REDDIT_CONTINUATION_NAME, type MirrorState } from './glasses-mirror';
import { createGlassesTransport } from './glasses-transport';
import { createScreenTimeout } from './screen-timeout';
import type { GlassesPoint, PreviewAnswer, PreviewGesture, SwipeDirection } from './preview-gestures';
import { createGlassesStrip, type Scene } from './glasses-strip';
import { createPhoneExtras, type PhoneExtras, type PhoneImage } from './phone-extras';
import { sceneUrl } from './scene-assets';
import { canvasPng, drawGlassesShot, shotName, type ShotCanvas } from './glasses-shot';
import { sharePictureNote, SHARE_FOOTER_KEY } from './share';
import { chatShareError, chatShareGlassesReview, chatShareMessage, chatTarget } from './chat-share';
import { syncPickRows } from './pick-rows';
import { syncWidgetKey } from './widget-key';
import { FINE_FONTS, FINE_TILES, fineMenuLabel, fineLabel, compareSampleStart, NATIVE_SIZE, fitMarkdownTables, pixelTableFit, nativeTableFit, type TableFit, scannerCells, fineLayout, fineMeasure, fineCells, renderFineScreen, renderFontComparison, renderBackgroundComparison, type FindMark, fontSample, FONTS_BY_SIZE, captionTiles, labelTiles, renderKeysPage, renderTextPage, renderUsagePage, fineListLayout, fineListBase, fineListTiles, type FineList, type UsagePage, inkByte, INK_MAX, nativeTextColor, parseInk, scaleGlassPixels, DEFAULT_TURN_BACKGROUND, TURN_BACKGROUNDS, parseTurnBackground, turnBackgroundLabel, type FineFont, type FineStatus, type TurnBackground } from './fine-text';
import { agentLabel, sessionRow, sessionHeading, moduleHeading, moduleButton, moduleLabel, moduleShortLabel, rangeLabel, offeredModules, nextModule, stepModule, moduleStrip, stripText, stripLabels, MENU_HEAD, MENU_COUNT, MENU_LEFT, MENU_RIGHT, MENU_CURSOR, MENU_DOTS, sessionAgentLabel, sessionAgentFit, originAgentLabel, menuNativeText, menuCursorText, nativeRight, glassWidth, compactSessionTitle, compactRow, type GlassModule, type ModulePosition, type SessionColumns } from './session-list';
import { markSeen, parseSeen, readMarker, withBaseline, type SeenMap } from './coding-read';
import { boardLaneLabel } from './coding-board';
import type { BoardCard, CodingBoard } from './api';
import { decideSearch, filterSpelled, filterTyped, parseChoiceNumber, parseSpelled, rankChats } from './chat-search';
import { fitFindLabel, findStep, isHit, rowText, type FindPage, type FindResult, type FindRow } from './list-find';
import { MAX_QUERY_CHARS, markMatches, matchesWords, matchRanges, queryWords } from './text-match.mjs';
import { Mail, mailColumns, imageNumbers, MAIL_ACCOUNTS_KEY, MAIL_LABELS_KEY, type MailApi, type ReaderContent, type ReaderLink, type ReaderPdf, type ReaderSource } from './mail';
import { Chat, ChatReader, chatTime, CHAT_NETWORKS_KEY, CHAT_TRANSCRIBE_CAP, CHAT_TRANSLATE_KEY, chatActionBarText, chatActionWord, chatColumns, chatErrorReason, chatInlineChoiceFits, chatNeedsMarkRead, chatTapHint, parseChatTranslate, parseChatTranslateTargets, withSelfTitles, type ChatApi, type ChatMessageSpan, type ChatPageAction, type ChatTranslateChoice } from './chat';
import { CHAT_SORTS, CHAT_SORT_KEY, CODING_SORTS, CODING_SORT_KEY, chatSortOffered, codingOrder, codingSortOffered, nextSort, parseCodingSort, sortMenuLabel, sortToggleRow, type ChatSort, type CodingSort } from './sort';
import { composeText, CURSOR, CURSOR_MARK, emptyFields, hasRecipient, MAIL_FIELDS, MAIL_SIGNATURE_KEY, newSendId, sendError, withSignature, type ComposeField, type ComposeFields, type MailMode } from './compose';
import { applyDraftEdit, draftEdit } from './draft-keys';
import { SETUP_ADDRESS } from './reader-send';
import { BROWSE_LAST_KEY, BROWSE_SORT_KEY, childPath, entryColumns, folderTitle, nextSort as nextBrowseSort, parentPath, parseLastFolders, parseSort, recentColumns, rootColumns, shortenLeft, sortRowLabel } from './reader-browse';
import { filterCommands, readCommands, slashAgents, slashFill, slashOffered, slashQuery, slashRow, type SlashAgent, type SlashCommand } from './slash';
import { Reader, DocReader, readerColumns, readerKindLabel, readerTitle, type OfflineLink, parseReaderInput, pageForPosition, positionOfPage, linkActionLabel, byteRows, uploadProblem, choiceLabel, isCloudEngine, isConvertEngine, pdfEngineLabel, pdfProgressText, pdfSettingLabel, pdfSettingMenuLabel, pdfSettingNote, convertingText, deleteFileNote, processingModelText, type LinkAction } from './reader-module';
import { feedColumns, headlineColumns, meteredTabAllowance, newsListHead, newsTabOf, phonePaperLabels, redditLabels } from './reader-news';
import { mirrorRows, mirrorTabs, type MirrorHeadline, type MirrorPaper, type PaperLabels, type ReaderMirror, type ReaderNewsControls } from './reader-mirror';
import { DEFAULT_NEWS_VIEW, NEWS_VIEW_FIELDS, NEWS_VIEW_KEY, NEWS_VIEW_OPTIONS, headlineView, parseNewsView, visibleFeeds, visibleHeadlines, type NewsViewField } from './news-view';
import { buildReaderTabRow, isNewsTab, markHead, markRow, NO_PHONE_ONLY, parsePhoneOnly, parseReaderTab, PHONE_ONLY_KEY, readerAvailableTabs, READER_TAB_KEY, selectedReaderTab, serializePhoneOnly, type NewsTab, type PhoneOnly, type ReaderTab, type TabRowCounts } from './reader-tabs';
import { OfflineStore, findInText, infoToItem, isUnreachable, selectBackend, type OfflineDocInfo, type OfflineFeed, type OfflineFeedDetails } from './offline-store';
import { syncOffline, uploadPhoneCopies, type SyncApi } from './offline-sync';
import { isPhoneCopyId, pasteIntoStore, phoneSaveOffered, type PasteResult } from './reader-paste';
import { openFileIntoStore, type FileResult, type PhoneFile } from './reader-file-phone';
import { loadPdfJs } from './reader-pdf-load';
import { currentSection, goToOffset, ReaderNavigation, sourcePage } from './reader-navigate';
import { detailLines, displaySymbol, marketChoiceLabel, marketSourceChoices, intradayMissingLine, sourceLine, marketColumns, marketReadError, marketsErrorText, marketsHead, twelveDataListNote, type MarketQuote, type MarketSecurity, type MarketWatchlist, type MarketsSettings, type MarketsSource } from './markets';
import { createMarketPrefetcher, formatMarketTiming, MarketsCache, selectMarketsCacheBackend } from './markets-cache';
import { createMarketMarks, knownPrice, usableMarketPrice, type MarketThreshold } from './markets-read';
import { createDeskMarkets, isPhoneMarketsProvider, phoneMarketsModules } from './markets-desk';
import { DEMO_MARKETS_PROVIDER, sampleMarkets } from './markets-demo';
// The HUD home page (2026-12-11; docs/hud-home/README.md 'Glasses build v1').
import { createHudHome, HUD_START_KEY, hudStartOn, type HudCanvas, type HudEvent, type HudMessage } from './hud-home/hud-home';
import { checkOverride, HUD_CODE_LABEL_KEY, HUD_NAMES_KEY, HUD_NIGHT_MODE_KEY, HUD_NIGHT_MODES, HUD_TEXT_SIZE_KEY, HUD_TEXT_SIZES, parseHudCodeLabel, parseHudNames, parseHudNightMode, parseHudTextSize, parseOverrides, serializeOverrides, textPerspectiveOf, type HudBandOrder, type HudCodeLabel, type HudNames, type HudNightMode, type HudOverrides, type HudTextSize } from './hud-home/hud-catalog';
import { HUD_STYLE_KEY, PREMIUM_HUD_STYLES, isPremiumHudStyle, overridesKey, restoreHudStylePrefs } from './hud-home/styles';
import { usageMeters, type HudCodingMessage } from './hud-home/hud-data';
import { createHudWeather } from './hud-home/hud-weather';
import { createPhoneHud, type PhoneHud } from './hud-home/phone-hud';
import { changedTiles, composeHudTiles, sliceHudTiles } from './hud-home/hud-render';
import { HUD_CRISP_START, hudMaskInk } from './hud-home/hud-crisp';
import {
  BOOT_ANIM_KEY, BOOT_BODY, BOOT_HEAD, BOOT_IMAGE, bootAnimEnabled,
  createBootJarvisRunner, renderBootJarvisFrame, type BootJarvisRunner,
} from './boot-jarvis';
import { loadHudFonts } from './hud-home/hud-fonts-load';
import { createHudJarvisAnimator, type HudJarvisAnimator } from './hud-home/hud-jarvis-anim';
import {
  VECTOR_LEDGER_JARVIS_CLOSE_STEPS, VECTOR_LEDGER_JARVIS_FRAME_MS, VECTOR_LEDGER_JARVIS_OPEN_STEPS,
  hasBottomLeftJarvis, hudJarvisCloseSteps, hudJarvisFrameMs, hudJarvisHideWhenIdle, hudJarvisIdleFrameMs,
  hudJarvisRect, hudJarvisSupportsPower, type HudJarvisState,
} from './hud-home/styles/jarvis-panel';
import { mountPrivateHudMotionControls, privatePhoneExtras, privateHudStyle, privateHudStyles, type BandJarvisFrame, type HudImageTile } from './hud-home/styles/private-registry';
import { ANR_PERIODS, chartLead, companyCandidate, companyPageSource, companyPages, companySource, companyTitle, isRefreshing, mayOfferCompany, readMarketSecurity, REFRESH_FOLLOW_MS, REFRESH_FOLLOW_TRIES, tickerLeadPages, withChartFirst, type CompanyPage } from './markets-company';
import { addCompanyShare, COMPANY_SHARE_FORMAT_KEY, companyShareAttempts, companyShareDestinations, companyShareFailure,
  companyShareFormatLabel, companyShareFormats, companyShareLabel, companyShareReport, companyShareUnavailable,
  type CompanyShareDelivery, type CompanyShareOptions, type ShareCompany } from './company-share';
import { anrPeriodLabel, quotePicturePages, renderCompanyPage, tickerCompanyFooter } from './markets-company-glasses';
import type { AnalystPeriod } from './markets-contract';
import { deskAi, isPhoneAi, PHONE_AI, PhoneAi, PhoneAiError } from './ai-phone';
import { createAiDrafts, withAiDrafts } from './ai-draft';
import { codingPage, companyPage, companySections, hudInputLines, hudPage, mailPage, messagingPage, readerPage, type AskAiPage,
  type CompanyPageLike, type CompanySection } from './ask-ai';
import type { CompanyRead, MarketsProviderInfo } from './markets-contract';
import { TWELVE_DATA } from './markets-twelve-data';
import { FMP, FMP_SOURCE } from './markets-fmp';
import { COMBINED, COMBINED_NAME, COMBINED_SOURCE, combinedProviderInfo } from './markets-combined';

// 画面 576x288。上に見出し(テキスト)、下に本文(リスト or テキスト)の2段構成で統一する。
const HEAD = { containerID: 1, containerName: 'head', xPosition: 0, yPosition: 0, width: 576, height: 36 };
const REDDIT_CONTINUATION = { ...HEAD, containerName: REDDIT_CONTINUATION_NAME };
const BODY = { containerID: 2, containerName: 'body', xPosition: 0, yPosition: 40, width: 576, height: 248 };
// Reader: nine 27px chat rows (y4..247), a divider at y250 and one status row
// (y254..281). Status (left, 'voice') and hint/page (right, 'hint') share that
// row as two transparent text layers; their combined width is fitted to the row.
const READER_ROWS = 9;
const READER_TOP = 4;
const READER_HEIGHT = READER_ROWS * 27;
const STATUS_ROW_Y = 254;
const VOICE = { containerID: 3, containerName: 'voice', xPosition: 16, yPosition: STATUS_ROW_Y, width: 544, height: 28 };
const FRAME = { containerID: 4, containerName: 'frame', xPosition: 0, yPosition: 0, width: 576, height: 288 };
// Frame and divider are single-pixel lines (user request 2026-11-09).
const DIVIDER = { containerID: 5, containerName: 'divider', xPosition: 16, yPosition: 250, width: 544, height: 1 };
const HINT = { containerID: 6, containerName: 'hint', xPosition: 280, yPosition: STATUS_ROW_Y, width: 280, height: 28 };
const STATUS_ICON = { containerID: 7, containerName: 'status-icon', xPosition: 16, yPosition: STATUS_ROW_Y, width: 20, height: 28 };
const DIMMING_CHECK = { containerID: 4, containerName: 'dimming-check', width: 20, height: 28 };
const PICKER_RIGHT = { containerID: 4, containerName: 'body-right', xPosition: 288, yPosition: 32, width: 288, height: 252 };
const DIMMING_LEFT_ROWS = 8; // Off through 7.
const PICKER_TOP = 4;
const PICKER_ROW_HEIGHT = 27;
// Full-screen voice page: the same nine rows hold the scrollable transcript and
// the status row holds the instruction. IDs/layers are contiguous from 1/0.
const VOICE_BODY = { containerID: 1, containerName: 'voice-body', xPosition: 8, yPosition: READER_TOP, width: 560, height: READER_HEIGHT };
const VOICE_HINT = { containerID: 2, containerName: 'voice-hint', xPosition: 16, yPosition: STATUS_ROW_Y, width: 544, height: 28 };
const VOICE_FRAME = { ...FRAME, containerID: 3, containerName: 'voice-frame' };
const VOICE_DIVIDER = { ...DIVIDER, containerID: 4, containerName: 'voice-divider' };
// Small-text reader: the whole screen is four 288x144 image tiles (IDs 2..5)
// over one blank, full-screen text container (ID 1) that receives swipes.
const FINE_CAPTURE = { containerID: 1, containerName: 'fine-input', xPosition: 0, yPosition: 0, width: 576, height: 288 };
const FINE_TILE_IDS = FINE_TILES.map((tile, i) => ({ ...tile, containerID: 2 + i, containerName: `fine-${i}` }));
const FINE_NATIVE_ROW = { containerID: 6, containerName: 'fine-native', xPosition: 4, yPosition: 2, width: 568, height: 28 };
const MARKET_DRAW_STATUS = { ...FINE_NATIVE_ROW, containerName: 'market-draw', yPosition: 258 };
// Where the top tiles end and the bottom ones begin.
const SCREEN_HALF = FINE_TILES[2].yPosition;
const LIST_ITEM_BYTES = 63;
const LIST_MAX = 20;
const TEXT_BYTES = 999;
const POLL_MS = 1000;
const GLASSES_AWAY_POLL_MS = 30_000;

type Screen = (
  | { kind: 'list'; title: string; items: string[]; module?: GlassModule; pickHead?: string; workspacePicker?: boolean; mailPicker?: { page: number; search: string }; chatPicker?: { page: number; networks: string[] }; agentPicker?: boolean; textPicker?: boolean; useListFont?: boolean; dimmingSaved?: number; twoColLeftRows?: number; paintedRightCol?: string; headings?: number[]; menuActions?: { id: number; label: string; run: (up?: Up) => unknown }[]; listRedraw?: () => unknown; compat?: boolean; columns?: SessionColumns[]; count?: string; unread?: number; omitUnread?: boolean; firstItem?: number; mailItems?: MailThread[]; rowKeys?: (string | undefined)[]; selected?: number; paintedSelection?: number; menuFrame?: number; paintedCursor?: string; cursorWriting?: boolean; paging?: boolean; fine?: FineFont; tiles?: number[][]; fineBase?: { key: string; pixels: Uint8ClampedArray }; toast?: string; nativeOnly?: boolean; onPreviousPage?: () => unknown; onNextPage?: () => unknown; onPick: (i: number) => void; onBack?: () => void; onHold?: () => void; chatSearch?: boolean; keepRow?: number;
      // Find in the list (2026-12-02): find = row 0's right label while Ctrl+F is on (else the range); itemCount = the
      // module's own rows on this page (from firstItem). statusRow: a results list's last row, the snippet of the row
      // under the cursor (paintedStatus: the native body text last written with it).
      find?: string; findQueued?: boolean; itemCount?: number; statusRow?: (selected: number) => string; paintedStatus?: string;
      // The module strip (2026-12-10): while set, row 0 shows every offered module with this one bracketed under the
      // strip's cursor, and swipes move along it (openStrip). Kept on the screen object, so a repaint of the same page
      // keeps it and any other page closes it (show clears it on a list that was not on screen).
      strip?: GlassModule; readerTabChoice?: ReaderTab; chatSearchChoice?: 'search' | 'clear'; pageJump?: ListPageJump; stepBoardLane?: (step: -1 | 1) => Promise<boolean>; holdBoardRow?: (row: number) => void;
      // A wake-word answer page (2026-12-18, jarvis-answers.ts): the number keys 1-9 open the nth item or choice.
      numberPick?: (n: number) => unknown }
  | { kind: 'text'; title: string; text: string; shownText?: string; openAtPosition?: number; usagePage?: UsagePage; conversationText?: string; choiceMenu?: ChoiceMenu | null; tail?: boolean; offset?: number; pageText?: string; pages?: ReaderPage[]; pageTarget?: number; pageWriting?: boolean; reading?: boolean; refreshing?: boolean; responsePage?: number; openAtResponse?: boolean; openingOffset?: number; voiceLines?: { id: string; line: number }[]; messageLines?: ChatMessageSpan[]; chatChoice?: number; aiAnswerIndex?: number; aiModelLabel?: string; aiSources?: AiContextSource[]; aiDraftSaved?: boolean; model?: string; voice?: boolean; voiceHint?: string; voiceTail?: boolean; activityLabel?: string; activityState?: string; reportedSeconds?: number | null; statusFrame?: number; statusStartedAt?: number; savedHistory?: boolean; reader?: ReaderSource & { coding?: Thread }; fine?: FineFont; pagesFine?: FineFont; tiles?: number[][]; fineLabel?: string; fineQueued?: boolean; comparison?: Comparison; compareSelected?: number; listFonts?: boolean; imageView?: ImageView; keysPage?: boolean; keysVoice?: boolean; sharePage?: SharePage; tickerView?: TickerScreen; menuActions?: { id: number; label: string; run: (up?: Up) => unknown }[]; menuFallback?: 'short' | 'none'; onClick?: () => void; onBack?: () => void;
      codingReplyPending?: boolean;
      // Find marks (2026-12-02): the query's words while Find is on in this reader; pagesMarks: the words the pages were cut with.
      findMarks?: string[]; pagesMarks?: string;
      // The HUD home (2026-12-11): this text screen is the HUD picture (app/src/hud-home/hud-home.ts).
      hud?: boolean; hudPage?: MirrorState['items']; hudPageStyle?: string;
      singleTileJarvisOpen?: boolean; singleTileJarvisState?: HudJarvisState; jarvisBaseTile2?: number[];
      prismJarvisBase3?: number[]; prismJarvisCaption2?: number[];
      twinBandOrder?: HudBandOrder; twinJarvisOpen?: boolean; twinJarvisState?: HudJarvisState; twinJarvisBeat?: number; twinWakeNumbered?: boolean; }) & { onDelete?: () => unknown; previewSwipeDelete?: (screen: SessionMenuScreen) => unknown;
  // Ask AI from this page (2026-12-18, app/src/ask-ai.ts): what the page shows, for a module list, the HUD home or a
  // Markets company page. Read when Ask AI runs, so a list refreshed in place gives its new rows.
  askAiPage?: () => AskAiPage | null };

let bridge: EvenAppBridge;
// One photo through the Even app's own camera or album UI, for a phone extra (phone-extras.ts PhoneImage). A bridge
// without the call (an older SDK host, a browser preview with a stub bridge) throws, so the caller can use a file input.
async function phoneImage(call: 'captureImageFromCamera' | 'pickImageFromAlbum'): Promise<PhoneImage | null> {
  const method = (bridge as Partial<Pick<EvenAppBridge, typeof call>> | undefined)?.[call];
  if (typeof method !== 'function') throw Object.assign(new Error(`${call} unavailable`), { name: 'NotSupportedError' });
  const asset = await method.call(bridge);
  if (!asset || typeof asset.base64 !== 'string' || !asset.base64) return null;
  return { name: String(asset.name ?? ''), mimeType: String(asset.mimeType ?? ''), size: Number(asset.size) || 0, base64: asset.base64 };
}
let glassesTransport: ReturnType<typeof createGlassesTransport>;
let current: Screen | null = null;
let started = false;
let bootAnimOn = true;
let bootstrapPromise: Promise<void> | null = null;
let bootRunner: BootJarvisRunner | null = null;
let bootPhoneEvents: Set<string> | undefined;
let compactMenuOnly = false;
// Aligned-menu rejections in a row (Eugene, 2026-11-27: right columns stopped being right-aligned and
// titles were cut off, i.e. the compact fallback, after fast keyboard use). One rejection no longer
// latches the compact menu for the rest of the run: it takes three in a row, and an accepted aligned
// page clears the count.
let alignedRejections = 0;
const COMPACT_AFTER = 3;
// Page rebuilds one at a time: fast keys could start a rebuild while the previous one was in
// flight, and the glasses rejected one of them.
let pageBuilds: Promise<unknown> = Promise.resolve();
function pageKind(s: Screen | null) {
  if (s?.kind === 'list') return s.module ? `${s.module} list` : 'list';
  return s?.voice ? 'voice' : s?.kind ?? 'unknown';
}
function logPageRejection(kind: string, payload: Parameters<typeof validateEvenHubPageContainer>[0], upgrade = false) {
  // The aggregate SDK validator checks menu, brightness and z-order.
  const result = validateEvenHubPageContainer(payload);
  const reason = result.valid ? 'the glasses rejected a page the validator accepts'
    : formatEvenHubPageContainerValidationError(result);
  diag(`Glasses ${kind}: ${reason}`, true);
  // One line of sizes (never text): page kind, each container's name and bytes / items, and any limit it is over.
  // Kept in Diagnostics and sent to the bridge log; an older bridge has no route, so a failed send is ignored.
  const line = describePage(kind, payload as PageLike, checkPage(payload as PageLike, upgrade));
  diag(line, true, 'page-rejected');
  void api.diagPage(line).catch(() => {});
}
// Every page is checked against the documented limits before it is sent; a field over its limit is cut (as other
// pages clip) and the finding is kept in Diagnostics. Structure and geometry findings cannot be cut: only recorded.
function fitOutgoing<T extends PageLike>(kind: string, page: T, upgrade = false): T {
  const { page: fitted, violations } = fitPage(page, upgrade);
  if (violations.length) diag(`Page limits (${kind}): ${violations.map(v => `${v.field} ${v.rule} ${v.size}>${v.limit}${v.cuttable ? ' cut' : ''}`).join('; ')}`, true, 'page-limits');
  return fitted;
}
function glassText(containers?: TextContainerProperty[]): TextContainerProperty[] | undefined {
  return containers?.map(container => new TextContainerProperty({
    ...container,
    textColor: container.textColor === 0 ? 0
      : container.containerName?.startsWith('hud-') && typeof container.textColor === 'number'
        ? Math.min(container.textColor, nativeTextColor(inkLevel))
        : textInk(container.containerName),
    ...(container.borderWidth && { borderColor: Math.round((container.borderColor ?? INK_MAX) * inkLevel / INK_MAX) }),
  }));
}
const textInk = (name?: string) => nativeTextColor(name === REDDIT_CONTINUATION.containerName ? Math.max(1, Math.round(inkLevel * 0.55)) : inkLevel);
function rebuildPage(page: object, kind = pageKind(current), shouldRun?: () => boolean): Promise<boolean> {
  const run = pageBuilds.then(async () => {
    if (shouldRun && !shouldRun()) return false;
    const foregroundRevision = wakeForegroundRevision;
    const first = new RebuildPageContainer(page as never);
    first.textObject = glassText(first.textObject);
    const json = first.toJson() as PageLike;
    // Reserve one fixed Jarvis home container on native pages (lists: Row 0 middle; text pages: bottom status bar).
    // Pixel pages (lists, readers, Markets detail, HUD) paint Jarvis directly into their own pixel home with no native overlay.
    const isPixelPage = (first.imageObject?.length ?? 0) >= 4 || (current?.kind === 'text' && !!current.hud);
    const isNativeReader = current?.kind === 'text' && !!current.reader && !current.fine && !current.voice;
    const texts = first.textObject?.length ?? 0;
    const images = first.imageObject?.length ?? 0;
    const total = first.containerTotalNum ?? 0;
    const available = Math.min(PAGE_LIMITS.texts - texts, PAGE_LIMITS.containersTotal - total);
    if (kind !== 'boot' && wakeHomeOn() && !isPixelPage && available > 0) {
      // Phase 3 (docs/jarvis-navigation.md): besides the small standby slot, a native page pre-mounts the Jarvis popup,
      // an unwritten black image and an empty borderless text above it. Neither shows until written
      // (docs/jarvis-popup-spike.md section 2). Pages without room for both keep the slot alone.
      const withPopup = available >= 2 && images < PAGE_LIMITS.images && total + 3 <= PAGE_LIMITS.containersTotal;
      for (const popup of withPopup ? [true, false] : [false]) {
        const reserved = first.toJson() as PageLike;
        const layers = [...reserved.imageObject ?? [], ...reserved.textObject ?? [], ...reserved.listObject ?? []];
        const highest = layers.reduce((max, item) => Math.max(max, Number(item.zOrderIndex ?? 0)), -1);
        let z = highest + 1;
        for (const layer of layers) if (layer.zOrderIndex === undefined) layer.zOrderIndex = z++;
        const home = isNativeReader ? WAKE_TEXT_HOME : WAKE_LIST_HOME;
        const initial = wakeInitialHomeContent(current);
        const overlay = new TextContainerProperty({ ...home, content: initial, zOrderIndex: z++ }).toJson();
        reserved.textObject = [...reserved.textObject ?? [], overlay];
        if (popup) {
          reserved.imageObject = [...reserved.imageObject ?? [], new ImageContainerProperty({ ...JARVIS_POPUP_BACKING, zOrderIndex: z++ }).toJson()];
          reserved.textObject.push(new TextContainerProperty({ ...JARVIS_POPUP_TEXT, zOrderIndex: z++ }).toJson());
        }
        reserved.containerTotalNum = layers.length + (popup ? 3 : 1);
        const overlayPage = RebuildPageContainer.fromJson(fitOutgoing(`rebuild (${kind})`, reserved));
        if (await glassesTransport.rebuildPageContainer(overlayPage)) {
          confirmWakeForeground('page rebuild', foregroundRevision);
          return true;
        }
      }
    }
    const fitted = fitOutgoing(`rebuild (${kind})`, json);
    const payload = fitted === json ? first : RebuildPageContainer.fromJson(fitted);
    const accepted = await glassesTransport.rebuildPageContainer(payload);
    if (accepted === false) logPageRejection(`rebuild (${kind})`, payload.toJson());
    if (accepted) confirmWakeForeground('page rebuild', foregroundRevision);
    return accepted;
  });
  pageBuilds = run.catch(() => false);
  return run;
}
async function upgradeText(payload: TextContainerUpgrade): Promise<boolean> {
  const foregroundRevision = wakeForegroundRevision;
  const kind = pageKind(current);
  if (payload.textColor !== 0) {
    payload.textColor = payload.containerName?.startsWith('hud-') && typeof payload.textColor === 'number'
      ? Math.min(payload.textColor, nativeTextColor(inkLevel))
      : textInk(payload.containerName);
  }
  const json = payload.toJson() as { content?: string; containerName?: string };
  const fitted = fitOutgoing(`text upgrade (${kind}, ${json.containerName})`, { textObject: [json] }, true).textObject?.[0] as typeof json;
  const send = fitted === json ? payload : new TextContainerUpgrade({ ...payload, content: fitted.content });
  const accepted = await bridge.textContainerUpgrade(send);
  // An upgrade carries one text container. Its only SDK page rule is brightness.
  if (accepted === false) logPageRejection(`text upgrade (${kind}, ${payload.containerName})`, { textObject: [send.toJson()] }, true);
  if (accepted) confirmWakeForeground('text upgrade', foregroundRevision);
  return accepted;
}
let poll: ReturnType<typeof setInterval> | undefined;
let readerPoll: { refresh: () => Promise<void>; refreshPhone: () => Promise<void> } | undefined;
let readerPhonePoll: ReturnType<typeof setInterval> | undefined;
function stopPoll() {
  clearInterval(poll);
  clearInterval(readerPhonePoll);
  readerPoll = undefined;
  batteryLog.piggyback(false);
}
function scheduleReaderPoll() {
  if (!readerPoll) return;
  clearInterval(poll);
  clearInterval(readerPhonePoll);
  const away = glassesAway();
  const { refresh } = readerPoll;
  poll = setInterval(() => {
    batteryLog.tick();
    return refresh();
  }, away ? GLASSES_AWAY_POLL_MS : POLL_MS);
  batteryLog.piggyback(true);
  // The same data feeds the phone's reply controls and Calendar review card.
  if (away) readerPhonePoll = setInterval(readerPoll.refreshPhone, POLL_MS);
}
let menuPoll: ReturnType<typeof setInterval> | undefined;
let menuAnimation: ReturnType<typeof setInterval> | undefined;
let statusAnimation: ReturnType<typeof setInterval> | undefined;
let readerWrites: Promise<void> = Promise.resolve();
let panelWrites: Promise<void> = Promise.resolve();
let sessionCursorWrites: Promise<void> = Promise.resolve();
let modules: GlassModule[] = ['coding'];
// heard -> meant pairs for scripts/voice-mishearings.mjs; the bridge keeps them in a capped local file (no audio).
const mishearings = createMishearingTracker(pair => { void api.voiceMishearing(pair).catch(() => {}); });
let activeModule: GlassModule = 'coding';
const initialPositions = (): Record<GlassModule, ModulePosition> => ({
  coding: { page: 0, cursor: 0 }, email: { page: 0, cursor: 0 }, chat: { page: 0, cursor: 0 },
  reader: { page: 0, cursor: 0 }, ai: { page: 0, cursor: 2 }, markets: { page: 0, cursor: 0 },
});
const realPositions = initialPositions(), demoPositions = initialPositions();
let positions = realPositions;
let moduleTimer: ReturnType<typeof setTimeout> | undefined;
let moduleRevision = 0;
let connectionRevision = 0;
const NO_PC_TEST_KEY = 'no-pc-test';
let noPcTest = false;
let modulePending = false;
let mail: Mail;
let chat: Chat;
// Reader (2026-11-30): its list and the engines the bridge offers (capabilities.readerEngines).
let readerDocs = new Reader();
let openDoc: DocReader | undefined;
let voiceAvailable = false;
let aiSupported = false;
let aiConnection: 'away' | 'connected' | 'demo' = 'away';
let bridgeAiAvailable = false;
let bridgeAiEngines: AiEngineId[] = [];
let aiDefaultEngine: AiEngineId | null = null;
let aiDefaultChoice: AiEngineChoice | null = null;
let aiStarting = false;
// Google Calendar in AI Chat (2026-12-02): see the AI Chat: Google Calendar section below.
let aiCalendarOffered = false;
let localCloudAiOffered = false;
let aiChatEngineOffered = false;
// capabilities.aiPage / aiTools (2026-12-18): Ask AI from a page with its text; the Claude/Codex tool switches.
let aiPageOffered = false;
let aiToolsOffered = false;
type AiCalendarView = { chatId: string; on: boolean; available: boolean; event: AiEvent | null };
let aiCalendarView: AiCalendarView | null = null;
// Mail and messages in AI Chat (2026-12-15; docs/ai-chat.md): capabilities.aiMail, and the open chat's switch and
// whether the bridge has mail or Beeper (from each read of its detail, like the Calendar view).
let aiMailOffered = false;
let aiMailView: { chatId: string; on: boolean; available: boolean } | null = null;
// Proposals whose review page has opened by itself once: it does not open again; the menu reopens it.
const aiEventsOpened = new Set<string>();
// The review of one proposed event, shared by the glasses page and the phone card: one send ID for both, so a
// tap on each adds it once. onDone: the glasses page leaves when the event was added or cancelled anywhere.
type EventReview = { chatId: string; event: AiEvent; sendId: string; sending: boolean; note: string;
  redraw?: () => unknown; onDone?: (note: string) => void };
let eventReview: EventReview | null = null;
let phoneEventShown = '';
let moduleStorageWrites = Promise.resolve();
let mailStorageWrites = Promise.resolve();
let mailFilterRevision = 0;
let chatFilterRevision = 0;
let chatStorageWrites = Promise.resolve();
let selectedThread: Thread | null = null;
let sending = false;
let holding = false;
let holdRevision = 0;
let releaseCapture: (() => void) | null = null;
let viewProvider = 'all';
// Reader text: the firmware's native font, or small text drawn as image tiles.
type ReaderText = 'native' | FineFont;
// The full-screen picture viewer (2026-11-27): image n of count from the reader's source.
type ImageMode = 'fit' | 'labels' | 'zoom' | 'read';
// Original Picture, Zoom, AI Readout, AI Labels (Eugene, 2026-11-28: "it should be original, zoom,
// ai readout, ai labels"). AI Labels (2026-11-27): the local AI's reading of each printed line redrawn
// in place. Outline (edges only) was removed on 2026-11-28 (Eugene: "remove the outline image option
// completely").
const IMAGE_VIEWS: ImageMode[] = ['fit', 'zoom', 'read', 'labels'];
const IMAGE_VIEW_LABEL = { fit: 'imageViewFit', labels: 'imageViewLabels', zoom: 'imageViewZoom', read: 'imageViewRead' } as const;
// style: the picture's kind from the last picture answer ('graphic' or 'photo'); labelled: the
// picture whose labels have been read (the next answer for it is quick, so no "Reading" note);
// noText: the picture the AI read and found no printed text in.
type ImageView = ProcessingModel & { n: number; count: number; numbers: number[]; load: (n: number, request?: ImageRequest) => Promise<ImageAnswer>;
  withoutReadout?: boolean;
  mode: ImageMode; region: number; regions: number; image?: GlassImage; text?: string; textPage: number; invert?: boolean; note: string;
  style?: string; labelled?: number; noText?: number; engine?: PictureEngine; loadId?: symbol };
// Read is offered when the bridge supports the view (bridges before 1.0.83 do not say: offered).
let imageReadOffered = true;
// AI Labels only when the bridge says it supports the view (older bridges: not offered).
let imageLabelsOffered = false;
// The views a click cycles through for this picture. AI Labels for every picture with printed text
// (2026-11-28; it was charts only, by the flat-tone test, and Eugene's text-heavy infographic on a grey
// gradient counted as a photo): offered until the AI's reading found no text in this picture.
const imageModes = (view: ImageView): ImageMode[] => view.withoutReadout ? ['fit', 'zoom'] : IMAGE_VIEWS.filter(mode => (mode !== 'read' || imageReadOffered) &&
  (mode !== 'labels' || (imageLabelsOffered && (!view.engine || view.engine === 'local') && view.noText !== view.n)));
type Comparison = 'fonts' | 'backgrounds';
const DEFAULT_SMALL_FONT: FineFont = 'terminus';
// Fonts no longer offered, with the font a saved choice of one moves to. UW ttyp0 9x17 (removed in
// 1.0.104 as too wide) and the 1.0.104 trial fonts Eugene did not keep in 1.0.105 (not single-pixel
// thin) move to the kept font nearest in capital height: Helvetica 17 (capitals 12) for 11-12,
// Galmuri14 for 13-14.
const REMOVED_FONTS: Record<string, FineFont> = {
  fixed9: DEFAULT_SMALL_FONT, gohu14: DEFAULT_SMALL_FONT, shinonome: DEFAULT_SMALL_FONT,
  ttyp17: 'helv17', pixellari: 'helv17', utopia17: 'helv17', ncs17: 'helv17', lusans17: 'helv17',
  times18: 'galmuri14', times20: 'galmuri14', charter19: 'galmuri14', lubright17: 'galmuri14', helv18: 'galmuri14',
  ncs18: 'galmuri14', helv20: 'galmuri14', cronyx20: 'galmuri14',
  // Pony (Sony 8x16, removed 2026-12-18): capitals 12 px like Helv 17's, the nearest kept font by size.
  sony16: 'helv17',
};
const replacedFont = (saved: string | null | undefined) => saved && Object.prototype.hasOwnProperty.call(REMOVED_FONTS, saved) ? REMOVED_FONTS[saved] : undefined;
let readerText: ReaderText = 'native';
// The small font the menu offers when native text is on (last one used).
let smallFont: FineFont = DEFAULT_SMALL_FONT;
// The menu font, 'list-text' (Eugene, 2026-11-30: "the main menu also gets the same option of fonts
// as the sessions themselves, not just the Native font"): the module lists (Coding, Email, Chat,
// Reader) and their filter pickers in native text (the default) or a pixel font. Its own setting, not
// the reader's: kept separate (Eugene, 2026-11-30, after a brief one-font plan: "I do want the menu
// pages to be faster"). Chosen with 'Font:' in the lists' long-press menu or 'Menu font' on the phone.
let listText: ReaderText = 'native';
const LIST_TEXT_KEY = 'list-text';
// Rows on a list screen: native text shows ten (row 0 and nine 27 px rows); a pixel font as many as
// fineListLayout fits (Terminus 6x12 22, Scientifica 5x11 24). Page sizes follow it.
const NATIVE_LIST_ROWS = 10;
const listRows = (font: ReaderText = listText) => font === 'native' ? NATIVE_LIST_ROWS : fineListLayout(font).rows;
// The module lists use edge swipes for paging, leaving every row after the fixed controls usable.
const chatFirstRow = 2, readerFirstRow = 1, aiFirstRow = 3;
// Messaging's own list (2026-12-18): row 1 Search, row 2 Filter, the chats from row 3. The Send to a chat picker has no
// Search row and keeps chatFirstRow.
const chatListFirstRow = 3;
const codingFirstRow = () => codingBoardOffered ? 4 : 3;
const codingPageSize = (font: ReaderText = listText) => listRows(font) - codingFirstRow();
const chatPageSize = (font: ReaderText = listText) => listRows(font) - chatFirstRow;
const chatListPageSize = (font: ReaderText = listText) => listRows(font) - chatListFirstRow;
const aiPageSize = (font: ReaderText = listText) => listRows(font) - aiFirstRow;
// Markets (2026-12-10): one ticker per row under row 0, nine in native text.
const marketsFirstRow = 1;
const marketsPageSize = (font: ReaderText = listText) => listRows(font) - marketsFirstRow
  - Number(!demoConnection && deskMarkets.phoneSelected());
// Native: eight content rows a page (row 0 and nine rows under it). The tab row (when News and/or PC
// exist) uses the ninth row that was free, so row 0 + tab + eight content rows stay within nine and
// the native list does not scroll. A pixel font shows every row under row 0, minus the tab row.
const readerPageSize = (font: ReaderText = listText) => font === 'native'
  ? 8
  : listRows(font) - readerFirstRow - readerLead();
let listFontRevision = 0;
// The module lists, filter pickers and command lists use the menu font.
const pixelListScreen = (s: Screen) => s.kind === 'list' && (!!s.module || !!s.pickHead || !!s.agentPicker || !!s.workspacePicker || !!s.useListFont);
// A list drawn like a module list (row 0 above aligned rows with right labels): a module's own list, or a
// picker with its own row 0 (pickHead: Send to a chat's chat list, 2026-12-02), which is not a module.
const alignedList = (s: Screen) => s.kind === 'list' && (!!s.module || !!s.pickHead);
const explicitPicker = (s: SessionMenuScreen) => s.workspacePicker || s.agentPicker || s.textPicker;
const plainList = (s: SessionMenuScreen) => !alignedList(s) && !explicitPicker(s);
const appListCursor = (s: SessionMenuScreen) => s.compat || alignedList(s) || explicitPicker(s);
let turnBackground: TurnBackground = DEFAULT_TURN_BACKGROUND;
// Halo (2026-11-27): background pixels near a letter stay dark; a toggle in the Background menu.
// On by default (Eugene, 2026-11-27, with the 2 px halo of 1.0.84). Saved under a new key, so a
// Halo turned off in 1.0.79-1.0.83 (the 1 px version) comes back on once.
let turnHalo = true;
const HALO_KEY = 'reader-halo';

// One layer at a time (Eugene, 2026-11-27: "you exit one layer at a time"). A page opened from an
// app-drawn menu (Ctrl+, or Ctrl+Shift+P) goes back to that menu, not to the screen under it.
// `Up` reopens the menu. Single pages take it as an argument; pickers that redraw themselves
// (paging, toggles, typed search, a phone or language change) keep it in `pageUp` until they are
// left, and every way into such a picker sets or clears it first. The glasses' long-press menu is
// drawn by the firmware and cannot be reopened by an app, so its pages still go back to the screen.
type Up = () => unknown;
type UpPage = 'agents' | 'workspaces' | 'mailLabels' | 'chatNetworks' | 'usage' | 'newSession';
const pageUp: Partial<Record<UpPage, Up>> = {};
function enterPage(page: UpPage, up?: Up) {
  if (up) pageUp[page] = up;
  else delete pageUp[page];
}
function leavePage(page: UpPage, fallback: Up): unknown {
  const up = pageUp[page];
  delete pageUp[page];
  return (up ?? fallback)();
}
// Email and a Reader document have no turns of yours: Dim replies would dim the whole text, so
// their reader shows None.
const backgroundFor = (s: TextScreen): TurnBackground =>
  turnBackground === 'dimreplies' && (s.reader?.mail || s.reader instanceof DocReader) ? 'none' : turnBackground;
// Extra dimming stores a setting from 1 through 15. The pixel curve maps it to the panel levels.
let inkLevel = INK_MAX;
// The optional mail signature (2026-12-01; Settings > Email accounts): off unless saved 'on'.
let mailSignatureOn = false;
const glassPixels = (pixels: number[]) => scaleGlassPixels(pixels, inkLevel);
const glassTiles = (tiles: number[][]) => tiles.map(glassPixels);
let usageResetMode: ResetMode = 'computer';
const workspaceKeys = { orca: 'view-workspaces', hermes: 'view-hermes-workspaces' } as const;
let viewWorkspaces: WorkspaceSelections = { orca: null, hermes: null };
async function setWorkspaces(scopes: WorkspaceScope[], value: Set<string> | null) {
  moduleCache.delete('coding');
  const writes = scopes.map(scope => {
    viewWorkspaces[scope] = value;
    return prefs.set(workspaceKeys[scope], value === null ? 'all' : JSON.stringify([...value]));
  });
  await Promise.all(writes);
}
function reconcileSessionFilters(threads: Thread[], catalog?: Workspace[]) {
  const provider = availableAgent(threads, viewProvider);
  if (provider !== viewProvider) {
    viewProvider = provider;
    void prefs.set('view-provider', provider);
  }
  if (catalog && (catalog.length || threads.length)) {
    for (const scope of workspaceScopes('all')) {
      const chosen = pruneFilter(viewWorkspaces[scope], availableWorkspaces(threads, catalog, scope));
      if (chosen !== viewWorkspaces[scope]) void setWorkspaces([scope], chosen);
    }
  }
}
let phone: ReturnType<typeof createPhone> | null = null;
// Settings > Help > What's new and the one-time 'Updated to ...' note (whats-new.ts).
let whatsNew: WhatsNew | null = null;
let helpLinks: ReturnType<typeof createHelpLinks> | null = null;
let lastPage: LastPageController | null = null;
let bridgeVersionSeen = ''; // the connected bridge's version for the feedback links ('' = none)
// The phone page's Appearance: Light, Dark or System (app/src/theme.ts), set up once the bridge is up.
let theme: ReturnType<typeof createTheme> | null = null;
declare const __APP_VERSION__: string;
declare const __PUBLIC_ONLY_BUILD__: boolean | undefined;
declare const __PLUS_BUILD__: boolean | undefined;
declare const __PHONE_APP_NAME__: string | undefined;
const PUBLIC_ONLY_BUILD = typeof __PUBLIC_ONLY_BUILD__ !== 'undefined' && __PUBLIC_ONLY_BUILD__;
const PLUS_BUILD = typeof __PLUS_BUILD__ !== 'undefined' && __PLUS_BUILD__;
const PHONE_APP_NAME = typeof __PHONE_APP_NAME__ === 'string' ? __PHONE_APP_NAME__ : 'HUD Desk';
const usesPremiumLicences = () => !PUBLIC_ONLY_BUILD && !PLUS_BUILD && PREMIUM_HUD_STYLES.length > 0;
let hudLicenceResult: LicenceResult | null = null;
let hudLicencePicks: string[] = [];

// A phone change redraws whichever filter-dependent glasses page is showing.
function refreshGlasses() {
  moduleCache.delete('coding');
  positions.coding.page = 0;
  const s = current;
  if (s?.kind === 'list' && s.module === 'coding' && !modulePending) void home(0, 0);
  else if (s?.kind === 'list' && s.workspacePicker && !s.mailPicker && !s.chatPicker) void workspaceOptions();
  else if (s?.kind === 'list' && s.agentPicker) void viewOptions();
}
// Sessions: All, Orca Panes or Unattached (app/src/filters.ts), saved under SESSION_ORIGIN_KEY. Applied
// before the agent and workspace filters on the Coding list, its count and both pickers.
let viewOrigin: SessionOrigin = 'all';
// Filter by Agent's right label: the agent as before under All ('[All agents]', '[Claude]'); under
// Orca Panes or Unattached the setting first: '[Orca Panes]', '[Unattached · Claude]'.
const providerFilterLabel = () => viewOrigin === 'all'
  ? `[${viewProvider === 'all' ? tr('allAgents') : agentLabel(viewProvider)}]`
  : originAgentLabel(originLabel(viewOrigin), viewProvider === 'all' ? '' : agentLabel(viewProvider));
// The pickers' first row: all three choices, the current one in brackets ('Sessions: All [Orca Panes]
// Unattached'); a click cycles All -> Orca Panes -> Unattached.
const originToggleLabel = () => originToggleRow(viewOrigin);
// Coding's order (2026-12-02; app/src/sort.ts): Recent or Agent activity, saved under CODING_SORT_KEY and
// shared with the phone. Offered while the bridge sends Orca's times (capabilities.codingSort); a bridge
// without them keeps the saved choice and shows Recent.
let codingSort: CodingSort = 'recent';
let codingSortBridge = false;
let codingBoardOffered = false;
// Hey Even (2026-12-15): the bridge has a key for the private Even AI custom-agent pilot (capabilities.evenAgent);
// only then does the '?' voice page list its questions.
let evenAgentOffered = false;
const codingSortNow = (): CodingSort => codingSortBridge ? codingSort : 'recent';
// The session under the Coding list's cursor (none on row 0 or a filter row).
const codingCursorHandle = () => lastLists.coding?.rowKeys?.[positions.coding.cursor - 1];
// Save the order (sort undefined: the next one). The list starts again from its first page, unless the
// caller keeps a session selected (home's keep).
async function setCodingSort(sort?: CodingSort) {
  codingSort = sort ?? nextSort(CODING_SORTS, codingSort);
  moduleCache.delete('coding');
  positions.coding.page = 0;
  await prefs.set(CODING_SORT_KEY, codingSort);
}
// A change of order from the long-press menu or the phone: the session under the cursor stays selected
// in the new order; with none there, the list opens on its first page.
async function changeCodingSort(sort?: CodingSort, fromPhone = false) {
  const keep = codingCursorHandle();
  await setCodingSort(sort);
  phone?.render();
  const s = current;
  // Filter by Agent on screen (a change from the phone): its sort row shows the new order.
  if (s?.kind === 'list' && s.agentPicker) return viewOptions();
  // The Coding list on screen, or (from its long-press menu) the menu's list over it: the list again.
  // Anywhere else the list is read in the new order when it is next shown.
  if (activeModule !== 'coding' || modulePending || s?.kind !== 'list') return;
  if (s.module === 'coding' || (!fromPhone && s.textPicker)) return keep ? home(undefined, undefined, undefined, keep) : home(0, 1);
}
// Save the setting. The Coding list starts again from its first page: its rows change.
async function setSessionOrigin(origin: SessionOrigin) {
  viewOrigin = origin;
  await prefs.set(SESSION_ORIGIN_KEY, origin);
  moduleCache.delete('coding');
  positions.coding.page = 0;
}
let workspaceNames = new Map<string, string>();
const providerName = agentLabel;

// The phone's reply box sends to the Coding session or the Chat chat open on the glasses
// (Chat added 2026-11-27 for Bluetooth-keyboard typing). thread: the Coding (or AI Chat) session, for the '/'
// picker (2026-12-03; slashOffered decides).
type ReplyTarget = { key: string; label: string; readOnly?: boolean; thread?: Thread; send: (text: string) => Promise<void> };
let replyTarget: ReplyTarget | null = null;
function setReplyTarget(target: ReplyTarget | null) {
  const changed = replyTarget?.key !== target?.key;
  if (changed) {
    (document.getElementById('reply-text') as HTMLTextAreaElement).value = '';
    document.getElementById('send-reply')!.hidden = true;
    document.getElementById('reply-status')!.textContent = '';
  }
  if (changed || target?.readOnly || target?.thread?.panelReplyBlocked) syncPhoneTextChoices();
  replyTarget = target;
  document.getElementById('composer')!.hidden = !target || !!target.readOnly;
  document.getElementById('coding-panel-reply-note')!.hidden = !target?.thread?.panelReplyBlocked;
  document.getElementById('reply-target')!.textContent = target?.label ?? '';
  // Add to calendar (2026-12-02) shows only with its AI chat open on the glasses.
  if (aiCalendarOffered) syncPhoneEvent();
}

let phoneChoiceId: string | undefined;
function syncPhoneTextChoices(t?: Thread, menu?: ChoiceMenu | null, refresh?: () => unknown) {
  const panel = document.getElementById('coding-text-choices')!;
  const live = menu?.kind === 'text' && t && !t.readOnly && !t.panelReplyBlocked && replyTarget?.key === t.handle;
  panel.hidden = !live;
  if (!live) { phoneChoiceId = undefined; return; }
  if (phoneChoiceId === menu.id) return;
  phoneChoiceId = menu.id;
  const question = document.getElementById('coding-text-choices-question')!;
  const status = document.getElementById('coding-text-choices-status')!;
  question.textContent = plainMarkdown(menu.question);
  question.hidden = !menu.question;
  status.textContent = '';
  const buttons = menu.options.map(option => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'glist-row';
    button.textContent = textChoiceRow(option);
    button.addEventListener('click', async () => {
      if (sending || phoneChoiceId !== menu.id || replyTarget?.key !== t.handle) return;
      sending = true;
      buttons.forEach(row => { row.disabled = true; });
      status.textContent = tr('sending');
      try {
        await api.choice(t.handle, menu.id, option.value);
        if (phoneChoiceId === menu.id) syncPhoneTextChoices();
      } catch (e) {
        if (phoneChoiceId === menu.id) status.textContent = (e as Error).message;
      } finally { sending = false; buttons.forEach(row => { row.disabled = false; }); }
      await refresh?.();
    });
    return button;
  });
  document.getElementById('coding-text-choices-rows')!.replaceChildren(...buttons);
}

// Coding read marks: handle -> PC-clock stamp of the activity last seen on the glasses
// (app/src/coding-read.ts). Saved in the Even app's storage so marks survive a restart.
const CODING_SEEN_KEY = 'coding-seen';
let codingSeen: SeenMap = {};
// Row 0's '[Coding {4}]' (2026-11-30; braces 2026-12-02): sessions of the Coding list (codingThreads) whose gutter shows
// '/' (unread).
const codingUnread = (threads: Thread[]) => threads.filter(t => readMarker(t, codingSeen) === '/').length;
let codingSeenWrites = Promise.resolve();
function setCodingSeen(next: SeenMap) {
  if (next === codingSeen) return; // the helpers return the same object when nothing changed
  codingSeen = next;
  const value = JSON.stringify(next);
  const store = prefs;
  codingSeenWrites = codingSeenWrites.then(async () => { await store.set(CODING_SEEN_KEY, value); })
    .catch(e => diag((e as Error).message));
}

function selectThread(t: Thread | null) {
  // Keep the open chat available when reconnecting from a reader.
  if (selectedThread?.handle !== t?.handle) void prefs.set('open-thread', t?.handle || '');
  selectedThread = t;
  setReplyTarget(t ? { key: t.handle, label: tr('replyTo', t.title, t.handle.slice(-8)), readOnly: t.readOnly, thread: t,
    send: async text => { await sayToThread(t, text); } } : null);
}

async function sayToThread(thread: Thread, text: string) {
  try {
    // A draft AI chat (app/src/ai-draft.ts) is created here, by its first question; the page keeps the draft id.
    let handle = thread.handle;
    if (isAiHandle(handle) && aiDesk.drafts.isDraft(handle.slice(3))) {
      handle = 'ai:' + await aiDesk.drafts.materialize(handle.slice(3));
      moduleCache.delete('ai');
    }
    if (isAiHandle(handle) && isPhoneAi(handle.slice(3))) {
      await phoneAi.send(handle.slice(3), text, undefined, phoneAiSendOptions());
      phone?.refreshAiChats();
    } else {
      await api.say(handle, text);
      if (handle !== thread.handle) phone?.refreshAiChats();
    }
  }
  catch (error) {
    if (isAiHandle(thread.handle)) throw new Error(aiError((error as Error).message));
    throw error;
  }
}

let priorAiReplyFailure = '';
function showAiReplyFailure(chat: AiDetail) {
  if (replyTarget?.key !== 'ai:' + chat.id) return;
  const status = document.getElementById('reply-status')!;
  const failure = chat.draftSaved ? tr('aiDraftSaved') : aiTurnFailure(chat);
  if (failure || status.textContent === priorAiReplyFailure) status.textContent = failure;
  priorAiReplyFailure = failure;
}

// Native body rows near 552 px can wrap in the 560 px viewport, especially
// when a fitted table pads its columns with spaces. Leave room for that wrap margin.
const NATIVE_READER_WRAP_WIDTH = 540;
type TextScreen = Extract<Screen, { kind: 'text' }>;
const readerChars = (text: string) => text.replace(/\s/g, '').length; // wrapping only adds/drops spaces
let chatTranslate: ChatTranslateChoice = 'off';
let chatTranslateTargets: Lang[] = ['en'];
let chatTranslateMulti = false;
// Hidden or inert when the bridge PC lacks the engine (no FunASR/ffmpeg, Ollama or model missing).
let chatFeatures: ChatFeatures = { transcribe: true, translate: true };
let orcaAvailable = true;
const activeChatTranslateTarget = (): Lang | null =>
  chatFeatures.translate && chatTranslate !== 'off' && chatTranslateTargets.includes(chatTranslate) ? chatTranslate : null;
const onDemandTranslateTarget = (): Lang | null =>
  chatFeatures.translate && !activeChatTranslateTarget()
    ? (chatTranslateTargets.includes(getLang()) ? getLang() : 'en')
    : null;
const chatTranslateDisplay = (): ChatTranslateChoice => activeChatTranslateTarget() ?? 'off';
// Save on the PC (2026-12-01; capabilities.readerExport): the phone offers it with sharing.
let readerExport = false;
// Library folders (2026-12-05; capabilities.readerLibrary; app/src/reader-browse.ts): the Reader list's PC tab
// and the phone's Library card and Settings > Reader > Library folders.
let readerLibrary = false;
// News feeds (2026-12-07; capabilities.readerNews = the number of feeds set; app/src/reader-news.ts): the Reader list's News tab.
// 0 (or an older bridge): no News tab.
let readerNewsFeeds = 0;
// The bridge has the News routes (capabilities.readerNews is a number, 0 or more): the phone's Settings offers the feeds.
let readerNewsApi = false;
// Reader list tabs (2026-12-07): '[Saved {n}]  News {n}  PC' on row 1 when more than Saved exists; saved on the phone.
let readerTab: ReaderTab = 'saved';
let preferredReaderTab: ReaderTab | null = null;
// 'Only on phone' per tab (reader-tabs-2, 2026-12-07): kept on the phone until switched off. It works online only; with the
// bridge away everything listed is on the phone already.
let readerPhoneOnly: PhoneOnly = { ...NO_PHONE_ONLY };
// A document has a copy in the phone's offline store (the phone mark). No mark with the bridge away: all rows are copies.
const onPhoneCopy = (id: string | undefined) => !!id && !bridgeAway && !!offlineStore?.has(id);
const phoneFilterOn = (tab: ReaderTab = readerTab) => readerPhoneOnly[tab] && !bridgeAway && offlineUsable();
let readerNewsOverview: NewsOverview | null = null;
let readerNewsRevision = 0;
const readerTabsFor = (feeds: readonly Pick<NewsFeed, 'access'>[]) => readerAvailableTabs({
  news: feeds.some(feed => newsTabOf(feed) === 'news'), metered: feeds.some(feed => newsTabOf(feed) === 'metered'), library: readerLibrary,
});
const readerTabsNow = () => bridgeAway
  ? readerTabsFor(offlineStore?.feeds().filter(feed => feed.headlines.length) ?? [])
  : readerNewsOverview ? readerTabsFor(readerNewsOverview.feeds) : readerAvailableTabs({ news: readerNewsFeeds > 0, library: readerLibrary });
// The phone's Documents card follows the glasses' Reader list (phone-mirror-reader, 2026-12-07): the tabs of the last tab row
// drawn, and the last list published. A phone tap on a row without a document behind it runs the glasses' click.
let readerTabsShown: ReturnType<typeof mirrorTabs> = [];
let readerMirror: ReaderMirror | null = null;
let newsViewPrefs = { ...DEFAULT_NEWS_VIEW };
function publishReaderMirror(tab: ReaderTab, place: string, rows: ReaderMirror['rows'], count: string, tabsShown = true, newsControls?: ReaderNewsControls) {
  readerMirror = { tab, place, phoneOnly: phoneFilterOn(tab), tabs: tabsShown ? readerTabsShown : [], rows, count, ...(newsControls && { newsControls }) };
  phone?.setReaderMirror(readerMirror);
}
// The glasses go to the Reader module if they are elsewhere, as an open from the phone does, then the click runs.
function pickFromPhone(run: () => void) {
  if (!modules.includes('reader')) throw new Error(tr('readerUnavailable'));
  void (async () => {
    try { await enterReaderFromPhone(); run(); } catch (e) { diag((e as Error).message); }
  })();
}
async function enterReaderFromPhone() {
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  if (current?.kind === 'text' && current.reader instanceof DocReader) await current.reader.flush();
  if (activeModule !== 'reader' || modulePending) {
    selectModule('reader');
    modulePending = false;
  }
}
// A tab chosen on the phone's card: the glasses' Reader shows it (the same steps as a tab click on the glasses).
async function selectReaderTabFromPhone(tab: ReaderTab) {
  if (!modules.includes('reader')) throw new Error(tr('readerUnavailable'));
  await enterReaderFromPhone();
  const tabs = readerTabsNow();
  if (tabs.length < 2 || !tabs.includes(tab)) return;
  if (current?.kind === 'list') closeReaderTabStrip(current);
  if (tab !== readerTab) await selectReaderTab(tab);
}
const readerLead = () => readerTabsNow().length > 1 ? 1 : 0;
// The bridge sorts the chat list (2026-12-02; capabilities.chatSort): kept here, as the capabilities
// arrive before the Chat object is made at start.
let chatSortBridge = false;
// Content search (2026-12-02; capabilities.search): the modules whose content Enter on a list's Ctrl+F query
// searches. An older bridge sends none: Enter then says to update the bridge, and the list's own find works.
let searchModules = new Set<GlassModule>();
// The '/' picker (2026-12-03; capabilities.slashCommands): the agents whose slash commands the bridge lists.
let slashAgentsOffered: SlashAgent[] = [];
function applyCapabilities(capabilities: { bridgeVersion?: unknown; ai?: AiEngineId[]; aiCalendar?: boolean; aiMail?: boolean; aiChatEngine?: boolean; aiPage?: boolean; aiTools?: boolean; chatFeatures?: ChatFeatures; chatTranslateTargets?: unknown; readerEngines?: unknown; readerArchive?: boolean; readerPage?: boolean; readerDelete?: boolean; readerFiles?: boolean; readerPdfEngines?: unknown; readerExport?: boolean; readerLibrary?: boolean; readerNews?: unknown; readerPhoneCopy?: boolean; chatShare?: boolean; chatSort?: unknown; codingSort?: unknown; codingBoard?: boolean; slashCommands?: unknown; imageRead?: boolean; imageLabels?: boolean; orca?: boolean; search?: unknown; localCloudAi?: boolean; evenAgent?: boolean } | null) {

  bridgeVersionSeen = capabilities && typeof capabilities.bridgeVersion === 'string' && !demoConnection ? capabilities.bridgeVersion : '';
  phone?.setBridgeUpdate(bridgeUpdateAvailable(capabilities, demoConnection));
  if (capabilities) applyAiEngines(capabilities.ai);
  if (capabilities) evenAgentOffered = capabilities.evenAgent === true;
  // The '/' picker (2026-12-03): the agents whose commands this bridge lists; none from an older bridge.
  if (capabilities) slashAgentsOffered = slashAgents(capabilities.slashCommands);
  if (capabilities) searchModules = new Set((Array.isArray(capabilities.search) ? capabilities.search : [])
    .filter((id): id is GlassModule => ['coding', 'email', 'chat', 'reader', 'ai'].includes(id)));
  if (cheslyChatActive()) searchModules.add('chat');
  if (cheslyMailActive()) searchModules.add('email');
  // Google Calendar in AI Chat (2026-12-02): the phone's Calendars card and the chat's Calendar switch.
  if (capabilities && (capabilities.aiCalendar === true) !== aiCalendarOffered) { aiCalendarOffered = capabilities.aiCalendar === true; phone?.render(); }
  if (capabilities) aiMailOffered = capabilities.aiMail === true;
  if (capabilities) { aiPageOffered = capabilities.aiPage === true; aiToolsOffered = capabilities.aiTools === true; }
  if (capabilities && (capabilities.localCloudAi === true) !== localCloudAiOffered) {
    localCloudAiOffered = capabilities.localCloudAi === true;
    phone?.render();
  }
  if (capabilities && (capabilities.aiChatEngine === true) !== aiChatEngineOffered) {
    aiChatEngineOffered = capabilities.aiChatEngine === true;
    phone?.render();
  }
  if (capabilities) {
    // Unread first (2026-12-02): offered while the bridge sorts the chat list (capabilities.chatSort).
    // A change of order starts the Messaging list again from its first page.
    const sorting = chatSortOffered(capabilities.chatSort);
    if (sorting !== chatSortBridge) {
      chatSortBridge = sorting;
      if (chat?.setSortOffered(cheslyChatActive() ? true : sorting)) { moduleCache.delete('chat'); positions.chat.page = 0; }
      phone?.render();
    }
    // Agent activity (2026-12-02): offered while the bridge sends Orca's times (capabilities.codingSort).
    const activity = codingSortOffered(capabilities.codingSort);
    if (activity !== codingSortBridge) {
      codingSortBridge = activity;
      moduleCache.delete('coding');
      phone?.render();
    }
    if ((capabilities.codingBoard === true) !== codingBoardOffered) {
      codingBoardOffered = capabilities.codingBoard === true;
      moduleCache.delete('coding');
      phone?.render();
    }
    if ((capabilities.readerExport === true) !== readerExport) { readerExport = capabilities.readerExport === true; phone?.render(); }
    // The Reader list's tab row appears or vanishes with library folders: its cached page is drawn again.
    if ((capabilities.readerLibrary === true) !== readerLibrary) {
      readerLibrary = capabilities.readerLibrary === true;
      if (!readerLibrary && readerTab === 'pc') readerTab = 'saved';
      moduleCache.delete('reader');
      phone?.render();
    }
    // News feeds (2026-12-07): the News tab appears or vanishes with the feed count.
    const newsFeeds = typeof capabilities.readerNews === 'number' && Number.isInteger(capabilities.readerNews) && capabilities.readerNews > 0 ? capabilities.readerNews : 0;
    if ((typeof capabilities.readerNews === 'number') !== readerNewsApi) { readerNewsApi = typeof capabilities.readerNews === 'number'; phone?.render(); }
    if ((newsFeeds > 0) !== (readerNewsFeeds > 0)) {
      readerNewsFeeds = newsFeeds;
      if (!(newsFeeds > 0)) readerNewsOverview = null;
      moduleCache.delete('reader');
      phone?.render();
    } else readerNewsFeeds = newsFeeds;
    // Send to a chat (2026-12-02): the document menu's row and the phone's buttons.
    if ((capabilities.chatShare === true) !== chatShareOffered) { chatShareOffered = capabilities.chatShare === true; phone?.render(); }
    readerDocs.setEngines(capabilities.readerEngines);
    readerDocs.setLinks(capabilities.readerArchive);
    readerDocs.setDeletes(capabilities.readerDelete);
    if (readerDocs.setFiles(capabilities.readerFiles)) phone?.render();
    // 'Send to HUD Desk' (2026-11-30): the phone's Reader card shows the bookmark section when offered.
    if (readerDocs.setPages(capabilities.readerPage)) phone?.render();
    // Save from Chrome without the PC (2026-12-19): this bridge takes the phone-only copies (POST /api/reader/phone-copy).
    readerPhoneCopyOffered = capabilities.readerPhoneCopy === true;
    // The 'PDF conversion' setting (2026-11-30): offered with readerPdfEngines; the setting itself is read
    // from the bridge once it is (the phone's Settings tab and the Reader list's menu show it).
    if (readerDocs.setPdfOptions(capabilities.readerPdfEngines)) {
      phone?.render();
      if (readerDocs.pdfOptions) void readerDocs.readPdfSetting().then(changed => { if (changed) phone?.render(); });
    }
  }
  imageReadOffered = capabilities?.imageRead !== false;
  imageLabelsOffered = capabilities?.imageLabels === true;
  if (capabilities) orcaAvailable = capabilities.orca !== false;
  if (capabilities) {
    const parsedTargets = parseChatTranslateTargets(capabilities.chatTranslateTargets);
    const targetsChanged = parsedTargets.multi !== chatTranslateMulti || parsedTargets.targets.join(',') !== chatTranslateTargets.join(',');
    chatTranslateTargets = parsedTargets.targets;
    chatTranslateMulti = parsedTargets.multi;
    if (targetsChanged) phone?.render();
  }
  const next = capabilities?.chatFeatures;
  if (!next) return;
  const changed = next.transcribe !== chatFeatures.transcribe || next.translate !== chatFeatures.translate;
  chatFeatures = { transcribe: next.transcribe === true, translate: next.translate === true };
  if (changed) phone?.render();
}
let chatTranslateWrites = Promise.resolve();

// Find marks in native text (2026-12-02): the glasses' firmware font cannot style text, so a match stands between
// two marker characters, '▷match◁'. Chosen in the official simulator's native font (it draws them; it drew nothing
// for ⟦⟧ ⟨⟩ ❮❯ ⌜⌝ ⁅⁆), not [ ] (common in code and chat), and rare in code and chat. The reader's pages are cut
// from the text WITH the markers, so wrapping and page numbers stay right. Pixel fonts box the match instead
// (fine-text.ts drawFindMarks) and keep their layout.
const FIND_OPEN = '▷', FIND_CLOSE = '◁';
const marksKey = (s: TextScreen) => s.findMarks?.length && !s.fine ? s.findMarks.join('\u0000') : '';
function readerLayout(s: TextScreen) {
  if (s.pageText === s.text && s.pages && s.pagesFine === s.fine && (s.pagesMarks ?? '') === marksKey(s)) return s.pages;
  s.pagesFine = s.fine;
  s.pagesMarks = marksKey(s);
  const marked = (text: string) => s.pagesMarks ? markMatches(text, s.findMarks!, FIND_OPEN, FIND_CLOSE) : text;
  const chatScreen = s.reader instanceof ChatReader;
  const redditThread = s.reader instanceof DocReader && s.reader.redditThread;
  const aiScreen = !!s.reader?.coding && isAiHandle(s.reader.coding.handle);
  let paginate: (text: string, startLine?: number, fromEnd?: boolean) => ReaderPage[];
  let tables: TableFit;
  if (s.fine) {
    // Monospace small text wraps by cells, with no native byte limit.
    const { textWidth, rows } = fineLayout(s.fine);
    const measure = fineMeasure(s.fine);
    paginate = (text, startLine, fromEnd) => readerPages(text, measure, textWidth, rows, Infinity, startLine, fromEnd, redditThread);
    tables = pixelTableFit(s.fine);
  } else {
    // Arial can measure fallback glyphs narrower than the native font.
    const measure = nativeMeasure(21);
    paginate = (text, startLine, fromEnd) => {
      // A standalone NO_ROWS is a table placeholder. Embedded paragraph breaks
      // take a screen row just like ROW_BREAK, without changing source line indexes.
      const lines = text.split('\n').map(line => line === NO_ROWS ? line : line.replaceAll(NO_ROWS, ROW_BREAK));
      return readerPages(lines.join('\n'), measure, NATIVE_READER_WRAP_WIDTH, READER_ROWS, undefined, startLine, fromEnd, redditThread);
    };
    tables = nativeTableFit(measure, NATIVE_READER_WRAP_WIDTH);
  }
  // Markdown tables (2026-11-30): one that fits is aligned in a pixel font, as before; one wider than
  // the page is fitted to it, in every module, font and in native text (fine-text.ts
  // fitMarkdownTables). Chat had no table alignment before; the fitting keeps the text's line count,
  // so Chat's voice-note and PDF line indexes still hold.
  // A Coding session's replies are Markdown the glasses cannot style: the emphasis and code markers go, the words stay
  // (text.ts plainMarkdown). AI Chat answers (an AI handle) keep their own handling.
  const plain = (text: string) => s.reader?.coding && !aiScreen ? plainMarkdown(text) : text;
  const transform = (text: string) => redditThread ? marked(text) : fitMarkdownTables(marked(plain(text)), tables);
  if (s.reader instanceof DocReader) {
    // A Reader document (2026-11-30): the whole text, page after page from the top, in the current
    // font (its Markdown tables aligned or fitted, as Email's). It has no turns: a line starting
    // '/ ' is the document's own, not a user turn, and '> ' is a quote, not "the latest response".
    // shownText keeps the text the pages were cut from, for the position <-> page mapping.
    const shown = transform(s.text);
    s.shownText = shown;
    s.pages = paginate(shown).map(page => ({ ...page, userTurns: page.userTurns.map(() => 0) }));
    s.responsePage = undefined;
  } else if (s.openingOffset !== undefined && chatScreen) {
    // Chat opens at the newest message (Eugene, 2026-11-28: "the chat defaults to showing just
    // one message on the last page"; the page before it could hold one more, the rest full). Pages fill
    // from the newest row back, so the last page is full and the short page is the oldest one. A newest
    // message that fits on one page is whole on that last page; only a longer one starts a fresh page,
    // so it reads from its first line, with the earlier messages filling back from it.
    const start = s.openingOffset;
    const startLine = start ? s.text.slice(0, start).split('\n').length - 1 : 0;
    const newest = paginate(transform(s.text.slice(start)), startLine);
    if (!start || newest.length <= 1) {
      s.pages = paginate(transform(s.text), 0, true);
      s.responsePage = s.pages.length - 1;
    } else {
      const before = paginate(transform(s.text.slice(0, start - 1)), 0, true);
      s.pages = [...before, ...newest];
      s.responsePage = before.length;
    }
  } else if (s.openingOffset !== undefined) {
    // Email's newest message and AI Chat's latest answer start a new page, even when short.
    const start = s.openingOffset;
    const before = start ? paginate(transform(s.text.slice(0, start - 2))) : [];
    const startLine = aiScreen ? s.text.slice(0, start).split('\n').length - 1 : 0;
    s.pages = [...before, ...paginate(transform(s.text.slice(start)), startLine)];
    s.responsePage = before.length;
  } else {
    // Coding replies start a page even when short. Look for the boundary in the conversation,
    // where an Ask dialog's cursor marker can't be mistaken for an assistant turn.
    const start = aiScreen ? -1 : latestResponseStart(s.conversationText ?? s.text);
    if (start < 0) {
      s.pages = paginate(transform(s.text));
      s.responsePage = undefined;
    } else {
      const before = start > 0 ? paginate(transform(s.text.slice(0, start - 1))) : [];
      const startLine = s.text.slice(0, start).split('\n').length - 1;
      s.pages = [...before, ...paginate(transform(s.text.slice(start)), startLine)];
      s.responsePage = before.length;
    }
  }
  s.pageText = s.text;
  return s.pages;
}

function bodyText(s: TextScreen) {
  if (!s.reader) {
    const sections = textSections(s.text);
    s.offset = Math.max(0, Math.min(s.offset ?? (s.tail ? sections.length - 1 : 0), sections.length - 1));
    return sections[s.offset];
  }
  const sections = readerLayout(s);
  // A Reader document opens on the page holding its saved character (once).
  if (s.openAtPosition !== undefined) {
    s.offset = pageForPosition(s.text, s.shownText ?? s.text, sections, s.openAtPosition);
    s.openAtPosition = undefined;
  }
  // Opening a session or following a new reply can select its first page.
  const tail = s.openAtResponse && s.responsePage !== undefined ? s.responsePage : sections.length - 1;
  s.openAtResponse = false;
  s.offset = Math.max(0, Math.min(s.offset ?? (s.tail ? tail : 0), sections.length - 1));
  return sections[s.offset].text;
}

function redditContinuation(s: TextScreen): string | undefined {
  return s.reader instanceof DocReader && s.reader.redditThread ? readerLayout(s)[s.offset ?? 0]?.continuation : undefined;
}

async function writeNativeReader(s: TextScreen) {
  const owner = current;
  const content = bodyText(s);
  const continuation = redditContinuation(s);
  const label = continuation || ' ';
  const mounted = glassesState.items.find(item => item.kind === 'text' && item.name === REDDIT_CONTINUATION.containerName);
  if (s.reader instanceof DocReader && s.reader.redditThread && (mounted?.kind !== 'text' || mounted.content !== label) &&
      !await upgradeText(new TextContainerUpgrade({ containerID: REDDIT_CONTINUATION.containerID,
        containerName: REDDIT_CONTINUATION.containerName, content: label }))) return false;
  if (current !== owner) return true;
  return upgradeText(new TextContainerUpgrade({ containerID: BODY.containerID, containerName: BODY.containerName,
    content: continuation ? `\n${content}` : content }));
}

// Full-screen voice page: nine scrollable transcript rows, a divider and one
// instruction row. Live captions show their latest words; review shows the start.
function voiceBodyText(s: TextScreen) {
  return (s.voiceTail ? tailBytes(s.text, 900) : clipBytes(s.text, 900)) || ' ';
}
function voicePage(s: TextScreen, content: string) {
  return { containerTotalNum: 4, textObject: [
    new TextContainerProperty({ ...VOICE_BODY, content, paddingLength: 0, isEventCapture: 1, zOrderIndex: 1 }),
    new TextContainerProperty({ ...VOICE_HINT, content: s.voiceHint || ' ', paddingLength: 0, isEventCapture: 0, zOrderIndex: 3 }),
    new TextContainerProperty({ ...VOICE_FRAME, content: ' ', borderWidth: 1, borderColor: INK_MAX, borderRadius: 0, isEventCapture: 0, zOrderIndex: 0 }),
    new TextContainerProperty({ ...VOICE_DIVIDER, content: ' ', borderWidth: 1, borderColor: INK_MAX, isEventCapture: 0, zOrderIndex: 2 }),
  ] };
}

// The reader keeps its head container (stable IDs/layers) but leaves it blank.
function screenTitle(s: Screen) { return s.kind === 'text' && s.reader ? ' ' : s.title; }

// Left part of the status row: '/Waiting Opus5.5'. A working label starts with
// its spinner glyph, drawn as a separate 20px image, so four spaces replace it.
// The model comes first so it never moves while the working words rotate:
// 'Opus5.5 /Waiting', 'Opus5.5 [spinner] Thinking...'. The Braille spinner is a
// 20px image placed after the model name, so four spaces stand in for it.
function statusLeft(label: string, model?: string) {
  const prefix = model ? `${model} ` : '';
  return label[0] !== '/' && label.length > 2 ? `${prefix}    ${label.slice(2)}` : prefix + label;
}
function clipToWidth(text: string, maxWidth: number, measure: (value: string) => number, mark = '…'): string {
  if (measure(text) <= maxWidth) return text;
  if (measure(mark) > maxWidth) return '';
  const chars = Array.from(text.trimEnd());
  while (chars.length && measure(chars.join('') + mark) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + mark;
}

// The left status of a Coding page where the Jarvis standby slot leaves little room (ui-guards, 2026-12-18): shorter
// forms in order of what matters least, and an ellipsis only when nothing fits. First the animated dots go
// ('Processing...' -> 'Processing'), then the second word ('Burning Tokens' -> 'Burning'), then the model name; the
// spinner and the state word always stay whole. `cost` is the width of a form with a model in the caller's unit (px
// or cells). Returns the form and the model to show (undefined: none).
function fitStatusLeft(label: string, model: string | undefined, room: number, cost: (label: string, model?: string) => number): { label: string; model?: string } {
  const stem = label.replace(/\.+$/, '');
  // A working label is '<spinner> <words>': keep the spinner and the first word.
  const first = stem.split(' ').slice(0, 2).join(' ');
  for (const m of model ? [model, undefined] : [undefined]) {
    for (const form of [label, stem, first]) if (cost(form, m) <= room) return { label: form, model: m };
  }
  return { label: first };
}

function pageVoiceIds(s: TextScreen, pageIndex = s.offset ?? 0): string[] {
  const page = readerLayout(s)[pageIndex];
  return page ? (s.voiceLines ?? []).filter(({ line }) => line >= page.firstLine && line <= page.lastLine).map(({ id }) => id) : [];
}

function pageLinks(s: TextScreen, pageIndex = s.offset ?? 0): ReaderLink[] {
  if (!modules.includes('reader')) return [];
  const page = readerLayout(s)[pageIndex];
  const all = s.reader?.links?.() ?? [];
  return page ? all.filter(item => item.line >= page.firstLine && item.line <= page.lastLine) : [];
}

function pageTranslatableIds(s: TextScreen, pageIndex = s.offset ?? 0): string[] {
  if (!(s.reader instanceof ChatReader) || !onDemandTranslateTarget()) return [];
  const page = readerLayout(s)[pageIndex];
  const ids = new Set<string>();
  if (page) {
    for (const span of s.messageLines ?? []) {
      if (span.foreign && span.endLine >= page.firstLine && span.startLine <= page.lastLine) ids.add(span.id);
    }
  }
  for (const id of s.reader.carriedForeignIds()) ids.add(id);
  return [...ids];
}

// Available tap actions on the visible Chat page in Eugene's fixed order (2026-12-11):
// Image, Transcribe, Translate, Link.
function chatPageActions(s: TextScreen, pageIndex = s.offset ?? 0): ChatPageAction[] {
  if (!(s.reader instanceof ChatReader)) return [];
  const actions: ChatPageAction[] = [];
  if (pageImage(s, pageIndex) !== undefined) actions.push('image');
  if ((chatFeatures.transcribe || cheslyChatActive()) && pageVoiceIds(s, pageIndex).length) actions.push('transcribe');
  if (!cheslyChatActive() && pageTranslatableIds(s, pageIndex).length) actions.push('translate');
  if (pageLinks(s, pageIndex).length) actions.push('link');
  return actions;
}

function formatChatFailure(reason: string, room: number, measure: (value: string) => number): string {
  const retry = tr('chatTapRetry');
  const suffix = ` ${retry}`;
  if (measure(reason + suffix) <= room) return reason + suffix;
  const leftRoom = room - measure(suffix);
  if (leftRoom >= measure('…')) return `${clipToWidth(reason, leftRoom, measure)}${suffix}`;
  return clipToWidth(retry, room, measure);
}

function chatStatusMetrics(s: TextScreen, pageIndex = s.offset ?? 0): { room: number; measure: (value: string) => number; where: string } {
  const pages = readerLayout(s);
  const where = s.refreshing ? tr('refreshing') : tr('pageCounter', pageIndex + 1, pages.length);
  if (s.fine) {
    const font = s.fine;
    const measure = (value: string) => fineCells(value, font);
    let room = Math.max(0, fineLayout(font).columns - measure(where) - measure(' '));
    if (wakeHomeOn()) room = Math.min(room, pixelTextWakeSlot(font).leftMaxCells);
    return { room, measure, where };
  }
  let room = Math.max(0, VOICE.width - glassWidth(where) - 16);
  if (wakeHomeOn()) room = Math.min(room, wakeNativeStatusLeftMax());
  return { room, measure: glassWidth, where };
}

// Left status text for a Chat reader page (Eugene's 2026-12-11 design):
// working progress -> failure + '[Tap to retry]' -> transient notice -> single action hint
// ('[Tap for image]' / '[Tap to transcribe]' / '[Tap to translate]' / '[Tap for link]') ->
// multi-action bar ('Image Transcribe', or '[Image] Transcribe' while choosing). Empty when
// there is nothing to do so the right side keeps '[Tap&Hold for Input]'.
function chatStatusForPage(s: TextScreen, pageIndex = s.offset ?? 0, metrics = chatStatusMetrics(s, pageIndex)): string {
  if (!(s.reader instanceof ChatReader)) return '';
  const { room, measure } = metrics;
  const working = s.reader.workingStatus();
  if (working) return clipToWidth(working, room, measure);
  const failure = s.reader.failureState();
  if (failure) return formatChatFailure(failure.text, room, measure);
  const active = s.reader.activeStatus();
  if (active) return clipToWidth(active, room, measure);
  const actions = chatPageActions(s, pageIndex);
  if (!actions.length) return '';
  if (actions.length === 1) return clipToWidth(chatTapHint(actions[0]), room, measure);
  const selected = s.chatChoice !== undefined ? Math.max(0, Math.min(s.chatChoice, actions.length - 1)) : undefined;
  return clipToWidth(chatActionBarText(actions, selected), room, measure);
}

const wakeNativeStatusLeftMax = () => WAKE_HOME_TEXT_SLOT_NATIVE.x - VOICE.xPosition - 8;
const wakeNativeStatusRightMax = () => (VOICE.xPosition + VOICE.width) - (WAKE_HOME_TEXT_SLOT_NATIVE.x + WAKE_HOME_TEXT_SLOT_NATIVE.width) - 8;
const clipNativeStatusLeft = (text: string) => (wakeHomeOn() && text.trim() ? clipToWidth(text, wakeNativeStatusLeftMax(), glassWidth) : text);

function readerStatusLeft(s: TextScreen, label?: string) {
  if (voiceOffNotice?.screen === s && voiceOffNotice.full) return clipNativeStatusLeft(voiceOffNotice.note);
  if (s.reader?.coding) {
    const text = label ?? s.activityLabel!;
    if (!wakeHomeOn()) return statusLeft(text, s.model);
    const fit = fitStatusLeft(text, s.model, wakeNativeStatusLeftMax(), (form, m) => glassWidth(statusLeft(form, m)));
    return clipNativeStatusLeft(statusLeft(fit.label, fit.model));
  }
  if (s.reader instanceof ChatReader) {
    if (voiceOffNotice?.screen === s) return clipNativeStatusLeft(voiceOffNotice.note);
    if (label !== undefined && label.trim()) return clipNativeStatusLeft(label);
    bodyText(s);
    const raw = chatStatusForPage(s, s.offset ?? 0);
    return raw ? clipNativeStatusLeft(raw) : ' ';
  }
  return clipNativeStatusLeft(label ?? s.activityLabel!);
}
// A note in the status row (Find, Sent, Starred): two blank cells first, because a Coding reader
// draws the first character as its activity icon and drops two characters (G2 1.0.82: "nd" for "Find").
const statusNote = (text: string) => `  ${text}`;
const statusIconX = (model?: string) => Math.round(VOICE.xPosition + (model ? glassWidth(`${model} `) : 0));

// Right part: '[Tap&hold] Pg77/78', right-aligned in its own layer on the same
// row. Reserve the widest left text this state can show (working words rotate)
// and shrink the hint so the two parts never collide.
function readerHint(s: TextScreen, seconds: number | null | undefined, compactForWake = false) {
  bodyText(s);
  const wakeRightRoom = wakeHomeOn() && !compactForWake ? Math.min(HINT.width - 6, wakeNativeStatusRightMax()) : HINT.width - 6;
  const document = documentLocation(s, s.offset!, text => glassWidth(text) <= wakeRightRoom);
  if (document) return nativeRight(document, HINT.width);
  const page = s.refreshing ? tr('refreshing') : tr('pageCounter', s.offset! + 1, s.pages!.length);
  if (compactForWake) return nativeRight(page, HINT.width);
  if (voiceOffNotice?.screen === s) return voiceOffNotice.full ? ' ' : nativeRight(page, HINT.width);
  if (s.reader instanceof ChatReader) {
    if (chatStatusForPage(s, s.offset ?? 0)) return nativeRight(page, HINT.width);
    return nativeRight(s.reader.hold ? statusRight(null, false, page, text => glassWidth(text) <= wakeRightRoom) : page, HINT.width);
  }
  if (!s.reader?.coding) return nativeRight(s.reader?.hold
    ? statusRight(null, false, page, text => glassWidth(text) <= wakeRightRoom) : page, HINT.width);
  const sources = s.aiDraftSaved ? tr('aiDraftSaved') : !s.refreshing ? aiContextLabel(s.aiSources) : '';
  const rightStatus = (room: number) => {
    const fits = (text: string) => glassWidth(text) <= room;
    const readOnly = !!s.reader!.coding!.readOnly;
    if (sources) {
      const withSources = statusRight(seconds, !!s.choiceMenu, `${sources} · ${page}`, fits, readOnly);
      if (fits(withSources)) return withSources;
      if (s.aiDraftSaved && fits(sources)) return sources;
    }
    return statusRight(seconds, !!s.choiceMenu, page, fits, readOnly);
  };
  if (wakeHomeOn()) {
    // Fixed bottom-middle Jarvis home: right hint fits strictly to the right of WAKE_HOME_TEXT_SLOT_NATIVE,
    // independent of left status length (left status clips before the slot).
    return nativeRight(rightStatus(wakeRightRoom), HINT.width);
  }
  const left = s.activityState === 'working'
    ? Math.max(...(isAiHandle(s.reader.coding.handle) ? [tr('aiThinking')] : workingLabels())
      .map(word => glassWidth(statusLeft(`. ${word}...`, s.model))))
    : glassWidth(statusLeft(s.activityLabel || readerStatus('unknown'), s.model));
  const room = Math.min(VOICE.width - 6 - left - 10, HINT.width - 6);
  return nativeRight(rightStatus(room), HINT.width);
}

function flipReader(s: TextScreen, delta: number, refreshAtEnd = true, remount?: () => Promise<void>, rawPosition?: number): boolean | Promise<boolean> {
  const pages = readerLayout(s);
  const from = s.pageTarget ?? s.offset ?? 0;
  const target = Math.max(0, Math.min(pages.length - 1, from + delta));
  const remember = () => {
    if (rawPosition !== undefined && s.reader instanceof DocReader) s.reader.turned(rawPosition);
    else savePlace(s);
  };
  // Swiping down past the last page resumes live updates and fetches now.
  if (target === from) {
    if (rawPosition !== undefined) { remember(); return inputHint(true).then(() => true); }
    if (refreshAtEnd && delta > 0 && !s.pageWriting && (s.reader?.coding || s.reader?.refreshOnEnd)) void refreshReader(s);
    // The glasses and keyboard can also pause live output while already on the first page.
    if (refreshAtEnd && delta < 0) s.reading = true;
    return false;
  }
  if (s.reader instanceof ChatReader) {
    s.reader.clearNotice();
    s.reader.clearCarriedTranscribed();
    s.chatChoice = undefined;
    s.fineLabel = undefined;
  }
  s.reading = true; // Freeze this snapshot and its page count while browsing.
  if (remount) {
    s.offset = target;
    if (target === pages.length - 1 && s.responsePage !== undefined && s.reader?.coding) s.reading = false;
    remember();
    return remount().then(() => true);
  }
  s.pageTarget = target;
  if (s.pageWriting) return true;
  s.pageWriting = true;
  const write = readerWrites.then(async () => {
    while (current === s && s.pageTarget !== s.offset) {
      const target = s.pageTarget = Math.min(s.pageTarget!, readerLayout(s).length - 1);
      if (target === s.offset) break;
      const next = { ...s, offset: target };
      if (s.fine) { if (!await paintFine(s, target)) return; }
      else if (!await writeNativeReader(next)) throw new Error(tr('pageRejected'));
      if (current !== s) return;
      s.offset = target;
      // Returning to the live end of a Coding or AI Chat conversation can receive the next reply.
      // A raw terminal snapshot still needs the explicit swipe past the end to refresh.
      if (s.pageTarget === target && target === pages.length - 1 && s.responsePage !== undefined &&
        s.reader?.coding) s.reading = false;
      remember();
      await inputHint(true);
      if (current !== s) return;
    }
  });
  readerWrites = write.catch(e => diag((e as Error).message)).finally(() => { s.pageWriting = false; s.pageTarget = undefined; });
  return true;
}

// Unfreeze a browsed snapshot, show Refreshing… in the counter row, run one poll
// immediately, then restore the counter. Polling continues live afterwards.
async function refreshReader(s: TextScreen) {
  if (s.refreshing || current !== s) return;
  s.refreshing = true;
  s.reading = false;
  s.tail = true;
  try {
    await inputHint();
    if (current !== s) return;
    if (s.reader?.coding) await startReaderUpdates(s)?.();
    else if (s.reader?.refreshOnEnd) {
      if (s.reader instanceof ChatReader) {
        s.reader.clearNotice();
        s.reader.clearCarriedTranscribed();
        s.chatChoice = undefined;
        s.fineLabel = undefined;
      }
      const loaded = await s.reader.load();
      if (current === s) {
        if (loaded.text !== s.text || s.reader instanceof ChatReader) await updateText(s.title, loaded.text, loaded.openingOffset);
        if (s.reader instanceof ChatReader) void translateChat(s, s.reader);
      }
    }
  } catch (e) { diag((e as Error).message); }
  finally {
    s.refreshing = false;
    if (current === s) await inputHint().catch(e => diag((e as Error).message));
  }
}

function activityLabel(state: string) {
  return readerStatus(state);
}

let voiceOffNotice: { screen: TextScreen; note: string; full: boolean; timer: ReturnType<typeof setTimeout> } | undefined;

// Reader status (left part of the status row). Writes are serialized with the
// hint so the two layers of the row never interleave.
function writePanel(activity: string, active: () => boolean = () => true) {
  const owner = current;
  const write = panelWrites.then(async () => {
    if (!active() || owner?.kind !== 'text' || !owner.reader) return false;
    if (owner.fine) { owner.fineLabel = activity; requestFineStatus(owner); return true; }
    const label = voiceOffNotice?.screen === owner ? statusNote(voiceOffNotice.note) : activity;
    let visible = readerStatusLeft(owner, label);
    if (owner.reader.coding) {
      try {
        await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: STATUS_ICON.containerID, containerName: STATUS_ICON.containerName,
          imageData: glassPixels(statusPixels(label[0] !== '/' ? label[0] : '')) }));
      } catch (e) {
        // A missing image renderer must not prevent the status text.
        diag((e as Error).message);
        if (!(voiceOffNotice?.screen === owner && voiceOffNotice.full)) visible = clipNativeStatusLeft(owner.model ? `${owner.model} ${label}` : label);
      }
    }
    if (!active()) return false;
    // While an active Jarvis caption owns the full status bar, save the latest VOICE text for restore without overwriting the caption.
    if (wakeCaption?.page === glassesState.items) {
      const voiceEdit = wakeCaption.edits.find(e => e.name === VOICE.containerName);
      if (voiceEdit) { voiceEdit.before = visible || ' '; return true; }
    }
    return upgradeText(new TextContainerUpgrade({ containerID: VOICE.containerID, containerName: VOICE.containerName, content: visible || ' ' }));
  });
  panelWrites = write.then(() => {}, () => {});
  return write;
}

function showVoiceOff(screen: TextScreen, note = tr('voiceOffOnPc'), full = false) {
  const refresh = async () => {
    if (current !== screen) return;
    try {
      await writePanel(screen.activityLabel ?? ' ', () => current === screen);
      if (!screen.fine && current === screen) await inputHint();
    } catch (e) { diag((e as Error).message); }
  };
  clearTimeout(voiceOffNotice?.timer);
  voiceOffNotice = { screen, note, full, timer: setTimeout(() => {
    voiceOffNotice = undefined;
    void refresh();
  }, 4000) };
  void refresh();
}

async function inputHint(syncVoice = false) {
  const owner = current;
  if (owner?.kind !== 'text' || !owner.reader) return;
  if (owner.fine) { requestFineStatus(owner); return; }
  const write = panelWrites.then(async () => {
    if (current !== owner) return;
    if (syncVoice && owner.reader instanceof ChatReader) {
      const left = readerStatusLeft(owner);
      owner.activityLabel = left;
      const voiceEdit = wakeCaption?.page === glassesState.items ? wakeCaption.edits.find(e => e.name === VOICE.containerName) : undefined;
      if (voiceEdit) voiceEdit.before = left;
      else await upgradeText(new TextContainerUpgrade({ containerID: VOICE.containerID, containerName: VOICE.containerName, content: left }));
      if (current !== owner) return;
    }
    const nextHint = readerHint(owner, owner.reportedSeconds);
    const hintEdit = wakeCaption?.page === glassesState.items ? wakeCaption.edits.find(e => e.name === HINT.containerName) : undefined;
    if (hintEdit) {
      hintEdit.before = nextHint;
      const compact = readerHint(owner, owner.reportedSeconds, true);
      if (compact !== hintEdit.painted && await upgradeText(new TextContainerUpgrade({ containerID: HINT.containerID, containerName: HINT.containerName, content: compact }))) {
        hintEdit.painted = compact;
      }
      return;
    }
    await upgradeText(new TextContainerUpgrade({ containerID: HINT.containerID, containerName: HINT.containerName,
      content: nextHint }));
  });
  panelWrites = write.then(() => {}, () => {});
  await write;
}

async function ensureBootstrap(): Promise<void> {
  if (started) {
    if (bootstrapPromise) await bootstrapPromise;
    return;
  }
  // Bootstrap with the small, hardware-proven native text shape. The richer
  // menu is a later rebuild, so rejection cannot consume startup itself.
  started = true;
  const run = (async () => {
    const bootstrap = { containerTotalNum: 2, textObject: [
      new TextContainerProperty({ ...HEAD, content: sessionHeading(), isEventCapture: 0 }),
      new TextContainerProperty({ ...BODY, content: tr('connectingOrca'), isEventCapture: 1 }),
    ] };
    const payload = new CreateStartUpPageContainer({ ...bootstrap, textObject: glassText(bootstrap.textObject) });
    const foregroundRevision = wakeForegroundRevision;
    const result = await glassesTransport.createStartUpPageContainer(payload);
    if (result === 0) confirmWakeForeground('page startup', foregroundRevision);
    else {
      logPageRejection(`startup (bootstrap, result ${result}, needed for the glasses microphone)`, payload.toJson());
      if (!await rebuildPage(bootstrap, 'bootstrap')) {
        started = false;
        throw new Error(`${sessionHeading()}: native startup failed (${result}); bootstrap recovery rejected.`);
      }
    }
  })();
  bootstrapPromise = run;
  try {
    await run;
  } catch (e) {
    started = false;
    bootstrapPromise = null;
    throw e;
  }
}

function stopBootAnimation(reason: string) {
  bootRunner?.stop(reason);
  bootRunner = null;
  bootPhoneEvents = undefined;
}

function startBootAnimation(report: (summary: string) => void) {
  let bootPageItems: MirrorState['items'] | null = null;
  const phoneEvents = new Set<string>([document.visibilityState]);
  bootPhoneEvents = phoneEvents;
  const runner = createBootJarvisRunner({
    ensureBootstrap,
    async mountBootPage() {
      if (runner.isCancelled() || current !== null) return false;
      const bootPage = {
        containerTotalNum: 3,
        textObject: [
          new TextContainerProperty({ ...BOOT_HEAD, content: tr('startingHudDesk'), isEventCapture: 0, paddingLength: 0, zOrderIndex: 1 }),
          new TextContainerProperty({ ...BOOT_BODY, content: tr('connConnecting'), isEventCapture: 1, paddingLength: 0, zOrderIndex: 2 }),
        ],
        imageObject: [
          new ImageContainerProperty({ ...BOOT_IMAGE, zOrderIndex: 0 }),
        ],
      };
      const accepted = await rebuildPage(bootPage, 'boot', () => !runner.isCancelled() && current === null);
      if (!accepted || runner.isCancelled() || current !== null) return false;
      bootPageItems = glassesState.items;
      return true;
    },
    isBootPageMounted: () => bootPageItems !== null && glassesState.items === bootPageItems && current === null,
    renderFrame: frame => renderBootJarvisFrame(frame, { inkLevel, night: hudHome.isNight() }),
    async sendFrame(pixels) {
      const mounted = bootPageItems;
      if (!mounted || glassesState.items !== mounted || runner.isCancelled() || current !== null) return;
      return glassesTransport.updateImageRawData(
        new ImageRawDataUpdate({ containerID: BOOT_IMAGE.containerID, containerName: BOOT_IMAGE.containerName, imageData: pixels }),
        mounted,
      );
    },
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: id => clearTimeout(id as ReturnType<typeof setTimeout>),
    onStop: summary => report(`${summary} phone=${[...phoneEvents].join(',')}`),
  });
  bootRunner = runner;
  runner.start();
}

async function show(s: Screen, reloadText = false, repaint = false) {
  const opening = bootRunner;
  if (opening) {
    const revision = connectionRevision;
    await opening.handoff();
    if (revision !== connectionRevision || wakeGlassesForeground === 'exited') return;
    if (bootRunner === opening) stopBootAnimation('first-screen');
  }
  stopG2SpeedTest();
  stopHeadMotionTest();
  if (wakeChoice && wakeChoice.picker === current && s !== current) {
    clearWakeChoice(wakeChoice);
    wakeWord.interrupt();
  }
  if (wakePrompt && !wakePrompt.dispatching && current === wakePrompt.owner) {
    if (s === current) return; // Leave the mounted overlay intact during background repaints.
    wakePrompt = undefined;
    wakeWord.interrupt();
  }
  // The module strip lives only while its page stays on screen: a list shown again after another page (back from an
  // opened item, a phone pick) starts with row 0 as usual. A repaint of the page on screen keeps it.
  if (s.kind === 'list' && current !== s) {
    s.strip = undefined;
    s.readerTabChoice = undefined;
    s.chatSearchChoice = undefined;
  }
  // The HUD home reads and redraws only while it is on the glasses.
  if (!(s.kind === 'text' && s.hud)) {
    cancelHudJarvisAnimations();
    hudHome.stop();
  }
  // Find in a list (2026-12-02) ends when anything but its module's list is shown (an opened item, another
  // module, a menu); its query stays for F3.
  if (listFinding && !(s.kind === 'list' && s.module === listFinding.module && !s.pickHead)) {
    clearTimeout(listFinding.timer);
    if (listFinding.query.trim()) lastFind = listFinding.query.trim();
    listFinding = null;
  }
  // A repaint keeps the Usage page's existing clock callback, which is bound to this screen.
  if (!(repaint && current === s && s.kind === 'text' && s.usagePage)) stopPoll();
  clearInterval(statusAnimation);
  clearInterval(menuAnimation);
  clearInterval(menuPoll);
  if (s.kind === 'text' && s.reader) s.activityLabel = s.reader.statusText?.() ?? s.activityLabel ?? readerStatus('unknown');
  if (s.kind === 'text' && s.reader && !s.voice) {
    if (s.reader instanceof ChatReader) {
      s.chatChoice = undefined;
      Object.assign(s, s.reader.content());
    }
    s.fine = readerText === 'native' ? undefined : readerText;
    s.tiles = undefined; // A rebuild clears every image container.
    s.menuActions = readerMenu(s);
  }
  // A list in the menu font is the reader's tile page: one blank swipe container and four tiles.
  if (s.kind === 'list') {
    s.fine = listText !== 'native' && !s.nativeOnly && pixelListScreen(s) ? listText : undefined;
    // Firmware list items have no text colour field. At reduced ink the app draws those choices itself.
    // The SDK's native list cursor cannot be positioned on rebuild after waking.
    if (plainList(s)) s.compat = inkLevel < INK_MAX || wakeHomeOn() || screenTimeout.enabled();
    snapListCursor(s);
  }
  const previous = current;
  current = s;
  if (s.kind === 'text' && (repaint || (previous !== s && s.tickerView))) s.tiles = undefined;
  if (s.kind === 'text' && s.hud) {
    cancelHudJarvisAnimations();
    s.hudPage = undefined;
    s.tiles = undefined;
    s.singleTileJarvisOpen = false;
    s.singleTileJarvisState = undefined;
    s.jarvisBaseTile2 = undefined;
    s.prismJarvisBase3 = undefined;
    s.prismJarvisCaption2 = undefined;
    s.twinJarvisOpen = false;
    s.twinJarvisState = undefined;
    s.twinJarvisBeat = 0;
    s.twinWakeNumbered = false;
  }
  syncHeadMotionHud(false);
  const mountingHudStyle = s.kind === 'text' && s.hud ? hudHome.style().id : undefined;
  // A module list on the glasses is the page the phone's Sessions, Mail or Chats card shows.
  if (s.kind === 'list' && s.module) { lastLists[s.module] = s; phone?.renderLists(); }
  // These views own their page index. bodyText clamps an ordinary text screen's offset to its text sections.
  const ownPages = s.kind === 'text' && (s.tickerView || s.hud || (s.sharePage && s.fine));
  const body = s.kind === 'text' && !ownPages ? (s.voice ? voiceBodyText(s) : bodyText(s)) : '';
  const fine = s.kind === 'text' && !!s.fine && (!!s.reader || !!s.comparison || !!s.imageView || !!s.keysPage || !!s.usagePage || !!s.sharePage || !!s.tickerView || !!s.hud);
  const redditNative = s.kind === 'text' && !fine && !s.voice && s.reader instanceof DocReader && s.reader.redditThread;
  const continuation = redditNative ? redditContinuation(s) : undefined;
  const content = continuation ? `\n${body}` : body;
  const uploadText = !fine && (reloadText || (s.kind === 'text' && !!s.reader && s.text.length > 900) || new TextEncoder().encode(content).length > 999);
  // A swipe animates the native event container, even when its text fits.
  // Reuse the reader's blank head for input so the text body stays anchored.
  const nativeReader = s.kind === 'text' && !!s.reader && !fine && !s.voice;
  const head = new TextContainerProperty({ ...(redditNative ? REDDIT_CONTINUATION : HEAD),
    ...(nativeReader ? { height: 288, paddingLength: 0, zOrderIndex: 1 } : {}),
    ...(redditNative && { xPosition: 8, yPosition: READER_TOP, width: 560, height: 288 - READER_TOP }),
    content: continuation || clipBytes(screenTitle(s), TEXT_BYTES), isEventCapture: nativeReader ? 1 : 0 });
  // Firmware retains Display off, Brightness and Close alongside these actions.
  // menuFallback: set when the glasses refused this screen's menu (see below); later redraws of the screen keep it.
  if (s.menuActions) s.menuActions = withKeysMenu(s, s.menuActions);
  const shortName = (label: string) => clipBytes(label, 20).replace(/[^ -~]/g, '.');
  const menu = s.menuActions && !(s.kind === 'text' && s.menuFallback === 'none') ? { menuObject: new MenuContainerProperty({
    menuItems: s.menuActions!.map(action => new MenuItemProperty({ itemID: action.id,
      itemName: s.kind === 'text' && s.menuFallback === 'short' ? shortName(action.label) : action.label })),
  }) } : {};
  let page =
    s.kind === 'list'
      ? {
          containerTotalNum: alignedList(s) ? 6 : 2,
          ...menu,
          textObject: alignedList(s) ? [
            new TextContainerProperty({ ...HEAD, ...MENU_HEAD, content: nativeListHead(s), isEventCapture: 0, paddingLength: 0, zOrderIndex: 1 }),
            new TextContainerProperty({ ...MENU_COUNT, content: nativeRight(rightLabel(s), MENU_COUNT.width), isEventCapture: 0, paddingLength: 0, zOrderIndex: 2 }),
            new TextContainerProperty({ containerID: 5, containerName: 'menu-input', xPosition: 0, yPosition: 0, width: 576, height: 288, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 }),
            new TextContainerProperty({ ...MENU_CURSOR, content: menuCursorText(s.columns!, s.selected || 0), isEventCapture: 0, paddingLength: 0, zOrderIndex: 3 }),
            new TextContainerProperty({ ...MENU_LEFT, content: s.paintedStatus = menuNativeText(shownColumns(s)), isEventCapture: 0, paddingLength: 0, zOrderIndex: 4 }),
            new TextContainerProperty({ containerID: 6, containerName: 'menu-right', ...MENU_RIGHT, yPosition: 28, height: 260, content: s.columns!.map(r => nativeRight(r.right, MENU_RIGHT.width)).join('\n'), isEventCapture: 0, paddingLength: 0, zOrderIndex: 5 }),
          ] : [head],
          ...(alignedList(s) ? {} : { listObject: [
            new ListContainerProperty({
              ...BODY,
              isEventCapture: 1,
              itemContainer: new ListItemContainerProperty({
                itemCount: Math.min(s.items.length, LIST_MAX),
                itemName: s.items.slice(0, LIST_MAX).map((t) => clipBytes(t, LIST_ITEM_BYTES)),
              }),
            }),
          ] }),
        }
      : {
          containerTotalNum: s.reader ? 7 : 2,
          ...menu,
          textObject: [head, new TextContainerProperty({ ...BODY, ...(s.reader ? { xPosition: 8, yPosition: READER_TOP, width: 560, paddingLength: 0, zOrderIndex: 2, height: READER_HEIGHT } : {}), content: uploadText ? '' : content, isEventCapture: nativeReader ? 0 : 1 }),
            ...(s.reader ? [
              new TextContainerProperty({ ...HINT, content: readerHint(s, s.reportedSeconds), isEventCapture: 0, paddingLength: 0, zOrderIndex: 6 }),
              new TextContainerProperty({ ...VOICE, content: readerStatusLeft(s), isEventCapture: 0, paddingLength: 0, zOrderIndex: 5 }),
              new TextContainerProperty({ ...FRAME, content: ' ', borderWidth: 1, borderColor: INK_MAX, borderRadius: 0, isEventCapture: 0, zOrderIndex: 0 }),
              new TextContainerProperty({ ...DIVIDER, content: ' ', borderWidth: 1, borderColor: INK_MAX, isEventCapture: 0, zOrderIndex: 3 }),
            ] : [])],
          ...(s.reader ? { imageObject: [new ImageContainerProperty({ ...STATUS_ICON, xPosition: statusIconX(s.model), zOrderIndex: 4 })] } : {}),
        };
  const fineList = s.kind === 'list' && !!s.fine;
  if (s.kind === 'text' && s.hud && isTwoBandHud(s)) {
    const twinLayout = hudBands().layout(hudHome.bandOrder());
    s.twinBandOrder = twinLayout.order;
    page = {
      containerTotalNum: 3,
      ...menu,
      textObject: [new TextContainerProperty({ ...FINE_CAPTURE, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 })],
      imageObject: [
        new ImageContainerProperty({ ...twinLayout.slow, zOrderIndex: 1 }),
        new ImageContainerProperty({ ...twinLayout.fast, zOrderIndex: 2 }),
      ],
    } as unknown as typeof page;
  } else if (s.kind === 'text' && s.hud && isCustomTileHud()) {
    const tileDefs = hudTileDefs();
    page = {
      containerTotalNum: 1 + tileDefs.length,
      ...menu,
      textObject: [new TextContainerProperty({ ...FINE_CAPTURE, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 })],
      imageObject: tileDefs.map((tile, i) => new ImageContainerProperty({ ...tile, zOrderIndex: i + 1 })),
    } as unknown as typeof page;
  } else if (fine || fineList) page = { containerTotalNum: s.kind === 'text' && (s.comparison === 'fonts' || s.tickerView) ? 6 : 5, ...menu,
    textObject: [new TextContainerProperty({ ...FINE_CAPTURE, content: ' ', isEventCapture: 1, paddingLength: 0, zOrderIndex: 0 }),
      // Compare fonts: Native text in its own container above the tiles. Not the swipe-capturing
      // container: the glasses scroll that one's text on every swipe (G2, 1.0.81).
      ...(s.kind === 'text' && s.comparison === 'fonts' ? [new TextContainerProperty({ ...FINE_NATIVE_ROW, content: nativeCompareRow(s),
        isEventCapture: 0, paddingLength: 0, zOrderIndex: 5 })] : [])],
    imageObject: FINE_TILE_IDS.map((tile, i) => new ImageContainerProperty({ ...tile, zOrderIndex: i + 1 })),
  } as unknown as typeof page;
  if (s.kind === 'text' && s.tickerView) page.textObject!.push(new TextContainerProperty({ ...MARKET_DRAW_STATUS,
    content: ' ', isEventCapture: 0, paddingLength: 0, zOrderIndex: 5 }));
  if (s.kind === 'text' && s.voice) page = { ...voicePage(s, content), ...menu } as typeof page;
  try {
    await ensureBootstrap();
    if (s.kind === 'list' && alignedList(s) && (compactMenuOnly || (repaint && s.compat)) && !fineList) {
      s.compat = true; page = compatibilityMenu(s, menu) as typeof page;
    }
    if (s.kind === 'list' && !fineList && (explicitPicker(s) || (plainList(s) && s.compat))) {
      s.compat = true;
      s.paintedSelection = s.selected ?? 0;
      page = compatibilityMenu(s, menu) as typeof page;
    }
    // The next page of a pixel-font list (or a picker redrawn after a toggle) keeps the mounted tile page
    // when nothing but the tiles differs: no rebuild, and only the tiles whose pixels changed are sent.
    const inPlace = !repaint && !wakePrompt && s.kind === 'list' && fineList && sameFineListPage(previous, s);
    let accepted = inPlace || await rebuildPage(page);
    // A rejected tile page is tried once more, then the list is drawn in native text for this screen.
    if (!accepted && fineList) accepted = await rebuildPage(page);
    if (!accepted && fineList && s.kind === 'list') {
      diag(`${sessionHeading()}: pixel-font list rejected; native text for this screen.`);
      s.nativeOnly = true;
      current = previous;
      return await show(s, reloadText);
    }
    const aligned = s.kind === 'list' && alignedList(s) && !s.compat && !fineList;
    // A rejected aligned menu is tried once more before the compact one.
    if (!accepted && aligned) accepted = await rebuildPage(page);
    if (aligned && accepted) alignedRejections = 0;
    if (!accepted && aligned && s.kind === 'list') {
      alignedRejections++;
      s.compat = true;
      accepted = await rebuildPage(compatibilityMenu(s, menu));
      if (accepted && alignedRejections >= COMPACT_AFTER) { compactMenuOnly = true; diag(`${sessionHeading()}: aligned layout rejected ${alignedRejections} times; compact compatibility menu active.`); }
      else if (accepted) diag(`${sessionHeading()}: aligned layout rejected (${alignedRejections}/${COMPACT_AFTER}); compact menu for this screen only.`);
    }
    // A text page with a menu that the glasses still reject (a new Antigravity chat, 2026-12-08, with every documented
    // limit met): try the menu with short ASCII names, then the page without a menu, and keep the choice for this
    // screen's later redraws. Each rejected try is recorded (Diagnostics and the bridge log, sizes only), so the next
    // report names what the glasses refuse.
    const withMenu = page as { menuObject?: MenuContainerProperty };
    if (!accepted && s.kind === 'text' && withMenu.menuObject?.menuItems?.length && !s.menuFallback) {
      const short = new MenuContainerProperty({ menuItems: withMenu.menuObject.menuItems.map(item => new MenuItemProperty({
        itemID: item.itemID, itemName: shortName(String(item.itemName ?? '')) })) });
      accepted = await rebuildPage({ ...page, menuObject: short }, `${pageKind(s)}, short menu`);
      if (accepted) { s.menuFallback = 'short'; diag(`${sessionHeading()}: the glasses refused the menu names; short names for this screen.`, true, 'menu-fallback'); }
      else {
        accepted = await rebuildPage({ ...page, menuObject: undefined }, `${pageKind(s)}, no menu`);
        if (accepted) { s.menuFallback = 'none'; diag(`${sessionHeading()}: the glasses refused the menu; this screen has none.`, true, 'menu-fallback'); }
      }
    }
    if (!accepted) throw new Error(`${sessionHeading()}: ${s.kind === 'list' && s.module ? 'both aligned and compact menus rejected' : tr('screenRejected')}.`);
    if (s.kind === 'list' && s.module) document.getElementById('menu-layout')!.textContent = s.fine ? tr('usingFont', fineMenuLabel(s.fine))
      : s.compat ? tr('menuLayoutCompact') : tr('menuLayoutAligned');
    if (s.kind === 'list' && s.fine) {
      // In place, both lists share the acknowledged-pixel cache for the mounted page. A rebuild blanks every tile.
      s.tiles = inPlace && previous?.kind === 'list' ? previous.tiles : undefined;
      s.fineBase = undefined;
      try { await paintFineList(s); }
      catch (error) {
        if (!inPlace) throw error;
        // A tile of the mounted page was rejected: build the page again and send every tile.
        diag((error as Error).message);
        if (current !== s || !await rebuildPage(page)) throw error;
        s.tiles = undefined;
        await paintFineList(s);
      }
    }
    if (uploadText && s.kind === 'text') {
      const accepted = await upgradeText(new TextContainerUpgrade({ containerID: BODY.containerID, containerName: BODY.containerName, content }));
      if (!accepted) throw new Error(tr('textLoadFailed'));
    }
    if (s.kind === 'list' && s.module === 'coding' && !s.compat) startMenuSpinner(s);
    else if (s.kind === 'list' && (s.module || s.pickHead)) syncLoadingDots(s);
    if (s.kind === 'list' && s.dimmingSaved !== undefined && current === s) {
      await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ ...DIMMING_CHECK, imageData: glassPixels(statusPixels('✓')) }))
        .catch(e => diag((e as Error).message));
    }
    if (s.kind === 'text') {
      if (s.hud && current === s) {
        s.hudPage = glassesState.items;
        s.hudPageStyle = mountingHudStyle;
        syncHeadMotionHud();
        await repaintHud(s, true);
      } else if (fine && !s.voice) await paintFine(s, s.offset ?? 0);
      else if (s.reader?.coding) await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: STATUS_ICON.containerID, containerName: STATUS_ICON.containerName, imageData: glassPixels(statusPixels(s.activityLabel![0] === '/' ? '' : s.activityLabel![0])) })).catch(e => diag((e as Error).message));
      if (s.reader) startReaderUpdates(s);
    }
  } catch (e) {
    if (current === s) current = previous;
    diag((e as Error).message);
    throw e;
  } finally {
    reconcileWakeWord();
  }
}

// Draw a small-text page and upload only the tiles that changed. Returns false
// when the screen changed meanwhile; throws if the glasses reject a tile.
async function paintFine(s: TextScreen, page: number, snapshot = s): Promise<boolean> {
  if (wakePrompt?.owner === s && !wakePrompt.dispatching) return true;
  if (s.tickerView) return paintTickerTiles(s, page);
  if (s.hud) return paintHud(s);
  const t0 = Date.now();
  const tiles = glassTiles(s.keysPage ? renderKeysPage(s.keysVoice ? voiceCommandRows() : tr('keysAll').split('\n'), s.fine!)
    : s.usagePage ? renderUsagePage(s.usagePage, s.fine!)
    : s.sharePage ? shareTiles(s, page)
    : s.imageView ? imageViewTiles(s.imageView)
    : s.comparison === 'fonts' ? renderFontComparison(INK_MAX, (s.compareSelected ?? 0) - 1, true, compareSampleX(), compareLabelX(), FINE_NATIVE_ROW.xPosition)
    : s.comparison === 'backgrounds' ? renderBackgroundComparison(s.fine!, INK_MAX, turnHalo, s.compareSelected)
    : applyFineTextWakeHome(
      renderFineScreen(readerLayout(snapshot)[page], s.fine!, fineStatus(snapshot, page), INK_MAX, backgroundFor(snapshot), turnHalo,
        pageFindMarks(readerLayout(snapshot)[page]?.text ?? '', snapshot.findMarks)),
      snapshot, page));
  let sent = 0;
  const mounted = glassesState.items;
  for (let i = 0; i < tiles.length; i++) {
    if (current !== s || mounted !== glassesState.items) return false;
    const before = s.tiles?.[i];
    if (before && before.length === tiles[i].length && before.every((v, p) => v === tiles[i][p])) continue;
    const tile = FINE_TILE_IDS[i];
    const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.containerID, containerName: tile.containerName, imageData: tiles[i] }), mounted);
    if (result === undefined) continue;
    if (result !== ImageRawDataUpdateResult.success) throw new Error(`Glasses rejected small-text tile ${i + 1} (${result}).`);
    (s.tiles ??= [])[i] = tiles[i];
    sent++;
  }
  diag(`Small text (${s.fine}): ${sent} tile(s) in ${Date.now() - t0} ms`);
  return current === s;
}

// Status row drawn in the small font: '⠋ Thinking... Opus5.5' left, '13m
// [Tap&Hold for Input] Pg3/5' right. The timer shows whole minutes so the row
// changes (and is re-sent) at most once a minute while idle text stays put.
function fineStatus(s: TextScreen, page: number): FineStatus {
  const font = s.fine!;
  const wakeSlot = wakeHomeOn() ? pixelTextWakeSlot(font) : undefined;
  const measure = (value: string) => fineCells(value, font);
  const clipLeft = (text: string, max = wakeSlot?.leftMaxCells) => (max !== undefined ? clipToWidth(text, max, measure) : text);
  if (voiceOffNotice?.screen === s) return { left: clipLeft(voiceOffNotice.note),
    right: voiceOffNotice.full ? '' : tr('pageCounter', page + 1, readerLayout(s).length) };
  const label = s.fineLabel ?? s.activityLabel ?? readerStatus('unknown');
  if (s.reader instanceof ChatReader) {
    const metrics = chatStatusMetrics(s, page);
    const { where, room } = metrics;
    const raw = s.fineLabel?.trim() ? clipToWidth(s.fineLabel.trim(), room, measure) : chatStatusForPage(s, page, metrics);
    if (raw) return { left: clipLeft(raw), right: where };
    const rightRoom = wakeSlot ? wakeSlot.rightMaxCells : fineLayout(font).columns;
    return { left: '', right: s.reader.hold
      ? statusRight(null, false, where, text => fineCells(text, font) <= rightRoom) : where };
  }
  if (!s.reader?.coding) {
    const where = s.refreshing ? tr('refreshing') : tr('pageCounter', page + 1, readerLayout(s).length);
    const shownLeft = clipLeft(label);
    const room = wakeSlot ? wakeSlot.rightMaxCells : fineLayout(font).columns - fineCells(shownLeft, font) - fineCells(' ', font);
    const fits = (text: string) => fineCells(text, font) <= room;
    return { left: shownLeft, right: documentLocation(s, page, fits) ?? (s.reader?.hold ? statusRight(null, false, where, fits) : where) };
  }
  // Working labels start with a Braille spinner frame; tile modes draw the
  // scanner sweep in its place, stepping with the same frame counter.
  const working = label[0] !== '/' && label.length > 2;
  const rawWords = working ? label.slice(2) : label;
  const scannerUnits = working ? scannerCells(font) : 0;
  // Beside the standby slot the working words shed the dots and the second word, then the model name goes
  // (fitStatusLeft); the state word itself is never cut.
  const fitWords = wakeSlot && working ? (() => {
    const fit = fitStatusLeft(label, s.model, wakeSlot.leftMaxCells,
      (form, m) => (m ? fineCells(`${m} `, font) : 0) + scannerUnits + fineCells(form.slice(2), font));
    return { words: fit.label.slice(2), model: fit.model };
  })() : { words: rawWords, model: s.model };
  const shownModel = fitWords.model;
  const modelCells = shownModel ? fineCells(`${shownModel} `, font) : 0;
  const words = fitWords.words;
  const idleFit = wakeSlot && !working
    ? fitStatusLeft(label, s.model, wakeSlot.leftMaxCells, (form, m) => fineCells(m ? `${m} ${form}` : form, font)) : { label, model: s.model };
  const idleLeft = idleFit.model ? `${idleFit.model} ${idleFit.label}` : idleFit.label;
  const shownIdleLeft = wakeSlot && !working ? clipLeft(idleLeft) : idleLeft;
  const leftCells = working ? modelCells + scannerUnits + fineCells(words, font) : fineCells(shownIdleLeft, font);
  const pages = readerLayout(s).length;
  const where = s.refreshing ? tr('refreshing') : tr('pageCounter', page + 1, pages);
  const minutes = s.activityState === 'working' && s.reportedSeconds != null ? `${Math.floor(s.reportedSeconds / 60)}m` : '';
  const room = wakeSlot ? wakeSlot.rightMaxCells : fineLayout(font).columns - leftCells - fineCells(' ', font);
  const sources = s.aiDraftSaved ? tr('aiDraftSaved') : !s.refreshing ? aiContextLabel(s.aiSources) : '';
  const fits = (text: string) => fineCells([minutes, text].filter(Boolean).join(' '), font) <= room;
  const readOnly = !!s.reader.coding.readOnly;
  const rightPart = (() => {
    if (sources) {
      const withSources = statusRight(null, !!s.choiceMenu, `${sources} · ${where}`, fits, readOnly);
      if (fits(withSources)) return withSources;
      if (s.aiDraftSaved && fits(sources)) return sources;
    }
    return statusRight(null, !!s.choiceMenu, where, fits, readOnly);
  })();
  const right = [minutes, rightPart].filter(Boolean).join(' ');
  return working ? { model: shownModel, scanner: s.statusFrame || 0, left: words, right }
    : { left: shownIdleLeft, right };
}

// Coalesced repaint of the current small-text page on status changes.
// Serialized with page turns on the reader write queue; only
// tiles whose pixels changed are sent, usually the bottom two.
function requestFineStatus(s: TextScreen) {
  if (s.fineQueued) return;
  s.fineQueued = true;
  const run = readerWrites.then(async () => {
    s.fineQueued = false;
    if (current !== s || !s.fine || s.pageWriting) return;
    await paintFine(s, s.offset ?? 0);
  });
  readerWrites = run.catch(e => diag((e as Error).message));
}

const TRANSCRIBE_MENU_ID = 1125;
const READER_DIMMING_ACTION = 1107;
const READER_FONT_ACTION = 1101;

// Reader long-press menu. The Font list includes the Backgrounds menu and the font comparison;
// a chat reader adds Transcribe voice notes (when any lack a transcript) and Translate.
function readerMenu(screen: TextScreen) {
  const name = readerText === 'native' ? nativeLabel() : fineMenuLabel(readerText);
  const translateActive = activeChatTranslateTarget();
  const actions = [
    // Straight into the comparison pages, where the choice is made (Eugene, 2026-11-27).
    // `up` is set when Ctrl+, or Ctrl+Shift+P opened the page: going back returns to that menu.
    { id: READER_FONT_ACTION, label: tr('usingFont', name), run: (up?: Up) => openComparison(screen, 'fonts', up) },
    { id: 1109, label: tr('background', turnBackgroundLabel(turnBackground)), run: (up?: Up) => openComparison(screen, 'backgrounds', up) },
    extraDimmingAction(READER_DIMMING_ACTION, () => show(screen)),
    ...(screen.reader instanceof ChatReader && chatFeatures.transcribe && screen.reader.untranscribedIds().length
      ? [{ id: TRANSCRIBE_MENU_ID, label: tr('chatTranscribeMenu'), run: () => transcribeChatMenu(screen, screen.reader as ChatReader) }]
      : []),
    ...(screen.reader instanceof ChatReader && chatFeatures.translate
      ? [{ id: 1108, label: translateActive ? tr('chatTranslateTo', LANG_NAMES[translateActive]) : tr('chatTranslateOff'),
          run: (up?: Up) => openChatTranslatePicker(screen, up) }]
      : []),
    // A Chat or Email page with PDF attachments (2026-11-30): open one in the Reader.
    ...(readerDocs.files && modules.includes('reader') && screen.reader?.pdfs?.().length
      ? [{ id: OPEN_PDF_MENU_ID, label: tr('readerOpenPdf'), run: (up?: Up) => openPdfFrom(screen, up) }] : []),
    // A Chat page with https links (2026-12-06): open one in the Reader. Any bridge with the Reader adds a link
    // (POST /api/reader/add), so no capability beyond the module. A Chat page has at most seven rows (Font, Background,
    // Extra dimming, Translate, Open PDF, Open link, Ask AI), within the firmware's ten.
    ...(modules.includes('reader') && screen.reader?.links?.().length
      ? [{ id: OPEN_LINK_MENU_ID, label: tr('readerOpenLink'), run: (up?: Up) => openLinkFrom(screen, up) }] : []),
    ...(screen.reader instanceof DocReader ? documentMenu(screen, screen.reader) : []),
    ...(modules.includes('ai') && aiSource(screen) && (!bridgeAway || phoneAiAvailable())
      ? [{ id: 1120, label: tr('aiAsk'), run: (up?: Up) => askAi(screen, up) }]
      : bridgeAway && aiSource(screen) ? [{ id: 1120, label: tr('aiAsk'), run: (up?: Up) => needsPcNotice(screen, tr('aiAsk'), up) }] : []),
    ...(screen.reader?.coding && isAiHandle(screen.reader.coding.handle)
      ? [...aiEngineMenu(screen), ...aiToolsMenu(screen), ...aiCalendarMenu(screen), ...aiMailMenu(screen), { id: 1121, label: tr('readerDelete'), run: (up?: Up) => deleteOpenAi(screen, up) }] : []),
  ];
  // The firmware accepts at most ten items and 32 UTF-8 bytes per name (AI Chat included:
  // 'Engine: Antigravity Gemini 4 Hydrogen · Low' is 44 bytes and the glasses reject the page).
  // The app picker can page through anything that does not fit in the firmware menu.
  const clipped = actions.map(action => ({ ...action, label: clipBytes(action.label, 32) }));
  if (!(screen.reader instanceof DocReader) || !screen.reader.structure || clipped.length <= 10) return clipped;
  const more = actions.slice(9);
  return [...clipped.slice(0, 9), { id: 1187, label: tr('readerMoreActions'), run: (up?: Up) => {
    const open = () => showTextPicker(screen, more.map(action => action.label), 0, i => {
      const owner = current;
      void Promise.resolve(more[i].run(open)).then(() => { if (current === owner) return show(screen); });
    }, up);
    return open();
  } }];
}

// Ten native rows (nine when the top wake header is active). At a page edge, a swipe opens the adjacent page.
const TEXT_PICKER_ROWS = 10;
function textPickerRows(useListFont: boolean) {
  if (useListFont && listText !== 'native') return fineListLayout(listText).rows;
  return wakeHomeOn() ? 9 : TEXT_PICKER_ROWS;
}
function showTextPicker(reader: Screen, labels: string[], selected: number, onPick: (i: number) => unknown, up?: Up, heading?: string, onHold?: () => void, useListFont = false, onDigit?: (digit: number) => boolean) {
  const headerRows = heading ? 1 : 0;
  const rows = textPickerRows(useListFont) - headerRows;
  const pageCount = Math.max(1, Math.ceil(labels.length / rows));
  const open = async (page: number, cursor: number): Promise<void> => {
    const start = page * rows;
    const items = labels.slice(start, start + rows);
    if (heading) items.unshift(heading);
    const at = cursor < 0 ? items.length - 1 : Math.max(headerRows, Math.min(cursor + headerRows, items.length - 1));
    const screen: SessionMenuScreen = {
      kind: 'list', textPicker: true, useListFont, title: ' ', items, selected: at, paintedSelection: at,
      ...(heading && { headings: [0] }),
      onPreviousPage: page > 0 ? () => open(page - 1, -1) : undefined,
      onNextPage: page + 1 < pageCount ? () => open(page + 1, 0) : undefined,
      onPick: i => { if (i >= headerRows && i < items.length) return onPick(start + i - headerRows); },
      onBack: () => up ? up() : show(reader),
      ...(onHold && { onHold }),
    };
    await show(screen);
    if (onDigit && current === screen) choiceDigits = { owner: screen, pick: onDigit };
  };
  const at = Math.max(0, Math.min(selected, labels.length - 1));
  return open(Math.floor(at / rows), at % rows);
}

function extraDimmingAction(id: number, back: Up) {
  return { id, label: tr('extraDimmingMenu', extraDimmingLabel(inkLevel)), run: (up?: Up) => showExtraDimming(up ?? back) };
}

async function saveExtraDimming(level: number): Promise<boolean> {
  const store = prefs;
  inkLevel = level;
  await store.set('reader-ink', String(level));
  if (store !== prefs || inkLevel !== level) return false;
  phone?.render();
  return true;
}

// Keep the choices in swipe order. The native body arranges them into columns for display.
function showExtraDimming(back: Up, apply = back) {
  const levels = Array.from({ length: 15 }, (_, i) => 15 - i);
  const title = tr('extraDimming');
  const selected = 1 + levels.indexOf(inkLevel);
  let choosing = false;
  const screen: SessionMenuScreen = {
    kind: 'list', textPicker: true, dimmingSaved: selected, title,
    items: [title, ...levels.map(extraDimmingLabel)],
    headings: [0], selected, paintedSelection: selected,
    onPick: async i => {
      const level = levels[i - 1];
      if (level === undefined || choosing) return;
      choosing = true;
      try {
        if (await saveExtraDimming(level) && current === screen) await apply();
      } catch (error) { diag((error as Error).message); }
      finally { choosing = false; }
    },
    onBack: () => { void Promise.resolve(back()).catch(error => diag((error as Error).message)); },
  };
  return show(screen);
}

// The phone Settings card (Eugene, 2026-11-29): the long-press menu's choices, labelled as the
// glasses label them (Compare fonts' names, with 'mono'; the Background menu's names).
function phoneReaderSettings() {
  return {
    font: readerText,
    // The menu font (2026-11-30): the phone's Menu font select, from the same font list.
    menuFont: listText,
    fonts: [{ id: 'native', label: nativeLabel() }, ...FONTS_BY_SIZE.map(f => ({ id: f, label: fineLabel(f) }))],
    background: turnBackground,
    backgrounds: TURN_BACKGROUNDS.map(b => ({ id: b, label: turnBackgroundLabel(b) })),
    halo: turnHalo,
    ink: inkLevel,
    inks: Array.from({ length: 15 }, (_, i) => 15 - i),
  };
}

// Font and background changes redraw readers and comparisons. Extra dimming repaints every screen.
async function redrawReaderSettings() {
  const s = current;
  // A mounted pixel list can repaint in place.
  if (s?.kind === 'list' && s.fine) { if (!s.cursorWriting) sessionCursorWrites = updateSessionCursor(s); return; }
  if (s?.kind === 'text' && !s.voice && (s.reader || s.comparison)) {
    // The menu font's comparison keeps its '>' on the menu font, the reader's on the reader font.
    const font = s.listFonts ? listText : readerText;
    if (s.comparison === 'fonts') s.compareSelected = font === 'native' ? 0 : FONTS_BY_SIZE.indexOf(font) + 1;
    if (s.comparison === 'backgrounds') s.compareSelected = Math.max(0, TURN_BACKGROUNDS.indexOf(turnBackground)) + 1;
    await show(s);
  }
}

async function redrawExtraDimming() {
  const s = current;
  if (!s) return;
  // Finish the previous paint before rebuilding containers with the same IDs.
  await (s.kind === 'list' ? Promise.all([sessionCursorWrites, listTileWrites]) : readerWrites);
  if (current !== s) return;
  if (s.kind === 'list' && s.dimmingSaved !== undefined) s.dimmingSaved = INK_MAX + 1 - inkLevel;
  s.menuActions = s.menuActions?.map(action => action.id === LIST_DIMMING_ACTION || action.id === READER_DIMMING_ACTION
    ? { ...action, label: tr('extraDimmingMenu', extraDimmingLabel(inkLevel)) } : action);
  await show(s, false, true);
}

// Both comparisons use the reader's tiles and return to the same page on a swipe.
// Choose on the comparison page itself (Eugene, 2026-11-27): a swipe moves the '>' (wrapping),
// a click uses the marked font or background and returns to the reader, a double-click returns
// unchanged (to the Ctrl+, or Ctrl+Shift+P menu when one opened the page). Opens on the current choice.
function openComparison(reader: TextScreen, comparison: Comparison, up?: Up, after: Up = () => show(reader)) {
  const back = () => { void Promise.resolve(up ? up() : after()).catch(e => diag((e as Error).message)); };
  const fonts = comparison === 'fonts';
  // Compare fonts: row 0 is Native text, then the pixel fonts largest first. Compare backgrounds:
  // row 0 is the Halo switch, then the options.
  const compareSelected = fonts ? (readerText === 'native' ? 0 : FONTS_BY_SIZE.indexOf(readerText) + 1)
    : Math.max(0, TURN_BACKGROUNDS.indexOf(turnBackground)) + 1;
  const screen: TextScreen = { kind: 'text', title: ' ', text: '', fine: reader.fine ?? smallFont, comparison, compareSelected, onBack: back };
  let choosing = false;
  screen.onClick = () => {
    if (choosing || current !== screen) return;
    choosing = true;
    const i = screen.compareSelected ?? 0;
    const pick = fonts ? setReaderText(i === 0 ? 'native' : FONTS_BY_SIZE[i - 1], reader)
      : i === 0 ? toggleHalo(screen) : chooseBackground(TURN_BACKGROUNDS[i - 1], after);
    void pick.catch(e => diag((e as Error).message)).finally(() => { choosing = false; });
  };
  return show(screen);
}

function moveComparison(s: TextScreen, step: number, remount?: () => Promise<void>) {
  const count = (s.comparison === 'fonts' ? FINE_FONTS.length : TURN_BACKGROUNDS.length) + 1;
  const before = s.compareSelected ?? 0;
  s.compareSelected = (before + step + count) % count;
  if (remount) return remount();
  // Only the tiles whose rows changed are sent again; the Native row's '>' is in its text container.
  readerWrites = readerWrites.then(async () => {
    if (current !== s) return;
    if (s.comparison === 'fonts' && (before === 0) !== (s.compareSelected === 0)) {
      await upgradeText(new TextContainerUpgrade({ containerID: FINE_NATIVE_ROW.containerID, containerName: FINE_NATIVE_ROW.containerName, content: nativeCompareRow(s) }));
    }
    await paintFine(s, 0);
  }).catch(e => diag((e as Error).message));
}

// The native font's name with its measured size, as the pixel fonts show their cells ('Native ~10x27').
const nativeLabel = () => `${tr('nativeText')} ${NATIVE_SIZE}`;
// The Native text row of Compare fonts, in the glasses' own font: its label and the sample. '>' and
// two spaces are both 10 px in that font, so the sentence stays put when the marker moves.
// The gap after the label is as many spaces as put Native's sentence where every pixel font's can
// start, right of the longest label (two spaces until 1.0.105; seven since the 'mono' suffix, 2026-11-29).
function compareGap(): string {
  const need = compareSampleStart(compareLabelX(), FINE_NATIVE_ROW.xPosition);
  let gap = '  ';
  while (FINE_NATIVE_ROW.xPosition + nativeMeasure()(`>${nativeLabel()}${gap}`) < need && gap.length < 40) gap += ' ';
  return gap;
}
const nativeComparePrefix = (selected: boolean) => `${selected ? '>' : '  '}${nativeLabel()}${compareGap()}`;
function nativeCompareRow(s: TextScreen) {
  return `${nativeComparePrefix(s.compareSelected === 0)}${fontSample()}`;
}
// Where the glasses start Native text's sentence: the pixel fonts start theirs there too, so "Quick"
// lines up on every row (Eugene, 2026-11-28). Measured firmware advances (text.ts GLASS_ADVANCE).
const compareSampleX = () => FINE_NATIVE_ROW.xPosition + nativeMeasure()(nativeComparePrefix(true));
// Where Native's label starts, after its '>' (or the two spaces as wide): every pixel font's label
// starts its ink there too (Eugene, 2026-11-29: "make them all left aligned with native").
const compareLabelX = () => FINE_NATIVE_ROW.xPosition + nativeMeasure()('>');

// ---- Images (2026-11-27): [Image N], [Photo N], [Sticker N] rows open full screen ----
// A click on a reader page opens the first picture on that page; a swipe goes to the next or
// previous picture of the conversation, a click shows it in negative, a double-click returns.
function imageTextPages(text: string) {
  const { textWidth, rows } = fineLayout(smallFont);
  return readerPages(fitMarkdownTables(text, pixelTableFit(smallFont)), fineMeasure(smallFont), textWidth, rows, Infinity);
}

function imageViewTiles(view: ImageView): number[][] {
  const position = view.count > 1 ? ` · ${view.numbers.indexOf(view.n) + 1}/${view.count}` : '';
  const label = tr(IMAGE_VIEW_LABEL[view.mode]);
  if (view.mode === 'read' && view.text !== undefined && !view.note) {
    // The AI's reading, in the pixel font, a page at a time: no divider, and "AI Readout 1/2"
    // in the same bottom-right caption box as a picture's.
    const pages = imageTextPages(view.text);
    const page = pages[Math.min(view.textPage, pages.length - 1)];
    return captionTiles(renderTextPage(page, smallFont), `${label} ${Math.min(view.textPage, pages.length - 1) + 1}/${pages.length}`, smallFont);
  }
  if (!view.image || view.note) {
    const { textWidth, rows } = fineLayout(smallFont);
    const note = view.note || tr('imageLoading', view.numbers.indexOf(view.n) + 1, view.count);
    const [page] = readerPages(note, fineMeasure(smallFont), textWidth, rows, Infinity);
    return captionTiles(renderTextPage(page, smallFont), `${label}${position}`, smallFont);
  }
  const bytes = Uint8Array.from(atob(view.image.data), ch => ch.charCodeAt(0));
  // The bridge draws the negative itself (before finding the edges); bridges before 1.0.84 send
  // no `negative` field, and there the app still inverts a mostly white picture.
  const invert = view.image.negative === undefined && (view.invert ?? view.image.mean > 0.6);
  const screen = new Uint8Array(576 * 288);
  for (let i = 0; i < screen.length; i++) {
    const packed = bytes[i >> 1] ?? 0;
    const level = i & 1 ? packed & 15 : packed >> 4;
    screen[i] = inkByte(invert ? INK_MAX - level : level);
  }
  if (view.mode === 'labels') {
    // AI Labels: the chart with its words cleared, and the AI's reading drawn back in Scientifica;
    // nothing read: the picture as it is, and the caption says so.
    const labels = view.image.labels ?? [];
    const tiles = labelTiles(screen, labels, inkByte(view.image.ink ?? INK_MAX), inkByte(view.image.background ?? 0));
    return captionTiles(tiles, `${labels.length ? label : tr('imageLabelsNone')}${position}`, smallFont);
  }
  const tiles = FINE_TILES.map(tile => {
    const out = new Array<number>(tile.width * tile.height);
    for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) out[y * tile.width + x] = screen[(tile.yPosition + y) * 576 + tile.xPosition + x];
    return out;
  });
  const section = view.mode === 'zoom' && view.regions > 1 ? ` ${view.region + 1}/${view.regions}` : '';
  return captionTiles(tiles, `${label}${section}${position}`, smallFont);
}

function pageImage(s: TextScreen, pageIndex = s.offset ?? 0): number | undefined {
  if (!s.reader?.image) return undefined;
  const page = readerLayout(s)[pageIndex];
  return page ? imageNumbers(page.text)[0] : undefined;
}

// Picture viewer (Eugene, 2026-11-27, after looking at charts on G2): a click cycles Picture
// (whole, auto negative), AI Labels (charts), Zoom (sections; swipe moves through them) and Read
// (the AI's text). Swipe: the next section, text page or picture; n: negative; double-click: back.
function openPageImage(s: Screen | null, onFail?: (reason: unknown) => void): boolean {
  if (s?.kind !== 'text' || !s.reader?.image || s.voice) return false;
  const n = pageImage(s);
  if (n === undefined) return false;
  const numbers = imageNumbers(s.text);
  const load = s.reader.image;
  const reader = s;
  reader.reading = true;
  const view: ImageView = { n, count: numbers.length, numbers, load, withoutReadout: s.reader.imageWithoutReadout,
    mode: 'fit', region: 0, regions: 1, textPage: 0, note: '' };
  const screen: TextScreen = { kind: 'text', title: ' ', text: '', fine: reader.fine ?? smallFont, imageView: view,
    onBack: () => {
      Object.assign(reader, { reading: false });
      // Stop the bridge's background readings of this chart (prefetch); quiet on older bridges.
      void api.imageIdle().catch(() => {});
      void show(reader).catch(e => diag((e as Error).message));
    },
    onClick: () => {
      const modes = imageModes(view);
      view.mode = modes[(modes.indexOf(view.mode) + 1) % modes.length];
      Object.assign(view, { region: 0, textPage: 0, image: undefined, text: undefined, note: '' });
      // No "Loading" page first: loadImage paints one only when the answer takes over 0.3 s.
      void loadImage(screen);
    } };
  void show(screen).then(() => loadImage(screen)).catch(e => {
    Object.assign(reader, { reading: false });
    diag((e as Error).message);
    onFail?.(e);
  });
  return true;
}

function repaintImage(s: TextScreen) {
  readerWrites = readerWrites.then(async () => { if (current === s) await paintFine(s, 0); }).catch(e => diag((e as Error).message));
  return readerWrites;
}

async function loadImage(s: TextScreen) {
  const view = s.imageView!;
  const { n, mode, region } = view;
  const loadId = view.loadId = Symbol();
  const ownsView = () => current === s && view.loadId === loadId;
  let engine = view.engine;
  let model = view.model;
  let modelLabel = view.modelLabel;
  let loading = false;
  const note = () => {
    if (mode === 'read' || mode === 'labels' && view.labelled !== n) {
      const name = engine && aiEngineName(engine);
      if (engine && name && model !== undefined) {
        return tr('imageReadingModel', processingModelText(name, { model, modelLabel }, engine !== 'local'));
      }
      if (mode === 'labels') return tr('imageLabelling');
      if (engine === 'local' || (!engine && !localCloudAiOffered)) return tr('imageReading');
      return name ? tr('imageReadingEngine', name) : tr('imageReadingPending');
    }
    return '';
  };
  const args: ImageRequest = { view: mode, region, ...(view.invert !== undefined && { negative: view.invert ? 'on' : 'off' }) };
  const load = async () => {
    for (let attempt = 0; attempt < 3 && ownsView(); attempt++) {
      const answer = await view.load(n, { ...args, ...(mode === 'read' && {
        expectedEngine: engine, expectedModel: model === undefined ? '*' : model ?? '',
      }) });
      if (!answer.engineChanged) return answer;
      // Settings changed since the previous picture response. The bridge has started no read yet.
      engine = answer.engine;
      model = answer.model;
      modelLabel = answer.modelLabel;
      if (loading && ownsView()) {
        view.note = note();
        void repaintImage(s);
      }
    }
    throw new Error('read-failed');
  };
  const request = load();
  // AI Readout and a chart's first AI Labels can take seconds: a "Reading" note then. The bridge
  // reads a chart in the background from the moment it opens (2026-11-28), so the answer is often
  // already there: the note shows only when it does not come within 0.3 s (a repaint of the glasses
  // for nothing otherwise).
  // The same for the "Loading image" page of any view: each repaint of the four tiles takes time on
  // the glasses, so a quick answer (Zoom, a prefetched reading) goes straight to the screen.
  if (!await Promise.race([request.then(() => true, () => true), new Promise<boolean>(r => setTimeout(() => r(false), 300))])) {
    // A newer click or swipe owns the screen now.
    if (!ownsView()) return;
    loading = true;
    view.note = note();
    void repaintImage(s);
  }
  try {
    const answer = await request;
    if (!ownsView()) return;
    view.note = '';
    view.engine = answer.engine;
    view.model = answer.model;
    view.modelLabel = answer.modelLabel;
    // The AI found no printed text in this picture: AI Labels leaves its cycle.
    if (answer.labelCount === 0) view.noText = n;
    else if (answer.labelCount !== undefined && view.noText === n) view.noText = undefined;
    if (mode === 'read') view.text = answer.text ?? '';
    else {
      view.image = answer;
      view.regions = answer.regions ?? 1;
      if (answer.style) view.style = answer.style;
      // AI Labels on a photo without text (or on an older bridge, any photo): the bridge answers with
      // Original Picture.
      if (mode === 'labels') {
        if (answer.view === 'labels') view.labelled = n;
        else { view.mode = 'fit'; view.noText = n; }
      }
    }
  } catch (e) {
    if (!ownsView()) return;
    const code = (e as Error).message;
    view.note = code === 'images-unavailable' ? tr('imageNeedsFfmpeg') : code === 'read-unavailable' ? tr('imageReadUnavailable')
      : code === 'ollama-no-vision' ? tr('imageReadNoVision')
      : code === 'ollama-unavailable' ? tr('imageReadOllamaUnavailable')
      : code === 'ollama-timeout' ? tr('imageReadOllamaTimeout')
      : tr('imageFailed', view.numbers.indexOf(n) + 1, view.count, code);
  }
  await repaintImage(s);
}

function moveImage(s: TextScreen, step: number, remount?: () => Promise<void>): boolean | Promise<boolean> {
  const view = s.imageView!;
  // Zoom: sections first; Read: text pages first; then the next or previous picture.
  if (view.mode === 'zoom' && view.image && view.region + step >= 0 && view.region + step < view.regions) {
    view.region += step;
    view.image = undefined;
    if (remount) return remount().then(() => { void loadImage(s); return true; });
    void loadImage(s);
    return true;
  }
  if (view.mode === 'read' && view.text !== undefined) {
    const pages = imageTextPages(view.text).length;
    if (view.textPage + step >= 0 && view.textPage + step < pages) {
      view.textPage += step;
      if (remount) return remount().then(() => true);
      void repaintImage(s);
      return true;
    }
  }
  if (view.count < 2) return false;
  const at = view.numbers.indexOf(view.n);
  Object.assign(view, { n: view.numbers[(at + step + view.count) % view.count], image: undefined, text: undefined,
    region: 0, regions: 1, textPage: 0, invert: undefined, note: '' });
  if (remount) return remount().then(() => { void loadImage(s); return true; });
  void loadImage(s);
  return true;
}

// The Halo row of Compare backgrounds: toggles, saves and redraws the page (it stays open).
async function toggleHalo(s: TextScreen) {
  const store = prefs;
  const on = !turnHalo;
  if (!await store.set(HALO_KEY, on ? 'on' : 'off')) throw new Error(tr('backgroundSaveFailed'));
  if (store !== prefs || current !== s) return;
  turnHalo = on;
  phone?.render();
  await repaintImage(s);
}

async function chooseBackground(option: TurnBackground, after: Up) {
  const store = prefs;
  const owner = current;
  if (!await store.set('reader-turn-bg', option)) throw new Error(tr('backgroundSaveFailed'));
  if (store !== prefs || current !== owner) return;
  turnBackground = option;
  phone?.render();
  await after();
}

// Switch fonts in place and keep the reader near the same text: the first
// character of the current page stays on screen; the newest page stays newest.
async function setReaderText(mode: ReaderText, screen: Screen | null = current) {
  const store = prefs;
  const owner = current;
  await store.set('reader-text', mode);
  if (mode !== 'native') await store.set('reader-font', mode);
  if (store !== prefs || current !== owner) return;
  readerText = mode;
  if (mode !== 'native') smallFont = mode;
  phone?.render();
  const s = screen;
  if (s?.kind !== 'text' || !s.reader || s.voice) return;
  const pages = readerLayout(s);
  if (s.reader instanceof DocReader && s.reader.real) {
    // A Reader document: the page that holds the first character of the page on screen, by its
    // offset into the document (the bridge's position), whatever the fonts do to tables.
    s.openAtPosition = positionOfPage(s.text, s.shownText ?? s.text, pages, s.offset ?? 0);
    s.fine = mode === 'native' ? undefined : mode;
    s.offset = undefined;
    await show(s);
    return;
  }
  const atEnd = (s.offset ?? 0) >= pages.length - 1;
  const atAiAnswer = s.aiAnswerIndex !== undefined && s.offset === s.responsePage;
  const before = pages.slice(0, s.offset ?? 0).reduce((count, page) => count + readerChars(page.text), 0);
  s.fine = mode === 'native' ? undefined : mode;
  const next = readerLayout(s);
  let index = 0, seen = 0;
  while (index < next.length - 1 && seen + readerChars(next[index].text) <= before) seen += readerChars(next[index++].text);
  s.offset = atAiAnswer ? s.responsePage : atEnd ? next.length - 1 : index;
  s.openAtResponse = false;
  await show(s);
}

function keepReaderLine(before: TextScreen, after: TextScreen) {
  const offset = before.offset ?? 0;
  const anchor = readerLayout(before)[offset]?.firstLine;
  if (anchor === undefined) return;
  const pages = readerLayout(after);
  const first = pages.findIndex(page => page.lastLine >= anchor);
  if (first < 0) return;
  // Chat fills pages from the newest row back (2026-11-28), so rows added above (a translation) move
  // every boundary: a reader on the newest message's page stays on it. Email pages forward again.
  if (offset === before.responsePage && ((before.reader instanceof ChatReader && before.openingOffset !== undefined) ||
    anchor === pages[after.responsePage ?? 0].firstLine)) {
    after.offset = after.responsePage;
    return;
  }
  const past = pages.findIndex(page => page.firstLine > anchor);
  after.offset = Math.max(first, Math.min(offset, past < 0 ? pages.length - 1 : past - 1));
}

async function updateText(title: string, text: string, openingOffset?: number, position: 'live' | 'page' | 'line' | 'response' = 'live',
  liveReply?: { conversationText: string; codingReplyPending: boolean } | { aiAnswerIndex: number | undefined }) {
  if (current?.kind !== 'text') return;
  const screen = current;
  const write = async () => {
    const active = () => current === screen && !wakeOwnsTargets(screen) &&
      ((position !== 'live' && !liveReply) || !screen.reader || !screen.reading);
    if (!active()) return;
    const next = { ...screen, title, text,
      openingOffset: liveReply && 'aiAnswerIndex' in liveReply ? openingOffset : openingOffset ?? screen.openingOffset,
      ...liveReply,
      ...(screen.reader instanceof ChatReader && screen.reader.content()),
    };
    if (next.openingOffset !== screen.openingOffset || next.conversationText !== screen.conversationText) next.pageText = undefined;
    if (screen.reader && (position === 'live' || position === 'response')) {
      next.offset = undefined;
      next.openAtResponse = position === 'response';
    }
    if (position === 'line') keepReaderLine(screen, next);
    const content = bodyText(next);
    if (screenTitle(next) !== screenTitle(screen)) {
      if (!await upgradeText(new TextContainerUpgrade({ containerID: HEAD.containerID, containerName: HEAD.containerName, content: clipBytes(screenTitle(next), TEXT_BYTES) }))) throw new Error('Glasses rejected the title update.');
    }
    if (!active()) return;
    if (screen.fine) { if (!await paintFine(screen, next.offset ?? 0, next)) return; }
    else if (!await upgradeText(new TextContainerUpgrade({ containerID: BODY.containerID, containerName: BODY.containerName, content }))) throw new Error('Glasses rejected the live text update. Retrying.');
    if (active()) {
      Object.assign(screen, { title, text: next.text, openingOffset: next.openingOffset, offset: next.offset, ...liveReply,
        pages: next.pages, pageText: next.pageText, responsePage: next.responsePage,
        voiceLines: 'voiceLines' in next ? next.voiceLines : undefined,
        messageLines: 'messageLines' in next ? next.messageLines : undefined });
      if (screen.reader) await inputHint(true);
    }
  };
  if (screen.reader) {
    const work = readerWrites.then(write);
    readerWrites = work.catch(() => {});
    await work;
  } else await write();
}

async function guard(title: string, f: () => Promise<void>, back: () => void) {
  try {
    await f();
  } catch (e) {
    if (wakeDispatching()) throw e;
    const screen = guardErrorScreen(title, e);
    await show({ kind: 'text', title: screen.title, text: screen.text, onBack: back, onClick: back });
  }
}

// ---- 画面 ----


type SessionMenuScreen = Extract<Screen, { kind: 'list' }>;
type ListPageJump = { index: number; last?: number; open: (page: number) => unknown;
  exists?: (page: number) => Promise<boolean> };
function listPageJump(index: number, size: number, total: number | undefined, open: ListPageJump['open'],
  exists?: ListPageJump['exists']): ListPageJump {
  const last = total === undefined ? undefined : Math.max(index, Math.ceil(total / size) - 1);
  return { index, last, open, exists };
}
type ListColumns = SessionColumns & { readerTabs?: readonly ReaderTab[] };
// count: row 0's right label, the page's range ('1-8 of 56', session-list.ts rangeLabel); unread:
// the number on row 0's button ('[Email {388}]'). A list without a count (Email's loading screen, an
// unavailable module) is never cached.
type ListStride = { size: number; limit: number; first: number };
// mirror (phone-mirror-reader, 2026-12-07): a Reader list publishes what it shows to the phone's Documents card: its tab,
// the place in the tab (a paper's name), the tab row's lead (columns the card skips) and the documents behind the rows.
type ReaderMirrorSpec = { tab: ReaderTab; place: string; lead: number; items?: readonly (ReaderItem | undefined)[]; headlines?: readonly MirrorHeadline[]; papers?: readonly MirrorPaper[]; paperLabels?: readonly PaperLabels[]; newsControls?: ReaderNewsControls };
type ModuleListContent = Omit<SessionMenuScreen, 'kind' | 'title' | 'module' | 'selected'> & { stride?: ListStride; mirror?: ReaderMirrorSpec };
const moduleCache = new Map<GlassModule, { page: number; content: ModuleListContent }>();
const moduleStrides: Partial<Record<GlassModule, ListStride>> = {};
// The phone's Sessions, Mail and Chats cards (Eugene, 2026-12-01: "just show whatever is visible on the
// G2"): per module, the list screen the glasses showed last: on screen now, or the page a reader goes
// back to. A refresh in place updates the same object (refreshModuleRows), so it stays current.
const lastLists: Partial<Record<GlassModule, SessionMenuScreen>> = {};
// Older bridges ignore size and advance by eight on Messaging, Reader and AI Chat.
const bridgeStride = (size: number | undefined, first: number): ListStride =>
  ({ size: size ?? 8, limit: size === undefined ? 8 : 40, first });
// The unread count each module's button shows, from its last list (shown, refreshed in place or
// preloaded): a switch on row 0 paints the next module's button before its list has loaded.
const moduleUnread: Partial<Record<GlassModule, number>> = {};
// Row 0's button for the module on screen, and the native row 0 left of the right label `right`
// (button, centred version; the version is left out when the row is too full).
// omitUnread: the Reader list with a tab row hides {n} on row 0 (counts move into the tabs); the module switch keeps it.
const rowZeroButton = (module: GlassModule = activeModule, s?: SessionMenuScreen) =>
  moduleButton(moduleLabel(module), s?.omitUnread ? 0 : moduleUnread[module]);
const rowZeroTitle = () => noPcTest ? tr('noPcTestMarker') : sessionHeading();
const rowZeroHeading = (right = '', s?: SessionMenuScreen) =>
  moduleHeading(moduleLabel(activeModule), rowZeroTitle(), s?.omitUnread ? 0 : moduleUnread[activeModule], right);
// Row 0's right label: the Find query while Ctrl+F is on in the list (2026-12-02), else the page's range. Nothing
// while the module strip is open: the strip takes the whole row (Eugene, 2026-12-10: "the entire top row clears").
const rightLabel = (s: SessionMenuScreen) => s.strip !== undefined ? '' : s.find ?? s.count ?? '';
// Row 0's native text left of that label: the button and the centred version; while Find is on the button only, so a
// long label ('Find: survey| · wrapped') never runs into the version (2026-12-02, simulator render). While the module
// strip is open: the strip, fitted to the head container in the glasses' font.
const rowZeroText = (s: SessionMenuScreen) => s.strip !== undefined ? moduleStrip(modules, s.strip)
  : s.find !== undefined || wakeHomeOn() ? rowZeroButton(activeModule, s) : rowZeroHeading(rightLabel(s), s);
const nativeListHead = (s: SessionMenuScreen) => s.strip !== undefined ? rowZeroText(s) : wakeListHeadLeft(s.pickHead ?? rowZeroText(s));
// The strip in a pixel font: fitted to the room row 0's button has in that font (from the button's x to the right
// column's end, fineListBase), measured in the font's own widths, so a narrow font keeps more full names.
function fineStripText(s: SessionMenuScreen, font: FineFont): string {
  const L = fineListLayout(font), measure = fineMeasure(font);
  return stripText(stripLabels(modules, text => measure(text) <= L.right - L.titleX, measure), modules.indexOf(s.strip!));
}
// The rows a list draws: a results list's last row is its status row, the snippet of the row under the cursor.
function shownColumns(s: SessionMenuScreen): SessionColumns[] {
  const columns = s.columns ?? [];
  const tabs = listReaderTabs(s);
  // The Search row while it offers two targets (2026-12-18): the bracket marks the one a tap picks.
  if (s.chatSearchChoice !== undefined && columns[0]) {
    return [{ ...columns[0], title: chatSearchRowTitle(s.chatSearchChoice) }, ...columns.slice(1)];
  }
  if (s.readerTabChoice !== undefined && tabs) {
    const title = buildReaderTabRow(tabs, s.readerTabChoice, { saved: 0 }, s.fine ?? 'native', {}, true);
    return [{ ...columns[0], title }, ...columns.slice(1)];
  }
  if (!s.statusRow || !columns.length) return columns;
  return [...columns.slice(0, -1), { marker: '', title: s.statusRow(s.selected ?? 0), right: '' }];
}
// A heading is never the cursor. selected < 0 means no cursor (a list that is only headings).
const listRowSelectable = (s: SessionMenuScreen, i: number) => i >= 0 && i < s.items.length && !s.headings?.includes(i);
function nearestSelectableRow(s: SessionMenuScreen, at: number): number {
  if (at < 0 || listRowSelectable(s, at)) return at;
  for (let d = 1; d <= s.items.length; d++) {
    if (listRowSelectable(s, at + d)) return at + d;
    if (listRowSelectable(s, at - d)) return at - d;
  }
  return -1;
}
function snapListCursor(s: SessionMenuScreen) {
  if (typeof s.selected !== 'number' || s.selected < 0) return;
  const next = nearestSelectableRow(s, s.selected);
  if (next === s.selected) return;
  s.selected = next;
  s.paintedSelection = next;
}

// ---- Lists in the list font (2026-11-30) ----
// What a pixel-font list shows: row 0 and the rows of a module list, or a picker's rows.
function fineListModel(s: SessionMenuScreen, numbered?: WakeListNumbers): FineList {
  if (s.module || s.pickHead) return {
    // The module strip in the button's place, alone on row 0 (no version, no count, no toast).
    head: s.strip !== undefined && !s.pickHead ? { button: fineStripText(s, s.fine!), title: '', count: '' }
      : { button: wakeHead(wakePixelButton(s.pickHead ?? rowZeroButton(activeModule, s), s.fine!), numbered?.rows.get(0)), title: s.pickHead || s.find !== undefined || wakeHomeOn() ? '' : rowZeroTitle(), count: s.toast ?? rightLabel(s) },
    // columns[i] is screen row i + 1 (row 0 is the head); headings index screen rows.
    rows: shownColumns(s).map((row, i) => ({ ...row, heading: !!s.headings?.includes(i + 1),
      title: wakeRowTitle(s, i + 1, row.title, numbered) })),
  };
  return { items: true, rows: s.items.map((title, i) => ({ title: wakeRowTitle(s, i, title, numbered), heading: !!s.headings?.includes(i) })) };
}
// The tiles for the list's current state. The rows' text is drawn once per content (fineListBase,
// kept on the screen); a cursor move or a dot step only draws '>' and the dots over a copy of it.
function fineListScreenTiles(s: SessionMenuScreen): number[][] {
  const model = fineListModel(s);
  const key = JSON.stringify([s.fine, model]);
  if (s.fineBase?.key !== key) s.fineBase = { key, pixels: fineListBase(model, s.fine!) };
  let tiles = fineListTiles(model, s.fine!, INK_MAX, s.selected ?? 0, s.menuFrame ?? 0, s.fineBase.pixels);
  if (wakeHomeOn() && wakeWord.phase() === 'listening' && (s.module || s.pickHead) && !hideListWakeHome(s)) {
    const label = wakeStandbyForRoom(WAKE_HOME_LIST_PIXEL.width - 4, fineMeasure(s.fine!));
    tiles = paintPixelListWakeHome(tiles, s.fine!, label, inkByte(INK_MAX), true);
  }
  return glassTiles(tiles);
}
// Every list tile write goes through this queue, so a write never overtakes an older one of the same
// tile, and the next list's comparison sees what the glasses will show.
let listTileWrites: Promise<unknown> = Promise.resolve();
// Send the tiles whose pixels differ from what the glasses show; the count sent (0: nothing changed).
// The tiles are drawn when the write's turn comes, so queued swipes coalesce into the newest cursor.
// Throws when the glasses reject a tile.
function paintFineList(s: SessionMenuScreen): Promise<number> {
  if (wakePrompt?.owner === s && !wakePrompt.dispatching) return Promise.resolve(0);
  const run = listTileWrites.then(async () => {
    if (current !== s || !s.fine) return 0;
    const mounted = glassesState.items;
    const t0 = Date.now();
    // What a swipe, a dot step, a toast, a module switch or a strip move on row 0 changes.
    const state = () => `${s.selected ?? 0}|${s.menuFrame ?? 0}|${s.toast ?? ''}|${s.find ?? ''}|${activeModule}|${s.strip ?? ''}|${s.readerTabChoice ?? ''}|${s.chatSearchChoice ?? ''}|${hideListWakeHome(s)}|${inkLevel}`;
    let drawn = state();
    let tiles = fineListScreenTiles(s);
    // The cursor's tile first: the left tile of the half its row is in (no row crosses y 144).
    const { top, line } = fineListLayout(s.fine);
    const tileOrder = () => {
      const cursorTile = top + (s.selected ?? 0) * line < SCREEN_HALF ? 0 : 2;
      return [cursorTile, ...FINE_TILE_IDS.keys()].filter((i, at, all) => all.indexOf(i) === at);
    };
    let order = tileOrder();
    let sent = 0;
    for (let k = 0; k < order.length; k++) {
      const i = order[k];
      if (current !== s || mounted !== glassesState.items) break;
      // A swipe or a dot step arrived during the previous write: the rest of the old drawing is
      // dropped, not sent; draw the newest state and send what differs from the glasses (2026-11-30).
      if (state() !== drawn) { drawn = state(); tiles = fineListScreenTiles(s); order = tileOrder(); k = -1; continue; }
      const before = s.tiles?.[i];
      if (before && before.length === tiles[i].length && before.every((v, p) => v === tiles[i][p])) continue;
      const tile = FINE_TILE_IDS[i];
      const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.containerID, containerName: tile.containerName, imageData: tiles[i] }), mounted);
      if (result === undefined) continue;
      if (result !== ImageRawDataUpdateResult.success) {
        (s.tiles ??= [])[i] = []; // unknown now: sent again next time
        throw new Error(`Glasses rejected list tile ${i + 1} (${result}).`);
      }
      (s.tiles ??= [])[i] = tiles[i];
      sent++;
    }
    if (sent) diag(`List (${s.fine}): ${sent} tile(s) in ${Date.now() - t0} ms`);
    return sent;
  });
  listTileWrites = run.catch(() => {});
  return run;
}
// The mounted page can take the next list without a rebuild: both are tile lists in the same font
// with the same long-press menu, and every tile of the mounted one has been written.
function sameFineListPage(previous: Screen | null, next: SessionMenuScreen): boolean {
  if (previous?.kind !== 'list' || !previous.fine || previous.fine !== next.fine || previous.tiles?.length !== FINE_TILE_IDS.length) return false;
  if (previous.tiles.some(tile => !tile?.length)) return false;
  const menu = (s: SessionMenuScreen) => JSON.stringify((s.menuActions ?? []).map(action => [action.id, action.label]));
  return menu(previous) === menu(next);
}

function twoColColumnText(screen: SessionMenuScreen, col: 0 | 1, selected = screen.selected || 0, numbered?: WakeListNumbers) {
  const leftRows = screen.twoColLeftRows ?? 0;
  const choices = screen.items.slice(1);
  const start = col === 0 ? 0 : leftRows;
  const end = col === 0 ? Math.min(leftRows, choices.length) : choices.length;
  const maxW = col === 0 ? 276 : 280;
  const rows: string[] = [];
  for (let i = start; i < end; i++) {
    const label = wakeRowTitle(screen, i + 1, choices[i], numbered);
    rows.push(clipToWidth(`${i + 1 === selected ? '> ' : '   '}${label}`, maxW, glassWidth));
  }
  return rows.length ? rows.join('\n') : ' ';
}

function compatibilityMenu(screen: SessionMenuScreen, menu: object) {
  // Pickers fit ten 27px rows in the body, including any heading.
  const picker = explicitPicker(screen);
  const plain = plainList(screen);
  const saved = screen.dimmingSaved;
  if (screen.twoColLeftRows !== undefined) {
    const withWake = wakeHomeOn();
    const leftText = twoColColumnText(screen, 0);
    const rightText = twoColColumnText(screen, 1);
    screen.paintedCursor = leftText;
    screen.paintedRightCol = rightText;
    return { containerTotalNum: 4, ...menu, textObject: [
      new TextContainerProperty({ ...HEAD,
        ...(withWake ? { xPosition: 28, yPosition: 0, width: WAKE_LIST_HOME.xPosition - 32, height: 28 }
          : { xPosition: 0, yPosition: PICKER_TOP, width: 576, height: 28 }),
        content: clipToWidth(screen.title.trim() || screen.items[0] || ' ', withWake ? WAKE_LIST_HOME.xPosition - 34 : 570, glassWidth),
        isEventCapture: 0, zOrderIndex: 1 }),
      new TextContainerProperty({ ...BODY, xPosition: 0, yPosition: 32, width: 284, height: 252,
        content: leftText, isEventCapture: 0, zOrderIndex: 2 }),
      new TextContainerProperty({ ...PICKER_RIGHT, content: rightText, isEventCapture: 0, zOrderIndex: 3 }),
      new TextContainerProperty({ containerID: 3, containerName: 'menu-input', xPosition: 0, yPosition: 0,
        width: 576, height: 288, content: ' ', isEventCapture: 1, zOrderIndex: 0 }),
    ] };
  }
  // The native font can omit ✓. Put the bitmap beside the saved label, even as the cursor moves.
  const imageObject = saved === undefined ? undefined : [new ImageContainerProperty({ ...DIMMING_CHECK,
    xPosition: (saved > DIMMING_LEFT_ROWS ? BODY.width / 2 : 0) + glassWidth('   ' + screen.items[saved]) + 6,
    yPosition: PICKER_TOP + (1 + (saved - 1) % DIMMING_LEFT_ROWS) * PICKER_ROW_HEIGHT,
    zOrderIndex: 3,
  })];
  const actionHeader = wakeHomeOn() && screen.dimmingSaved === undefined && (picker || plain);
  const headText = actionHeader
    ? clipToWidth(screen.title.trim() || tr('readerMoreActions'), WAKE_LIST_HOME.xPosition - 34, glassWidth)
    : plain ? clipBytes(screen.title, TEXT_BYTES) : ' ';
  return { containerTotalNum: imageObject ? 4 : 3, ...menu, ...(imageObject ? { imageObject } : {}), textObject: [
    new TextContainerProperty({ ...HEAD, ...(actionHeader ? { xPosition: 28, width: WAKE_LIST_HOME.xPosition - 32, height: 28 } : { height: plain ? HEAD.height : 28 }),
      content: headText, isEventCapture: 0, ...(imageObject ? { zOrderIndex: 1 } : {}) }),
    new TextContainerProperty({ ...BODY, ...(actionHeader ? { yPosition: 32, height: 252 } : picker ? { yPosition: PICKER_TOP, height: 280 } : plain ? {} : { yPosition: 0, height: 288 }),
      content: compatibilityText(screen), isEventCapture: 0,
      ...(imageObject ? { zOrderIndex: 2 } : {}) }),
    new TextContainerProperty({ containerID: 3, containerName: 'menu-input', xPosition: 0, yPosition: 0,
      width: 576, height: 288, content: ' ', isEventCapture: 1, ...(imageObject ? { zOrderIndex: 0 } : {}) }),
  ] };
}
const plainListRows = Math.floor(BODY.height / PICKER_ROW_HEIGHT);
const plainListStart = (at: number) => Math.floor(Math.max(0, at) / plainListRows) * plainListRows;
function compatibilityText(screen: SessionMenuScreen, selected = screen.selected || 0, numbered?: WakeListNumbers) {
  if (screen.dimmingSaved !== undefined) {
    const [title, ...choices] = screen.items;
    // Three spaces have the same advance as the cursor plus a space.
    const entry = (i: number) => (i + 1 === selected ? '> ' : '   ') + wakeRowTitle(screen, i + 1, choices[i], numbered);
    const spaceWidth = glassWidth(' ');
    const rows = choices.slice(0, DIMMING_LEFT_ROWS).map((_, i) => {
      const left = entry(i);
      const right = i + DIMMING_LEFT_ROWS;
      if (right >= choices.length) return left;
      // Native glyph widths vary. Pad to the midpoint using measured advances.
      const spaces = Math.max(1, Math.round((BODY.width / 2 - glassWidth(left)) / spaceWidth));
      return left + ' '.repeat(spaces) + entry(right);
    });
    return [title, ...rows, tr('extraDimmingNativeHint')].join('\n');
  }
  // Section headings sit flush left without a cursor column.
  if (plainList(screen)) {
    const first = plainListStart(selected);
    return screen.items.slice(first, first + plainListRows).map((item, row) =>
      clipToWidth(`${row + first === selected ? '>' : ' '} ${clipBytes(wakeRowTitle(screen, row + first, item, numbered), LIST_ITEM_BYTES).replace(/\s+/g, ' ')}`, BODY.width - 12, glassWidth)).join('\n');
  }
  return screen.items.map((item, i) => {
    if ((screen.module || screen.pickHead) && i === 0) {
      const label = wakeHead(screen.pickHead ?? rowZeroText(screen), numbered?.rows.get(0));
      const left = `${!screen.pickHead && i === selected ? '>' : ' '} ${label}`;
      return left + nativeRight(rightLabel(screen), 576 - glassWidth(left));
    }
    if (i === 1 && listReaderTabs(screen)) {
      return `${i === selected ? '>' : ' '} ${wakeRowTitle(screen, i, shownColumns(screen)[0].title, numbered)}`;
    }
    // A results list's status row: the snippet of the row under the cursor (2026-12-02).
    if (screen.statusRow && i === screen.items.length - 1) return `  ${clipBytes(screen.statusRow(selected), 46)}`;
    const title = wakeRowTitle(screen, i, item, numbered);
    return screen.headings?.includes(i) ? clipBytes(title, 48) : `${i === selected ? '>' : ' '} ${clipBytes(title, numbered?.tabs.size && i === 1 ? TEXT_BYTES : 48)}`;
  }).join('\n');
}
// Email loading rows (Eugene, 2026-11-27: "show a animated loading screen ... so ppl know it's
// working"): the same dot that moves in the gutter of a busy Coding session, 500 ms a step.
// In a pixel-font list each step is a tile write (about 185 ms on the G2 by the published host-call
// timings, against about 83 ms for the native cursor text), and a swipe waits behind one in flight:
// there the dot steps once a second, half the writes (coordinator, 2026-11-30: option B). Native
// text keeps 500 ms. 0 here draws a still dot in pixel lists and no step is written (option C, if
// the G2 check finds swipes slow).
const PIXEL_LIST_DOT_MS = 1000;
const dotStep = (screen: SessionMenuScreen) => screen.fine ? PIXEL_LIST_DOT_MS : 500;
function syncLoadingDots(screen: SessionMenuScreen) {
  clearInterval(menuAnimation);
  menuAnimation = undefined;
  if (screen.compat || !screen.columns?.some(row => row.busy) || !dotStep(screen)) return;
  screen.menuFrame ??= 0;
  menuAnimation = setInterval(() => {
    if (current !== screen || screen.paging) return;
    screen.menuFrame = ((screen.menuFrame || 0) + 1) % MENU_DOTS.length;
    if (!screen.cursorWriting) sessionCursorWrites = updateSessionCursor(screen);
  }, dotStep(screen));
}
function startMenuSpinner(screen: SessionMenuScreen) {
  let polling = false;
  screen.menuFrame = 0;
  screen.paintedCursor = menuCursorText(screen.columns!, screen.selected || 0);
  if (dotStep(screen)) menuAnimation = setInterval(() => {
    if (current !== screen || screen.paging) return;
    screen.menuFrame = ((screen.menuFrame || 0) + 1) % 3;
    if (!screen.cursorWriting) sessionCursorWrites = updateSessionCursor(screen);
  }, dotStep(screen));
  menuPoll = setInterval(async () => {
    if (polling || current !== screen || screen.paging) return;
    polling = true;
    try {
      const latest = await api.threads();
      if (current !== screen || screen.paging) return;
      for (const row of screen.columns!) {
        if (!row.handle) continue;
        // A session that finishes while the list is open turns '/' (unread) here.
        const t = latest.find(x => x.handle === row.handle);
        row.busy = t?.state === 'busy'; row.marker = t ? readMarker(t, codingSeen) : '?';
      }
      // Row 0's unread count follows (the list's sessions on other pages included).
      const unread = codingUnread(codingThreads(latest, viewOrigin, viewProvider, viewWorkspaces));
      if (unread !== moduleUnread.coding && activeModule === 'coding' && !modulePending) {
        moduleUnread.coding = screen.unread = unread;
        // Pixel lists draw row 0 with the cursor's tile (below); native text rewrites row 0.
        if (!screen.fine) paintModuleHeading(screen, moduleRevision);
      }
      if (!screen.cursorWriting) sessionCursorWrites = updateSessionCursor(screen);
    } catch (e) { diag((e as Error).message); }
    finally { polling = false; }
  }, 3000);
}
async function updateSessionCursor(screen: SessionMenuScreen) {
  if (wakePrompt?.owner === screen && !wakePrompt.dispatching) return;
  if (screen.cursorWriting) return;
  screen.cursorWriting = true;
  try {
    // A pixel-font list: the tiles that changed (one for a move within a half of the screen), drawn
    // again while swipes or dot steps arrived during the write.
    if (screen.fine) { while (current === screen && await paintFineList(screen) > 0) { /* newer state: paint again */ } return; }
    // Coalesce rapid swipes to the newest position instead of queuing redraws.
    while (current === screen) {
      const selected = screen.selected || 0;
      if (screen.compat && screen.twoColLeftRows !== undefined) {
        if (screen.paintedSelection === selected) break;
        const leftContent = twoColColumnText(screen, 0, selected);
        const rightContent = twoColColumnText(screen, 1, selected);
        if (leftContent !== screen.paintedCursor) {
          if (!await upgradeText(new TextContainerUpgrade({ containerID: BODY.containerID, containerName: BODY.containerName, content: leftContent }))) {
            throw new Error('Session menu text update rejected');
          }
          screen.paintedCursor = leftContent;
        }
        if (current === screen && rightContent !== screen.paintedRightCol) {
          if (!await upgradeText(new TextContainerUpgrade({ containerID: PICKER_RIGHT.containerID, containerName: PICKER_RIGHT.containerName, content: rightContent }))) {
            throw new Error('Session menu text update rejected');
          }
          screen.paintedRightCol = rightContent;
        }
        screen.paintedSelection = selected;
        continue;
      }
      const content = screen.compat ? compatibilityText(screen) : menuCursorText(screen.columns!, selected, screen.menuFrame || 0);
      // A results list (2026-12-02): its status row (in the body's text) follows the cursor, after the cursor.
      const status = screen.statusRow && !screen.compat ? menuNativeText(shownColumns(screen)) : undefined;
      if (screen.compat ? screen.paintedSelection === screen.selected : screen.paintedCursor === content && (status === undefined || screen.paintedStatus === status)) break;
      if (screen.compat || screen.paintedCursor !== content) {
        const accepted = await upgradeText(new TextContainerUpgrade(screen.compat
          ? { containerID: BODY.containerID, containerName: BODY.containerName, content: compatibilityText(screen, selected) }
          : { containerID: MENU_CURSOR.containerID, containerName: MENU_CURSOR.containerName, content }));
        if (!accepted) throw new Error('Session menu text update rejected');
        screen.paintedSelection = selected;
        screen.paintedCursor = content;
      }
      if (status !== undefined && screen.paintedStatus !== status && current === screen) {
        if (!await upgradeText(new TextContainerUpgrade({ containerID: MENU_LEFT.containerID, containerName: MENU_LEFT.containerName, content: status }))) throw new Error('Session menu text update rejected');
        screen.paintedStatus = status;
      }
    }
  } catch (e) { diag((e as Error).message); }
  finally { screen.cursorWriting = false; }
}

function cancelModuleSwitch() {
  if (moduleTimer !== undefined) clearTimeout(moduleTimer);
  moduleTimer = undefined;
  modulePending = false;
  moduleRevision++;
}

function showModule(mounted?: SessionMenuScreen, opening = false) {
  if (activeModule === 'markets') return opening ? refreshMarkets(mounted) : marketsHome(undefined, undefined, mounted);
  if (activeModule === 'ai') return aiHome(undefined, undefined, mounted);
  if (activeModule === 'reader') return readerHome(undefined, undefined, mounted);
  if (activeModule === 'chat') return chatHome(undefined, undefined, mounted);
  if (activeModule === 'email') return mailHome(undefined, undefined, mounted);
  return home(undefined, undefined, mounted);
}

function selectModule(next: GlassModule) {
  // A module opened by hand (not by a voice dispatch) right after a missed command is what that command meant.
  if (!wakePrompt?.dispatching) mishearings.resolved(next, 'tap');
  cancelModuleSwitch();
  if (next !== 'markets') marketPrefetcher.stop();
  activeModule = next;
  if (next !== 'chat') clearChatSearch();
  modulePending = true;
  const store = prefs;
  moduleStorageWrites = moduleStorageWrites.then(async () => { await store.set('module', next); }).catch(e => diag((e as Error).message));
  phone?.render();
  return moduleRevision;
}

// The row-0 write waiting in sessionCursorWrites, if any. It reads row 0's state when its turn comes, so a request for
// the same page and revision while it waits joins it (quick swipes along the strip send one write, not one each, and a
// pick does not wait behind writes of positions already passed). count: it writes the right label too.
let headWrite: { screen: SessionMenuScreen; revision: number; count: boolean } | null = null;
// withCount: row 0's right label too (MENU_COUNT), when the module strip opened or closed: the strip clears it and
// takes the whole row. A move along the strip or a new module's button rewrites the head container only.
function paintModuleHeading(screen: SessionMenuScreen, revision: number, withCount = false) {
  if (wakeOwnsTargets(screen)) return;
  // A pixel-font list draws row 0 from activeModule: its tile is drawn again with the cursor's.
  if (screen.fine) { if (!screen.cursorWriting) sessionCursorWrites = updateSessionCursor(screen); return; }
  if (headWrite?.screen === screen && headWrite.revision === revision) { headWrite.count ||= withCount; return; }
  const job = headWrite = { screen, revision, count: withCount };
  sessionCursorWrites = sessionCursorWrites.then(() => queueWakeCaption(async () => {
    if (headWrite === job) headWrite = null;
    const valid = () => current === screen && revision === moduleRevision && !wakeOwnsTargets(screen);
    if (!valid()) return;
    const home = glassesState.items.find(item => item.kind === 'text' && item.name === WAKE_LIST_HOME.containerName);
    // Clear the mounted overlay before the strip occupies its pixels. Restore it only after the strip is gone.
    if (hideListWakeHome(screen) && !await writeWakeHome(home, ' ')) return;
    if (!valid()) return;
    const container = screen.compat ? BODY : HEAD;
    if (!await upgradeText(new TextContainerUpgrade({ containerID: container.containerID, containerName: container.containerName,
      content: screen.compat ? compatibilityText(screen) : nativeListHead(screen) }))) return;
    // The compact menu draws row 0 and its label in one body text, written just above.
    if (job.count && !screen.compat && valid()) await upgradeText(new TextContainerUpgrade({ containerID: MENU_COUNT.containerID, containerName: MENU_COUNT.containerName,
      content: nativeRight(rightLabel(screen), MENU_COUNT.width) }));
    if (job.count && valid() && !wakeCaption && !hideListWakeHome(screen)) await writeWakeHome(home, wakeInitialHomeContent(screen));
  }));
}

// ---- The module strip (Eugene, 2026-12-10) ----
// A click on row 0 of a module list (or Enter there) opens it: row 0 shows every offered module in the phone bar's
// order with the one on screen bracketed. A swipe forward (or Right, Down, j) moves the brackets one module right, a
// swipe back one left, wrapping at the ends; the list's own cursor stays on row 0 and nothing is read from the bridge.
// A click on another module switches to it as the phone bar does (its list at its kept page and row); a click on the
// module already on screen, a double-click or Esc closes the strip and row 0 is as before. The swipes reach the app in
// every list layout: a module list is never a firmware list (native text, the compact menu and the pixel fonts all
// take the swipes in one blank event-capturing text container and draw the cursor themselves), so no page is redrawn.
function openStrip(screen: SessionMenuScreen) {
  // One module: nothing to choose (a click on row 0 did nothing then before the strip, too).
  if (modules.length < 2 || current !== screen || !screen.module || modulePending) return;
  screen.strip = modules.includes(activeModule) ? activeModule : modules[0];
  if (wakeCaption) void clearWakeCaption();
  paintModuleHeading(screen, moduleRevision, true);
}
function moveStrip(screen: SessionMenuScreen, step: -1 | 1) {
  if (screen.strip === undefined) return;
  screen.strip = stepModule(modules, screen.strip, step);
  paintModuleHeading(screen, moduleRevision);
}
// Back to row 0 as it was: the module button, the version and the range (or Find's label).
function closeStrip(screen: SessionMenuScreen) {
  if (screen.strip === undefined) return;
  screen.strip = undefined;
  paintModuleHeading(screen, moduleRevision, true);
}
function pickStrip(screen: SessionMenuScreen) {
  const chosen = screen.strip;
  if (chosen === undefined) return;
  if (chosen === activeModule || !modules.includes(chosen)) { closeStrip(screen); return; }
  // choosePhoneModule closes the strip and paints the chosen module's button at once, then shows its list.
  void choosePhoneModule(chosen);
}

// Reader row 1 uses the same gestures as row 0. Only the bracket moves until a tab is picked.
const listReaderTabs = (screen: SessionMenuScreen) => (screen.columns?.[0] as ListColumns | undefined)?.readerTabs;
const stripOpen = (screen: SessionMenuScreen) => screen.strip !== undefined || screen.readerTabChoice !== undefined || screen.chatSearchChoice !== undefined;

function paintReaderTabStrip(screen: SessionMenuScreen) {
  const revision = moduleRevision;
  sessionCursorWrites = sessionCursorWrites.then(async () => {
    if (current !== screen || revision !== moduleRevision) return;
    if (screen.fine) { await paintFineList(screen); return; }
    const container = screen.compat ? BODY : MENU_LEFT;
    const content = screen.compat ? compatibilityText(screen) : menuNativeText(shownColumns(screen));
    await upgradeText(new TextContainerUpgrade({ containerID: container.containerID, containerName: container.containerName, content }));
  }).catch(e => diag((e as Error).message));
}

function closeReaderTabStrip(screen: SessionMenuScreen) {
  if (screen.readerTabChoice === undefined) return;
  screen.readerTabChoice = undefined;
  paintReaderTabStrip(screen);
}

function moveListStrip(screen: SessionMenuScreen, step: -1 | 1) {
  // Two targets: any swipe goes to the other one.
  if (screen.chatSearchChoice !== undefined) {
    screen.chatSearchChoice = screen.chatSearchChoice === 'search' ? 'clear' : 'search';
    paintReaderTabStrip(screen);
    return;
  }
  const tabs = listReaderTabs(screen);
  if (screen.readerTabChoice === undefined || !tabs) { moveStrip(screen, step); return; }
  screen.readerTabChoice = stepReaderTab(tabs, screen.readerTabChoice, step);
  paintReaderTabStrip(screen);
}

function closeChatSearchChoice(screen: SessionMenuScreen) {
  if (screen.chatSearchChoice === undefined) return;
  screen.chatSearchChoice = undefined;
  paintReaderTabStrip(screen);
}

function closeListStrip(screen: SessionMenuScreen) {
  closeChatSearchChoice(screen);
  closeStrip(screen);
  closeReaderTabStrip(screen);
}

function pickListStrip(screen: SessionMenuScreen) {
  const target = screen.chatSearchChoice;
  if (target !== undefined) {
    screen.chatSearchChoice = undefined;
    if (target === 'clear') clearChatSearchNow(screen);
    else { paintReaderTabStrip(screen); chatSearchDictate(false); }
    return;
  }
  const tab = screen.readerTabChoice;
  if (tab === undefined) { pickStrip(screen); return; }
  closeReaderTabStrip(screen);
  if (tab === readerTab) return;
  screen.paging = true;
  void selectReaderTab(tab).catch(e => diag((e as Error).message)).finally(() => { screen.paging = false; });
}

function finishModuleSwitch(owner: Screen | null, revision: number) {
  return trackWakePage(loadModuleSwitch(owner, revision));
}

async function loadModuleSwitch(owner: Screen | null, revision: number) {
  await sessionCursorWrites;
  if (current !== owner || revision !== moduleRevision) return;
  try {
    const { page, cursor } = positions[activeModule];
    const cached = moduleCache.get(activeModule);
    if (cached?.page === page) {
      const mounted = await showModuleList(activeModule, page, cursor, cached.content);
      if (current !== mounted || revision !== moduleRevision) return;
      modulePending = false;
      await showModule(mounted, true);
    } else await showModule(undefined, true);
  } finally {
    if (revision === moduleRevision) {
      modulePending = false;
      await paintWakeSteadyHome();
    }
  }
}

// The phone bar, Ctrl+1..5, the command palette and a pick in the module strip. Any of them closes the strip: the
// module chosen is drawn on row 0 at once, then its list. The right label the strip cleared stays blank until that
// list is drawn (the old module's range would be wrong, and one write less keeps the switch quick).
async function choosePhoneModule(next: GlassModule) {
  const owner = current;
  // On the HUD: open the module, also the one last open (a list switch would see no change and stay on the HUD).
  if (owner?.kind === 'text' && owner.hud) { void screenTimeout.activity(); return openFromHud(next); }
  const strip = owner?.kind === 'list' && owner.strip !== undefined;
  if (owner?.kind === 'list') owner.strip = undefined;
  if (!modules.includes(next) || (next === activeModule && !modulePending)) {
    // The module already on screen: no switch; an open strip closes and row 0 is as before.
    if (strip && owner?.kind === 'list') { void screenTimeout.activity(); paintModuleHeading(owner, moduleRevision, true); }
    return;
  }
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  const revision = selectModule(next);
  if (owner?.kind === 'list' && owner.module) paintModuleHeading(owner, revision);
  await finishModuleSwitch(owner, revision).catch(e => diag((e as Error).message));
}

// Tab / Shift+Tab step through the offered modules in strip order. Paint the button now and load the list 400 ms later.
function cycleModule(screen: SessionMenuScreen, step: -1 | 1) {
  const strip = screen.strip !== undefined;
  screen.strip = undefined;
  const next = step === 1 ? nextModule(modules, activeModule) : stepModule(modules, activeModule, step);
  if (next === activeModule) { if (strip) paintModuleHeading(screen, moduleRevision, true); return; }
  const revision = selectModule(next);
  paintModuleHeading(screen, revision, strip);
  moduleTimer = setTimeout(() => {
    moduleTimer = undefined;
    if (screen.module === activeModule && activeModule !== 'markets' && moduleCache.has(activeModule)) {
      modulePending = false;
      void paintWakeSteadyHome();
      return;
    }
    void finishModuleSwitch(screen, revision).catch(e => diag((e as Error).message));
  }, 400);
}

// 'Font: Terminus 6x12' in a module list's long-press menu: the label the reader menu uses (it fits
// the ~210 px menu row in every language, tests/ui-languages.test.mjs), naming the menu font. In a
// list's menu it is the menu font, in the reader's menu the reader font; the phone, which shows both,
// names them 'Menu font' and 'Reader font'.
const LIST_FONT_ACTION = 1004;
const LIST_DIMMING_ACTION = 1006;
// `after` draws the list the menu came from: showModule for a module list, the list's own redraw for a News or
// library list (2026-12-07, Eugene: every newspaper submenu offers the fonts), so a choice or a back-out returns to
// the same list, page and row.
function listFontAction(after: () => unknown = showModule) {
  const name = listText === 'native' ? nativeLabel() : fineMenuLabel(listText);
  return { id: LIST_FONT_ACTION, label: tr('usingFont', name), run: (up?: Up) => openListFonts(up, after) };
}
// The same two long-press rows for a pickHead list of articles or documents. `redraw(row)` shows the list again with
// the row the cursor was on. A font change can change the page size: `repage` keeps the same item under the cursor.
function withListMenu<T extends Extract<Screen, { kind: 'list' }>>(screen: T, redraw: (row: number) => unknown): T {
  const again = () => redraw(screen.selected ?? 1);
  screen.listRedraw = again;
  screen.menuActions = [...(screen.menuActions ?? []), listFontAction(again), extraDimmingAction(LIST_DIMMING_ACTION, again)];
  return screen;
}
function repage(page: number, row: number, oldSize: number, newSize: number, first = 1) {
  if (row < first || oldSize === newSize || oldSize < 1 || newSize < 1) return { page, row };
  const index = page * oldSize + (row - first);
  return { page: Math.floor(index / newSize), row: first + index % newSize };
}
// Compare fonts for the menu font: the reader's comparison page (Native first, then the pixel fonts
// largest first, the '>' on the menu font). A swipe moves the '>', a click uses the font and shows the
// list in it, a double-click goes back unchanged (to the Ctrl+, list when that opened the page).
function openListFonts(up?: Up, after: () => unknown = showModule) {
  const back = () => { void Promise.resolve(up ? up() : after()).catch(e => diag((e as Error).message)); };
  const compareSelected = listText === 'native' ? 0 : FONTS_BY_SIZE.indexOf(listText) + 1;
  const screen: TextScreen = { kind: 'text', title: ' ', text: '', fine: listText === 'native' ? smallFont : listText, comparison: 'fonts', listFonts: true, compareSelected, onBack: back };
  let choosing = false;
  screen.onClick = () => {
    if (choosing || current !== screen) return;
    choosing = true;
    const i = screen.compareSelected ?? 0;
    void setListText(i === 0 ? 'native' : FONTS_BY_SIZE[i - 1])
      .then(() => { if (current === screen) return after(); })
      .catch(e => diag((e as Error).message)).finally(() => { choosing = false; });
  };
  return show(screen);
}
// Remap the saved position by absolute item index, as Coding does, then discard the old layouts.
async function setListText(mode: ReaderText) {
  if (mode !== 'native' && !FINE_FONTS.includes(mode)) return;
  const store = prefs;
  await store.set(LIST_TEXT_KEY, mode);
  if (store !== prefs) return;
  const before = listText;
  listText = mode;
  phone?.render();
  if (before === mode) return;
  listFontRevision++;
  moduleCache.clear();
  function resize(module: GlassModule, stride: ListStride, size: number) {
    const { page, cursor } = positions[module];
    const { first } = stride;
    const index = page * stride.size + Math.max(0, cursor - first);
    positions[module] = { page: Math.floor(index / size), cursor: cursor < first ? cursor : first + index % size };
    moduleStrides[module] = { ...stride, size };
  }
  resize('coding', { size: codingPageSize(before), limit: Infinity, first: codingFirstRow() }, codingPageSize(mode));
  const email = moduleStrides.email;
  if (email) resize('email', email, Math.min(email.limit, listRows(mode) - email.first));
  const chat = moduleStrides.chat;
  if (chat) resize('chat', chat, Math.min(chat.limit, listRows(mode) - chat.first));
  const reader = moduleStrides.reader;
  if (reader) resize('reader', reader, Math.min(reader.limit, readerPageSize(mode), listRows(mode) - reader.first));
  const ai = moduleStrides.ai;
  if (ai) resize('ai', ai, Math.min(ai.limit, aiPageSize(mode)));
  const markets = moduleStrides.markets;
  if (markets) resize('markets', markets, Math.min(markets.limit, marketsPageSize(mode)));
}

async function showModuleList(module: GlassModule, page: number, selected: number, screen: ModuleListContent, mounted?: SessionMenuScreen) {
  if (mounted && wakeOwnsTargets(mounted)) return mounted;
  // A background refresh must leave the choosing row and the list it belongs to in place.
  if (mounted?.readerTabChoice !== undefined || mounted?.chatSearchChoice !== undefined) return mounted;
  // A list that knows its unread count sets the button's (a loading screen keeps the last one). A list
  // refreshed in place sets it in refreshModuleRows, after reading what the glasses show.
  if (!mounted && screen.unread !== undefined) moduleUnread[module] = screen.unread;
  if (module === 'reader' && screen.mirror) {
    const spec = screen.mirror;
    publishReaderMirror(spec.tab, spec.place, mirrorRows(screen.columns ?? [], { skip: spec.lead, firstItem: screen.firstItem ?? 0,
      itemCount: screen.itemCount ?? 0, items: spec.items, headlines: spec.headlines, papers: spec.papers, paperLabels: spec.paperLabels,
      pick: index => pickFromPhone(() => screen.onPick(index)) }), screen.count ?? '', spec.lead > 0, spec.newsControls);
  }
  const items = [rowZeroButton(module, screen as SessionMenuScreen), ...screen.items];
  // keepRow: a refresh that moved the row under the cursor (the Reader: a new document on top).
  const index = screen.keepRow ?? mounted?.selected ?? selected;
  const cursor = index < 0 ? items.length - 1 : Math.min(index, items.length - 1);
  // The Reader's many list forms (Saved, News feeds and headlines, PC library, phone only) all show their rows as
  // columns: Ask AI reads the item rows there (2026-12-18).
  const askAiPage = screen.askAiPage ?? (module === 'reader' && screen.columns ? () => readerPage(
    screen.columns!.slice(screen.firstItem ?? 0, (screen.firstItem ?? 0) + (screen.itemCount ?? screen.columns!.length))
      .filter(row => row.marker !== '*')
      .map(row => ({ title: row.title, source: row.right.replace(/^\[|\]$/g, '') })), readerTab) : undefined);
  const list: SessionMenuScreen = { ...screen, ...(askAiPage && { askAiPage }), kind: 'list', title: sessionHeading(), module, items, selected: cursor, paintedSelection: cursor,
    // Find (2026-12-02): its label stays in row 0's right column on every page Find shows.
    find: listFinding?.module === module ? listFindLabel(listFinding, listText === 'native' ? undefined : listText) : undefined,
    menuActions: [...(screen.menuActions ?? []), ...(askAiPage ? askAiMenu(() => list, askAiPage) : []), listFontAction(), extraDimmingAction(LIST_DIMMING_ACTION, showModule)],
    onPick: (i) => { if (i === 0) return openStrip(list); if (!modulePending) return screen.onPick(i - 1); } };
  positions[module] = { page, cursor };
  if (screen.stride) moduleStrides[module] = screen.stride;
  if (!mounted) visit({ key: `list:${module}`, label: moduleLabel(module), module, open: () => showModule(undefined, true) }, false);
  if (screen.count !== undefined) moduleCache.set(module, { page, content: screen });
  if (mounted) { await refreshModuleRows(mounted, list, screen.onPick); return mounted; }
  await show(list);
  return list;
}

function refreshModuleRows(mounted: SessionMenuScreen, fresh: SessionMenuScreen, pick: ModuleListContent['onPick']) {
  const revision = moduleRevision;
  const fontRevision = listFontRevision;
  const write = sessionCursorWrites.then(async () => {
    if (current !== mounted || revision !== moduleRevision || fontRevision !== listFontRevision || mounted.paging ||
      mounted.readerTabChoice !== undefined || mounted.chatSearchChoice !== undefined || wakeOwnsTargets(mounted)) return;
    const cursor = Math.min(fresh.keepRow ?? mounted.selected ?? 0, fresh.items.length - 1);
    const onPick = (i: number) => { if (i === 0) openStrip(mounted); else if (!modulePending) pick(i - 1); };
    // Row 0's button takes the fresh unread count (moduleUnread holds what the glasses show until here).
    const takeUnread = () => { if (fresh.unread !== undefined) moduleUnread[mounted.module!] = fresh.unread; };
    if (mounted.fine) {
      // Pixel-font list: take the new rows, then send the tiles whose pixels changed.
      mounted.paging = true;
      try {
        takeUnread();
        Object.assign(mounted, { ...fresh, selected: cursor, paintedSelection: cursor, compat: false, menuFrame: mounted.menuFrame,
          fine: mounted.fine, tiles: mounted.tiles, fineBase: mounted.fineBase, toast: mounted.toast, onPick });
        positions[mounted.module!].cursor = cursor;
        phone?.renderLists();
        await paintFineList(mounted);
        if (mounted.module !== 'coding') syncLoadingDots(mounted);
      } catch (error) {
        if (current !== mounted || revision !== moduleRevision) return;
        diag((error as Error).message);
        fresh.selected = fresh.paintedSelection = positions[mounted.module!].cursor = cursor;
        await show(fresh);
      } finally { mounted.paging = false; }
      return;
    }
    const before = moduleRowText(mounted);
    takeUnread();
    // An open module strip stays open across a refresh in place (row 0 keeps the strip, the right label stays blank).
    const after = moduleRowText({ ...fresh, selected: cursor, compat: mounted.compat, menuFrame: mounted.menuFrame, strip: mounted.strip });
    mounted.paging = true;
    try {
      for (const [containerID, containerName, content] of after) {
        if (current !== mounted || revision !== moduleRevision) return;
        if (before.find(row => row[0] === containerID)?.[2] === content) continue;
        if (!await upgradeText(new TextContainerUpgrade({ containerID, containerName, content }))) throw new Error(tr('screenRejected'));
      }
      if (current !== mounted || revision !== moduleRevision) return;
      Object.assign(mounted, { ...fresh, selected: cursor, paintedSelection: cursor, compat: mounted.compat, menuFrame: mounted.menuFrame,
        paintedCursor: menuCursorText(fresh.columns!, cursor, mounted.menuFrame),
        onPick: (i: number) => { if (i === 0) openStrip(mounted); else if (!modulePending) pick(i - 1); } });
      positions[mounted.module!].cursor = cursor;
      phone?.renderLists();
      if (mounted.module !== 'coding') syncLoadingDots(mounted);
    } catch (error) {
      if (current !== mounted || revision !== moduleRevision) return;
      // A rejected update can leave only one column refreshed. Rebuild the
      // complete list before using the new rows' click handlers.
      diag((error as Error).message);
      fresh.selected = fresh.paintedSelection = positions[mounted.module!].cursor = cursor;
      await show(fresh);
    } finally { mounted.paging = false; }
  });
  sessionCursorWrites = write.catch(e => diag((e as Error).message));
  return sessionCursorWrites;
}

// The native containers of a module list and their text; row 0's button carries the unread count
// (moduleUnread), so a refresh in place rewrites it when the count changed.
function moduleRowText(list: SessionMenuScreen): [number, string, string][] {
  if (list.compat) return [[BODY.containerID, BODY.containerName, compatibilityText(list)]];
  return [
    [HEAD.containerID, HEAD.containerName, rowZeroText(list)],
    [MENU_LEFT.containerID, MENU_LEFT.containerName, menuNativeText(list.columns!)],
    [6, 'menu-right', list.columns!.map(row => nativeRight(row.right, MENU_RIGHT.width)).join('\n')],
    [MENU_COUNT.containerID, MENU_COUNT.containerName, nativeRight(rightLabel(list), MENU_COUNT.width)],
    [MENU_CURSOR.containerID, MENU_CURSOR.containerName, menuCursorText(list.columns!, list.selected ?? 0, list.menuFrame)],
  ];
}

// keep (2026-12-02): a session to keep selected after a re-sort (its page and row are found in the new order).
function home(askedPage?: number, askedRow?: number, mounted?: SessionMenuScreen, keep?: string) {
  // The session being left was on screen until now; its output so far counts as read below.
  const leaving = selectedThread?.handle;
  // Agent activity re-sorts the list each time it is read (2026-12-02), never while it is on screen (the
  // 3 s poll only redraws marks). A read that asks for no page or row (back from a session or a picker, a
  // refresh in place) keeps the selected session selected: the one just left, else the one under the
  // cursor. A swipe to another page asks for its page and row; a filter change starts at the top.
  const follow = keep ?? (askedPage === undefined && askedRow === undefined && codingSortNow() === 'activity'
    ? leaving ?? codingCursorHandle() : undefined);
  let page = askedPage ?? positions.coding.page;
  const selected = askedRow ?? positions.coding.cursor;
  selectThread(null);
  return guard(moduleLabel('coding'), async () => {
    const owner = current;
    const revision = moduleRevision;
    const fontRevision = listFontRevision;
    const [allThreads, catalog] = await Promise.all([
      api.threads().catch(e => { if (mounted || current !== owner || revision !== moduleRevision) return null; throw e; }),
      viewWorkspaces.orca?.size || viewWorkspaces.hermes?.size ? api.workspaces().catch(() => undefined) : undefined,
    ]);
    if (!allThreads) return; // The cached rows remain usable during a refresh failure.
    if (current !== owner || revision !== moduleRevision || fontRevision !== listFontRevision) return;
    reconcileSessionFilters(allThreads, catalog);
    const left = leaving ? allThreads.find(t => t.handle === leaving) : undefined;
    setCodingSeen(withBaseline(allThreads, left ? markSeen(left, codingSeen) : codingSeen));
    // The order (2026-12-02): Recent = the bridge's; Agent activity after the read marks above are set, so
    // a finished session just read here leaves the 'finished' class.
    const threads = codingListOf(allThreads);
    for (const t of allThreads) if (t.workspaceId) workspaceNames.set(t.workspaceId, (t.agent === 'hermes' ? t.workspaceLabel : t.workspaceName) || t.workspaceLabel || t.workspaceName || tr('workspaceFallback'));
    const workspaceFilter = workspaceSummary(viewWorkspaces, viewProvider, workspaceNames);
    // The Board action and two filters take the lead rows before sessions.
    const first = codingFirstRow();
    const pageSize = codingPageSize();
    const pageCount = Math.max(1, Math.ceil(threads.length / pageSize));
    // The kept session's page and row.
    const kept = follow ? threads.findIndex(t => t.handle === follow) : -1;
    if (kept >= 0) page = Math.floor(kept / pageSize);
    page = Math.max(0, Math.min(page, pageCount - 1));
    const keepRow = kept >= 0 ? kept - page * pageSize + first : undefined;
    const start = page * pageSize;
    const visible = threads.slice(start, start + pageSize);
    const lead: { columns: SessionColumns; run: () => unknown }[] = [
      ...(codingBoardOffered ? [{ columns: { marker: '*', title: tr('boardTab'), right: '' }, run: () => openCodingBoard(home) }] : []),
      { columns: { marker: '*', title: tr('filterAgent'), right: providerFilterLabel() }, run: () => { enterPage('agents'); return viewOptions(); } },
      { columns: { marker: '*', title: tr('filterWorkspace'), right: `[${workspaceFilter}]` }, run: () => { enterPage('workspaces'); return workspaceOptions(); } },
    ];
    const columns = [...lead.map(action => action.columns), ...visible.map(codingColumns)];
    // Row 0 (2026-11-30): '[Coding {4}]', the sessions of this list marked '/' (unread); '1-7 of 23', this
    // page's sessions of the list. Both count only the sessions the list shows: the Sessions setting
    // (All, Orca Panes, Unattached), then the agent and workspace filters (codingThreads).
    const content: ModuleListContent = { columns, count: rangeLabel(start, visible.length, threads.length),
      pageJump: listPageJump(page, pageSize, threads.length, target => home(target, 1)),
      unread: codingUnread(threads), firstItem: lead.length, itemCount: visible.length,
      // Ask AI (2026-12-18): the sessions on this page (title, agent, model, workspace, state, new output).
      askAiPage: () => codingPage(visible.map(t => ({ title: t.title, agent: t.agent, model: t.model, state: t.state,
        unread: readMarker(t, codingSeen) === '/', workspace: t.workspaceName || t.workspaceLabel, activityAt: t.activityAt }))),
      rowKeys: [...lead.map(() => undefined), ...visible.map(t => t.handle)],
      onPreviousPage: page > 0 ? () => home(page - 1, -1) : undefined,
      onNextPage: page + 1 < pageCount ? () => home(page + 1, 1) : undefined,
      menuActions: [
        { id: 1001, label: tr('refreshSessions'), run: () => home(page, 1) },
        ...(orcaAvailable ? [{ id: 1002, label: tr('menuNewSession'), run: (up?: Up) => { enterPage('newSession', up); return newSession(); } }] : []),
        { id: 1003, label: tr('menuUsage'), run: (up?: Up) => { enterPage('usage', up); return usage(); } },
        // 'Sort: Recent' / 'Sort: Agent activity' (2026-12-02; Eugene: "add that sorting option to the
        // context menu on the G2"): a click selects the other order.
        ...(codingSortBridge ? [{ id: CODING_SORT_MENU_ID, label: sortMenuLabel(codingSort), run: () => changeCodingSort() }] : []),
      ],
      ...(keepRow !== undefined && { keepRow }),
      items: [...lead.map(action => compactRow(action.columns)),
        ...visible.map(t => sessionRow(t.title, t.handle, t.agent, readMarker(t, codingSeen), t.workspaceName, t.worktreeName, t.source))],
      onPick: i => i < lead.length ? lead[i]?.run() : visible[i - lead.length] && thread(visible[i - lead.length]) };
    await showModuleList('coding', page, selected, content, mounted);
    // The kept row places this read's cursor only: a later redraw of the cached page (a module switch back)
    // uses the cursor as it is then.
    delete content.keepRow;
  }, home);
}
// The Coding list's long-press menu row for its order (2026-12-02).
const CODING_SORT_MENU_ID = 1005;
// The sessions the Coding list shows, in its order: the Sessions setting, the agent and workspace filters, then
// Recent or Agent activity. home() reads it, and so do Find and Search (2026-12-02).
const codingListOf = (allThreads: Thread[]) => codingOrder(codingThreads(allThreads, viewOrigin, viewProvider, viewWorkspaces),
  codingSortNow(), t => readMarker(t, codingSeen) === '/');
// A session's row: '[repo/worktree/Agent]' fitted for native text; rightFit lets a pixel font fit it in its own widths.
const codingColumns = (t: Thread): SessionColumns => ({ marker: readMarker(t, codingSeen), title: compactSessionTitle(t.title, t.handle),
  right: sessionAgentLabel(t.workspaceName || '', t.agent, t.worktreeName, t.source), rightFit: sessionAgentFit(t.workspaceName || '', t.agent, t.worktreeName, t.source),
  busy: t.state === 'busy', handle: t.handle });

// The same aligned list renderer as Coding, with its own cursor and page.
// Board navigation never changes the user's saved session filters.
function boardList(title: string, count: string, rows: SessionColumns[], page: number, selected: number,
  onPick: (row: number) => unknown, onBack: () => unknown, redraw: (page: number, row: number) => Promise<void>,
  empty: string, headAction?: () => unknown): SessionMenuScreen {
  const size = listRows() - 1;
  const start = page * size;
  const shown = rows.slice(start, start + size);
  const columns = shown.length ? shown : [{ marker: '', title: empty, right: '' }];
  const head = moduleButton(title);
  const cursor = shown.length ? (selected < 0 ? shown.length : Math.min(selected, shown.length)) : headAction ? 0 : -1;
  return {
    kind: 'list', title, pickHead: head, count, columns, items: [head, ...columns.map(compactRow)],
    headings: [...(headAction ? [] : [0]), ...(shown.length ? [] : [1])],
    selected: cursor, paintedSelection: cursor,
    onPreviousPage: page > 0 ? () => redraw(page - 1, -1) : undefined,
    onNextPage: start + size < rows.length ? () => redraw(page + 1, 1) : undefined,
    onBack: () => { void onBack(); },
    onPick: row => { if (row === 0) void headAction?.(); else if (shown[row - 1]) void onPick(start + row - 1); },
  };
}

async function openCodingBoard(back: () => unknown = home) {
  const owner = current;
  try {
    const board = await api.codingBoard();
    if (current === owner) await showBoardLane(board, 0, 0, 1, back);
  } catch {
    if (current === owner) await show({ kind: 'text', title: tr('boardTab'), text: tr('boardUnavailable'), onBack: () => { void back(); } });
  }
}

async function showBoardLane(board: CodingBoard, index: number, page: number, selected: number, back: () => unknown) {
  const lane = board.lanes[index];
  if (!lane) return;
  const title = boardLaneLabel(lane);
  const rows = lane.cards.map((card): SessionColumns => ({
    marker: card.unread ? '•' : '',
    title: card.name,
    right: [card.agentState === 'waiting' ? '!' : card.agentState === 'working' ? tr('boardWorking') : '', card.project].filter(Boolean).join(' · '),
    busy: card.agentState === 'working',
  }));
  const redraw = (next: number, row: number) => showBoardLane(board, index, next, row, back);
  const lanePicker = (pickerPage = 0, cursor = 1): Promise<void> => show(boardList(tr('boardLane'), '',
    board.lanes.map(item => ({ marker: '', title: boardLaneLabel(item), right: String(item.cards.length) })),
    pickerPage, cursor, next => showBoardLane(board, next, 0, 1, back), () => redraw(page, 0), lanePicker, tr('boardEmpty')));
  const screen = boardList(title, String(rows.length), rows, page, selected,
    n => showBoardSessions(lane.cards[n], () => redraw(page, n % (listRows() - 1) + 1)), back, redraw, tr('boardEmpty'), lanePicker);
  screen.stepBoardLane = async step => {
    const next = index + step;
    if (!board.lanes[next]) return false;
    await showBoardLane(board, next, 0, 1, back);
    return true;
  };
  screen.holdBoardRow = row => {
    const card = row > 0 ? lane.cards[page * (listRows() - 1) + row - 1] : undefined;
    if (card) void showBoardMove(board, card, () => redraw(page, row), back, lane.id === null);
  };
  screen.onHold = () => screen.holdBoardRow?.(screen.selected ?? 0);
  await show(screen);
}

async function showBoardMove(board: CodingBoard, card: BoardCard, returnToCard: () => unknown, back: () => unknown, pinned: boolean) {
  const destinations = board.lanes.filter(lane => lane.movable && lane.id !== null && lane.id !== card.status);
  if (!destinations.length) return;
  let moving = false;
  const chooser = (page = 0, row = 1): Promise<void> => show(boardList(tr('boardMove'), '',
    destinations.map(lane => ({ marker: '', title: boardLaneLabel(lane), right: '' })),
    page, row, async n => {
      const status = destinations[n].id;
      if (moving || status === null) return;
      moving = true;
      const owner = current;
      try {
        await api.moveCodingCard(card.id, status);
        const fresh = await api.codingBoard();
        if (current !== owner) return;
        const destination = fresh.lanes.findIndex(lane => lane.id === (pinned ? null : status));
        await showBoardLane(fresh, Math.max(0, destination), 0, 1, back);
      } catch {
        if (current !== owner) return;
        const refresh = () => { void openCodingBoard(back); };
        await show({ kind: 'text', title: tr('boardTab'), text: tr('boardMoveUnconfirmed'), onBack: refresh, onClick: refresh });
      } finally { moving = false; }
    }, returnToCard, chooser, tr('boardEmpty')));
  await chooser();
}

function showBoardSessions(card: BoardCard, back: () => unknown = home) {
  const owner = current;
  return guard(card.name, async () => {
    const threads = (await api.threads()).filter(row => row.workspaceId === card.id);
    if (current !== owner) return;
    const ordered = codingOrder(threads, codingSortNow(), row => readMarker(row, codingSeen) === '/');
    const draw = (page: number, selected: number): Promise<void> => show(boardList(card.name, String(ordered.length),
      ordered.map(codingColumns), page, selected, n => thread(ordered[n], '', () => draw(page, n % (listRows() - 1) + 1)),
      back, draw, tr('boardNoSessions')));
    await draw(0, 1);
  }, () => { void back(); });
}

// A cold bridge can answer before collecting all rows. Read the same page again in place.
const LIST_RETRY_MS = 1500, LIST_RETRIES = 10;
let mailRetryTimer: ReturnType<typeof setTimeout> | undefined;

// Rows above the threads: the mailbox on screen when there are two or more (a click switches to
// the next one; Eugene, 2026-11-27), then Filter by Label.
function mailLeadRows(mailbox: string, filterColumn: string): SessionColumns[] {
  return [...(mailbox ? [{ marker: '*', title: mailbox, right: '' }] : []), { marker: '*', title: tr('mailFilter'), right: filterColumn }];
}
function pickMailLead(i: number, mailbox: string): boolean {
  if (mailbox && i === 0) { void switchMailbox(); return true; }
  if (i === (mailbox ? 1 : 0)) { enterPage('mailLabels'); void mailLabels(0, 0, true); return true; }
  return false;
}
// The loading screen: the lead rows and a moving-dot row. No count, so it is never cached.
function mailLoadingContent(mailbox: string): ModuleListContent {
  const columns = [...mailLeadRows(mailbox, ''), { marker: '', title: tr('mailLoading'), right: '', busy: true }];
  return { columns, items: columns.map(row => row.title),
    menuActions: [{ id: 1001, label: tr('refresh'), run: () => refreshMailHome() }],
    onPick: i => { pickMailLead(i, mailbox); } };
}

// Glasses: switch to the next mailbox, show its loading row in place at once, then its threads.
// The open's timing starts at the click, so the Diagnostics line counts the loading row's draw too.
async function switchMailbox() {
  const next = mail.nextMailbox();
  const list = current;
  if (!next || list?.kind !== 'list' || list.module !== 'email') return;
  const timing = mailOpenTiming();
  await applyMailFilter(MAIL_ACCOUNTS_KEY, mail.selectMailbox(next), false);
  if (current !== list) return;
  const drawStarted = Date.now();
  await showModuleList('email', 0, 1, mailLoadingContent(mail.mailboxName()), list);
  timing.drawMs += Date.now() - drawStarted;
  if (current === list) await mailHome(0, undefined, list, 0, true, false, timing);
}

// Phone: choose a mailbox; the same refresh path as a label toggle.
async function selectMailAccount(id: string) {
  if (id === mail.currentMailbox()) return;
  await applyMailFilter(MAIL_ACCOUNTS_KEY, mail.selectMailbox(id), true);
}

// loadingShown: the rows on screen are the loading screen, so a failure replaces them.
type MailListResult = Awaited<ReturnType<Mail['list']>>;
// The Email list rows for one page; the screen and the background preload both use it.
function mailListContent(result: MailListResult, page: number, loadingRow: boolean): ModuleListContent {
  const lead = mailLeadRows(result.mailbox, result.filterColumn);
  const columns = [...lead, ...result.items.map(item => mailColumns(item))];
  if (loadingRow) columns.push({ marker: '', title: tr('mailLoadingMore'), right: '', busy: true });
  // firstItem/mailItems: the keyboard acts on the thread under the cursor and j/k in the reader
  // move along these rows. Row 0 (2026-11-30): '[Email {388}]' and '1-8 of 56', the threads of the
  // last mail.windowDays days the filter holds (the bridge's total; '56+' while it still loads).
  return { columns, count: rangeLabel(page * result.size, result.items.length, result.total, result.totalExact ?? true),
    pageJump: listPageJump(page, result.size, result.totalExact === false ? undefined : result.total,
      target => mailHome(target, 1), async target => {
        const candidate = await mail.list(target, listRows() - 1);
        return !!(candidate.items.length || candidate.hasMore || candidate.loading);
      }),
    stride: { size: result.size, limit: result.sizeLimit, first: 1 + lead.length },
    unread: result.unread, firstItem: lead.length, itemCount: result.items.length, mailItems: result.items,
    // Ask AI (2026-12-18): senders, subjects, dates and unread marks of this page; no bodies.
    askAiPage: () => mailPage(result.items.map(item => ({ from: item.from, subject: item.subject, date: item.date,
      unread: item.unread, count: item.count, hasPdf: item.hasPdf })), typeof result.mailbox === 'string' ? result.mailbox : ''),
    rowKeys: [...lead.map(() => undefined), ...result.items.map(item => `${item.account}:${item.id}`)],
    items: columns.map(row => `${row.marker || ' '} ${row.title} ${row.right}`),
    onPreviousPage: page > 0 ? () => mailHome(page - 1, -1) : undefined,
    onNextPage: result.hasMore ? () => mailHome(page + 1, 1) : undefined,
    menuActions: [{ id: 1001, label: tr('refresh'), run: () => mailHome() }],
    onPick: i => { if (!pickMailLead(i, result.mailbox) && result.items[i - lead.length]) return openMail(result.items[i - lead.length]); },
  };
}

// Email loads in the background while Coding or Chat is on screen (Eugene, 2026-11-27: "the emails
// already start loading even if the chat and the code are open"). The page is cached, so a switch
// to Email paints it at once and then refreshes it in place. It also keeps the bridge's Gmail cache
// warm. First load shortly after connecting; then every three minutes; a cold, incomplete page is
// read again after a few seconds (at most five times). Nothing runs while Email is on screen.
const MAIL_PRELOAD_FIRST_MS = 2000, MAIL_PRELOAD_MS = 3 * 60_000, MAIL_PRELOAD_RETRY_MS = 3000, MAIL_PRELOAD_RETRIES = 5;
let mailPreloadTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleMailPreload(delay = MAIL_PRELOAD_MS, attempt = 0) {
  clearTimeout(mailPreloadTimer);
  mailPreloadTimer = setTimeout(() => { void preloadMail(attempt); }, delay);
}
// The demo has no bridge to warm and no latency to hide.
let demoConnection = false;
const onEmail = () => activeModule === 'email';
async function preloadMail(attempt = 0) {
  if (!modules.includes('email') || demoConnection) return;
  if (onEmail()) { scheduleMailPreload(); return; }
  const owner = mail;
  const page = positions.email.page;
  const filterRevision = mailFilterRevision;
  const fontRevision = listFontRevision;
  try {
    const result = await owner.list(page, listRows() - 1);
    if (owner !== mail || demoConnection) return;
    if (onEmail() || filterRevision !== mailFilterRevision || fontRevision !== listFontRevision) { scheduleMailPreload(); return; }
    const incomplete = result.loading ?? (result.items.length < result.size && result.hasMore);
    // An empty cold answer is not cached: Email would open on an empty list. Its unread count is
    // the button's when row 0 next switches to Email.
    if (result.items.length || !incomplete) {
      moduleCache.set('email', { page, content: mailListContent(result, page, false) });
      moduleUnread.email = result.unread;
    }
    // A stale page (kept ids while the bridge reloads them) is cached, then read again for the fresh one.
    if ((incomplete || result.stale) && attempt < MAIL_PRELOAD_RETRIES) { scheduleMailPreload(MAIL_PRELOAD_RETRY_MS, attempt + 1); return; }
  } catch { /* Email unavailable now; opening it shows why, and the next preload tries again. */ }
  if (owner === mail && !demoConnection) scheduleMailPreload();
}

// Email list open timing on Diagnostics (2026-12-04, Eugene on beta 1.0.174: 'email module takes 8-10 seconds to
// load per account still'). One open = a mailHome call and its retries until the page is neither loading nor stale
// (or the retries end). bridgeMs: the time in mail.list over every attempt (the accounts and labels reads it makes
// when due, then the threads page); reads: those attempts; drawMs: the glasses' draw time over the open's draws.
// The rest of the total is the 1.5 s retry waits. One retained line, replaced by the next open.
type MailOpenTiming = { started: number; bridgeMs: number; reads: number; drawMs: number };
const mailOpenTiming = (): MailOpenTiming => ({ started: Date.now(), bridgeMs: 0, reads: 0, drawMs: 0 });

const refreshMailHome = () => mailHome(undefined, undefined, undefined, 0, false, true);
async function mailHome(page = positions.email.page, selected = positions.email.cursor, mounted?: SessionMenuScreen, retry = 0, loadingShown = false, refresh = false,
  timing = mailOpenTiming()) {
  clearTimeout(mailRetryTimer);
  selectThread(null);
  let owner = current;
  let placeholder = loadingShown;
  const revision = moduleRevision;
  const filterRevision = mailFilterRevision;
  const fontRevision = listFontRevision;
  const rows = listRows() - 1;
  const active = () => current === owner && revision === moduleRevision && filterRevision === mailFilterRevision && fontRevision === listFontRevision;
  const list = async (at: number, fresh = false) => {
    const started = Date.now();
    try { return await mail.list(at, rows, fresh); }
    finally { timing.bridgeMs += Date.now() - started; timing.reads++; }
  };
  const draw = async (...args: Parameters<typeof showModuleList>) => {
    const started = Date.now();
    try { return await showModuleList(...args); }
    finally { timing.drawMs += Date.now() - started; }
  };
  try {
    // Nothing cached yet (first open after a start): show the Email screen at once with a moving
    // dot, then fill its rows in place. No count, so this placeholder is never cached.
    if (!mounted && !moduleCache.has('email')) {
      mounted = await draw('email', page, selected, mailLoadingContent(mail.mailboxName()));
      owner = mounted;
      if (!active()) return;
      placeholder = true;
    }
    let result = await list(page, refresh);
    // A changed filter or external mailbox activity can remove the last page.
    // Bridges before 1.0.65 send no loading flag: a short page that has a next page is incomplete.
    const loading = () => result.loading ?? (result.items.length < result.size && result.hasMore);
    while (page > 0 && !result.items.length && !result.hasMore && !loading() && active()) result = await list(--page);
    if (!active()) return;
    // An incomplete page keeps a moving-dot row below its threads while it fills in. A stale page (2026-12-04:
    // complete, from ids the bridge kept while it reloads them) draws as it is and is read once more the same way.
    const shown = await draw('email', page, selected,
      mailListContent(result, page, loading() && retry < LIST_RETRIES && result.items.length < result.size), mounted);
    if (current === shown) showMailFilterReset();
    if ((loading() || result.stale) && retry < LIST_RETRIES) {
      mailRetryTimer = setTimeout(() => {
        // Only while this list is still on screen with the same module and filter.
        if (current === shown && revision === moduleRevision && filterRevision === mailFilterRevision && fontRevision === listFontRevision && !shown.paging)
          void mailHome(page, undefined, shown, retry + 1, false, false, timing);
      }, LIST_RETRY_MS);
    } else if (current === shown) {
      diag(tr('diagMail', Date.now() - timing.started, timing.bridgeMs, timing.reads, timing.drawMs), true, 'mail');
    }
  } catch {
    // A failed refresh keeps the rows on screen; a failed first load replaces the loading row.
    if (mounted && !placeholder) return;
    const mailbox = mail.mailboxName();
    const lead = mailLeadRows(mailbox, '');
    if (active()) await showModuleList('email', page, 0, {
      columns: [...lead, { marker: '', title: tr('mailUnavailable'), right: '' }],
      items: [...lead.map(row => row.title), tr('mailUnavailable')],
      headings: [lead.length + 1],
      menuActions: [{ id: 1001, label: tr('refresh'), run: () => refreshMailHome() }],
      onPick: i => { pickMailLead(i, mailbox); },
    });
  }
}

let mailNoticeTimer: ReturnType<typeof setTimeout> | undefined;
function hideMailFilterReset() {
  clearTimeout(mailNoticeTimer);
  const note = document.getElementById('mail-filter-reset');
  if (note) { note.hidden = true; note.textContent = ''; }
}

function showMailFilterReset() {
  const reset = mail?.takeFilterReset();
  if (!reset) return;
  const note = document.getElementById('mail-filter-reset');
  if (note) { note.hidden = false; note.textContent = tr(reset); }
  if (current?.kind === 'list' && current.module === 'email') listToast(tr('mailFilterReset'));
  clearTimeout(mailNoticeTimer);
  mailNoticeTimer = setTimeout(hideMailFilterReset, 8000);
}

let chatRetryTimer: ReturnType<typeof setTimeout> | undefined;
// The Filter row's key in the Messaging list (the phone shows it and a tap there opens the glasses' Filter page).
const CHAT_FILTER_KEY = 'chat-filter';
async function chatHome(page = positions.chat.page, selected = positions.chat.cursor, mounted?: SessionMenuScreen, retry = 0) {
  clearTimeout(chatRetryTimer);
  selectThread(null);
  const forcedRow = chatForceRow;
  chatForceRow = undefined;
  const owner = current;
  const revision = moduleRevision;
  const filterRevision = chatFilterRevision;
  const fontRevision = listFontRevision;
  const size = chatListPageSize();
  const active = () => current === owner && revision === moduleRevision && filterRevision === chatFilterRevision && fontRevision === listFontRevision;
  const filter = { marker: '*', title: tr('mailFilter'), right: '' };
  // The Search row (2026-12-18) above Filter. Marker '*' keeps it off the phone's Chats card, which has its own field.
  const searchRow = { marker: '*', title: chatSearchRowTitle(), right: '' };
  const pickFilter = () => { networksReturn = null; enterPage('chatNetworks'); void chatNetworks(); };
  const menuActions = [{ id: 1001, label: tr('refresh'), run: () => { chatPool = null; return chatHome(); } }];
  try {
    let result = await chatListPage(page, size);
    while (page > 0 && !result.items.length && !result.hasMore && result.totalExact !== false && active()) result = await chatListPage(--page, size);
    if (!active()) return;
    // A bridge from before 2026-11-30 ignores the page size and sends eight chats a page: with the Search row they would
    // not fit the screen, so such a bridge keeps the old list (Filter, then eight chats) and Ctrl+F stays Find. With every
    // network off there is nothing to search: Filter only, as before.
    const offered = result.size !== undefined && !chat.isNone();
    chatSearchOffered = offered;
    const lead = offered ? 2 : 1;
    const stride = bridgeStride(result.size, lead + 1);
    // A search that matched nothing: the sentence and Try again follow the (empty) chat rows.
    const noMatch = chatSearchActive() && !result.items.length;
    const tryAgain = noMatch ? [{ marker: '', title: tr('chatSearchNone', chatSearch!.query), right: '' }, { marker: '*', title: tr('chatSearchRetry'), right: '' }] : [];
    const scanning = result.size !== undefined && result.totalExact === false;
    // Time labels in the phone's zone at this redraw, WhatsApp Desktop style (chat.ts chatTime).
    const columns = [...(offered ? [searchRow] : []), { ...filter, right: result.filterColumn }, ...result.items.map(item => chatColumns(item)), ...tryAgain];
    // Row 0 (2026-11-30): '[Messaging {3}]' and '1-8 of 56', the chats of the network filter ('56+' while the
    // bridge is still reading Beeper's chat list).
    const shown = await showModuleList('chat', page, selected, { columns, stride, count: rangeLabel(page * stride.size, result.items.length, result.total, result.totalExact ?? true),
      pageJump: listPageJump(page, stride.size, result.totalExact === false ? undefined : result.total,
        target => chatHome(target, lead), async target => {
          const candidate = await chatListPage(target, size);
          return !!(candidate.items.length || candidate.hasMore);
        }),
      unread: result.unread, firstItem: lead, itemCount: result.items.length,
      // Ask AI (2026-12-18): the chats on this page with their previews, when the bridge sent them.
      askAiPage: () => messagingPage(result.items.map(item => ({ title: item.title, network: item.network, date: item.date,
        unread: item.unread, unreadCount: item.unreadCount, last: item.last })), result.filterColumn ?? ''),
      rowKeys: [...Array<string | undefined>(lead - 1).fill(undefined), CHAT_FILTER_KEY, ...result.items.map(item => item.id)],
      ...(offered && { chatSearch: true, onBack: chatListBack }), ...(forcedRow !== undefined && { keepRow: forcedRow }),
      // compactRow: the compact menu shortens the title and keeps '{N}' and [time|network].
      items: columns.map(compactRow),
      onPreviousPage: page > 0 ? () => chatHome(page - 1, -1) : undefined,
      onNextPage: result.hasMore && (!scanning || result.items.length === stride.size) ? () => chatHome(page + 1, lead) : undefined,
      menuActions,
      // Hold on the Search row dictates (screen row 1: row 0 is the module button); a hold elsewhere does nothing here.
      onHold: () => { if (current?.kind === 'list' && current.chatSearch && current.selected === 1) chatSearchDictate(true); },
      onPick: i => {
        if (offered && i === 0) return chatSearchDictate(false);
        if (i === lead - 1) return pickFilter();
        if (result.items[i - lead]) return openChat(result.items[i - lead]);
        // The row after the "No chat matches" sentence.
        if (noMatch && i === lead + 1) return chatSearchDictate(false);
      },
    }, mounted);
    // A cold scan may still be filling this page or counting the remaining chats.
    if (scanning && retry < LIST_RETRIES) {
      chatRetryTimer = setTimeout(() => {
        if (current === shown && revision === moduleRevision && filterRevision === chatFilterRevision && fontRevision === listFontRevision && !shown.paging)
          void chatHome(page, undefined, shown, retry + 1);
      }, LIST_RETRY_MS);
    }
  } catch {
    if (!mounted && active()) await showModuleList('chat', page, 0, {
      columns: [filter, { marker: '', title: tr('chatUnavailable'), right: '' }],
      items: [filter.title, tr('chatUnavailable')], headings: [2], menuActions,
      onPick: i => { if (i === 0) pickFilter(); },
    });
  }
}

async function toggleChatNetwork(name: string | null, networks: string[], fromPhone = false) {
  const value = chat.toggle(name, networks);
  chatPool = null;
  refreshHudFilter('messages');
  const revision = ++chatFilterRevision;
  const owner = current;
  moduleCache.delete('chat');
  positions.chat.page = 0;
  phone?.render();
  enqueueChatPref(prefs, value);
  await chatStorageWrites;
  if (!fromPhone || current !== owner || revision !== chatFilterRevision || (activeModule !== 'chat' && !networksReturn)) return;
  if (owner?.kind === 'list' && owner.chatPicker) await chatNetworks(owner.chatPicker.page, owner.selected, networks);
  else if (owner?.kind === 'list' && owner.module === 'chat') await chatHome(0);
  else if (modulePending) await finishModuleSwitch(owner, moduleRevision);
}

// key: the network filter ('chat-networks') or the order ('chat-sort'); one queue keeps them in order.
function enqueueChatPref(store: PairingStore, value: string, key = CHAT_NETWORKS_KEY) {
  chatStorageWrites = chatStorageWrites.then(async () => { await store.set(key, value); })
    .catch(e => diag((e as Error).message));
}

// Messaging's order (2026-12-02; app/src/sort.ts): sort undefined = the next choice (a click on Filter by
// Network's sort row), else the phone's choice. Saved as the network filter is, in the same queue, and
// the list starts again from its first page. A phone change redraws the glasses' picker or list, as a
// network change from the phone does.
async function setChatSort(sort?: ChatSort, fromPhone = false) {
  const value = chat.setSort(sort);
  chatPool = null;
  refreshHudFilter('messages');
  const revision = ++chatFilterRevision;
  const owner = current;
  moduleCache.delete('chat');
  positions.chat.page = 0;
  phone?.render();
  enqueueChatPref(prefs, value, CHAT_SORT_KEY);
  await chatStorageWrites;
  if (!fromPhone || current !== owner || revision !== chatFilterRevision || (activeModule !== 'chat' && !networksReturn)) return;
  if (owner?.kind === 'list' && owner.chatPicker) await chatNetworks(owner.chatPicker.page, owner.selected, owner.chatPicker.networks);
  else if (owner?.kind === 'list' && owner.module === 'chat') await chatHome(0);
  else if (modulePending) await finishModuleSwitch(owner, moduleRevision);
}

// Filter by Network opened from Send to a chat's chat list (2026-12-02): Done and back return there, not to
// the Messaging list; null when the Messaging list (or the Ctrl+, menu) opened it.
let networksReturn: (() => unknown) | null = null;
// The sort row (2026-12-02): 'Sort: [Recent] Unread first' above Done while the bridge sorts; a click
// selects the next order and the cursor stays on it. The page opens on Done, as before the row.
async function chatNetworks(page = 0, selected?: number, catalog?: string[]) {
  // Done shows the filtered list; going back returns to the menu that opened the picker, if any.
  const returnTo = networksReturn;
  const done = () => {
    delete pageUp.chatNetworks;
    if (returnTo) { networksReturn = null; return returnTo(); }
    return chatHome(positions.chat.page, chatSearchOffered ? 2 : 1);
  };
  const back = () => {
    if (returnTo) { networksReturn = null; delete pageUp.chatNetworks; return returnTo(); }
    return leavePage('chatNetworks', () => chatHome(positions.chat.page, chatSearchOffered ? 2 : 1));
  };
  const owner = current;
  const revision = moduleRevision;
  try {
    const networks = catalog ?? await chat.networks();
    if (current !== owner || revision !== moduleRevision || (activeModule !== 'chat' && !returnTo)) return;
    const sortRow = chat.sortOffered();
    const doneRow = sortRow ? 1 : 0;
    // [the sort row,] Done and All networks, then the networks (native: eight, seven with the sort row)
    const size = listRows() - 2 - doneRow;
    page = Math.max(0, Math.min(page, Math.ceil(networks.length / size) - 1));
    const visible = networks.slice(page * size, (page + 1) * size);
    const check = (on: boolean, label: string) => `[${on ? 'x' : ' '}] ${label}`;
    const items = [...(sortRow ? [sortToggleRow(CHAT_SORTS, chat.sort())] : []), tr('done'), check(chat.isAll(), tr('chatAllNetworks')),
      ...visible.map(name => check(chat.isSelected(name), name))];
    const at = selected ?? doneRow;
    await show({ kind: 'list', workspacePicker: true, chatPicker: { page, networks }, title: tr('chatFilterNetwork'),
      items, selected: at < 0 ? items.length - 1 : Math.min(at, items.length - 1),
      onPreviousPage: page ? () => chatNetworks(page - 1, -1, networks) : undefined,
      onNextPage: (page + 1) * size < networks.length ? () => chatNetworks(page + 1, doneRow + 2, networks) : undefined,
      onBack: back, onPick: async i => {
        const picker = current;
        if (sortRow && i === 0) {
          await setChatSort();
          if (current === picker) await chatNetworks(page, 0, networks);
          return;
        }
        if (i === doneRow) { await done(); return; }
        await toggleChatNetwork(i === doneRow + 1 ? null : visible[i - doneRow - 2], networks);
        if (current === picker) await chatNetworks(page, i, networks);
      },
    });
  } catch {
    if (current === owner && revision === moduleRevision) await show({ kind: 'text', title: moduleLabel('chat'), text: tr('chatUnavailable'), onBack: back, onClick: back });
  }
}

// ---- Reader (2026-11-30): documents on the PC (app/src/reader-module.ts) ----
// Documents under row 0, newest added first, '/' never opened and '-'
// opened, [kind|when] on the right; a converting document shows the moving dot and the list is read
// again every few seconds while one converts. Row 0's count is the documents never opened.
const READER_RETRY_MS = 3000;
const READER_POLL_MS = 20_000;
// The documents of the Reader list on screen, by row (row 1 = index 0).
let readerShownItems: ReaderItem[] = [];
let readerRetryTimer: ReturnType<typeof setTimeout> | undefined;

// ---- Reading without the PC (2026-12-07, worker reader-offline; app/src/offline-store.ts, offline-sync.ts;
// docs/reader.md 'Reading without the PC') ----
// Eugene: "I want to be able to access these to read say while I'm on a plane or a subway where I have no internet access and
// no connection to my desktop ... they need to be saved to the phone". The phone keeps the documents the user opens, the
// News articles ready in advance and the documents pinned with 'Keep on phone' (IndexedDB, else the SDK's storage). When the
// bridge cannot be reached the Reader module (only it) opens on that copy: its list ('On phone'), News with the saved
// feeds, the document view with pages, contents and find; places and bookmarks are queued and sent when the bridge is back.
const OFFLINE_SYNC_FIRST_MS = 4000;
const OFFLINE_SYNC_MS = 15 * 60_000;
const OFFLINE_RETRY_MS = 30_000;
const KEEP_MENU_ID = 1130;
const KEEP_LIST_MENU_ID = 1131;
let offlineStore: OfflineStore | null = null;
let offlineOpening: Promise<OfflineStore | null> | null = null;
// Why IndexedDB was not used (or the storage failed), for Settings.
let offlineWhy = '';
// The bridge takes phone-only copies (capabilities.readerPhoneCopy, 2026-12-19; reader-paste.ts).
let readerPhoneCopyOffered = false;
// The bridge is known to be unreachable: the Reader reads from the phone and makes no call to it.
let bridgeAway = false;
let offlineSyncing = false;
let offlineSyncTimer: ReturnType<typeof setTimeout> | undefined;
let offlineRetryTimer: ReturnType<typeof setTimeout> | undefined;
// The feed and headline of a News article opened from the glasses, so its saved copy belongs to that feed.
const newsOrigin = new Map<string, { feed: OfflineFeedDetails; headline: Pick<NewsHeadline, 'key' | 'title' | 'publishedAt' | 'reddit'> }>();

// Opens the store once (never in Demo mode: demo data is not kept). null: no storage works.
function openOffline(): Promise<OfflineStore | null> {
  if (demoConnection) return Promise.resolve(null);
  return offlineOpening ??= (async () => {
    try {
      const { backend, why } = await selectBackend({
        indexedDB: typeof indexedDB !== 'undefined' ? indexedDB : null,
        sdk: { get: key => bridge.getLocalStorage(key), set: (key, value) => bridge.setLocalStorage(key, value) },
      });
      offlineWhy = why;
      if (!backend) { offlineOpening = null; return null; }
      offlineStore = await OfflineStore.open(backend, { manager: typeof navigator !== 'undefined' ? navigator.storage : undefined });
      return offlineStore;
    } catch (e) {
      offlineWhy = (e as Error).message;
      offlineOpening = null;
      return null;
    }
  })();
}
// Phone-copy feature is on whenever we are not in Demo (Settings copyAvailable is the same). The store opens
// lazily; menus must not wait for it to finish (2026-12-07: Location row was missing online while offlineStore
// was still null). openOffline() still runs at connect and before filtered lists / |P marks.
const offlineUsable = () => !demoConnection;
function markReaderBridgeAway(error: unknown) {
  if (bridgeAway) return;
  connectionRevision++;
  bridgeAway = true;
  hudBridgeUp = false;
  hudHome.feed.reset();
  marketsBridgeOffered = false;
  marketsProviders = [];
  resetMarketsReads();
  aiConnection = 'away';
  bridgeAiAvailable = false;
  bridgeHasChat = false;
  bridgeHasMail = false;
  voiceAvailable = false;
  modules = awayModules();
  chat?.setSortOffered(cheslyChatActive() ? true : false);
  mail?.resetCatalog();
  syncCheslyStream();
  moduleCache.clear();
  visited.length = recentPlaces.length = 0;
  visitedAt = -1;
  const reason = (error as Error).message;
  diag(tr('diagNg', reason, tr('viaCode'), currentBase()), true, 'connection');
  phone?.connection({ state: 'offline', error: reason });
}
async function offlineHasNews() {
  const store = await openOffline();
  return !!store && store.feeds().some(feed => feed.headlines.length > 0);
}

// What DocReader uses (reader-module.ts OfflineLink).
const offlineLink: OfflineLink = {
  // A phone-only copy (pasted with no PC, 'phone-' id) is read from the phone even while the bridge is there.
  offline: id => bridgeAway || isPhoneCopyId(id),
  unreachable: isUnreachable,
  read: async id => {
    const store = await openOffline();
    const doc = await store?.getDoc(id);
    if (!store || !doc) return null;
    void store.touch(id).catch(() => {});
    return { id: doc.id, title: doc.title, text: doc.text, engine: doc.engine, position: doc.position, kind: doc.kind,
      ...(doc.url && { url: doc.url }), ...(doc.structure && { structure: doc.structure }), ...(doc.redditThread && { redditThread: true }) };
  },
  // Every document opened from the bridge is kept for 30 days after its last open.
  keep: (item, doc) => { if (!demoConnection) void keepOnPhone(item, doc, false).catch(e => diag((e as Error).message)); },
  position: async (id, position, length, synced) => {
    const store = await openOffline();
    return store ? store.recordPosition(id, position, length, synced).catch(() => false) : false;
  },
};

async function keepOnPhone(item: ReaderItem, doc: ReaderDocument, pin: boolean) {
  const store = await openOffline();
  if (!store) return 'off' as const;
  const origin = newsOrigin.get(item.id);
  const result = await store.saveDoc({ item, doc, used: true, ...(pin && { pinned: true }),
    ...(origin && { sourceLabel: origin.feed.name, newsFeed: origin.feed.id }) });
  if (result === 'saved' && origin) await store.attachNews(origin.feed, origin.headline, item.id);
  phone?.refreshOffline?.();
  return result;
}

// 'Keep on phone' (keep true: save and never evict) or 'Remove from phone' (the copy goes). A document not yet on the
// phone is read from the bridge first, so it needs the PC.
async function setKept(item: ReaderItem, keep: boolean): Promise<'kept' | 'removed' | 'nospace' | 'needs-pc' | 'off'> {
  const store = await openOffline();
  if (!store) return 'off';
  if (!keep) { await store.remove(item.id); phone?.refreshOffline?.(); return 'removed'; }
  if (store.has(item.id)) { await store.setPinned(item.id, true); phone?.refreshOffline?.(); return 'kept'; }
  if (bridgeAway) return 'needs-pc';
  const result = await keepOnPhone(item, await api.reader.doc(item.id), true);
  return result === 'saved' ? 'kept' : result === 'too-large' ? 'nospace' : 'off';
}
const keptNote = (result: Awaited<ReturnType<typeof setKept>>) =>
  result === 'kept' ? tr('offlineKept') : result === 'removed' ? tr('offlineUnkept') : result === 'nospace' ? tr('offlineNoSpace')
    : result === 'needs-pc' ? tr('offlineNeedsPc') : tr('offlineNotOnPhone');
async function keepDocumentFromMenu(screen: TextScreen, doc: DocReader, keep: boolean, up?: Up) {
  let note: string;
  try { note = keptNote(await setKept(doc.item, keep)); } catch (e) { note = tr('error', (e as Error).message); }
  return navigationNotice(screen, tr(keep ? 'offlineKeep' : 'offlineUnkeep'), note, up);
}
async function keepListItem(item: ReaderItem | undefined) {
  if (!item) return;
  const result = await setKept(item, true).catch(() => 'off' as const);
  // The toast is short ('Kept on the phone'); a refusal needs a page.
  if (result === 'kept') listToast(keptNote(result));
  else await needsPcPage(tr('offlineKeep'), () => readerHome(), keptNote(result));
}

// A page that says the PC is needed; a click or a double-click goes back.
function needsPcPage(title: string, back: () => unknown, text = tr('offlineNeedsPc')) {
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  return show({ kind: 'text', title, text, onBack: goBack, onClick: goBack });
}
const needsPcNotice = (screen: TextScreen, title: string, up?: Up) => navigationNotice(screen, title, tr('offlineNeedsPc'), up);

// Bookmarks: the bridge's, or the phone's while the bridge is away (the changes are queued and sent later).
async function readBookmarks(id: string) {
  const store = bridgeAway || isPhoneCopyId(id) ? await openOffline() : null;
  if (store) return { items: await store.bookmarks(id) };
  try {
    const result = await api.reader.bookmarks(id);
    void openOffline().then(s => s?.has(id) ? s.setBookmarks(id, result.items) : undefined).catch(() => {});
    return result;
  } catch (e) {
    if (!isUnreachable(e)) throw e;
    markReaderBridgeAway(e);
    return { items: (await (await openOffline())?.bookmarks(id)) ?? [] };
  }
}
async function changeBookmarks(id: string, change: Parameters<typeof api.reader.changeBookmark>[1]) {
  const local = async () => { const store = await openOffline(); if (!store) throw new Error(tr('offlineNotOnPhone')); await store.changeBookmark(id, change); };
  if (bridgeAway || isPhoneCopyId(id)) return local();
  try {
    const result = await api.reader.changeBookmark(id, change);
    void openOffline().then(s => s?.has(id) ? s.setBookmarks(id, result.items) : undefined).catch(() => {});
  } catch (e) {
    if (!isUnreachable(e)) throw e;
    markReaderBridgeAway(e);
    await local();
  }
}

// The Reader list on the phone's copy: newest added first, '[PDF|On phone]' on the right, a News row when feeds are saved.
// No Browse row (it needs the PC). Refresh tries the bridge again, and so does a probe every 30 s while the list is on screen.
const offlineColumns = (info: OfflineDocInfo): SessionColumns =>
  ({ marker: info.opened ? '-' : '/', title: readerTitle(info), right: `[${readerKindLabel(info.kind)}|${tr('offlineOnPhone')}]`, preserveSuffix: false });

// The bridge answers again: pointed at the saved pairing and healthy.
async function bridgeBack(): Promise<boolean> {
  if (noPcTest) return false;
  const revision = connectionRevision;
  try {
    const code = await pairingStore.get('code');
    const pairing = parseCode(code);
    if (!pairing || isDemoCode(code)) return false;
    if (!await pointBridge(pairing, await pairingStore.get('bridge-origin'), revision)) return false;
    await api.health();
    return revision === connectionRevision;
  } catch { return false; }
}

async function readerOfflineHome(page = positions.reader.page, selected = positions.reader.cursor, mounted?: SessionMenuScreen): Promise<void> {
  clearTimeout(readerRetryTimer);
  clearTimeout(offlineRetryTimer);
  selectThread(null);
  const owner = current;
  const revision = moduleRevision;
  const fontRevision = listFontRevision;
  const view = newsViewPrefs;
  const active = () => (mounted ? current === mounted : current === owner) && revision === moduleRevision && fontRevision === listFontRevision && view === newsViewPrefs;
  const store = await openOffline();
  if (!active()) return;
  // Saved holds what he sent (share sheet, Chrome extension, links added in the app), never News articles: those are copies
  // with newsFeed set and show under the News tab only (Eugene, 2026-12-07; online the bridge's main list drops them too).
  const allInfos = (store?.list() ?? []).filter(info => !info.newsFeed);
  const copies = store?.feeds().filter(feed => feed.headlines.length > 0) ?? [];
  const tabs = bridgeAway ? readerTabsFor(copies) : readerTabsNow();
  readerTab = selectedReaderTab(tabs, preferredReaderTab);
  const tabFeeds = copies.filter(feed => newsTabOf(feed) === readerTab);
  const lead = tabs.length > 1 ? 1 : 0;
  // 'Only on phone' online (called from readerHome): rows get the phone mark, the long-press menu can switch it off, the PC
  // Library tab lists the library documents that have a copy, and Refresh/delete behave as online.
  const filtered = lead > 0 && phoneFilterOn();
  const infos = filtered && readerTab === 'pc' ? allInfos.filter(info => info.source === 'library') : allInfos;
  const phoneMenu = filtered ? phoneOnlyMenu(lead) : [];
  const savedUnread = allInfos.filter(info => !info.opened).length;
  const counts = bridgeAway ? { saved: savedUnread, ...offlineNewsCounts(copies), meteredAllowance: meteredTabAllowance(copies) }
    : onlineReaderCounts(savedUnread);
  const tabRow = lead ? readerTabColumns(tabs, counts) : null;
  const size = readerPageSize();
  const refresh = { id: 1001, label: tr('refresh'), run: () => { if (filtered) { void readerHome(); return; } void bridgeBack().then(back => back ? connect() : readerOfflineHome()); } };
  const probeAfter = (shown: SessionMenuScreen) => {
    if (filtered || noPcTest) return;
    const probe = () => {
      offlineRetryTimer = setTimeout(() => {
        if (!bridgeAway || activeModule !== 'reader' || current !== shown) return;
        void bridgeBack().then(back => { if (back) return connect(); probe(); });
      }, OFFLINE_RETRY_MS);
    };
    probe();
  };

  // News tab: saved feeds, or one feed's saved headlines (same rules as online).
  if (lead && isNewsTab(readerTab)) {
    const tab = readerTab;
    const offlineFeeds = visibleOfflineFeeds(tabFeeds);
    const controls = readerNewsControls(tabFeeds.length === 1 && offlineFeeds.length ? inlineNewsViewFields : feedViewFields, () => readerHome(0, 1));
    const viewMenu = newsViewMenu(controls);
    if (!offlineFeeds.length) {
      const columns = [tabRow!, { marker: '', title: tr(tabFeeds.length ? 'newsNoMatches' : 'offlineNewsEmpty'), right: '' }];
      const shown = await showModuleList('reader', 0, selected, { columns, mirror: { tab, place: '', lead, newsControls: controls },
        count: '', unread: savedUnread, omitUnread: true, firstItem: lead, itemCount: 0, items: columns.map(compactRow),
        headings: [1 + lead], menuActions: [refresh, ...phoneMenu, viewMenu], onPick: () => {} }, mounted);
      probeAfter(shown);
      return;
    }
    if (tabFeeds.length > 1) {
      const pageCount = Math.max(1, Math.ceil(offlineFeeds.length / size));
      page = Math.max(0, Math.min(page, pageCount - 1));
      const shownFeeds = offlineFeeds.slice(page * size, (page + 1) * size);
      const body = shownFeeds.map(offlineFeedColumns);
      const paperLabels = body.map((row, i) => offlinePaperLabels(shownFeeds[i], row.right));
      const columns = [tabRow!, ...body];
      const shown = await showModuleList('reader', page, selected, { columns, stride: bridgeStride(size, readerFirstRow + lead),
        mirror: { tab, place: '', lead, paperLabels, newsControls: controls }, count: rangeLabel(page * size, shownFeeds.length, offlineFeeds.length), unread: savedUnread, omitUnread: true,
        pageJump: listPageJump(page, size, offlineFeeds.length, target => readerOfflineHome(target, readerFirstRow + lead)),
        firstItem: lead, itemCount: shownFeeds.length, items: columns.map(compactRow), menuActions: [refresh, ...phoneMenu, viewMenu],
        onPreviousPage: page > 0 ? () => readerOfflineHome(page - 1, -1) : undefined,
        onNextPage: (page + 1) * size < offlineFeeds.length ? () => readerOfflineHome(page + 1, readerFirstRow + lead) : undefined,
        onPick: i => {
          if (i < lead) return;
          const feed = shownFeeds[i - lead];
          if (!feed) return;
          const state: OfflineNewsView = { back: () => readerOfflineHome(page, readerFirstRow + i), feedPage: 0, feedCursor: 1, page: 0, cursor: 1, feed: feed.id, tab };
          void showOfflineNewsList(state);
        },
      }, mounted);
      probeAfter(shown);
      return;
    }
    const feed = offlineFeeds[0];
    const hasHeading = tab === 'metered' || feed.teaserPaused === true;
    const first = lead + Number(hasHeading);
    const headlineSize = size - Number(hasHeading);
    const headlines = savedNewsHeadlines(feed, store);
    const pageCount = Math.max(1, Math.ceil(headlines.length / headlineSize));
    page = Math.max(0, Math.min(page, pageCount - 1));
    const shownHeadlines = headlines.slice(page * headlineSize, (page + 1) * headlineSize);
    const now = Date.now();
    const body: SessionColumns[] = shownHeadlines.length
      ? shownHeadlines.map(h => markRow(headlineColumns(h, now), filtered))
      : [{ marker: '', title: noHeadlinesLabel('offlineNewsEmpty'), right: '' }];
    const heading = { marker: '', title: newsListHead(feed), right: '', preserveSuffix: false };
    const columns = [tabRow!, ...(hasHeading ? [heading] : []), ...body];
    const shown = await showModuleList('reader', page, selected, { columns, stride: bridgeStride(headlineSize, readerFirstRow + first),
      mirror: { tab, place: feed.name, lead, newsControls: controls, headlines: filtered ? mirrorNewsHeadlines(feed.id, shownHeadlines, refreshVisibleNews) : undefined },
      count: rangeLabel(page * headlineSize, shownHeadlines.length, headlines.length), unread: savedUnread, omitUnread: true,
      pageJump: listPageJump(page, headlineSize, headlines.length, target => readerOfflineHome(target, readerFirstRow + first)),
      firstItem: first, itemCount: shownHeadlines.length, items: columns.map(compactRow),
      headings: [...(hasHeading ? [1 + lead] : []), ...(shownHeadlines.length ? [] : [1 + first])], menuActions: [refresh, ...phoneMenu, viewMenu,
        ...(filtered ? newsRefetchMenu(feed.id, () => shownHeadlines[positions.reader.cursor - first - 1],
          () => readerOfflineHome(page, positions.reader.cursor)) : [])],
      onPreviousPage: page > 0 ? () => readerOfflineHome(page - 1, -1) : undefined,
      onNextPage: (page + 1) * headlineSize < headlines.length ? () => readerOfflineHome(page + 1, readerFirstRow + first) : undefined,
      onPick: i => {
        if (i < lead) return;
        const headline = shownHeadlines[i - first];
        const info = headline?.id && store?.info(headline.id);
        if (!info) return;
        const back = () => { void readerOfflineHome(page, readerFirstRow + i); };
        void openDocument(infoToItem(info), back, false, filtered ? () => refetchNewsOnGlasses(feed.id, headline, back) : undefined);
      },
    }, mounted);
    probeAfter(shown);
    return;
  }

  // PC tab offline: needs the bridge.
  if (lead && readerTab === 'pc' && !filtered) {
    const columns = [tabRow!, { marker: '', title: tr('offlineNeedsPc'), right: '' }];
    const shown = await showModuleList('reader', 0, selected, { columns, stride: bridgeStride(size, readerFirstRow + lead),
      mirror: { tab: 'pc', place: '', lead }, unread: savedUnread, omitUnread: true, firstItem: lead, itemCount: 0, items: columns.map(compactRow), headings: [1 + lead],
      menuActions: [refresh], onPick: () => {},
    }, mounted);
    probeAfter(shown);
    return;
  }

  // Saved tab (or only Saved, no tab row).
  const pageCount = Math.max(1, Math.ceil(infos.length / size));
  page = Math.max(0, Math.min(page, pageCount - 1));
  const items = infos.slice(page * size, (page + 1) * size).map(infoToItem);
  readerShownItems = items;
  const rows = items.length ? items.map(item => filtered ? markRow(readerColumns(item, { native: listText === 'native' }), true) : offlineColumns(store!.info(item.id)!))
    : [{ marker: '', title: tr(filtered ? 'offlineEmpty' : 'offlineReaderIntake'), right: '' }];
  const columns: SessionColumns[] = [...(tabRow ? [tabRow] : []), ...rows];
  const stride = bridgeStride(size, readerFirstRow + lead);
  const shown = await showModuleList('reader', page, selected, { columns, stride, mirror: { tab: readerTab, place: '', lead, items }, count: rangeLabel(page * size, items.length, infos.length),
    pageJump: listPageJump(page, size, infos.length, target => readerOfflineHome(target, readerFirstRow + lead)),
    unread: savedUnread, omitUnread: lead > 0, firstItem: lead, itemCount: items.length,
    items: columns.map(compactRow), headings: items.length ? undefined : rows.map((_, i) => 1 + lead + i),
    onPreviousPage: page > 0 ? () => readerOfflineHome(page - 1, -1) : undefined,
    onNextPage: (page + 1) * size < infos.length ? () => readerOfflineHome(page + 1, readerFirstRow + lead) : undefined,
    menuActions: [refresh, ...phoneMenu, { id: DELETE_LIST_MENU_ID, label: tr('readerDelete'), run: (up?: Up) => filtered ? askDeleteAt(items, up) : needsPcPage(tr('readerDelete'), up ?? (() => readerOfflineHome())) },
      ...(items.length ? [{ id: KEEP_LIST_MENU_ID, label: tr('offlineUnkeep'), run: async () => {
        const item = items[(positions.reader.cursor ?? 0) - 1 - lead];
        if (item) { await setKept(item, false); await readerOfflineHome(page, undefined); listToast(tr('offlineUnkept')); }
      } }] : [])],
    onHold: () => { void (filtered ? askDeleteAt(items) : needsPcPage(tr('readerDelete'), () => readerOfflineHome())); },
    onDelete: () => filtered ? askDeleteAt(items) : needsPcPage(tr('readerDelete'), () => readerOfflineHome()),
    onPick: i => {
      if (i < lead) return;
      const item = items[i - lead];
      if (item) void openDocument(item);
    },
  }, mounted);
  probeAfter(shown);
}

// News on the phone's copy: the saved feeds, then a feed's saved articles (newest first). Nothing is fetched.
type OfflineNewsView = { back: () => unknown; feedPage: number; feedCursor: number; page: number; cursor: number; feed?: string; tab: NewsTab };
async function openNewsOffline(back: () => unknown, tab: NewsTab = 'news') {
  const store = await openOffline();
  const feeds = store?.feeds().filter(feed => feed.headlines.length && newsTabOf(feed) === tab) ?? [];
  if (!feeds.length) return newsNotice(tr('offlineNewsEmpty'), back);
  const state: OfflineNewsView = { back, tab, feedPage: 0, feedCursor: 1, page: 0, cursor: 1, ...(feeds.length === 1 && { feed: feeds[0].id }) };
  return state.feed ? showOfflineNewsList(state) : showOfflineNewsFeeds(state);
}
const leaveOfflineNews = (state: OfflineNewsView) => { void Promise.resolve(state.back()).catch(e => diag((e as Error).message)); };

async function showOfflineNewsFeeds(state: OfflineNewsView) {
  const feeds = visibleOfflineFeeds((offlineStore?.feeds() ?? []).filter(feed => feed.headlines.length && newsTabOf(feed) === state.tab));
  const controls = readerNewsControls(feedViewFields, () => readerHome(0, 1));
  const size = newsPageSize();
  const pages = Math.max(1, Math.ceil(feeds.length / size));
  state.feedPage = Math.max(0, Math.min(state.feedPage, pages - 1));
  const first = state.feedPage * size;
  const shown = feeds.slice(first, first + size);
  const head = moduleButton(tr('newsFeedsHead'));
  const columns: SessionColumns[] = shown.length ? shown.map(offlineFeedColumns) : [{ marker: '', title: tr('newsNoMatches'), right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const cursor = shown.length ? Math.max(1, Math.min(state.feedCursor, items.length - 1)) : -1;
  state.feedCursor = cursor;
  state.feed = undefined;
  const stay = async () => {};
  const screen = withListMenu({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: shown.length ? [0] : [0, 1], selected: cursor, paintedSelection: cursor,
    menuActions: [newsViewMenu(controls)],
    count: rangeLabel(first, shown.length, feeds.length), onBack: () => leaveOfflineNews(state),
    pageJump: listPageJump(state.feedPage, size, feeds.length, target => {
      state.feedPage = target; state.feedCursor = 1; return showOfflineNewsFeeds(state);
    }),
    onPreviousPage: state.feedPage > 0 ? () => { state.feedPage--; state.feedCursor = size; return showOfflineNewsFeeds(state); } : stay,
    onNextPage: first + size < feeds.length ? () => { state.feedPage++; state.feedCursor = 1; return showOfflineNewsFeeds(state); } : undefined,
    onPick: i => {
      const feed = shown[i - 1];
      if (!feed) return;
      state.feedCursor = i;
      void showOfflineNewsList({ ...state, feed: feed.id, page: 0, cursor: 1, back: () => showOfflineNewsFeeds(state) });
    } }, row => { const at = repage(state.feedPage, row, size, newsPageSize()); state.feedPage = at.page; state.feedCursor = at.row; return showOfflineNewsFeeds(state); });
  publishReaderMirror(state.tab, '', mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: shown.length,
    paperLabels: shown.map((feed, i) => offlinePaperLabels(feed, columns[i].right)),
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '', true, controls);
  await show(screen);
}

// The Location row of a paper opened from the filtered Feed tab (this list, drawn from the phone copy while the bridge answers).
// It had none (2026-12-08: 'a one-way street'). 'Location: Phone' -> All leaves for the online list (showNewsList), whose own
// row switches back to the phone copy list. Never with the bridge away: the filter has no meaning there.
const offlineNewsLocationMenu = (state: OfflineNewsView) => !bridgeAway && offlineUsable() && state.feed
  ? [{ id: PHONE_ONLY_MENU_ID, label: tr(readerPhoneOnly[state.tab] ? 'readerLocationPhone' : 'readerLocationAll'), run: () => {
      readerPhoneOnly = { ...readerPhoneOnly, [state.tab]: !readerPhoneOnly[state.tab] };
      void prefs.set(PHONE_ONLY_KEY, serializePhoneOnly(readerPhoneOnly)).catch(e => diag((e as Error).message));
      const feeds = offlineStore?.feeds().filter(entry => entry.headlines.length > 0 && newsTabOf(entry) === state.tab) ?? [];
      const view: NewsView = { back: state.back, multi: feeds.length > 1, feeds: [], feedPage: 0, feedCursor: 1, page: 0, cursor: 1, tab: state.tab,
        feed: feeds.find(entry => entry.id === state.feed) };
      newsBrowsing = view;
      void showNewsList(view);
    } }] : [];
async function showOfflineNewsList(state: OfflineNewsView): Promise<void> {
  const store = offlineStore;
  const feed = store?.feeds().find(entry => entry.id === state.feed);
  if (!store || !feed) return showOfflineNewsFeeds(state);
  const headlines = savedNewsHeadlines(feed, store);
  const controls = readerNewsControls(headlineViewFields, () => { state.page = 0; state.cursor = 1; return showOfflineNewsList(state); });
  const size = newsPageSize();
  const pages = Math.max(1, Math.ceil(headlines.length / size));
  state.page = Math.max(0, Math.min(state.page, pages - 1));
  const first = state.page * size;
  const shown = headlines.slice(first, first + size);
  const now = Date.now();
  const head = newsListHead(feed);
  const columns: SessionColumns[] = shown.length ? shown.map(h => markRow(headlineColumns(h, now), !bridgeAway))
    : [{ marker: '', title: noHeadlinesLabel('offlineNewsEmpty'), right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const cursor = !shown.length ? -1 : state.cursor < 0 ? items.length - 1 : Math.max(1, Math.min(state.cursor, items.length - 1));
  state.cursor = cursor;
  const stay = async () => {};
  const backToList = () => { void showOfflineNewsList(state); };
  const screen: Extract<Screen, { kind: 'list' }> = { kind: 'list', title: ' ', pickHead: head, items, columns, headings: shown.length ? [0] : [0, 1], selected: cursor, paintedSelection: cursor,
    count: rangeLabel(first, shown.length, headlines.length), menuActions: [...offlineNewsLocationMenu(state), newsViewMenu(controls)],
    pageJump: listPageJump(state.page, size, headlines.length, target => {
      state.page = target; state.cursor = 1; return showOfflineNewsList(state);
    }),
    onPreviousPage: state.page > 0 ? () => { state.page--; state.cursor = -1; return showOfflineNewsList(state); } : stay,
    onNextPage: first + size < headlines.length ? () => { state.page++; state.cursor = 1; return showOfflineNewsList(state); } : undefined,
    onBack: () => leaveOfflineNews(state),
    onPick: i => {
      const h = shown[i - 1];
      const info = h?.id && store.info(h.id);
      if (!info) return;
      state.cursor = i;
      void openDocument(infoToItem(info), backToList, false, bridgeAway ? undefined : () => refetchNewsOnGlasses(feed.id, h, backToList));
    } };
  const refresh = () => { state.cursor = screen.selected ?? 1; return showOfflineNewsList(state); };
  if (!bridgeAway) screen.menuActions?.push(...newsRefetchMenu(feed.id, () => shown[(screen.selected ?? 0) - 1], refresh));
  withListMenu(screen, row => { const at = repage(state.page, row, size, newsPageSize()); state.page = at.page; state.cursor = at.row; return showOfflineNewsList(state); });
  publishReaderMirror(state.tab, feed.name, mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: shown.length,
    headlines: bridgeAway ? undefined : mirrorNewsHeadlines(feed.id, shown, () => current === screen ? refresh() : undefined),
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '', true, controls);
  await show(screen);
}

// The sync (offline-sync.ts): one run at a time, a few documents at a time, in the background while the bridge answers.
async function runOfflineSync(): Promise<void> {
  if (offlineSyncing || demoConnection || bridgeAway || !modules.includes('reader') || !api.reader) return;
  const store = await openOffline();
  if (!store) return;
  offlineSyncing = true;
  phone?.refreshOffline?.();
  const revision = connectionRevision;
  const newsRevision = readerNewsRevision;
  try {
    const result = await syncOffline(store, offlineSyncApi(), { news: readerNewsApi,
      cancelled: () => revision !== connectionRevision || newsRevision !== readerNewsRevision });
    if (result.error) diag(result.error);
    // Phone-only copies went up and changed their ids: the lists show the PC's documents now.
    if (result.uploaded > 0) { readerChanged(true); phone?.refreshDocs(); }
  } catch (e) { diag((e as Error).message); }
  finally { offlineSyncing = false; phone?.refreshOffline?.(); }
}
// Save from Chrome without the PC (2026-12-19, worker reader-paste; app/src/reader-paste.ts): the phone card's Paste article.
// The page or text is cleaned and saved on the phone at once, with no call. With the PC there (and a bridge that takes
// phone copies) it goes up to the PC library right away, so the online Clipped list shows it; else the sync sends it
// when the bridge is back. The glasses' Reader list is drawn again when it is on screen.
const phoneSaveOn = () => !demoConnection && phoneSaveOffered(PLUS_BUILD);
async function pastePage(raw: string): Promise<PasteResult> {
  if (!phoneSaveOn()) return { ok: false, reason: 'no-store' };
  const store = await openOffline();
  const outcome = await pasteIntoStore(raw, store);
  if (!outcome.ok) return outcome;
  let uploaded = false;
  if (store && !bridgeAway && readerPhoneCopyOffered && api.reader) {
    const up = await uploadPhoneCopies(store, offlineSyncApi()).catch(() => null);
    uploaded = !!up && !store.has(outcome.id);
    if (up?.unreachable) markReaderBridgeAway(new Error('Bridge is not connected'));
  }
  readerChanged(true);
  phone?.refreshOffline?.();
  return { ...outcome, uploaded };
}
// Open a file without the PC (2026-12-19; reader-file-phone.ts): a PDF with a text layer, text, Markdown or HTML, read and
// saved on the phone like Paste article; pdf.js loads only now (reader-pdf-load.ts). Sent to the PC as Paste article is.
async function openPhoneFile(file: PhoneFile, progress?: (done: number, total: number) => void): Promise<FileResult> {
  if (!phoneSaveOn()) return { ok: false, reason: 'no-store' };
  const store = await openOffline();
  const outcome = await openFileIntoStore(file, store, loadPdfJs, { progress });
  if (!outcome.ok) return outcome;
  if (store && !bridgeAway && readerPhoneCopyOffered && api.reader) {
    const up = await uploadPhoneCopies(store, offlineSyncApi()).catch(() => null);
    if (up?.unreachable) markReaderBridgeAway(new Error('Bridge is not connected'));
  }
  readerChanged(true);
  phone?.refreshOffline?.();
  return outcome;
}
// What the sync calls: the upload only for a bridge that takes phone copies.
const offlineSyncApi = (): SyncApi => readerPhoneCopyOffered
  ? { ...api.reader, upload: readerDocs.files ? api.reader.upload : undefined } : { ...api.reader, phoneCopy: undefined, upload: undefined };

function scheduleOfflineSync(delay = OFFLINE_SYNC_MS) {
  clearTimeout(offlineSyncTimer);
  offlineSyncTimer = setTimeout(() => { void runOfflineSync().finally(() => { if (!bridgeAway && !demoConnection) scheduleOfflineSync(); }); }, delay);
}


// ---- AI Chat ----
function availableAiEngineIds(): AiEngineId[] {
  const bridgeIds = aiConnection === 'away' ? [] : bridgeAiEngines.filter(id => id !== PHONE_AI);
  return aiEngineIdsInOrder(phoneAiAvailable() ? [...bridgeIds, PHONE_AI] : bridgeIds);
}

function effectiveAiDefaultId(): AiEngineId | null {
  const available = availableAiEngineIds();
  if (!available.length) return null;
  return aiDefaultEngine && available.includes(aiDefaultEngine) ? aiDefaultEngine : available[0];
}

function refreshAiHomeDefault() {
  moduleCache.delete('ai');
  const s = current;
  if (s?.kind === 'list' && s.module === 'ai' && !modulePending) void aiHome(positions.ai.page, undefined, s);
}

let lastAiSettingsEngines: AiEngine[] = [];
function syncAiDefaultChoice(engines: AiEngine[]) {
  lastAiSettingsEngines = engines;
  const resolved = resolveAiDefault(engines, aiDefaultEngine);
  const next = resolved.engine ? {
    engine: resolved.engine.id,
    model: resolved.engine.model,
    modelLabel: aiModelName(resolved.engine, resolved.engine.model),
    effort: resolved.engine.effort ?? null,
  } : null;
  const changed = JSON.stringify(next) !== JSON.stringify(aiDefaultChoice);
  aiDefaultChoice = next;
  if (changed) refreshAiHomeDefault();
}

async function setAiDefaultEngine(engine: AiEngineId | null) {
  const store = prefs;
  aiDefaultEngine = engine;
  if (lastAiSettingsEngines.length) {
    const resolved = resolveAiDefault(lastAiSettingsEngines, aiDefaultEngine);
    aiDefaultChoice = resolved.engine ? {
      engine: resolved.engine.id,
      model: resolved.engine.model,
      modelLabel: aiModelName(resolved.engine, resolved.engine.model),
      effort: resolved.engine.effort ?? null,
    } : null;
  } else if (aiDefaultChoice && aiDefaultChoice.engine !== engine) aiDefaultChoice = null;
  await store.set(AI_DEFAULT_ENGINE_KEY, engine ?? '');
  if (store !== prefs) return;
  refreshAiHomeDefault();
  phone?.render();
}

function applyAiEngines(available: AiEngineId[] | undefined) {
  const hadSupport = aiSupported;
  const prevDefault = effectiveAiDefaultId();
  aiSupported = available !== undefined;
  bridgeAiEngines = available?.filter(id => id !== PHONE_AI) ?? [];
  bridgeAiAvailable = bridgeAiEngines.length > 0;
  const next = withPhoneAiModule(modules, bridgeAiAvailable);
  if (next.join() !== modules.join() || hadSupport !== aiSupported) { modules = next; phone?.render(); }
  if (prevDefault !== effectiveAiDefaultId()) refreshAiHomeDefault();
}

const phoneAiAvailable = () => !demoConnection && phoneAi.keySaved;
const phoneAiCanOpen = () => !demoConnection && (phoneAi.keySaved || phoneAi.hasChats);
const withPhoneAiModule = (offered: GlassModule[], bridgeOffers: boolean) =>
  offeredModules([...offered.filter(id => id !== 'ai'), ...(bridgeOffers || phoneAiCanOpen() ? ['ai'] : [])], offered.includes('coding'));

async function updatePhoneAiKey(key: string | null) {
  await phoneAi.setKey(key);
  renderVoiceUnderstanding();
  modules = withPhoneAiModule(modules, bridgeAiAvailable);
  moduleCache.delete('ai');
  if (listFinding?.module === 'ai') listFinding.pages.clear();
  if (!modules.includes('ai') && activeModule === 'ai') {
    activeModule = modules[0] ?? 'coding';
    await showModule();
  } else refreshAiHomeDefault();
  phone?.refreshAiChats();
}

type AiSource = { item: AiItem; title: string; phoneText?: string };
function aiSource(screen: TextScreen): AiSource | null {
  const source = screen.reader;
  if (source instanceof DocReader) return { item: { kind: 'reader', id: source.item.id }, title: source.title };
  if (source instanceof ChatReader) return { item: { kind: 'chat', id: source.chat.id }, title: source.title };
  if (source?.mail) return { item: { kind: 'email', account: source.mail.account, id: source.mail.id }, title: source.title };
  return null;
}

function aiNotice(error: unknown, back: () => void) {
  // Every AI Chat failure shows its reason (aiError keeps an unknown message after 'AI chat failed') and
  // reaches the Diagnostics log, so a bare title cannot hide the cause.
  const reason = (error as Error)?.message || String(error);
  diag(`AI Chat: ${reason}`);
  return show({ kind: 'text', title: moduleLabel('ai'), text: aiError(reason), onBack: back, onClick: back });
}

// AI Chat read marks (2026-12-02; ai-chat.ts aiMarker, bridge/ai-chat.mjs): while a row's reply is being made the
// list is read again in place every 3 s, as the Reader does while a document converts, so its dot moves and the
// row turns '/' when the reply is done. Nothing is read while no reply is being made.
const AI_POLL_MS = 3000;
let aiRetryTimer: ReturnType<typeof setTimeout> | undefined;
// The marks openAi sends (POST .../read), in order; the list waits for them, so a chat just left never shows '/'.
let aiReadWrites: Promise<unknown> = Promise.resolve();
// A chat shown on the glasses has been read up to the turn it shows (snapshot.repliedAt): opening it, or a reply
// that finishes while it is on screen. sent: the newest repliedAt already sent for this opening (one POST each).
function markAiRead(snapshot: AiSummary, sent: { upTo: number }) {
  if (snapshot.unread !== true || snapshot.working === true) return;
  const upTo = typeof snapshot.repliedAt === 'number' && Number.isSafeInteger(snapshot.repliedAt) ? snapshot.repliedAt : undefined;
  if (sent.upTo >= (upTo ?? Infinity)) return;
  sent.upTo = upTo ?? Infinity;
  aiReadWrites = aiReadWrites.then(() => aiDesk.read(snapshot.id, upTo)).then(result => {
    // Row 0's '[AI Chat {N}]' and the phone's Recent chats follow at once; the list itself reads again when shown.
    if (typeof result?.listUnread === 'number') moduleUnread.ai = result.listUnread;
    moduleCache.delete('ai');
    phone?.refreshAiChats();
  }).catch(e => diag((e as Error).message));
}

function aiListColumns(row: AiSummary): SessionColumns {
  try { return aiColumns(row, aiChatEngineOffered); }
  catch (error) {
    diag(`AI Chat row ${row.id}: ${(error as Error).message}`);
    return { marker: '', title: aiTitle(row), right: `[${aiEngineName(row.engine)}]` };
  }
}

async function aiHome(page = positions.ai.page, selected = positions.ai.cursor, mounted?: SessionMenuScreen, snapshot?: Awaited<ReturnType<typeof aiDesk.chats>>) {
  clearTimeout(aiRetryTimer);
  selectThread(null);
  const owner = current, revision = moduleRevision;
  const fontRevision = listFontRevision;
  const size = aiPageSize();
  const active = () => current === owner && revision === moduleRevision && fontRevision === listFontRevision;
  const back = () => { void aiHome(); };
  const refresh = { id: 1001, label: tr('refresh'), run: back };
  const defId = effectiveAiDefaultId();
  const defChoice = defId && aiDefaultChoice?.engine === defId ? aiDefaultChoice : null;
  const selectRow: SessionColumns = aiSelectModelsColumns(defId, defChoice);
  const newRow: SessionColumns = aiNewColumns();
  try {
    if (!snapshot) await aiReadWrites;
    let result = snapshot ?? await aiDesk.chats(page, undefined, size);
    while (page > 0 && !result.items.length && active()) result = await aiDesk.chats(--page, undefined, size);
    if (!active()) return;
    const rows = result.items.filter(row => !phone?.swipeDeleteHides('ai', row.id));
    const stride = bridgeStride(result.size, aiFirstRow);
    const selectedChat = () => rows[positions.ai.cursor - aiFirstRow];
    const deleteSelected = (up?: Up) => {
      const row = selectedChat();
      if (row && !phone?.swipeDeleteHides('ai', row.id)) return confirmAiDelete(row, () => { void (up ? up() : back()); }, back);
    };
    const columns = [selectRow, newRow, ...rows.map(aiListColumns)];
    // Row 0 (2026-12-02): '[AI Chat {1}]', the chats with a reply not yet opened (bridges after 1.0.156).
    const shown = await showModuleList('ai', page, selected, {
      items: columns.map(compactRow), columns, stride, unread: result.unread,
      count: rangeLabel(page * stride.size, rows.length, result.total), firstItem: aiFirstRow - 1, itemCount: rows.length,
      pageJump: listPageJump(page, stride.size, result.total, target => aiHome(target, aiFirstRow)),
      onPreviousPage: page > 0 ? () => aiHome(page - 1, -1) : undefined,
      onNextPage: result.hasMore ? () => aiHome(page + 1, aiFirstRow) : undefined,
      menuActions: [refresh,
        { id: 1122, label: tr('aiOpenItem'), run: (up?: Up) => {
          const row = selectedChat();
          if (row?.item) return openAiItem(row, () => { void Promise.resolve(up ? up() : back()); });
        } },
        { id: 1123, label: tr('readerDelete'), run: deleteSelected },
      ],
      onDelete: deleteSelected,
      previewSwipeDelete: screen => aiHome(page, undefined, screen, result),
      onPick: index => {
        if (index === 0) void selectAiDefaultModel(back);
        else if (index === 1) void startDefaultAiChat(back);
        else if (rows[index - 2] && !phone?.swipeDeleteHides('ai', rows[index - 2].id)) void openAi(rows[index - 2].id, back);
      },
    }, mounted);
    if (rows.some(row => row.working === true)) aiRetryTimer = setTimeout(() => {
      if (current === shown && activeModule === 'ai' && fontRevision === listFontRevision && !shown.paging && !modulePending) void aiHome(page, undefined, shown);
    }, AI_POLL_MS);
  } catch (error) {
    const reason = ((error as Error)?.message || String(error)).replace(/\s+/g, ' ').trim() || 'error';
    diag(`AI Chat list: ${reason}`);
    if (!mounted && active()) {
      const failed = `${tr('aiUnavailable')}: ${reason}`.slice(0, 48);
      await showModuleList('ai', page, aiFirstRow - 1, {
        items: [compactRow(selectRow), compactRow(newRow), failed],
        columns: [selectRow, newRow, { marker: '', title: failed, right: '' }],
        headings: [3], menuActions: [refresh],
        onPick: index => {
          if (index === 0) void selectAiDefaultModel(back);
          else if (index === 1) void startDefaultAiChat(back);
        },
      });
    }
  }
}

// ---- Markets (2026-12-10; app/src/markets.ts, bridge/markets.mjs, docs/markets.md) ----
// The watchlist keeps its last data and timestamp for paging, searching and returning from a ticker.
const MARKETS_PROVIDER_MENU_ID = 1150;
let marketsWatchlist: MarketWatchlist = {};
let marketsQuoteRequest: Promise<MarketWatchlist> | undefined;
let marketsQuoteReading = false;
const marketSecurities = new Map<string, MarketSecurity>();
let marketsProviderId = '';
let marketsRevision = 0;
let marketsBridgeOffered = false;
let marketDetailScreen: TextScreen | undefined;
let marketCompanyScreen: TextScreen | undefined;
let marketsProviders: MarketsProviderInfo[] = [];
const marketsCache = new MarketsCache();
const marketsStorage = {
  get: (name: string) => bridge.getLocalStorage(name),
  set: async (name: string, value: string) => { if (!await bridge.setLocalStorage(name, value)) throw new Error('Storage write rejected'); },
};
const marketMarks = createMarketMarks(marketsStorage);
const deskMarkets = createDeskMarkets(marketsStorage, {
  ...api.markets,
  async intraday(symbol, provider, options) {
    if (!marketsProviders.some(entry => entry.id === provider && entry.intraday === true) || !api.markets.intraday) {
      throw new Error('not-supported');
    }
    return api.markets.intraday(symbol, provider, options);
  },
}, () => marketsBridgeOffered);
deskMarkets.useAutomaticSource(sampleMarkets, () => marketsProviders);
const marketsSource = (): MarketsSource => demoConnection ? api.markets : deskMarkets.source;
const currentMarketProvider = () => demoConnection ? 'demo' : deskMarkets.selectedProvider();
const marketsNeedsPhoneKey = () => !demoConnection && currentMarketProvider() === 'demo';

// ---- The HUD home (2026-12-11; app/src/hud-home/, docs/hud-home/README.md 'Glasses build v1') ----
// The v1 design as one 576x288 picture (four tiles), the start screen unless Settings > HUD home says the module list.
// The module rail at its top is the way in: a swipe moves the ball, a click opens that module; a double-click at a
// module's list (or Esc, Ctrl+0) comes back. A double-click on the HUD closes the app.
let hudStart = true;
// The PC bridge answered at the last connect: without it the bridge-only slots (messages, agenda, Claude usage) dim.
let hudBridgeUp = false;
// capabilities.hudAgenda (bridge/hud.mjs): GET /api/hud/agenda. An older bridge: the agenda list dims.
let hudAgendaOffered = false;
let hudCodingMessagesOffered = false;
let hudChangesOffered = false;
let hudCanvasContext: HudCanvas | null | undefined;
// The newest message of each unread chat the HUD shows, kept while that chat's newest message is unchanged.
const hudMessageCache = new Map<string, { date: number; message: HudMessage }>();
function hudCanvas(): HudCanvas | null {
  if (hudCanvasContext !== undefined) return hudCanvasContext;
  try {
    const canvas = document.createElement('canvas') as HTMLCanvasElement;
    canvas.width = 576; canvas.height = 288;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d', { willReadFrequently: true }) : null;
    hudCanvasContext = ctx ? { ctx: ctx as unknown as HudCanvas['ctx'] } : null;
  } catch { hudCanvasContext = null; }
  return hudCanvasContext;
}
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();
async function hudMessages(fresh = false): Promise<{ items: HudMessage[]; unread: number }> {
  // Chesly: its own read (unread chats, newest first); no dependency on the Messaging module object (2026-12-18).
  if (cheslyChatActive()) return chesly.hud.messages(7);
  if (!chat || !modules.includes('chat')) return { items: [], unread: 0 };
  const page = await chat.list(0, 15, fresh);
  const unread = page.items.filter(item => item.unread).sort((a, b) => b.date - a.date).slice(0, 7);
  const items: HudMessage[] = [];
  await Promise.all(unread.map(async (item, index) => {
    const kept = hudMessageCache.get(item.id);
    if (kept && kept.date === item.date) { items[index] = kept.message; return; }
    const conversation = await activeChatApi().messages(item.id).catch(() => null);
    const last = conversation?.messages.filter(message => !message.own).at(-1);
    const text = last ? last.text || last.voice?.transcript || (last.media ? `[${last.media.toLowerCase()}]` : '') : '';
    const message = { from: oneLine(last?.from || item.title || ''), text: oneLine(text) };
    if (conversation) hudMessageCache.set(item.id, { date: item.date, message });
    items[index] = conversation ? message : kept?.message ?? message;
  }));
  return { items, unread: page.unread };
}
async function hudAgenda(): Promise<HudEvent[] | undefined> {
  if (!hudAgendaOffered) return undefined;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const { ok, events, error } = await api.hud.agenda(zone, 4);
  return ok && !error ? events : undefined;
}
async function hudCodingMessages(live = false): Promise<HudCodingMessage[]> {
  if (!hudCodingMessagesOffered) return [];
  const result = await api.hud.codingMessages(live);
  if (!result.ok) throw new Error(result.error);
  return result.items;
}
async function hudUsage(): Promise<Record<string, number>> {
  return usageMeters(await readUsage() as unknown as Parameters<typeof usageMeters>[0]);
}
// The last /api/usage read of this app session (the HUD dials, the Usage page, wake-word "usage"), kept in memory so
// Jarvis can answer "Claude usage" from it while the PC bridge is away (jarvis-answers.ts, 2026-12-18).
let lastUsage: { usage: Usage; at: number } | null = null;
async function readUsage(): Promise<Usage> {
  const usage = await api.usage();
  if (usage && typeof usage === 'object') lastUsage = { usage, at: Date.now() };
  return usage;
}
// Unread Email: the Email module's own filter (its first page's unread count).
async function hudMailUnread(): Promise<number | null> {
  // Chesly: the count of unread threads, not the first page of a 1-row list (that counted at most 1).
  if (cheslyMailActive()) return chesly.hud.mailUnread();
  if (!mail || !modules.includes('email')) return null;
  const page = await mail.list(0, 3);
  return typeof page.unread === 'number' ? page.unread : null;
}
function refreshHudFilter(name: 'messages' | 'mail') {
  if (!hudHome.feed.running()) return;
  hudHome.feed.forget(name);
  void hudHome.feed.tick();
}
// Coding sessions waiting for you (Orca rows with needsYouAt, bridge/activity.mjs agentAttention), newest first, then the
// ones finished in the last two hours (finishedAt): workspace and title.
async function hudCoding() {
  const rows = await api.threads();
  const since = Date.now() - 2 * 3600_000;
  const ws = (row: Thread) => row.workspaceLabel || row.workspaceName || '';
  const waiting = rows.filter(row => typeof row.needsYouAt === 'number').sort((a, b) => b.needsYouAt! - a.needsYouAt!)
    .map(row => ({ state: 'waiting' as const, ws: ws(row), text: row.title }));
  const done = rows.filter(row => typeof row.needsYouAt !== 'number' && typeof row.finishedAt === 'number' && row.finishedAt > since)
    .sort((a, b) => b.finishedAt! - a.finishedAt!).map(row => ({ state: 'done' as const, ws: ws(row), text: row.title }));
  return [...waiting, ...done];
}
// Batteries: the glasses' from the SDK's device status (the glasses status line's), the phone's from the WebView's
// Battery Status API where it has one (else the option is greyed on the phone).
type BatteryLike = { level: number };
const phoneBatteryApi = () => typeof navigator !== 'undefined' && typeof (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery === 'function'
  ? (navigator as Navigator & { getBattery: () => Promise<BatteryLike> }) : null;
async function hudBatteries() {
  const api = phoneBatteryApi();
  const phoneLevel = api ? await api.getBattery().then(b => Math.round(b.level * 100), () => null) : null;
  return { glasses: glassesStatus?.batteryLevel ?? null, phone: phoneLevel };
}
// Weather from Open-Meteo, fetched on the phone (app/src/hud-home/hud-weather.ts).
const hudWeather = createHudWeather({
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now(),
  geolocation: () => (typeof navigator !== 'undefined' ? navigator.geolocation : undefined),
  load: key => prefs.get(key).then(v => v ?? ''),
  save: (key, value) => prefs.set(key, value).then(() => undefined),
  locale: () => (typeof navigator !== 'undefined' ? navigator.language : undefined),
});
const hudHome = createHudHome({
  now: () => Date.now(),
  offsetMinutes: () => -new Date().getTimezoneOffset(),
  modules: () => modules,
  active: () => activeModule,
  bridge: () => hudBridgeUp,
  messagesAvailable: () => hudBridgeUp || cheslyChatActive(),
  mailAvailable: () => hudBridgeUp || cheslyMailActive(),
  phoneMessages: () => cheslyChatActive(),
  phoneMail: () => cheslyMailActive(),
  foreground: () => !!(current?.kind === 'text' && current.hud && wakeForeground() && !glassesAway() && !wakeGlassesDisconnected()),
  canWait: () => hudChangesOffered && api.hud.direct(),
  waitForChanges: (revisions, signal) => api.hud.changes(revisions, signal).then(result => result.revisions),
  demo: () => demoConnection,
  inkLevel: () => INK_MAX, // The finished frame is dimmed at the glasses output, like every image.
  canvas: hudCanvas,
  readers: {
    provider: () => deskMarkets.selectedProvider(),
    quotas: () => deskMarkets.quota(),
    quotesFor: (symbols, provider) => deskMarkets.quotesFor(symbols, provider),
    readMessages: hudMessages,
    readCodingMessages: hudCodingMessages,
    readAgenda: hudAgenda,
    readUsage: hudUsage,
    readMailUnread: hudMailUnread,
    readCoding: hudCoding,
    readWeather: () => hudWeather.read(),
    readBatteries: hudBatteries,
  },
  tempUnit: () => hudWeather.unit(),
  motion: () => headMotionOffset,
  changed: () => { if (current?.kind === 'text' && current.hud) void repaintHud(current); },
  // The page's own timers (a test harness replaces them): the minute clock.
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
});
// Settings > HUD home (2026-12-11, worker hud-complications): this phone's changes to what each slot shows, saved as
// one JSON preference ('hud-overrides') over the bundled design; the HUD redraws at once.
let phoneHud: PhoneHud | null = null;
// The active style's changes, saved under that style's own key (styles/index.ts overridesKey).
async function saveHudOverrides(next: HudOverrides) {
  const key = overridesKey(hudHome.style().id);
  hudHome.setOverrides(next);
  await prefs.set(key, serializeOverrides(next)).catch(e => diag((e as Error).message));
  phoneHud?.render();
  if (current?.kind === 'text' && current.hud) {
    if (isTwoBandHud(current) && current.twinBandOrder !== hudHome.bandOrder()) {
      cancelHudJarvisAnimations();
      await readerWrites;
      if (current?.kind === 'text' && current.hud) void show(current, false, true);
    } else {
      void repaintHud(current);
    }
  }
}
const HUD_EDIT_ACTION = 1601;
const HUD_STYLE_ACTION = 1602;
const HUD_TEXT_SIZE_ACTION = 1603;
const HUD_NIGHT_MODE_ACTION = 1604;
const HUD_POWER_LEVEL_ACTION = 1605;
const HUD_NAMES_ACTION = 1606;

function hudTextSizeName(size: HudTextSize): string {
  return tr(size === 'large' ? 'hudTextSizeLarge' : size === 'larger' ? 'hudTextSizeLarger' : 'hudTextSizeNormal');
}
function hudNightModeName(mode: HudNightMode): string {
  return tr(mode === 'on' ? 'hudNightModeOn' : mode === 'auto' ? 'hudNightModeAuto' : 'hudNightModeOff');
}
function hudNightModeShort(mode: HudNightMode): string {
  return tr(mode === 'on' ? 'hudNightModeOn' : mode === 'auto' ? 'hudNightModeAutoShort' : 'hudNightModeOff');
}

async function setHudStyle(id: Parameters<typeof hudHome.setStyle>[0]) {
  if (!hudHome.setStyle(id)) return;
  syncHeadMotionHud(false);
  await prefs.set(HUD_STYLE_KEY, id).catch(e => diag((e as Error).message));
  await redrawHudStyle();
}

async function redrawHudStyle() {
  phoneHud?.render();
  const s = current;
  if (s?.kind !== 'text' || !s.hud) return;
  cancelHudJarvisAnimations();
  await readerWrites;
  if (current !== s) return;
  s.menuActions = hudMenu();
  await show(s, false, true);
}

// Glasses, phone settings and phone extras share the same entitlement list.
function hudEntitledIds(): string[] {
  if (PLUS_BUILD) return [...PREMIUM_HUD_STYLES];
  return usesPremiumLicences() && hudLicenceResult?.ok ? hudLicenceResult.unlockedStyles : [];
}

async function applyHudEntitlements(result: LicenceResult | null, picks: string[]) {
  hudLicenceResult = result;
  hudLicencePicks = picks;
  const unlocked = hudEntitledIds();
  phoneExtras?.setEntitlements(unlocked);
  const fellBack = hudHome.setUnlockedPremiumStyles(unlocked);
  const saveFallback = fellBack ? prefs.set(HUD_STYLE_KEY, hudHome.style().id) : Promise.resolve();
  if (headMotionSession && !privateHudStyle(hudHome.style().id)?.motion) closeHeadMotionTest();
  syncHeadMotionHud(false);
  const refreshPicker = hudStylePicker && current === hudStylePicker.screen ? hudStylePicker.refresh() : undefined;
  await Promise.all([
    saveFallback.catch(e => diag(String(e))),
    refreshPicker,
    redrawHudStyle(),
  ]);
}

async function activateHudLicence(raw: string): Promise<LicenceResult> {
  if (!usesPremiumLicences()) return { ok: false, error: 'unavailable' };
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return { ok: false, error: 'empty' };
  const res = await verifyLicence(cleaned, {
    installedPremiumIds: PREMIUM_HUD_STYLES,
    picks: hudLicencePicks,
  });
  if (!res.ok) return res;
  const nextPicks = res.mode === 'pack' ? res.picks : [];
  await prefs.set(HUD_LICENCE_KEY, cleaned).catch(() => {});
  await prefs.set(HUD_LICENCE_PICKS_KEY, serializeLicencePicks(nextPicks)).catch(() => {});
  await applyHudEntitlements(res, nextPicks);
  return res;
}

async function removeHudLicence(): Promise<void> {
  await prefs.set(HUD_LICENCE_KEY, '').catch(() => {});
  await prefs.set(HUD_LICENCE_PICKS_KEY, '').catch(() => {});
  await applyHudEntitlements(null, []);
}

async function toggleHudPackPick(styleId: string): Promise<{ ok: boolean; reason?: 'limit' | 'unknown' }> {
  if (!usesPremiumLicences() || !hudLicenceResult?.ok || hudLicenceResult.mode !== 'pack') {
    return { ok: false, reason: 'unknown' };
  }
  const toggled = togglePackPick(hudLicencePicks, styleId, hudLicenceResult.packCount, PREMIUM_HUD_STYLES);
  if (!toggled.ok) return { ok: false, reason: toggled.reason };
  await prefs.set(HUD_LICENCE_PICKS_KEY, serializeLicencePicks(toggled.picks)).catch(() => {});
  const nextResult: LicenceResult = {
    ...hudLicenceResult,
    picks: toggled.picks,
    unlockedStyles: toggled.picks,
  };
  await applyHudEntitlements(nextResult, toggled.picks);
  return { ok: true };
}

function phoneHudLicenceView() {
  if (!usesPremiumLicences()) return null;
  if (!hudLicenceResult) {
    return {
      status: 'none' as const,
      unlockedIds: [] as readonly string[],
      buyUrl: PREMIUM_BUY_URL,
      packPrices: PREMIUM_PACK_PRICES,
    };
  }
  if (!hudLicenceResult.ok) {
    return {
      status: 'error' as const,
      error: hudLicenceResult.error,
      unlockedIds: [] as readonly string[],
      buyUrl: PREMIUM_BUY_URL,
      packPrices: PREMIUM_PACK_PRICES,
    };
  }
  return {
    status: 'active' as const,
    shortId: hudLicenceResult.shortId,
    mode: hudLicenceResult.mode,
    unlockedIds: hudLicenceResult.unlockedStyles,
    packCount: hudLicenceResult.packCount,
    picks: hudLicenceResult.picks,
    expiresAt: hudLicenceResult.payload.exp,
    buyUrl: PREMIUM_BUY_URL,
    packPrices: PREMIUM_PACK_PRICES,
  };
}

async function setHudTextSize(size: HudTextSize) {
  const next = parseHudTextSize(size);
  if (!hudHome.setTextSize(next)) return;
  await prefs.set(HUD_TEXT_SIZE_KEY, next).catch(e => diag((e as Error).message));
  phoneHud?.render();
  const s = current;
  if (s?.kind !== 'text' || !s.hud) return;
  cancelHudJarvisAnimations();
  await readerWrites;
  if (current !== s) return;
  s.menuActions = hudMenu();
  await show(s, false, true);
}

async function saveHudLabelPreference(key: typeof HUD_NAMES_KEY | typeof HUD_CODE_LABEL_KEY, value: HudNames | HudCodeLabel) {
  await prefs.set(key, value).catch(e => diag((e as Error).message));
  phoneHud?.render();
  const s = current;
  if (s?.kind !== 'text' || !s.hud) return;
  if (key === HUD_CODE_LABEL_KEY) return repaintHud(s);
  // The native popup labels are part of the mounted page, so repainting only its tiles would leave the old name mode.
  cancelHudJarvisAnimations();
  await readerWrites;
  if (current !== s) return;
  s.menuActions = hudMenu();
  await show(s, false, true);
}

function setHudNames(value: HudNames) {
  if (hudHome.names() === value) return Promise.resolve();
  hudHome.setNames(value);
  return saveHudLabelPreference(HUD_NAMES_KEY, value);
}

const isSingleTileJarvis = (s: Screen | null | undefined): s is TextScreen =>
  s?.kind === 'text' && !!s.hud && (hasBottomLeftJarvis(hudHome.style().id) || hudHome.style().id === 'prism-chassis');
const isTwoBandHud = (s: Screen | null | undefined): boolean =>
  s?.kind === 'text' && !!s.hud && !!privateHudStyle(hudHome.style().id)?.bands;
const isCustomTileHud = (styleId = hudHome.style().id): boolean =>
  !!privateHudStyle(styleId)?.tiles?.length;
function hudTileDefs(styleId = hudHome.style().id): readonly HudImageTile[] {
  return privateHudStyle(styleId)?.tiles ?? FINE_TILE_IDS;
}
function singleTileJarvisIndex(styleId = hudHome.style().id): number {
  const defs = hudTileDefs(styleId);
  if (defs === FINE_TILE_IDS) return 2;
  const rect = hudJarvisRect(styleId, textPerspectiveOf(hudHome.overrides()), hudHome.textSize(), hudHome.bandOrder());
  const idx = defs.findIndex(t =>
    rect.x >= t.xPosition && rect.y >= t.yPosition
    && rect.x + rect.w <= t.xPosition + t.width && rect.y + rect.h <= t.yPosition + t.height);
  return idx >= 0 ? idx : 0;
}
function hudBands() {
  const bands = privateHudStyle(hudHome.style().id)?.bands;
  if (!bands) throw new Error('Active HUD style has no image bands');
  return bands;
}
let singleTileJarvisAnimator: HudJarvisAnimator | undefined;
let singleTileJarvisOwner: TextScreen | undefined;
let jarvisIrisFrame = 0;
let jarvisLoopMode: string | undefined;
let twinFastAnimator: HudJarvisAnimator | undefined;
let twinFastOwner: TextScreen | undefined;
let twinIrisFrame = 0;
let twinLoopMode: 'idle' | 'active' | undefined;

function cancelHudJarvisAnimations() {
  powerLevelSound.stopCommand(0, 'HUD Jarvis animations cancelled');
  singleTileJarvisOwner = undefined;
  jarvisLoopMode = undefined;
  jarvisIrisFrame = 0;
  singleTileJarvisAnimator?.cancel();
  twinFastOwner = undefined;
  twinIrisFrame = 0;
  twinLoopMode = undefined;
  twinFastAnimator?.cancel();
}

function hudJarvisVisible() {
  return !glassesAway() && !wakeGlassesDisconnected() && wakeGlassesForeground === 'foreground'
    && document.visibilityState === 'visible' && wakePageActive;
}

function canAnimateSingleTileJarvis(s: Screen | null | undefined): s is TextScreen {
  if (!isSingleTileJarvis(s) || current !== s || !s.hudPage || s.hudPage !== glassesState.items) return false;
  return !!s.jarvisBaseTile2 && hudJarvisVisible();
}

function singleTileJarvisBases(s: TextScreen): number[][] {
  const page = s.hudPage ?? [];
  const defs = hudTileDefs();
  const jIdx = singleTileJarvisIndex();
  if (isCustomTileHud()) {
    const promptTile = wakePrompt?.owner === s && !wakePrompt.closing
      ? wakePrompt.tiles.find(t => t.name === defs[jIdx].containerName)?.painted
      : undefined;
    const mounted = defs.map((tile, i) => {
      if (i === jIdx && promptTile) return promptTile;
      if (i === jIdx && s.jarvisBaseTile2) return s.jarvisBaseTile2;
      const found = page.find(it => it.kind === 'image' && it.name === tile.containerName);
      return found?.kind === 'image' && found.data ? Array.from(found.data) : new Array(tile.width * tile.height).fill(0);
    });
    return composeHudTiles(mounted, defs);
  }
  return FINE_TILES.map((_, i) => {
    if (i === 2 && s.jarvisBaseTile2) return s.jarvisBaseTile2;
    if (i === 3 && s.prismJarvisBase3) return s.prismJarvisBase3;
    const found = page.find(it => it.kind === 'image' && it.name === `fine-${i}`);
    return found?.kind === 'image' && found.data ? Array.from(found.data) : new Array(41472).fill(0);
  });
}

function ensureSingleTileJarvisAnimator(s: TextScreen): HudJarvisAnimator {
  if (!singleTileJarvisAnimator) {
    singleTileJarvisAnimator = createHudJarvisAnimator({
      async sendTile(tile2: number[]) {
        const owner = singleTileJarvisOwner;
        if (!owner || current !== owner || !isSingleTileJarvis(owner)) return false;
        const page = owner.hudPage;
        if (page !== glassesState.items) return false;
        const defs = hudTileDefs();
        const jIdx = singleTileJarvisIndex();
        const tile = defs[jIdx];
        const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ ...tile, imageData: tile2 }), page);
        if (result === undefined) return false;
        if (result !== ImageRawDataUpdateResult.success) {
          throw new Error(`Glasses rejected HUD Jarvis tile ${jIdx + 1} (${result}).`);
        }
        return owner.hudPage === page && singleTileJarvisOwner === owner && current === owner;
      },
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: id => clearTimeout(id),
      onError: e => diag((e as Error).message),
    });
  }
  if (singleTileJarvisOwner !== s) {
    singleTileJarvisOwner = s;
    jarvisLoopMode = undefined;
    singleTileJarvisAnimator.cancel();
  }
  return singleTileJarvisAnimator;
}

function queueHudQuadrant(animator: HudJarvisAnimator, s: TextScreen, page: NonNullable<TextScreen['hudPage']>,
  quadrant: number, pixels: number[]) {
  animator.queueInterleaved(`tile-${quadrant}`, async () => {
    if (current !== s || s.hudPage !== page || glassesState.items !== page) return;
    const tile = hudTileDefs()[quadrant];
    const currentTile = page.find(item => item.kind === 'image' && item.name === tile.containerName);
    if (currentTile?.kind === 'image' && currentTile.data && sameWakePixels(currentTile.data, pixels)) return;
    const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ ...tile, imageData: pixels }), page);
    if (result !== undefined && result !== ImageRawDataUpdateResult.success) {
      throw new Error(`Glasses rejected HUD tile ${quadrant + 1} (${result}).`);
    }
    if (result === ImageRawDataUpdateResult.success) diag(`HUD: tile ${quadrant + 1} sent between Jarvis frames`);
  });
}

function showPrismJarvis(s: TextScreen, page: NonNullable<TextScreen['hudPage']>, state?: HudJarvisState): number[][] {
  const base = singleTileJarvisBases(s);
  if (wakePrompt?.owner === s && !wakePrompt.closing) {
    // The Prism module dock and the caption share the lower quadrants. Keep any numbered targets above it.
    for (const i of [2, 3]) base[i] = wakePrompt.tiles[i]?.painted ?? base[i];
  }
  const frame = state?.mode === 'listening' && !wakeIdleAnimOn ? 0 : jarvisIrisFrame;
  const tiles = state ? hudHome.paintJarvis(base, state, undefined, inkLevel, false, frame, wakeIdleAnimOn, tr('wakeStandby'), tr('wakeStandbyShort')) : base;
  s.prismJarvisCaption2 = tiles[2];
  const animator = ensureSingleTileJarvisAnimator(s);
  animator.sendImmediate(tiles[2]);
  queueHudQuadrant(animator, s, page, 3, tiles[3]);
  syncSingleTileJarvisLoop();
  return tiles;
}

function nextHudIrisTile(s: TextScreen, state: HudJarvisState, progress: number) {
  jarvisIrisFrame++;
  if (hudHome.style().id === 'prism-chassis' && s.prismJarvisCaption2) {
    return hudHome.spinPrismIris(s.prismJarvisCaption2, state, inkLevel, jarvisIrisFrame);
  }
  const painted = hudHome.paintJarvis(singleTileJarvisBases(s), state, progress, inkLevel, false, jarvisIrisFrame, true, tr('wakeStandby'), tr('wakeStandbyShort'));
  return isCustomTileHud() ? sliceHudTiles(painted, hudTileDefs())[singleTileJarvisIndex()] : painted[2];
}

function syncSingleTileJarvisLoop(initialDelayMs?: number) {
  const s = current;
  if (!canAnimateSingleTileJarvis(s)) {
    jarvisLoopMode = undefined;
    singleTileJarvisAnimator?.stopLoop();
    return;
  }
  const styleId = hudHome.style().id;
  const hideIdle = hudJarvisHideWhenIdle(styleId);
  const activeState = s.singleTileJarvisState;
  const shouldSpinActive = !!activeState && (activeState.mode === 'live' || activeState.mode === 'followup') && !activeState.power;
  const shouldSpinIdle = !hideIdle && !activeState && !wakePrompt && !wakeCaption && wakeIdleAnimOn
    && wakeHomeOn() && wakeWord.phase() === 'listening';
  const frameMs = shouldSpinActive ? hudJarvisFrameMs(styleId) : hudJarvisIdleFrameMs(styleId);
  if (!shouldSpinActive && !shouldSpinIdle) {
    jarvisLoopMode = undefined;
    singleTileJarvisAnimator?.stopLoop();
    return;
  }
  const modeKey = shouldSpinActive ? activeState.mode : 'idle';
  const animator = ensureSingleTileJarvisAnimator(s);
  if (animator.isLooping() && jarvisLoopMode === modeKey) return;
  jarvisLoopMode = modeKey;
  animator.startLoop(() => {
    if (!canAnimateSingleTileJarvis(s)) {
      jarvisLoopMode = undefined;
      return null;
    }
    const st = s.singleTileJarvisState;
    if (st) {
      if (st.mode === 'final' || st.power) {
        jarvisLoopMode = undefined;
        return null;
      }
      return nextHudIrisTile(s, st, 1);
    }
    if (hudJarvisHideWhenIdle(hudHome.style().id) || !wakeIdleAnimOn || !wakeHomeOn() || wakeWord.phase() !== 'listening' || wakePrompt || wakeCaption) {
      jarvisLoopMode = undefined;
      return null;
    }
    return nextHudIrisTile(s, { mode: 'listening' }, 0);
  }, { frameMs, initialDelayMs: initialDelayMs ?? frameMs });
}

function ensureTwinFastAnimator(s: TextScreen): HudJarvisAnimator {
  if (!twinFastAnimator) {
    twinFastAnimator = createHudJarvisAnimator({
      frameMs: hudBands().frameMs,
      async sendTile(fastTile: number[]) {
        const owner = twinFastOwner;
        if (!owner || current !== owner || !isTwoBandHud(owner)) return false;
        const page = owner.hudPage;
        if (page !== glassesState.items) return false;
        const fast = hudBands().layout(owner.twinBandOrder ?? hudHome.bandOrder()).fast;
        const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ ...fast, imageData: fastTile }), page);
        if (result === undefined) return false;
        if (result !== ImageRawDataUpdateResult.success) {
          throw new Error(`Glasses rejected HUD fast band (${result}).`);
        }
        return owner.hudPage === page && twinFastOwner === owner && current === owner;
      },
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: id => clearTimeout(id),
      onError: e => diag((e as Error).message),
    });
  }
  if (twinFastOwner !== s) {
    twinFastOwner = s;
    twinLoopMode = undefined;
    twinFastAnimator.cancel();
  }
  return twinFastAnimator;
}

function twinJarvisFrameOf(s: TextScreen, state?: HudJarvisState, progress = 1, advance = false): BandJarvisFrame {
  const look = hudHome.jarvisLook();
  const { full: standbyLabel, short: standbyShort } = wakeStandbyLabels();
  const active = state ?? s.twinJarvisState;
  if (active) {
    const mode = active.power
      ? (active.power.phase === 'scan' ? 'live' : 'final')
      : active.mode === 'listening' && progress <= 0.01
        ? 'listening'
        : progress < 0.85
          ? 'wake'
          : active.mode;
    const spinning = look === 'iris' && mode !== 'final' && (mode !== 'listening' || wakeIdleAnimOn);
    const irisFrame = spinning && advance ? ++twinIrisFrame : spinning ? twinIrisFrame : 0;
    return { look, mode, text: active.text, right: active.right, dim: active.dim, progress, phase: s.twinJarvisBeat ?? 0,
      irisFrame, idleAnimated: wakeIdleAnimOn, standbyLabel, standbyShort, ...(active.power && { power: active.power }) };
  }
  if (wakeHomeOn() && wakeWord.phase() === 'listening') {
    const irisFrame = look === 'iris' && wakeIdleAnimOn ? (advance ? ++twinIrisFrame : twinIrisFrame) : 0;
    return { look, mode: 'listening', progress: 0, irisFrame, idleAnimated: wakeIdleAnimOn, standbyLabel, standbyShort };
  }
  return { look, mode: 'off', progress: 0 };
}

function twinIrisMode(s: Screen | null | undefined): 'idle' | 'active' | undefined {
  if (s?.kind !== 'text' || !isTwoBandHud(s) || !s.hudPage || s.hudPage !== glassesState.items
    || hudHome.jarvisLook() !== 'iris' || !hudJarvisVisible()) return;
  const state = s.twinJarvisState;
  if ((state?.mode === 'live' || state?.mode === 'followup') && !state.power) return 'active';
  if (!state && !wakePrompt && !wakeCaption && wakeIdleAnimOn && wakeHomeOn() && wakeWord.phase() === 'listening') return 'idle';
}

function syncTwinIrisLoop() {
  const s = current;
  const mode = twinIrisMode(s);
  if (!mode || s?.kind !== 'text') {
    twinLoopMode = undefined;
    twinFastAnimator?.stopLoop();
    return;
  }
  const animator = ensureTwinFastAnimator(s);
  if (twinLoopMode === mode && animator.isLooping()) return;
  twinLoopMode = mode;
  animator.startLoop(() => {
    if (current !== s || !twinIrisMode(s)) return null;
    const jarvis = twinJarvisFrameOf(s, undefined, 1, true);
    return hudHome.renderFastBox({ jarvis, numbered: !!s.twinWakeNumbered, userLevel: inkLevel });
  }, { frameMs: hudBands().frameMs, initialDelayMs: hudBands().frameMs });
}

function syncHudIrisLoops() {
  syncSingleTileJarvisLoop();
  syncTwinIrisLoop();
}

function stepHudBall(s: TextScreen, step: -1 | 1): boolean {
  const prev = hudHome.ball();
  if (!hudHome.cycleBall(step)) return false;
  if (!isTwoBandHud(s) || s.hudPage !== glassesState.items) {
    void repaintHud(s);
    return true;
  }
  const next = hudHome.ball();
  const layout = hudBands().layout(s.twinBandOrder ?? hudHome.bandOrder());
  const numbered = !!s.twinWakeNumbered;
  const frames = hudBands().railSteps.map(t => {
    const { x, trail } = hudBands().interpolateOrb(prev, next, modules.length, t, layout.fast.xPosition, layout.fast.width);
    const jarvis = twinJarvisFrameOf(s, undefined, 1, true);
    return hudHome.renderFastBox({ jarvis, orbX: x, orbTrail: trail, numbered, userLevel: inkLevel });
  });
  ensureTwinFastAnimator(s).animate(frames, { frameMs: hudBands().frameMs });
  return true;
}

async function setHudNightMode(mode: HudNightMode) {
  const next = parseHudNightMode(mode);
  if (!hudHome.setNightMode(next)) return;
  await prefs.set(HUD_NIGHT_MODE_KEY, next).catch(e => diag((e as Error).message));
  phoneHud?.render();
  const s = current;
  if (s?.kind !== 'text' || !s.hud) return;
  cancelHudJarvisAnimations();
  await readerWrites;
  if (current !== s) return;
  s.menuActions = hudMenu();
  await show(s, false, true);
}

let hudStylePicker: { screen: Screen | null; refresh: () => Promise<void> | undefined } | undefined;

function showHudStyles(owner: Screen, up?: Up) {
  const styles = hudHome.styles();
  if (styles.length < 2) return;
  const selected = Math.max(0, styles.findIndex(style => style.id === hudHome.style().id));
  const labels = styles.map((style, i) => `${i === selected ? '[x]' : '[ ]'} ${style.name}`);
  const title = tr('hudStyleLabel');
  let choosing = false;
  const pick = (i: number) => {
    const picker = current;
    if (!styles[i] || choosing) return;
    choosing = true;
    void setHudStyle(styles[i].id).then(() => {
      if (current === picker) return showHud();
    }).catch(e => diag((e as Error).message)).finally(() => { choosing = false; });
  };
  let shown: Promise<void>;
  if (styles.length > 8) {
    const at = selected + 1;
    const screen: SessionMenuScreen = {
      kind: 'list', textPicker: true, twoColLeftRows: Math.ceil(styles.length / 2), title,
      items: [title, ...labels], headings: [0], selected: at, paintedSelection: at,
      onPick: i => { if (i >= 1 && i <= styles.length) pick(i - 1); },
      onBack: () => { void Promise.resolve((up ?? showHud)()).catch(e => diag((e as Error).message)); },
    };
    shown = show(screen);
  } else {
    shown = showTextPicker(owner, labels, selected, pick, up ?? showHud, title);
  }
  hudStylePicker = { screen: current, refresh: () => showHudStyles(owner, up) };
  return shown;
}

function showHudTextSizes(owner: Screen, up?: Up) {
  const selected = HUD_TEXT_SIZES.indexOf(hudHome.textSize());
  const labels = HUD_TEXT_SIZES.map((size, i) => `${i === selected ? '[x]' : '[ ]'} ${hudTextSizeName(size)}`);
  let choosing = false;
  return showTextPicker(owner, labels, selected >= 0 ? selected : 0, i => {
    const picker = current;
    const picked = HUD_TEXT_SIZES[i];
    if (!picked || choosing) return;
    choosing = true;
    void setHudTextSize(picked).then(() => {
      if (current === picker) return showHud();
    }).catch(e => diag((e as Error).message)).finally(() => { choosing = false; });
  }, up ?? showHud, tr('hudTextSizeTitle'));
}

function showHudNightModes(owner: Screen, up?: Up) {
  const selected = HUD_NIGHT_MODES.indexOf(hudHome.nightMode());
  const labels = HUD_NIGHT_MODES.map((mode, i) => `${i === selected ? '[x]' : '[ ]'} ${hudNightModeName(mode)}`);
  let choosing = false;
  return showTextPicker(owner, labels, selected >= 0 ? selected : 0, i => {
    const picker = current;
    const picked = HUD_NIGHT_MODES[i];
    if (!picked || choosing) return;
    choosing = true;
    void setHudNightMode(picked).then(() => {
      if (current === picker) return showHud();
    }).catch(e => diag((e as Error).message)).finally(() => { choosing = false; });
  }, up ?? showHud, tr('hudNightModeTitle'));
}
// A symbol typed on the phone: asked of the selected source once (Demo mode: the Demo data). true: it has a price.
async function hudCheckTicker(symbol: string): Promise<boolean> {
  if (demoConnection) return !!(await api.markets.detail(symbol, 'demo').catch(() => null))?.quote?.last;
  const provider = deskMarkets.selectedProvider();
  const rows = await deskMarkets.quotesFor([symbol], provider).catch(() => []);
  const row = rows.find(r => r.symbol === symbol) ?? rows[0];
  return typeof row?.last === 'number' && Number.isFinite(row.last) && !row.error;
}
function marketProviderName(id: string): string {
  return (id === 'demo' ? DEMO_MARKETS_PROVIDER.source : marketsProviders.find(provider => provider.id === id)?.source)
    ?? ({ bloomberg: 'Bloomberg', 'twelve-data': 'Twelve Data', fmp: 'FMP', 'twelve-fmp': 'Twelve Data + FMP' } as Record<string, string>)[id] ?? id;
}
function hudMenu(): NonNullable<TextScreen['menuActions']> {
  const styleLabel = tr('hudStyleMenu', hudHome.style().name);
  const sizeLabel = tr('hudTextSizeMenu', hudTextSizeName(hudHome.textSize()));
  const nightLabel = tr('hudNightModeMenu', hudNightModeShort(hudHome.nightMode()));
  const enc = new TextEncoder();
  return [
    {
      id: HUD_POWER_LEVEL_ACTION,
      label: tr('hudDetectPowerLevel'),
      run: async () => {
        if (current?.kind !== 'text' || !current.hud) await showHud();
        if (current?.kind === 'text' && current.hud) queueHudMenuPower(current);
      },
    },
    { ...extraDimmingAction(LIST_DIMMING_ACTION, showHud), run: (up?: Up) => showExtraDimming(up ?? showHud, showHud) },
    ...(hudHome.styles().length > 1
      ? [{ id: HUD_STYLE_ACTION, label: enc.encode(styleLabel).length <= 32 ? styleLabel : tr('hudStyleLabel'),
        run: (up?: Up) => { if (current) return showHudStyles(current, up); } }]
      : []),
    { id: HUD_TEXT_SIZE_ACTION, label: enc.encode(sizeLabel).length <= 24 ? sizeLabel : tr('hudTextSizeTitle'),
      run: (up?: Up) => current && showHudTextSizes(current, up) },
    { id: HUD_NIGHT_MODE_ACTION, label: enc.encode(nightLabel).length <= 24 ? nightLabel : tr('hudNightModeTitle'),
      run: (up?: Up) => current && showHudNightModes(current, up) },
    { id: HUD_NAMES_ACTION, label: tr('hudNamesMenu', tr(hudHome.names() === 'full' ? 'hudNamesFull' : 'hudNamesInitials')),
      run: () => setHudNames(hudHome.names() === 'full' ? 'initials' : 'full') },
    // Ask AI (2026-12-18): about what the HUD shows (app/src/ask-ai.ts hudInputLines). A fresh HUD screen object carries
    // the snapshot and brings Back to the HUD, also when the Ctrl+, list ran it.
    ...(askAiPageReachable() ? [{ id: ASK_AI_PAGE_MENU_ID, label: tr('aiAsk'), run: (up?: Up) => openAskAi({ screen: hudScreen(), up }) }] : []),
    { id: HUD_EDIT_ACTION, label: tr('hudEditOnPhone'), run: () => { phone?.revealSetting?.('hud-slots'); } },
  ];
}
function hudScreen(): TextScreen {
  return { kind: 'text', title: 'HUD', text: '', hud: true, fine: 'scientifica', menuActions: hudMenu(),
    askAiPage: () => hudPage(hudInputLines(hudHome.snapshot())) };
}
async function showHud() {
  cancelModuleSwitch();
  if (current?.kind === 'list') current.strip = undefined;
  hudHome.resetBall();
  // The outline fonts (the clock's, the rail's) before the first draw; a font that fails draws in the fallback.
  await loadHudFonts().catch(() => []);
  const screen = hudScreen();
  await show(screen);
  if (current === screen) hudHome.start();
}
// Draw the HUD and send the tiles whose pixels changed (none: nothing is sent).
async function paintHud(s: TextScreen): Promise<boolean> {
  const page = s.hudPage;
  if (current !== s || page !== glassesState.items || s.hudPageStyle !== hudHome.style().id) return false;
  const send = async (tile: HudImageTile, pixels: number[]) => {
    const revision = wakeForegroundRevision;
    const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ ...tile, imageData: pixels }), page);
    if (result === ImageRawDataUpdateResult.success && revision === wakeForegroundRevision
      && wakeGlassesForeground === 'background' && current === s && s.hudPage === page && page === glassesState.items
      && s.hudPageStyle === hudHome.style().id && privateHudStyle(s.hudPageStyle)?.motion) {
      // This acknowledgement is evidence for motion on this HUD only. It does not resume the microphone.
      motionForegroundRevision = revision;
      syncHeadMotionHud();
    }
    return result;
  };
  if (isTwoBandHud(s)) {
    const deferFast = () => twinFastAnimator?.deferHudRepaint(() => { if (s.hudPage === page && current === s) void repaintHud(s); });
    const order = s.twinBandOrder ?? hudHome.bandOrder();
    const layout = hudBands().layout(order);
    const animator = twinFastOwner === s ? twinFastAnimator : undefined;
    if (animator?.isLooping() && !animator.isAnimating()) {
      const { slow } = hudBands().extract(hudHome.frame(inkLevel).tiles, order);
      animator.queueInterleaved('hud-slow', async () => {
        if (current !== s || s.hudPage !== page || glassesState.items !== page) return;
        const tile = layout.slow;
        const item = page.find(item => item.kind === 'image' && item.name === tile.containerName);
        if (item?.kind === 'image' && item.data && sameWakePixels(item.data, slow)) return;
        const result = await send(tile, slow);
        if (result !== undefined && result !== ImageRawDataUpdateResult.success) {
          throw new Error(`Glasses rejected HUD ${tile.containerName} (${result}).`);
        }
        if (result === ImageRawDataUpdateResult.success) diag('HUD: slow band sent between Jarvis frames');
      });
      return true;
    }
    if (deferFast()) return true;
    if (wakePrompt?.owner === s && !wakePrompt.dispatching) return true;
    const frame = hudHome.frame(inkLevel);
    const bands = hudBands().extract(frame.tiles, order);
    const jarvis = twinJarvisFrameOf(s);
    const fastTile = jarvis.mode === 'off' && !s.twinWakeNumbered
      ? bands.fast
      : hudHome.renderFastBox({ jarvis, numbered: !!s.twinWakeNumbered, userLevel: inkLevel });
    const bandDefs = [layout.slow, layout.fast];
    const bandPixels = [bands.slow, fastTile];
    const images = page.filter(item => item.kind === 'image');
    const before = bandDefs.map(tile => images.find(item => item.id === tile.containerID && item.name === tile.containerName)?.data);
    let sent = 0;
    for (const i of changedTiles(before, bandPixels)) {
      if (current !== s || s.hudPage !== page || glassesState.items !== page) return false;
      if (deferFast()) return true;
      const tile = bandDefs[i];
      const result = await send(tile, bandPixels[i]);
      if (result === undefined) continue;
      if (result !== ImageRawDataUpdateResult.success) throw new Error(`Glasses rejected HUD ${tile.containerName} (${result}).`);
      if (i === 1 && s.hudPage === page && isTwoBandHud(s)) twinFastAnimator?.noteExternalTile(bandPixels[1]);
      sent++;
    }
    if (sent) diag(`HUD (2-band): drawn in ${frame.ms} ms, ${sent}/2 band(s) sent`);
    syncTwinIrisLoop();
    return current === s;
  }
  const defer = () => singleTileJarvisAnimator?.deferHudRepaint(() => { if (s.hudPage === page && current === s) void repaintHud(s); });
  if (isSingleTileJarvis(s) && singleTileJarvisAnimator?.isAnimating() && defer()) {
    return true;
  }
  if (wakePrompt?.owner === s && !wakePrompt.dispatching) return true;
  const frame = hudHome.frame(inkLevel);
  const base = frame.tiles;
  const defs = hudTileDefs();
  const custom = isCustomTileHud();
  const jIdx = singleTileJarvisIndex();
  const mountedBase = custom ? sliceHudTiles(base, defs) : base;
  if (isSingleTileJarvis(s)) s.jarvisBaseTile2 = mountedBase[jIdx].slice();
  const prism = hudHome.style().id === 'prism-chassis';
  if (prism) s.prismJarvisBase3 = base[3];
  const jarvisIdleFrame = wakeIdleAnimOn ? jarvisIrisFrame : 0;
  const hideIdle = hudJarvisHideWhenIdle(hudHome.style().id);
  const tiles = isSingleTileJarvis(s) && s.singleTileJarvisState
    ? hudHome.paintJarvis(base, s.singleTileJarvisState, 1, inkLevel, false, jarvisIrisFrame, true, tr('wakeStandby'), tr('wakeStandbyShort'))
    : !hideIdle && wakeHomeOn() && wakeWord.phase() === 'listening'
      ? hudHome.paintJarvis(base, { mode: 'listening' }, isSingleTileJarvis(s) ? 0 : undefined, inkLevel, false,
          isSingleTileJarvis(s) ? jarvisIdleFrame : undefined, isSingleTileJarvis(s) ? wakeIdleAnimOn : undefined, tr('wakeStandby'), tr('wakeStandbyShort'))
      : base;
  if (prism) s.prismJarvisCaption2 = tiles[2];
  const mountedTiles = custom ? sliceHudTiles(tiles, defs) : tiles;
  // Captions and numbered Jarvis targets also paint these containers. Diff against the acknowledged
  // pixels from every producer, including after remounts, so a stale HUD cache cannot hide a dirty tile.
  const images = page.filter(item => item.kind === 'image');
  const before = defs.map(tile => images.find(item => item.id === tile.containerID && item.name === tile.containerName)?.data);
  const dirty = changedTiles(before, mountedTiles);
  // While a list caption's Frosted Iris spins, interleave other-quadrant updates
  // 1-for-1 between iris frames so clock, lists, prices and rail never starve while keeping 1 write in flight.
  if (isSingleTileJarvis(s) && singleTileJarvisAnimator?.isLooping() && singleTileJarvisOwner === s) {
    const slowIdle = !s.singleTileJarvisState && hudJarvisIdleFrameMs(hudHome.style().id) > 500;
    let queued = 0;
    for (const [i, pixels] of mountedTiles.entries()) {
      // A tile can return to its acknowledged pixels while an older update is queued or in flight.
      // Replace that update too, or it can overwrite the current list after the next iris frame.
      if (!dirty.includes(i) && !singleTileJarvisAnimator.hasInterleaved(`tile-${i}`)) continue;
      if (i === jIdx) {
        if (slowIdle) {
          singleTileJarvisAnimator.sendImmediate(pixels);
          queued++;
        }
        continue; // Fast-ticking Jarvis loops pick up the updated s.jarvisBaseTile2 on the very next iris tick.
      }
      queueHudQuadrant(singleTileJarvisAnimator, s, page, i, pixels);
      queued++;
    }
    if (queued) diag(`HUD: drawn in ${frame.ms} ms, ${queued} tile(s) interleaved`);
    return current === s;
  }
  let sent = 0;
  for (const i of dirty) {
    if (current !== s || s.hudPage !== page || glassesState.items !== page) return false;
    if (isSingleTileJarvis(s) && singleTileJarvisAnimator?.isAnimating() && defer()) {
      return true;
    }
    const tile = defs[i];
    const result = await send(tile, mountedTiles[i]);
    if (result === undefined) continue;
    if (result !== ImageRawDataUpdateResult.success) throw new Error(`Glasses rejected HUD tile ${i + 1} (${result}).`);
    if (i === jIdx && s.hudPage === page && isSingleTileJarvis(s)) singleTileJarvisAnimator?.noteExternalTile(mountedTiles[jIdx]);
    sent++;
  }
  if (sent) diag(`HUD: drawn in ${frame.ms} ms, ${sent}/${defs.length} tile(s) sent`);
  if (isSingleTileJarvis(s) && current === s && s.hudPage === page) syncSingleTileJarvisLoop();
  return current === s;
}
function repaintHud(s: TextScreen, mounting = false) {
  const page = s.hudPage;
  const paint = readerWrites.then(async () => {
    if (current === s && s.hudPage === page) await paintHud(s);
  });
  readerWrites = paint.catch(e => { if (!mounting) diag((e as Error).message); });
  return mounting ? paint : readerWrites;
}
// A click on the HUD (or Enter, a phone-bar pick, Ctrl+1..5): open the module under the ball (or the one named), at
// its kept page and row.
async function openFromHud(chosen?: GlassModule) {
  const next = chosen ?? hudHome.ballModule() as GlassModule | undefined;
  if (!next || !modules.includes(next)) return;
  cancelHudJarvisAnimations();
  hudHome.stop();
  const revision = next !== activeModule || modulePending ? selectModule(next) : moduleRevision;
  await finishModuleSwitch(current, revision).catch(e => diag((e as Error).message));
}

const marketPrefetcher = createMarketPrefetcher({
  isActive: () => !demoConnection && (activeModule === 'markets'
    || current === marketDetailScreen || current === marketCompanyScreen
    || (current?.kind === 'list' && current.module === 'markets')),
  isBusy: () => !!marketsQuoteRequest,
  isSavedToday: (provider, symbol) => marketsCache.isCompanySavedToday(provider, symbol),
  isCandidate: symbol => companyCandidate(symbol),
  async fetchCompany(provider, symbol) {
    const source = marketsSource();
    if (!source.company || !mayOfferCompany(provider, marketsProviders)) return;
    const revision = marketsRevision;
    const view = await source.company(symbol, provider);
    if (revision !== marketsRevision) return;
    const key = `${provider}:company:${symbol}`;
    const prior = marketSecurities.get(key) ?? marketsCache.getSecurity(provider, 'company', symbol);
    const merged: MarketSecurity = prior ? { ...prior, view } : { view };
    marketSecurities.set(key, merged);
    marketsCache.setSecurity(provider, 'company', symbol, merged);
  },
});

function hasSavedPrices(answer: MarketWatchlist['answer']): boolean {
  return !!answer?.items.some(item => typeof item.last === 'number');
}

function hydrateSavedWatchlist(provider: string, watchlist?: readonly string[]): boolean {
  if (hasSavedPrices(marketsWatchlist.answer) && marketsWatchlist.answer?.provider === provider) return true;
  const saved = marketsCache.getWatchlist(provider);
  if (!saved) return false;
  if (watchlist?.length) {
    const bySymbol = new Map(saved.items.map(item => [item.symbol, item]));
    const items = watchlist.map(symbol => bySymbol.get(symbol) ?? { symbol });
    if (!items.some(item => typeof item.last === 'number')) return false;
    marketsWatchlist = { answer: { ...saved, items } };
  } else {
    marketsWatchlist = { answer: saved };
  }
  marketsProviderId = saved.provider;
  return true;
}

function seedMarketsWatchlist(settings: MarketsSettings, previous = marketsWatchlist) {
  const provider = settings.provider === COMBINED
    ? combinedProviderInfo()
    : settings.providers.find(item => item.id === settings.provider);
  marketsProviderId = settings.provider;
  if (!provider) return;
  const kept = previous.answer?.provider === provider.id ? previous.answer : marketsCache.getWatchlist(provider.id);
  const keyNowSaved = !demoConnection && deskMarkets.keySaved(provider.id);
  const bySymbol = new Map(kept?.items
    .filter(item => !(keyNowSaved && (item.error === 'fmp-key-required' || item.error === 'twelve-key-required')))
    .map(item => [item.symbol, item]));
  marketsWatchlist = { answer: {
    ok: true, provider: provider.id, source: provider.source, delayNote: provider.delayNote,
    asOf: kept?.asOf ?? '', stale: kept?.stale, dailyLimitReset: kept?.dailyLimitReset,
    items: settings.watchlist.map(symbol => bySymbol.get(symbol) ?? { symbol }),
  }, error: kept?.stale?.error, failed: kept && previous.answer?.provider === provider.id && previous.failed };
}

function resetMarketsReads() {
  marketsRevision++;
  marketsWatchlist = {};
  marketsQuoteRequest = undefined;
  marketsQuoteReading = false;
  marketsProviderId = '';
  marketSecurities.clear();
  marketPrefetcher.stop();
}

async function marketsChanged(settings?: MarketsSettings, fromPicker = false) {
  // Settings > HUD home offers the new watchlist and marks the indices this source cannot give.
  void phoneHud?.refreshWatchlist();
  const previous = marketsWatchlist;
  resetMarketsReads();
  const switched = !settings || previous.answer?.provider !== settings.provider;
  if (settings) {
    if (settings.max > 0) void marketMarks.retain(settings.provider, settings.watchlist);
    seedMarketsWatchlist(settings, previous);
  }
  moduleCache.delete('markets');
  phone?.render();
  if (fromPicker) phone?.reloadMarkets();
  if (settings) phone?.marketsQuotes(marketsWatchlist);
  const s = current;
  const hasBlankRows = !!marketsWatchlist.answer?.items.some(item =>
    typeof item.last !== 'number' && !item.error && !item.dailyLimitReset && item.retrySeconds === undefined);
  const needRead = switched || hasBlankRows;
  if (fromPicker) return needRead ? refreshMarkets(undefined, 0, marketsFirstRow) : marketsHome(0, marketsFirstRow);
  if (s && (s === marketDetailScreen || s === marketCompanyScreen)) return needRead ? refreshMarkets(undefined, 0, marketsFirstRow) : marketsHome(0, marketsFirstRow);
  if (s?.kind === 'list' && s.module === 'markets' && !modulePending) return needRead ? refreshMarkets(s) : marketsHome(undefined, undefined, s);
  if (needRead) await readMarketsWatchlist();
}

// The phone and glasses can open together. They share the same in-flight watchlist read.
function readMarketsWatchlist(force = false): Promise<MarketWatchlist> {
  if (marketsQuoteRequest && !force) return marketsQuoteRequest;
  const revision = marketsRevision;
  const previous = marketsWatchlist.answer;
  const hasSaved = hasSavedPrices(previous);
  // No spinner / working dots on background refresh when saved prices are already on screen.
  // Explicit user Refresh (force=true) still animates the kept rows to confirm the press.
  marketsQuoteReading = force || !hasSaved;
  const request = marketsSource().quotes(undefined, force ? { refresh: true } : undefined).then(answer => ({
    answer, error: answer.stale?.error, failed: !isPhoneMarketsProvider(answer.provider) && !!answer.stale,
  }), error => {
    const code = marketReadError(error);
    diag('Markets: ' + code);
    return { error: code, failed: true, answer: previous && { ...previous, stale: { error: code } } };
  }).then(result => {
    if (revision === marketsRevision) {
      marketsWatchlist = result;
      marketsProviderId = result.answer?.provider ?? '';
      if (marketsQuoteRequest === request) {
        marketsQuoteRequest = undefined;
        marketsQuoteReading = false;
      }
      if (result.answer) {
        if (!result.failed && result.answer.provider !== 'demo' && hasSavedPrices(result.answer)) marketsCache.setWatchlist(result.answer.provider, result.answer);
        void marketMarks.baseline(result.answer, result.failed);
      }
      moduleCache.delete('markets');
      phone?.marketsQuotes(result);
    }
    return result;
  });
  marketsQuoteRequest = request;
  phone?.marketsQuotes({ ...marketsWatchlist, reading: marketsQuoteReading });
  return request;
}

async function refreshMarkets(mounted?: SessionMenuScreen, page?: number, selected?: number, force = false) {
  let owner = current;
  const revision = moduleRevision, dataRevision = marketsRevision;
  const active = () => current === owner && revision === moduleRevision && dataRevision === marketsRevision;
  const t0 = Date.now();
  let hasSaved = hydrateSavedWatchlist(currentMarketProvider());
  if (!marketsWatchlist.answer) {
    // The settings supply ticker names before the first quotes arrive.
    const settings = await marketsSource().settings().catch(() => undefined);
    if (!active()) return;
    if (settings && !marketsWatchlist.answer) {
      seedMarketsWatchlist(settings);
      hasSaved = hasSavedPrices(marketsWatchlist.answer);
    }
  }
  const request = readMarketsWatchlist(force);
  const shown = await marketsHome(page, selected, mounted);
  const savedMs = hasSaved ? Date.now() - t0 : null;
  if (!mounted) owner = shown ?? owner;
  const result = await request;
  diag(formatMarketTiming('watchlist', savedMs, Date.now() - t0), true, 'markets-watchlist');
  if (active()) await marketsHome(undefined, undefined, shown ?? mounted);
  else if (revision === moduleRevision && dataRevision === marketsRevision &&
    current?.kind === 'list' && current.module === 'markets') await marketsHome(undefined, undefined, current);
  if (!demoConnection && revision === moduleRevision && dataRevision === marketsRevision && result.answer && result.answer.provider !== 'demo') {
    marketPrefetcher.start(result.answer.provider, result.answer.items.map(item => item.symbol));
  }
  return result;
}

async function refreshMarketsFromPhone(force = false) {
  const owner = current;
  if (owner?.kind === 'list' && owner.module === 'markets' && !modulePending) return await refreshMarkets(owner, undefined, undefined, force) ?? marketsWatchlist;
  const t0 = Date.now();
  const hasSaved = hydrateSavedWatchlist(currentMarketProvider());
  const savedMs = hasSaved ? Date.now() - t0 : null;
  const result = await readMarketsWatchlist(force);
  diag(formatMarketTiming('watchlist', savedMs, Date.now() - t0), true, 'markets-watchlist');
  return result;
}

const marketsRowsPerPage = () => marketsPageSize() - Number(!!marketsWatchlist.error) - Number(marketsNeedsPhoneKey());
const marketsColumns = (quote: MarketQuote) => {
  const reading = marketsQuoteReading;
  return marketColumns(quote, marketMarks.marker(marketsProviderId, quote, reading, !!marketsWatchlist.failed), reading, marketsProviderId);
};

function recordMarketOpen(provider: string, symbol: string, result: MarketSecurity) {
  if (!('error' in result)) {
    const name = 'view' in result ? result.view.name : result.detail.quote.name;
    deskMarkets.recordStockOpen(provider, { symbol, name: name || symbol });
  }
  const answer = marketsWatchlist.answer;
  const row = answer?.provider === provider ? answer.items.find(item => item.symbol === symbol) : undefined;
  if (!answer || !row) return; // A result from a removed ticker or a previous source.
  const detail = 'detail' in result && result.detail;
  const quote = detail && !detail.stale && usableMarketPrice(detail.quote) ? detail.quote : undefined;
  const price = 'view' in result && !result.view.stale ? result.view.valuation?.price : quote?.last;
  if (!knownPrice(price)) return;
  void marketMarks.markSeen(provider, symbol, price);
  if (!marketsWatchlist.failed && usableMarketPrice(row) && row.last !== price) {
    // Use the price the ticker just showed. Keep the day's move based on the previous close.
    const close = row.previousClose ?? (knownPrice(row.change) ? row.last - row.change : undefined);
    const change = knownPrice(close) ? price - close : undefined;
    const next = quote ? { ...row, ...quote } : { ...row, last: price, change, changePct: close ? (price - close) / close * 100 : undefined };
    marketsWatchlist = { ...marketsWatchlist, answer: { ...answer, items: answer.items.map(item => item === row ? next : item) } };
  }
  moduleCache.delete('markets');
  phone?.marketsQuotes({ ...marketsWatchlist, reading: !!marketsQuoteRequest });
}

async function setMarketThreshold(value: MarketThreshold) {
  await marketMarks.setThreshold(value);
  moduleCache.delete('markets');
  const screen = current;
  if (screen?.kind === 'list' && screen.module === 'markets') await marketsHome(undefined, undefined, screen);
}

async function marketsHome(page = positions.markets.page, selected = positions.markets.cursor, mounted?: SessionMenuScreen): Promise<SessionMenuScreen | undefined> {
  selectThread(null);
  const { answer, error } = marketsWatchlist;
  const refresh = { id: 1001, label: tr('refresh'), run: () => refreshMarkets(undefined, undefined, undefined, true) };
  const providerLabel = answer?.provider === COMBINED ? COMBINED_NAME : answer?.source || '-';
  const providerRow = { id: MARKETS_PROVIDER_MENU_ID, label: tr('marketsProvider', providerLabel), run: (up?: Up) => pickMarketsProvider(up) };
  if (!answer) {
    const reading = !!marketsQuoteRequest;
    const failed: SessionColumns = { marker: error && !reading ? '?' : '', busy: reading, title: error && !reading ? marketsErrorText(error) : tr('loadingShort'),
      right: error && !reading ? tr('marketsRetry') : '' };
    return showModuleList('markets', 0, marketsFirstRow, {
      items: [compactRow(failed)], columns: [failed], count: '', firstItem: 0, itemCount: 0,
      menuActions: [refresh, providerRow], onPick: () => { if (error) void refreshMarkets(undefined, undefined, undefined, true); },
    }, mounted);
  }
  const size = marketsRowsPerPage();
  const pages = Math.max(1, Math.ceil(answer.items.length / size));
  page = Math.min(page, pages - 1);
  const rows = answer.items.slice(page * size, (page + 1) * size);
  const empty: SessionColumns = { marker: '', title: tr('marketsEmpty'), right: '' };
  const columns = rows.length ? rows.map(marketsColumns) : [empty];
  const headings = rows.length ? [] : [1];
  if (marketsNeedsPhoneKey()) {
    headings.push(columns.length + marketsFirstRow);
    columns.push({ marker: '', title: tr('marketsPhoneSetup'), right: '' });
  } else if (isPhoneMarketsProvider(answer.provider) && rows.length) {
    headings.push(columns.length + marketsFirstRow);
    columns.push({ marker: '', title: twelveDataListNote(rows, answer.delayNote, answer.provider, answer.source), right: '' });
  }
  if (error) {
    headings.push(columns.length + marketsFirstRow);
    columns.push({ marker: '?', title: marketsErrorText(error), right: '' });
  }
  return showModuleList('markets', page, selected, {
    items: columns.map(compactRow), columns, stride: { size, limit: Infinity, first: marketsFirstRow },
    headings,
    count: marketsHead(answer, page, pages), firstItem: 0, itemCount: rows.length,
    pageJump: { index: page, last: pages - 1, open: target => marketsHome(target, marketsFirstRow) },
    onPreviousPage: page > 0 ? () => marketsHome(page - 1, -1) : undefined,
    onNextPage: page + 1 < pages ? () => marketsHome(page + 1, marketsFirstRow) : undefined,
    menuActions: [refresh, providerRow],
    onPick: index => { const row = rows[index]; if (row) void openMarketSecurity(row.symbol, () => marketsHome()); },
  }, mounted);
}

// The quote and consensus pages retain their data time and their current page on refresh.
function quoteTicker(symbol: string, result: MarketSecurity): TickerScreen {
  const provider = 'detail' in result ? result.detail.provider : currentMarketProvider();
  const leadPages = tickerLeadPages(result, provider);
  if (!('detail' in result)) {
    const text = marketsErrorText('error' in result ? result.error : 'failed');
    return { heading: displaySymbol(symbol), pages: [], footer: '', quoteText: text, leadPages };
  }
  const detail = result.detail, footer = sourceLine(detail, Date.now(), true);
  const [heading, ...lines] = detailLines(detail, Date.now(), true);
  if (lines.at(-1) === footer) lines.pop();
  return { heading, pages: [], footer, quoteText: lines.join('\n'), leadPages };
}

async function openMarketDetail(symbol: string, first: MarketSecurity, read: (force?: boolean) => Promise<MarketSecurity>, back: () => unknown,
  opened?: (result: MarketSecurity) => void, background?: Promise<MarketSecurity>, startedAt?: number, lookupProvider?: string) {
  const screen: TextScreen = { kind: 'text', title: ' ', text: '', tickerView: quoteTicker(symbol, first) };
  marketDetailScreen = screen;
  let reading = !!background;
  const applyDetail = async (next: MarketSecurity, notifyOpen = false) => {
    if (current !== screen) return;
    const ticker = quoteTicker(symbol, next);
    ticker.pendingPage = screen.tickerView?.pendingPage;
    screen.tickerView = ticker;
    layoutQuoteTicker(screen);
    await repaintTicker(screen);
    if (notifyOpen && current === screen) opened?.(next);
  };
  const refresh = async () => {
    if (current !== screen || reading) return;
    reading = true;
    const t0 = Date.now();
    try {
      const next = await read(true);
      const kind = next.daily ? 'daily' : next.intraday ? 'intraday' : 'quote';
      diag(formatMarketTiming(`${displaySymbol(symbol)} ${kind}`, 0, Date.now() - t0), true, 'markets-ticker');
      await applyDetail(next);
    } finally { reading = false; }
  };
  const actions = [{ id: 1001, label: tr('refresh'), run: async (up?: Up) => { if (up) await show(screen); await refresh(); } },
    ...marketLookupActions(screen, symbol, lookupProvider)];
  screen.onClick = () => retryTickerPage(screen, refresh);
  screen.onBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  await showMarketTicker(screen, actions);
  const savedMs = background && startedAt !== undefined ? Date.now() - startedAt : null;
  if (current === screen && !background) opened?.(first);
  if (background) {
    try {
      const next = await background;
      const kind = next.daily ? 'daily' : next.intraday ? 'intraday' : 'quote';
      if (startedAt !== undefined) diag(formatMarketTiming(`${displaySymbol(symbol)} ${kind}`, savedMs, Date.now() - startedAt), true, 'markets-ticker');
      await applyDetail(next, true);
    } finally { reading = false; }
  }
}

function layoutQuoteTicker(screen: TextScreen) {
  const ticker = screen.tickerView!;
  if (ticker.quoteText === undefined) return;
  const pages = quotePicturePages(ticker.quoteText, screen.fine!, ticker.footer);
  const lead = ticker.leadPages?.length ? ticker.leadPages : [chartLead(undefined, intradayMissingLine())];
  ticker.pages = withChartFirst(pages, lead);
  screen.offset = Math.min(screen.offset ?? 0, ticker.pages.length - 1);
}

const MARKET_BACKGROUND_ACTION = 1109;
function showMarketTicker(screen: TextScreen, actions: NonNullable<TextScreen['menuActions']>) {
  const after = () => showMarketTicker(screen, actions);
  screen.fine = companyFont();
  layoutQuoteTicker(screen);
  // Ask AI about this company (2026-12-18, Eugene: "add Ask AI with that company's loaded data as context"): the pages
  // the screen holds now (app/src/ask-ai.ts companySections), read when Ask AI runs, so a refresh gives the new figures.
  screen.askAiPage = () => {
    const view = screen.tickerView;
    if (!view) return null;
    const [symbol, ...name] = view.heading.split(' · ');
    const pages = view.pages as unknown as CompanyPageLike[];
    const quote: CompanySection[] = view.quoteText ? [{ label: 'Quote', rows: view.quoteText.split('\n') }] : [];
    return companyPage(symbol, name.join(' · '), [...quote, ...companySections(pages)], view.footer ? [view.footer] : []);
  };
  screen.menuActions = [
    ...actions,
    ...askAiMenu(() => screen),
    ...(screen.tickerView?.pages.some(p => p.kind === 'anr' && ((p.history?.length ?? 0) >= 2 || (p.historyMonthly?.length ?? 0) >= 2))
      ? [{ id: MARKETS_ANR_PERIOD_ID, label: tr('marketsCoAnrPeriodMenu', anrPeriodLabel(marketsAnrPeriod)),
        run: (up?: Up) => pickAnrPeriod(screen, up ?? after) }]
      : []),
    listFontAction(after),
    { ...extraDimmingAction(LIST_DIMMING_ACTION, after), run: (up?: Up) => showExtraDimming(up ?? after, after) },
    { id: MARKET_BACKGROUND_ACTION, label: tr('background', turnBackgroundLabel(turnBackground)),
      run: (up?: Up) => openComparison(screen, 'backgrounds', up, after) },
  ].map(action => ({ ...action, label: clipBytes(action.label, 32) }));
  screen.tiles = undefined;
  return show(screen);
}

// The data source (long-press menu): the same radios as Settings > Markets. One choice, then back to the list.
// A missing key is allowed; the watchlist says which key to add in Settings.
async function pickMarketsProvider(up?: Up) {
  const back = () => { void Promise.resolve(up ? up() : marketsHome()).catch(e => diag((e as Error).message)); };
  let settings: Awaited<ReturnType<MarketsSource['settings']>>;
  try { settings = await deskMarkets.source.settings(); }
  catch (error) { listToast(marketsErrorText((error as Error)?.message || 'failed')); return; }
  const choices = marketSourceChoices(settings.providers);
  let choosing = false;
  const labelOf = (id: string) => `${settings.provider === id ? '[x]' : '[ ]'} ${marketChoiceLabel(id, settings.providers)}`;
  await show({
    kind: 'list', textPicker: true, title: ' ',
    items: [tr('marketsProviderTitle'), ...choices.map(labelOf)],
    headings: [0], selected: Math.max(0, choices.indexOf(settings.provider)) + 1,
    paintedSelection: Math.max(0, choices.indexOf(settings.provider)) + 1,
    onBack: back,
    onPick: i => {
      const id = choices[i - 1];
      if (!id || choosing) return;
      if (id === settings.provider) { back(); return; }
      choosing = true;
      void deskMarkets.source.saveSettings({ provider: id })
        .then(async next => {
          if (demoConnection) back();
          else await marketsChanged(next, true);
        })
        .catch(error => { listToast(marketsErrorText((error as Error)?.message || 'failed')); back(); })
        .finally(() => { choosing = false; });
    },
  });
}

// ---- Markets company view (2026-12-10; app/src/markets-company.ts, app/src/markets-company-glasses.ts, docs/markets.md
// 'Company view') ----
// A click on a ticker opens the company view when the provider answers it (capabilities: company: true) and the ticker
// is a company (not an index, a currency or a commodity); the detail page handles providers without company support.
// The pages (overview, quarterly EPS, fiscal years, EPS, GAAP EBIT, revenue and EBIT by segment; a page without
// data is left out) are pictures in four tiles, whatever the list font: swipe turns them, a click reads them again, a
// double-click goes back to the watchlist, the long-press menu has Refresh and the detail page ('Price and consensus').
type TickerScreen = { heading: string; pages: CompanyPage[]; footer: string; pendingPage?: number;
  quoteText?: string; leadPages?: CompanyPage[]; };
const MARKETS_COMPANY_DETAIL_ID = 1151;
const MARKETS_ANR_PERIOD_ID = 1152;
const MARKETS_COMPANY_SHARE_ID = 1153;
let marketsAnrPeriod: AnalystPeriod = '2Y';

function pickAnrPeriod(screen: TextScreen, after: () => unknown) {
  const labelOf = (p: AnalystPeriod) => `${marketsAnrPeriod === p ? '[x]' : '[ ]'} ${anrPeriodLabel(p)}`;
  void show({
    kind: 'list', textPicker: true, title: ' ',
    items: [tr('marketsCoAnrPeriodTitle'), ...ANR_PERIODS.map(labelOf)],
    headings: [0], selected: Math.max(0, ANR_PERIODS.indexOf(marketsAnrPeriod)) + 1,
    paintedSelection: Math.max(0, ANR_PERIODS.indexOf(marketsAnrPeriod)) + 1,
    onBack: after,
    onPick: i => {
      const chosen = ANR_PERIODS[i - 1];
      if (chosen) marketsAnrPeriod = chosen;
      screen.tiles = undefined;
      void after();
    },
  });
}

function companyScreenOf(view: CompanyRead, provider: string, result?: MarketSecurity): TickerScreen {
  const lead = result ? tickerLeadPages(result, provider) : undefined;
  const pages = companyPages(view).map(page =>
    view.sectionSources ? { ...page, footer: companyPageSource(view, page, provider) } : page);
  return { heading: companyTitle(view), pages: withChartFirst(pages, lead), footer: companySource(view, provider, Date.now(), true) };
}
// The font the pages start from: the list's pixel font, else the reader's (pages are always pictures).
const companyFont = (): FineFont => listText !== 'native' ? listText : smallFont;
function tickerTiles(s: TextScreen, index: number): number[][] {
  const company = s.tickerView!;
  const at = Math.max(0, Math.min(index, company.pages.length - 1));
  const page = company.pages[at];
  const footer = page.kind === 'intraday' || page.kind === 'daily' ? page.footer : tickerCompanyFooter(company.pages, at, page.footer ?? company.footer);
  // ANR preserves five distinct chart levels at maximum Extra dimming.
  const anr = page.kind === 'anr';
  let tiles = renderCompanyPage(page, s.fine!, anr ? inkLevel : INK_MAX, at, company.pages.length, footer, company.heading, turnBackground, turnHalo, marketsAnrPeriod);
  if (!anr) tiles = glassTiles(tiles);
  if (wakeHomeOn() && wakeWord.phase() === 'listening') {
    tiles = paintMarketWakeHome(tiles, assistantName(), inkByte(INK_MAX), true, true, inkLevel);
  }
  return tiles;
}

async function paintTickerTiles(s: TextScreen, page: number): Promise<boolean> {
  const company = s.tickerView!;
  const mounted = glassesState.items;
  const wasIncomplete = company.pendingPage !== undefined;
  const start = Date.now(), tiles = tickerTiles(s, page);
  const renderMs = Date.now() - start;
  const status = (content: string) => current === s
    ? upgradeText(new TextContainerUpgrade({ ...MARKET_DRAW_STATUS, content })).catch(() => false)
    : Promise.resolve(false);
  const kind = company.pages[page]?.kind;
  const chart = kind === 'chart' || kind === 'intraday' || kind === 'daily' || kind === 'anr';
  let progress: Promise<boolean> | undefined;
  const timer = setTimeout(() => { progress = status(tr(chart ? 'marketsDrawingChart' : 'loadingShort')); }, 200);
  let sent = 0, rejected = false;
  try {
    for (const [i, imageData] of tiles.entries()) {
      if (current !== s || mounted !== glassesState.items) return false;
      const before = s.tiles?.[i];
      if (before?.every((pixel, at) => pixel === imageData[at])) continue;
      const tile = new ImageRawDataUpdate({ ...FINE_TILE_IDS[i], imageData });
      const send = () => glassesTransport.updateImageRawData(tile, mounted).catch(() => null);
      let result = await send();
      if (result !== undefined && result !== ImageRawDataUpdateResult.success && current === s) result = await send();
      if (result !== ImageRawDataUpdateResult.success) { rejected = true; continue; }
      (s.tiles ??= [])[i] = imageData;
      sent++;
    }
    if (current !== s) return false;
    company.pendingPage = rejected ? page : undefined;
    if (!rejected) s.offset = page;
    diag(`Markets page ${page + 1}: rendered in ${renderMs} ms, ${sent}/4 tile(s) sent in ${Date.now() - start - renderMs} ms${rejected ? ' (incomplete)' : ''}`);
    return !rejected;
  } finally {
    clearTimeout(timer);
    await progress;
    if (rejected) await status(tr('marketsDrawingRetry'));
    else if (progress || wasIncomplete) await status(' ');
  }
}
function repaintTicker(screen: TextScreen) {
  const run = readerWrites.then(async () => {
    if (current !== screen || !screen.tickerView) return;
    const page = Math.min(screen.offset ?? 0, screen.tickerView.pages.length - 1);
    await paintFine(screen, page);
  });
  readerWrites = run.catch(error => diag(marketReadError(error)));
  return readerWrites;
}

function retryTickerPage(screen: TextScreen, refresh: () => unknown) {
  const pending = screen.tickerView?.pendingPage;
  if (pending === undefined) { void refresh(); return; }
  readerWrites = readerWrites.then(async () => {
    if (current === screen && screen.tickerView?.pendingPage === pending) await paintFine(screen, pending);
  }).catch(error => diag(marketReadError(error)));
}

// A swipe: the next or previous page; nothing past the first or the last.
function moveTickerPage(s: TextScreen, step: number, remount?: () => Promise<void>) {
  const run = readerWrites.then(async () => {
    if ((!remount && current !== s) || !s.tickerView) return false;
    const next = Math.max(0, Math.min((s.offset ?? 0) + step, s.tickerView.pages.length - 1));
    if (next === (s.offset ?? 0) && s.tickerView.pendingPage === undefined) return false;
    if (remount) {
      s.offset = next;
      s.tickerView.pendingPage = undefined;
      await remount();
      return true;
    }
    return paintFine(s, next);
  }).catch(e => {
    diag((e as Error).message);
    return false;
  });
  readerWrites = run.then(() => {});
  return run;
}

async function openMarketSecurity(symbol: string, back: () => unknown, up?: Up, phoneRead?: Promise<MarketSecurity>,
  lookup?: { view: MarketLookup['view']; name: string; provider: string; active: () => boolean }) {
  const owner = current, revision = moduleRevision, dataRevision = marketsRevision;
  const provider = lookup?.provider ?? currentMarketProvider();
  const providers = provider === 'demo' ? [DEMO_MARKETS_PROVIDER] : marketsProviders;
  const profile = providers.find(entry => entry.id === provider);
  const source = marketsSource();
  const t0 = Date.now();
  // An absent capability record is inconclusive. Probe the route once on ticker open.
  // A spoken lookup opens what the watchlist opens, whichever word was used (Eugene, 2026-12-15: "show the entire
  // page that I would normally get if I added it to my watchlist"). Only the starting page differs: "chart" keeps
  // the watchlist's first page (the price chart), "page" starts on the company overview.
  const startOverview = lookup?.view === 'page';
  const company = companyCandidate(symbol) && !!source.company && mayOfferCompany(provider, providers);
  const active = () => current === owner && revision === moduleRevision && dataRevision === marketsRevision && (!lookup || lookup.active());
  const savedOf = (isCompany: boolean) => {
    const key = `${provider}:${isCompany ? 'company' : 'detail'}:${symbol}`;
    return marketSecurities.get(key) ?? marketsCache.getSecurity(provider, isCompany ? 'company' : 'detail', symbol);
  };
  const load = async (isCompany: boolean, request?: Promise<MarketSecurity>, includeIntraday = true, force = false) => {
    const key = `${provider}:${isCompany ? 'company' : 'detail'}:${symbol}`;
    const prior = savedOf(isCompany);
    const result = await (request ?? readMarketSecurity(source, symbol, provider, isCompany, prior, includeIntraday, force ? { refresh: true } : undefined));
    if (dataRevision === marketsRevision && includeIntraday && (!('error' in result) || result.intraday || result.daily || result.standIn)) {
      const resultKey = 'error' in result ? key : `${provider}:${'view' in result ? 'company' : 'detail'}:${symbol}`;
      marketSecurities.set(resultKey, result);
      if (!('error' in result)) marketsCache.setSecurity(provider, 'view' in result ? 'company' : 'detail', symbol, result);
    }
    return result;
  };
  const saved = savedOf(company);
  const request = load(company, phoneRead);
  const opened = (result: MarketSecurity) => {
    if (dataRevision === marketsRevision) recordMarketOpen(provider, symbol, result);
  };
  if (!phoneRead) phone?.marketsSecurity?.(symbol, request);
  const leave = up ?? back;
  if (company) {
    const quotes = marketsWatchlist.answer?.provider === provider ? marketsWatchlist.answer : undefined;
    const name = lookup?.name ?? quotes?.items.find(item => item.symbol === symbol)?.name;
    const label = quotes?.source ?? profile?.source ?? (provider === 'demo' ? tr('viaDemo') : provider === FMP ? FMP_SOURCE : provider === COMBINED ? COMBINED_SOURCE : provider);
    const identity: CompanyRead = { symbol, name, source: label, delayNote: quotes?.delayNote ?? profile?.delayNote, units: 'millions', asOf: '' };
    return openMarketCompany(identity, provider, request, load, leave, opened, saved, savedOf, t0, lookup?.active, startOverview);
  }
  if (saved && 'detail' in saved) {
    return openMarketDetail(symbol, saved, force => load(false, undefined, true, force), leave, opened, request, t0, lookup && provider);
  }
  if (owner?.kind === 'list' && owner.module === 'markets') listToast(tr('loadingShort'));
  const first = await request;
  if (!active()) return;
  const kind = 'view' in first ? 'company' : first.daily ? 'daily' : first.intraday ? 'intraday' : 'quote';
  diag(formatMarketTiming(`${displaySymbol(symbol)} ${kind}`, null, Date.now() - t0), true, 'markets-ticker');
  if (!('view' in first)) return openMarketDetail(symbol, first, force => load(false, undefined, true, force), leave, opened, undefined, undefined, lookup && provider);
  return openMarketCompany(first.view, provider, Promise.resolve(first), load, leave, opened, first, savedOf, t0, lookup?.active, startOverview);
}

async function openMarketCompany(identity: CompanyRead, provider: string, first: Promise<MarketSecurity>,
  load: (company: boolean, request?: Promise<MarketSecurity>, includeIntraday?: boolean, force?: boolean) => Promise<MarketSecurity>, back: () => unknown,
  opened: (result: MarketSecurity) => void, saved?: MarketSecurity, savedOf?: (isCompany: boolean) => MarketSecurity | undefined,
  startedAt = Date.now(), lookupActive?: () => boolean, startOverview = false) {
  const symbol = identity.symbol, revision = marketsRevision;
  const notice = (message: string, result?: MarketSecurity): TickerScreen => {
    const company = companyScreenOf(identity, provider, result);
    const overview: CompanyPage = { kind: 'overview', title: companyTitle(identity), facts: [message], valuation: null, forward: null };
    const at = company.pages.findIndex(page => page.kind === 'overview');
    if (at >= 0) company.pages[at] = overview;
    else company.pages.push(overview);
    return company;
  };
  const hasSaved = !!saved && 'view' in saved;
  const initialTicker = hasSaved
    ? companyScreenOf(saved.view, provider, saved)
    : notice(tr('marketsCompanyLoading', displaySymbol(symbol)));
  const overview = (ticker: TickerScreen) => Math.max(0, ticker.pages.findIndex(page => page.kind === 'overview'));
  const screen: TextScreen = { kind: 'text', title: ' ', text: '', fine: companyFont(), offset: startOverview ? overview(initialTicker) : 0, tickerView: initialTicker };
  marketCompanyScreen = screen;
  let shareCompany = hasSaved ? saved : undefined;
  let reading = true;
  let followUps = 0; // reads after a refreshing answer (docs/markets.md 'Markets cache')
  const apply = async (request: Promise<MarketSecurity>, opening = false, savedMs: number | null = null, t0 = startedAt) => {
    try {
      const next = await request;
      if (revision !== marketsRevision || opening && lookupActive && !lookupActive()) return;
      diag(formatMarketTiming(`${displaySymbol(symbol)} company`, savedMs, Date.now() - t0), true, 'markets-ticker');
      if ('detail' in next) {
        if (current === screen) await openMarketDetail(symbol, next, force => load(false, undefined, true, force), back,
          opening ? opened : undefined, undefined, undefined, lookupActive && provider);
        return;
      }
      const company = 'view' in next ? companyScreenOf(next.view, provider, next) : notice(marketsErrorText(next.error), next);
      shareCompany = 'view' in next ? next : undefined;
      company.pendingPage = screen.tickerView?.pendingPage;
      screen.tickerView = company;
      if (opening && startOverview) screen.offset = overview(company);
      await repaintTicker(screen);
      if (opening && current === screen) opened(next);
      // The bridge answered its stored view and reads the changed blocks in the background: ask again shortly.
      if (isRefreshing(next) && followUps < REFRESH_FOLLOW_TRIES) {
        followUps++;
        setTimeout(() => {
          if (current !== screen || reading || revision !== marketsRevision) return;
          reading = true;
          void apply(load(true, undefined, true, false), false, null, Date.now());
        }, REFRESH_FOLLOW_MS);
      }
    } finally { reading = false; }
  };
  const refresh = () => {
    if (current !== screen || reading) return;
    reading = true;
    const t0 = Date.now();
    return apply(load(true, undefined, true, true), false, 0, t0);
  };
  const actions: NonNullable<TextScreen['menuActions']> = [
    { id: 1001, label: tr('refresh'), run: async up => { if (up) await show(screen); await refresh(); } },
    { id: MARKETS_COMPANY_SHARE_ID, label: tr('shareDoc'), run: async up => {
      const back = up ?? (() => showMarketTicker(screen, actions));
      if (shareCompany) await openCompanyShare(shareCompany, provider, marketsAnrPeriod, back, async () => {
        await showMarketTicker(screen, actions);
        await companyShareTickerToast(screen);
      });
      else await show({ kind: 'text', title: tr('shareDoc'), text: tr(reading ? 'loadingShort' : 'marketsShareImageFailed'), onBack: back, onClick: back });
    } },
    ...marketLookupActions(screen, symbol, lookupActive && provider),
    // The detail page's double-click restores the company page and its data time.
    { id: MARKETS_COMPANY_DETAIL_ID, label: tr('marketsCoDetail'), run: async up => {
      const owner = current;
      const tDetail = Date.now();
      const savedDetail = savedOf?.(false);
      const backToCo = up ?? (() => showMarketTicker(screen, actions));
      if (savedDetail && 'detail' in savedDetail) {
        return openMarketDetail(symbol, savedDetail, force => load(false, undefined, false, force), backToCo, opened, load(false, undefined, false), tDetail);
      }
      const firstDetail = await load(false, undefined, false);
      if (current !== owner) return;
      diag(formatMarketTiming(`${displaySymbol(symbol)} quote`, null, Date.now() - tDetail), true, 'markets-ticker');
      return openMarketDetail(symbol, firstDetail, force => load(false, undefined, false, force), backToCo, opened);
    } },
  ];
  screen.onClick = () => retryTickerPage(screen, refresh);
  screen.onBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  await showMarketTicker(screen, actions);
  const savedMs = hasSaved ? Date.now() - startedAt : null;
  await apply(first, true, savedMs, startedAt);
}

function companyShareDelivery(): CompanyShareDelivery {
  const revision = connectionRevision;
  const check = () => {
    if (revision !== connectionRevision) throw new Error(tr('marketsShareConnectionChanged'));
  };
  return {
    options: async () => {
      check();
      if (!demoConnection && !modules.includes('email') && !modules.includes('chat')) {
        return { whatsapp: false, accounts: [], print: true };
      }
      const reply = await api.analysisShare.options();
      check();
      return { whatsapp: reply.whatsapp === true, accounts: reply.accounts ?? [], print: reply.print === true };
    },
    format: () => {
      const saved = phonePrefs.get(COMPANY_SHARE_FORMAT_KEY);
      return saved === 'images' || saved === 'text' ? saved : 'pdf';
    },
    remember: format => {
      check();
      phonePrefs.set(COMPANY_SHARE_FORMAT_KEY, format);
      void prefs.set(COMPANY_SHARE_FORMAT_KEY, format).catch(error => diag((error as Error).message));
    },
    send: async (choice, format, report, sendId) => {
      check();
      if (!(await api.analysisShare.send({ target: choice.target, ...(choice.target === 'email' && { account: choice.account }),
        format, report, sendId })).ok) throw new Error(tr('readerNotDone'));
    },
  };
}

let companyShareTickerToastTimer: ReturnType<typeof setTimeout> | undefined;
async function companyShareTickerToast(screen: TextScreen) {
  const mounted = glassesState.items;
  const write = (content: string) => current === screen && glassesState.items === mounted
    ? upgradeText(new TextContainerUpgrade({ ...MARKET_DRAW_STATUS, content })).catch(() => false)
    : Promise.resolve(false);
  clearTimeout(companyShareTickerToastTimer);
  if (await write(tr('composeSent'))) {
    companyShareTickerToastTimer = setTimeout(() => { void write(' '); }, 2300);
  }
}

async function openCompanyShare(company: ShareCompany, provider: string, period: AnalystPeriod,
  back: () => unknown, sent: () => Promise<void>) {
  const delivery = companyShareDelivery();
  const owner = current;
  if (!owner) return;
  let options: CompanyShareOptions;
  try { options = await delivery.options(); }
  catch (error) {
    if (current === owner) await show({ kind: 'text', title: tr('shareDoc'), text: companyShareFailure(error), onBack: back, onClick: back });
    return;
  }
  if (current !== owner) return;
  const destinations = companyShareDestinations(options);
  if (!destinations.length) {
    await show({ kind: 'text', title: tr('shareDoc'), text: companyShareUnavailable(options).join('\n\n'), onBack: back, onClick: back });
    return;
  }
  const formats = companyShareFormats(options.print);
  let format = formats.includes(delivery.format()) ? delivery.format() : formats[0];
  const attempts = companyShareAttempts(delivery, () => companyShareReport(document, company, provider, period));
  const formatChoices = formats.length > 1 ? formats : [];
  const firstDestination = formatChoices.length;
  let sending = false;
  const pickDestination = (selected = firstDestination, error?: string): Promise<void> => {
    const heading = error ?? `${tr('shareDoc')} · ${companyShareFormatLabel(format)}`;
    const labels = [...formatChoices.map(companyShareFormatLabel), ...destinations.map(companyShareLabel)];
    return showTextPicker(owner, labels, selected, async i => {
      if (sending) return;
      if (i < firstDestination) {
        try {
          delivery.remember(formatChoices[i]);
          format = formatChoices[i];
          return pickDestination();
        } catch (error) { return pickDestination(i, companyShareFailure(error)); }
      }
      const target = destinations[i - firstDestination];
      if (!target || attempts.uncertain(target)) return;
      sending = true;
      const progress: TextScreen = { kind: 'text', title: tr('shareDoc'), text: companyShareLabel(target),
        voice: true, voiceHint: tr('sending') };
      try {
        await show(progress);
        await attempts.send(target, format);
      } catch (error) {
        if (current === progress) await pickDestination(i, companyShareFailure(error));
        return;
      } finally { sending = false; }
      if (current === progress) await sent();
    }, back, heading);
  };
  await pickDestination();
}

function marketLookupActions(screen: TextScreen, symbol: string, provider?: string): NonNullable<TextScreen['menuActions']> {
  const watchlistProvider = currentMarketProvider();
  if (!provider || provider !== watchlistProvider &&
    !(isPhoneMarketsProvider(provider) && isPhoneMarketsProvider(watchlistProvider))) return [];
  let added = false;
  let saving = false;
  return [{ id: 1110, label: tr('wakeStockAdd'), run: async up => {
    if (saving || added || currentMarketProvider() !== watchlistProvider) return;
    saving = true;
    try {
      const source = marketsSource();
      const settings = await source.settings();
      if (currentMarketProvider() !== watchlistProvider) return;
      if (!settings.watchlist.includes(symbol)) {
        if (settings.watchlist.length >= settings.max) throw new Error('too many symbols');
        const next = await source.saveSettings({ provider: watchlistProvider, watchlist: [...settings.watchlist, symbol] });
        seedMarketsWatchlist(next);
        moduleCache.delete('markets');
        phone?.reloadMarkets();
        void phoneHud?.refreshWatchlist();
      }
      added = true;
      if (up) await show(screen);
    } catch (error) {
      if (up) await show(screen);
      if (current === screen) showVoiceOff(screen, marketsErrorText((error as Error).message), true);
    } finally { saving = false; }
  } }];
}

// A phone tap may switch modules, which reads the watchlist once. The ticker request is shared with the card.
let marketPhoneOpening = 0;
async function openMarketFromPhone(symbol: string, request?: Promise<MarketSecurity>) {
  if (!modules.includes('markets')) return;
  void screenTimeout.activity();
  const opening = ++marketPhoneOpening;
  if (activeModule !== 'markets') await choosePhoneModule('markets');
  if (opening !== marketPhoneOpening || activeModule !== 'markets') return;
  const index = marketsWatchlist.answer?.items.findIndex(item => item.symbol === symbol) ?? -1;
  if (index >= 0) {
    const size = marketsRowsPerPage();
    positions.markets = { page: Math.floor(index / size), cursor: index % size + marketsFirstRow };
  }
  await openMarketSecurity(symbol, () => marketsHome(), undefined, request);
}

// ---- Ask AI: the one entry (2026-12-18, docs/ai-chat.md 'Ask AI entry: openAskAi') ----
// The long-press menus (a document, chat or email page; a module list; the HUD home; a Markets company page), Ctrl+I and
// "Okay Krakora, ask AI" all come here. context: 'current' (default) = what the screen shows; 'none' = a standalone chat;
// or an explicit source. prompt: send this question at once (Jarvis's 'ask AI <words>', after its cancel window).
// Without a prompt it opens the same chat page as the menu: hold to talk, review, cancel or re-record, Engine menu.
// Returns true when it opened something; a string (the reason, in the UI language) when Ask AI is not offered here.
type AskAiContext = 'current' | 'none' | AiSource;
type AskAiRequest = { context?: AskAiContext; prompt?: string; screen?: Screen | null; up?: Up };
// AI Chat is on and reachable: the PC bridge, or the phone's own AI with the bridge away.
const askAiReachable = () => modules.includes('ai') && (!bridgeAway || phoneAiAvailable());
// A page item needs a bridge that keeps page text (capabilities.aiPage) unless the phone's own AI will answer.
const askAiPageReachable = () => askAiReachable() && (aiPageOffered || (bridgeAway && phoneAiAvailable()) || demoConnection);
function pageAiSource(page: AskAiPage): AiSource {
  return { item: page.item, title: page.title, phoneText: page.text };
}
// What Ask AI would use on this screen, or null. A document, chat or email page: its item. A list, HUD or company
// page: its askAiPage snapshot.
function askAiSourceFor(screen: Screen | null): AiSource | null {
  if (!screen) return null;
  if (screen.kind === 'text' && aiSource(screen)) return askAiReachable() ? aiSource(screen) : null;
  if (!screen.askAiPage || !askAiPageReachable()) return null;
  try {
    const page = screen.askAiPage();
    return page && page.text.trim() ? pageAiSource(page) : null;
  } catch (error) {
    diag(`Ask AI page: ${(error as Error).message}`);
    return null;
  }
}
// The Ask AI row of a module list's long-press menu (showModuleList): read when picked, so it uses the rows on screen.
const ASK_AI_PAGE_MENU_ID = 1122;
// page: the screen's askAiPage when the screen object is still being built (showModuleList).
function askAiMenu(screen: () => Screen, page?: Screen['askAiPage']): NonNullable<TextScreen['menuActions']> {
  if (!(page ?? screen().askAiPage) || !askAiPageReachable()) return [];
  return [{ id: ASK_AI_PAGE_MENU_ID, label: tr('aiAsk'), run: (up?: Up) => openAskAi({ screen: screen(), up }) }];
}
async function openAskAi({ context = 'current', prompt, screen = current, up }: AskAiRequest = {}): Promise<boolean | string> {
  const unavailable = tr('wakeAskAiUnavailable');
  if (!screen) return unavailable;
  const source = context === 'current' ? askAiSourceFor(screen) : context === 'none' ? null : context;
  if (context !== 'none' && !source) return unavailable;
  if (context === 'none' && !askAiReachable()) return unavailable;
  const reply = replyTarget;
  // Back from the chat (or the chat picker) returns to the page Ask AI came from: a module list redraws itself.
  const back = () => {
    selectThread(null); setReplyTarget(reply);
    if (screen.kind === 'list' && screen.module) void showModule();
    else if (screen.kind === 'text' && screen.hud) void showHud();
    else void show(screen);
  };
  if (prompt !== undefined) {
    const question = prompt.trim();
    if (!question) return unavailable;
    if (source && screen.kind === 'text' && source.item.kind !== 'page') await withPhoneText(source, screen);
    await startDefaultAiChat(back, source, back, question);
    return current !== screen;
  }
  if (!source) { await startDefaultAiChat(back, null, back); return current !== screen; }
  await askAiWith(source, screen, back, up);
  return current !== screen;
}
// The phone's own AI reads the item's text from the phone (an offline Reader copy, else the page's text).
async function withPhoneText(source: AiSource, screen: TextScreen) {
  if (!phoneAiAvailable()) return;
  const copy = source.item.kind === 'reader' ? await (await openOffline())?.getDoc(source.item.id) : null;
  source.phoneText = copy?.text || screen.conversationText || screen.text;
}

// 'Ask AI is not available here' (Ctrl+I) on the page itself: a list's toast, else the status line.
function askAiNotHere(s: Screen, text: string) {
  if (s.kind === 'list') listToast(text);
  else showVoiceOff(s, text, true);
}

// The reader's Ask AI menu row (kept for its callers): the same entry.
async function askAi(screen: TextScreen, up?: Up) {
  await openAskAi({ screen, up });
}

// A source with chats of its own (a document, chat, email or company) offers New chat or one of them; a list or HUD
// page always starts a new chat (its rows change, so an old chat about it would be about other rows).
async function askAiWith(source: AiSource, screen: Screen, back: () => void, up?: Up) {
  const owner = current;
  const cancel = () => { if (up) void up(); else back(); };
  try {
    if (screen.kind === 'text' && source.item.kind !== 'page') await withPhoneText(source, screen);
    if (source.item.kind === 'page' && !source.item.id.startsWith('markets:')) return startDefaultAiChat(back, source, cancel);
    const result = await aiDesk.chats(0, source.item);
    if (current !== owner) return;
    if (!result.items.length) return startDefaultAiChat(back, source, cancel);
    const showHistory = async (page: number, picked?: number, data?: typeof result) => {
      const owner = current;
      const { items, hasMore } = data ?? await aiDesk.chats(page, source.item);
      if (current !== owner) return;
      let choosing = false;
      const labels = [tr('aiNew'), ...items.map(aiContinue)];
      const at = picked ?? 0;
      await show({
        kind: 'list', textPicker: true, title: ' ', items: labels, selected: at, paintedSelection: at,
        onPreviousPage: page > 0 ? () => showHistory(page - 1).catch(error => aiNotice(error, cancel)) : undefined,
        onNextPage: hasMore ? () => showHistory(page + 1).catch(error => aiNotice(error, cancel)) : undefined,
        onBack: cancel,
        onPick: i => {
          if (choosing) return;
          choosing = true;
          if (i === 0) void startDefaultAiChat(back, source, () => { void showHistory(page).catch(error => aiNotice(error, cancel)); });
          else if (items[i - 1]) void openAi(items[i - 1].id, back);
        },
      });
    };
    await showHistory(0, 0, result);
  } catch (error) { if (current === owner) await aiNotice(error, cancel); }
}

async function startDefaultAiChat(back: () => void, source: AiSource | null = null, cancel: () => void = back,
  question?: string, active = () => true) {
  if (aiStarting) return;
  const owner = current;
  if (!owner) return;
  const revision = moduleRevision;
  aiStarting = true;
  try {
    const { engines } = await aiDesk.engines();
    if (current !== owner || revision !== moduleRevision || !active()) return;
    const resolved = resolveAiDefault(engines, aiDefaultEngine);
    if (!resolved.engine) {
      if (wakeDispatching()) throw new Error(tr('aiNoEngines'));
      await show({ kind: 'text', title: moduleLabel('ai'), text: tr('aiNoEngines'), onBack: cancel, onClick: cancel });
      return;
    }
    const engine = resolved.engine;
    aiDefaultChoice = {
      engine: engine.id,
      model: engine.model,
      modelLabel: aiModelName(engine, engine.model),
      effort: engine.effort ?? null,
    };
    // An old saved plain default ('claude', 'codex'; 2026-12-18) sends its old id with no model or effort, so the bridge
    // opens the workspace engine with the plain engine's preset and its tools off (ai-chat.ts resolveAiDefault).
    const model = resolved.legacy ? undefined : engine.model || undefined;
    const effort = resolved.legacy ? undefined : (aiChatEngineOffered || engine.id === PHONE_AI) ? engine.effort : undefined;
    // A draft (app/src/ai-draft.ts, 2026-12-18): the chat is created when its first question is sent, so opening Ask AI
    // or New chat and leaving without a question leaves no empty chat.
    const chat = aiDesk.drafts.open({ engine: resolved.legacy ?? engine.id, shown: engine.id, model, effort,
      modelLabel: aiModelName(engine, engine.model), item: source?.item ?? null, title: source?.title, source: source?.phoneText });
    if (current !== owner || revision !== moduleRevision || !active()) { aiDesk.drafts.discard(chat.id); return; }
    const notice = resolved.fallback && resolved.saved ? aiDefaultFallbackLine(resolved.saved, engine.id) : undefined;
    const result = await openAi(chat.id, () => { if (!aiDesk.drafts.sent(chat.id)) aiDesk.drafts.discard(chat.id); back(); }, chat, notice);
    if (result === 'opened' && question && active()) {
      const thread = selectedThread;
      if (thread?.handle !== 'ai:' + chat.id) return;
      void sayToThread(thread, question).catch(() => diag('Wake word: AI Chat question failed', true, 'wake-word'));
      return true;
    }
    if (result !== 'opened') aiDesk.drafts.discard(chat.id);
  } catch (error) {
    if (current === owner && revision === moduleRevision) {
      if (wakeDispatching()) throw error;
      await aiNotice(error, cancel);
    }
  } finally {
    aiStarting = false;
  }
}

async function selectAiDefaultModel(back: () => void) {
  const owner = current;
  if (!owner) return;
  try {
    const { engines } = await aiDesk.engines();
    if (current !== owner) return;
    const rows = aiEngineRows(engines);
    if (!rows.length) return show({ kind: 'text', title: moduleLabel('ai'), text: tr('aiNoEngines'), onBack: back, onClick: back });
    const resolved = resolveAiDefault(engines, aiDefaultEngine);
    const activeEngine = resolved.engine;
    let choosing = false;
    const save = (row: typeof rows[number], choice: AiEngineChoice) => {
      if (choosing) return;
      choosing = true;
      const picker = current;
      void (async () => {
        if (row.id === PHONE_AI) {
          await phoneAi.setPreset(choice.model, choice.effort ?? null);
        } else if (typeof api.ai.setSettings === 'function') {
          const levels = aiEfforts(row, choice.model);
          const sameModel = choice.model === row.model;
          const sameEffort = !levels.length || (choice.effort ?? null) === (row.effort ?? null);
          if (!sameModel || !sameEffort) {
            await api.ai.setSettings({
              models: { [row.id]: choice.model },
              ...(levels.length && { efforts: { [row.id]: choice.effort ?? null } }),
            });
          }
        }
        aiDefaultChoice = {
          engine: row.id,
          model: choice.model,
          modelLabel: aiModelName(row, choice.model),
          effort: choice.effort ?? null,
        };
        await setAiDefaultEngine(row.id);
        phone?.refreshAiSettings?.();
        if (current === picker) {
          positions.ai.cursor = 2;
          back();
        }
      })()
        .catch(error => { if (current === picker) return aiNotice(error, () => { void showEngines(); }); })
        .finally(() => { choosing = false; });
    };
    const labels = [tr('cancel'),
      ...rows.map(row => row.id === activeEngine?.id ? tr('aiEngineCurrent', row.label) : row.label)];
    const activeIndex = rows.findIndex(row => row.id === activeEngine?.id);
    const showEngines = () => showTextPicker(owner, labels, activeIndex < 0 ? 0 : activeIndex + 1, i => {
      if (choosing) return;
      if (i === 0) { back(); return; }
      const engine = rows[i - 1];
      if (!aiChatEngineOffered && engine.id !== PHONE_AI) { save(engine, { engine: engine.id, model: engine.model }); return; }
      const models = aiModels(engine);
      if (!models.length) { void aiNotice(new Error('model unavailable'), showEngines); return; }
      const presetModel = aiModelId(engine, engine.model);
      const isCurrentEngine = activeEngine?.id === engine.id;
      const modelLabels = models.map(id => {
        const label = aiModelName(engine, id);
        return isCurrentEngine && id === presetModel ? tr('aiEngineCurrent', label) : label;
      });
      const pickModel = () => showTextPicker(owner, modelLabels, Math.max(0, models.indexOf(presetModel)), index => {
        if (choosing) return;
        const model = models[index];
        const efforts = aiEfforts(engine, model);
        const defaultModel = model === presetModel ? engine.model : model;
        if (!efforts.length) { save(engine, { engine: engine.id, model: defaultModel }); return; }
        const options = [null, ...efforts];
        const activeEffort = model === presetModel ? engine.effort ?? null : null;
        void showTextPicker(owner, options.map(effort => {
          const label = aiEffortName(effort);
          return isCurrentEngine && model === presetModel && effort === activeEffort ? tr('aiEngineCurrent', label) : label;
        }), Math.max(0, options.indexOf(activeEffort)),
        idx => save(engine, { engine: engine.id, model: options[idx] ? model : defaultModel, effort: options[idx] }), pickModel);
      }, showEngines);
      void pickModel();
    }, back);
    await showEngines();
  } catch (error) { if (current === owner) await aiNotice(error, back); }
}

async function pickAiEngine(selected: AiSummary | null, cancel: Up,
  saveChoice: (choice: AiEngineChoice) => Promise<AiDetail>, back: () => void) {
  const owner = current;
  if (!owner) return;
  try {
    const { engines } = await aiDesk.engines(selected?.id);
    if (current !== owner) return;
    const rows = aiEngineRows(engines);
    if (!rows.length) return show({ kind: 'text', title: moduleLabel('ai'), text: tr('aiNoEngines'), onBack: cancel, onClick: cancel });
    const needsCancel = !!selected || rows[0].id !== 'local';
    let choosing = false;
    const save = (choice: AiEngineChoice) => {
      if (choosing) return;
      choosing = true;
      const picker = current;
      // selected set: switching engine on an existing chat. selected null: a brand-new create.
      const created = !selected;
      void saveChoice(choice)
        .then(async chat => {
          if (created && isPhoneAi(chat.id)) phone?.refreshAiChats();
          if (current !== picker) return;
          const result = await openAi(chat.id, back, chat, undefined, !created);
          // A new chat whose speak/reader page failed leaves no empty row: delete the just-created
          // chat. Safer than creating only on first send (the bridge already made the chat). Do not
          // delete when the user left mid-open (result 'left').
          if (result !== 'failed' || !created) return;
          if ((chat.history?.length ?? 0) > 0 || chat.pending || chat.working) return;
          await aiDesk.delete(chat.id).catch(e => diag((e as Error).message));
          moduleCache.delete('ai');
          phone?.refreshAiChats();
        })
        // A chat that could not start (an engine briefly unavailable, a timeout) goes back to the engine list,
        // so another engine is one tap away; before, the notice returned to the page the picker came from.
        .catch(error => { if (current === picker) return aiNotice(error, () => { void showEngines(); }); })
        .finally(() => { choosing = false; });
    };
    const labels = [...(needsCancel ? [tr('cancel')] : []),
      ...rows.map(row => row.id === selected?.engine ? tr('aiEngineCurrent', row.label) : row.label)];
    const active = rows.findIndex(row => row.id === selected?.engine);
    const showEngines = () => showTextPicker(owner, labels, active < 0 ? 0 : active + Number(needsCancel), i => {
      if (choosing) return;
      if (needsCancel && i === 0) { void cancel(); return; }
      const engine = rows[i - Number(needsCancel)];
      if (!selected && !aiChatEngineOffered && engine.id !== PHONE_AI) { save({ engine: engine.id, model: engine.model }); return; }
      const models = aiModels(engine);
      if (!models.length) { void aiNotice(new Error('model unavailable'), showEngines); return; }
      const activeModel = selected?.engine === engine.id ? aiModelId(engine, selected.model) : undefined;
      const presetModel = aiModelId(engine, engine.model);
      const modelLabels = models.map(id => {
        const label = aiModelName(engine, id);
        return id === activeModel ? tr('aiEngineCurrent', label) : label;
      });
      const pickModel = () => showTextPicker(owner, modelLabels, Math.max(0, models.indexOf(activeModel ?? presetModel)), index => {
        if (choosing) return;
        const model = models[index];
        const efforts = aiEfforts(engine, model);
        const currentChoice = model === activeModel ? selected : undefined;
        // A legacy grouped chat uses an exact variant even with default effort. Keep it when picked again.
        const defaultModel = currentChoice && !currentChoice.effort ? currentChoice.model
          : model === presetModel ? engine.model : model;
        if (!efforts.length) { save({ engine: engine.id, model: defaultModel }); return; }
        const options = [null, ...efforts];
        const activeEffort = currentChoice ? currentChoice.effort ?? null : model === presetModel ? engine.effort ?? null : null;
        void showTextPicker(owner, options.map(effort => {
          const label = aiEffortName(effort);
          return currentChoice && effort === activeEffort ? tr('aiEngineCurrent', label) : label;
        }), Math.max(0, options.indexOf(activeEffort)),
        index => save({ engine: engine.id, model: options[index] ? model : defaultModel, effort: options[index] }), pickModel);
      }, showEngines);
      void pickModel();
    }, cancel);
    await showEngines();
  } catch (error) { if (current === owner) await aiNotice(error, cancel); }
}

async function saveAiEngine(id: string, choice: AiEngineChoice) {
  const chat = await aiDesk.chatEngine(id, choice);
  moduleCache.delete('ai');
  if (listFinding?.module === 'ai') listFinding.pages.clear();
  phone?.refreshAiChats();
  const screen = current;
  if (screen?.kind === 'list' && screen.module === 'ai' && !modulePending) {
    void aiHome(positions.ai.page, undefined, screen);
  }
  return chat;
}

const AI_MENU_NAME_BYTES = 24;
function aiEngineMenu(screen: TextScreen) {
  const id = screen.reader!.coding!.handle.slice(3);
  if (!aiChatEngineOffered && !isPhoneAi(id)) return [];
  const back = () => { void Promise.resolve(screen.onBack?.()); };
  return [{
    // At most 24 UTF-8 bytes (worker page-limits, 2026-12-08): the 44-byte and 32-byte forms of this name were the only
    // long menu names on a chat page, and the glasses still rejected a new Antigravity chat with the 32-byte one.
    id: 1132, label: clipBytes(tr('aiEngineMenu', screen.aiModelLabel ?? screen.model ?? ''), AI_MENU_NAME_BYTES),
    run: async (up?: Up) => {
      const owner = current;
      const cancel = up ?? (() => show(screen));
      try {
        const chat = await aiDesk.detail(id);
        if (current !== owner) return;
        if (chat.working) throw new Error('already thinking');
        await pickAiEngine(chat, cancel, choice => saveAiEngine(id, choice), back);
      } catch (error) { if (current === owner) await aiNotice(error, cancel); }
    },
  }];
}

function aiPanelModel(model: string) {
  let label = '';
  for (const ch of model) {
    if (glassWidth(label + ch + '…') > 235) return label + '…';
    label += ch;
  }
  return label;
}

async function openAi(id: string, back: () => void, known?: AiDetail, notice?: string, showEngineChange = false): Promise<'opened' | 'failed' | 'left'> {
  const owner = current;
  const goBack = () => { selectThread(null); back(); };
  try {
    const chat = known ?? await aiDesk.detail(id);
    if (current !== owner) return 'left';
    const t: Thread = { handle: 'ai:' + id, agent: 'ai', title: aiTitle(chat), model: aiPanelModel(aiStatusModel(chat)), state: 'idle' };
    let initial: AiDetail | undefined = chat;
    const sent = { upTo: -1 };
    const load = async () => {
      const snapshot = initial ?? await aiDesk.detail(id);
      initial = undefined;
      // Shown on the glasses now: the turn it shows is read (2026-12-02), on the glasses and the phone.
      markAiRead(snapshot, sent);
      noteAiCalendar(id, snapshot);
      if (snapshot !== chat) t.model = aiPanelModel(aiStatusModel(snapshot));
      const activityState = snapshot.working ? 'working' : 'waiting';
      const transcript = aiTranscript(snapshot, showEngineChange);
      return { ...transcript, model: t.model, aiModelLabel: aiStatusModel(snapshot), aiSources: aiContextSources(snapshot),
        aiDraftSaved: snapshot.draftSaved === true, activityState, reportedSeconds: snapshot.elapsedSeconds,
        activityLabel: readerStatus(activityState, 0, 0, true) };
    };
    const source = { title: t.title, coding: t, load,
      onDelete: (screen: TextScreen) => {
        if (!phone?.swipeDeleteHides('ai', id)) return confirmAiDelete(chat, () => { void show(screen); }, goBack);
      },
      hold: () => { void record({ thread: t }, true); } };
    const screen = await openReader(source, goBack);
    if (screen && current === screen) {
      selectThread(t);
      showAiReplyFailure(chat);
      if (notice) {
        const measure = screen.fine ? fineMeasure(screen.fine) : glassWidth;
        showVoiceOff(screen, clipToWidth(notice, VOICE.width - 6, measure), true);
        if (!chat.error) {
          const status = document.getElementById('reply-status');
          if (status) { status.textContent = notice; priorAiReplyFailure = notice; }
        }
      }
      return 'opened';
    }
    return 'left';
  } catch (error) {
    if (current === owner) await aiNotice(error, goBack);
    return 'failed';
  }
}

async function openAiItem(chat: AiSummary, back: () => void) {
  const owner = current, item = chat.item;
  if (!item) return;
  try {
    if (item.kind === 'reader') {
      if (isPhoneAi(chat.id) && aiConnection === 'away') {
        const copy = await (await openOffline())?.getDoc(item.id);
        if (current !== owner) return;
        if (!copy) throw new PhoneAiError('phone ai source');
        return openDocument(infoToItem(copy), back);
      }
      const { item: doc } = await api.reader.item(item.id);
      if (current === owner) {
        if (readerDocs.opensOnActions(doc) || doc.status === 'waiting') throw new Error('source unavailable');
        await openDocument(doc, back);
      }
    } else if (isPhoneAi(chat.id) && aiConnection === 'away') throw new PhoneAiError('phone ai source');
    else if (item.kind === 'email') {
      await openMail({ account: item.account, id: item.id, subject: chat.title, from: '', date: 0, unread: false, count: 0 }, back);
    } else {
      await openChat({ id: item.id, title: chat.title, unread: false, unreadCount: 0, readOnly: true, date: 0, network: '' }, back);
    }
  } catch (error) { if (current === owner) await aiNotice(error, back); }
}

function confirmAiDelete(chat: AiSummary, back: () => void, deleted: () => void) {
  const lead = [tr('aiDeleteQuestion'), ...byteRows(aiTitle(chat), 48, 2), ''];
  const yes = lead.length, no = yes + 1;
  let deleting = false;
  return show({
    kind: 'list', textPicker: true, title: ' ', items: [...lead, tr('readerDeleteYes'), tr('readerDeleteNo')],
    headings: lead.map((_, i) => i), selected: no, paintedSelection: no,
    onBack: back, onPick: i => {
      if (i !== yes) { if (i === no) back(); return; }
      if (deleting || phone?.swipeDeleteHides('ai', chat.id)) return;
      deleting = true;
      const owner = current;
      void aiDesk.delete(chat.id).then(() => {
        moduleCache.delete('ai');
        phone?.refreshAiChats();
        if (current === owner) deleted();
      }).catch(error => { if (current === owner) return aiNotice(error, back); }).finally(() => { deleting = false; });
    },
  });
}

// ---- AI Chat: Google Calendar (2026-12-02; app/src/ai-calendar.ts, docs/calendar.md) ----
// capabilities.aiCalendar: the bridge has the Calendars routes. The open AI chat's calendar state comes with every
// read of its detail (openAi's first load, then each poll): the chat's Calendar switch, whether any calendar is
// connected, and the newest event waiting for review. The long-press menu (built when the page is shown), the
// review page and the phone's card read it.
// (Its state is declared near the top, with aiSupported: the phone may read it during start-up.)

function noteAiCalendar(chatId: string, chat: AiDetail, showOnGlasses = true) {
  aiMailView = { chatId, on: chat.mail === true, available: chat.mailAvailable === true };
  aiToolsView = chat.tools ? { chatId, tools: chat.tools } : null;
  const event = pendingEvent(chat.history);
  const next: AiCalendarView = { chatId, on: chat.calendar === true, available: chat.calendarAvailable === true, event };
  aiCalendarView = next;
  // A review whose event was added or cancelled elsewhere (the phone) is over.
  if (eventReview?.chatId === chatId && !eventReview.sending && eventReview.event.id !== event?.id) {
    const done = eventReview;
    eventReview = null;
    done.onDone?.('');
  }
  syncPhoneEvent();
  // The newest answer's proposal opens its review page by itself, once, while the glasses show that chat; an older
  // one waits in the long-press menu (Review event).
  if (showOnGlasses && event && chat.history.at(-1)?.event?.id === event.id && !chat.working && !aiEventsOpened.has(event.id)) {
    setTimeout(() => {
      const screen = current;
      if (aiEventsOpened.has(event.id) || screen?.kind !== 'text' || screen.reader?.coding?.handle !== 'ai:' + chatId) return;
      aiEventsOpened.add(event.id);
      void reviewAiEvent(screen, chatId, event);
    }, 0);
  }
}
// The phone's Add to calendar card follows the open AI chat (the reply target), its event and the review's state;
// the phone page is drawn again only when one of them changed (phoneEventShown, declared near the top).
function syncPhoneEvent() {
  const view = aiCalendarView;
  const key = JSON.stringify([replyTarget?.key ?? null, view?.chatId ?? null, view?.event?.id ?? null,
    eventReview?.sending ?? false, eventReview?.note ?? '']);
  if (key === phoneEventShown) return;
  phoneEventShown = key;
  phone?.render();
}

// The Calendar switch (only while a calendar is connected, or to switch an 'on' chat off) and Review event.
function aiCalendarMenu(screen: TextScreen) {
  const chatId = screen.reader!.coding!.handle.slice(3);
  const view = aiCalendarView?.chatId === chatId ? aiCalendarView : null;
  if (!aiCalendarOffered || !view || (!view.available && !view.on)) return [];
  const event = view.event;
  return [
    { id: AI_CALENDAR_MENU_ID, label: tr(view.on ? 'aiCalendarOn' : 'aiCalendarOff'), run: () => toggleAiCalendar(screen, chatId, !view.on) },
    ...(event ? [{ id: AI_EVENT_MENU_ID, label: tr('aiEventReviewMenu'), run: (up?: Up) => reviewAiEvent(screen, chatId, event, up) }] : []),
  ];
}
const AI_CALENDAR_MENU_ID = 1130, AI_EVENT_MENU_ID = 1131;

// Mail and messages (2026-12-15): the chat's switch, offered while the bridge has mail or Beeper (or to switch an
// 'on' chat off). The next question then searches the user's mail and chats, read only (bridge/ai-mail.mjs).
function aiMailMenu(screen: TextScreen) {
  const chatId = screen.reader!.coding!.handle.slice(3);
  const view = aiMailView?.chatId === chatId ? aiMailView : null;
  const offered = isPhoneAi(chatId) ? (!demoConnection && chesly.hasKey) : aiMailOffered;
  if (!offered || !view || (!view.available && !view.on)) return [];
  return [{ id: AI_MAIL_MENU_ID, label: tr(view.on ? 'aiMailOn' : 'aiMailOff'), run: () => toggleAiMail(screen, chatId, !view.on) }];
}
const AI_MAIL_MENU_ID = 1134;

// Tools (2026-12-18, docs/ai-chat.md 'Tool switches'): a Claude or Codex chat's own switches, from its detail (the open
// chat's latest read). The menu row opens a short list: Files, Run code, Web search, each On or Off; a click flips one
// for this chat (POST /api/ai/chats/<id>/tools), from then on Settings no longer changes this chat. Run code needs Files.
let aiToolsView: { chatId: string; tools: AiTools } | null = null;
const AI_TOOLS_MENU_ID = 1135;
function aiToolsMenu(screen: TextScreen) {
  const chatId = screen.reader!.coding!.handle.slice(3);
  if (!aiToolsOffered || aiToolsView?.chatId !== chatId) return [];
  return [{ id: AI_TOOLS_MENU_ID, label: tr('aiToolsMenu'), run: (up?: Up) => showAiTools(screen, chatId, up) }];
}
function aiToolRows(tools: AiTools) {
  const state = (on: boolean) => tr(on ? 'aiToolOn' : 'aiToolOff');
  return [tr('aiToolsChat'), tr('aiToolFilesRow', state(tools.files)), tr('aiToolCodeRow', state(tools.code)), tr('aiToolWebRow', state(tools.web))];
}
async function showAiTools(screen: TextScreen, chatId: string, up?: Up, selected = 1, note = '') {
  const view = aiToolsView?.chatId === chatId ? aiToolsView : null;
  const back = () => { void Promise.resolve(up ? up() : show(screen)).catch(e => diag((e as Error).message)); };
  if (!view) { back(); return; }
  let busy = false;
  const rows = aiToolRows(view.tools);
  await show({ kind: 'list', textPicker: true, title: ' ', items: note ? [...rows, note] : rows, headings: note ? [0, rows.length] : [0],
    selected, paintedSelection: selected, onBack: back,
    onPick: i => {
      const key = (['files', 'code', 'web'] as const)[i - 1];
      if (!key || busy) return;
      if (key === 'code' && !view.tools.files && !view.tools.code) { void showAiTools(screen, chatId, up, i, tr('aiToolCodeNeedsFiles')); return; }
      busy = true;
      const picker = current;
      void aiDesk.chatTools(chatId, { [key]: !view.tools[key] })
        .then(chat => {
          if (chat.tools) aiToolsView = { chatId, tools: chat.tools };
          if (current === picker) return showAiTools(screen, chatId, up, i);
        })
        .catch(error => { if (current === picker) return showAiTools(screen, chatId, up, i, aiError((error as Error).message)); })
        .finally(() => { busy = false; });
    } });
}
async function toggleAiMail(screen: TextScreen, chatId: string, on: boolean) {
  let note: string;
  try {
    const chat = await aiDesk.chatMail(chatId, on);
    aiMailView = { chatId, on: chat.mail === true, available: chat.mailAvailable === true };
    screen.aiSources = aiContextSources(chat);
    note = tr(on ? 'aiMailOn' : 'aiMailOff');
  } catch (e) { note = aiError((e as Error).message); }
  if (current !== screen) return;
  await show(screen);
  if (current === screen) void writePanel(statusNote(note), () => current === screen);
}

// The switch applies to the next question; the page is shown again so the menu row says the new state.
async function toggleAiCalendar(screen: TextScreen, chatId: string, on: boolean) {
  let note: string;
  try {
    const updated = await aiDesk.chatCalendar(chatId, on);
    noteAiCalendar(chatId, updated);
    screen.aiSources = aiContextSources(updated);
    note = tr(on ? 'aiCalendarOn' : 'aiCalendarOff');
  } catch (e) { note = calendarError((e as Error).message); }
  if (current !== screen) return;
  await show(screen);
  if (current === screen) void writePanel(statusNote(note), () => current === screen);
}

function eventReviewFor(chatId: string, event: AiEvent): EventReview {
  if (eventReview?.chatId === chatId && eventReview.event.id === event.id) return eventReview;
  return eventReview = { chatId, event, sendId: newSendId(), sending: false, note: '' };
}
// The review is over (added, cancelled, or already decided elsewhere): the phone card goes, the glasses page
// leaves with the note.
function endEventReview(review: EventReview, note: string) {
  review.sending = false;
  if (eventReview === review) eventReview = null;
  if (aiCalendarView?.event?.id === review.event.id) aiCalendarView = { ...aiCalendarView, event: null };
  syncPhoneEvent();
  review.onDone?.(note);
  return note;
}
// Add, once: the bridge adds the event under this review's send ID (bridge/calendar.mjs once). A failure keeps the
// review and its send ID, says why, and may be tried again; the bridge's event ID keeps a retry from adding twice.
async function addAiEvent(review: EventReview): Promise<void> {
  if (review.sending) return;
  review.sending = true;
  review.note = '';
  await review.redraw?.();
  syncPhoneEvent();
  try {
    const { event } = await api.ai.addEvent(review.chatId, review.event.id, review.sendId);
    review.event = event;
    endEventReview(review, tr('aiEventAddedNote'));
  } catch (e) {
    const code = (e as Error).message;
    review.sending = false;
    if (code === 'already added' || code === 'event cancelled') { endEventReview(review, calendarError(code)); return; }
    review.note = calendarError(code);
    await review.redraw?.();
    syncPhoneEvent();
  }
}
async function cancelAiEvent(review: EventReview): Promise<void> {
  if (review.sending) return;
  try {
    await api.ai.cancelEvent(review.chatId, review.event.id);
    endEventReview(review, tr('aiEventCancelledNote'));
  } catch (e) {
    const code = (e as Error).message;
    if (code === 'already added' || code === 'event cancelled') { endEventReview(review, calendarError(code)); return; }
    // The proposal stays on the bridge (the menu and the phone still offer it); the page goes back with why.
    review.onDone?.(calendarError(code));
  }
}

// The glasses review page (Eugene's brief, 2026-12-02): calendar, title, date and time in the phone's time zone,
// location and notes; one click adds it once, a double-click cancels it. Drawn like the Send to a chat review: the
// menu font's pixel page, or the native voice page with the instruction in its bottom row.
async function reviewAiEvent(back: TextScreen, chatId: string, event: AiEvent, up?: Up) {
  const review = eventReviewFor(chatId, event);
  const hint = () => tr(review.sending ? 'aiEventAdding' : review.note ? 'shareRetryHint' : 'aiEventReviewHint');
  // A failure's reason goes first: the page shows its top.
  const body = () => [review.note, eventReviewLines(review.event).join('\n')].filter(Boolean).join('\n\n');
  const fine = listText === 'native' ? undefined : listText;
  const screen: TextScreen = fine
    ? { kind: 'text', title: ' ', text: body(), fine, sharePage: { hint: hint() } }
    : { kind: 'text', title: ' ', text: body(), voice: true, voiceHint: hint() };
  review.redraw = () => current === screen ? redrawSharePage(screen, body(), hint()) : undefined;
  review.onDone = note => {
    if (current !== screen) return;
    void (async () => {
      if (up) await up(); else await show(back);
      if (current !== back) return;
      // The transcript's event line says what became of it.
      void refreshReader(back);
      if (note) void writePanel(statusNote(note), () => current === back);
    })().catch(e => diag((e as Error).message));
  };
  screen.onClick = () => { if (current === screen) void addAiEvent(review); };
  screen.onBack = () => { if (current === screen) void cancelAiEvent(review); };
  await show(screen);
}

async function deleteOpenAi(screen: TextScreen, up?: Up) {
  const owner = current;
  const back = () => { if (up) void up(); else void show(screen); };
  try {
    const chat = await aiDesk.detail(screen.reader!.coding!.handle.slice(3));
    if (current === owner) return confirmAiDelete(chat, back, screen.onBack ?? back);
  } catch (error) { if (current === owner) await aiNotice(error, back); }
}

async function readerHome(page = positions.reader.page, selected = positions.reader.cursor, mounted?: SessionMenuScreen, snapshot?: Awaited<ReturnType<Reader['list']>>) {
  // The bridge is known to be away (2026-12-07): the documents on the phone, with no call.
  if (bridgeAway) return readerOfflineHome(page, selected, mounted);
  clearTimeout(readerRetryTimer);
  selectThread(null);
  const owner = current;
  const revision = moduleRevision;
  const fontRevision = listFontRevision;
  const view = newsViewPrefs;
  const active = () => current === owner && revision === moduleRevision && fontRevision === listFontRevision && view === newsViewPrefs;
  const refresh = { id: 1001, label: tr('refresh'), run: () => readerHome() };
  // The engines can change while the app runs (Marker installed, a CLI signed in): read them again
  // in the background, as Chat does for its features; the next document's menu uses them.
  if (!mounted) void api.capabilities().then(applyCapabilities, () => {});
  // The 'PDF conversion' setting for the list's menu row (2026-11-30), read beside the list.
  const setting = !mounted && readerDocs.pdfOptions ? readerDocs.readPdfSetting() : null;
  let newsError: unknown;
  if (readerNewsFeeds > 0) {
    const newsRevision = readerNewsRevision;
    try {
      const answer = await api.reader.news();
      if (!active()) return;
      if (newsRevision === readerNewsRevision) readerNewsOverview = answer;
    } catch (e) { if (newsRevision === readerNewsRevision) newsError = e; }
    if (!active()) return;
  }
  const tabs = readerTabsNow();
  const tab = selectedReaderTab(tabs, preferredReaderTab);
  if (tab !== readerTab) { page = 0; readerTab = tab; }
  const size = readerPageSize();
  const lead = tabs.length > 1 ? 1 : 0;
  // 'Only on phone' (online): the tab lists the phone's copies, paged here; the offline view draws it with the phone mark.
  if (lead) {
    await openOffline();
    if (!active()) return;
    if (phoneFilterOn()) return readerOfflineHome(page, selected, mounted);
  }
  const phoneMenu = phoneOnlyMenu(lead);
  try {
    if (setting) void setting.then(ok => { if (ok) phone?.render(); });

    // ---- News tab: feeds or (one feed) headlines under the tab row ----
    if (lead && isNewsTab(tab)) {
      if (newsError) throw newsError;
      const tabFeeds = readerNewsOverview?.feeds.filter(feed => newsTabOf(feed) === tab) ?? [];
      if (!tabFeeds.length) {
        readerNewsFeeds = 0;
        return readerHome(page, selected, mounted, snapshot);
      }
      // Saved unread still comes from the document list (module button / Saved tab count).
      let savedUnread = moduleUnread.reader ?? 0;
      try {
        const peek = snapshot ?? await readerDocs.list(0, 1);
        savedUnread = peek.unread;
        if (!active()) return;
      } catch { /* keep the last module unread */ }
      const tabRow = readerTabColumns(tabs, onlineReaderCounts(savedUnread));
      const feeds = visibleFeeds(tabFeeds, newsViewPrefs);
      const controls = readerNewsControls(tabFeeds.length === 1 && feeds.length ? inlineNewsViewFields : feedViewFields, () => readerHome(0, 1));
      const viewMenu = newsViewMenu(controls);
      if (tabFeeds.length > 1 || !feeds.length) {
        const pageCount = Math.max(1, Math.ceil(feeds.length / size));
        page = Math.max(0, Math.min(page, pageCount - 1));
        const first = page * size;
        const shownFeeds = feeds.slice(first, first + size);
        const papers = readerNewsOverview?.canMoveFeeds === true && newsViewPrefs.feedSort === 'order' && newsViewPrefs.feedFilter === 'all'
          ? shownFeeds.map(({ id, name }, index) => ({
          id, name, first: first + index === 0, last: first + index === feeds.length - 1,
        })) : undefined;
        const body = shownFeeds.map(feedColumns);
        const paperLabels = body.map((row, i) => phonePaperLabels(shownFeeds[i], row.right));
        const columns = [tabRow, ...(body.length ? body : [{ marker: '', title: tr('newsNoMatches'), right: '' }])];
        const shown = await showModuleList('reader', page, selected, { columns, stride: bridgeStride(size, readerFirstRow + lead),
          mirror: { tab, place: '', lead, papers, paperLabels, newsControls: controls }, count: rangeLabel(first, shownFeeds.length, feeds.length), unread: savedUnread, omitUnread: true,
          pageJump: listPageJump(page, size, feeds.length, target => readerHome(target, readerFirstRow + lead)),
          firstItem: lead, itemCount: shownFeeds.length, items: columns.map(compactRow), headings: body.length ? undefined : [1 + lead],
          ...keepNewsRow(mounted, [undefined, ...shownFeeds.map(feed => feed.id)]),
          menuActions: [refresh, ...phoneMenu, viewMenu],
          onPreviousPage: page > 0 ? () => readerHome(page - 1, -1) : undefined,
          onNextPage: (page + 1) * size < feeds.length ? () => readerHome(page + 1, readerFirstRow + lead) : undefined,
          onPick: i => {
            if (i < lead) return;
            const feed = shownFeeds[i - lead];
            if (!feed) return;
            const state: NewsView = { back: () => readerHome(page, readerFirstRow + i), multi: true, feeds, feedPage: 0, feedCursor: 1, page: 0, cursor: 1,
              feed: newsFeedDetails(feed), tab };
            newsBrowsing = state;
            void showNewsList(state);
          },
        }, mounted);
        readerRetryTimer = setTimeout(() => {
          if (current === shown && activeModule === 'reader' && fontRevision === listFontRevision && !shown.paging && !modulePending) void readerHome(page, undefined, shown);
        }, READER_POLL_MS);
        return;
      }
      const feed = feeds[0];
      const budget = feed.access === 'metered' || feed.teaserPaused === true;
      const headlineSize = size - Number(budget);
      let result: Awaited<ReturnType<typeof api.reader.newsList>>;
      try { result = await readNewsHeadlines(feed.id, page, headlineSize); }
      catch (e) {
        if (!mounted && active() && isUnreachable(e) && offlineUsable()) { markReaderBridgeAway(e); return readerOfflineHome(page, selected); }
        throw e;
      }
      if (!active()) return;
      if (page > 0 && !result.items.length) return readerHome(page - 1, -1, mounted);
      const now = Date.now();
      const head = budget ? newsListHead({ ...feed, ...result.feed, name: result.feed.name || feed.name }) : null;
      const body: SessionColumns[] = result.items.length ? result.items.map(item => markRow(headlineColumns(item, now), onPhoneCopy(item.id)))
        : [{ marker: '', title: result.error ? tr('error', result.error) : noHeadlinesLabel('newsEmpty'), right: '' }];
      const headRow: SessionColumns | null = head ? { marker: '', title: head, right: '', preserveSuffix: false } : null;
      const columns = [tabRow, ...(headRow ? [headRow] : []), ...body];
      const headOffset = headRow ? 1 : 0;
      const first = lead + headOffset;
      const redraw = () => {
        const screen = current;
        if (screen?.kind === 'list' && screen.module === 'reader' && readerTab === tab && positions.reader.page === page && !modulePending) {
          return readerHome(page, undefined, screen);
        }
      };
      const shown = await showModuleList('reader', page, selected, { columns, stride: bridgeStride(headlineSize, readerFirstRow + first),
        mirror: { tab, place: result.feed.name || feed.name, lead, newsControls: controls, headlines: mirrorNewsHeadlines(feed.id, result.items, redraw) },
        count: rangeLabel(page * headlineSize, result.items.length, result.total), unread: savedUnread, omitUnread: true,
        pageJump: listPageJump(page, headlineSize, result.total, target => readerHome(target, readerFirstRow + first)),
        firstItem: first, itemCount: result.items.length, items: columns.map(compactRow),
        ...keepNewsRow(mounted, [...Array<string | undefined>(first).fill(undefined), ...result.items.map(item => item.key)]),
        headings: [...(headRow ? [1 + lead] : []), ...(result.items.length ? [] : [1 + lead + headOffset])],
        menuActions: [refresh, ...phoneMenu, viewMenu, ...newsRefetchMenu(feed.id, () => result.items[positions.reader.cursor - first - 1],
          () => readerHome(page, positions.reader.cursor))],
        onPreviousPage: page > 0 ? () => readerHome(page - 1, -1) : undefined,
        onNextPage: result.hasMore ? () => readerHome(page + 1, readerFirstRow + first) : undefined,
        onPick: i => {
          if (i < lead) return;
          if (headRow && i === lead) return;
          const headline = result.items[i - lead - headOffset];
          if (!headline) return;
          const state: NewsView = { back: () => readerHome(page, readerFirstRow + i), multi: false, feeds, feedPage: 0, feedCursor: 1, page, cursor: i - headOffset,
            feed: newsFeedDetails({ ...feed, ...result.feed }), tab };
          newsBrowsing = state;
          void openNewsItem(state, headline);
        },
      }, mounted);
      readerRetryTimer = setTimeout(() => {
        if (current === shown && activeModule === 'reader' && fontRevision === listFontRevision && !shown.paging && !modulePending) {
          void readerHome(page, undefined, shown);
        }
      }, result.items.some(item => item.state === 'fetching') ? NEWS_POLL_MS : READER_POLL_MS);
      return;
    }

    // ---- PC tab: library roots under the tab row ----
    if (lead && readerTab === 'pc') {
      let savedUnread = moduleUnread.reader ?? 0;
      try {
        const peek = snapshot ?? await readerDocs.list(0, 1);
        savedUnread = peek.unread;
        if (!active()) return;
      } catch { /* keep */ }
      const tabRow = readerTabColumns(tabs, onlineReaderCounts(savedUnread));
      let roots: Awaited<ReturnType<typeof api.reader.library>>['roots'];
      try { roots = (await api.reader.library(false)).roots; }
      catch (e) {
        if (!mounted && active() && isUnreachable(e) && offlineUsable()) { markReaderBridgeAway(e); return readerOfflineHome(page, selected); }
        throw e;
      }
      if (!active()) return;
      // Recently opened is the first content row; then the roots (paged with it).
      const entries = [{ kind: 'recent' as const }, ...roots.map(root => ({ kind: 'root' as const, root }))];
      const pageCount = Math.max(1, Math.ceil(Math.max(1, entries.length) / size));
      page = Math.max(0, Math.min(page, pageCount - 1));
      const shownEntries = entries.slice(page * size, (page + 1) * size);
      const body: SessionColumns[] = shownEntries.length
        ? shownEntries.map(entry => entry.kind === 'recent'
          ? { marker: '*', title: tr('readerRecent'), right: '' }
          : rootColumns(entry.root))
        : [{ marker: '', title: tr('readerBrowseNoRoots'), right: '' }];
      const columns = [tabRow, ...body];
      const shown = await showModuleList('reader', page, selected, { columns, stride: bridgeStride(size, readerFirstRow + lead),
        mirror: { tab: 'pc', place: '', lead }, count: rangeLabel(page * size, shownEntries.length, entries.length), unread: savedUnread, omitUnread: true,
        pageJump: listPageJump(page, size, entries.length, target => readerHome(target, readerFirstRow + lead)),
        firstItem: lead, itemCount: shownEntries.length, items: columns.map(compactRow),
        headings: shownEntries.length ? undefined : [1 + lead], menuActions: [refresh, ...phoneMenu],
        onPreviousPage: page > 0 ? () => readerHome(page - 1, -1) : undefined,
        onNextPage: (page + 1) * size < entries.length ? () => readerHome(page + 1, readerFirstRow + lead) : undefined,
        onPick: i => {
          if (i < lead) return;
          const entry = shownEntries[i - lead];
          if (!entry) return;
          void (async () => {
            const back = () => readerHome(page, readerFirstRow + i);
            const [last, sort] = await Promise.all([prefs.get(BROWSE_LAST_KEY), prefs.get(BROWSE_SORT_KEY)].map(value => Promise.resolve(value).catch(() => null)));
            browseLast = parseLastFolders(last);
            const state: BrowseState = { back, rootPage: 0, rootCursor: 1, path: '', page: 0, cursor: 2, places: new Map(), sort: parseSort(sort),
              recentPage: 0, recentCursor: 1 };
            browsing = state;
            if (entry.kind === 'recent') {
              state.recentPage = 0;
              state.recentCursor = 1;
              return showLibraryRecent(state);
            }
            const root = entry.root;
            if (!root.available) { listToast(tr('readerBrowseMissing')); browsing = null; return; }
            state.root = { id: root.id, label: root.label };
            state.path = browseLast[root.id] ?? '';
            state.page = 0;
            state.cursor = 2;
            return showFolder(state, true);
          })();
        },
      }, mounted);
      readerRetryTimer = setTimeout(() => {
        if (current === shown && activeModule === 'reader' && fontRevision === listFontRevision && !shown.paging && !modulePending) void readerHome(page, undefined, shown);
      }, READER_POLL_MS);
      return;
    }

    // ---- Saved tab (or only Saved: no tab row) ----
    let result = snapshot ?? await readerDocs.list(page, size);
    // A removed document can empty the last page.
    while (page > 0 && !result.items.length && !result.hasMore && active()) result = await readerDocs.list(--page, size);
    if (!active()) return;
    const items = result.items.filter(item => !phone?.swipeDeleteHides('reader', item.id));
    const tabRow = lead ? readerTabColumns(tabs, onlineReaderCounts(result.unread)) : null;
    // A refresh in place keeps the cursor on the same document when the rows moved (2026-11-30).
    const before = mounted ? readerShownItems[(mounted.selected ?? 0) - 1 - lead]?.id : undefined;
    const moved = before ? items.findIndex(item => item.id === before) : -1;
    readerShownItems = items;
    const columns = [...(tabRow ? [tabRow] : []), ...(items.length ? items.map(item => markRow(readerColumns(item, { native: listText === 'native' }), onPhoneCopy(item.id))) : [{ marker: '', title: tr('readerEmpty'), right: '' }])];
    const stride = bridgeStride(result.size, readerFirstRow + lead);
    const shown = await showModuleList('reader', page, selected, { columns, stride, mirror: { tab: readerTab, place: '', lead, items }, count: rangeLabel(page * stride.size, items.length, result.total),
      pageJump: listPageJump(page, stride.size, result.total, target => readerHome(target, readerFirstRow + lead)),
      unread: result.unread, omitUnread: lead > 0, firstItem: lead, itemCount: items.length,
      items: columns.map(compactRow), headings: items.length ? undefined : [1 + lead],
      onPreviousPage: page > 0 ? () => readerHome(page - 1, -1) : undefined,
      onNextPage: result.hasMore ? () => readerHome(page + 1, readerFirstRow + lead) : undefined,
      menuActions: [refresh, ...phoneMenu, { id: DELETE_LIST_MENU_ID, label: tr('readerDelete'), run: (up?: Up) => askDeleteAt(items, up) },
        ...(offlineUsable() ? [{ id: KEEP_LIST_MENU_ID, label: tr('offlineKeep'), run: () => keepListItem(items[(positions.reader.cursor ?? 0) - 1 - lead]) }] : []),
        ...(readerDocs.pdfOptions && readerDocs.pdfSetting
          ? [{ id: PDF_SETTING_MENU_ID, label: pdfSettingMenuLabel(readerDocs.pdfSetting), run: (up?: Up) => showPdfSetting(up) }] : [])],
      onHold: () => { void askDeleteAt(items); },
      onDelete: () => askDeleteAt(items),
      previewSwipeDelete: screen => readerHome(page, undefined, screen, result),
      ...(moved >= 0 ? { keepRow: moved + 1 + lead } : {}),
      onPick: i => {
        if (i < lead) return;
        const item = items[i - lead];
        if (item && !phone?.swipeDeleteHides('reader', item.id)) void openDocument(item);
      },
    }, mounted);
    readerRetryTimer = setTimeout(() => {
      if (current === shown && activeModule === 'reader' && fontRevision === listFontRevision && !shown.paging && !modulePending) void readerHome(page, undefined, shown);
    }, items.some(item => item.status === 'converting') ? READER_RETRY_MS : READER_POLL_MS);
  } catch (error) {
    // The bridge cannot be reached: the Reader goes on from the phone's copy, also an empty one (its list says how it fills;
    // until 2026-12-11 an empty copy fell through to 'Reader unavailable').
    if (!mounted && active() && isUnreachable(error) && offlineUsable()) { markReaderBridgeAway(error); return readerOfflineHome(page, selected); }
    if (!mounted && active()) await showModuleList('reader', page, 0, {
      columns: [{ marker: '', title: tr('readerUnavailable'), right: '' }],
      items: [tr('readerUnavailable')], headings: [1], menuActions: [refresh],
      onPick: () => {},
    });
  }
}

// A document in the shared reader, on the page holding its saved place (Email's path: no turn
// backgrounds). Every page turn saves the place (DocReader, debounced); leaving saves it at once.
// returnTo: where a double-click goes instead of the Reader list (a library folder page; the Chat or Email page a PDF or
// link was added from, 2026-12-06), also from the failed-link page and the engine choice page. remember: put it in the
// Recent places (a document opened from a chat is; one opened from a library list is not).
async function openDocument(item: ReaderItem, returnTo?: () => void, remember = !returnTo, refetchNews?: () => unknown) {
  if (remember) visit({ key: `reader:${item.id}`, label: readerTitle(item), module: 'reader', open: () => openDocument(item) }, true);
  // A failed link with no text: its reason and Fetch again / Save to Wayback…, not an empty page.
  if (readerDocs.opensOnActions(item)) return showFailedLink(item, 0, returnTo);
  // A PDF waiting for the user's choice of engine (2026-11-30, 'Ask each time'): the choice page.
  if (item.status === 'waiting') return showConvertChoice(item, returnTo ?? (() => readerHome()), returnTo);
  if (item.status === 'converting') {
    if (returnTo) return openWhenOpened(item.id, returnTo);
    return openWhenReady(item.id);
  }
  const owner = current;
  const revision = moduleRevision;
  const doc = openDoc = new DocReader(item, offlineLink);
  if (refetchNews) newsDocumentRefetch.set(doc, refetchNews);
  // Delete from inside the document (Eugene, 2026-11-30: 'tap and hold ... from the article itself'):
  // a hold opens the Yes/No screen; No goes back to this page. A hold is free in a Reader document (in
  // Coding and Chat it starts voice input; the long-press menu is the firmware's other gesture).
  // (Not hold: a reader with hold shows the voice hint in its status row.)
  doc.onHold = () => { const page = current; void askDelete(item, () => page ? show(page) : readerHome()); };
  const back = () => { void doc.flush(); return returnTo ? returnTo() : readerHome(); };
  try {
    const screen = await openReader(doc, back);
    // Opening marks the document opened (afterDisplay): the cached rows are out of date.
    if (screen && item.opened) {
      moduleCache.delete('reader');
      const origin = newsOrigin.get(item.id);
      if (origin?.headline.reddit) reflectRedditHeadline(origin.feed.id, { ...origin.headline, state: 'ready', opened: true, id: item.id });
    }
    if (screen && item.upgrading) {
      const refreshUpgrade = async () => {
        if (current !== screen) return;
        const latest = await api.reader.item(item.id).then(answer => answer.item, () => null);
        if (current !== screen) return;
        if (latest) {
          item.upgrading = latest.upgrading;
          item.processing = latest.processing;
          // The currently displayed page is still the version that was opened.
          const label = doc.statusText();
          if (label !== screen.activityLabel) {
            screen.activityLabel = label;
            void writePanel(label, () => current === screen);
          }
        }
        if (item.upgrading) setTimeout(() => { void refreshUpgrade(); }, READER_WAIT_MS);
      };
      setTimeout(() => { void refreshUpgrade(); }, READER_WAIT_MS);
    }
  } catch {
    if (current === owner && revision === moduleRevision) await show({ kind: 'text', title: moduleLabel('reader'), text: tr('readerUnavailable'), onBack: back, onClick: back });
  }
}

// The place of the page on screen, saved after a short pause (reader-module.ts DocReader.turned).
function savePlace(s: TextScreen) {
  if (!(s.reader instanceof DocReader) || !s.reader.real) return;
  s.reader.turned(positionOfPage(s.text, s.shownText ?? s.text, readerLayout(s), s.offset ?? 0));
}

function documentLocation(screen: TextScreen, page: number, fits: (text: string) => boolean) {
  const doc = screen.reader;
  if (!(doc instanceof DocReader) || !doc.real || !doc.structure) return;
  const { pages, contents } = doc.structure;
  const position = page === screen.offset ? doc.position : positionOfPage(screen.text, screen.shownText ?? screen.text, readerLayout(screen), page);
  const percent = `${Math.min(100, Math.floor(position * 100 / Math.max(1, screen.text.length)))}%`;
  const section = contents[currentSection(contents, position)]?.title;
  const label = pages.length ? tr('pageCounter', sourcePage(pages, position), pages.length) : section;
  return label && fits(`${label} · ${percent}`) ? `${label} · ${percent}` : label && fits(label) ? label : percent;
}

async function jumpDocument(screen: TextScreen, doc: DocReader, target: number, remember = true, inPlace = false) {
  const offset = remember ? (doc.navigation ??= new ReaderNavigation()).jump(doc.position, target) : target;
  if (inPlace) {
    const page = pageForPosition(screen.text, screen.shownText ?? screen.text, readerLayout(screen), offset);
    await flipReader(screen, page - (screen.pageTarget ?? screen.offset ?? 0), false, undefined, offset);
    await readerWrites;
    return;
  }
  screen.openAtPosition = offset;
  doc.turned(offset);
  await show(screen);
}

function navigationNotice(screen: TextScreen, title: string, text: string, up?: Up) {
  const back = up ?? (() => show(screen));
  return show({ kind: 'text', title, text, onClick: back, onBack: back });
}

function documentContents(screen: TextScreen, doc: DocReader, up?: Up): Promise<void> {
  const entries = doc.structure?.contents ?? [];
  const selected = currentSection(entries, doc.position);
  const glassesPages = readerLayout(screen);
  const at = screen.offset ?? 0;
  const rawAt = (page: number) => positionOfPage(screen.text, screen.shownText ?? screen.text, glassesPages, page);
  const starts = doc.structure?.pages ?? [];
  const physicalPage = sourcePage(starts, doc.position);
  const from = starts.length ? starts[physicalPage - 1] : rawAt(at);
  const to = at + 1 < glassesPages.length && !starts.length ? rawAt(at + 1) : Infinity;
  const links = (doc.structure?.links ?? []).filter(link => starts.length
    ? link.offset === from : link.offset >= from && link.offset < to);
  if (!entries.length && !links.length) return navigationNotice(screen, tr('readerContents'), tr('readerNoContents'), up);
  const labels = entries.map((entry, i) =>
    `${'  '.repeat(Math.min(4, Math.max(0, entry.level - 1)))}${i === selected ? '✓ ' : ''}${entry.title}`);
  const follow = () => showTextPicker(screen, links.map(link => link.title ||
    (starts.length ? tr('readerSourcePage', sourcePage(starts, link.target)) : `${Math.floor(link.target * 100 / screen.text.length)}%`)),
  0, i => jumpDocument(screen, doc, links[i].target), () => documentContents(screen, doc, up));
  if (!entries.length) return showTextPicker(screen, [tr('readerLinksHere')], 0, follow, up, tr('readerNoContents'));
  const source = doc.structure?.contentsSource;
  const title = tr('readerContents') + (source ? ' · ' +
    tr(source === 'outline' ? 'readerContentsOutline' : source === 'printed' ? 'readerContentsPrinted' : 'readerContentsHeadings') : '');
  if (links.length) labels.unshift(tr('readerLinksHere'));
  return showTextPicker(screen, labels, selected + Number(links.length > 0), i => {
    if (links.length && i === 0) return follow();
    return jumpDocument(screen, doc, entries[i - Number(links.length > 0)].offset);
  }, up, title);
}

function documentGo(screen: TextScreen, doc: DocReader, up?: Up) {
  const pages = doc.structure?.pages ?? [];
  const title = tr(pages.length ? 'readerGoPage' : 'readerGoPercent');
  const limits = pages.length ? `1–${pages.length}` : '0–100';
  const submit = (value: string) => {
    const target = goToOffset(value, screen.text.length, pages);
    return target === null ? navigationNotice(screen, title, tr('readerGoRange', limits), () => enter(value))
      : jumpDocument(screen, doc, target);
  };
  const digits = Array.from({ length: 10 }, (_, i) => String(i));
  const enter = (value = '', cursor = 0) => {
    const number = /^\d+$/.test(value) ? value : '';
    const rows = [`${title} ${number || `(${limits})`}`];
    const actions: (() => unknown)[] = [() => number ? submit(number) : undefined];
    if (voiceAvailable) {
      rows.push(tr('readerSpeakNumber'));
      actions.push(() => record({ search: submit, readerInput: true }));
    }
    if (number) { rows.push(tr('readerClearNumber')); actions.push(() => enter()); }
    const prefix = rows.length;
    for (const [i, digit] of digits.entries()) {
      rows.push(digit);
      actions.push(() => number.length < limits.split('–')[1].length && enter(number + digit, prefix + (number ? 0 : 1) + i));
    }
    return showTextPicker(screen, rows, cursor, i => actions[i](), up);
  };
  return enter();
}

async function documentBookmarks(screen: TextScreen, doc: DocReader, up?: Up) {
  const title = tr('readerBookmarks');
  const owner = current;
  try {
    const result = await readBookmarks(doc.item.id);
    if (current !== owner) return;
    const items = result.items;
    const label = (entry: typeof items[number]) => entry.label || tr('readerBookmarkEnd');
    const picker = () => documentBookmarks(screen, doc, up);
    const edit = async (change: Parameters<typeof api.reader.changeBookmark>[1]) => {
      const origin = current;
      try {
        await changeBookmarks(doc.item.id, change);
        if (current === origin) await picker();
      } catch { if (current === origin) await navigationNotice(screen, title, tr('readerNotDone'), picker); }
    };
    const labels = [tr('readerBookmarkAdd'), ...items.map(label), ...(items.length ? [tr('readerBookmarkDelete')] : [])];
    await showTextPicker(screen, labels, 0, i => {
      if (i === 0) return edit({ action: 'add', offset: doc.position });
      const item = items[i - 1];
      if (item) return jumpDocument(screen, doc, item.offset);
      return showTextPicker(screen, items.map(label), 0, j => edit({ action: 'delete', bookmark: items[j].id }), picker);
    }, up);
  } catch { if (current === owner) await navigationNotice(screen, title, tr('readerNotDone'), up); }
}

async function documentFind(screen: TextScreen, doc: DocReader, query: string, up?: Up) {
  const owner = current;
  const title = tr('readerFind');
  query = query.trim().slice(0, MAX_QUERY_CHARS);
  if (!queryWords(query).length) return navigationNotice(screen, title, tr('readerFindInput'), up);
  try {
    const matches: DocReader['matches'] = [];
    // Offline (2026-12-07): the phrase is searched in the stored text; the bridge's find needs the PC.
    if (bridgeAway) matches.push(...findInText(screen.text, query, doc.structure, 120));
    else for (let page = 0; page < 3; page++) {
      const result = await api.reader.find(doc.item.id, query, page);
      if (current !== owner) return;
      matches.push(...result.items);
      if (!result.hasMore) break;
    }
    doc.matches = matches;
    doc.matchIndex = -1;
    if (!matches.length) return navigationNotice(screen, title, tr('readerFindEmpty'), up);
    await showTextPicker(screen, matches.map(hit => {
      const where = hit.page ? tr('readerSourcePage', hit.page) : hit.section;
      return where ? `${clipBytes(where, 22)} · ${hit.snippet}` : hit.snippet;
    }), 0, i => { doc.matchIndex = i; return jumpDocument(screen, doc, matches[i].offset); }, up);
  } catch { if (current === owner) await navigationNotice(screen, title, tr('readerNotDone'), up); }
}

function startDocumentFind(screen: TextScreen, doc: DocReader, up?: Up) {
  const submit = (text: string) => documentFind(screen, doc, text, up);
  const keyboard = async () => { await show(screen); if (current === screen) startFind(submit); };
  if (!voiceAvailable) return keyboard();
  return showTextPicker(screen, [tr('readerSpeakFind'), tr('readerTypeFind')], 0, i => i === 0
    ? record({ search: submit, readerInput: true }) : keyboard(), up);
}

function stepDocumentMatch(screen: TextScreen, doc: DocReader, delta: number) {
  if (!doc.matches.length) return;
  doc.matchIndex = (doc.matchIndex + delta + doc.matches.length) % doc.matches.length;
  return jumpDocument(screen, doc, doc.matches[doc.matchIndex].offset);
}

function documentNavigationMenu(screen: TextScreen, doc: DocReader) {
  if (!doc.real || !doc.structure) return [];
  const { pages } = doc.structure;
  return [
    { id: 1180, label: tr('readerContents'), run: (up?: Up) => documentContents(screen, doc, up) },
    { id: 1181, label: tr(pages.length ? 'readerGoPage' : 'readerGoPercent'), run: (up?: Up) => documentGo(screen, doc, up) },
    { id: 1182, label: tr('readerBookmarks'), run: (up?: Up) => documentBookmarks(screen, doc, up) },
    { id: 1183, label: tr('readerFind'), run: (up?: Up) => startDocumentFind(screen, doc, up) },
    ...(doc.navigation?.back !== undefined ? [{ id: 1184, label: tr('readerBackToPlace'), run: () => {
      const target = doc.navigation?.returnTo();
      if (target !== undefined) return jumpDocument(screen, doc, target, false);
    } }] : []),
    ...(doc.matchIndex >= 0 && doc.matches.length > 1 ? [
      { id: 1185, label: tr('readerFindNext'), run: () => stepDocumentMatch(screen, doc, 1) },
      { id: 1186, label: tr('readerFindPrevious'), run: () => stepDocumentMatch(screen, doc, -1) },
    ] : []),
  ];
}

// Long-press menu rows of a document: a link's Fetch again (and Save to Wayback…), for a PDF one
// 'Convert…' row (2026-11-30) that opens the choice page, then Delete (it asks Yes/No first). The
// per-engine rows of before ('Convert with Claude') became one row: with the local/cloud label each
// was too wide for the glasses menu ('Convert with Claude (cloud)' 234 px of 210).
const CONVERT_MENU_ID = 1110;
const DELETE_MENU_ID = 1114;
// 'PDFs: Local' in the Reader list's menu (2026-11-30): the 'PDF conversion' setting.
const PDF_SETTING_MENU_ID = 1119;
const DELETE_LIST_MENU_ID = 1117;
// A link document (2026-11-30): Fetch again, and for a failed one Save to Wayback… (it asks first).
const LINK_MENU_ID: Record<LinkAction, number> = { refetch: 1115, archive: 1116 };
const newsDocumentRefetch = new WeakMap<DocReader, () => unknown>();
function documentMenu(screen: TextScreen, doc: DocReader) {
  // 'Keep on phone' / 'Remove from phone' (2026-12-07): the label follows the document's state on the phone.
  const kept = offlineStore?.info(doc.item.id)?.pinned === true;
  const keepRows = offlineUsable() ? [{ id: KEEP_MENU_ID, label: tr(kept ? 'offlineUnkeep' : 'offlineKeep'),
    run: (up?: Up) => keepDocumentFromMenu(screen, doc, !kept, up) }] : [];
  // The bridge is away (2026-12-07): what needs the PC stays in the menu and says so when picked.
  if (bridgeAway) {
    const pc = (label: string) => (up?: Up) => needsPcNotice(screen, label, up);
    return [
      ...documentNavigationMenu(screen, doc),
      ...keepRows,
      { id: LINK_MENU_ID.refetch, label: linkActionLabel('refetch'), run: pc(linkActionLabel('refetch')) },
      { id: SEND_CHAT_MENU_ID, label: tr('shareToChatMenu'), run: pc(tr('shareToChatMenu')) },
      { id: DELETE_MENU_ID, label: tr('readerDelete'), run: pc(tr('readerDelete')) },
    ];
  }
  const refetchNews = newsDocumentRefetch.get(doc);
  return [
    ...documentNavigationMenu(screen, doc),
    ...keepRows,
    ...(refetchNews ? [{ id: LINK_MENU_ID.refetch, label: linkActionLabel('refetch'), run: refetchNews }] : []),
    ...readerDocs.linkActions(doc.item).filter(action => action !== 'refetch' || !refetchNews).map(action => ({ id: LINK_MENU_ID[action], label: linkActionLabel(action),
      run: (up?: Up) => runLinkAction(doc.item, action, screen, up) })),
    ...(readerDocs.choices(doc.item).length
      ? [{ id: CONVERT_MENU_ID, label: tr('readerConvertMenu'), run: (up?: Up) => showConvertChoice(doc.item, up ?? (() => show(screen))) }] : []),
    // Send to a chat (2026-12-02): before Delete, so the destructive row stays last.
    ...(canSendToChat() ? [{ id: SEND_CHAT_MENU_ID, label: tr('shareToChatMenu'), run: (up?: Up) => startChatShare(doc.item, up ?? (() => show(screen))) }] : []),
    { id: DELETE_MENU_ID, label: tr('readerDelete'), run: (up?: Up) => askDelete(doc.item, up ?? (() => show(screen))) },
  ];
}

// ---- Send to a chat (Eugene, 2026-12-02: "I was hoping that from the g2's context menu, I would be able to
// share the article to the messaging module so you can share directly to friends"; app/src/chat-share.ts) ----
// A document's long-press row 'Send to a chat…' opens the Messaging list as a picker: the same rows, menu
// font, Filter by Network (the same saved filter) and paging, under a row 0 of its own ('[Send to a chat]'
// and the range) that the cursor skips. A click on a chat opens the review page: who it goes to, the exact
// message and the file that goes with it. There a click sends it once: the page keeps one send id, so a
// second click while it is sent is ignored and a retry after a failure is answered by the bridge with the
// first result if the first did arrive. A double-click goes back to the document from the picker and the
// review page alike. Offered when the bridge has the route (capabilities.chatShare) and Messaging is a module.
const SEND_CHAT_MENU_ID = 1122;
type ChatShare = { item: ReaderItem; back: () => unknown; source: Promise<ReaderShareSource>; page: number; cursor: number };
let chatShare: ChatShare | null = null;
let chatShareOffered = false;
const canSendToChat = () => chatShareOffered && modules.includes('chat');
function startChatShare(item: ReaderItem, back: () => unknown) {
  // What the message carries is read while the chats load; read again at the review if this fails.
  const source = api.reader.share(item.id);
  source.catch(() => {});
  const state: ChatShare = { item, back, source, page: 0, cursor: 2 };
  chatShare = state;
  return chatSharePicker(state);
}
function leaveChatShare(state: ChatShare) {
  if (chatShare === state) chatShare = null;
  void Promise.resolve(state.back()).catch(e => diag((e as Error).message));
}
async function chatSharePicker(state: ChatShare, page = state.page, selected = state.cursor) {
  const owner = current;
  const size = chatPageSize();
  const head = moduleButton(tr('shareToChatHead'));
  let result: Awaited<ReturnType<Chat['list']>>;
  try {
    result = await chat.list(page, size);
    while (page > 0 && !result.items.length && !result.hasMore && result.totalExact !== false) result = await chat.list(--page, size);
  } catch {
    if (chatShare !== state || current !== owner) return;
    await show({ kind: 'text', title: tr('shareToChatHead'), text: tr('chatUnavailable'), onBack: () => leaveChatShare(state), onClick: () => leaveChatShare(state) });
    return;
  }
  if (chatShare !== state || current !== owner) return;
  // Row 1: Filter, its right column the network filter as the Messaging list shows it; then the chats.
  const columns: SessionColumns[] = [{ marker: '*', title: tr('mailFilter'), right: result.filterColumn }, ...result.items.map(item => chatColumns(item))];
  const items = [head, ...columns.map(compactRow)];
  const cursor = selected < 0 ? items.length - 1 : Math.max(1, Math.min(selected, items.length - 1));
  state.page = page;
  state.cursor = cursor;
  const stride = bridgeStride(result.size, chatFirstRow);
  const scanning = result.size !== undefined && result.totalExact === false;
  await show({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: [0], selected: cursor, paintedSelection: cursor,
    count: rangeLabel(page * stride.size, result.items.length, result.total, result.totalExact ?? true),
    pageJump: listPageJump(page, stride.size, result.totalExact === false ? undefined : result.total,
      target => chatSharePicker(state, target, 2), async target => {
        const candidate = await chat.list(target, size);
        return !!(candidate.items.length || candidate.hasMore);
      }),
    // Page 0 has nothing before it: a swipe up from the Filter row stays there (row 0 is not a row to pick).
    onPreviousPage: page > 0 ? () => chatSharePicker(state, page - 1, -1) : async () => {},
    onNextPage: result.hasMore && (!scanning || result.items.length === stride.size) ? () => chatSharePicker(state, page + 1, 2) : undefined,
    onBack: () => leaveChatShare(state),
    onPick: i => {
      state.cursor = i;
      if (i === 1) {
        networksReturn = () => chatSharePicker(state, 0, 1);
        delete pageUp.chatNetworks;
        void chatNetworks();
        return;
      }
      const target = result.items[i - 2];
      if (!target) return;
      if (target.readOnly) { listToast(tr('shareReadOnlyShort')); return; }
      void reviewChatShare(state, target);
    },
  });
}

// The review page: native text on the voice reply's page (nine rows, the instruction row under the
// divider), or in the menu font on a pixel page with the instruction in the status row.
type SharePage = { hint: string; pages?: ReaderPage[]; pagesFor?: string };
function sharePages(s: TextScreen): ReaderPage[] {
  const page = s.sharePage!;
  const key = `${s.fine}|${s.text}`;
  if (page.pages && page.pagesFor === key) return page.pages;
  const { textWidth, rows } = fineLayout(s.fine!);
  page.pages = readerPages(s.text, fineMeasure(s.fine!), textWidth, rows, Infinity);
  page.pagesFor = key;
  return page.pages;
}
function shareTiles(s: TextScreen, page: number): number[][] {
  const pages = sharePages(s);
  const at = Math.max(0, Math.min(page, pages.length - 1));
  return renderFineScreen(pages[at], s.fine!, { left: s.sharePage!.hint, right: pages.length > 1 ? tr('pageCounter', at + 1, pages.length) : '' });
}
// A swipe on a review page longer than one page (a long title in a large font).
function moveSharePage(s: TextScreen, step: number, remount?: () => Promise<void>) {
  const run = readerWrites.then(async () => {
    if (!remount && current !== s) return false;
    const next = Math.max(0, Math.min((s.offset ?? 0) + step, sharePages(s).length - 1));
    if (next === (s.offset ?? 0)) return false;
    s.offset = next;
    if (remount) await remount();
    else await paintFine(s, next);
    return true;
  }).catch(e => {
    diag((e as Error).message);
    return false;
  });
  readerWrites = run.then(() => {});
  return run;
}
// The page's text and instruction changed (Sending…, a failure): only what changed is sent.
function redrawSharePage(s: TextScreen, text: string, hint: string) {
  const run = readerWrites.then(async () => {
    if (current !== s) return;
    if (s.sharePage) {
      s.text = text;
      s.sharePage.hint = hint;
      s.offset = Math.min(s.offset ?? 0, sharePages(s).length - 1);
      await paintFine(s, s.offset);
      return;
    }
    const before = { text: s.text, hint: s.voiceHint };
    Object.assign(s, { text, voiceHint: hint });
    if (before.text !== text && !await upgradeText(new TextContainerUpgrade({ containerID: VOICE_BODY.containerID, containerName: VOICE_BODY.containerName, content: voiceBodyText(s) })))
      throw new Error(tr('screenRejected'));
    if (before.hint !== hint && !await upgradeText(new TextContainerUpgrade({ containerID: VOICE_HINT.containerID, containerName: VOICE_HINT.containerName, content: hint || ' ' })))
      throw new Error(tr('screenRejected'));
  });
  readerWrites = run.catch(e => diag((e as Error).message));
  return readerWrites;
}

async function reviewChatShare(state: ChatShare, target: ChatItem) {
  const owner = current;
  let source: ReaderShareSource;
  try { source = await state.source; }
  catch {
    state.source = api.reader.share(state.item.id);
    try { source = await state.source; }
    catch (e) {
      state.source.catch(() => {});
      if (chatShare !== state || current !== owner) return;
      const back = () => chatSharePicker(state);
      await show({ kind: 'text', title: tr('shareToChatHead'), text: chatShareError((e as Error).message), onBack: back, onClick: back });
      return;
    }
  }
  if (chatShare !== state || current !== owner) return;
  // The HUD Desk line follows the phone's share switch ('phone-share-footer', on by default): it is part of
  // the text on this page, and nothing is added after it. A web article's text (2026-12-02): the page
  // shows its first lines and how many characters more go (chatShareGlassesReview); over the chat's cap
  // the message says the text is attached and the page names the .txt.
  const composed = chatShareMessage(source, target, phonePrefs.get(SHARE_FOOTER_KEY) !== 'off');
  const message = composed.text;
  const shown = chatShareGlassesReview(target, composed);
  const review = { sendId: newSendId(), sending: false, note: '', uncertain: false };
  const hint = () => tr(review.sending ? 'sending' : review.uncertain ? 'shareBackHint' : review.note ? 'shareRetryHint' : 'shareReviewHint');
  // A failure's reason goes first: the page shows its top, and a long message must not push the reason off it.
  const body = () => review.note ? `${review.note}\n\n${shown}` : shown;
  const fine = listText === 'native' ? undefined : listText;
  const screen: TextScreen = fine
    ? { kind: 'text', title: ' ', text: body(), fine, sharePage: { hint: hint() } }
    : { kind: 'text', title: ' ', text: body(), voice: true, voiceHint: hint() };
  screen.onBack = () => { if (!review.sending) leaveChatShare(state); };
  screen.onClick = async () => {
    if (review.sending || review.uncertain || current !== screen) return;
    review.sending = true;
    review.note = '';
    await redrawSharePage(screen, body(), hint());
    try {
      await api.chat.share(target.id, state.item.id, message, review.sendId, composed.attach);
    } catch (e) {
      review.sending = false;
      const reason = (e as Error).message;
      // 'delivery uncertain': the bridge sent it and Beeper did not answer; it never sends it again
      // under this id, so the page only goes back. Every other failure may be tried again.
      review.uncertain = reason === 'delivery uncertain';
      review.note = chatShareError(reason);
      await redrawSharePage(screen, body(), hint());
      return;
    }
    review.sending = false;
    if (chatShare !== state) return;
    chatShare = null;
    if (current !== screen) return;
    await Promise.resolve(state.back()).catch(e => diag((e as Error).message));
    const back = current;
    if (back?.kind === 'text' && back.reader) void writePanel(statusNote(tr('composeSent')), () => current === back);
  };
  await show(screen);
}

// Fetch again runs at once; Save to Wayback first shows what it publishes (the whole link, a gift
// code or token included, on the public Wayback Machine): click saves, double-click goes back to
// `from` (the document or the failed-link page) or to the Ctrl+, menu that opened it.
function runLinkAction(item: ReaderItem, action: LinkAction, from: Screen, up?: Up) {
  if (action === 'refetch') return linkDocument(item, action);
  return confirmDocument(from, tr('readerSaveWaybackConfirm'), `${tr('readerWaybackNote')}\n\n${tr('readerWaybackHint')}`,
    () => linkDocument(item, action), up);
}

// A failed link with no text opened on the glasses (2026-11-30): its title and reason as rows that
// cannot be picked, a blank row, then its actions, in the native text picker (48 bytes a row).
// A swipe past either action stays put; double-click goes back to the Reader list, or `back` (2026-12-06: the Chat page
// the link was opened from).
const FAILED_TITLE_ROWS = 2, FAILED_REASON_ROWS = 4;
function showFailedLink(item: ReaderItem, selected = 0, back?: () => void): Promise<void> {
  const actions = readerDocs.linkActions(item);
  const lead = [...byteRows(readerTitle(item), 48, FAILED_TITLE_ROWS),
    ...byteRows(tr('readerFailed', item.error || tr('readerNotDone')), 48, FAILED_REASON_ROWS), ''];
  const at = lead.length + Math.max(0, Math.min(selected, actions.length - 1));
  const screen: Screen = {
    kind: 'list', textPicker: true, title: ' ', items: [...lead, ...actions.map(linkActionLabel)], headings: lead.map((_, i) => i),
    selected: at, paintedSelection: at,
    onPreviousPage: async () => {}, onNextPage: async () => {},
    onPick: i => {
      const action = actions[i - lead.length];
      if (action) void Promise.resolve(runLinkAction(item, action, screen)).catch(e => diag((e as Error).message));
    },
    onBack: () => { if (back) back(); else void readerHome(); },
    // A hold deletes, as inside a document (2026-11-30).
    onHold: () => { void askDelete(item, () => show(screen)); },
    onDelete: () => askDelete(item, () => show(screen)),
  };
  return show(screen);
}

// The confirmation page: click does it, double-click goes back to the document (or to the Ctrl+,
// menu that opened the page) without doing anything.
function confirmDocument(reader: Screen, title: string, text: string, run: () => Promise<unknown>, up?: Up) {
  let running = false;
  const back = () => { void Promise.resolve(up ? up() : show(reader)).catch(e => diag((e as Error).message)); };
  return show({ kind: 'text', title, text, onBack: back, onClick: () => {
    if (running) return;
    running = true;
    void run().catch(e => diag((e as Error).message)).finally(() => { running = false; });
  } });
}

// Glasses and phone share these: the bridge call, then the Reader list on the glasses (when it is on
// screen) and the phone card drawn again. A glasses conversion (picked on the choice page) then shows
// 'Converting with Claude (cloud)…' and opens the document once it is ready (double-click: the list);
// a failure shows its reason on a page of its own.
async function convertDocument(item: ReaderItem, engine: ReaderConvertEngine, fromPhone = false, returnTo?: () => void) {
  let target = item.id;
  try {
    if (!readerDocs.choices(item).includes(engine)) throw new Error(tr('readerEngineUnavailable'));
    const result = await api.reader.convert(item.id, engine);
    if (!result.ok) throw new Error(tr('readerNotDone'));
    // A PDF that had text converts into a new version (2026-11-30): the answer's id; this one keeps its
    // text. One with no text converts in place (an older bridge sends no id: in place too).
    target = result.id ?? item.id;
    if (target === item.id) { item.status = 'converting'; item.convertingWith = engine; }
  } catch (e) {
    if (!fromPhone) await show({ kind: 'text', title: pdfEngineLabel(engine), text: tr('error', (e as Error).message), onBack: () => readerHome(), onClick: () => readerHome() });
    throw e;
  } finally { readerChanged(fromPhone); }
  if (!fromPhone) await openWhenReady(target, returnTo);
}

// The choice page (2026-11-30): how to convert a PDF, for a waiting one ('Ask each time') and from a
// document's 'Convert…' row. A native text picker: the title (up to 2 rows), its state ('Waiting for a
// choice', 'Failed: ...', or 'Made with Text layer (local)'), 'Convert this PDF with:', a blank row,
// then one row per engine the bridge offers, local first: 'Marker · local, free', 'Text layer · local,
// free', 'Claude · cloud: Anthropic', 'Codex · cloud: OpenAI' (the engine of the current text left out).
// The cursor starts on the first local engine (coordinator, 2026-11-30: a stray click never sends a PDF
// to the cloud); with no local engine left, on a 'Cancel' row first. A click converts at once: the row
// says where the PDF goes, so Claude and Codex ask nothing more. Double-click goes `back`; a hold
// deletes, as in a document.
const CHOICE_TITLE_ROWS = 2, CHOICE_STATE_ROWS = 2;
// returnTo (2026-12-06): where a double-click from the converted document goes instead of the Reader list (the page the
// document was opened from, when it opened on this page).
function showConvertChoice(item: ReaderItem, back: () => unknown, returnTo?: () => void): Promise<void> {
  const engines = readerDocs.choices(item);
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  const state = item.status === 'waiting' ? (item.error ? `${tr('readerWaitingChoice')}: ${item.error}` : tr('readerWaitingChoice'))
    : item.status === 'failed' ? tr('readerFailed', item.error || tr('readerNotDone'))
      : isConvertEngine(item.engine) ? tr('readerMadeWith', pdfEngineLabel(item.engine)) : '';
  const lead = [...byteRows(readerTitle(item), 48, CHOICE_TITLE_ROWS), ...(state ? byteRows(state, 48, CHOICE_STATE_ROWS) : []), tr('readerChooseLead'), ''];
  const cancelRow = !engines.some(engine => !isCloudEngine(engine));
  const rows = [...(cancelRow ? [tr('cancel')] : []), ...engines.map(choiceLabel)];
  const at = lead.length;
  let converting = false;
  const screen: Screen = {
    kind: 'list', textPicker: true, title: ' ', items: [...lead, ...rows], headings: lead.map((_, i) => i),
    selected: at, paintedSelection: at,
    onPreviousPage: async () => {}, onNextPage: async () => {},
    onPick: i => {
      const row = i - lead.length - (cancelRow ? 1 : 0);
      if (cancelRow && i === lead.length) { goBack(); return; }
      const engine = engines[row];
      if (!engine || converting) return;
      converting = true;
      void convertDocument(item, engine, false, returnTo).catch(e => diag((e as Error).message)).finally(() => { converting = false; });
    },
    onBack: goBack,
    onHold: () => { void askDelete(item, () => show(screen)); },
    onDelete: () => askDelete(item, () => show(screen)),
  };
  return show(screen);
}

// The 'PDF conversion' setting on the glasses (2026-11-30): 'PDFs: Local' in the Reader list's menu
// opens this picker: 'PDF conversion', a blank row, then each setting the bridge offers (with ' ✓' on
// the current one, where the cursor starts). Local, text layer and Ask are saved at once; Claude and
// Codex first show what they send where (click uses it, double-click goes back). Saving returns to the
// Reader list with 'Saved' in row 0. It applies to PDFs added from now on.
function showPdfSetting(up?: Up): Promise<void> {
  const choices = readerDocs.pdfChoices();
  const lead = [tr('readerPdfSetting'), ''];
  // A saved Claude or Codex whose CLI is gone is listed by its name and ✓ alone: with '(not available
  // on the PC)' the row passes the picker's 48 bytes. New PDFs then wait with that reason, and choosing
  // it again answers 'engine not available'; the phone's list says it in full.
  const label = (setting: ReaderPdfSetting) => setting === readerDocs.pdfSetting ? `${pdfSettingLabel(setting)} ✓` : pdfSettingLabel(setting);
  const at = lead.length + Math.max(0, choices.indexOf(readerDocs.pdfSetting ?? 'local'));
  const back = () => { void Promise.resolve(up ? up() : readerHome()).catch(e => diag((e as Error).message)); };
  let saving = false;
  const save = async (setting: ReaderPdfSetting) => {
    try {
      await readerDocs.savePdfSetting(setting);
    } catch (e) {
      await show({ kind: 'text', title: tr('readerPdfSetting'), text: tr('error', (e as Error).message), onBack: () => readerHome(), onClick: () => readerHome() });
      return;
    }
    phone?.render();
    await readerHome();
    listToast(tr('readerPdfSaved'));
  };
  const screen: Screen = {
    kind: 'list', textPicker: true, title: ' ', items: [...lead, ...choices.map(label)], headings: lead.map((_, i) => i),
    selected: at, paintedSelection: at,
    onPreviousPage: async () => {}, onNextPage: async () => {},
    onPick: i => {
      const setting = choices[i - lead.length];
      if (!setting || saving) return;
      if (setting === 'claude' || setting === 'codex') {
        void confirmDocument(screen, pdfSettingLabel(setting), `${pdfSettingNote(setting)}\n\n${tr('readerPdfConfirmHint')}`, () => save(setting));
        return;
      }
      saving = true;
      void save(setting).catch(e => diag((e as Error).message)).finally(() => { saving = false; });
    },
    onBack: back,
  };
  return show(screen);
}
// The phone's Settings tab (2026-11-30): the same setting, saved on the bridge. The glasses' Reader list,
// when on screen, is built again (the firmware keeps a page's menu until the page is rebuilt, so an
// in-place refresh would keep the old 'PDFs: ...' row), on the same page and row.
async function setPdfSetting(setting: ReaderPdfSetting) {
  await readerDocs.savePdfSetting(setting);
  const s = current;
  if (s?.kind === 'list' && s.module === 'reader' && !modulePending) void readerHome(positions.reader.page, positions.reader.cursor);
}
// Fetch again or Save to Wayback (the caller has asked for Save to Wayback first). The list on the
// glasses then shows the document converting, with 'Fetching again…' or 'Saving to Wayback…' in
// row 0's count.
async function linkDocument(item: ReaderItem, action: LinkAction, fromPhone = false) {
  const title = tr(action === 'refetch' ? 'readerFetchAgain' : 'readerSaveWaybackConfirm');
  try {
    if (!readerDocs.linkActions(item).includes(action)) throw new Error(tr('readerNotDone'));
    const result = await (action === 'refetch' ? api.reader.refetch(item.id) : api.reader.archive(item.id));
    if (!result.ok) throw new Error(tr('readerNotDone'));
    item.status = 'converting';
  } catch (e) {
    if (!fromPhone) await show({ kind: 'text', title, text: tr('error', (e as Error).message), onBack: () => readerHome(), onClick: () => readerHome() });
    throw e;
  } finally { readerChanged(fromPhone); }
  if (!fromPhone) { await readerHome(); listToast(tr(action === 'refetch' ? 'readerFetching' : 'readerSavingWayback')); }
}
// The Yes/No screen before a delete (Eugene, 2026-11-30: 'followed by a confirm deletion yes/no
// screen'): the question, the document's title, for a PC folder file that it goes to the Recycle
// Bin, a blank row, then 'Yes, delete' and 'No' with the cursor on No. A swipe moves between the two
// (and stays at either end); click picks; double-click is No. No goes `back`.
async function askDelete(item: ReaderItem, back: () => unknown = () => readerHome()) {
  if (phone?.swipeDeleteHides('reader', item.id)) return;
  if (bridgeAway) return needsPcPage(tr('readerDelete'), back);
  const lead = [tr('readerDeleteQuestion'), ...byteRows(readerTitle(item), 48, 2),
    // A PC folder file: to the Recycle Bin with the last version made from it, else it stays (2026-11-30).
    ...(deleteFileNote(item) ? byteRows(deleteFileNote(item), 48, 2) : []), ''];
  const yes = lead.length, no = lead.length + 1;
  let deleting = false;
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  return show({
    kind: 'list', textPicker: true, title: ' ', items: [...lead, tr('readerDeleteYes'), tr('readerDeleteNo')], headings: lead.map((_, i) => i),
    selected: no, paintedSelection: no,
    onPreviousPage: async () => {}, onNextPage: async () => {},
    onPick: i => {
      if (i !== yes) { if (i === no) goBack(); return; }
      if (deleting || phone?.swipeDeleteHides('reader', item.id)) return;
      deleting = true;
      void deleteDocument(item).catch(e => diag((e as Error).message)).finally(() => { deleting = false; });
    },
    onBack: goBack,
  });
}
// The Reader list: the document under the cursor (row 0 is the module row, then the tab row when offered).
function askDeleteAt(items: readonly ReaderItem[], up?: Up) {
  const item = items[(positions.reader.cursor ?? 0) - 1 - readerLead()];
  return item ? askDelete(item, up ?? (() => readerHome())) : undefined;
}

const PHONE_ONLY_MENU_ID = 1133;
function togglePhoneOnly() {
  readerPhoneOnly = { ...readerPhoneOnly, [readerTab]: !readerPhoneOnly[readerTab] };
  void prefs.set(PHONE_ONLY_KEY, serializePhoneOnly(readerPhoneOnly)).catch(e => diag((e as Error).message));
  positions.reader.page = 0;
  void readerHome(0, 1);
}
// The long-press row of a tab ('Only on phone' / 'Show all'); only with a tab row, which shows the state.
const phoneOnlyMenu = (lead: number) => lead > 0 && offlineUsable()
  ? [{ id: PHONE_ONLY_MENU_ID, label: tr(readerPhoneOnly[readerTab] ? 'readerLocationPhone' : 'readerLocationAll'), run: () => togglePhoneOnly() }] : [];

function saveReaderTab(tab: ReaderTab) {
  preferredReaderTab = readerTab = tab;
  void prefs.set(READER_TAB_KEY, tab).catch(e => diag((e as Error).message));
}
function stepReaderTab(tabs: readonly ReaderTab[], tab: ReaderTab, step: 1 | -1) {
  const at = Math.max(0, tabs.indexOf(tab));
  return tabs[(at + step + tabs.length) % tabs.length];
}

function selectReaderTab(tab: ReaderTab) {
  saveReaderTab(tab);
  positions.reader.page = 0;
  return readerHome(0, 1);
}
function offlineFeedUnread(feed: OfflineFeed): number {
  return feed.headlines.filter(headline => {
    const copy = offlineStore?.info(headline.id);
    return copy && !copy.opened;
  }).length;
}

function offlineFeedColumns(feed: OfflineFeed): SessionColumns {
  const row = feedColumns({ ...feed, unread: offlineFeedUnread(feed) });
  // Keep the saved-headline total on the right for non-metered phone copies.
  if (newsTabOf(feed) === 'news' && !feed.teaserPaused) row.right = `[${feed.headlines.length}]`;
  return row;
}

function offlinePaperLabels(feed: OfflineFeed, full: string): PaperLabels {
  return newsTabOf(feed) === 'metered' ? phonePaperLabels(feed, full) : [full, full];
}

function offlineNewsCounts(feeds: readonly OfflineFeed[]): Pick<TabRowCounts, 'news' | 'metered'> {
  const counts = { news: 0, metered: 0 };
  for (const feed of feeds) counts[newsTabOf(feed)] += offlineFeedUnread(feed);
  return counts;
}

function onlineReaderCounts(saved: number): TabRowCounts {
  const feeds = readerNewsOverview?.feeds ?? [];
  const counts = { saved, news: 0, metered: 0, meteredAllowance: meteredTabAllowance(feeds) };
  for (const feed of feeds) counts[newsTabOf(feed)] += feed.unread ?? 0;
  // Older bridges can report a total without per-feed counts.
  if (feeds.every(feed => feed.unread === undefined)) counts.news = readerNewsOverview?.unread ?? 0;
  return counts;
}

function readerTabColumns(tabs: ReaderTab[], counts: TabRowCounts): ListColumns {
  const font = listText === 'native' ? 'native' : listText;
  // A filtered tab counts the unread documents that have a phone copy.
  const copies = offlineStore && !bridgeAway ? offlineStore.list() : [];
  const flags: Partial<PhoneOnly> = bridgeAway ? {} : readerPhoneOnly;
  if (flags.saved && offlineStore) counts.saved = copies.filter(i => !i.newsFeed && !i.opened).length;
  if (offlineStore && (flags.news || flags.metered)) {
    const offline = offlineNewsCounts(offlineStore.feeds());
    if (flags.news) counts.news = offline.news;
    if (flags.metered) counts.metered = offline.metered;
  }
  readerTabsShown = mirrorTabs(tabs, counts, flags, counts.meteredAllowance);
  const row = { marker: '', title: buildReaderTabRow(tabs, readerTab, counts, font, flags), right: '', preserveSuffix: false, readerTabs: tabs };
  wakeReaderRows.set(row, { tabs, selected: readerTab, counts, flags });
  return row;
}

// Delete on the bridge (glasses and phone): POST /api/reader/delete, or on a bridge before it the old
// Remove (hides). Then the list on the glasses (when on screen) and the phone card read again. A
// glasses delete ends on the Reader list without the document, the cursor on the row it was on (the
// next document moved into it), 'Deleted' in row 0's count; a failure shows its reason (a folder
// file the Recycle Bin did not take stays in the Reader).
async function deleteDocument(item: ReaderItem, fromPhone = false) {
  const connection = connectionRevision;
  try {
    const result = await (readerDocs.deletes ? api.reader.delete(item.id) : api.reader.remove(item.id));
    if (!result.ok) throw new Error(tr('readerNotDone'));
  } catch (e) {
    if (!fromPhone) await show({ kind: 'text', title: tr('readerDelete'), text: tr('error', (e as Error).message), onBack: () => readerHome(), onClick: () => readerHome() });
    throw e;
  } finally { if (connection === connectionRevision) readerChanged(fromPhone); }
  if (!fromPhone) { await readerHome(positions.reader.page, positions.reader.cursor); listToast(tr('readerDeleted')); }
}

async function removePhoneCopy(item: ReaderItem) {
  const revision = connectionRevision;
  if (await setKept(item, false) !== 'removed') throw new Error(tr('offlineNotOnPhone'));
  if (revision !== connectionRevision) return;
  if (readerMirror) {
    const rows = readerMirror.rows.filter(row => row.item?.id !== item.id);
    if (rows.length !== readerMirror.rows.length) {
      readerMirror = { ...readerMirror, rows, count: '' };
      phone?.setReaderMirror(readerMirror);
    }
  }
  readerChanged(true);
}

// PDFs from Chat and Email to the Reader (Eugene, 2026-11-30: 'if I have a pdf from WhatsApp, can
// that be shared to the even hud desk some how?'). 'Open PDF in Reader' in a Chat or Email reader's
// long-press menu (a click there still opens a picture or transcribes voice notes): one PDF on the
// page opens at once; several (on the page, or in the conversation when the page has none) get a
// small picker (the newest nine). The bridge downloads the attachment and adds it to the Reader; the
// glasses switch to the Reader and open it once converted, showing 'Converting…' meanwhile. The same
// attachment again opens its existing document.
const OPEN_PDF_MENU_ID = 1118;
const READER_WAIT_MS = 2000;
function openPdfFrom(screen: TextScreen, up?: Up) {
  const choices = pageOrAll(screen, screen.reader?.pdfs?.() ?? []);
  if (!choices.length) return;
  const back = up ?? (() => show(screen));
  const add = (pdf: ReaderPdf) => addToReader(tr('readerOpenPdf'), pdf.name, pdf.open, back, backToPage(screen));
  if (choices.length === 1) return add(choices[0]);
  return showAddPicker(tr('readerPdfChoose'), choices.map(pdf => pdf.name), i => add(choices[i]), back);
}

// Links from a Chat page to the Reader (2026-12-06; Eugene on G2, a forwarded article in a WhatsApp group: "when
// someone sends an article link like this to my WhatsApp can I have a option in the context menu or maybe just one
// click to send over to the article fetching?"). As a PDF: 'Open link in Reader' in the long-press menu takes the link
// on the page at once, or the small picker ('Which link?', the newest nine, each row the host and then as much of the
// path as fits) for several on the page, or for the conversation's when the page has none. A click on the page (pageOnly)
// takes only the page's links, and only after its photo and its voice notes (openChat). POST /api/reader/add adds it
// (https only; the same link again answers its existing document, fetching a failed or removed one again; a listed
// site's link goes through the PC's Chrome); then 'Converting…' until it is ready, then the document. Double-click from
// it returns to the chat page (backToPage). Returns undefined when there is nothing to open.
const OPEN_LINK_MENU_ID = 1124;
function openLinkFrom(screen: TextScreen, up?: Up, pageOnly = false) {
  const choices = pageOrAll(screen, screen.reader?.links?.() ?? [], pageOnly);
  if (!choices.length) return;
  const back = up ?? (() => show(screen));
  // The adding page wraps its text, so it shows more of the address than a picker row.
  const add = (link: ReaderLink) => addToReader(tr('readerOpenLink'), clipBytes(link.label, 192), () => api.reader.add({ url: link.url }),
    back, backToPage(screen));
  if (choices.length === 1) return add(choices[0]);
  // A picker row is cut at 48 bytes (compatibilityText), the host first: 'nytimes.com/2026/12/05/opinion/…'.
  return showAddPicker(tr('readerLinkChoose'), choices.map(link => link.label), i => add(choices[i]), back);
}

// The PDFs or links whose line is on the page on screen; with none there (and unless pageOnly), the conversation's. The
// newest nine: the picker's rows under its heading.
function pageOrAll<T extends { line: number }>(screen: TextScreen, all: readonly T[], pageOnly = false): T[] {
  const page = readerLayout(screen)[screen.offset ?? 0];
  const here = page ? all.filter(item => item.line >= page.firstLine && item.line <= page.lastLine) : [];
  return (here.length || pageOnly ? here : all).slice(-9);
}

// The small picker for several PDFs or links: the heading, then one row each, the cursor on the first; double-click goes
// `back` (to the chat or mail page, or to the Ctrl+, menu that opened it).
function showAddPicker(heading: string, labels: string[], pick: (i: number) => Promise<void>, back: () => unknown) {
  return show({
    kind: 'list', textPicker: true, title: ' ', items: [heading, ...labels], headings: [0],
    selected: 1, paintedSelection: 1, onPreviousPage: async () => {}, onNextPage: async () => {},
    onPick: i => { if (i >= 1 && i <= labels.length) void pick(i - 1).catch(e => diag((e as Error).message)); },
    onBack: () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); },
  });
}

// Back from a document added from a Chat or Email page (2026-12-06, for links and PDFs alike): that page again, on the
// page it was on, in the module it was in (the add switched to the Reader) and with its reply target. The document stays
// in the Reader list.
function backToPage(screen: TextScreen) {
  const module = activeModule;
  const reply = replyTarget;
  return () => {
    if (activeModule !== module || modulePending) {
      selectModule(module);
      modulePending = false;
    }
    setReplyTarget(reply);
    void show(screen).catch(e => diag((e as Error).message));
  };
}

// 'Adding it to the Reader…' while the bridge downloads the attachment or takes the link; then the document (`home`: where
// a double-click from it goes), or the reason it could not be added (the bridge's: 'https links only', 'not a URL', ...;
// double-click goes `back` to the chat or mail).
async function addToReader(title: string, name: string, add: () => Promise<{ ok: boolean; id: string }>, back: () => unknown,
  home: () => void) {
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  const adding: Screen = { kind: 'text', title, text: `${name}\n\n${tr('readerAddingPdf')}`, onBack: goBack, onClick: () => {} };
  await show(adding);
  try {
    const added = await add();
    if (!added.ok || !added.id) throw new Error(tr('readerNotDone'));
    readerChanged(false);
    if (current === adding) await openWhenReady(added.id, home);
  } catch (e) {
    if (current === adding) await show({ kind: 'text', title, text: tr('error', (e as Error).message), onBack: goBack, onClick: goBack });
  }
}
// The Reader module, then the document once it has converted: 'Converting…' (and its title) while it
// converts, read again every 2 s; double-click goes to the Reader list (it keeps converting there), or
// `returnTo` (2026-12-06: the Chat or Email page a PDF or link was added from), from here and from the document.
async function openWhenReady(id: string, returnTo?: () => void) {
  if (activeModule !== 'reader' || modulePending) {
    selectModule('reader');
    modulePending = false;
  }
  let waiting: Screen | null = null;
  for (;;) {
    const { item } = await api.reader.item(id);
    if (waiting && current !== waiting) return;
    // Opened with returnTo, the document still goes in the Recent places (it is not nested in a list).
    if (item.status !== 'converting') { await openDocument(item, returnTo, true); return; }
    const text = convertingText(item.convertingWith, item.processing);
    if (!waiting || waiting.kind === 'text' && waiting.text !== text) {
      waiting = { kind: 'text', title: readerTitle(item), text, onBack: () => { if (returnTo) returnTo(); else void readerHome(); }, onClick: () => {} };
      await show(waiting);
    }
    await new Promise(resolve => setTimeout(resolve, READER_WAIT_MS));
    if (current !== waiting) return;
  }
}

// ---- News feeds (2026-12-07; app/src/reader-news.ts, bridge/reader-news.mjs) ----
const feedViewFields = ['feedSort', 'feedFilter'] as const;
const headlineViewFields = ['headlineSort', 'headlineFilter'] as const;
const inlineNewsViewFields = [...feedViewFields, ...headlineViewFields] as const;

function keepNewsRow(mounted: SessionMenuScreen | undefined, rowKeys: (string | undefined)[]) {
  const key = mounted?.rowKeys?.[(mounted.selected ?? 0) - 1];
  const kept = key === undefined ? -1 : rowKeys.indexOf(key);
  return { rowKeys, ...(kept >= 0 && { keepRow: kept + 1 }) };
}

function readerNewsControls(fields: readonly NewsViewField[], redraw: () => Promise<void>): ReaderNewsControls {
  return { fields, preferences: newsViewPrefs, apply: async changes => {
    const next = parseNewsView({ ...newsViewPrefs, ...changes });
    const filterChanged = next.feedFilter !== newsViewPrefs.feedFilter;
    newsViewPrefs = next;
    // The access choices link the two existing tabs. Other filters stay on the current tab.
    if (filterChanged) {
      const target = next.feedFilter === 'metered' ? 'metered' : next.feedFilter === 'subscription' || next.feedFilter === 'free' ? 'news' : null;
      if (target && readerTabsNow().includes(target)) saveReaderTab(target);
    }
    void prefs.set(NEWS_VIEW_KEY, JSON.stringify(next)).catch(e => diag((e as Error).message));
    await redraw();
  } };
}

function newsViewMenu(controls: ReaderNewsControls) {
  return { id: 1149, label: tr('newsSortFilter'), run: (up?: Up) => {
    const origin = current;
    if (!origin) return;
    const heading = moduleButton(tr('newsSortFilter'));
    const groups = () => showTextPicker(origin, controls.fields.map(field => tr(NEWS_VIEW_FIELDS[field])), 0, index => {
      const field = controls.fields[index];
      const options = Object.entries(NEWS_VIEW_OPTIONS[field]);
      const selected = options.findIndex(([option]) => option === newsViewPrefs[field]);
      return showTextPicker(origin, options.map(([, label]) => tr(label)), selected,
        pick => controls.apply({ [field]: options[pick][0] }), groups, moduleButton(tr(NEWS_VIEW_FIELDS[field])));
    }, up, heading);
    return groups();
  } };
}

async function readNewsHeadlines(feed: string, page: number, size: number): Promise<NewsList> {
  const view = headlineView(newsViewPrefs);
  if (view.sort === 'source' && view.filter === 'all') return api.reader.newsList(feed, page, size);
  const result = await api.reader.newsList(feed, page, size, view);
  if (result.viewApplied) return result;
  // Bridges before the view options ignore the new query fields. Their feed listing has at most 100 rows.
  const bulkSize = 40;
  const first = await api.reader.newsList(feed, 0, bulkSize);
  const rest = await Promise.all(Array.from({ length: Math.max(0, Math.min(2, Math.ceil(first.total / bulkSize) - 1)) },
    (_, i) => api.reader.newsList(feed, i + 1, bulkSize)));
  const unique = new Map([...first.items, ...rest.flatMap(part => part.items)].map(item => [item.key, item]));
  const shown = visibleHeadlines([...unique.values()], view);
  return { ...first, items: shown.slice(page * size, (page + 1) * size), total: shown.length, hasMore: (page + 1) * size < shown.length };
}

function savedNewsHeadlines(feed: OfflineFeed, store: OfflineStore | null | undefined): NewsHeadline[] {
  const copies = feed.headlines.filter(item => store?.has(item.id)).map(item => phoneNewsHeadline(feed.id, item, store));
  const view = headlineView(newsViewPrefs);
  return visibleHeadlines(copies, { ...view, sort: view.sort === 'source' ? 'newest' : view.sort });
}

function visibleOfflineFeeds(feeds: readonly OfflineFeed[]): OfflineFeed[] {
  return visibleFeeds(feeds.map(feed => ({ ...feed, unread: offlineFeedUnread(feed),
    ready: feed.headlines.filter(item => offlineStore?.has(item.id)).length })), newsViewPrefs);
}

const noHeadlinesLabel = (empty: 'newsEmpty' | 'offlineNewsEmpty') =>
  tr(newsViewPrefs.headlineFilter === 'all' ? empty : 'newsNoMatches');

// Eugene: full-length articles from his subscriptions, preloaded, in a list he can scroll and select; an Even Widget cannot.
// The Reader list's 'News' row (after 'Browse PC folders') opens the headline list of the feed, or a list of feeds when there
// are several. A headline's row: the title, and on the right the age or its state (Fetching, Failed, Preview, Subscriber).
// A click opens the article in the normal Reader document view (the bridge fetches it now when it is not there: the waiting
// page shows the progress; a fetch that ends with no text shows its reason, and a click then reads the feed's short
// description as a document marked 'Preview'). A double-click from the document returns to the headline list on the same row;
// from the list, to the list of feeds (or the Reader list). The list is read again every 5 s while an article is being fetched.
type NewsView = { back: () => unknown; multi: boolean; feeds: NewsFeed[]; feedPage: number; feedCursor: number; feed?: OfflineFeedDetails; tab: NewsTab;
  page: number; cursor: number; opening?: boolean };
const newsFeedDetails = ({ id, name, access, allowance, meter, teaserPaused }: OfflineFeedDetails): OfflineFeedDetails =>
  ({ id, name, access, allowance, meter, teaserPaused });
let newsBrowsing: NewsView | null = null;
const NEWS_POLL_MS = 5000;
const newsPageSize = () => listRows() - 1;

function leaveNews(state: NewsView) {
  if (newsBrowsing === state) newsBrowsing = null;
  void Promise.resolve(state.back()).catch(e => diag((e as Error).message));
}
function newsNotice(text: string, back: () => unknown) {
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  return show({ kind: 'text', title: tr('newsHead'), text, onBack: goBack, onClick: goBack });
}

async function refetchNewsOnGlasses(feed: string, headline: NewsHeadline, back: () => unknown) {
  const owner = current;
  try {
    await requestNewsRefetch(feed, headline);
    if (current === owner) await back();
  } catch (error) {
    if (current === owner) await newsNotice(tr('error', (error as Error).message), back);
  }
}

function newsRefetchMenu(feed: string, selected: () => NewsHeadline | undefined, back: () => unknown) {
  return [{ id: LINK_MENU_ID.refetch, label: tr('readerFetchAgain'), run: () => {
    const headline = selected();
    if (headline && headline.state !== 'fetching') return refetchNewsOnGlasses(feed, headline, back);
  } }];
}

const newsHeadlineId = (feed: string, key: string) => `news:${feed}:${key}`;
const newsFetches = new Map<string, number>();

function refreshVisibleNews() {
  const screen = current;
  if (activeModule !== 'reader' || screen?.kind !== 'list') return;
  if (screen.module === 'reader' && isNewsTab(readerTab) && !modulePending) return readerHome(positions.reader.page, undefined, screen);
  if (screen.pickHead && readerMirror && isNewsTab(readerMirror.tab)) return screen.listRedraw?.();
}

function changeNewsMirror(id: string, columns?: SessionColumns) {
  const snapshot = readerMirror;
  if (!snapshot?.rows.some(row => row.headline?.id === id)) return;
  const rows = snapshot.rows.flatMap(row => row.headline?.id !== id ? [row] : columns
    ? [{ ...row, ...columns, busy: columns.busy === true }] : []);
  readerMirror = { ...snapshot, rows };
  phone?.setReaderMirror(readerMirror);
}

function reflectRedditHeadline(feed: string, headline: NewsHeadline) {
  changeNewsMirror(newsHeadlineId(feed, headline.key), markRow(headlineColumns(headline), onPhoneCopy(headline.id)));
}

async function requestNewsRefetch(feed: string, headline: NewsHeadline) {
  const id = newsHeadlineId(feed, headline.key);
  const revision = connectionRevision;
  if (newsFetches.get(id) === revision) return;
  newsFetches.set(id, revision);
  const setState = (state: NewsHeadline['state'], opened = headline.opened) =>
    changeNewsMirror(id, markRow(headlineColumns({ ...headline, state, opened }, Date.now()), onPhoneCopy(headline.id)));
  const finish = (state: NewsHeadline['state'], opened = headline.opened) => {
    if (newsFetches.get(id) === revision) newsFetches.delete(id);
    if (revision === connectionRevision) setState(state, opened);
  };
  setState('fetching');
  let result: Awaited<ReturnType<typeof api.reader.newsRefetch>>;
  try { result = await api.reader.newsRefetch(feed, headline.key, headline.reddit ? redditLabels() : undefined); }
  catch (error) { finish(headline.state); throw error; }
  if (revision === connectionRevision) moduleCache.delete('reader');
  if (revision !== connectionRevision || result.state !== 'fetching') { finish(result.state); return; }

  // The phone card can remain visible while the glasses leave the list. Follow this one document
  // and stop when it settles or the app changes connections.
  void (async () => {
    while (revision === connectionRevision) {
      await new Promise(resolve => setTimeout(resolve, NEWS_POLL_MS));
      if (revision !== connectionRevision) break;
      const item = await api.reader.item(result.id).then(answer => answer.item, () => null);
      if (item?.status === 'converting') continue;
      finish(!item ? 'failed' : item.status === 'failed' ? item.partial ? 'partial' : 'failed' : 'ready', item?.opened);
      if (revision === connectionRevision && readerMirror?.rows.some(row => row.headline?.id === id)) await refreshVisibleNews();
      return;
    }
    finish(headline.state);
  })().catch(error => diag((error as Error).message));
}

function mirrorNewsHeadlines(feed: string, headlines: readonly NewsHeadline[], redraw: () => unknown): MirrorHeadline[] {
  return headlines.map(headline => {
    const id = newsHeadlineId(feed, headline.key);
    const dismiss = async () => {
      const revision = connectionRevision;
      await api.reader.newsDismiss(feed, headline.key);
      if (revision !== connectionRevision) return;
      changeNewsMirror(id);
      await offlineStore?.dismissHeadline(feed, headline.key).catch(error => diag((error as Error).message));
      if (revision !== connectionRevision) return;
      moduleCache.delete('reader');
      await redraw();
    };
    const refetch = async () => {
      const owner = current;
      await requestNewsRefetch(feed, headline);
      if (current !== owner) return;
      await redraw();
    };
    return { id, dismiss, refetch };
  });
}

function phoneNewsHeadline(feed: string, headline: { key: string; title: string; id: string; publishedAt?: number }, store?: OfflineStore | null): NewsHeadline {
  const busy = newsFetches.get(newsHeadlineId(feed, headline.key)) === connectionRevision;
  return { ...headline, state: busy ? 'fetching' : 'ready', opened: !!store?.info(headline.id)?.opened };
}

async function openNews(back: () => unknown, tab: NewsTab = 'news') {
  let feeds: NewsFeed[];
  try { feeds = (await api.reader.news()).feeds.filter(feed => newsTabOf(feed) === tab); }
  catch (e) {
    // No bridge: the feeds and articles saved on the phone (2026-12-07).
    if (isUnreachable(e) && await offlineHasNews()) { markReaderBridgeAway(e); return openNewsOffline(back, tab); }
    return newsNotice(tr('error', (e as Error).message), back);
  }
  if (!feeds.length) return newsNotice(tr('newsUnavailable'), back);
  const state: NewsView = { back, multi: feeds.length > 1, feeds, feedPage: 0, feedCursor: 1, page: 0, cursor: 1, tab };
  newsBrowsing = state;
  if (feeds.length === 1) {
    state.feed = newsFeedDetails(feeds[0]);
    return showNewsList(state);
  }
  return showNewsFeeds(state);
}

// Several feeds: one row each, newsPageSize() rows a page (2026-12-07: ten feeds overflowed the
// screen with a scroll bar; Eugene: "it's okay if you have a second page"). Row 0 is never the cursor.
async function showNewsFeeds(state: NewsView) {
  const owner = current;
  try { state.feeds = (await api.reader.news()).feeds.filter(feed => newsTabOf(feed) === state.tab); } catch { /* the last list stays */ }
  if (newsBrowsing !== state || current !== owner) return;
  const size = newsPageSize();
  const pages = Math.max(1, Math.ceil(state.feeds.length / size));
  state.feedPage = Math.max(0, Math.min(state.feedPage, pages - 1));
  const first = state.feedPage * size;
  const shown = state.feeds.slice(first, first + size);
  const head = moduleButton(tr('newsFeedsHead'));
  const columns: SessionColumns[] = shown.map(feedColumns);
  const items = [head, ...columns.map(compactRow)];
  // The cursor is kept on the same feed when coming back from a headline list (a row of this page), never row 0.
  const cursor = Math.max(1, Math.min(state.feedCursor, items.length - 1));
  state.feedCursor = cursor;
  state.feed = undefined;
  const stay = async () => {};
  const hasMore = first + size < state.feeds.length;
  await show(withListMenu({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: [0], selected: cursor, paintedSelection: cursor,
    count: rangeLabel(first, shown.length, state.feeds.length), onBack: () => leaveNews(state),
    pageJump: listPageJump(state.feedPage, size, state.feeds.length, target => {
      state.feedPage = target; state.feedCursor = 1; return showNewsFeeds(state);
    }),
    onPreviousPage: state.feedPage > 0 ? () => { state.feedPage--; state.feedCursor = size; return showNewsFeeds(state); } : stay,
    onNextPage: hasMore ? () => { state.feedPage++; state.feedCursor = 1; return showNewsFeeds(state); } : undefined,
    onPick: i => {
      const feed = shown[i - 1];
      if (!feed) return;
      state.feedCursor = i;
      state.feed = newsFeedDetails(feed);
      state.page = 0;
      state.cursor = 1;
      void showNewsList(state);
    } }, row => { const at = repage(state.feedPage, row, size, newsPageSize()); state.feedPage = at.page; state.feedCursor = at.row; return showNewsFeeds(state); }));
}

async function showNewsList(state: NewsView, keepKey?: string): Promise<void> {
  const owner = current;
  const view = newsViewPrefs;
  const feed = state.feed;
  if (!feed) return showNewsFeeds(state);
  const size = newsPageSize();
  // Open the phone copy before the long-press row and |P marks (online). The filter uses the same store.
  if (!bridgeAway) {
    await openOffline();
    if (newsBrowsing !== state || current !== owner || view !== newsViewPrefs) return;
    if (phoneFilterOn(state.tab)) return showNewsListOnPhone(state, feed);
  }
  let result: NewsList;
  try { result = await readNewsHeadlines(feed.id, state.page, size); }
  catch (e) {
    if (newsBrowsing === state && current === owner && view === newsViewPrefs) await newsNotice(tr('error', (e as Error).message), () => leaveNews(state));
    return;
  }
  if (newsBrowsing !== state || current !== owner || view !== newsViewPrefs) return;
  // A page emptied since (items left the feed): the page before it.
  if (state.page > 0 && !result.items.length) {
    state.page--;
    state.cursor = -1;
    return showNewsList(state);
  }
  const now = Date.now();
  // Metered feeds put the budget in row 0 ('Paper · 2 of 5 used'); others keep the paper name.
  state.feed = newsFeedDetails({ ...feed, ...result.feed });
  const head = newsListHead(state.feed);
  const columns: SessionColumns[] = result.items.length ? result.items.map(item => markRow(headlineColumns(item, now), onPhoneCopy(item.id)))
    : [{ marker: '', title: result.error ? tr('error', result.error) : noHeadlinesLabel('newsEmpty'), right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const kept = keepKey ? result.items.findIndex(item => item.key === keepKey) : -1;
  const cursor = kept >= 0 ? kept + 1
    : !result.items.length ? -1 : state.cursor < 0 ? items.length - 1 : Math.max(1, Math.min(state.cursor, items.length - 1));
  state.cursor = cursor;
  const stay = async () => {};
  const screen: Screen = { kind: 'list', title: ' ', pickHead: head, items, columns, headings: result.items.length ? [0] : [0, 1],
    selected: cursor, paintedSelection: cursor, count: rangeLabel(state.page * size, result.items.length, result.total),
    pageJump: listPageJump(state.page, size, result.total, target => {
      state.page = target; state.cursor = 1; return showNewsList(state);
    }),
    onPreviousPage: state.page > 0 ? () => { state.page--; state.cursor = -1; return showNewsList(state); } : stay,
    onNextPage: result.hasMore ? () => { state.page++; state.cursor = 1; return showNewsList(state); } : result.items.length ? undefined : stay,
    // Multi: back to the Reader list's News tab (feeds are shown there), not a separate feed list screen.
    onBack: () => leaveNews(state),
    onPick: i => {
      const headline = result.items[i - 1];
      if (!headline) return;
      state.cursor = i;
      void openNewsItem(state, headline);
    } };
  const refreshHeadlines = () => { state.cursor = screen.selected ?? 1; return showNewsList(state); };
  const controls = readerNewsControls(headlineViewFields, () => { state.page = 0; state.cursor = 1; return showNewsList(state); });
  screen.menuActions = newsPhoneMenu(state);
  withListMenu(screen, row => { const at = repage(state.page, row, size, newsPageSize()); state.page = at.page; state.cursor = at.row; return showNewsList(state); });
  screen.menuActions?.push(...newsRefetchMenu(feed.id, () => result.items[(screen.selected ?? 0) - 1], refreshHeadlines), newsViewMenu(controls));
  publishReaderMirror(state.tab, result.feed.name || feed.name, mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: result.items.length,
    headlines: mirrorNewsHeadlines(feed.id, result.items, () => current === screen ? refreshHeadlines() : undefined),
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '', true, controls);
  await show(screen);
  // Articles being fetched change state on the bridge: read again in place while this list is on screen.
  if (result.items.some(item => item.state === 'fetching')) {
    setTimeout(() => {
      if (current !== screen || newsBrowsing !== state || screen.paging) return;
      state.cursor = screen.selected ?? 1;
      void showNewsList(state, result.items[state.cursor - 1]?.key);
    }, NEWS_POLL_MS);
  }
}

// The long-press row of a paper's headline list: the Feed tab's 'Only on phone' state, switched here too (online with an offline store).
const newsPhoneMenu = (state: NewsView) => !bridgeAway && offlineUsable()
  ? [{ id: PHONE_ONLY_MENU_ID, label: tr(readerPhoneOnly[state.tab] ? 'readerLocationPhone' : 'readerLocationAll'), run: () => {
      readerPhoneOnly = { ...readerPhoneOnly, [state.tab]: !readerPhoneOnly[state.tab] };
      void prefs.set(PHONE_ONLY_KEY, serializePhoneOnly(readerPhoneOnly)).catch(e => diag((e as Error).message));
      state.page = 0;
      state.cursor = 1;
      void showNewsList(state);
    } }] : [];

// A paper's headline list under 'Only on phone': the headlines whose article has a phone copy (newest first), paged and
// counted here. The head shows '|P'; a click opens the copy; a double-click from it returns to this list.
async function showNewsListOnPhone(state: NewsView, feed: OfflineFeedDetails): Promise<void> {
  const owner = current;
  const store = offlineStore;
  const stored = store?.feeds().find(entry => entry.id === feed.id);
  const headlines = stored ? savedNewsHeadlines(stored, store) : [];
  const controls = readerNewsControls(headlineViewFields, () => { state.page = 0; state.cursor = 1; return showNewsList(state); });
  const size = newsPageSize();
  state.page = Math.max(0, Math.min(state.page, Math.max(1, Math.ceil(headlines.length / size)) - 1));
  const first = state.page * size;
  const shown = headlines.slice(first, first + size);
  const now = Date.now();
  // The paper's own head (budget included) is not known here; the name is, and the mark must fit beside it.
  const head = markHead(newsListHead(feed), true);
  const columns: SessionColumns[] = shown.length
    ? shown.map(h => markRow(headlineColumns(h, now), true))
    : [{ marker: '', title: noHeadlinesLabel('offlineNewsEmpty'), right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const cursor = !shown.length ? -1 : state.cursor < 0 ? items.length - 1 : Math.max(1, Math.min(state.cursor, items.length - 1));
  state.cursor = cursor;
  const stay = async () => {};
  const backToList = () => { newsBrowsing = state; void showNewsList(state); };
  const screen: Screen = { kind: 'list', title: ' ', pickHead: head, items, columns, headings: shown.length ? [0] : [0, 1],
    selected: cursor, paintedSelection: cursor, count: rangeLabel(first, shown.length, headlines.length),
    pageJump: listPageJump(state.page, size, headlines.length, target => {
      state.page = target; state.cursor = 1; return showNewsListOnPhone(state, feed);
    }),
    onPreviousPage: state.page > 0 ? () => { state.page--; state.cursor = -1; return showNewsList(state); } : stay,
    onNextPage: first + size < headlines.length ? () => { state.page++; state.cursor = 1; return showNewsList(state); } : shown.length ? undefined : stay,
    onBack: () => leaveNews(state),
    onPick: i => {
      const headline = shown[i - 1];
      const info = headline?.id && store?.info(headline.id);
      if (!info) return;
      state.cursor = i;
      void openDocument(infoToItem(info), backToList, false, () => refetchNewsOnGlasses(feed.id, headline, backToList));
    },
    menuActions: [...newsPhoneMenu(state), newsViewMenu(controls)] };
  const refresh = () => { state.cursor = screen.selected ?? 1; return showNewsList(state); };
  screen.menuActions?.push(...newsRefetchMenu(feed.id, () => shown[(screen.selected ?? 0) - 1], refresh));
  withListMenu(screen, row => { const at = repage(state.page, row, size, newsPageSize()); state.page = at.page; state.cursor = at.row; return showNewsList(state); });
  if (newsBrowsing !== state || current !== owner) return;
  publishReaderMirror(state.tab, feed.name, mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: shown.length,
    headlines: mirrorNewsHeadlines(feed.id, shown, () => current === screen ? refresh() : undefined),
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '', true, controls);
  await show(screen);
}

// A headline: its article in the Reader's document view, fetched now when it is not there.
async function openNewsItem(state: NewsView, headline: NewsHeadline) {
  const feed = state.feed;
  if (!feed || state.opening) return;
  const owner = current;
  // Multi: back to the headline list screen. One feed: headlines live on the Reader News tab (state.back).
  const backToList = () => {
    if (state.multi) { newsBrowsing = state; void showNewsList(state); }
    else leaveNews(state);
  };
  const refetch = () => refetchNewsOnGlasses(feed.id, headline, backToList);
  // A feed with no readable article (2026-12-07): the row is its summary, opened as the Preview document, no page load.
  if (headline.state === 'summary') {
    state.opening = true;
    try {
      const { id } = await api.reader.newsPreview(feed.id, headline.key, tr('newsPreviewLabel'));
      const { item } = await api.reader.item(id);
      if (newsBrowsing !== state || current !== owner) return;
      await openDocument(item, backToList, false, refetch);
    } catch (e) {
      if (newsBrowsing === state && current === owner) await newsNotice(tr('error', (e as Error).message), backToList);
    } finally { state.opening = false; }
    return;
  }
  state.opening = true;
  let id: string;
  try {
    const result = await api.reader.newsOpen(feed.id, headline.key, headline.reddit ? redditLabels() : undefined);
    id = result.id;
    const { key, title, publishedAt, reddit } = headline;
    newsOrigin.set(id, { feed: { ...feed }, headline: { key, title, publishedAt, reddit } });
    if (reddit && result.state === 'fetching') reflectRedditHeadline(feed.id, { ...headline, state: result.state, id });
  }
  catch (e) {
    if (newsBrowsing === state && current === owner) await newsNotice(tr('error', (e as Error).message), backToList);
    return;
  } finally { state.opening = false; }
  if (newsBrowsing !== state || current !== owner) return;
  await openWhenOpened(id, backToList, undefined, item => {
    if (headline.reddit) reflectRedditHeadline(feed.id, { ...headline, state: 'failed', id });
    return showNewsFailed(state, headline, item.error ?? '', backToList);
  }, refetch);
}

// The fetch ended with no text: its reason, and a click reads the feed's description as a short document marked 'Preview'.
async function showNewsFailed(state: NewsView, headline: NewsHeadline, reason: string, back: () => void) {
  const feed = state.feed;
  if (!feed) return;
  const preview = async () => {
    try {
      const { id } = await api.reader.newsPreview(feed.id, headline.key, tr('newsPreviewLabel'));
      const { item } = await api.reader.item(id);
      await openDocument(item, back, false, () => refetchNewsOnGlasses(feed.id, headline, back));
    } catch (e) { await newsNotice(tr('error', (e as Error).message), back); }
  };
  await show({ kind: 'text', title: headline.title, text: tr('newsFailedPage', reason || tr('readerFailedShort')), onBack: back,
    menuActions: newsRefetchMenu(feed.id, () => ({ ...headline, state: 'failed' }), back), onClick: () => { void preview(); } });
}

// ---- Library folders (2026-12-05; app/src/reader-browse.ts, bridge/reader-library.mjs) ----
// Eugene: "instead of loading all these documents you can just navigate around this directory before selecting the PDF
// or document you want to read." From the Reader list's PC tab (2026-12-07; was the 'Browse PC folders' lead row):
// - the library page: row 1 'Recently opened', then each library folder (its sync client on the right);
// - a folder page: row 1 the sort ('Sort: Name' / 'Sort: Modified'; a click switches it), then its folders and its
//   PDF, text and Markdown files, in list pages as the modules'; row 0's title is the folder's place, shortened from
//   the left ('[…/Fiction/Sea stories]');
// - the Recent page: the library documents, last opened first.
// A click on a folder opens it; on a file, opens it as a document (POST /api/reader/open): at once when its text is
// there within a few seconds, else a waiting page ('Downloading from OneDrive…', 'Converting…') that opens it when it
// is. A double-click goes up a folder (to the row it came from), from a library folder's top to the library page,
// from there back to the Reader list; from a document, back to its folder page. The last folder of each library folder
// and the sort are kept on the phone (BROWSE_LAST_KEY, BROWSE_SORT_KEY): a library folder opens where it was left.
type BrowseState = { back: () => unknown; rootPage: number; rootCursor: number; root?: { id: string; label: string }; path: string;
  page: number; cursor: number; places: Map<string, { page: number; cursor: number }>; sort: LibrarySort;
  recentPage: number; recentCursor: number; opening?: boolean };
let browsing: BrowseState | null = null;
let browseLast: Record<string, string> = {};
// Rows under row 0 and the first row: the library and folder pages keep row 1 for Recent or the sort.
const browsePageSize = () => listRows() - 2;
const recentPageSize = () => listRows() - 1;

async function openBrowse(back: () => unknown) {
  const [last, sort] = await Promise.all([prefs.get(BROWSE_LAST_KEY), prefs.get(BROWSE_SORT_KEY)].map(value => Promise.resolve(value).catch(() => null)));
  browseLast = parseLastFolders(last);
  const state: BrowseState = { back, rootPage: 0, rootCursor: 1, path: '', page: 0, cursor: 2, places: new Map(), sort: parseSort(sort),
    recentPage: 0, recentCursor: 1 };
  browsing = state;
  return showLibraryRoots(state);
}
function leaveBrowse(state: BrowseState) {
  if (browsing === state) browsing = null;
  void Promise.resolve(state.back()).catch(e => diag((e as Error).message));
}
// A short page with the reason; click or double-click goes back.
function browseNotice(text: string, back: () => unknown) {
  const goBack = () => { void Promise.resolve(back()).catch(e => diag((e as Error).message)); };
  return show({ kind: 'text', title: tr('readerBrowseHead'), text, onBack: goBack, onClick: goBack });
}
// Row 0 of a folder page: '[Library/Books/Fiction]' shortened from the left until it leaves room for the page range.
function browseHead(place: string, count: string) {
  const font = listText === 'native' ? null : listText;
  const fits = font ? (text: string) => fineCells(`[${text}]`, font) + fineCells(count, font) + 4 <= fineLayout(font).columns
    : (text: string) => glassWidth(`[${text}]`) + glassWidth(count) + 24 <= 576 - MENU_HEAD.xPosition;
  return `[${shortenLeft(place, fits)}]`;
}
function rememberFolder(rootId: string, path: string) {
  if ((browseLast[rootId] ?? '') === path) return;
  browseLast = { ...browseLast, [rootId]: path };
  const store = prefs;
  void Promise.resolve(store.set(BROWSE_LAST_KEY, JSON.stringify(browseLast))).catch(e => diag((e as Error).message));
}

async function showLibraryRoots(state: BrowseState, page?: number, selected = state.rootCursor) {
  const owner = current;
  let roots: LibraryRoot[];
  try { roots = (await api.reader.library(false)).roots; }
  catch (e) {
    if (browsing === state && current === owner) await browseNotice(tr('error', (e as Error).message), () => leaveBrowse(state));
    return;
  }
  if (browsing !== state || current !== owner) return;
  const size = browsePageSize();
  // The PC tab pages Recent once. This picker repeats it on every page, so locate the folder by ID.
  const rootIndex = page === undefined && state.root ? roots.findIndex(root => root.id === state.root?.id) : -1;
  if (rootIndex >= 0) {
    page = Math.floor(rootIndex / size);
    selected = 2 + rootIndex % size;
  }
  page = Math.max(0, Math.min(page ?? state.rootPage, Math.ceil(roots.length / size) - 1));
  const shownRoots = roots.slice(page * size, (page + 1) * size);
  const head = moduleButton(tr('readerBrowseHead'));
  const columns: SessionColumns[] = [{ marker: '*', title: tr('readerRecent'), right: '' },
    ...(shownRoots.length ? shownRoots.map(rootColumns) : [{ marker: '', title: tr('readerBrowseNoRoots'), right: '' }])];
  const items = [head, ...columns.map(compactRow)];
  const cursor = selected < 0 ? items.length - 1 : Math.max(1, Math.min(selected, items.length - 1));
  state.rootPage = page;
  state.rootCursor = cursor;
  await show(withListMenu({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: shownRoots.length ? [0] : [0, 2],
    selected: cursor, paintedSelection: cursor, count: rangeLabel(page * size, shownRoots.length, roots.length),
    pageJump: listPageJump(page, size, roots.length, target => showLibraryRoots(state, target, 2)),
    onPreviousPage: page > 0 ? () => showLibraryRoots(state, page - 1, -1) : async () => {},
    onNextPage: (page + 1) * size < roots.length ? () => showLibraryRoots(state, page + 1, 2) : undefined,
    onBack: () => leaveBrowse(state),
    onPick: i => {
      state.rootCursor = i;
      if (i === 1) {
        state.root = undefined;
        state.recentPage = 0;
        state.recentCursor = 1;
        void showLibraryRecent(state);
        return;
      }
      const root = shownRoots[i - 2];
      if (!root) return;
      if (!root.available) { listToast(tr('readerBrowseMissing')); return; }
      state.root = { id: root.id, label: root.label };
      state.places = new Map();
      state.path = browseLast[root.id] ?? '';
      state.page = 0;
      state.cursor = 2;
      void showFolder(state, true);
    },
  }, row => { const at = repage(page, row, size, browsePageSize(), 2); return showLibraryRoots(state, at.page, at.row); }));
}

async function showFolder(state: BrowseState, fromLast = false): Promise<void> {
  const owner = current;
  const root = state.root;
  if (!root) return showLibraryRoots(state);
  const size = browsePageSize();
  let result: LibraryPage;
  try { result = await api.reader.browse(root.id, state.path, state.page, state.sort, size); }
  catch (e) {
    if (browsing !== state || current !== owner) return;
    // The remembered folder is gone (moved, renamed, deleted): the library folder's top instead.
    if (fromLast && state.path) {
      state.path = '';
      state.page = 0;
      return showFolder(state);
    }
    const message = (e as Error).message;
    await browseNotice(/not available/.test(message) ? tr('readerBrowseUnavailable') : tr('error', message), () => showLibraryRoots(state));
    return;
  }
  if (browsing !== state || current !== owner) return;
  // A page emptied since (files moved away): the page before it.
  if (state.page > 0 && !result.items.length) {
    state.page--;
    state.cursor = -1;
    return showFolder(state);
  }
  rememberFolder(root.id, state.path);
  const columns: SessionColumns[] = [{ marker: '*', title: sortRowLabel(state.sort), right: '' },
    ...(result.items.length ? result.items.map(entry => markRow(entryColumns(entry), onPhoneCopy(entry.doc?.id))) : [{ marker: '', title: tr('readerBrowseEmpty'), right: '' }])];
  // More entries than the bridge lists in one request: '1-7 of many'.
  const count = rangeLabel(state.page * size, result.items.length, result.total, !result.truncated);
  const head = browseHead(folderTitle(root.label, state.path), count);
  const items = [head, ...columns.map(compactRow)];
  const cursor = state.cursor < 0 ? items.length - 1 : Math.max(1, Math.min(state.cursor, items.length - 1));
  state.cursor = cursor;
  const screen: Screen = withListMenu({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: result.items.length ? [0] : [0, 2],
    selected: cursor, paintedSelection: cursor, count,
    pageJump: listPageJump(state.page, size, result.truncated ? undefined : result.total, target => {
      state.page = target; state.cursor = 2; return showFolder(state);
    }, async target => {
      const candidate = await api.reader.browse(root.id, state.path, target, state.sort, size);
      return !!(candidate.items.length || candidate.hasMore);
    }),
    onPreviousPage: state.page > 0 ? () => { state.page--; state.cursor = -1; return showFolder(state); } : async () => {},
    onNextPage: result.hasMore ? () => { state.page++; state.cursor = 2; return showFolder(state); } : undefined,
    onBack: () => {
      if (!state.path) { void showLibraryRoots(state); return; }
      // Up a folder, to the row the folder was opened from.
      const parent = parentPath(state.path);
      const place = state.places.get(parent);
      state.path = parent;
      state.page = place?.page ?? 0;
      state.cursor = place?.cursor ?? 2;
      void showFolder(state);
    },
    onPick: i => {
      state.cursor = i;
      if (i === 1) {
        state.sort = nextBrowseSort(state.sort);
        const store = prefs;
        void Promise.resolve(store.set(BROWSE_SORT_KEY, state.sort)).catch(e => diag((e as Error).message));
        state.page = 0;
        void showFolder(state);
        return;
      }
      const entry = result.items[i - 2];
      if (!entry) return;
      if (entry.type === 'folder') {
        state.places.set(state.path, { page: state.page, cursor: i });
        state.path = childPath(state.path, entry.name);
        state.page = 0;
        state.cursor = 2;
        void showFolder(state);
        return;
      }
      void openLibraryFile(state, childPath(state.path, entry.name));
    },
  }, row => { const at = repage(state.page, row, size, browsePageSize(), 2); state.page = at.page; state.cursor = at.row; return showFolder(state); });
  publishReaderMirror('pc', folderTitle(root.label, state.path), mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: columns.length - (result.items.length ? 0 : 1),
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '');
  await show(screen);
  // A file downloading or converting changes state on the bridge: read the page again in place (the dots stop with it).
  if (result.items.some(entry => entry.doc?.status === 'converting')) {
    setTimeout(() => { if (current === screen && browsing === state && !screen.paging && !modulePending) { state.cursor = screen.selected ?? state.cursor; void showFolder(state); } }, READER_RETRY_MS);
  }
}

async function showLibraryRecent(state: BrowseState): Promise<void> {
  const owner = current;
  const size = recentPageSize();
  let result: LibraryRecent;
  try { result = await api.reader.recent(state.recentPage, size); }
  catch (e) {
    if (browsing === state && current === owner) await browseNotice(tr('error', (e as Error).message), () => showLibraryRoots(state));
    return;
  }
  if (browsing !== state || current !== owner) return;
  if (state.recentPage > 0 && !result.items.length) {
    state.recentPage--;
    state.recentCursor = -1;
    return showLibraryRecent(state);
  }
  const head = moduleButton(tr('readerRecent'));
  const columns: SessionColumns[] = result.items.length ? result.items.map(item => markRow(recentColumns(item), onPhoneCopy(item.id))) : [{ marker: '', title: tr('readerRecentEmpty'), right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const cursor = !result.items.length ? -1 : state.recentCursor < 0 ? items.length - 1 : Math.max(1, Math.min(state.recentCursor, items.length - 1));
  state.recentCursor = cursor;
  const stay = async () => {};
  const screen: Screen = withListMenu({ kind: 'list', title: ' ', pickHead: head, items, columns, headings: result.items.length ? [0] : [0, 1],
    selected: cursor, paintedSelection: cursor, count: rangeLabel(state.recentPage * size, result.items.length, result.total),
    pageJump: listPageJump(state.recentPage, size, result.total, target => {
      state.recentPage = target; state.recentCursor = 1; return showLibraryRecent(state);
    }),
    onPreviousPage: state.recentPage > 0 ? () => { state.recentPage--; state.recentCursor = -1; return showLibraryRecent(state); } : stay,
    onNextPage: result.hasMore ? () => { state.recentPage++; state.recentCursor = 1; return showLibraryRecent(state); } : result.items.length ? undefined : stay,
    onBack: () => { void showLibraryRoots(state); },
    onPick: i => {
      const item = result.items[i - 1];
      if (!item) return;
      state.recentCursor = i;
      void openDocument(item, () => { browsing = state; void showLibraryRecent(state); });
    },
  }, row => { const at = repage(state.recentPage, row, size, recentPageSize()); state.recentPage = at.page; state.recentCursor = at.row; return showLibraryRecent(state); });
  publishReaderMirror('pc', tr('readerRecent'), mirrorRows(columns, { skip: 0, firstItem: 0, itemCount: result.items.length,
    pick: index => pickFromPhone(() => screen.onPick(index + 1)) }), screen.count ?? '');
  await show(screen);
  if (result.items.some(item => item.status === 'converting')) {
    setTimeout(() => { if (current === screen && browsing === state && !screen.paging && !modulePending) { state.recentCursor = screen.selected ?? state.recentCursor; void showLibraryRecent(state); } }, READER_RETRY_MS);
  }
}

// A file of a folder page as a document; back from it comes to the same folder page.
async function openLibraryFile(state: BrowseState, path: string) {
  const root = state.root;
  if (!root || state.opening) return;
  const owner = current;
  state.opening = true;
  let id: string;
  try { id = (await api.reader.open(root.id, path)).id; }
  catch (e) {
    if (browsing === state && current === owner) await browseNotice(tr('error', (e as Error).message), () => showFolder(state));
    return;
  } finally { state.opening = false; }
  if (browsing !== state || current !== owner) return;
  readerChanged(false);
  await openWhenOpened(id, () => { browsing = state; void showFolder(state); });
}

// The document once it has text: at once when it has, else a waiting page read again every 2 s ('Downloading from
// OneDrive…' while an online-only file comes down, then 'Converting…'), which opens it when ready. A double-click on
// the waiting page goes back (the bridge goes on).
// failed (2026-12-07, News): a fetch that ended with no text goes to this instead of the failed-link page.
async function openWhenOpened(id: string, back: () => void, progress?: (note: string) => void, failed?: (item: ReaderItem) => unknown,
  refetchNews?: () => unknown) {
  let waiting: Screen | null = null;
  for (;;) {
    let item: ReaderItem;
    try { ({ item } = await api.reader.item(id)); }
    catch (e) {
      if (!waiting || current === waiting) await browseNotice(tr('error', (e as Error).message), back);
      return;
    }
    if (waiting && current !== waiting) return;
    if (failed && item.status === 'failed' && !item.partial && !(item.length > 0)) { await failed(item); return; }
    if (item.status !== 'converting') { await openDocument(item, back, false, refetchNews); return; }
    const download = item.downloading === undefined ? '' : item.downloading
      ? tr('readerDownloading', item.downloading) : tr('readerDownloadingAny');
    const text = download || convertingText(item.convertingWith, item.processing);
    progress?.(download || pdfProgressText(item.convertingWith, item.processing));
    if (!waiting || (waiting.kind === 'text' && waiting.text !== text)) {
      waiting = { kind: 'text', title: readerTitle(item), text, onBack: back, onClick: () => {} };
      await show(waiting);
    }
    await new Promise(resolve => setTimeout(resolve, READER_WAIT_MS));
    if (current !== waiting) return;
  }
}

// A file tapped in the phone's Library card: opened as a document on the glasses, in the Reader module, as a tapped
// document title opens there. Back from it goes to the Reader list. Rejects with the bridge's reason (the phone's
// status line shows it).
async function openLibraryFromPhone(root: string, path: string, progress?: (note: string) => void) {
  if (!modules.includes('reader')) throw new Error(tr('readerUnavailable'));
  const opened = await api.reader.open(root, path);
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  if (current?.kind === 'text' && current.reader instanceof DocReader) await current.reader.flush();
  if (activeModule !== 'reader' || modulePending) {
    selectModule('reader');
    modulePending = false;
  }
  readerChanged(true);
  phone?.refreshDocs();
  await openWhenOpened(opened.id, () => { void readerHome(); }, progress);
}

// A file from the phone's Reader card (2026-11-30): PDF, text or Markdown up to 50 MB.
async function uploadFile(file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }) {
  const problem = uploadProblem(file.name, file.size);
  if (problem) throw new Error(tr(problem));
  const result = await api.reader.upload(file.name, new Uint8Array(await file.arrayBuffer()));
  if (!result.ok || !result.id) throw new Error(tr('readerNotDone'));
  readerChanged(true);
  return result;
}

// Open on the glasses from the phone (Eugene, 2026-11-30: 'click on the article from the even app
// that opened the article on G2'): a tap on a title in the phone's Reader card. The glasses switch
// to the Reader module if needed (as the phone's module choice does: a recording stops, a pending
// switch is dropped) and open the document at its saved place; a failed link opens on its reason.
// A document open on the glasses saves its place first.
async function openFromPhone(item: ReaderItem) {
  if (!modules.includes('reader')) throw new Error(tr('readerUnavailable'));
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  if (current?.kind === 'text' && current.reader instanceof DocReader) await current.reader.flush();
  if (activeModule !== 'reader' || modulePending) {
    selectModule('reader');
    modulePending = false;
  }
  await openDocument(item);
}
// A chat tapped in the phone's Recent chats (style lab parity, 2026-12-01) opens on the glasses, in the
// AI Chat module, as a document tapped in the Reader card does.
async function openAiFromPhone(id: string) {
  if (!modules.includes('ai')) return;
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  if (current?.kind === 'text' && current.reader instanceof DocReader) await current.reader.flush();
  if (activeModule !== 'ai' || modulePending) {
    selectModule('ai');
    modulePending = false;
  }
  await openAi(id, () => aiHome());
}

// ---- The glasses' list page on the phone (Eugene, 2026-12-01: "I want to be able to select the sessions
// from the phone ... select individual emails ... select each chat from the phone app ... just show
// whatever is visible on the G2") ----
// The rows of the module's last list page, in order: the filter rows ('*') are left out (the phone has its
// own Filters, Labels and Networks cards); a row without a key is a note ('Loading more…', 'Email
// unavailable'). cursor: the row the glasses' cursor is on (positions: row 0 is the module button).
function glassesList(module: ListModule): GlassesList | null {
  const list = lastLists[module];
  if (!list?.columns) return null;
  const cursor = positions[module].cursor - 1;
  return {
    count: list.count ?? '',
    ...(module === 'chat' && { search: chatSearch?.query ?? '', searchCursor: !!list.chatSearch && cursor === 0 }),
    // Messaging keeps its Filter row (2026-12-18, as on the glasses: Search, Filter, chats; the field is the Search row).
    rows: list.columns.flatMap((row, i) => row.marker === '*' && !(module === 'chat' && list.rowKeys?.[i] === CHAT_FILTER_KEY) ? [] : [{
      key: list.rowKeys?.[i], marker: row.marker, title: row.title, suffix: row.titleSuffix ?? '', right: row.right,
      busy: !!row.busy, cursor: i === cursor,
    }]),
  };
}

// A row tapped on the phone opens through the list's own click handler, as a click on the glasses does
// (the session, the thread: marked read in Gmail, the chat: marked read in Beeper). The key finds the row
// again, so a list refreshed since the phone drew it opens the right one (or says the row has gone). The
// cursor moves to it, so going back on the glasses returns to that row. A recording stops and an open
// document saves its place first, as openFromPhone does; a pending module switch is dropped.
async function openRowFromPhone(module: ListModule, key: string) {
  const list = lastLists[module];
  const index = list?.rowKeys?.indexOf(key) ?? -1;
  if (!list || index < 0 || module !== activeModule || !modules.includes(module)) throw new Error(tr('listRowGone'));
  void screenTimeout.activity();
  cancelCapture?.();
  holding = false;
  if (current?.kind === 'text' && current.reader instanceof DocReader) await current.reader.flush();
  if (modulePending) cancelModuleSwitch();
  const row = index + 1; // list.items[0] is row 0's module button
  positions[module].cursor = row;
  if (current === list) {
    list.selected = row;
    // Finish in-flight cursor writes before the list's containers are replaced.
    await sessionCursorWrites;
    if (current !== list) return;
  }
  phone?.renderLists();
  list.onPick(row);
}

// Delete from the phone's Recent chats (2026-12-01): the bridge deletes the chat; a glasses AI Chat list
// is read again in place; the chat open on the glasses (selectedThread 'ai:<id>', also while recording a
// reply) closes to the AI Chat list.
async function deleteAiFromPhone(id: string) {
  const connection = connectionRevision;
  await aiDesk.delete(id);
  if (connection !== connectionRevision) return;
  moduleCache.delete('ai');
  const s = current;
  if (selectedThread?.handle === 'ai:' + id) {
    cancelCapture?.();
    holding = false;
    if (activeModule !== 'ai' || modulePending) {
      selectModule('ai');
      modulePending = false;
    }
    await aiHome();
  } else if (s?.kind === 'list' && s.module === 'ai' && !modulePending) await aiHome(positions.ai.page, undefined, s);
}
// A pasted link or text from the phone page: a link alone is a link, anything else text.
async function addDocument(value: string): Promise<string> {
  const input = parseReaderInput(value);
  if ('error' in input) throw new Error(tr(input.error));
  const result = await api.reader.add(input);
  if (!result.ok) throw new Error(tr('readerNotDone'));
  readerChanged(true);
  return result.id;
}
// After a change: the cached rows are stale. A change from the phone redraws the glasses' Reader
// list in place when it is on screen (a glasses action shows the list itself); the phone card follows.
function readerChanged(fromPhone: boolean) {
  moduleCache.delete('reader');
  const s = current;
  if (fromPhone && s?.kind === 'list' && s.module === 'reader' && !modulePending) void readerHome(positions.reader.page, undefined, s);
  if (!fromPhone) phone?.refreshDocs();
}

function saveMailPref(key: string, value: string, store = prefs) {
  mailStorageWrites = mailStorageWrites.then(async () => { await store.set(key, value); }).catch(e => diag((e as Error).message));
  return mailStorageWrites;
}

async function toggleMailLabel(key: string, fromPhone = false) {
  await applyMailFilter(MAIL_LABELS_KEY, mail.toggle(key), fromPhone);
}

async function applyMailFilter(storageKey: string, stored: string, fromPhone: boolean) {
  const revision = ++mailFilterRevision;
  refreshHudFilter('mail');
  moduleCache.delete('email');
  positions.email.page = 0;
  phone?.render();
  const owner = current;
  await saveMailPref(storageKey, stored);
  if (fromPhone && current === owner && revision === mailFilterRevision && activeModule === 'email') {
    if (owner?.kind === 'list' && owner.mailPicker) await mailLabels(owner.mailPicker.page, owner.selected ?? 0, false, owner.mailPicker.search);
    else if (owner?.kind === 'list' && owner.module === 'email') await mailHome(0);
    else if (modulePending) await finishModuleSwitch(owner, moduleRevision);
  }
}

// Typed label search (Bluetooth keyboard) in the glasses label picker: letters, digits and spaces
// build the query, Backspace removes one character; the picker redraws 0.4 s after the last key.
// Returns false for keys it does not handle (arrows, Enter, Esc, and Backspace on an empty query).
let typedLabelSearch = '';
let typedLabelTimer: ReturnType<typeof setTimeout> | undefined;
function typeLabelSearch(key: string, shown: string): boolean {
  if (!typedLabelSearch && shown) typedLabelSearch = shown;
  if (key === 'Backspace') {
    if (!typedLabelSearch) return false;
    typedLabelSearch = typedLabelSearch.slice(0, -1);
  } else if (key.length === 1) typedLabelSearch += key;
  else return false;
  clearTimeout(typedLabelTimer);
  const query = typedLabelSearch;
  typedLabelTimer = setTimeout(() => { void mailLabels(0, 0, false, query.trim()); }, 400);
  return true;
}

async function mailLabels(page: number, selected: number, refresh = false, search = '', retries = 2) {
  if (!search) typedLabelSearch = '';
  const owner = current;
  const revision = moduleRevision;
  try {
    const { pages, countsPending } = await mail.picker(refresh, search, listRows());
    if (current !== owner || revision !== moduleRevision) return;
    page = Math.min(page, pages.length - 1);
    const rows = pages[page];
    const headings = rows.flatMap((row, i) => row.heading ? [i] : []);
    let cursor = selected < 0 ? rows.length - 1 : Math.min(selected, rows.length - 1);
    while (headings.includes(cursor)) cursor--;
    // Done shows the filtered list; going back returns to the menu that opened the picker, if any.
    const done = () => { delete pageUp.mailLabels; return mailHome(positions.email.page, 1); };
    const back = () => leavePage('mailLabels', () => mailHome(positions.email.page, 1));
    const picker: SessionMenuScreen = { kind: 'list', workspacePicker: true, mailPicker: { page, search }, title: ' ', items: rows.map(row => row.text), headings, selected: cursor,
      onPreviousPage: page > 0 ? () => mailLabels(page - 1, -1, false, search) : undefined,
      onNextPage: page + 1 < pages.length ? () => {
        const next = pages[page + 1].findIndex((row, index) => index > 0 && !row.heading);
        return mailLabels(page + 1, Math.max(next, 0), false, search);
      } : undefined,
      onPick: async i => {
        const row = rows[i];
        if (i === 0) { await done(); return; }
        if (!row?.key) return;
        const picker = current;
        await toggleMailLabel(row.key);
        if (current === picker) await mailLabels(page, i, false, search);
      }, onBack: search ? () => mailLabels(0, 0) : back,
      onHold: voiceAvailable ? () => { void record({ search: text => mailLabels(0, 0, false, text) }, true); } : undefined,
    };
    await show(picker);
    if (countsPending && retries) setTimeout(() => {
      if (current === picker && moduleRevision === revision) void mailLabels(page, picker.selected ?? 0, true, search, retries - 1);
    }, 2000);
  } catch {
    if (current === owner && revision === moduleRevision) {
      const back = () => leavePage('mailLabels', mailHome);
      await show({ kind: 'text', title: moduleLabel('email'), text: tr('mailUnavailable'), onBack: back, onClick: back });
    }
  }
}

// Filter by Agent: All agents, Claude, Codex, other agents seen, then Hermes Agent. No
// title, divider or back row (double-click returns, 2026-11-10): ten rows. A list
// longer than one page ends with a non-selectable 'v more below' row, and later
// pages start with '^ more above'; swiping onto either turns the page.
// Ten native rows; a pixel font's list holds more (listRows).
// Row 0 of every page is the Sessions toggle (2026-11-30): a click cycles All, Orca Panes, Unattached,
// the cursor stays on it and the rows below are listed again for the new setting (only agents
// with sessions under it, plus the saved choice). The '^ more above' cue sits under it.
export const MORE_BELOW = 'v more below';
export const MORE_ABOVE = '^ more above';
const moreBelow = () => tr('moreBelow');
const moreAbove = () => tr('moreAbove');
function viewOptions(page?: number, selected?: number) {
  return guard(tr('filterAgent'), async () => {
    const owner = current;
    const threads = await api.threads();
    if (current !== owner) return;
    reconcileSessionFilters(threads);
    const choose = (id: string) => async () => {
      delete pageUp.agents; // a choice shows the filtered list
      const store = prefs;
      const picker = current;
      viewProvider = id;
      await store.set('view-provider', id);
      if (store !== prefs || current !== picker) return;
      moduleCache.delete('coding');
      phone?.render();
      await home(0, 0);
    };
    const actions = filterAgents(threads, viewProvider, viewOrigin).map(id => ({
      label: `${agentFilterName(id, providerName)}${viewProvider === id ? ' ✓' : ''}`, run: choose(id),
    }));
    // The sort row (2026-12-02): 'Sort: [Recent] Agent activity' under the Sessions toggle while the bridge
    // sends Orca's times; a click selects the other order and the cursor stays on it.
    const lead = codingSortBridge ? 2 : 1;
    // Fill pages under the toggle rows, keeping a row for each cue the page needs.
    const pages: (typeof actions)[] = [];
    for (let i = 0; i < actions.length;) {
      let room = listRows() - lead - (pages.length ? 1 : 0);
      if (actions.length - i > room) room--;
      pages.push(actions.slice(i, i + room));
      i += room;
    }
    // Open on the page that holds the current choice.
    const ticked = (rows: { label: string }[]) => rows.findIndex(a => a.label.endsWith(' ✓'));
    const at = Math.max(0, Math.min(page ?? Math.max(0, pages.findIndex(rows => ticked(rows) >= 0)), pages.length - 1));
    const cue = { run: () => {} };
    const toggle = { label: originToggleLabel(), run: async () => {
      const owner = current;
      await setSessionOrigin(nextSessionOrigin(viewOrigin));
      phone?.render();
      if (current === owner) await viewOptions(at, 0);
    } };
    const sortRow = { label: sortToggleRow(CODING_SORTS, codingSort), run: async () => {
      const owner = current;
      await setCodingSort();
      phone?.render();
      if (current === owner) await viewOptions(at, 1);
    } };
    const rows = [toggle, ...(codingSortBridge ? [sortRow] : []), ...(at > 0 ? [{ ...cue, label: moreAbove(), cue: true }] : []), ...pages[at],
      ...(at + 1 < pages.length ? [{ ...cue, label: moreBelow(), cue: true }] : [])];
    const headings = rows.map((row, i) => 'cue' in row ? i : -1).filter(i => i >= 0);
    let selection = selected === undefined ? Math.max(0, ticked(rows)) : selected < 0 ? rows.length - 1 : Math.min(selected, rows.length - 1);
    while (headings.includes(selection)) selection += selection === 0 ? 1 : -1;
    await show({ kind: 'list', agentPicker: true, title: tr('filterAgent'), items: rows.map(a => a.label), headings, selected: selection,
      onPreviousPage: at > 0 ? () => viewOptions(at - 1, -1) : undefined,
      onNextPage: at + 1 < pages.length ? () => viewOptions(at + 1, lead + 1) : undefined,
      onPick: i => { if (!headings.includes(i)) void rows[i]?.run(); }, onBack: () => leavePage('agents', home) });
  }, () => { void leavePage('agents', home); });
}

// null means all workspaces; an explicit empty set means none. Keep each
// toggle selected in a native text page so multiple picks do not jump to row 1.
// Ten rows, no title: the Sessions toggle (2026-11-30), Done, All, then sections paged seven entries
// at a time. The page opens on Done, as before the toggle; the toggle's click keeps the cursor on it
// and lists the workspaces again for the new setting (only those with sessions under it; a saved one
// without is listed under Unavailable so it can be cleared).
// Orca: Recent workspaces (four most recently active), then Other workspaces
// (alphabetical). Hermes (not part of Orca): Bots, Sessions, Scheduled jobs, as
// in Hermes Desktop. Headings are not selectable and never end a page.
const WORKSPACE_DONE_ROW = 1;
function workspaceOptions(page = 0, selected = WORKSPACE_DONE_ROW) {
  return guard(tr('filterWorkspace'), async () => {
    const owner = current;
    const [threads, catalog] = await Promise.all([api.threads(), api.workspaces().catch(() => undefined)]);
    if (current !== owner) return;
    reconcileSessionFilters(threads, catalog);
    const scopes = workspaceScopes(viewProvider);
    const sections = workspaceSections(threads, catalog ?? [], viewProvider, viewWorkspaces, workspaceNames, viewOrigin);
    // Flatten to headings and rows, then page them below the toggle, Done and All.
    const flat: ({ heading: string } | { row: PickerRow; scope: WorkspaceScope })[] = sections
      .flatMap(section => [...(section.title ? [{ heading: section.title }] : []), ...section.rows.map(row => ({ row, scope: section.scope }))]);
    const perPage = listRows() - 3;
    const pages: typeof flat[] = [[]];
    for (const entry of flat) {
      const last = pages.at(-1)!;
      if (last.length === perPage || ('heading' in entry && last.length === perPage - 1)) pages.push([]);
      pages.at(-1)!.push(entry);
    }
    page = Math.max(0, Math.min(page, pages.length - 1));
    const save = async (scopes: WorkspaceScope[], value: Set<string> | null, row: number) => {
      const owner = current;
      positions.coding.page = 0;
      await setWorkspaces(scopes, value);
      phone?.render();
      if (current === owner) await workspaceOptions(page, row);
    };
    const actions: { label: string; run: () => unknown }[] = [
      { label: originToggleLabel(), run: async () => {
        const owner = current;
        await setSessionOrigin(nextSessionOrigin(viewOrigin));
        phone?.render();
        if (current === owner) await workspaceOptions(page, 0);
      } },
      { label: tr('done'), run: () => { delete pageUp.workspaces; return home(); } },
      { label: `[${scopes.every(scope => viewWorkspaces[scope] === null) ? 'x' : ' '}] ${tr('allWorkspaces')}`, run: () => save(scopes, null, 2) },
    ];
    const headings: number[] = [];
    for (const entry of pages[page]) {
      const index = actions.length;
      if ('heading' in entry) { headings.push(index); actions.push({ label: entry.heading, run: () => {} }); continue; }
      const [id, name] = entry.row;
      const { scope } = entry;
      actions.push({ label: `[${viewWorkspaces[scope]?.has(id) ? 'x' : ' '}] ${name}`,
        run: () => save([scope], toggleWorkspace(viewWorkspaces[scope], id), index) });
    }
    let selection = selected < 0 ? actions.length - 1 : Math.min(selected, actions.length - 1);
    while (headings.includes(selection)) selection--;
    await show({ kind: 'list', workspacePicker: true, title: tr('filterWorkspace'), items: actions.map(a => a.label), headings, selected: selection,
      onPreviousPage: page > 0 ? () => workspaceOptions(page - 1, -1) : undefined,
      onNextPage: page + 1 < pages.length ? () => workspaceOptions(page + 1) : undefined,
      onPick: i => { if (!headings.includes(i)) void actions[i]?.run(); }, onBack: () => leavePage('workspaces', home) });
  }, () => { void leavePage('workspaces', home); });
}

const codingHistorySources = new Set(['codex-transcript', 'claude-transcript', 'cursor-transcript', 'opencode-transcript', 'pi-transcript', 'antigravity-transcript', 'grok-transcript', 'hermes-transcript', 'orca-chat']);
const codingWorkingLabels = new Set(['claude', 'openclaude', 'antigravity', 'agy', 'opencode', 'opencode2', 'pi', 'grok', 'grok-build', 'hermes']);
const codingShowsProgress = (thread: Thread, progress?: string) => codingWorkingLabels.has(thread.agent) || !!progress;
const codingReaderModel = (agent: string, live?: string, saved?: string) =>
  (agent === 'antigravity' || agent === 'agy' ? live || saved : saved || live);

// back (2026-12-02): where Back goes (the Coding list; a search's results list).
function thread(t: Thread, note = '', back: () => unknown = home) {
  visit({ key: `coding:${t.handle}`, label: t.title, module: 'coding', open: () => thread(t) }, true);
  const load = async () => {
    const snapshot = await api.thread(t.handle);
    const saved = await api.history(t.handle).catch(() => null);
    const useSaved = codingHistorySources.has(saved?.source || '');
    const conversationText = (useSaved ? saved!.text : snapshot.text).trim();
    const state = await api.activity(t.handle).catch(e => {
      diag(`Activity request failed: ${(e as Error).message}`);
      return { state: 'unknown', elapsedSeconds: null };
    });
    // dialog: a Claude Code question dialog the bridge could not read (a pane too narrow): say so, never offer typing.
    const text = [readerContent(conversationText, snapshot.menu, snapshot.progress, state.state === 'working' && codingShowsProgress(t, snapshot.progress), tr('askTypeSomething'), tr('textChoiceHint')),
      snapshot.dialog ? tr('askDialogUnreadable') : ''].filter(Boolean).join('\n');
    if ('readOnly' in state && typeof state.readOnly === 'boolean') t.readOnly = state.readOnly;
    if ('panelReplyBlocked' in state && typeof state.panelReplyBlocked === 'boolean') t.panelReplyBlocked = state.panelReplyBlocked;
    const codingReplyPending = state.state === 'working' && latestResponseStart(conversationText) >= 0;
    const model = codingReaderModel(t.agent, snapshot.model, useSaved ? saved!.model : undefined) || t.model;
    return { text, conversationText, codingReplyPending, choiceMenu: snapshot.menu, model, activityState: state.state, reportedSeconds: state.state === 'working' ? state.elapsedSeconds ?? null : null, activityLabel: activityLabel(state.state), savedHistory: useSaved };
  };
  const source = { title: `${t.title}${note ? `  ${note}` : ''}`, load, coding: t,
    hold: () => {
      if (t.panelReplyBlocked) {
        const reopen = () => { void thread(t, note, back); };
        void show({ kind: 'text', title: t.title, text: tr('closeClaudePanel'), onBack: reopen, onClick: reopen });
      } else if (!t.readOnly) void record({ thread: t }, true);
    },
    image: (n: number, request?: ImageRequest) => api.historyImage(t.handle, n, request) };
  return guard(t.title, async () => {
    const screen = await openReader(source, () => { void back(); }, () => {
      if (current?.kind === 'text' && current.choiceMenu) void replies(t, current);
      else openPageImage(current);
    });
    if (screen && current === screen) {
      selectThread(t);
      syncPhoneTextChoices(t, screen.choiceMenu, () => refreshReader(screen));
      setCodingSeen(markSeen(t, codingSeen));
    }
  }, () => { void back(); });
}

async function openReader<T extends ReaderContent>(source: ReaderSource<T> & { coding?: Thread; onDelete?: (screen: TextScreen) => unknown }, onBack: () => void, onClick?: () => void) {
  const owner = current;
  const revision = moduleRevision;
  const loaded = await source.load();
  if (current !== owner || revision !== moduleRevision) return;
  const screen: TextScreen = { ...loaded, kind: 'text', title: source.title, tail: true, openAtResponse: true, reader: source, onBack, onClick };
  const onDelete = source.onDelete;
  if (onDelete) screen.onDelete = () => onDelete(screen);
  if (source instanceof DocReader) {
    screen.onDelete = () => askDelete(source.item, () => show(screen));
    if (source.image) screen.onClick ??= () => { openPageImage(screen); };
    if (source.real) Object.assign(screen, { tail: false, openAtResponse: false, openAtPosition: source.position });
  }
  await show(screen);
  if (current !== screen) return;
  if (!source.afterDisplay) return screen;
  await source.afterDisplay();
  if (current === screen && source.statusText) {
    const label = source.statusText();
    if (label !== screen.activityLabel) {
      screen.activityLabel = label;
      await writePanel(label, () => current === screen);
    }
  }
  return screen;
}

async function openMail(thread: MailThread, returnTo?: () => void) {
  if (!returnTo) visit({ key: `mail:${thread.account}:${thread.id}`, label: `${thread.from} - ${thread.subject}`.replace(/\s+/g, ' '), module: 'email', open: () => openMail(thread) }, true);
  const owner = current;
  const revision = moduleRevision;
  const back = returnTo ?? (() => mailHome());
  const unread = thread.unread;
  try {
    await openReader(mail.reader(thread, !returnTo), back, () => { openPageImage(current); });
    if (unread && !thread.unread) void phone?.refreshLabels();
  }
  catch {
    if (current === owner && revision === moduleRevision) await show({ kind: 'text', title: moduleLabel('email'), text: tr('mailUnavailable'), onBack: back, onClick: back });
  }
}

// Chats whose mark-read call is in flight: a second open meanwhile sends none (2026-12-18).
const chatReadPending = new Set<string>();
async function openChat(item: ChatItem, returnTo?: () => void) {
  if (!returnTo) visit({ key: `chat:${item.id}`, label: item.title, module: 'chat', open: () => openChat(item) }, true);
  const owner = current;
  const revision = moduleRevision;
  const back = returnTo ?? (() => chatHome());
  let outcome: string | undefined;
  let readFailed = false;
  const usingChesly = cheslyChatActive();
  const chatApi = activeChatApi();
  const sendReply = async (text: string) => {
    try {
      const res = await activeChatSend(item.id, text);
      if (!res.ok) throw new Error(tr('chatNotSent'));
    } catch (e) {
      if (cheslyErrorCode(e) === 'insufficient_scope') throw new Error(tr('cheslyReadOnlyKey'));
      throw e;
    }
  };
  const source = new ChatReader(item, () => (usingChesly ? null : activeChatTranslateTarget()),
    () => (usingChesly ? null : onDemandTranslateTarget()), () => chatTranslateMulti,
    () => outcome ? outcome : readFailed ? tr('chatNotMarkedRead') : '',
    !item.readOnly ? () => {
      outcome = undefined;
      source.clearNotice();
      void record({
        reply: async text => {
          try { await sendReply(text); return true; }
          catch (e) {
            outcome = cheslyErrorCode(e) === 'insufficient_scope' || (e as Error)?.message === tr('cheslyReadOnlyKey')
              ? tr('cheslyReadOnlyKey') : tr('chatNotSent');
            return false;
          }
        },
        onResult: sent => { if (sent) outcome = tr('chatSent'); else if (!outcome) outcome = tr('chatNotSent'); },
      }, true);
    } : undefined, chatApi);
  setReplyTarget(item.readOnly ? null : { key: `chat:${item.id}`, label: tr('replyTo', item.title, moduleLabel('chat')),
    send: sendReply });
  // Re-read the features in the background: Ollama may have started since the app connected.
  if (!bridgeAway) void api.capabilities().then(applyCapabilities, () => {});
  try {
    const screen = await openReader(source, back, () => {
      if (current?.kind !== 'text' || current.reader !== source || current.pageWriting) return;
      const screen = current;
      // Rule 7: While working, taps are ignored.
      if (source.isWorking()) return;
      // Rule 7: On failure, a tap retries the failed action.
      const failed = source.failureState();
      if (failed?.retry) {
        const retry = failed.retry;
        outcome = undefined;
        source.clearNotice();
        screen.chatChoice = undefined;
        retry();
        return;
      }
      outcome = undefined;
      source.clearNotice();
      const actions = chatPageActions(screen);
      if (!actions.length) return;
      if (actions.length === 1) {
        runChatAction(screen, source, actions[0]);
        return;
      }
      // Rule 3: 2+ actions — inline bottom-bar choice if all highlighted words fit, else fallback list.
      if (screen.chatChoice !== undefined) {
        const picked = actions[Math.max(0, Math.min(screen.chatChoice, actions.length - 1))];
        screen.chatChoice = undefined;
        runChatAction(screen, source, picked);
        return;
      }
      const { room, measure } = chatStatusMetrics(screen);
      if (chatInlineChoiceFits(actions, room, measure)) {
        screen.chatChoice = 0;
        void syncChatStatus(screen);
        return;
      }
      void showTextPicker(screen, actions.map(chatActionWord), 0, i => {
        const picked = actions[i];
        if (!picked) return;
        void show(screen).then(() => { if (current === screen) runChatAction(screen, source, picked); })
          .catch(e => diag((e as Error).message));
      }, undefined, undefined, source.hold ? () => {
        if (!voiceAvailable) {
          void show(screen).then(() => { if (current === screen) source.hold?.(); }).catch(e => diag((e as Error).message));
          return;
        }
        current = screen;
        source.hold?.();
      } : undefined);
    });
    // Opening a chat on the glasses marks it read in Beeper (Eugene, 2026-11-27), once, after it is on screen; a failure
    // shows in the status row and the chat stays unread. Read-state fix (2026-12-18): this ran only for a chat the list
    // showed unread and only from the list; a chat that got a message after the list was read, or one opened from a
    // search result, stayed unread until the next open (chatNeedsMarkRead). The HUD count drops at once (feed.chatRead).
    if (screen && chatNeedsMarkRead(item, !!returnTo) && !chatReadPending.has(item.id)) {
      const wasUnread = item.unread;
      chatReadPending.add(item.id);
      void Promise.resolve().then(() => activeChatRead(item.id)).then(result => {
        if (!result.ok) throw new Error('Mark read failed');
        item.unread = false;
        item.unreadCount = 0;
        moduleCache.delete('chat');
        if (wasUnread) hudHome.feed.chatRead(hudMessageCache.get(item.id)?.message);
        else refreshHudFilter('messages');
      }).catch(() => {
        readFailed = true;
        void syncChatStatus(screen);
      }).finally(() => { chatReadPending.delete(item.id); });
    }
    if (screen && current === screen && !usingChesly) void translateChat(screen, source);
  } catch {
    if (current === owner && revision === moduleRevision) await show({ kind: 'text', title: moduleLabel('chat'), text: tr('chatUnavailable'), onBack: back, onClick: back });
  }
}

// ---- Keyboard: Gmail shortcuts, mail actions and typed drafts (Eugene, 2026-11-27) ----
// "use standard Gmail keyboard shortcuts as much as possible": the PC keys with keyboard
// shortcuts on. Lists: j/k (or Up/Down) move, o/Enter open. Readers: j/k open the next/previous
// row of the list they came from, Space/Shift+Space page (short press), hold Space = the ring's
// hold (talk / long-press menus), u/Esc back. Email: c compose, r reply, a reply all, f forward,
// e archive, # delete (to Trash), Shift+U unread, Shift+I read, s star, z undo. Coding and Chat:
// r types a reply. ? shows the keys. Drafts open on the glasses; the phone page holds the text
// boxes, so the browser does the editing. A mail draft reviews with Ctrl+Enter (as Gmail sends
// with it) and a reply with Enter; Enter on the review sends once.
// signed (2026-12-01): the optional signature was put into this draft's body at review (once: taken out by
// hand, it is not added again).
// slashHandle (2026-12-03): the Coding session whose slash commands the '/' picker lists (app/src/slash.ts
// slashOffered); none where '/name' would be sent as plain text.
type Draft = {
  key: string; title: string; fields: ComposeFields; sendId: string; focus: ComposeField; signed?: boolean;
  // viaChesly (2026-12-18): a Chesly Reply all. Chesly sends to everyone on the thread, so To, Cc and Subject are shown and
  // locked; only the body is typed (and sent, with the draft's send id as the idempotency key).
  mail?: { account: string; mode: MailMode; threadId?: string; viaChesly?: boolean };
  send?: (text: string) => Promise<void>; // a Coding or Chat reply
  slashHandle?: string;
  loading?: boolean;
};
// The '/' picker of a draft (2026-12-03): the session's commands (null until read), a failed read (the draft
// page then shows, '/name' still sends), Esc pressed (closed until the draft stops being one '/word'), the query
// it was drawn for, its page and cursor row, and the list screen and rows on the glasses.
type SlashState = { commands: SlashCommand[] | null; loading: boolean; failed: boolean; dismissed: boolean; query: string | null;
  page: number; selected: number; screen?: SessionMenuScreen; shown: SlashCommand[] };
type Composing = { draft: Draft; background: Screen; screen: TextScreen; review: boolean; sending: boolean; note: string;
  focus: ComposeField; writes: Promise<void>; queued: boolean; slash: SlashState };
// A closed draft is kept (as Gmail keeps one) until it is sent; the same key opens it again.
const realDrafts = new Map<string, Draft>(), demoDrafts = new Map<string, Draft>();
let drafts = realDrafts;
let composing: Composing | null = null;
// Read through a call: after an await TypeScript would keep an earlier narrowing of `composing`.
const activeDraft = () => composing?.draft;
const COMPOSE_IDS: Record<ComposeField, string> = { to: 'compose-to', cc: 'compose-cc', subject: 'compose-subject', body: 'compose-body' };
const composeFieldsOf = (draft: Draft): ComposeField[] => draft.mail ? MAIL_FIELDS : ['body'];
const fieldId = (draft: Draft, field: ComposeField) => draft.mail ? COMPOSE_IDS[field] : 'reply-text';
const fieldElement = (draft: Draft, field: ComposeField) =>
  document.getElementById(fieldId(draft, field)) as (HTMLInputElement | HTMLTextAreaElement | null);

function nativeMeasure(minFallback = 0) {
  const ctx = document.createElement?.('canvas').getContext('2d');
  if (ctx) ctx.font = '21px Arial';
  return (text: string) => glassTextWidth(text, ch => Math.max(minFallback, ctx ? ctx.measureText(ch).width : 21));
}

function readDraftFields(c: Composing) {
  for (const field of composeFieldsOf(c.draft)) {
    const el = fieldElement(c.draft, field);
    if (el) c.draft.fields[field] = el.value;
  }
}

// The page of the draft that holds the cursor while typing; the first page on review.
function composeContent(c: Composing) {
  readDraftFields(c);
  const editing = !c.review && !c.sending;
  const el = editing ? fieldElement(c.draft, c.focus) : null;
  const cursor = typeof el?.selectionStart === 'number' ? el.selectionStart : undefined;
  const raw = composeText(c.draft.title, c.draft.fields, !!c.draft.mail, editing ? c.focus : undefined, cursor);
  const pages = readerPages(raw, nativeMeasure(), 552, READER_ROWS);
  const page = editing ? pages.find(p => p.text.includes(CURSOR_MARK)) ?? pages[pages.length - 1] : pages[0];
  const hint = c.note || (c.sending ? tr('sending') : c.review ? tr('composeReviewHint')
    : c.draft.loading ? tr('composeLoading') : tr(c.draft.mail ? 'composeHintMail' : 'composeHintReply'));
  return { text: page.text.replace(CURSOR_MARK, CURSOR) || ' ', hint };
}

// Coalesced and serialized: one write in flight, at most one queued behind it, so fast typing
// sends only the latest text.
function renderCompose() {
  const c = composing;
  if (!c) return Promise.resolve();
  if (c.queued) return c.writes;
  c.queued = true;
  c.writes = c.writes.then(async () => {
    c.queued = false;
    if (composing !== c) return;
    // The '/' picker in place of the draft page while the draft is one '/word' (2026-12-03).
    readDraftFields(c);
    if (slashShown(c)) {
      const picker = slashScreen(c);
      c.slash.screen = picker;
      await show(picker);
      return;
    }
    c.slash.screen = undefined;
    const { text, hint } = composeContent(c);
    const s = c.screen;
    const before = { text: s.text, hint: s.voiceHint };
    Object.assign(s, { text, voiceHint: hint });
    if (current !== s) { await show(s); return; }
    if (before.text !== text && !await upgradeText(new TextContainerUpgrade({ containerID: VOICE_BODY.containerID, containerName: VOICE_BODY.containerName, content: voiceBodyText(s) })))
      throw new Error(tr('screenRejected'));
    if (before.hint !== hint && !await upgradeText(new TextContainerUpgrade({ containerID: VOICE_HINT.containerID, containerName: VOICE_HINT.containerName, content: hint || ' ' })))
      throw new Error(tr('screenRejected'));
  }).catch(e => diag((e as Error).message));
  return c.writes;
}

// The keyboard follows the glasses (Eugene, 2026-12-03, option 2): the draft's box is on the phone's module page, so
// a focus on it first brings that page back when the phone shows Settings (phone.ts showModulePage); the focus then
// scrolls the box into view. The glasses stay as they are.
function focusComposeField(c: Composing, field: ComposeField, atEnd: boolean) {
  c.focus = field;
  phone?.showModulePage?.();
  const el = fieldElement(c.draft, field);
  if (el?.id) phone?.revealCard?.(el.id);
  el?.focus?.();
  if (atEnd && el) { try { el.setSelectionRange?.(el.value.length, el.value.length); } catch { /* not a text box */ } }
}

// The page's own 'input' event after the app changed a box's text, so every listener runs as for a typed key: the
// glasses redraw (renderCompose) and the phone's review of the reply is cleared.
function draftInput(el: HTMLInputElement | HTMLTextAreaElement) {
  if (typeof el.dispatchEvent === 'function' && typeof Event === 'function') el.dispatchEvent(new Event('input', { bubbles: true }));
  else void renderCompose();
}

// A typing key for the open draft while no text box has the focus (the phone shows Settings, or a tap elsewhere took
// the focus): the module page shows, the draft's box takes the focus, and this key goes into the box here
// (app/src/draft-keys.ts says why it is not left to the browser). The caller cancels the key's default action, so it
// is typed once; the next keys reach the focused box the normal way, after it. False: not a typing key.
function typeIntoDraft(c: Composing, ev: KeyboardEvent): boolean {
  const edit = draftEdit(ev);
  if (!edit) return false;
  focusComposeField(c, c.focus, false);
  const el = fieldElement(c.draft, c.focus);
  if (!el || el.readOnly) return true;
  const end = el.value.length;
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : end;
  const stop = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
  const next = applyDraftEdit(el.value, start, stop, edit, el.maxLength);
  if (!next) return true;
  el.value = next.value;
  try { el.setSelectionRange?.(next.caret, next.caret); } catch { /* not a text box */ }
  draftInput(el);
  return true;
}

// ---- The '/' picker in a Coding session (2026-12-03; app/src/slash.ts, bridge/slash-commands.mjs) ----
// While a reply draft for a session whose send path runs slash commands is one '/word', the glasses show a list of
// that session's commands instead of the draft page: row 0 '[Commands] /co|' and the range, then one command a row
// with its short description; the letters after '/' filter it (typed in the reply box, on the phone or with the
// keyboard). Up/Down (or a swipe) move, Tab, Enter or a click puts '/command ' in the draft for its arguments, Esc
// or a double-click closes the list and keeps the text. Sending is the draft's own review, then one send.
const slashLists = new Map<string, { at: number; list: Promise<SlashCommand[]> }>();
function slashCommandsFor(handle: string): Promise<SlashCommand[]> {
  const hit = slashLists.get(handle);
  if (hit && Date.now() - hit.at < 60_000) return hit.list;
  const list = Promise.resolve().then(() => api.commands(handle)).then(readCommands);
  slashLists.set(handle, { at: Date.now(), list });
  list.catch(() => slashLists.delete(handle));
  return list;
}
const newSlashState = (): SlashState => ({ commands: null, loading: false, failed: false, dismissed: false, query: null, page: 0, selected: 1, shown: [] });
// Whether the picker shows for the draft's text now; starts reading the commands the first time it is wanted.
function slashShown(c: Composing): boolean {
  const s = c.slash;
  const handle = c.draft.slashHandle;
  if (!handle || c.draft.mail || c.review || c.sending) return false;
  const query = slashQuery(c.draft.fields.body);
  if (query === null) { s.dismissed = false; s.query = null; return false; }
  if (s.dismissed || s.failed) return false;
  if (s.screen && current === s.screen) s.selected = s.screen.selected ?? s.selected;
  if (s.query !== query) { s.query = query; s.page = 0; s.selected = 1; }
  if (!s.commands && !s.loading) {
    s.loading = true;
    slashCommandsFor(handle).then(list => { s.commands = list; }, () => { s.failed = true; })
      .finally(() => { s.loading = false; if (composing === c) void renderCompose(); });
  }
  // No command holds the letters: the draft page, with the text as typed (it is sent as it is).
  return !s.commands || filterCommands(s.commands, query).length > 0;
}
function slashScreen(c: Composing): SessionMenuScreen {
  const s = c.slash;
  const query = s.query ?? '';
  const size = listRows() - 1; // row 0 is the head
  const hits = s.commands ? filterCommands(s.commands, query) : [];
  const pages = Math.max(1, Math.ceil(hits.length / size));
  s.page = Math.max(0, Math.min(s.page, pages - 1));
  const shown = hits.slice(s.page * size, (s.page + 1) * size);
  s.shown = shown;
  const typed = query.length > 24 ? `${query.slice(0, 23)}…` : query;
  const head = `${moduleButton(tr('slashHead'))} /${typed}${CURSOR}`;
  const loading = !s.commands;
  // preserveSuffix false: a description with ' · ' in it is cut at its end, never the command.
  const columns: SessionColumns[] = loading ? [{ marker: '', title: tr('loadingShort'), right: '', busy: true }]
    : shown.map(command => ({ marker: '', title: slashRow(command), right: '', preserveSuffix: false }));
  const items = [head, ...columns.map(compactRow)];
  const selected = loading ? -1 : Math.max(1, Math.min(s.selected, items.length - 1));
  s.selected = selected;
  const turn = (page: number, row: number) => () => { s.page = page; s.selected = row; return renderCompose(); };
  const stay = async () => {};
  return {
    kind: 'list', title: ' ', pickHead: head, items, columns, headings: loading ? [0, 1] : [0], selected, paintedSelection: selected,
    count: loading ? '' : rangeLabel(s.page * size, shown.length, hits.length),
    pageJump: loading ? undefined : listPageJump(s.page, size, hits.length, page => turn(page, 1)()),
    onPreviousPage: !loading && s.page > 0 ? turn(s.page - 1, size) : stay,
    onNextPage: !loading && (s.page + 1) * size < hits.length ? turn(s.page + 1, 1) : stay,
    onPick: i => { const command = shown[i - 1]; if (command) fillSlashCommand(c, command); },
    onBack: () => closeSlash(c),
  };
}
// Tab, Enter or a click on a row: '/command ' in the draft, the cursor after it (the draft page shows again: the text
// is no longer one '/word').
function fillSlashCommand(c: Composing, command: SlashCommand) {
  if (composing !== c) return;
  const el = fieldElement(c.draft, 'body');
  c.draft.fields.body = slashFill(command);
  if (el) el.value = c.draft.fields.body;
  focusComposeField(c, 'body', true);
  if (el) draftInput(el);
  else void renderCompose();
}
// Esc or a double-click: the draft page, the text kept.
function closeSlash(c: Composing) {
  if (composing !== c) return;
  c.slash.dismissed = true;
  void renderCompose();
}
// The keyboard on the picker. Up/Down move (j and k type: they filter); Tab and Enter put the command in; Esc
// closes the list. True: the key was the picker's. Enter with no command under the cursor (still loading) is the
// draft's (review).
function slashKey(c: Composing, ev: KeyboardEvent): boolean {
  const screen = c.slash.screen;
  if (!screen || current !== screen || ev.ctrlKey || ev.metaKey || ev.altKey) return false;
  const key = keyName(ev);
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    glassEvent(key === 'ArrowUp' ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT);
    return true;
  }
  if ((key === 'Tab' || key === 'Enter') && !ev.shiftKey) {
    const command = c.slash.shown[(screen.selected ?? 0) - 1];
    if (command) { fillSlashCommand(c, command); return true; }
    return key === 'Tab';
  }
  if (key === 'Escape') { closeSlash(c); return true; }
  return false;
}

async function openCompose(draft: Draft) {
  const background = current;
  if (composing || recording !== null || !background) return;
  await (background.kind === 'text' ? readerWrites : sessionCursorWrites);
  if (current !== background || composing) return;
  if (background.kind === 'text') background.reading = true;
  stopPoll();
  clearInterval(statusAnimation);
  clearTimeout(mailRetryTimer);
  const screen: TextScreen = { kind: 'text', title: ' ', text: ' ', voice: true, voiceHint: ' ' };
  const c: Composing = { draft, background, screen, review: false, sending: false, note: '', focus: draft.focus, writes: Promise.resolve(), queued: false,
    slash: newSlashState() };
  composing = c;
  // Glasses gestures: a tap reviews (then sends), a double tap goes back.
  screen.onClick = () => { if (c.review) void composeSend(); else composeReview(); };
  screen.onBack = () => { if (c.sending) return; if (c.review) composeEdit(); else void closeCompose(); };
  for (const field of composeFieldsOf(draft)) {
    const el = fieldElement(draft, field);
    if (el) el.value = draft.fields[field];
  }
  if (draft.mail) {
    document.getElementById('mail-compose')!.hidden = false;
    document.getElementById('mail-compose-title')!.textContent = draft.title;
    setComposeLocked(draft);
  }
  focusComposeField(c, draft.focus, true);
  await renderCompose();
}

// A Chesly Reply all shows To, Cc and Subject but cannot change them: Chesly picks the recipients itself.
function setComposeLocked(draft: Draft) {
  for (const field of ['to', 'cc', 'subject'] as const) {
    const el = fieldElement(draft, field);
    if (el) el.readOnly = !!draft.mail?.viaChesly;
  }
}

function composeReview() {
  const c = composing;
  if (!c || c.sending || c.review || c.draft.loading) return;
  readDraftFields(c);
  const missing = c.draft.mail ? !hasRecipient(c.draft.fields) : !c.draft.fields.body.trim();
  if (missing) { c.note = tr(c.draft.mail ? 'composeNoRecipient' : 'composeEmpty'); void renderCompose(); return; }
  // The optional signature (Eugene, 2026-12-01; off by default): into the body now, so the review screen
  // shows it before sending and nothing is added after the review. Mail only, not Coding or Chat replies.
  if (c.draft.mail && mailSignatureOn && !c.draft.signed) {
    c.draft.signed = true;
    c.draft.fields.body = withSignature(c.draft.fields.body, tr('mailSignature'));
    const body = fieldElement(c.draft, 'body');
    if (body) body.value = c.draft.fields.body;
  }
  c.note = '';
  c.review = true;
  // Out of the text box, so Enter reaches the window as "send" rather than a new line.
  fieldElement(c.draft, c.focus)?.blur?.();
  void renderCompose();
}

function composeEdit() {
  const c = composing;
  if (!c || c.sending) return;
  c.review = false;
  c.note = '';
  focusComposeField(c, c.focus, false);
  void renderCompose();
}

async function composeSend() {
  const c = composing;
  if (!c || !c.review || c.sending) return;
  readDraftFields(c);
  const { draft } = c;
  const savedDrafts = drafts;
  // A reply is one draft in two views (2026-12-03): while the glasses send it, the phone's own Send is held (the
  // shared `sending`) and its button hidden, so the two cannot send it twice.
  const reply = !draft.mail;
  if (reply && sending) return;
  c.sending = true;
  if (reply) { sending = true; document.getElementById('send-reply')!.hidden = true; }
  c.note = '';
  try {
    await renderCompose();
    if (composing !== c) return;
    try {
      if (draft.mail) {
        const { account, mode, threadId } = draft.mail;
        const result = draft.mail.viaChesly
          ? await chesly.mail.sendReplyAll(threadId!, draft.fields.body.trim(), draft.sendId)
          : await api.mail.send({ account, mode, threadId, ...draft.fields, sendId: draft.sendId });
        if (!result.ok) throw new Error('network');
      } else await draft.send!(draft.fields.body.trim());
      if (reply) document.getElementById('reply-status')!.textContent = tr('sentDone');
    } catch (e) {
      if (composing !== c) return;
      c.sending = false;
      const message = (e as Error).message;
      // The same send id is kept, so Enter tries again without any risk of a second mail.
      c.note = draft.mail ? sendError(message) : tr('composeNotSent', message);
      await renderCompose();
      return;
    }
  } finally {
    if (reply) sending = false;
  }
  savedDrafts.delete(draft.key);
  if (composing !== c) return;
  for (const field of composeFieldsOf(draft)) {
    const el = fieldElement(draft, field);
    if (el) el.value = '';
  }
  c.sending = false;
  await closeCompose(true);
}

async function closeCompose(sent = false) {
  const c = composing;
  if (!c) return;
  readDraftFields(c);
  composing = null;
  if (!sent) drafts.set(c.draft.key, { ...c.draft, fields: { ...c.draft.fields }, focus: c.focus, loading: false });
  fieldElement(c.draft, c.focus)?.blur?.();
  if (c.draft.mail) {
    document.getElementById('mail-compose')!.hidden = true;
    setComposeLocked({ ...c.draft, mail: { ...c.draft.mail, viaChesly: false } });
  }
  await c.writes;
  // The draft page, or the '/' picker in its place.
  if (current !== c.screen && (!c.slash.screen || current !== c.slash.screen)) return;
  const background = c.background;
  if (background.kind === 'text') Object.assign(background, { reading: false, tail: true, offset: undefined, openAtResponse: false, pageTarget: undefined, pageWriting: false });
  try {
    if (background.kind === 'list' && background.module) await showModule();
    else await show(background);
  } catch (e) { diag((e as Error).message); void showModule(); return; }
  if (!sent) return;
  // A reply opened from the phone's box can lie over a page that is not a reader (the ? page): no reader note there.
  if (background.kind === 'text' && background.reader && current === background) {
    void writePanel(statusNote(tr('composeSent')), () => current === background);
    void refreshReader(background);
  } else if (background.kind === 'list' && background.module === 'email') listToast(tr('composeSent'));
}

const MAIL_MODE_LABEL = { new: 'composeNew', reply: 'composeReply', replyAll: 'composeReplyAll', forward: 'composeForward' } as const;

async function startMailDraft(mode: MailMode, thread?: MailThread) {
  if (composing) return;
  const account = thread?.account ?? mail.currentMailbox();
  if (!account || (mode !== 'new' && !thread)) return;
  const key = mode === 'new' ? `mail:new:${account}` : `mail:${mode}:${account}:${thread!.id}`;
  const saved = drafts.get(key);
  if (saved) { await openCompose(saved); return; }
  const where = thread ? thread.subject.replace(/\s+/g, ' ').trim() : mail.mailboxName();
  const label = tr(MAIL_MODE_LABEL[mode]);
  // Chesly mail answers everyone on the thread: only Reply all exists there (never reply, forward or new).
  const viaChesly = cheslyMailActive();
  if (viaChesly && (mode !== 'replyAll' || !chesly.canReply())) return;
  const draft: Draft = {
    key, title: where ? tr('composeTitle', label, where) : label, fields: emptyFields(), sendId: newSendId(),
    focus: mode === 'reply' || mode === 'replyAll' ? 'body' : 'to', mail: { account, mode, threadId: thread?.id, ...(viaChesly && { viaChesly }) }, loading: mode !== 'new',
  };
  await openCompose(draft);
  if (mode === 'new') return;
  let failed = false;
  try {
    const prefill = viaChesly ? await chesly.mail.replyAllInfo(thread!.id) : await api.mail.compose(account, thread!.id, mode);
    // Fill only what was not typed while the prefill was loading.
    for (const field of ['to', 'cc', 'subject'] as const) {
      const value = typeof prefill[field] === 'string' ? prefill[field] : '';
      const el = activeDraft() === draft ? fieldElement(draft, field) : null;
      if (el && !el.value) el.value = value;
      if (!draft.fields[field]) draft.fields[field] = value;
    }
  } catch { failed = true; }
  draft.loading = false;
  const kept = drafts.get(key);
  if (kept && activeDraft() !== draft) Object.assign(kept, { fields: { ...draft.fields, ...kept.fields, to: kept.fields.to || draft.fields.to, cc: kept.fields.cc || draft.fields.cc, subject: kept.fields.subject || draft.fields.subject }, loading: false });
  const open = composing as Composing | null;
  if (open?.draft === draft) {
    if (failed) open.note = tr('composeLoadFailed');
    void renderCompose();
  }
}

// Coding, Messaging and AI Chat: r (or '/' in a Coding session, `typed`) opens the reply on the glasses; the phone's
// reply box holds the text. One draft, two views (Eugene, 2026-12-03: "i want the user to be able to see the message
// being typed into the G2 and the phone app at the same time"): the box's text is the draft's (also text typed
// in it before), else the text of the draft kept when it was last closed; the glasses page and the box show the
// same text from then on. A tap on the box opens it too (the box's focus listener below).
async function startReplyDraft(typed = '') {
  const target = replyTarget;
  if (!target || target.readOnly || composing) return;
  const key = `reply:${target.key}`;
  const box = document.getElementById('reply-text') as HTMLTextAreaElement;
  const kept = drafts.get(key);
  const draft: Draft = kept ?? { key, title: target.label, sendId: newSendId(), focus: 'body', fields: emptyFields() };
  draft.fields = { ...draft.fields, body: (box.value || kept?.fields.body || '') + typed };
  draft.send = target.send;
  draft.slashHandle = slashOffered(target.thread, slashAgentsOffered) ? target.thread!.handle : undefined;
  await openCompose(draft);
}

// A short note in the top-right count of a module list for four seconds ("Archived · z undo").
let listToastTimer: ReturnType<typeof setTimeout> | undefined;
function listToast(text: string) {
  const list = current;
  if (list?.kind !== 'list' || !alignedList(list) || list.compat) return;
  clearTimeout(listToastTimer);
  if (list.fine) {
    // Drawn in the count's place on row 0 of the tiles.
    const paint = (toast?: string) => { list.toast = toast; if (current === list && !list.cursorWriting) sessionCursorWrites = updateSessionCursor(list); };
    paint(text);
    listToastTimer = setTimeout(() => paint(undefined), 4000);
    return;
  }
  const write = (content: string) => {
    sessionCursorWrites = sessionCursorWrites.then(async () => {
      // The module strip has the whole row: no toast over it (closing it writes the range back).
      if (current !== list || list.strip !== undefined) return;
      await upgradeText(new TextContainerUpgrade({ containerID: MENU_COUNT.containerID, containerName: MENU_COUNT.containerName,
        content: nativeRight(content, MENU_COUNT.width) }));
    }).catch(e => diag((e as Error).message));
  };
  write(text);
  listToastTimer = setTimeout(() => write(rightLabel(list)), 4000);
}

// Gmail's z: undo the last archive, delete or mark-unread for a minute afterwards.
const MAIL_UNDO = { archive: 'unarchive', trash: 'untrash', unread: 'read' } as const;
const MAIL_NOTES = { archive: 'mailArchived', trash: 'mailTrashed', unread: 'mailMarkedUnread', read: 'mailMarkedRead',
  star: 'mailStarred', unstar: 'mailUnstarred', unarchive: 'mailUndone', untrash: 'mailUndone' } as const;
const MAIL_UNDO_MS = 60_000;
let lastMailAction: { thread: MailThread; undo: MailAction; at: number } | null = null;
let mailActing = false;

async function mailNote(text: string, screen: Screen | null) {
  if (screen?.kind === 'text' && screen.reader && current === screen) await writePanel(statusNote(text), () => current === screen);
  else listToast(text);
}

function selectedMailThread(list: SessionMenuScreen): MailThread | undefined {
  const i = (list.selected ?? 0) - 1 - (list.firstItem ?? 0);
  return i >= 0 ? list.mailItems?.[i] : undefined;
}

async function mailAction(thread: MailThread, action: MailAction, undo = false) {
  if (mailActing || composing) return;
  mailActing = true;
  const screen = current;
  const revision = moduleRevision;
  const fromReader = screen?.kind === 'text' && !!screen.reader;
  try {
    const result = action === 'read' ? await api.mail.read(thread.account, thread.id) : await api.mail.modify(thread.account, thread.id, action);
    if (revision !== moduleRevision) return;
    if (!result.ok) throw new Error('network');
    if (action === 'read' || action === 'unread') thread.unread = action === 'unread';
    if (action === 'star' || action === 'unstar') thread.starred = action === 'star';
    const reverse = (MAIL_UNDO as Partial<Record<MailAction, MailAction>>)[action];
    if (!undo) lastMailAction = reverse ? { thread, undo: reverse, at: Date.now() } : lastMailAction;
    void phone?.refreshLabels();
    const note = tr(undo ? 'mailUndone' : MAIL_NOTES[action]);
    // Archive, delete and mark-unread leave the conversation, as Gmail does; star stays.
    const leaves = action === 'archive' || action === 'trash' || action === 'unread';
    if (fromReader && !leaves) { await mailNote(note, screen); return; }
    if (screen?.kind === 'list' && screen.module === 'email' && current === screen) await mailHome(positions.email.page, undefined, screen);
    else if (fromReader || current?.kind === 'list' && current.module === 'email') await mailHome();
    listToast(note);
  } catch (e) {
    if (revision === moduleRevision) await mailNote(tr('mailActionFailed', (e as Error).message), current);
  } finally { mailActing = false; }
}

async function mailUndo() {
  const last = lastMailAction;
  if (!last || Date.now() - last.at > MAIL_UNDO_MS) { await mailNote(tr('mailNothingToUndo'), current); return; }
  lastMailAction = null;
  await mailAction(last.thread, last.undo, true);
}

// j/k in a reader: the next or previous row of the list it was opened from (Gmail's
// older/newer conversation). Only rows on the list page that is cached; filter rows are skipped.
function openNeighbor(delta: number) {
  const s = current;
  const cached = moduleCache.get(activeModule);
  if (s?.kind !== 'text' || !s.reader || s.voice || !cached || cached.page !== positions[activeModule].page) return;
  const i = positions[activeModule].cursor - 1 + delta;
  if (i < (cached.content.firstItem ?? 0) || i >= cached.content.items.length) return;
  positions[activeModule].cursor = i + 1;
  phone?.renderLists();
  cached.content.onPick(i);
}

const glassEvent = (eventType: OsEventTypeList) => onEvent({ sysEvent: { eventType } } as unknown as EvenHubEvent, false);

// ---- The phone's 'On your glasses' preview as the ring (Eugene, 2026-12-10: "if I tap and hold it should bring up
// the context menu if I double tap, it should also go back ... the glasses is mainly for viewing") ----
// preview-gestures.ts recognises the gesture; here it goes down the ring's path (glassEvent -> onEvent), so every
// screen in every module answers as it answers the ring and the keyboard:
// - tap: CLICK. On a list, a tap on a row first moves the cursor to that row, so the row under the finger is the row
//   clicked (row 0 of a module list opens the module strip, as its click does). A heading row does nothing. A tap on
//   a text page, or off the rows, is a plain CLICK.
// - double-tap: DOUBLE_CLICK. Goes back, returns from a module list to the HUD, or exits from the HUD.
// - hold: the long-press menu. An app cannot open the firmware's long-press popup (SDK 0.0.16), so the phone opens
//   the same actions as a list on the glasses (Ctrl+,). Where a hold talks (a Coding, Messaging or AI Chat
//   conversation) or the screen has no menu (the Email label search talks too), the hold is the ring's: LONG_PRESS
//   now, LONG_PRESS_RELEASE on the lift.
// - swipe up / down: SCROLL_TOP / SCROLL_BOTTOM (the cursor up / down and the page turn past the ends; a text page
//   turns). Swipe left / right: whole pages, as since 1.0.170 (left = next); on the open module strip the next or the
//   previous module.
// A gesture while the preview is blank does nothing (no page to act on), as the page-turn swipe before it.
let previewHold: 'ring' | 'menu' | null = null;
function previewGesture(g: PreviewGesture): PreviewAnswer | Promise<PreviewAnswer> {
  if (g.kind === 'release') {
    const held = previewHold;
    previewHold = null;
    // Released through the ring's path even when the page changed meanwhile: a talk must always end.
    if (held === 'ring') glassEvent(OsEventTypeList.LONG_PRESS_RELEASE_EVENT);
    return;
  }
  const s = current;
  if (!s || isBlank(glassesState)) return;
  void screenTimeout.activity();
  if (wakePrompt?.owner === s && !wakePrompt.closing) {
    if (g.kind === 'double') glassEvent(OsEventTypeList.DOUBLE_CLICK_EVENT);
    if (g.kind === 'hold') { previewHold = 'ring'; glassEvent(OsEventTypeList.LONG_PRESS_EVENT); }
    return;
  }
  switch (g.kind) {
    case 'tap': return previewTap(s, g.at);
    case 'double':
      glassEvent(OsEventTypeList.DOUBLE_CLICK_EVENT);
      return;
    case 'hold': {
      // The Messaging Search row dictates on a hold (2026-12-18); a hold on any other row opens the menu as before.
      if (s.kind === 'list' && s.module === 'chat' && s.chatSearch && s.onHold && (previewRow(s, g.at)?.index ?? s.selected ?? 0) === 1) {
        s.selected = 1;
        previewHold = 'ring';
        glassEvent(OsEventTypeList.LONG_PRESS_EVENT);
        return;
      }
      if (s.kind === 'list' && s.holdBoardRow) {
        const row = previewRow(s, g.at);
        s.holdBoardRow(row?.index ?? s.selected ?? 0);
        return;
      }
      // A reader with `hold` talks (Coding, Messaging, AI Chat); a document's hold (DocReader.onHold) is its Delete, which the menu has.
      const talks = s.kind === 'text' && !!s.reader && !(s.reader instanceof DocReader) && !!s.reader.hold;
      if (!talks) {
        if (s.kind === 'list') closeListStrip(s);
        if (showActionMenu(s)) { previewHold = 'menu'; return; }
      }
      previewHold = 'ring';
      glassEvent(OsEventTypeList.LONG_PRESS_EVENT);
      return;
    }
    case 'swipe': return previewSwipe(s, g.direction);
  }
}

function previewSwipe(s: Screen, direction: SwipeDirection): PreviewAnswer | Promise<PreviewAnswer> {
  if (direction === 'up' || direction === 'down') {
    glassEvent(direction === 'up' ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT);
    return { moved: true };
  }
  const step = direction === 'left' ? 1 : -1;
  // An open strip (module strip or Reader tab chooser) and the HUD rail take horizontal swipes as next / previous
  // without turning the page under them (reader-tab-strip + settings-hud-preview, merged 2026-12-13).
  if ((s.kind === 'list' && stripOpen(s)) || (s.kind === 'text' && s.hud)) {
    glassEvent(step > 0 ? OsEventTypeList.SCROLL_BOTTOM_EVENT : OsEventTypeList.SCROLL_TOP_EVENT);
    return { moved: true };
  }
  return Promise.resolve(turnGlassPage(s, step, false)).then(moved => ({ moved }));
}

// A tap: on a list row, that row is chosen, then clicked; anywhere else a plain click.
function previewTap(s: Screen, at: GlassesPoint): PreviewAnswer {
  const row = s.kind === 'list' ? previewRow(s, at) : undefined;
  if (s.kind !== 'list' || !row) { glassEvent(OsEventTypeList.CLICK_EVENT); return; }
  const band = { top: row.top, height: row.height };
  // A tap on the open strip picks its bracket. A tap elsewhere closes it and chooses that row.
  if (stripOpen(s)) {
    if (row.index === (s.readerTabChoice === undefined && s.chatSearchChoice === undefined ? 0 : 1)) {
      glassEvent(OsEventTypeList.CLICK_EVENT);
      return { row: band };
    }
    closeListStrip(s);
  }
  if (!appListCursor(s)) {
    // A firmware list (New Session's steps, a Coding choice menu): the firmware owns its cursor, so the row goes in
    // the click, as the firmware sends it.
    onEvent({ listEvent: { eventType: OsEventTypeList.CLICK_EVENT, currentSelectItemIndex: row.index } } as unknown as EvenHubEvent, false);
    return { row: band };
  }
  // A page or a module on its way: the ring's click is ignored then too.
  if (s.paging || (s.module && modulePending)) return;
  // A heading, or Extra dimming / two-column picker's title row: nothing to choose.
  if (!listRowSelectable(s, row.index) || ((s.dimmingSaved !== undefined || s.twoColLeftRows !== undefined) && row.index < 1)) return;
  if (s.selected !== row.index) {
    s.selected = row.index;
    if (s.module) { positions[s.module].cursor = row.index; phone?.renderLists(); }
    if (!s.cursorWriting) sessionCursorWrites = updateSessionCursor(s);
  }
  // onEvent clicks s.selected after the cursor write.
  glassEvent(OsEventTypeList.CLICK_EVENT);
  return { row: band };
}

// The list row under a point of the preview (glasses pixels), where the preview draws it: its index in s.items (row
// 0 of a module list is index 0) and its band. undefined: no row there. The preview is the glasses' own layout: the
// tiles of a pixel font are exact, and native text is drawn NATIVE_LINE (27 px) a row from each container's top.
function previewRow(s: SessionMenuScreen, at: GlassesPoint): { index: number; top: number; height: number } | undefined {
  let index: number, top: number, height: number;
  if (s.fine) {
    // A pixel-font list (module list, picker): rows `line` apart from `top` (fineListLayout); row 0 is the head when
    // there is one, which is index 0 too.
    const L = fineListLayout(s.fine);
    index = Math.floor((at.y - L.top) / L.line);
    if (index < 0 || index >= L.rows) return;
    top = L.top + index * L.line;
    height = L.line;
  } else if (alignedList(s) && !s.compat) {
    // Native text, aligned: row 0 (the button and the range) is 28 px; the rows below are 27 px from y 28 (MENU_LEFT).
    if (at.y < MENU_LEFT.yPosition) { index = 0; top = 0; height = MENU_LEFT.yPosition; }
    else {
      index = 1 + Math.floor((at.y - MENU_LEFT.yPosition) / NATIVE_LINE);
      top = MENU_LEFT.yPosition + (index - 1) * NATIVE_LINE;
      height = NATIVE_LINE;
    }
  } else if (s.compat) {
    // Two-column picker: title in head, left column in body (x=0..284, y=32..284), right column in body-right (x=288..576, y=32..284).
    if (s.twoColLeftRows !== undefined) {
      const line = Math.floor((at.y - 32) / PICKER_ROW_HEIGHT);
      if (line < 0 || line >= s.twoColLeftRows) return;
      top = 32 + line * PICKER_ROW_HEIGHT;
      height = PICKER_ROW_HEIGHT;
      index = (at.x >= BODY.width / 2 ? 1 + s.twoColLeftRows : 1) + line;
    } else {
      // The compact menu and the native pickers: one text body, rows 27 px from its top (PICKER_TOP for a picker).
      const plain = plainList(s);
      const actionHead = wakeHomeOn() && s.dimmingSaved === undefined && (explicitPicker(s) || plain);
      const first = actionHead ? 32 : explicitPicker(s) ? PICKER_TOP : plain ? BODY.yPosition : 0;
      const line = Math.floor((at.y - first) / PICKER_ROW_HEIGHT);
      if (line < 0 || (plain && line >= plainListRows)) return;
      top = first + line * PICKER_ROW_HEIGHT;
      height = PICKER_ROW_HEIGHT;
      index = plain ? plainListStart(s.selected ?? 0) + line : line;
      // Extra dimming: the title, then two columns (Off-7 on the left, 8-14 on the right; compatibilityText).
      if (s.dimmingSaved !== undefined && line >= 1) {
        if (line > DIMMING_LEFT_ROWS) return;
        if (at.x >= BODY.width / 2) index += DIMMING_LEFT_ROWS;
      }
    }
  } else {
    // A firmware list in BODY: the preview draws its items 27 px apart from BODY's top (the glasses scroll a long one
    // on their own; the preview, and so this map, shows it from its first item).
    const line = Math.floor((at.y - BODY.yPosition) / NATIVE_LINE);
    if (line < 0) return;
    index = line;
    top = BODY.yPosition + line * NATIVE_LINE;
    height = NATIVE_LINE;
  }
  if (index >= s.items.length) return;
  return { index, top, height };
}

// ---- IDE keys (Eugene, 2026-11-27: "similar to typical IDEs like VS Code"; all eight chosen) ----
// Ctrl+P quick open, Ctrl+Shift+P command palette, Ctrl+Tab recent (hold Ctrl, Tab moves, release
// opens), Ctrl+F find in the conversation (Enter/F3 next, Shift+Enter/Shift+F3 previous), Ctrl+1/2/3/4/5
// modules, Ctrl+6 the phone's Settings page (again: the module page; the glasses stay), Ctrl+Home/End
// first/last page, Ctrl+R refresh, Ctrl+N new session or mail, Alt+Left/Right
// back and forward through visited lists and conversations.
type Place = { key: string; label: string; module: GlassModule; open: () => unknown };
const recentPlaces: Place[] = [];
const visited: Place[] = [];
let visitedAt = -1;
let restoringPlace = false;

// Conversations go to the recent list; conversations and module lists go to the history.
function visit(place: Place, conversation: boolean) {
  if (conversation) {
    const at = recentPlaces.findIndex(p => p.key === place.key);
    if (at >= 0) recentPlaces.splice(at, 1);
    recentPlaces.unshift(place);
    recentPlaces.length = Math.min(recentPlaces.length, 10);
  }
  if (restoringPlace || visited[visitedAt]?.key === place.key) return;
  visited.splice(visitedAt + 1);
  visited.push(place);
  if (visited.length > 50) visited.shift();
  visitedAt = visited.length - 1;
}

// Open a place of any module: the module switches quietly first (its list shows on Back).
function enterModule(module: GlassModule) {
  if (activeModule === module || !modules.includes(module)) return;
  selectModule(module);
  modulePending = false;
}
function goPlace(place: Place) {
  restoringPlace = true;
  try { enterModule(place.module); void Promise.resolve(place.open()).catch(e => diag((e as Error).message)); }
  finally { restoringPlace = false; }
}
function historyStep(step: number) {
  const at = visitedAt + step;
  if (!visited[at] || composing) return;
  visitedAt = at;
  goPlace(visited[at]);
}

// A list on the glasses that narrows as you type (Ctrl+P, Ctrl+Shift+P): row 0 shows the query.
// Every typed word must appear. A swipe past the edge reveals the remaining matches.
// run gets `up`, which reopens this list as it was (query kept): a page the item opens goes back
// to it, one layer at a time. Places (a session, chat or thread) ignore it and keep their own back.
type FinderItem = { label: string; run: (up: Up) => unknown };
type Finder = { title: string; query: string; items: FinderItem[] | null; back: () => unknown; screen?: Screen; timer?: ReturnType<typeof setTimeout> };
let finder: Finder | null = null;
function finderMatches(f: Finder) {
  const words = f.query.toLowerCase().split(/\s+/).filter(Boolean);
  return (f.items ?? []).filter(item => words.every(word => item.label.toLowerCase().includes(word)));
}
function showFinder(f: Finder, selected = 0): Promise<void> {
  const matches = finderMatches(f);
  const size = textPickerRows(true) - 1; // One row on every page for the query.
  const index = Math.max(0, Math.min(selected, matches.length - 1));
  const start = Math.floor(index / size) * size;
  const hits = matches.slice(start, start + size);
  const rows = [`${f.title}: ${f.query}|`, ...(f.items === null ? [tr('loadingShort')] : hits.length ? hits.map(hit => hit.label) : [tr('finderNoMatch')])];
  const at = hits.length ? index - start + 1 : 0;
  const screen: Screen = {
    kind: 'list', textPicker: true, useListFont: true, title: ' ', items: rows, headings: hits.length ? [0] : [0, 1], selected: at, paintedSelection: at,
    onPreviousPage: start > 0 ? () => showFinder(f, start - 1) : undefined,
    onNextPage: start + size < matches.length ? () => showFinder(f, start + size) : undefined,
    onPick: i => {
      const hit = hits[i - 1];
      if (!hit || finder !== f) return;
      finder = null;
      void Promise.resolve(hit.run(() => reopenFinder(f, start + i - 1))).catch(e => diag((e as Error).message));
    },
    onBack: () => { if (finder === f) finder = null; void Promise.resolve(f.back()).catch(e => diag((e as Error).message)); },
  };
  f.screen = screen;
  return show(screen);
}
function finderType(f: Finder, key: string): boolean {
  if (key === 'Backspace') f.query = f.query.slice(0, -1);
  else if (key.length === 1) f.query += key;
  else return false;
  clearTimeout(f.timer);
  f.timer = setTimeout(() => { if (finder === f && current === f.screen) void showFinder(f); }, 150);
  return true;
}
function backTo(origin: Screen) {
  return () => origin.kind === 'list' && origin.module ? showModule() : show(origin);
}
function reopenFinder(f: Finder, selected: number) {
  finder = f;
  return showFinder(f, selected);
}
// back: where Esc goes; the origin screen unless another menu opened this one (Quick Open from the
// command palette goes back to the palette).
function openFinder(title: string, items: FinderItem[] | Promise<FinderItem[]>, origin: Screen, back?: Up) {
  if (composing) return;
  if (origin.kind === 'text') origin.reading = true;
  const f: Finder = { title, query: '', items: Array.isArray(items) ? items : null, back: back ?? backTo(origin) };
  finder = f;
  void showFinder(f);
  if (!Array.isArray(items)) void items.then(list => { f.items = list; if (finder === f && current === f.screen) void showFinder(f); })
    .catch(() => { f.items = []; if (finder === f && current === f.screen) void showFinder(f); });
}

// Ctrl+P: the sessions, chats or mail threads of the module on screen.
async function quickOpenItems(): Promise<FinderItem[]> {
  if (activeModule === 'email') {
    const pages = await Promise.all([0, 1, 2].map(page => mail.list(page).catch(() => null)));
    return pages.flatMap(page => page?.items ?? []).map(item => ({ label: `${item.from} - ${item.subject}`.replace(/\s+/g, ' '), run: () => openMail(item) }));
  }
  if (activeModule === 'chat') {
    const pages = await Promise.all([0, 1, 2, 3, 4].map(page => chat.list(page).catch(() => null)));
    return pages.flatMap(page => page?.items ?? []).map(item => ({ label: item.title, run: () => openChat(item) }));
  }
  if (activeModule === 'reader') {
    const pages = await Promise.all([0, 1, 2, 3, 4].map(page => readerDocs.list(page).catch(() => null)));
    return pages.flatMap(page => page?.items ?? []).map(item => ({ label: readerTitle(item), run: () => openDocument(item) }));
  }
  if (activeModule === 'markets') {
    return (marketsWatchlist.answer?.items ?? []).map(item => ({ label: marketColumns(item).title, run: (up: Up) => openMarketSecurity(item.symbol, () => marketsHome(), up) }));
  }
  if (activeModule === 'ai') {
    const pages = await Promise.all([0, 1, 2, 3, 4].map(page => aiDesk.chats(page).catch(() => null)));
    return pages.flatMap(page => page?.items ?? []).map(item => ({ label: aiTitle(item), run: () => openAi(item.id, () => { void aiHome(); }) }));
  }
  return (await api.threads()).map(t => ({ label: `${t.title} ${sessionAgentLabel(t.workspaceName || '', t.agent, t.worktreeName, t.source)}`, run: () => thread(t) }));
}

// Ctrl+Shift+P: every action that makes sense from here.
function commandItems(origin: Screen): FinderItem[] {
  const back = backTo(origin);
  const after = (run: () => unknown) => () => Promise.resolve(back()).then(run);
  const reader = origin.kind === 'text' && origin.reader && !origin.voice ? origin : null;
  // Every page an item opens goes back to the palette (`up`), one layer at a time (Eugene,
  // 2026-11-27). Going to a module, Find and Compose act on the screen itself and leave the palette.
  const items: FinderItem[] = modules.map(m => ({ label: tr('commandGoTo', moduleLabel(m)), run: () => choosePhoneModule(m) }));
  items.push({ label: tr('commandQuickOpen'), run: up => openFinder(tr('commandQuickOpenTitle'), quickOpenItems(), origin, up) });
  items.push({ label: tr('commandRecent'), run: up => showRecent(1, up) });
  // Menu actions open their own page directly (no flash of the screen behind the palette).
  for (const action of origin.menuActions ?? []) items.push({ label: action.label, run: up => {
    const list = current;
    return Promise.resolve(action.run(up)).then<unknown>(() => { if (current === list) return back(); });
  } });
  if (activeModule === 'coding') items.push(
    ...(orcaAvailable ? [{ label: tr('menuNewSession'), run: (up: Up) => { enterPage('newSession', up); return newSession(); } }] : []),
    { label: tr('menuUsage'), run: up => { enterPage('usage', up); return usage(); } },
    ...(codingBoardOffered ? [{ label: tr('boardTab'), run: (up: Up) => openCodingBoard(up) }] : []),
    { label: tr('filterAgent'), run: up => { enterPage('agents', up); return viewOptions(); } },
    { label: tr('filterWorkspace'), run: up => { enterPage('workspaces', up); return workspaceOptions(); } });
  if (activeModule === 'email') items.push(
    // Chesly Email has no compose (its API sends only into an existing thread) and answers everyone: Reply all.
    ...(cheslyMailActive()
      ? (chesly.canReply() && reader?.reader?.mail ? [{ label: tr('composeReplyAll'), run: after(() => startMailDraft('replyAll', reader.reader!.mail!)) }] : [])
      : [{ label: tr('commandCompose'), run: after(() => startMailDraft('new')) }]),
    { label: tr('mailFilter'), run: up => { enterPage('mailLabels', up); return mailLabels(0, 0, true); } });
  if (activeModule === 'chat') items.push({ label: tr('mailFilter'), run: up => { networksReturn = null; enterPage('chatNetworks', up); return chatNetworks(); } });
  if (reader) items.push({ label: tr('commandFind'), run: after(() => startFind()) });
  // A module list (2026-12-02): Find in the list; Enter in it searches the content.
  else if (origin.kind === 'list' && origin.module) items.push({ label: tr('commandFind'), run: after(() => startListFind()) });
  items.push({ label: tr('keysTitle'), run: up => showKeys(up) });
  return items;
}

// Ctrl+Tab: recent conversations, newest first, the cursor on the one before this one.
let switcher: Screen | null = null;
let tabDown = false;
// up: Esc goes back to the menu that opened the list (the command palette) instead of the screen.
// from: the screen under the list; a wrap redraws the list and keeps it (before 1.0.84 a wrap made
// the list its own way back).
function showRecent(start: number, up?: Up, from: Screen | null = current): Promise<void> | undefined {
  if (!recentPlaces.length || composing) return;
  const places = [...recentPlaces];
  const origin = from;
  const at = Math.min(start, places.length - 1);
  const screen: Screen = {
    kind: 'list', textPicker: true, title: ' ', items: places.map(p => `[${moduleLabel(p.module)}] ${p.label}`), selected: at, paintedSelection: at,
    // Past either end the cursor wraps, as VS Code's Ctrl+Tab does.
    onNextPage: places.length > 1 ? () => showRecent(0, up, origin) : undefined,
    onPreviousPage: places.length > 1 ? () => showRecent(places.length - 1, up, origin) : undefined,
    // A Ctrl+Tab choice is a new visit (history and recent list), unlike Alt+Left/Right.
    onPick: i => {
      switcher = null;
      const place = places[i];
      if (!place) return;
      enterModule(place.module);
      void Promise.resolve(place.open()).catch(e => diag((e as Error).message));
    },
    onBack: () => { switcher = null; const back = up ?? (origin ? backTo(origin) : undefined); if (back) void Promise.resolve(back()).catch(e => diag((e as Error).message)); },
  };
  switcher = screen;
  return show(screen);
}

// Ctrl+F: the query shows in the status row while you type; Enter finds the next page with it.
let finding: { screen: TextScreen; query: string; submit?: (query: string) => unknown } | null = null;
let lastFind = '';
function startFind(submit?: (query: string) => unknown) {
  const s = current;
  if (s?.kind !== 'text' || !s.reader || s.voice || composing) return;
  finding = { screen: s, query: '', submit };
  void writePanel(statusNote(tr('findPrompt', '|')), () => current === s);
}
function findType(ev: KeyboardEvent): boolean {
  const f = finding!;
  // Esc ends Find: the marks go with it (the place is kept).
  if (ev.key === 'Escape') { finding = null; setFindMarks(f.screen, undefined); void writePanel(f.screen.activityLabel ?? ' ', () => current === f.screen); return true; }
  if (ev.key === 'Enter') {
    if (f.submit) {
      if (f.query.trim()) { finding = null; void f.submit(f.query); }
    } else findNext(f.screen, f.query, ev.shiftKey ? -1 : 1);
    return true;
  }
  if (ev.key === 'Backspace') f.query = f.query.slice(0, -1);
  else if (ev.key.length === 1 && (!f.submit || f.query.length < MAX_QUERY_CHARS)) f.query += ev.key;
  else return false;
  void writePanel(statusNote(tr('findPrompt', `${f.query}|`)), () => current === f.screen);
  return true;
}
// The match rule is the list's and the bridge's (text-match.mjs, 2026-12-02): every word, case and accents
// ignored, so a page found by a content search is found here again.
function findNext(s: TextScreen, query: string, step: number) {
  const words = queryWords(query);
  if (!words.length) return;
  lastFind = query.trim();
  // The marks first: in native text they change the pages (setFindMarks keeps the place).
  setFindMarks(s, words);
  const pages = readerLayout(s);
  const offset = s.pageTarget ?? s.offset ?? 0;
  for (let k = 1; k <= pages.length; k++) {
    const i = ((offset + step * k) % pages.length + pages.length) % pages.length;
    if (matchesWords(pages[i].text, words)) {
      if (i !== offset) flipReader(s, i - offset);
      void writePanel(statusNote(tr('findFound', query.trim(), i + 1, pages.length)), () => current === s);
      return;
    }
  }
  void writePanel(statusNote(tr('findNone', query.trim())), () => current === s);
}

// Find marks on or off (2026-12-02; words undefined: off). Native text is cut into pages again with the markers, so
// the reader stays on the same text: the page holding the first character (not counting markers) of the page it
// showed. Then the page is drawn again (a pixel font: the boxes; native: the markers and the page counter).
const unmarkedChars = (text: string) => text.replace(/[\s▷◁]/gu, '').length;
function setFindMarks(s: TextScreen, words: string[] | undefined) {
  const next = words?.length ? words : undefined;
  if ((s.findMarks?.join('\u0000') ?? '') === (next?.join('\u0000') ?? '')) return;
  const before = readerLayout(s);
  const offset = s.pageTarget ?? s.offset ?? 0;
  const count = before.slice(0, offset).reduce((sum, page) => sum + unmarkedChars(page.text), 0);
  s.findMarks = next;
  const after = readerLayout(s);
  if (after !== before) {
    let seen = 0, target = after.length - 1;
    for (let i = 0; i < after.length; i++) { seen += unmarkedChars(after[i].text); if (count < seen) { target = i; break; } }
    s.offset = target;
    s.pageTarget = undefined;
  }
  repaintReaderPage(s);
}
// The page on screen drawn again in place (its text or tiles and the status row).
function repaintReaderPage(s: TextScreen) {
  const write = readerWrites.then(async () => {
    if (current !== s || s.voice) return;
    if (s.fine) await paintFine(s, s.offset ?? 0);
    else if (!await writeNativeReader(s)) throw new Error(tr('pageRejected'));
    if (current === s) await inputHint();
  });
  readerWrites = write.catch(e => diag((e as Error).message));
  return readerWrites;
}
// The marks on one page in a pixel font: every match in each of its rows.
function pageFindMarks(text: string, words: string[] | undefined): FindMark[] {
  if (!words?.length) return [];
  return text.split('\n').flatMap((line, row) => matchRanges(line, words).map(([start, end]) => ({ row, start, end })));
}

// A result opened from a content search (2026-12-02): the first page with the query, with Find on it, so F3 and
// Shift+F3 go on from there without typing it again. missKey: the note when no page holds it (the match is in
// what the reader does not show, such as a chat's older messages).
function findFirst(s: TextScreen, query: string, missKey: 'findNotLoaded' | 'findOlderMessages') {
  const words = queryWords(query);
  if (!words.length) return;
  lastFind = query.trim();
  setFindMarks(s, words);
  const pages = readerLayout(s);
  const i = pages.findIndex(page => matchesWords(page.text, words));
  if (i < 0) { void writePanel(statusNote(tr(missKey, lastFind)), () => current === s); return; }
  const offset = s.pageTarget ?? s.offset ?? 0;
  if (i !== offset) flipReader(s, i - offset);
  void writePanel(statusNote(tr('findFound', lastFind, i + 1, pages.length)), () => current === s);
}

// ---- Search in Messaging (2026-12-18; Eugene: "that is how most chat apps work"; app/src/chat-search.ts) ----
// A Search row above Filter on the Messaging list, for every source (the PC bridge, Chesly). Three ways in:
// - Bluetooth keyboard: Ctrl+F puts the cursor on the row and the typed text filters the list as it is typed (names,
//   then last messages where the source sends them). Esc clears; Down or Enter moves into the filtered list.
// - Tap on the row: the short dictation (the same tap-to-start, tap-to-stop recording the Email label search uses).
//   Hold on the row: dictation while held (the same hold as the Email label search). The words are matched by sound
//   (chat-search.ts): one clear chat filters the list on it; several close names become a numbered list of up to five
//   (pick by scroll and tap, or say the number); spelled-out letters are matched exactly; no match says so, with Try again.
// - The phone's Chats card has its own field (phone.ts), typed.
// The chats are searched in one pool (up to CHAT_POOL_PAGES pages of the list as it is filtered by network and sort), so
// a match on page 4 is found from page 1. The pool is dropped when the network filter, the order or the list is refreshed.
type ChatSearch = { query: string; how: 'typed' | 'voice' | 'spelled' | 'pick'; typing: boolean; fixed?: ChatItem[] };
let chatSearch: ChatSearch | null = null;
let chatForceRow: number | undefined;
// False while the bridge on screen ignores the page size (an old bridge): its list has no Search row.
let chatSearchOffered = true;
type ChatPool = { chats: ChatItem[]; filterColumn: string; unread: number; at: number };
let chatPool: ChatPool | null = null;
let chatPoolLoad: Promise<ChatPool> | null = null;
// The bridge's largest page (beeper.mjs MAX_PAGE_SIZE) and how many pages one search reads (400 chats).
const CHAT_POOL_PAGE = 40;
const CHAT_POOL_PAGES = 10;
const CHAT_POOL_TTL_MS = 30_000;

// True while the list is filtered: a typed query, or a result fixed by a spoken search.
const chatSearchActive = () => !!chatSearch && (chatSearch.fixed !== undefined || chatSearch.query.trim() !== '');
function clearChatSearch() {
  if (!chatSearch && !chatPool) return;
  chatSearch = null;
  chatPool = null;
  moduleCache.delete('chat');
}
// The Search row's title: the hint, or the query ('|' while the keyboard types into it).
// The longest query the row shows before it is cut with an ellipsis (the row also holds 'Search: ' and 'Clear').
const CHAT_SEARCH_ROW_QUERY = 16;
// While a search is active and not being typed: 'Search: <query>   Clear'. choice: the bracket shows the target a tap picks.
function chatSearchRowTitle(choice?: 'search' | 'clear') {
  if (!chatSearch || (!chatSearch.query && !chatSearch.typing)) return tr('chatSearchHint');
  if (chatSearch.typing) return tr('chatSearchQuery', `${chatSearch.query}|`);
  const chars = Array.from(chatSearch.query.replace(/\s+/g, ' ').trim());
  const query = chars.length > CHAT_SEARCH_ROW_QUERY ? `${chars.slice(0, CHAT_SEARCH_ROW_QUERY - 1).join('')}…` : chars.join('');
  const search = tr('chatSearchQuery', query);
  const clear = tr('chatSearchClearRow');
  return choice === undefined ? `${search}   ${clear}` : choice === 'search' ? `[${search}]   ${clear}` : `${search}   [${clear}]`;
}

async function loadChatPool(): Promise<ChatPool> {
  if (chatPool && Date.now() - chatPool.at < CHAT_POOL_TTL_MS) return chatPool;
  // One read at a time: a burst of typed keys shares it.
  chatPoolLoad ??= (async () => {
    const chats: ChatItem[] = [];
    let first: Awaited<ReturnType<Chat['list']>> | undefined;
    for (let page = 0; page < CHAT_POOL_PAGES; page++) {
      const result = await chat.list(page, CHAT_POOL_PAGE);
      first ??= result;
      chats.push(...result.items);
      if (!result.hasMore) break;
    }
    return chatPool = { chats, filterColumn: first?.filterColumn ?? '', unread: first?.unread ?? 0, at: Date.now() };
  })().finally(() => { chatPoolLoad = null; });
  return chatPoolLoad;
}

// The chats a search shows: typed text and spelled letters filter the pool; a spoken result is fixed.
function chatSearchHits(pool: readonly ChatItem[], s: ChatSearch): ChatItem[] {
  if (s.fixed) return s.fixed;
  return s.how === 'spelled' ? filterSpelled(s.query, pool) : filterTyped(s.query, pool);
}

// One page of the Messaging list: the source's own page, or the search's chats from the pool (same shape).
async function chatListPage(page: number, size: number): Promise<Awaited<ReturnType<Chat['list']>>> {
  const s = chatSearch;
  if (!s || !chatSearchActive()) return chat.list(page, size);
  const pool = await loadChatPool();
  const hits = chatSearchHits(pool.chats, s);
  return { items: hits.slice(page * size, (page + 1) * size), hasMore: (page + 1) * size < hits.length, unread: pool.unread, size,
    total: hits.length, totalExact: true, filterColumn: pool.filterColumn };
}

// The search changed: draw the list again from its first page (in place when it is on screen), the cursor on screen row
// `selected` (1 = the Search row, 3 = the first chat). A newer change makes an older redraw stop (chatFilterRevision).
function chatSearchChanged(selected = 1) {
  chatFilterRevision++;
  moduleCache.delete('chat');
  positions.chat.page = 0;
  phone?.renderLists();
  const s = current;
  const mounted = s?.kind === 'list' && s.module === 'chat' && s.chatSearch && !s.paging && !modulePending ? s : undefined;
  // A redraw in place keeps the cursor where it is unless it is told a row (showModuleList: keepRow).
  chatForceRow = selected;
  return chatHome(0, selected, mounted);
}

// Clear on the glasses (the Search row's second target) or Esc: remove the filter, the full list is back with the cursor on
// the Search row. chatSearchChanged also redraws the phone's list and field, so both sides are cleared.
function clearChatSearchNow(screen?: SessionMenuScreen) {
  if (screen) screen.chatSearchChoice = undefined;
  chatSearch = null;
  void chatSearchChanged(1);
}

// Ctrl+F on the Messaging list: the cursor goes to the Search row and the keyboard types into it.
function focusChatSearch(): boolean {
  const s = current;
  if (s?.kind !== 'list' || s.module !== 'chat' || !s.chatSearch || modulePending || composing) return false;
  chatSearch = { query: chatSearch?.query ?? '', how: 'typed', typing: true };
  void chatSearchChanged(1);
  return true;
}
// A key while the keyboard types into the Search row (Esc, Enter, Down, Backspace, printable keys; other keys keep their use).
function chatSearchKey(ev: KeyboardEvent): boolean {
  const s = chatSearch!;
  const key = keyName(ev);
  if (key === 'Escape') { chatSearch = null; void chatSearchChanged(1); return true; }
  if (key === 'Enter' || key === 'ArrowDown' || key === 'Down') {
    s.typing = false;
    // Into the list: the first chat when there is one, else the Search row stays under the cursor.
    const hits = chatPool ? chatSearchHits(chatPool.chats, s).length : 0;
    void chatSearchChanged(hits ? 3 : 1);
    return true;
  }
  if (key === 'Backspace') s.query = Array.from(s.query).slice(0, -1).join('');
  else if (ev.key?.length === 1 && s.query.length < MAX_QUERY_CHARS) s.query += ev.key;
  else return false;
  s.fixed = undefined;
  s.how = 'typed';
  void chatSearchChanged(1);
  return true;
}
// The phone's field: typed text, as on a keyboard (an empty field clears the search).
function chatSearchFromPhone(query: string) {
  if (!chatSearchOffered) return;
  const text = query.slice(0, MAX_QUERY_CHARS);
  chatSearch = text.trim() ? { query: text, how: 'typed', typing: false } : null;
  const s = current;
  if (s?.kind === 'list' && s.module === 'chat' && s.chatSearch && !modulePending) void chatSearchChanged(s.selected ?? 1);
  else { moduleCache.delete('chat'); positions.chat.page = 0; phone?.renderLists(); }
}

// Tap (hold false) or hold on the Search row: dictate the name.
// True from the tap or hold on the Search row until the voice page is on screen: a double tap in that window returns to
// the chat list, not to the HUD (the list itself has no page to go back to).
let chatDictationStarting = false;
function chatSearchDictate(hold: boolean) {
  if (!voiceAvailable) { listToast(tr('voiceOffOnPc')); return; }
  chatDictationStarting = true;
  void record({ search: (heard, live) => chatVoiceSearch(heard, live) }, hold).finally(() => { chatDictationStarting = false; });
}
// Back on the Messaging list: while a dictation is starting it cancels the dictation and stays on the list; otherwise the
// HUD, as every module list does.
function chatListBack() {
  if (chatDictationStarting || recording !== null) { void cancelCapture?.(true); chatDictationStarting = false; return; }
  void showHud();
}
async function chatVoiceSearch(heard: string, live: () => boolean = () => true) {
  const text = heard.trim().replace(/[.!?。！？]+$/u, '').slice(0, MAX_QUERY_CHARS);
  // A double tap (back) while the words were transcribed or the chats read: the dictation is cancelled, the list stays as it was.
  if (!live()) return;
  if (!text) { void chatSearchChanged(1); return; }
  let pool: ChatPool;
  try { pool = await loadChatPool(); }
  catch (e) { diag((e as Error).message); if (live()) void chatSearchChanged(1); return; }
  if (!live()) return;
  // Spelled letters replace the fuzzy query and match exactly.
  const spelled = parseSpelled(text);
  if (spelled) {
    const fixed = filterSpelled(spelled.text, pool.chats);
    chatSearch = { query: spelled.text, how: 'spelled', typing: false, fixed };
    void chatSearchChanged(fixed.length ? 3 : 1);
    return;
  }
  const outcome = decideSearch(rankChats(text, pool.chats));
  if (outcome.kind === 'choose') { await showChatChoices(text, outcome.choices, outcome.extra); return; }
  const fixed = outcome.kind === 'one' ? [outcome.item] : outcome.kind === 'texts' ? outcome.items : [];
  chatSearch = { query: text, how: 'voice', typing: false, fixed };
  void chatSearchChanged(fixed.length ? 3 : 1);
}

// Several close names: a numbered list of at most five, "1. Veronika K…", picked by scroll and tap or by saying the
// number. Hold dictates: a number picks, a new name (or its spelling) searches again. Back returns to the list as it was.
async function showChatChoices(query: string, choices: ChatItem[], extra: number) {
  const head = tr('chatSearchWhich');
  const columns: SessionColumns[] = choices.map((item, i) => {
    const row = chatColumns(item);
    return { ...row, marker: '', title: `${i + 1}. ${row.title}` };
  });
  if (extra) columns.push({ marker: '', title: tr('chatSearchMore', extra), right: '' });
  const items = [head, ...columns.map(compactRow)];
  const pick = (item: ChatItem) => {
    chatSearch = { query: item.title.replace(/\s+/g, ' ').trim() || query, how: 'pick', typing: false, fixed: [item] };
    return chatSearchChanged(3);
  };
  const back = () => chatHome(positions.chat.page, 1);
  const screen: SessionMenuScreen = { kind: 'list', title: ' ', pickHead: head, items, columns, headings: [0], selected: 1, paintedSelection: 1, count: '',
    chatSearch: true,
    onBack: back,
    onHold: () => { if (voiceAvailable) void record({ search: async (heard, live) => {
      const number = parseChoiceNumber(heard, choices.length);
      if (number) { await pick(choices[number - 1]); return; }
      await chatVoiceSearch(heard, live);
    } }, true); },
    onPick: i => { const item = choices[i - 1]; if (item) void pick(item); } };
  await show(screen);
}

// ---- Find in a module list (2026-12-02; Eugene: "For BT keyboard shortcuts, I also want Ctrl F and F3 allow
// searching on the main Code/message/email/reader/AI chat menus. Not sure if I should allow the search to allow
// searching just the titles of the content as well."; app/src/list-find.ts) ----
// Two levels, so typing is instant and Enter reaches the content (coordinator's design, sent to Eugene):
// 1. Ctrl+F on a module list: 'Find: <query>|' in row 0's right column (where the range shows; a list has no
//    status row). Each typed character moves the cursor to the first row, from where Find started, whose shown
//    text holds every word (this page at once; further pages after a pause in typing). F3 / Shift+F3: the next /
//    previous match from the cursor, across pages (at most LIST_FIND_PAGES more pages are read; Coding's list is
//    one read), wrapping with ' · wrapped'. Esc ends Find; the cursor stays.
// 2. Enter: the bridge searches the module's content (searchContent below).
const LIST_FIND_PAGES = 10;
const LIST_FIND_TYPE_MS = 300;
type ListFindNote = '' | 'none' | 'wrapped' | 'capped' | 'bridge';
type ListPlace = { page: number; row: number };
type ListFind = { module: GlassModule; query: string; anchor: ListPlace; placed: ListPlace | null; note: ListFindNote;
  pages: Map<number, FindPage>; threads?: Promise<Thread[]>; run: number; timer?: ReturnType<typeof setTimeout> };
let listFinding: ListFind | null = null;
const listPlace = (module: GlassModule): ListPlace => ({ page: positions[module].page, row: positions[module].cursor });
// The module list on screen that a Find belongs to (a page change makes a new screen object).
const listFindScreen = (f: ListFind) => current?.kind === 'list' && current.module === f.module && !current.pickHead ? current : null;

// The label, fitted to row 0's right column in the list's font (the query shortened from its start).
function listFindLabel(f: ListFind, font?: FineFont): string {
  const shown = (query: string) => `${query}|`;
  const template = (query: string) => f.note === 'none' ? tr('findNone', shown(query))
    : f.note === 'wrapped' ? tr('findWrapped', shown(query))
    : f.note === 'capped' ? tr('findCapped', shown(query), LIST_FIND_PAGES)
    : f.note === 'bridge' ? tr('searchOldBridge') : tr('findPrompt', shown(query));
  const measure = font ? fineMeasure(font) : glassWidth;
  return fitFindLabel(template, f.query, text => measure(text) <= MENU_COUNT.width - 6);
}
// Row 0's right column now: the label, written once for a burst of keys (the write reads the newest state).
function paintFindLabel(s: SessionMenuScreen) {
  s.find = listFinding && listFinding.module === s.module ? listFindLabel(listFinding, s.fine) : undefined;
  if (s.fine) { if (!s.cursorWriting) sessionCursorWrites = updateSessionCursor(s); return; }
  if (s.findQueued) return;
  s.findQueued = true;
  sessionCursorWrites = sessionCursorWrites.then(async () => {
    s.findQueued = false;
    if (current !== s) return;
    if (s.compat) { await upgradeText(new TextContainerUpgrade({ containerID: BODY.containerID, containerName: BODY.containerName, content: compatibilityText(s) })); return; }
    const label = rightLabel(s);
    await upgradeText(new TextContainerUpgrade({ containerID: HEAD.containerID, containerName: HEAD.containerName, content: rowZeroText(s) }));
    if (current === s) await upgradeText(new TextContainerUpgrade({ containerID: MENU_COUNT.containerID, containerName: MENU_COUNT.containerName, content: nativeRight(label, MENU_COUNT.width) }));
  }).catch(e => diag((e as Error).message));
}

// query: F3 after Find ended starts it again with the last query.
function startListFind(query = '') {
  const s = current;
  if (s?.kind !== 'list' || !s.module || s.pickHead || composing || modulePending) return null;
  if (listFinding) clearTimeout(listFinding.timer);
  const f: ListFind = { module: s.module, query, anchor: listPlace(s.module), placed: null, note: '', pages: new Map(), run: 0 };
  listFinding = f;
  paintFindLabel(s);
  return f;
}
function endListFind() {
  const f = listFinding;
  if (!f) return;
  clearTimeout(f.timer);
  if (f.query.trim()) lastFind = f.query.trim();
  listFinding = null;
  const s = listFindScreen(f);
  if (s) paintFindLabel(s);
}

// Typing while Find is on (Escape, Enter, Backspace and printable keys). Other keys (arrows, Tab) keep their use.
function listFindType(ev: KeyboardEvent): boolean {
  const f = listFinding!;
  const key = keyName(ev);
  if (key === 'Escape') { endListFind(); return true; }
  if (key === 'Enter') { void searchContent(f); return true; }
  if (key === 'Backspace') f.query = Array.from(f.query).slice(0, -1).join('');
  else if (ev.key?.length === 1 && f.query.length < MAX_QUERY_CHARS) f.query += ev.key;
  else return false;
  typedListFind(f);
  return true;
}
function typedListFind(f: ListFind) {
  // A cursor moved by hand since Find last placed it: the next search starts there.
  const at = listPlace(f.module);
  if (!f.placed || f.placed.page !== at.page || f.placed.row !== at.row) f.anchor = at;
  f.note = '';
  const run = ++f.run;
  clearTimeout(f.timer);
  const s = listFindScreen(f);
  const words = queryWords(f.query);
  if (s && words.length && f.anchor.page === at.page) {
    // This page at once: no request.
    const row = screenFindRows(s).find(candidate => candidate.row >= f.anchor.row && matchesWords(candidate.text, words));
    if (row) { placeFindRow(f, s, row.row); return; }
  }
  if (s) paintFindLabel(s);
  if (words.length) f.timer = setTimeout(() => { if (listFinding === f && f.run === run) void runListFind(f, 1, true); }, LIST_FIND_TYPE_MS);
}

// F3 / Shift+F3 on a module list.
function listFindNext(step: 1 | -1) {
  const s = current;
  if (s?.kind !== 'list' || !s.module || s.pickHead) return;
  let f = listFinding && listFinding.module === s.module ? listFinding : null;
  if (!f?.query.trim()) {
    if (!lastFind) return;
    f = startListFind(lastFind);
    if (!f) return;
  }
  void runListFind(f, step, false);
}

// Search from the anchor (typing: its row counts) or from the cursor (F3), then place the cursor on the match.
async function runListFind(f: ListFind, step: 1 | -1, inclusive: boolean) {
  const run = ++f.run;
  const words = queryWords(f.query);
  if (!words.length) return;
  const from = inclusive ? f.anchor : listPlace(f.module);
  let result: FindResult;
  try {
    result = await findStep({ page: from.page, row: from.row, step, inclusive, words, load: page => findPageOf(f, page),
      maxPages: f.module === 'coding' ? Number.MAX_SAFE_INTEGER : LIST_FIND_PAGES });
  } catch (e) { diag((e as Error).message); result = { none: true, capped: false }; }
  if (listFinding !== f || f.run !== run) return;
  f.note = isHit(result) ? (result.wrapped ? 'wrapped' : '') : result.capped ? 'capped' : 'none';
  if (!isHit(result)) { const s = listFindScreen(f); if (s) paintFindLabel(s); return; }
  const s = listFindScreen(f);
  if (s && result.page === positions[f.module].page) placeFindRow(f, s, result.row);
  else {
    f.placed = { page: result.page, row: result.row };
    await showModulePage(f.module, result.page, result.row);
  }
  // Typing more after F3 extends the match where it is.
  if (!inclusive) f.anchor = { page: result.page, row: result.row };
}
function placeFindRow(f: ListFind, s: SessionMenuScreen, row: number) {
  f.placed = { page: positions[f.module].page, row };
  s.selected = row;
  positions[f.module].cursor = row;
  phone?.renderLists();
  paintFindLabel(s);
  if (!s.cursorWriting) sessionCursorWrites = updateSessionCursor(s);
}
const showModulePage = (module: GlassModule, page: number, row: number) =>
  module === 'email' ? mailHome(page, row) : module === 'chat' ? chatHome(page, row) : module === 'reader' ? readerHome(page, row)
    : module === 'ai' ? aiHome(page, row) : module === 'markets' ? marketsHome(page, row) : home(page, row);

// The rows Find reads: the module's own rows (not row 0, the Filter rows, a loading row or a 'nothing here' row).
function screenFindRows(s: SessionMenuScreen): FindRow[] {
  const first = s.firstItem ?? 0;
  const count = s.itemCount ?? 0;
  return (s.columns ?? []).slice(first, first + count).map((column, i) => ({ row: first + i + 1, text: rowText(column) }));
}
// Page `page` of the module's list as Find sees it: the screen's rows for the page on screen, else the same
// request the list makes (kept for this Find), in the list's page size.
async function findPageOf(f: ListFind, page: number): Promise<FindPage | null> {
  const s = listFindScreen(f);
  if (s && page === positions[f.module].page) return { rows: screenFindRows(s), hasMore: !!s.onNextPage };
  const kept = f.pages.get(page);
  if (kept) return kept;
  const loaded = await loadFindPage(f, page);
  if (loaded) f.pages.set(page, loaded);
  return loaded;
}
async function loadFindPage(f: ListFind, page: number): Promise<FindPage | null> {
  const rows = (first: number, columns: SessionColumns[]) => columns.map((column, i) => ({ row: first + i, text: rowText(column) }));
  if (f.module === 'coding') {
    const threads = await (f.threads ??= api.threads().then(codingListOf));
    const size = codingPageSize();
    const visible = threads.slice(page * size, (page + 1) * size);
    if (!visible.length) return null;
    return { rows: rows(codingFirstRow(), visible.map(codingColumns)), hasMore: (page + 1) * size < threads.length };
  }
  if (f.module === 'email') {
    const result = await mail.list(page, listRows() - 1);
    return { rows: rows(1 + mailLeadRows(result.mailbox, '').length, result.items.map(item => mailColumns(item))), hasMore: result.hasMore };
  }
  if (f.module === 'chat') {
    const first = chatSearchOffered ? chatListFirstRow : chatFirstRow;
    const result = await chatListPage(page, listRows() - first);
    return { rows: rows(first, result.items.map(item => chatColumns(item))), hasMore: result.hasMore };
  }
  if (f.module === 'reader') {
    const result = await readerDocs.list(page, readerPageSize());
    return { rows: rows(readerFirstRow + readerLead(), result.items.map(item => readerColumns(item, { native: listText === 'native' }))), hasMore: result.hasMore };
  }
  if (f.module === 'markets') {
    const answer = marketsWatchlist.answer;
    if (!answer) return null;
    const size = marketsRowsPerPage();
    const visible = answer.items.slice(page * size, (page + 1) * size);
    if (!visible.length) return null;
    return { rows: rows(marketsFirstRow, visible.map(marketsColumns)), hasMore: (page + 1) * size < answer.items.length };
  }
  const result = await aiDesk.chats(page, undefined, aiPageSize());
  return { rows: rows(aiFirstRow, result.items.map(aiListColumns)), hasMore: result.hasMore };
}

// ---- Search the content (2026-12-02; bridge/search.mjs) ----
// Enter on a list's Find query: the bridge searches the module's content and the glasses show 'Search: <query>',
// a list of the matching items with their normal rows, under a row 0 of its own ('[Search: invoice]' and the
// range). Its last row is the status row: the snippet of the row under the cursor (G2 rows are one line, so a
// snippet does not fit beside a title). A click opens the item on its first page with the query, Find carried
// over (F3 / Shift+F3 go on); back from it returns here; Esc here returns to the list where Find started,
// cursor kept. Email: Gmail's search of the whole mailbox on screen (IMAP: TEXT search); Messaging: Beeper's
// message search (the chats holding a match); Reader: the documents' text; AI Chat: the stored chats; Coding:
// the transcripts of the sessions the list shows, newest first, at most CODING_SEARCH_SESSIONS (the bridge
// reads them for up to 8 s and says how many it read).
const CODING_SEARCH_SESSIONS = 30;
type SearchRow = { columns: SessionColumns; snippet: string; open: (back: () => unknown) => unknown; miss: 'findNotLoaded' | 'findOlderMessages' };
type SearchState = { module: GlassModule; query: string; page: number; cursor: number; rows: SearchRow[]; hasMore: boolean;
  total?: number; exact: boolean; read?: { searched: number; of: number }; failed: boolean; loading: boolean; handles?: string[]; threads?: Map<string, Thread> };
let searching: SearchState | null = null;
const searchPageSize = () => listRows() - 2; // row 0 and the status row

async function searchContent(f: ListFind) {
  const query = f.query.replace(/\s+/g, ' ').trim();
  if (!queryWords(query).length) return;
  const s = listFindScreen(f);
  if (!searchModules.has(f.module)) {
    // An older bridge: say so where the query shows; Find in the list goes on.
    f.note = 'bridge';
    if (s) paintFindLabel(s);
    return;
  }
  clearTimeout(f.timer);
  listFinding = null;
  lastFind = query;
  const state: SearchState = { module: f.module, query, page: 0, cursor: 1, rows: [], hasMore: false, exact: true, failed: false, loading: true };
  searching = state;
  if (f.module === 'coding') {
    // The sessions the list shows, newest output first, at most CODING_SEARCH_SESSIONS.
    const threads = await (f.threads ?? api.threads().then(codingListOf)).catch(() => [] as Thread[]);
    const newest = [...threads].sort((a, b) => (b.lastOutputAt ?? 0) - (a.lastOutputAt ?? 0)).slice(0, CODING_SEARCH_SESSIONS);
    state.handles = newest.map(t => t.handle);
    state.threads = new Map(newest.map(t => [t.handle, t]));
  }
  if (searching !== state) return;
  await showSearch(state, 0, 1);
}

// One page of results (state keeps it, so back from an opened item shows it again without a request).
async function loadSearchPage(state: SearchState, page: number): Promise<void> {
  const size = searchPageSize();
  const q = state.query;
  const take = <T,>(result: SearchPage<T>, row: (item: T & { snippet?: string }) => SearchRow | null) => {
    state.rows = result.items.map(row).filter((r): r is SearchRow => !!r);
    state.hasMore = result.hasMore;
    state.total = result.total;
    state.exact = result.totalExact !== false;
    state.read = result.partial && typeof result.searched === 'number' && typeof result.of === 'number' ? { searched: result.searched, of: result.of } : undefined;
  };
  if (state.module === 'email') take(await (cheslyMailActive() ? chesly.mail.search : api.search.mail)(mail.currentMailbox(), q, page, size), item => ({ columns: mailColumns(item), snippet: item.snippet ?? '',
    open: back => openMail(item, () => { void back(); }), miss: 'findNotLoaded' }));
  else if (state.module === 'chat') take(await chat.search(q, page, size), item => ({ columns: chatColumns(item), snippet: item.snippet ?? '',
    open: back => openChat(item, () => { void back(); }), miss: 'findOlderMessages' }));
  else if (state.module === 'reader') take(await api.search.reader(q, page, size), item => ({ columns: readerColumns(item, { native: listText === 'native' }), snippet: item.snippet ?? '',
    open: back => openDocument(item, () => { void back(); }), miss: 'findNotLoaded' }));
  else if (state.module === 'ai') take(await api.search.ai(q, page, size), item => ({ columns: aiListColumns(item), snippet: item.snippet ?? '',
    open: back => openAi(item.id, () => { void back(); }), miss: 'findNotLoaded' }));
  else if (!state.handles?.length) take({ items: [], hasMore: false, total: 0 }, () => null);
  else take(await api.search.coding(state.handles, q, page, size), item => {
    const t = state.threads?.get(item.handle);
    return t ? { columns: codingColumns(t), snippet: item.snippet ?? '', open: back => thread(t, '', () => { void back(); }), miss: 'findNotLoaded' } : null;
  });
  state.page = page;
}

// selected: the row for the cursor (-1: the last result, from a swipe up from the next page).
async function showSearch(state: SearchState, page: number, selected: number) {
  const owner = current;
  if (page === 0 && state.loading) await show(searchScreen(state, 1));
  if (searching !== state) return;
  try {
    await loadSearchPage(state, page);
    state.failed = false;
  } catch (e) {
    diag((e as Error).message);
    state.rows = [];
    state.hasMore = false;
    state.failed = true;
  }
  state.loading = false;
  if (searching !== state || (current !== owner && !(current?.kind === 'list' && current.pickHead))) return;
  state.cursor = selected < 0 ? state.rows.length : Math.max(1, Math.min(selected, state.rows.length));
  await show(searchScreen(state, state.cursor));
  // A search the bridge cut short (Coding, Reader: its time budget): how much it read, for four seconds.
  if (state.read && state.rows.length && current?.kind === 'list' && current.pickHead) listToast(tr('searchRead', state.read.searched, state.read.of));
}
function searchScreen(state: SearchState, cursor: number): SessionMenuScreen {
  const head = moduleButton(tr('searchHead', state.query.length > 24 ? `${state.query.slice(0, 23)}…` : state.query));
  const rows = state.loading ? [] : state.rows;
  const empty = state.loading ? tr('searching') : state.failed ? tr('searchFailed')
    : state.read ? tr('searchNoneRead', state.read.searched, state.read.of) : tr('searchNone');
  const size = searchPageSize();
  const shown: SessionColumns[] = rows.length ? rows.map(row => row.columns) : [{ marker: '', title: empty, right: '', busy: state.loading }];
  // Blank rows down to the status row, which is the list's last row (row 9 in native text), as the reader's is.
  const blank = Array.from({ length: Math.max(0, size - shown.length) }, (): SessionColumns => ({ marker: '', title: '', right: '' }));
  const columns: SessionColumns[] = [...shown, ...blank, { marker: '', title: '', right: '' }];
  const items = [head, ...columns.map(compactRow)];
  const statusAt = items.length - 1;
  const stay = async () => {};
  // Row 0, the blank rows and the status row are not rows to pick (the cursor skips them; past them it pages).
  const headings = [0, ...(rows.length ? [] : [1]), ...blank.map((_, i) => shown.length + 1 + i), statusAt];
  const screen: SessionMenuScreen = { kind: 'list', title: ' ', pickHead: head, items, columns,
    // No results: no cursor at all (-1); a swipe stays, a click picks nothing.
    headings, selected: rows.length ? cursor : -1, paintedSelection: rows.length ? cursor : -1,
    count: rows.length ? rangeLabel(state.page * size, rows.length, state.total, state.exact) : '',
    pageJump: rows.length ? listPageJump(state.page, size, state.exact ? state.total : undefined,
      target => showSearch(state, target, 1), async target => {
        const candidate = { ...state };
        await loadSearchPage(candidate, target);
        return !!(candidate.rows.length || candidate.hasMore);
      }) : undefined,
    statusRow: i => rows[i - 1]?.snippet ?? '',
    onPreviousPage: rows.length && state.page > 0 ? () => showSearch(state, state.page - 1, -1) : stay,
    onNextPage: rows.length && state.hasMore ? () => showSearch(state, state.page + 1, 1) : stay,
    onBack: () => leaveSearch(state),
    onPick: i => { if (rows[i - 1]) openSearchResult(state, i); },
  };
  return screen;
}
function leaveSearch(state: SearchState) {
  if (searching === state) searching = null;
  void Promise.resolve(showModule()).catch(e => diag((e as Error).message));
}
// Back from an opened result: this page again, as it was, cursor on the result.
function reshowSearch(state: SearchState) {
  searching = state;
  return show(searchScreen(state, state.cursor));
}
function openSearchResult(state: SearchState, i: number) {
  const row = state.rows[i - 1];
  if (!row) return;
  state.cursor = i;
  const results = current;
  void Promise.resolve(row.open(() => reshowSearch(state))).then(() => {
    const s = current;
    if (s && s !== results && s.kind === 'text' && s.reader && !s.voice) findFirst(s, state.query, row.miss);
  }).catch(e => diag((e as Error).message));
}

// The font page of the screen in front (Ctrl+Shift+F). It is the page the screen's own menu opens for its font row:
// a reader's Compare fonts, a module list's or News list's menu-font page; the HUD home has no font row of its own and
// uses the menu font (its Ctrl+, list is drawn in it). Going back or choosing returns to the same screen, as from the
// menu. Pages that are not a place for a font choice (the font page itself, voice pages, pickers, the compose
// pages) do nothing.
function openFontPage(s: Screen): boolean {
  if (composing || (s.kind === 'text' && (s.comparison || s.voice)) || (s.kind === 'list' && s.textPicker)) return false;
  if (s.kind === 'text' && s.hud) { void openListFonts(undefined, showHud); return true; }
  const actions = s.kind === 'text' && s.reader ? readerMenu(s) : s.menuActions ?? [];
  const action = actions.find(a => a.id === READER_FONT_ACTION || a.id === LIST_FONT_ACTION);
  if (!action) return false;
  void Promise.resolve(action.run()).catch(e => diag((e as Error).message));
  return true;
}

// Keys with Ctrl or Alt. Returns true when used.
function ideKey(ev: KeyboardEvent): boolean {
  const key = keyName(ev);
  const ctrl = ev.ctrlKey || ev.metaKey;
  const s = current;
  if (!s) return false;
  if (key === 'F3' && !ctrl && !ev.altKey) {
    if (s.kind === 'text' && s.reader instanceof DocReader && s.reader.matches.length && !finding) void stepDocumentMatch(s, s.reader, ev.shiftKey ? -1 : 1);
    else if (s.kind === 'text' && s.reader && (finding?.query || lastFind)) findNext(s, finding?.query || lastFind, ev.shiftKey ? -1 : 1);
    // A module list (2026-12-02): the next or previous row with the query, across pages.
    else if (s.kind === 'list' && s.module) listFindNext(ev.shiftKey ? -1 : 1);
    return true;
  }
  if (ev.altKey && !ctrl) {
    if (key === 'ArrowLeft') { historyStep(-1); return true; }
    if (key === 'ArrowRight') { historyStep(1); return true; }
    return false;
  }
  if (!ctrl || ev.altKey) return false;
  // Which Ctrl combinations reach the page (G2 1.0.82: Ctrl+Tab "does nothing"), in the phone log.
  diag(`Key: Ctrl+${ev.shiftKey ? 'Shift+' : ''}${key}`);
  const reader = s.kind === 'text' && s.reader && !s.voice && !s.comparison ? s : null;
  switch (key.length === 1 ? key.toLowerCase() : key) {
    case ',': void showActionMenu(); return true;
    case 'p': openFinder(ev.shiftKey ? tr('commandPaletteTitle') : tr('commandQuickOpenTitle'), ev.shiftKey ? commandItems(s) : quickOpenItems(), s); return true;
    case 'Tab':
      if (switcher && current === switcher) glassEvent(ev.shiftKey ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT);
      else void showRecent(ev.shiftKey ? recentPlaces.length - 1 : 1);
      return true;
    // Ctrl+E: the same recent list without holding Ctrl (j/k or arrows move, Enter opens).
    case 'e': void showRecent(1); return true;
    // Ctrl+F: find in a reader page, or (2026-12-02) in a module list.
    // Ctrl+Shift+F (Eugene, 2026-12-18: as Word and Excel open their Font dialog): the font page of this screen.
    case 'f':
      if (ev.shiftKey) { openFontPage(s); return true; }
      // Messaging (2026-12-18): Ctrl+F is the Search row, which filters as it is typed.
      if (s.kind === 'list' && s.module === 'chat' && s.chatSearch) focusChatSearch();
      else if (s.kind === 'list' && s.module) startListFind();
      else if (s.kind === 'text' && s.reader instanceof DocReader && s.reader.structure) {
        const doc = s.reader;
        startFind(query => documentFind(s, doc, query));
      } else startFind();
      return true;
    // Ctrl+I (2026-12-18; VS Code's and Cursor's inline AI chat): Ask AI for this screen, the long-press menu's row
    // (openAskAi). Where Ask AI is not offered, one line says so.
    case 'i':
      if (ev.shiftKey) return false;
      void openAskAi({ screen: s }).then(result => { if (typeof result === 'string' && current === s) askAiNotHere(s, result); })
        .catch(e => diag((e as Error).message));
      return true;
    // Ctrl+0: the HUD home (2026-12-11).
    case '0': void showHud(); return true;
    case '1': case '2': case '3': case '4': case '5': {
      const module = (['coding', 'email', 'chat', 'reader', 'ai'] as const)[Number(key) - 1];
      if (modules.includes(module)) void choosePhoneModule(module);
      return true;
    }
    // The bar's Settings button: the phone shows Settings (top of the page); the glasses stay.
    // Already on Settings: the module page, so the keyboard can leave without changing Ctrl+1..5.
    case '6':
      if (phone?.page?.() === 'settings') phone.showModulePage?.();
      else phone?.showSettings?.();
      return true;
    case 'Home': case 'End':
      if (reader) {
        const offset = reader.pageTarget ?? reader.offset ?? 0;
        const delta = key === 'Home' ? -offset : readerLayout(reader).length - 1 - offset;
        if (delta) flipReader(reader, delta);
      }
      return true;
    case 'r':
      if (reader) void refreshReader(reader);
      else if (s.kind === 'list' && s.module) s.menuActions?.find(action => action.id === 1001)?.run();
      return true;
    case 'n':
      if (activeModule === 'coding' && orcaAvailable) { enterPage('newSession'); void newSession(); }
      else if (activeModule === 'email' && !cheslyMailActive()) void startMailDraft('new');
      else if (s.kind === 'list' && s.module === 'ai') void startDefaultAiChat(() => { void aiHome(); });
      return true;
  }
  return false;
}

// Ctrl+, (Eugene, 2026-11-27: "so it's similar to typical IDEs like VS Code"): the actions of the
// glasses' long-press menu for this screen (reader: Font, Background, Extra dimming; home lists:
// Refresh, New Session, Usage) as a list on the glasses. The firmware popup itself cannot be opened
// by an app (SDK 0.0.16), and its system rows (Display off, Brightness, Close) are not listed here.
// Esc/double-click returns to the screen. A page an action opens (Font, Background, Extra dimming,
// New Session, Usage) goes back to this list, one layer at a time (Eugene, 2026-11-27), with the
// cursor on that action.
function canOpenActionMenu(s: Screen) {
  return !!s.menuActions?.length && !composing && !(s.kind === 'list' && s.textPicker)
    && !(s.kind === 'text' && s.voice && s !== marketDetailScreen);
}

function showActionMenu(origin: Screen | null = current, selected = 0): Promise<void> | undefined {
  const s = origin;
  if (!s || !canOpenActionMenu(s)) return;
  // A reader's labels name the current font and background: rebuild them, a page may have changed one.
  if (s.kind === 'text' && s.reader) s.menuActions = withKeysMenu(s, readerMenu(s));
  const redraw = s.kind === 'list' ? s.listRedraw : undefined;
  const actions = (s.menuActions ? withKeysMenu(s, s.menuActions) : []).map(action =>
    action.id === LIST_DIMMING_ACTION && s.kind === 'list' ? extraDimmingAction(LIST_DIMMING_ACTION, redraw ?? showModule) : action);
  if (!actions.length) return;
  const back = () => redraw ? redraw() : s.kind === 'list' && s.module ? showModule() : s.kind === 'text' && s.hud ? showHud() : show(s);
  if (s.kind === 'text') s.reading = true;
  let picked = false;
  return showTextPicker(s, actions.map(action => action.label), selected,
    // The action opens its own page straight from this list (G2 1.0.82: going back first flashed
    // the screen behind it). An action that opens nothing (Translate, Refresh) returns to the screen.
    i => {
      if (picked || !actions[i]) return;
      picked = true;
      if (s.kind === 'text') s.reading = false;
      const list = current;
      return Promise.resolve(actions[i].run(() => showActionMenu(s, i))).then(() => { if (current === list) return back(); }).catch(e => diag((e as Error).message));
    },
    () => { if (s.kind === 'text') s.reading = false; return back(); }, undefined, undefined, true);
}


// ?: the keys on the glasses; any key or gesture back returns (to the command palette when it
// opened the page: `up`). Page 2 (2026-12-15) lists the voice commands (voice-commands.ts): a swipe, Right or PgDn
// turns to it, Left or PgUp back; `voice` opens on it (wake-word 'commands').
function showKeys(up?: Up, voice = false) {
  const back = current;
  if (!back || composing || (back.kind === 'text' && back.voice)) return;
  if (back.kind === 'text') back.reading = true;
  // Returns the page change, so a spoken 'back' waits for it (2026-12-16: from a module list the list loads first, and
  // 'back' on this page reported "Could not run command" before it had mounted).
  const leave = (): Promise<unknown> => {
    if (up) return Promise.resolve(up()).catch(e => diag((e as Error).message));
    if (back.kind === 'list' && back.module) return Promise.resolve(showModule()).catch(e => diag((e as Error).message));
    if (back.kind === 'text') Object.assign(back, { reading: false });
    return show(back).catch(e => diag((e as Error).message));
  };
  return show({ kind: 'text', title: ' ', text: '', fine: smallFont, keysPage: true, keysVoice: voice, onBack: leave, onClick: leave });
}

// 'Keys and voice commands' in every long-press menu (Eugene, 2026-12-15: "can you make the ? menu appear in the
// context menu too?"): the '?' page, page 1 keys and page 2 voice commands. Back returns to the screen (or, from the
// Ctrl+, list, to that list: `up`). Appended last, so each screen's own actions keep their places; left out of
// pickers (their menus are their own rows), the '?' page itself, and a menu already at the firmware's item limit.
const KEYS_MENU_ACTION = 1099;
function withKeysMenu(s: Screen, actions: NonNullable<TextScreen['menuActions']>): NonNullable<TextScreen['menuActions']> {
  if (actions.some(action => action.id === KEYS_MENU_ACTION) || actions.length >= PAGE_LIMITS.menuItems) return actions;
  if ((s.kind === 'list' && s.textPicker) || (s.kind === 'text' && (s.keysPage || s.voice))) return actions;
  return [...actions, { id: KEYS_MENU_ACTION, label: tr('keysMenu'), run: (up?: Up) => showKeys(up) }];
}

// The Gmail key map outside text boxes. Returns true when the key was used.
// Arrow and paging keys by every name a WebView may report (Eugene on G2, 2026-11-27: Up/Down did
// nothing on the home list while j/k worked): the standard key, the old 'Up'/'Down' names, the
// physical code, or only the legacy keyCode.
const KEY_CODES: Record<number, string> = { 33: 'PageUp', 34: 'PageDown', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
const OLD_NAMES: Record<string, string> = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' };
function keyName(ev: KeyboardEvent): string {
  const key = ev.key;
  if (key && key !== 'Unidentified') return OLD_NAMES[key] ?? key;
  if (/^(?:Arrow(?:Up|Down|Left|Right)|Page(?:Up|Down))$/.test(ev.code ?? '')) return ev.code;
  return KEY_CODES[ev.keyCode] ?? key ?? '';
}
const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown']);
// Space hold threshold (Eugene, 2026-12-06: hold Space = the ring's hold). About 400 ms is past a
// normal page-turn tap and still feels like a deliberate hold; shorter and a quick Space would
// start talk/menus, longer and the hold feels late next to the ring.
const SPACE_HOLD_MS = 400;
// Space is armed on keydown; a short keyup pages, a timer past SPACE_HOLD_MS starts the ring hold
// through glassEvent(LONG_PRESS_*), and a lost key-up (blur, hide, another key) releases.
let spaceDown: { shift: boolean; held: boolean; timer: ReturnType<typeof setTimeout> } | null = null;

function clearSpaceDown(releaseHold: boolean) {
  if (!spaceDown) return;
  clearTimeout(spaceDown.timer);
  const held = spaceDown.held;
  spaceDown = null;
  if (releaseHold && held) glassEvent(OsEventTypeList.LONG_PRESS_RELEASE_EVENT);
}

function armSpaceDown(shift: boolean) {
  clearSpaceDown(true);
  const timer = setTimeout(() => {
    if (!spaceDown || spaceDown.held) return;
    spaceDown.held = true;
    glassEvent(OsEventTypeList.LONG_PRESS_EVENT);
  }, SPACE_HOLD_MS);
  spaceDown = { shift, held: false, timer };
}

function spaceShortPage(shift: boolean) {
  const s = current;
  if (s?.kind === 'text' && s.keysPage) { void turnKeysPage(s, !shift).catch(e => diag((e as Error).message)); return; }
  if (s?.kind === 'text' && s.reader && !s.voice && !s.comparison) flipReader(s, shift ? -1 : 1);
}

// The '?' screen has two pages: keys (1) and voice commands (2). Returns true when the page changed.
async function turnKeysPage(s: TextScreen, voice: boolean): Promise<boolean> {
  if (!s.keysPage || !!s.keysVoice === voice) return false;
  s.keysVoice = voice;
  if (current !== s) return false;
  return paintFine(s, 0);
}

// Finish the old cursor writes before the next page reuses the native containers.
function turnListPage(s: SessionMenuScreen, step: -1 | 1, mounted: Screen = s): Promise<boolean> {
  return trackWakePage(loadListPage(s, step, mounted));
}

async function loadListPage(s: SessionMenuScreen, step: -1 | 1, mounted: Screen): Promise<boolean> {
  const change = step < 0 ? s.onPreviousPage : s.onNextPage;
  if (!change || s.paging || (s.module && modulePending)) return false;
  s.paging = true;
  try {
    await sessionCursorWrites;
    if (current !== mounted) return false;
    await change();
    return current !== mounted;
  } catch (e) {
    if (wakeDispatching()) throw e;
    diag((e as Error).message);
    return false;
  } finally {
    s.paging = false;
  }
}

function turnGlassPage(s: Screen, step: -1 | 1, refreshAtEnd: boolean): boolean | Promise<boolean> {
  if (s.kind === 'list') return s.stepBoardLane ? s.stepBoardLane(step) : turnListPage(s, step);
  if (s.imageView) return moveImage(s, step);
  if (s.comparison) {
    moveComparison(s, step);
    return true;
  }
  if (s.sharePage) return moveSharePage(s, step);
  if (s.tickerView) return moveTickerPage(s, step);
  if (s.chatChoice !== undefined && s.reader instanceof ChatReader && !s.voice) return moveChatChoice(s, step);
  if (s.reader && !s.voice) return flipReader(s, step, refreshAtEnd);
  return false;
}

// The keys of the open module strip (2026-12-10): Left/Up/k/PageUp one module left, Right/Down/j/PageDown one right
// (the list keys and the page keys, as a swipe would), Enter or o picks, Esc, Backspace or u closes. false: not a
// strip key (the keydown handler then closes the strip and the key does what it does on the list).
function stripKey(screen: SessionMenuScreen, key: string): boolean {
  switch (key) {
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'k': moveListStrip(screen, -1); return true;
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': case 'j': moveListStrip(screen, 1); return true;
    case 'Enter': case 'o': pickListStrip(screen); return true;
    case 'Escape': case 'Backspace': case 'u': closeListStrip(screen); return true;
  }
  return false;
}

function gmailKey(ev: KeyboardEvent, s: Screen, glassEvent: (type: OsEventTypeList) => void): boolean {
  const key = keyName(ev);
  // An arrow whose keydown never reached the page arrives here on its keyup (the keydown handler takes the rest).
  if (s.kind === 'list' && stripOpen(s) && stripKey(s, key)) return true;
  if (key === 'n' && s.kind === 'text' && s.imageView?.image) {
    const view = s.imageView;
    view.invert = !(view.invert ?? view.image!.negative ?? view.image!.mean > 0.6);
    // The bridge redraws it (edges are found after the negative); an older bridge: the app inverts.
    if (view.image!.negative === undefined) void repaintImage(s);
    else { view.image = undefined; void loadImage(s); }
    return true;
  }
  const list = s.kind === 'list' ? s : null;
  const moduleList = list?.module ? list : null;
  const reader = s.kind === 'text' && s.reader && !s.voice && !s.comparison ? s : null;
  switch (key) {
    // Up/Down move one row on a list. Left/Right and PageUp/PageDown turn whole pages.
    case 'ArrowUp': glassEvent(OsEventTypeList.SCROLL_TOP_EVENT); return true;
    case 'ArrowDown': glassEvent(OsEventTypeList.SCROLL_BOTTOM_EVENT); return true;
    case 'ArrowLeft': case 'PageUp':
    case 'ArrowRight': case 'PageDown': {
      const step = key === 'ArrowLeft' || key === 'PageUp' ? -1 : 1;
      // Reader tab row: Left/Right switch tabs (Left back); PageUp/PageDown still page.
      const tabs = moduleList && listReaderTabs(moduleList);
      if (tabs && moduleList.selected === 1 && (key === 'ArrowLeft' || key === 'ArrowRight')) {
        if (!modulePending && !moduleList.paging) void selectReaderTab(stepReaderTab(tabs, readerTab, step));
        return true;
      }
      if (moduleList || reader || list?.stepBoardLane) void turnGlassPage(s, step, true);
      else glassEvent(step < 0 ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT);
      return true;
    }
    case 'j': case 'k':
      if (reader) openNeighbor(key === 'j' ? 1 : -1);
      else glassEvent(key === 'j' ? OsEventTypeList.SCROLL_BOTTOM_EVENT : OsEventTypeList.SCROLL_TOP_EVENT);
      return true;
    case 'Enter': case 'o': glassEvent(OsEventTypeList.CLICK_EVENT); return true;
    // Back. The keyboard never closes the app: on the HUD it does nothing; a page with no way back (a module list) shows
    // the HUD home (2026-12-11), whatever the start setting; any other page goes back as a double-click does.
    case 'Escape': case 'Backspace': case 'u':
      if (s.kind === 'text' && s.hud) return true;
      if (!s.onBack) { void showHud(); return true; }
      glassEvent(OsEventTypeList.DOUBLE_CLICK_EVENT);
      return true;
    // Space is armed on keydown / decided on keyup (short = page, held = ring hold); not here.
    case 'Tab': {
      const step = ev.shiftKey ? -1 : 1;
      if (moduleList && !modulePending) cycleModule(moduleList, step);
      else if (s.kind === 'text' && s.hud) stepHudBall(s, step);
      return true;
    }
    case '?': showKeys(); return true;
  }
  if (key === 'Delete') {
    if (ev.repeat || modulePending || s.kind === 'text' && s.voice) return true;
    if (s.onDelete) { void s.onDelete(); return true; }
  }
  const email = activeModule === 'email' && (!!moduleList || !!reader?.reader?.mail);
  if (!email) {
    if (key === 'r' && reader?.reader && !(reader.reader instanceof DocReader) && replyTarget?.thread?.panelReplyBlocked) {
      reader.reader.hold?.();
      return true;
    }
    if (key === 'r' && reader && replyTarget && !replyTarget.readOnly) { void startReplyDraft(); return true; }
    // '/' in a Coding session whose replies run slash commands (2026-12-03): the reply with '/' typed, and the picker.
    if (key === '/' && reader && replyTarget && !replyTarget.readOnly && slashOffered(replyTarget.thread, slashAgentsOffered)) {
      void startReplyDraft('/');
      return true;
    }
    return false;
  }
  if (cheslyMailActive()) {
    // Chesly Email (2026-12-18): Reply all only (r or a), with a Full access key and Allow replies. No compose,
    // forward, archive, star: the API has no call for them.
    const target = reader ? reader.reader!.mail : moduleList ? selectedMailThread(moduleList) : undefined;
    if ((key === 'r' || key === 'a') && target && chesly.canReply()) { void startMailDraft('replyAll', target); return true; }
    return false;
  }
  if (key === 'c') { void startMailDraft('new'); return true; }
  if (key === 'z') { void mailUndo(); return true; }
  const thread = reader ? reader.reader!.mail : moduleList ? selectedMailThread(moduleList) : undefined;
  if (!thread) return false;
  const actions: Record<string, () => unknown> = {
    r: () => startMailDraft('reply', thread), a: () => startMailDraft('replyAll', thread), f: () => startMailDraft('forward', thread),
    e: () => mailAction(thread, 'archive'), '#': () => mailAction(thread, 'trash'),
    U: () => mailAction(thread, 'unread'), I: () => mailAction(thread, 'read'),
    s: () => mailAction(thread, thread.starred ? 'unstar' : 'star'),
  };
  const actionKey = key === 'Delete' ? '#' : key;
  if (!Object.hasOwn(actions, actionKey)) return false;
  void actions[actionKey]();
  return true;
}

async function syncChatStatus(screen: TextScreen) {
  if (current !== screen) return;
  screen.fineLabel = undefined;
  try {
    await inputHint(true);
  } catch (e) { diag((e as Error).message); }
}

async function repaintChat(screen: TextScreen, position: 'page' | 'line' = 'page') {
  if (current === screen) await updateText(screen.title, screen.text, screen.openingOffset, position);
}

function moveChatChoice(screen: TextScreen, step: -1 | 1): boolean {
  const actions = chatPageActions(screen);
  if (actions.length < 2) {
    screen.chatChoice = undefined;
    void syncChatStatus(screen);
    return false;
  }
  const before = screen.chatChoice ?? 0;
  screen.chatChoice = (before + step + actions.length) % actions.length;
  void syncChatStatus(screen);
  return true;
}

function runChatAction(screen: TextScreen, source: ChatReader, action: ChatPageAction) {
  screen.chatChoice = undefined;
  source.clearNotice();
  if (action === 'transcribe') {
    const ids = pageVoiceIds(screen);
    if (ids.length && (chatFeatures.transcribe || cheslyChatActive())) void transcribeChat(screen, source, ids);
    return;
  }
  if (action === 'translate') {
    const ids = pageTranslatableIds(screen);
    if (ids.length) void translateChatOnDemand(screen, source, ids);
    return;
  }
  if (action === 'image') {
    openPageImage(screen, reason => {
      if (current === screen) {
        source.setFailure(tr('chatPhotoFailed', chatErrorReason(reason)), () => runChatAction(screen, source, 'image'));
        void syncChatStatus(screen);
      }
    });
    return;
  }
  if (action === 'link' && modules.includes('reader')) {
    const opening = openLinkFrom(screen, undefined, true);
    if (opening) {
      void opening.catch(e => {
        diag((e as Error).message);
        if (current === screen) {
          source.setFailure(tr('chatLinkFailed', chatErrorReason(e)), () => runChatAction(screen, source, 'link'));
          void syncChatStatus(screen);
        }
      });
    }
  }
}

async function transcribeChat(screen: TextScreen, source: ChatReader, ids: string[]) {
  screen.chatChoice = undefined;
  try {
    await source.transcribe(
      ids,
      async () => {
        try { await repaintChat(screen); }
        catch (e) { diag((e as Error).message); }
      },
      () => syncChatStatus(screen),
      failedIds => { if (current === screen) void transcribeChat(screen, source, failedIds); },
    );
    if (current === screen) {
      screen.menuActions = readerMenu(screen);
      await syncChatStatus(screen);
    }
  } catch (e) {
    diag((e as Error).message);
    source.setFailure(tr('chatTranscribeFailed', chatErrorReason(e)), () => { if (current === screen) void transcribeChat(screen, source, ids); });
    await syncChatStatus(screen);
  }
}

async function transcribeChatMenu(screen: TextScreen, source: ChatReader) {
  const ids = source.untranscribedIds(true, CHAT_TRANSCRIBE_CAP);
  if (!ids.length) return;
  source.clearNotice();
  if (current !== screen) await show(screen);
  if (current !== screen) return;
  await transcribeChat(screen, source, ids);
}

async function translateChat(screen: TextScreen, source: ChatReader) {
  try {
    if (await source.translate(undefined, () => syncChatStatus(screen), 'auto', () => { if (current === screen) void translateChat(screen, source); })) {
      await repaintChat(screen, 'line');
    }
  } catch (e) {
    diag((e as Error).message);
    source.setFailure(tr('chatTranslateFailed', chatErrorReason(e)), () => { if (current === screen) void translateChat(screen, source); });
    await syncChatStatus(screen);
  }
}

async function translateChatOnDemand(screen: TextScreen, source: ChatReader, ids: string[]) {
  screen.chatChoice = undefined;
  try {
    if (await source.translate(ids, () => syncChatStatus(screen), 'onDemand', () => { if (current === screen) void translateChatOnDemand(screen, source, ids); })) {
      await repaintChat(screen, 'line');
    }
  } catch (e) {
    diag((e as Error).message);
    source.setFailure(tr('chatTranslateFailed', chatErrorReason(e)), () => { if (current === screen) void translateChatOnDemand(screen, source, ids); });
    await syncChatStatus(screen);
  }
}

function openChatTranslatePicker(screen: TextScreen, up?: Up) {
  const choices: ChatTranslateChoice[] = ['off', ...chatTranslateTargets];
  const active = chatTranslateDisplay();
  const labels = choices.map(choice => {
    const name = choice === 'off' ? tr('extraDimmingOff') : LANG_NAMES[choice];
    return choice === active ? tr('aiEngineCurrent', name) : name;
  });
  const selected = Math.max(0, choices.indexOf(active));
  return showTextPicker(screen, labels, selected, i => {
    const choice = choices[i];
    if (!choice) return;
    void setChatTranslation(choice, screen).catch(e => diag((e as Error).message));
  }, up);
}

async function setChatTranslation(target: ChatTranslateChoice, returnScreen?: TextScreen) {
  const nextChoice = parseChatTranslate(target);
  chatTranslate = nextChoice;
  const store = prefs;
  chatTranslateWrites = chatTranslateWrites.then(async () => { await store.set(CHAT_TRANSLATE_KEY, nextChoice); })
    .catch(() => {});
  phone?.render();
  const screen = returnScreen ?? (current?.kind === 'text' && current.reader instanceof ChatReader ? current : null);
  if (screen && screen.reader instanceof ChatReader) {
    const source = screen.reader;
    source.clearNotice();
    source.clearOnDemand();
    screen.chatChoice = undefined;
    await readerWrites;
    if ((returnScreen ? current !== null : current === screen) && nextChoice === chatTranslate) {
      const next = { ...screen, ...source.content() };
      keepReaderLine(screen, next);
      Object.assign(screen, next);
      await show(screen);
      if (activeChatTranslateTarget() && current === screen) void translateChat(screen, source);
    }
  }
  await chatTranslateWrites;
}

// Restart live updates without rebuilding the mounted chat after a successful send.
function startReaderUpdates(screen: Screen | null): (() => Promise<void>) | undefined {
  stopPoll();
  clearInterval(statusAnimation);
  if (screen?.kind !== 'text' || !screen.reader?.coding) return;
  const t = screen.reader.coding;
  const ai = isAiHandle(t.handle);
  screen.statusStartedAt ??= Date.now();
  let animating = false;
  statusAnimation = setInterval(async () => {
    if (animating || current !== screen || screen.activityState !== 'working' || glassesAway()) return;
    animating = true;
    const label = readerStatus('working', screen.statusFrame = (screen.statusFrame || 0) + 1, Date.now() - screen.statusStartedAt!, ai);
    try {
      const accepted = await writePanel(label, () => current === screen && screen.activityState === 'working');
      if (accepted && current === screen) screen.activityLabel = label;
    } catch (e) { diag((e as Error).message); }
    finally { animating = false; }
  }, screen.fine ? 1000 : 200);
  let reading = false, checkingPhone = false;
  let lastReadOnly = t.readOnly;
  const readActivity = async () => {
    const chat = ai ? await aiDesk.detail(t.handle.slice(3)).catch(() => null) : null;
    const activity = ai ? { state: chat?.working ? 'working' : chat ? 'waiting' : 'unknown', elapsedSeconds: chat?.elapsedSeconds }
      : await api.activity(t.handle).catch(e => {
      diag(`Activity request failed: ${(e as Error).message}`);
      return { state: 'unknown', elapsedSeconds: null };
    });
    if (current === screen) {
      const readOnly = 'readOnly' in activity && typeof activity.readOnly === 'boolean' ? activity.readOnly : t.readOnly;
      const panelReplyBlocked = 'panelReplyBlocked' in activity && typeof activity.panelReplyBlocked === 'boolean'
        ? activity.panelReplyBlocked : t.panelReplyBlocked;
      if (t.readOnly !== readOnly || t.panelReplyBlocked !== panelReplyBlocked) {
        t.readOnly = readOnly;
        t.panelReplyBlocked = panelReplyBlocked;
        selectThread(t);
      }
      if (chat) showAiReplyFailure(chat);
    }
    return { chat, activity };
  };
  let activityRead: ReturnType<typeof readActivity> | undefined;
  const fetchActivity = () => activityRead ??= readActivity().finally(() => { activityRead = undefined; });
  const refreshPhone = async () => {
    if (reading || checkingPhone || current !== screen) return;
    checkingPhone = true;
    try {
      const { chat } = await fetchActivity();
      if (chat && current === screen) noteAiCalendar(t.handle.slice(3), chat, false);
    } finally { checkingPhone = false; }
  };
  const tick = async () => {
    if (reading || current !== screen) return;
    reading = true;
    const { chat, activity } = await fetchActivity();
    if (current !== screen) { reading = false; return; }
    if (screen.activityState !== activity.state) { screen.statusFrame = 0; screen.statusStartedAt = Date.now(); }
    screen.activityState = activity.state;
    const seconds = activity.state === 'working' ? activity.elapsedSeconds ?? null : null;
    const readOnlyChanged = lastReadOnly !== t.readOnly;
    lastReadOnly = t.readOnly;
    if (screen.reportedSeconds !== seconds || readOnlyChanged) {
      screen.reportedSeconds = seconds;
      try { await inputHint(); } catch (e) { diag((e as Error).message); }
      if (current !== screen) { reading = false; return; }
    }
    const label = readerStatus(activity.state, screen.statusFrame || 0, Date.now() - screen.statusStartedAt!, ai);
    if (screen.activityLabel !== label) {
      try {
        const accepted = await writePanel(label, () => current === screen);
        if (accepted && current === screen) screen.activityLabel = label;
      } catch (e) { diag((e as Error).message); }
    }
    if (current !== screen) { reading = false; return; }
    if (ai) {
      try {
        if (chat) {
          const model = aiStatusModel(chat);
          let statusChanged = false;
          if (model !== screen.aiModelLabel) {
            screen.aiModelLabel = model;
            const label = aiPanelModel(model);
            if (screen.model !== label) {
              screen.model = t.model = label;
              statusChanged = true;
            }
          }
          const sources = aiContextSources(chat);
          if (sources.join(',') !== (screen.aiSources ?? []).join(',')) {
            screen.aiSources = sources;
            statusChanged = true;
          }
          if (screen.aiDraftSaved !== (chat.draftSaved === true)) {
            screen.aiDraftSaved = chat.draftSaved === true;
            statusChanged = true;
          }
          if (statusChanged) {
            await inputHint();
            if (current !== screen) return;
          }
          const { text, openingOffset, aiAnswerIndex } = aiTranscript(chat);
          if (!screen.reading && text !== screen.text) {
            // The phone shows a streamed turn in history at the same index as its final answer.
            // Select its first page once and keep the current page as it grows.
            const newAnswer = aiAnswerIndex !== undefined && aiAnswerIndex > (screen.aiAnswerIndex ?? -1);
            const sameAnswer = aiAnswerIndex !== undefined && aiAnswerIndex === screen.aiAnswerIndex;
            const position = newAnswer ? 'response' : sameAnswer && !chat.pending && !chat.error ? 'page' : 'live';
            await updateText(screen.title, text, openingOffset, position, { aiAnswerIndex });
          }
          if (current === screen) noteAiCalendar(t.handle.slice(3), chat);
        }
      } catch (e) { diag((e as Error).message); }
      finally { reading = false; }
      return;
    }
    // Choice prompts live in the terminal UI, not saved chat. Check them even
    // when history is selected, without rebuilding or moving a paused reader.
    const snapshot = await api.thread(t.handle).catch(() => null);
    if (current !== screen) { reading = false; return; }
    syncPhoneTextChoices(t, snapshot?.menu, () => refreshReader(screen));
    if (snapshot && screen.choiceMenu?.id !== snapshot.menu?.id) {
      screen.choiceMenu = snapshot.menu;
      await inputHint().catch(e => diag((e as Error).message));
    } else if (snapshot?.menu) screen.choiceMenu = snapshot.menu; // same question: the PC's cursor and ticks may have moved
    if (screen.reading) { reading = false; return; }
    let r = await (screen.savedHistory ? api.history(t.handle) : Promise.resolve(snapshot)).catch(() => null);
    if (screen.savedHistory && (!r || !('source' in r) || !codingHistorySources.has(r.source || ''))) {
      r = snapshot;
      // Stay on live output after losing the verified saved-history association.
      if (r && current === screen) screen.savedHistory = false;
    }
    // A pending old-session read must never overwrite another screen or draft.
    if (r && current === screen && !screen.reading) {
      // A model switch mid-session updates the status row in place.
      const model = codingReaderModel(t.agent, snapshot?.model, 'model' in r ? r.model : undefined);
      if (model && model !== screen.model) {
        screen.model = model;
        // Native: the spinner image sits after the model name, and an image cannot
        // move without a rebuild. Small text redraws its status row.
        if (!screen.fine) { reading = false; await show(screen).catch(e => diag((e as Error).message)); return; }
        requestFineStatus(screen);
      }
      // An empty live tool frame must not erase the last public reply. Commit the conversation and
      // its pending reply together with the accepted draw so a rejected completion can be retried.
      const previous = screen.conversationText ?? '';
      const conversationText = r.text.trim() || previous;
      const start = latestResponseStart(conversationText);
      const changed = conversationText !== previous;
      const newReply = changed && (start !== latestResponseStart(previous) || !conversationText.startsWith(previous.slice(0, start)));
      const working = activity.state === 'working';
      const codingReplyPending = working && start >= 0 && (changed || !!screen.codingReplyPending);
      const showReply = start >= 0 && !screen.choiceMenu && !snapshot?.dialog &&
        (newReply || (!working && (changed || screen.codingReplyPending)));
      const text = [readerContent(conversationText, screen.choiceMenu, snapshot?.progress, working && codingShowsProgress(t, snapshot?.progress), tr('askTypeSomething'), tr('textChoiceHint')),
        snapshot?.dialog ? tr('askDialogUnreadable') : ''].filter(Boolean).join('\n');
      if (text && (text !== screen.text || changed || showReply)) {
        try { await updateText(screen.title, text, undefined, showReply ? 'response' : 'live', { conversationText, codingReplyPending }); }
        catch (e) { diag((e as Error).message); }
      }
    }
    reading = false;
  };
  readerPoll = { refresh: tick, refreshPhone };
  scheduleReaderPoll();
  return tick;
}

function history(t: Thread) {
  const previous = current;
  return guard(t.title, async () => {
    const r = await api.history(t.handle);
    if (current !== previous) return;
    const title = codingHistorySources.has(r.source || '') ? tr('conversationHistory') : tr('terminalOnly');
    const text = r.text || r.reason || tr('noOlderOutput');
    await show({ kind: 'text', title, text, tail: true, reader: { title, load: async () => ({ text }), coding: t, hold: () => { if (!t.readOnly) void record({ thread: t }, true); } },
      onBack: () => thread(t) });
  }, () => thread(t));
}

// The keyboard digits of the list on screen that numbers its rows (replies() below); valid only while `owner` is shown.
let choiceDigits: { owner: Screen | null; pick: (digit: number) => boolean } | null = null;
const textChoiceRow = (option: ChoiceOption) => `${option.value}. ${plainMarkdown(option.label)}`;
function replies(t: Thread, reader?: TextScreen) {
  return guard(t.title, async () => {
    const { menu } = await api.thread(t.handle);
    if (menu?.kind === 'text') {
      if (!reader || current !== reader) return;
      // A tap opens the list the user saw, even if a polling read races it.
      // Refresh the session first if the list now refers to a different reply.
      if (reader.choiceMenu?.id !== menu.id || t.readOnly || t.panelReplyBlocked) return thread(t, '', reader.onBack);
      const pick = (index: number) => guard(t.title, async () => {
        if (sending) return;
        sending = true;
        try {
          await show({ kind: 'text', title: t.title, text: tr('sending') });
          const result = await api.choice(t.handle, menu.id, menu.options[index].value);
          syncPhoneTextChoices();
          await thread(t, tr('inputSent', result.sent), reader.onBack);
        } finally { sending = false; }
      }, () => { void thread(t, '', reader.onBack); });
      const layout = listText === 'native' ? null : fineListLayout(listText);
      const measure = listText === 'native'
        ? (line: string) => new TextEncoder().encode(line).length <= 48 ? glassWidth(line) : Infinity
        : fineMeasure(listText);
      const width = layout ? layout.right - layout.itemX : BODY.width - glassWidth('> ') - 12;
      const rows = menu.options.map(o => clipToWidth(textChoiceRow(o), width, measure, '...'));
      return showTextPicker(reader, rows, 0, pick, undefined, tr('textChoices'), undefined, true, digit => {
        if (!menu.options[digit - 1]) return false;
        void pick(digit - 1);
        return true;
      });
    }
    if (menu) {
      // Claude Code's question dialog (kind 'ask'): '>' marks the PC's cursor, ticks for multiSelect, the
      // 'Type something' row opens the reply flow (askFreeText); the list opens on the PC's cursor.
      const ask = menu.kind === 'ask';
      const cursorRow = ask ? menu.options.findIndex(o => o.value === menu.highlighted) : -1;
      // The rows are numbered ('1. Index data'): the keyboard's digit picks the row with that number (ui-guards, 2026-12-18),
      // exactly as a tap on it does; the option's own page still asks for the confirming click.
      const pickRow = (i: number) => {
          const option = menu.options[i];
          if (!option) return;
          if (ask && option.freeText) { void askFreeText(t, menu, option); return; }
          const row = ask ? askOptionRow(option, null, tr('askTypeSomething')).trim() : `${option.value}. ${option.label}`;
          show({ kind: 'text', title: tr('chooseHint'),
            text: `${menu.question}\n\n${row}${option.description ? '\n' + option.description : ''}`,
            onBack: () => replies(t),
            onClick: () => guard(t.title, async () => {
              if (sending) return;
              sending = true;
              try {
                await show({ kind: 'text', title: t.title, text: tr('sending') });
                const result = await api.choice(t.handle, menu.id, option.value);
                await thread(t, tr('inputSent', result.sent));
              } finally { sending = false; }
            }, () => thread(t)),
          });
      };
      await show({
        kind: 'list', title: ask && menu.header ? menu.header : t.title,
        items: menu.options.map(o => ask ? askOptionRow(o, menu.highlighted, tr('askTypeSomething')) : `${o.value}. ${o.label}`),
        ...(cursorRow >= 0 ? { selected: cursorRow } : {}),
        onPick: pickRow,
        onBack: () => thread(t),
      });
      // The screen object the glasses now show (a pixel font wraps the list in its own object), keyed to this list only.
      choiceDigits = { owner: current, pick: digit => {
        const i = menu.options.findIndex(o => o.value === String(digit));
        if (i < 0) return false;
        pickRow(i);
        return true;
      } };
      return;
    }
    await thread(t, '', reader?.onBack);
  }, () => thread(t));
}

// 'Type something' in Claude Code's question dialog (worker coding-ask-dialog, 2026-12-11): the answer comes from the
// usual reply flow - hold (or click) to dictate and review on the glasses, or the phone's reply box (a Bluetooth
// keyboard types there) - and only the reviewed text goes to the bridge, which moves the PC's cursor to the
// free-text row, types it and checks the screen before Enter (bridge/orca.mjs chooseAsk). Nothing reaches the
// dialog before the review is confirmed; a changed question is refused by the bridge (menu-changed).
function askFreeText(t: Thread, menu: ChoiceMenu, option: ChoiceOption) {
  let failure = '';
  const send = async (text: string) => (await api.choice(t.handle, menu.id, option.value, text)).sent;
  const done = (sent: string) => { void thread(t, tr('inputSent', sent)); };
  const reply = async (text: string) => {
    try { done(await send(text)); failure = ''; return true; }
    catch (e) { failure = tr('askNotSent', (e as Error).message); return false; }
  };
  const dictate = (hold: boolean) => { void record({ reply, onResult: () => {} }, hold); };
  setReplyTarget({ key: `ask:${t.handle}:${menu.id}`, label: tr('askReplyTo', t.title), thread: t,
    send: async text => { done(await send(text)); } });
  // No `coding` on this source: the Coding reader polls the thread and would replace this page's text.
  const source = { title: tr('askTypeTitle'),
    load: async () => ({ text: `${menu.question}\n\n${tr('askTypeHint')}` }),
    statusText: () => failure, hold: () => dictate(true) };
  return guard(t.title, async () => {
    await openReader(source, () => { void replies(t); }, () => dictate(false));
  }, () => thread(t));
}

// Reuse upstream PCM and the bridge's transcription API. Snapshots are serialized and provisional;
// only the final text can be sent, once, to the captured terminal handle.
let recording: Uint8Array[] | null = null;
let cancelCapture: ((restorePage?: boolean) => void | Promise<void>) | null = null;
let voiceClosing: Promise<void> | undefined;
const MAX_REC_SEC = 60;

const WAKE_WORD_KEY = 'wake-word-enabled';
const WAKE_FOLLOW_UP_KEY = 'wake-follow-up';
// "Wait for a command": 3, 5 (default), 10 or 15 s after the cue (wake-word.ts parseWakeWait).
const WAKE_WAIT_KEY = 'wake-wait';
const WAKE_IDLE_ANIM_KEY = 'wake-idle-anim';
// The assistant's display name (assistant-name.ts; nothing saved = Krakora) and the advanced custom wake-word model
// (JSON WakeModelChoice; nothing saved = the built-in Okay Krakora model).
const WAKE_NAME_KEY = 'wake-name';
const WAKE_MODEL_KEY = 'wake-model';
let wakeModelChoice: WakeModelChoice | null = null;
let savedAssistantName = '';
const POWER_LEVEL_SOUND_KEY = 'power-level-sound';
const powerLevelSound = createPowerLevelSound(
  () => typeof window.AudioContext === 'function' ? new window.AudioContext() : undefined,
  line => powerSoundDiagnostic(line),
);
// Sound lines go to the phone diagnostics; during the 200M sequence also to the explosion log (and so the bridge log),
// so a G2 run shows when and why the sound stopped next to the phase lines.
function powerSoundDiagnostic(line: string) {
  diag(line, true, POWER_LEVEL_SOUND_KEY);
  if (powerSoundInExplosionLog) powerExplosionLog(line);
}
// From the sequence's build-up through its end phase (inclusive, so the final stop's reason is logged too).
let powerSoundInExplosionLog = false;
// Power level 200,000,000 (docs/power-explosion.md): overload, then the explosion, cancelled by 'exit', 'stop', 'back' or
// 'cancel' without the wake word, or a ring double-click. The sequence covers the glasses through the screen timeout's
// cover (screen-timeout.ts), so the app keeps painting its page underneath and that page comes back exactly.
const powerExplosionSound = createPowerExplosionSound(() => powerLevelSound.context(), powerSoundDiagnostic);
// Which sound plays when, from what the glasses have shown (power-level-explosion-sound.ts createPowerExplosionAudio).
const powerExplosionAudio = createPowerExplosionAudio(
  { start: () => powerLevelSound.start(POWER_LEVEL_MAX, POWER_BUILDUP_FRAME_MS), stopCommand: (fade, reason) => powerLevelSound.stopCommand(fade, reason) },
  powerExplosionSound,
);
const powerExplosion = createPowerExplosion({
  now: () => performance.now(),
  sleep: ms => new Promise(resolve => setTimeout(resolve, ms)),
  cover: layout => screenTimeout.cover(powerTakeoverPage(layout)),
  async write(layout, index, pixels) {
    const tile = TAKEOVER_TILES[layout][index];
    const result = await screenTimeout.coverImage(new ImageRawDataUpdate({ containerID: tile.containerID,
      containerName: tile.containerName, imageData: scaleGlassPixels(pixels, inkLevel) }));
    return result === ImageRawDataUpdateResult.success;
  },
  uncover: restore => screenTimeout.uncover(restore),
  phase: powerExplosionPhase,
  buildupFrame: index => powerExplosionAudio.buildupShown(index),
  shown: phase => powerExplosionAudio.shown(phase),
  cancelExternal() {
    cancelHudJarvisAnimations();
    void clearWakeCaption(true, true);
  },
  log: powerExplosionLog,
});
// Phase lines go to the phone diagnostics, the console and the bridge log, so a G2 run can be lined up with the
// bridge's [wake-word] capture lines (did the explosion sound reach the glasses microphone?).
function powerExplosionLog(line: string) {
  diag(line, true, 'power-explosion');
  console.info(line);
  if (!demoConnection) void api.diagPage(`[power-explosion] ${line}`).catch(() => {});
}

function powerTakeoverPage(layout: TakeoverLayout) {
  const tiles = TAKEOVER_TILES[layout];
  return new RebuildPageContainer({
    containerTotalNum: 1 + tiles.length,
    textObject: [new TextContainerProperty({ ...TAKEOVER_CAPTURE, content: ' ', textColor: 0, isEventCapture: 1 })],
    imageObject: tiles.map(tile => new ImageContainerProperty({ ...tile })),
  });
}

function powerExplosionPhase(phase: 'buildup' | 'explosion' | 'end', detail: { own: boolean; end?: string }) {
  powerExplosionLog(`Power level explosion: ${phase}${detail.end ? ` (${detail.end})` : ''}`);
  if (phase === 'buildup') {
    // One cancel-only window for the whole run, with no wake word (wake-word.ts openWindow).
    // The explosion's 10 s start when its first frame is on the glasses (up to POWER_FIRST_FRAME_GRACE_MS late).
    wakeWord.openWindow(performance.now() + POWER_BUILDUP_MS + (detail.own ? 0 : POWER_EXTERNAL_BUILDUP_GRACE_MS)
      + POWER_FIRST_FRAME_GRACE_MS + POWER_EXPLOSION_MS + 1000);
    powerSoundInExplosionLog = true;
    // Computing the 10 s of explosion samples takes a moment: after the first build-up frames are on their way.
    setTimeout(() => { if (powerExplosion.active()) powerExplosionAudio.prepare(); }, 400);
    powerExplosionAudio.phase(phase, detail);
    return;
  }
  if (phase === 'explosion') {
    // The build-up tone holds until the explosion's first frame is shown; then the boom starts (shown above).
    powerExplosionAudio.phase(phase, detail);
    // The HUD drew the build-up in its Jarvis panel: close it under the cover, so the restored page is the plain HUD.
    if (!detail.own) void clearWakeCaption(true, true);
    return;
  }
  powerExplosionAudio.phase(phase, detail);
  powerSoundInExplosionLog = false;
  wakeWord.closeWindow();
}

// Start the 200,000,000 sequence. ownBuildup false: the HUD's Jarvis panel animates the build-up and calls explode().
function beginPowerExplosion(ownBuildup: boolean) {
  if (powerExplosion.active()) return;
  void powerExplosion.begin(ownBuildup)?.then(end => powerExplosionLog(`Power level explosion ended: ${end}`));
}
const WAKE_UNDERSTANDING_KEY = 'wake-understanding';
let wakeUnderstanding: Understanding = 'local';
let wakeIntentReady = false;
let wakeJevReady = false;
let wakeJevKey: { saved: boolean; calls: number } | undefined;
let wakeJevField: KeyFieldHandle | undefined;
let wakeJevBusy = false;
let wakeJevReplacing = false;
let wakeJevError = false;
let wakeEnabled = false;
let wakeIdleAnimOn = true;
let wakeReady = false;
let wakeFollowUpReady = false;
let wakeFollowUpSeconds = parseWakeFollowUp(null);
// The paired bridge paces a wake capture by the wait (capabilities.wakeWait, bridges after 1.0.394).
let wakeWaitReady = false;
let wakeWaitSeconds = parseWakeWait(null);
let wakeFollowSeconds: number | undefined;
let wakeFollowCaptionTimer: ReturnType<typeof setTimeout> | undefined;
let wakeLastResult: { heard: string; result: string; until: number } | undefined;
let wakeGlassesForeground: 'foreground' | 'background' | 'exited' = 'foreground';
let wakeForegroundRevision = 0;
let wakePageActive = true;
let wakeLastPhoneVisible = document.visibilityState === 'visible';
let wakePhoneRecheck: ReturnType<typeof setInterval> | undefined;
type WakeTile = { id: number; name: string; x: number; y: number; w: number; h: number; base?: number[]; painted?: number[] };
type WakeText = { id: number; name: string; before: string; painted: string };
type WakeTarget = () => unknown;
type WakeListNumbers = { rows: Map<number, number>; tabs: Map<ReaderTab, number> };
const WAKE_LIST_HOME = { containerID: 9, containerName: 'jarvis-caption', xPosition: WAKE_HOME_LIST_NATIVE.x, yPosition: WAKE_HOME_LIST_NATIVE.y,
  width: WAKE_HOME_LIST_NATIVE.width, height: NATIVE_LINE + 1, content: ' ', paddingLength: 0, isEventCapture: 0 };
const WAKE_TEXT_HOME = { containerID: 9, containerName: 'jarvis-caption', xPosition: WAKE_HOME_TEXT_NATIVE.x, yPosition: WAKE_HOME_TEXT_NATIVE.y,
  width: WAKE_HOME_TEXT_NATIVE.width, height: NATIVE_LINE + 1, content: ' ', paddingLength: 0, isEventCapture: 0 };
// The native Jarvis popup (phase 3): a black bordered image behind a borderless text, both mounted unwritten.
const JARVIS_POPUP_BACKING = { containerID: 10, containerName: 'jarvis-pop-bg', xPosition: JARVIS_POPUP.x, yPosition: JARVIS_POPUP.y,
  width: JARVIS_POPUP.width, height: JARVIS_POPUP.height };
const JARVIS_POPUP_TEXT = { containerID: 11, containerName: 'jarvis-pop', xPosition: JARVIS_POPUP.x, yPosition: JARVIS_POPUP.y,
  width: JARVIS_POPUP.width, height: JARVIS_POPUP.height, content: ' ', paddingLength: JARVIS_POPUP_NATIVE.padding,
  borderWidth: 0, isEventCapture: 0 };const WAKE_RESULT_MS = 1500;
const WAKE_CHATTER_MS = 800;
type WakeCaption = {
  page: typeof glassesState.items; edits: WakeText[]; tiles?: WakeTile[];
  menuPowerFallbackRevision?: number;
  // The popup on screen (phase 3): pixel pages hold its frames in tiles; native pages hold whether the backing is written.
  popup?: { kind: 'pixel' | 'native'; view: JarvisView; backing?: boolean };
};
let wakeCaption: WakeCaption | undefined;
let wakeCaptionWrites = Promise.resolve();
let wakeCaptionTimer: ReturnType<typeof setTimeout> | undefined;
let wakeChatterTimer: ReturnType<typeof setTimeout> | undefined;
let wakeChatterUntil = 0;
const wakeReaderRows = new WeakMap<SessionColumns, { tabs: ReaderTab[]; selected: ReaderTab; counts: TabRowCounts; flags: Partial<PhoneOnly> }>();
let wakePrompt: { owner: Screen; module: GlassModule; page: typeof glassesState.items; tiles: WakeTile[]; texts: WakeText[]; targets: WakeTarget[];
  targetLabels: string[]; actionHint?: string; ringTarget?: number; manualPick?: boolean;
  writes: Promise<void>; dispatching?: boolean; closing?: boolean } | undefined;
type WakeChoice = { picker?: Screen; prompt: NonNullable<typeof wakePrompt>; timer?: ReturnType<typeof setTimeout>;
  run: (index: number, active: () => boolean) => Promise<boolean | void>; labels: string[] };
let wakeChoice: WakeChoice | undefined;
type WakePromptState = NonNullable<typeof wakePrompt>;
const understandingName = { local: 'Ollama', jev: 'Jev', 'jev-openrouter': 'Jev Router' };
let lastUnderstanding: { mode: ActiveUnderstanding; when: number; heard: string; ranking?: IntentRanking; failure?: IntentFailure } | undefined;

function wakeIntentProvider(mode: Understanding): IntentProvider | undefined {
  if (mode === 'local' && wakeIntentReady) return request => api.wakeIntent(intentMessages(request), request.choices.map(choice => choice.id));
  if (mode === 'jev-openrouter' && phoneAiAvailable()) return request => phoneAi.voiceIntent(request);
  if (mode === 'jev' && wakeJevReady && wakeJevKey?.saved) {
    const revision = connectionRevision;
    return async request => {
      const result = await api.wakeJev(request);
      if (revision === connectionRevision && wakeJevKey) {
        wakeJevKey.calls = Math.max(wakeJevKey.calls, result.calls);
        renderWakeJevKey();
      }
      return result.result ?? readIntentFailure(result) ?? null;
    };
  }
}

const phoneWakeAvailable = () => wakeUnderstanding === 'jev-openrouter' && !wakeReady && phoneAiAvailable()
  && !['off', 'bridge'].includes(phoneAi.transcriber ?? '');

function renderVoiceUnderstanding() {
  const local = document.getElementById('wake-understanding-local') as HTMLOptionElement | null;
  if (local) local.disabled = !wakeIntentReady;
  const select = document.getElementById('wake-understanding') as HTMLSelectElement | null;
  if (select) {
    const jev = select.querySelector?.<HTMLOptionElement>('option[value="jev"]');
    // The Even WebView's native picker can draw a radio for a disabled row.
    // Only put Jev in the select when the direct bridge supports it.
    if (wakeJevReady) {
      const option = jev ?? select.ownerDocument.createElement('option');
      option.value = 'jev';
      option.textContent = tr('wakeIntentJev');
      if (!jev) select.insertBefore(option, select.options[1] ?? null);
    } else jev?.remove();
    select.value = wakeUnderstanding === 'jev' && !wakeJevReady ? 'off' : wakeUnderstanding;
  }
  const unavailable = $('wake-jev-unavailable');
  if (unavailable) unavailable.hidden = wakeJevReady || wakeUnderstanding === 'jev-openrouter';
  const hint = $('wake-understanding-hint');
  if (hint) hint.textContent = tr(wakeUnderstanding === 'local'
    ? wakeIntentReady ? 'wakeIntentLocalHint' : 'wakeIntentLocalUnavailable'
    : wakeUnderstanding === 'jev-openrouter'
      ? phoneAiAvailable() ? 'wakeIntentJevRouterHint' : 'wakeIntentJevRouterKey'
      : wakeUnderstanding === 'jev' && wakeJevReady ? 'wakeIntentJevHint' : 'wakeIntentOffHint');
  const routerPrice = $('wake-jev-router-price');
  if (routerPrice) routerPrice.hidden = wakeUnderstanding !== 'jev-openrouter';
  renderLastUnderstanding();
  const talk = $('wake-phone-talk') as HTMLButtonElement | null;
  if (talk) {
    talk.hidden = !phoneWakeAvailable();
    talk.disabled = wakeWord.phase() !== 'idle' && wakeWord.phase() !== 'unavailable';
  }
}

function recordUnderstanding(mode: ActiveUnderstanding, heard: string, result: { ranking?: IntentRanking; failure?: IntentFailure }) {
  lastUnderstanding = { ...result, mode, when: Date.now(), heard: heard.trim().replace(/\s+/g, ' ').slice(0, 600) };
  renderLastUnderstanding();
}

function renderLastUnderstanding() {
  const row = $('wake-intent-last');
  if (!row) return;
  row.hidden = !lastUnderstanding;
  if (!lastUnderstanding) return;
  const { mode, when, heard, ranking, failure } = lastUnderstanding;
  const reasons = { 'missing-key': 'wakeIntentNoKey', invalid: 'wakeIntentInvalid', timeout: 'wakeIntentTimeout',
    unavailable: 'wakeIntentUnavailable', busy: 'wakeIntentBusy' } as const;
  const detail = failure ? failure.reason === 'http' ? `HTTP ${failure.status}` : tr(reasons[failure.reason])
    : ranking?.map(({ action, score }) => `${action ? wakeIntentLabel(action) : tr('wakeNotNavigation')} ${score}%`).join(' · ');
  const time = new Intl.DateTimeFormat(getLang(), { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(when);
  row.textContent = `${tr('wakeIntentLast')} · ${time} · ${understandingName[mode]} · “${heard}” · ${detail ?? tr('wakeIntentInvalid')}`;
}

function renderWakeJevKey() {
  const container = document.getElementById('wake-jev-key');
  const status = $('wake-jev-status');
  const visible = wakeUnderstanding === 'jev' && wakeJevReady;
  if (status) {
    status.hidden = !visible || !wakeJevError && !wakeJevKey?.saved;
    status.textContent = wakeJevError ? tr('wakeJevKeyError') : wakeJevKey?.saved ? tr('wakeJevCalls', wakeJevKey.calls) : '';
  }
  if (!container) return;
  container.hidden = !visible || !wakeJevKey && wakeJevBusy;
  if (!visible) return;
  if (!wakeJevField) {
    wakeJevField = createKeyField(container.ownerDocument, {
      onSave: key => { void updateWakeJevKey(key); },
      onRemove: () => { void updateWakeJevKey(null); },
      onReplace: () => { wakeJevReplacing = true; renderWakeJevKey(); wakeJevField?.focusInput(); },
      onCancel: () => { wakeJevReplacing = false; wakeJevError = false; renderWakeJevKey(); },
    });
    container.append(wakeJevField.root);
  }
  wakeJevField.update({
    saved: wakeJevKey?.saved === true, replacing: wakeJevReplacing, storedOnPc: true, canRemove: true,
    disabled: wakeJevBusy, inputId: 'wake-typesafe-key', autocomplete: 'off',
    placeholder: tr('wakeJevApiKey'), ariaLabel: tr('wakeJevApiKey'),
    labels: { saved: tr('keySaved'), savedOnPc: tr('keySavedOnPc'), save: tr('wakeJevSaveKey'),
      replace: tr('aiReplaceKey'), remove: tr('aiRemoveKey'), cancel: tr('cancel') },
  });
}

async function updateWakeJevKey(key?: string | null) {
  if (!wakeJevReady || wakeJevBusy || wakeUnderstanding !== 'jev') return;
  const revision = connectionRevision;
  wakeJevBusy = true;
  wakeJevError = false;
  if (key !== undefined) {
    wakeWord.interrupt();
    if (wakeChoice) void finishWakeChoice(wakeChoice, -1);
  }
  renderWakeJevKey();
  try {
    const result = await api.wakeJevKey(key);
    if (revision !== connectionRevision) return;
    if (typeof result.saved !== 'boolean' || typeof result.calls !== 'number') throw new Error('Invalid TypeSafe status');
    wakeJevKey = { saved: result.saved, calls: result.calls };
    wakeJevReplacing = false;
  } catch {
    if (revision === connectionRevision) wakeJevError = true;
  } finally {
    if (revision === connectionRevision) {
      wakeJevBusy = false;
      renderWakeJevKey();
    }
  }
}

const wakeHomeOn = () => wakeReady && wakeEnabled || phoneWakeAvailable()
  && ['command', 'transcribing', 'followup'].includes(wakeWord.phase());

function wakeListHeadLeft(text: string): string {
  if (!wakeHomeOn()) return text;
  const maxW = WAKE_LIST_HOME.xPosition - MENU_HEAD.xPosition - 6;
  return glassWidth(text) <= maxW ? text : clipToWidth(text, maxW, glassWidth);
}

function wakePixelButton(text: string, font: FineFont): string {
  if (!wakeHomeOn()) return text;
  const L = fineListLayout(font);
  const maxW = 162 - L.titleX;
  const measure = fineMeasure(font);
  return measure(text) <= maxW ? text : clipToWidth(text, maxW, measure);
}

function wakeCentered(text: string, width: number): string {
  const tw = glassWidth(text);
  const space = glassWidth(' ');
  const pad = Math.max(0, Math.floor((width - tw) / 2 / space));
  return ' '.repeat(pad) + text;
}

function wakeListHomeRoom(screen: Screen | null): number {
  const base = WAKE_LIST_HOME.width - 8;
  if (screen?.kind !== 'list') return base;
  const right = rightLabel(screen).trim();
  if (!right) return base;
  const rightStart = MENU_COUNT.xPosition + MENU_COUNT.width - 6 - glassWidth(right);
  return Math.max(120, Math.min(base, Math.floor(rightStart - WAKE_LIST_HOME.xPosition - 8)));
}

const hideListWakeHome = (screen: SessionMenuScreen) => screen.strip !== undefined || (!!screen.module && modulePending);

function writeWakeHome(item: MirrorState['items'][number] | undefined, content: string) {
  if (item?.kind !== 'text' || item.content === content) return true;
  return upgradeText(new TextContainerUpgrade({ containerID: item.id, containerName: item.name, content }));
}

// The full standby label where it fits, else the short one (wake-targets.ts standbyForRoom).
function wakeStandbyForRoom(maxPx: number, measure: (s: string) => number): string {
  return standbyForRoom(tr('wakeStandby'), tr('wakeStandbyShort'), maxPx, measure);
}
const wakeStandbyLabels = () => ({ full: tr('wakeStandby'), short: tr('wakeStandbyShort') });

function wakeInitialHomeContent(screen: Screen | null): string {
  if (!wakeHomeOn() || wakeWord.phase() !== 'listening' || !screen) return ' ';
  if (screen.kind === 'list') {
    if (hideListWakeHome(screen)) return ' ';
    const room = Math.min(256, wakeListHomeRoom(screen));
    return wakeCentered(wakeStandbyForRoom(room, glassWidth), room);
  }
  if (screen.kind === 'text' && screen.reader && !screen.fine && !screen.voice) {
    // Fixed bottom-middle column/pixel slot centered in WAKE_HOME_TEXT_SLOT_NATIVE (x216..360),
    // independent of left status/progress text length and right page counter.
    // Firmware advances, with 21 px for '…' (its Arial advance at 21 px is one em), so a cut label truly fits.
    const label = fitWithName(tr('wakeStandbyShort'), WAKE_HOME_TEXT_SLOT_NATIVE.width, text => glassTextWidth(text));
    const jarvisW = glassWidth(label);
    const targetX = WAKE_HOME_TEXT_SLOT_NATIVE.x + Math.floor((WAKE_HOME_TEXT_SLOT_NATIVE.width - jarvisW) / 2);
    const offset = Math.max(0, targetX - WAKE_TEXT_HOME.xPosition);
    return ' '.repeat(Math.floor(offset / glassWidth(' '))) + label;
  }
  return ' ';
}

function applyFineTextWakeHome(tiles: number[][], s: TextScreen, _page: number): number[][] {
  if (!wakeHomeOn() || wakeWord.phase() !== 'listening' || !s.fine || !s.reader) return tiles;
  return paintPixelTextWakeHome(tiles, s.fine, tr('wakeStandbyShort'), '', inkByte(INK_MAX), true, true);
}
let wakeCue: Promise<void> | undefined;
let wakeCueRevision = 0;
// The time each step of the current spoken command took after its transcript (ms), for the timing line.
let wakeWorkTimings: Record<string, number> = {};
function timeWakeWork<T>(stage: string, work: Promise<T>): Promise<T> {
  const start = performance.now();
  const done = () => { wakeWorkTimings[stage] = (wakeWorkTimings[stage] ?? 0) + performance.now() - start; };
  void work.then(done, done);
  return work;
}
const wakePageLoads = new Set<Promise<unknown>>();
let wakeHoldPending = false;
let wakeDictationRequests = 0;
let manualMicClosing = 0;
let micWrites = Promise.resolve<boolean>(true);

function trackWakePage<T>(work: Promise<T>): Promise<T> {
  wakePageLoads.add(work);
  const done = () => { wakePageLoads.delete(work); };
  void work.then(done, done);
  return work;
}

function wakeDeadline<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout>;
  const timed = new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error(message)), ms); });
  return Promise.race([work, timed]).finally(() => clearTimeout(timeout));
}

// Finish an in-flight wake open before closing its lease. Manual dictation
// waits for this queue before opening, then keeps its existing stop behavior.
function wakeMic(open: boolean) {
  const write = micWrites.then(() => wakeDeadline(open
    ? bridge.audioControl(true, AudioInputSource.Glasses) : bridge.audioControl(false), 2500, 'Microphone control timed out'))
    .catch(() => false);
  micWrites = write;
  return write;
}

function closeManualMic() {
  manualMicClosing++;
  return bridge.audioControl(false).catch(() => {}).finally(() => {
    manualMicClosing--;
    reconcileWakeWord();
  });
}

// The transcriber prompt when no screen is mounted yet (voice-funnel.ts): the module names and the always-valid commands,
// so the first utterance after the wake word is biased too. Free dictation (AI Chat text, mail replies) never uses it.
const WAKE_DEFAULT_COMMANDS: ReadonlySet<string> = new Set(['coding', 'email', 'chat', 'reader', 'ai', 'markets', 'hud', 'menu', 'recent', 'commands']);

const wakeWord = createWakeWord({
  mic: wakeMic,
  // The start packet names the custom model, if any; the bridge loads it for this lease (bridge/wake-word.mjs).
  packet: (id, action, pcm, options) => api.wakeWord(id, action, pcm, action === 'start' && wakeModelChoice
    ? { ...options, model: { path: wakeModelChoice.path, threshold: wakeModelChoice.threshold } } : options),
  transcribe: async (pcm, preview) => {
    await wakeCue;
    if (!wakeReady && !pcm.some(sample => sample !== 0)) return '';
    const prompt = wakeChoice ? wakeVocabulary(new Set(['stop']), wakeChoice.labels.length)
      : wakeVocabulary(wakePrompt ? wakeIntentScreen(wakePrompt).commands : WAKE_DEFAULT_COMMANDS, wakePrompt?.targets.length ?? 0);
    return (wakeReady ? (await api.transcribe(pcm, 'en', preview ? 1600 : 25_000, prompt)).text
      : await wakeDeadline(phoneAi.transcribe(pcm, prompt), 25_000, 'Phone transcription timed out')).trim();
  },
  followUpMs: () => wakeChoice ? 12_000 : wakeFollowUpReady ? wakeFollowUpSeconds * 1000 : 0,
  waitMs: () => wakeWaitReady ? wakeWaitSeconds * 1000 : 0,
  followTick: updateWakeFollowCaption,
  caption: text => {
    const ready = wakeCue;
    void ready?.then(() => {
      if (ready === wakeCue && wakePrompt && (wakeWord.phase() === 'command' || wakeWord.phase() === 'followup')) void showWakeCaption({ phase: 'heard', words: text });
    }).catch(() => {});
  },
  phaseChanged: wakePhaseChanged,
  command: runWakeCommand,
  error: error => diag(`Wake word: ${(error as Error).message}`, true, 'wake-word'),
  watchdog: () => {
    const line = 'Wake word: no microphone audio, reopening';
    diag(line, true, 'wake-word');
    console.info(line);
  },
  // One line per command, also in the bridge log (2026-12-16): the wake stages from wake-word.ts, then the work the
  // command did (wakeWorkTimings: understand) and the transcript.
  timing: (command, stages, heard) => {
    const line = wakeTimingLine(command, stages, wakeWorkTimings, heard);
    const logged = wakeTimingLine(command, stages, wakeWorkTimings, heard, false);
    wakeWorkTimings = {};
    diag(line, true, 'wake-word-timing');
    console.info(line);
    if (!demoConnection) void api.diagPage(logged).catch(() => {});
  },
});
const wakeBattery = createWakeBattery(async () => {
  const before = glassesStatus;
  const [info, levels] = await Promise.all([glassesTransport.getDeviceInfo().catch(() => undefined), hudBatteries()]);
  const level = info?.status?.batteryLevel;
  // A newer status event takes precedence over a slow response to the poll.
  const glasses = before === glassesStatus && info?.model !== DeviceModel.Ring1
    && typeof level === 'number' && level >= 0 && level <= 100 ? level : glassesStatus?.batteryLevel ?? levels.glasses;
  return { glasses, phone: levels.phone };
}, renderWakeBattery);

const BATTERY_LOG_KEY = 'battery-log-enabled';
const batteryStore = createBatteryStore();
const batteryScope = () => prefs === demoPrefs ? 'demo' : 'samples';
let batteryDevice: { status: DeviceStatus; time: number } | undefined;
let batteryPhone: Promise<BatteryLike | null> | undefined;
let batteryPhoneStatus: BatteryLike | null = null;
let batteryLogWriteFailed = false;
let batteryLogViewRevision = 0;

function readBatteryPhone() {
  return batteryPhone ??= phoneBatteryApi()?.getBattery().catch(() => null) ?? Promise.resolve(null);
}

const batteryLog = createBatteryRecorder({
  snapshot: () => {
    const status = batteryDevice?.status;
    const phase = wakeWord.phase();
    const disconnected = wakeGlassesDisconnected(status);
    return {
      foreground: wakeGlassesForeground === 'foreground' && current !== null && !disconnected,
      jarvis: wakeEnabled,
      listening: phase === 'listening' || phase === 'followup',
      visible: document.visibilityState === 'visible' && wakePageActive,
      worn: status?.isWearing ?? null,
      charging: status?.isCharging ?? null,
      inCase: status?.isInCase ?? null,
      glasses: batteryDevice && Date.now() - batteryDevice.time <= BATTERY_SAMPLE_MS && !disconnected
        ? batteryPercent(status?.batteryLevel) : null,
      phone: batteryPercent(batteryPhoneStatus ? batteryPhoneStatus.level * 100 : null),
    };
  },
  refresh: async active => {
    // A recent push provides the reading without another SDK request. A
    // quiet host may only return a fresh level when asked for device info.
    const before = batteryDevice;
    if (before && Date.now() - before.time < BATTERY_SAMPLE_MS
      && (batteryPercent(before.status.batteryLevel) !== null || wakeGlassesDisconnected(before.status))) return;
    const info = await glassesTransport.getDeviceInfo().catch(() => undefined);
    if (active() && batteryDevice === before && info?.status && info.model !== DeviceModel.Ring1) {
      batteryDevice = { status: info.status, time: Date.now() };
    }
  },
  save: (scope, sample) => {
    void batteryStore.append(scope, sample).then(() => {
      batteryLogWriteFailed = false;
      void renderBatteryLog();
    }, () => {
      batteryLogWriteFailed = true;
      void renderBatteryLog();
    });
  },
});

function setBatteryLog(enabled: boolean) {
  const toggle = $('battery-log-enabled');
  if (!toggle) return;
  toggle.checked = enabled;
  batteryLog.configure(enabled, batteryScope());
  if (enabled) void readBatteryPhone().then(status => {
    batteryPhoneStatus = status;
    batteryLog.observe();
  });
  void renderBatteryLog();
}

async function renderBatteryLog() {
  const details = document.querySelector?.<HTMLDetailsElement>('#phone-diagnostics');
  if (!details?.open) return;
  const revision = ++batteryLogViewRevision;
  const scope = batteryScope();
  const samples = await batteryStore.read(scope).catch(() => null);
  if (revision !== batteryLogViewRevision || batteryScope() !== scope || !details.open) return;
  const status = tr(batteryLog.enabled() ? 'batteryLogOn' : 'batteryLogOff');
  const result = $('battery-log-summary');
  const copy = $('battery-log-copy');
  $('battery-log-status').textContent = status;
  $('battery-log-copy-status').textContent = '';
  $('battery-log-copy-text').hidden = true;
  copy.disabled = !samples?.length;
  if (!samples || batteryLogWriteFailed) {
    result.textContent = tr('batteryLogStorageError');
    copy.disabled = true;
    return;
  }
  const totals = summarizeBatteryLog(samples);
  const decimal = new Intl.NumberFormat(getLang(), { maximumFractionDigits: 2 });
  const labels = { listening: 'batteryLogListening', open: 'batteryLogOpen', away: 'batteryLogAway' } as const;
  result.textContent = BATTERY_GROUPS.map(group => {
    const { hours, rate, lowConfidence } = totals[group];
    const data = tr('batteryLogHours', decimal.format(hours));
    const estimate = rate === null ? tr('batteryLogInsufficient') : tr('batteryLogRate', decimal.format(rate));
    return `${tr(labels[group])}\n${estimate} · ${data}${lowConfidence && rate !== null ? ` · ${tr('batteryLogLowConfidence')}` : ''}`;
  }).join('\n\n');
}

async function copyBatteryLog() {
  const output = document.querySelector<HTMLTextAreaElement>('#battery-log-copy-text')!;
  output.value = [tr('batteryLogTitle'), $('battery-log-status').textContent, $('battery-log-summary').textContent, tr('batteryLogMethod')].join('\n');
  const status = $('battery-log-copy-status');
  try {
    await navigator.clipboard.writeText(output.value);
    status.textContent = tr('batteryLogCopied');
  } catch {
    output.hidden = false;
    output.focus();
    output.select();
    status.textContent = tr('batteryLogSelected');
  }
}

function wakeForeground() {
  return !wakeForegroundPause();
}
function wakeForegroundPause(): Key | undefined {
  if (wakeGlassesForeground === 'exited') return 'wakePausedAppClosed';
  if (document.visibilityState !== 'visible') return 'wakePausedPhoneHidden';
  if (!wakePageActive) return 'wakePausedPageHidden';
  if (wakeGlassesForeground === 'background') return 'wakePausedGlassesBackground';
}
function setWakeGlassesForeground(state: typeof wakeGlassesForeground, cause: string) {
  if (wakeGlassesForeground === state) return;
  wakeGlassesForeground = state;
  hudHome.feed.syncLive();
  diag(`Wake word foreground: glasses ${state} (${cause})`, true);
}
function confirmWakeForeground(cause: string, revision = wakeForegroundRevision) {
  // An in-flight write can acknowledge the old page after the glasses left it.
  // A real exit ends the session even if the host drains more input or writes.
  if (revision !== wakeForegroundRevision || wakeGlassesForeground !== 'background') return;
  setWakeGlassesForeground('foreground', cause);
  reconcileWakeWord(cause);
}
function setWakePageActive(active: boolean, cause: string) {
  if (wakePageActive === active) return;
  wakePageActive = active;
  hudHome.feed.syncLive();
  diag(`Wake word foreground: page ${active ? 'shown' : 'hidden'} (${cause})`, true);
}
function refreshWakePhoneForeground(cause: string, pageShown = false) {
  const visible = document.visibilityState === 'visible';
  const visibilityChanged = wakeLastPhoneVisible !== visible;
  wakeLastPhoneVisible = visible;
  // A visible reading alone after pagehide can be stale. Require a new visible
  // edge or direct evidence from the phone page before clearing that pause.
  const pageResumed = !wakePageActive && visible && cause !== 'pagehide' && (visibilityChanged || pageShown);
  if (pageResumed) wakePageActive = true;
  if (visibilityChanged || pageResumed) {
    hudHome.feed.syncLive();
    const state = visibilityChanged ? `phone ${visible ? 'visible' : 'hidden'}` : 'page shown';
    diag(`Wake word foreground: ${state} (${cause})`, true);
  }
}
function checkWakePhoneInteraction(event: Event) {
  if (!event.isTrusted) return;
  const onStatus = event.target === $('wake-status');
  if (!onStatus && wakeLastPhoneVisible === (document.visibilityState === 'visible') && wakePageActive) return;
  reconcileWakeWord(onStatus ? 'status tap' : event.type, true);
}
function wakeGlassesDisconnected(status = glassesStatus) {
  return status?.connectType === DeviceConnectType.Connecting || status?.connectType === DeviceConnectType.Disconnected
    || status?.connectType === DeviceConnectType.ConnectionFailed;
}
function wakePauseReason(): Key | undefined {
  if (wakeGlassesDisconnected()) return 'wakePausedDisconnected';
  const foregroundPause = wakeForegroundPause();
  if (foregroundPause) return foregroundPause;
  if (glassesStatus?.isWearing === false) return 'wakePausedNotWorn';
  if (!current || glassesAway()) return 'wakePausedGlasses';
  if (holding || wakeHoldPending || wakeDictationRequests || manualMicClosing || recording || cancelCapture || composing
    || (current.kind === 'text' && current.voice)) return 'wakePausedBusy';
}
function reconcileWakeWord(cause = 'foreground check', pageShown = false) {
  refreshWakePhoneForeground(cause, pageShown);
  if (headMotionSession && motionPause(headMotionSession.mounting)) {
    const previous = stopHeadMotionTest();
    if (previous) current = headMotionRestore = previous;
  }
  if (headMotionRestore && !motionPause()) {
    const previous = headMotionRestore;
    headMotionRestore = undefined;
    if (current === previous) resumeHeadMotionPage(previous);
  }
  syncHeadMotionHud();
  const pause = wakePauseReason();
  const allowed = wakeEnabled && wakeReady && !pause;
  wakeWord.update(allowed);
  if (pause && !wakeReady && wakeWord.phase() !== 'idle') wakeWord.interrupt();
  if (wakeChoice && pause) void finishWakeChoice(wakeChoice, -1);
  if (wakeEnabled && wakeReady && (pause === 'wakePausedPhoneHidden' || pause === 'wakePausedPageHidden')) {
    wakePhoneRecheck ??= setInterval(() => {
      if (wakeLastPhoneVisible !== (document.visibilityState === 'visible')) reconcileWakeWord('paused timer');
    }, 2000);
  } else if (wakePhoneRecheck !== undefined) {
    clearInterval(wakePhoneRecheck);
    wakePhoneRecheck = undefined;
  }
  const mode = wakeBattery.mode();
  if ((mode === 'on' && !allowed) || (mode === 'off' && (wakeEnabled || !wakeForeground() || wakeGlassesDisconnected() || glassesAway()))) {
    wakeBattery.interrupt();
  }
  renderWakeStatus();
  syncHudIrisLoops();
}

// The Settings command list: every phrase the matcher accepts (WAKE_COMMAND_PHRASES and the answer forms).
function renderWakeCommandList() {
  const wakeCommands = document.getElementById('wake-command-list');
  if (wakeCommands) wakeCommands.textContent = [...WAKE_COMMAND_PHRASES, ...Object.values(WAKE_NUMBER_PHRASES), ...Object.values(ASK_AI_PHRASES), ...Object.values(JARVIS_ANSWER_PHRASES)].join(' · ');
}

// One name for every string: the saved display name (or Krakora) and the phrase of the model in use (the custom
// model's, or "Okay Krakora"). repaint: after a change in Settings, relabel the phone and the glasses.
function applyAssistantIdentity(repaint: boolean) {
  // An empty saved name is the default (never "keep the current one": clearing the field must restore Krakora).
  setAssistantIdentity({ name: savedAssistantName || DEFAULT_ASSISTANT_NAME, phrase: wakeModelChoice?.phrase ?? DEFAULT_WAKE_PHRASE });
  const name = document.getElementById('wake-name') as HTMLInputElement | null;
  if (name && document.activeElement !== name) name.value = savedAssistantName;
  // The placeholders show the defaults from assistant-name.ts, the one place the built-in name and phrase are set.
  if (name) name.placeholder = DEFAULT_ASSISTANT_NAME;
  const phrasePlaceholder = document.getElementById('wake-model-phrase') as HTMLInputElement | null;
  if (phrasePlaceholder) phrasePlaceholder.placeholder = DEFAULT_WAKE_PHRASE;
  const path = document.getElementById('wake-model-path') as HTMLInputElement | null;
  const phrase = document.getElementById('wake-model-phrase') as HTMLInputElement | null;
  const threshold = document.getElementById('wake-model-threshold') as HTMLInputElement | null;
  if (path && document.activeElement !== path) path.value = wakeModelChoice?.path ?? path.value;
  if (phrase && document.activeElement !== phrase) phrase.value = wakeModelChoice?.phrase ?? phrase.value;
  if (threshold && document.activeElement !== threshold) threshold.value = wakeModelChoice ? wakeModelChoice.threshold.toFixed(2) : threshold.value;
  if (!repaint) return;
  applyPage();
  renderWakeStatus();
  const owner = current;
  if (owner && wakeHomeOn()) void show(owner, false, true).catch(error => diag((error as Error).message));
}

// The advanced slot: an empty path returns to the built-in model; an invalid one is kept in the field, flagged and not
// used. A change restarts listening so the bridge loads the new model on the next lease.
function saveWakeModel() {
  const path = ($('wake-model-path').value ?? '').trim();
  const invalid = !!path && !isWakeModelPath(path);
  const note = document.getElementById('wake-model-invalid');
  if (note) note.hidden = !invalid;
  if (invalid) return;
  const next: WakeModelChoice | null = path ? {
    path, phrase: cleanWakePhrase($('wake-model-phrase').value), threshold: clampWakeThreshold($('wake-model-threshold').value),
  } : null;
  if (JSON.stringify(next) === JSON.stringify(wakeModelChoice)) return;
  wakeModelChoice = next;
  void prefs.set(WAKE_MODEL_KEY, next ? JSON.stringify(next) : '').catch(error => diag((error as Error).message));
  applyAssistantIdentity(true);
  if (wakeWord.phase() !== 'idle') {
    wakeWord.update(false);
    reconcileWakeWord('wake model changed');
  }
}

function renderWakeStatus() {
  renderVoiceUnderstanding();
  batteryLog.observe();
  const phase = wakeWord.phase();
  const manual = phoneWakeAvailable() && phase !== 'idle';
  const listening = phase === 'listening' || phase === 'followup';
  const statusText = phase === 'followup'
    ? (wakeFollowSeconds !== undefined ? wakeFollowLabel(wakeFollowSeconds) : tr('wakeFollowNext'))
    : tr('wakeStandby');
  const badge = $('wake-indicator');
  if (badge) {
    badge.hidden = !listening && phase !== 'command' && phase !== 'transcribing';
    badge.textContent = listening ? statusText
      : tr(phase === 'command' ? 'wakeAwake' : 'transcribing');
  }
  const note = $('wake-status');
  if (note) {
    note.hidden = !wakeEnabled && !manual;
    note.classList.toggle('wake-alert', phase === 'unavailable' || wakeEnabled && !manual && (!wakeReady || phase === 'idle'));
    note.textContent = listening ? statusText : tr(!wakeReady && !manual || phase === 'unavailable' ? 'wakeUnavailable'
      : phase === 'command' ? 'wakeAwake'
      : phase === 'transcribing' ? 'transcribing' : phase === 'starting' ? 'connConnecting' : wakePauseReason() ?? 'wakePaused');
  }
  renderWakeBattery();
}

function renderWakeBattery() {
  const button = $('wake-battery-toggle');
  if (!button) return;
  const running = wakeBattery.mode();
  button.textContent = tr(running ? 'wakeBatteryStop' : 'wakeBatteryStart');
  button.disabled = !running && (!wakeForeground() || wakeGlassesDisconnected() || glassesAway()
    || (wakeEnabled && wakeWord.phase() !== 'listening'));
  if (!wakeBattery.results.size) return;
  const fmt = new Intl.NumberFormat(getLang(), { maximumFractionDigits: 2 });
  const lines: string[] = [];
  const samples: string[] = [];
  for (const [mode, run] of wakeBattery.results) {
    const label = tr(mode === 'on' ? 'hudNightModeOn' : 'hudNightModeOff');
    const rate = (device: 'glasses' | 'phone') => {
      const value = batteryRate(run.samples, device);
      return value === null ? '—' : `${fmt.format(value)}%/h`;
    };
    lines.push(tr('wakeBatteryResult', label, rate('glasses'), rate('phone'))
      + (run.interrupted ? ` · ${tr('wakeBatteryInterrupted')}` : ''));
    for (const sample of run.samples) {
      samples.push(tr('wakeBatteryResult', `${new Date(sample.time).toISOString()} · ${label}`,
        sample.glasses === null ? '—' : `${sample.glasses}%`, sample.phone === null ? '—' : `${sample.phone}%`));
    }
  }
  const summary = $('wake-battery-summary');
  const log = $('wake-battery-log');
  summary.textContent = lines.join(' • ');
  log.hidden = !samples.length;
  log.textContent = samples.join('\n');
}

function wakeHead(value: string, number?: number) {
  if (!number) return value;
  return value.startsWith('[') ? value.replace('[', `[${number} `) : `${number} ${value}`;
}

function wakeRowTitle(screen: SessionMenuScreen, row: number, title: string, numbered?: WakeListNumbers) {
  if (!numbered) return title;
  const tabs = row === 1 && screen.columns && wakeReaderRows.get(screen.columns[0]);
  if (tabs && numbered.tabs.size) {
    return buildReaderTabRow(tabs.tabs, screen.readerTabChoice ?? tabs.selected, tabs.counts,
      screen.fine ?? 'native', tabs.flags, screen.readerTabChoice !== undefined, numbered.tabs);
  }
  const number = numbered.rows.get(row);
  return number ? `${number}. ${title}` : title;
}

function wakeListNumbers(screen: SessionMenuScreen, add: (run: WakeTarget, label?: string) => number): WakeListNumbers {
  const numbered: WakeListNumbers = { rows: new Map(), tabs: new Map() };
  const tabs = screen.columns && wakeReaderRows.get(screen.columns[0]);
  const addTabs = () => {
    if (!tabs) return;
    for (const tab of tabs.tabs) numbered.tabs.set(tab, add(() => {
      closeReaderTabStrip(screen);
      if (tab !== readerTab) return selectReaderTab(tab);
    }, tab));
  };
  if (screen.readerTabChoice !== undefined) { addTabs(); return numbered; }
  const first = !screen.fine && screen.compat && plainList(screen) ? plainListStart(screen.selected ?? 0) : 0;
  const rows = (screen.dimmingSaved !== undefined || screen.twoColLeftRows !== undefined) ? screen.items.length
    : screen.fine ? fineListLayout(screen.fine).rows
    : first || plainList(screen) ? plainListRows : 10;
  for (let row = first; row < Math.min(first + rows, screen.items.length); row++) {
    if (row === 1 && tabs) {
      addTabs();
      continue;
    }
    if (!listRowSelectable(screen, row) || (row === 0 && screen.pickHead && !screen.module) ||
        (row === screen.items.length - 1 && screen.statusRow)) continue;
    if (row === 0 && screen.module && modules.length < 2) continue;
    // Settings and picker labels are app UI. A session, document or mail title can be private.
    numbered.rows.set(row, add(() => pickGlassListRow(screen, row), row === 0 ? 'Module picker' : undefined));
  }
  return numbered;
}

function wakeNativeText(screen: SessionMenuScreen, numbered: WakeListNumbers): [string, string][] {
  if (screen.compat) {
    if (screen.twoColLeftRows !== undefined) {
      return [
        [BODY.containerName, twoColColumnText(screen, 0, screen.selected, numbered)],
        [PICKER_RIGHT.containerName, twoColColumnText(screen, 1, screen.selected, numbered)],
      ];
    }
    return [[BODY.containerName, compatibilityText(screen, screen.selected, numbered)]];
  }
  const result: [string, string][] = [];
  if (numbered.rows.has(0)) result.push([HEAD.containerName, wakeHead(screen.pickHead ?? rowZeroText(screen), numbered.rows.get(0))]);
  if (numbered.rows.size || numbered.tabs.size) result.push([BODY.containerName,
    menuNativeText(shownColumns(screen).map((row, i) => ({ ...row, title: wakeRowTitle(screen, i + 1, row.title, numbered) })))]);
  return result;
}

function wakeHudTiles(tiles: number[][], add: (run: WakeTarget, label?: string) => number) {
  const { report } = hudHome.frame(inkLevel);
  const rail = report.slots.find(slot => slot.kind === 'modules');
  if (!rail) return tiles;
  const labels = hudHome.data().modules as string[];
  const [left, top, right, bottom] = rail.box;
  const vertical = (bottom - top) > (right - left);
  const step = (vertical ? bottom - top : right - left) / modules.length;
  const marks = modules.map((module, i) => {
    const target = report.texts.find(text => text.slot === rail.id && text.text === labels[i]);
    const y0 = target?.y0 ?? (vertical ? top + step * i : top);
    const y1 = target?.y1 ?? (vertical ? top + step * (i + 1) : bottom);
    if (vertical) {
      return { number: add(() => openFromHud(module), module), x: right + 8, y: Math.round((y0 + y1) / 2 - 7) };
    }
    const x = target ? (target.x0 + target.x1) / 2 : left + step * (i + 0.5);
    return { number: add(() => openFromHud(module), module), x, y: y0 >= 16 ? y0 - 15 : y1 + 3 };
  });
  const night = hudHome.isNight();
  const ink = night || inkLevel <= HUD_CRISP_START ? hudMaskInk(inkLevel, night) : glassPixels([255])[0];
  return markWakeTiles(tiles, marks, ink);
}

function wakeTextActions(screen: TextScreen, add: (run: WakeTarget, label?: string) => number) {
  const labels: string[] = [];
  const addAction = (label: string, run: WakeTarget) => labels.push(`${add(run, label)} ${label}`);
  const reader = screen.reader;
  const actions = reader instanceof ChatReader ? chatPageActions(screen) : [];
  if (reader instanceof ChatReader && actions.length) {
    for (const action of actions) addAction(chatActionWord(action), () => runChatAction(screen, reader, action));
  } else if (screen.onClick) addAction(tr('commandQuickOpenTitle'), screen.onClick);
  if (canOpenActionMenu(screen)) addAction(tr('readerMoreActions'), () => showActionMenu(screen));
  return labels.length ? `> ${labels.join('   ')}` : '';
}

function sameWakePixels(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function paintWakeTargets(prompt: NonNullable<typeof wakePrompt>) {
  const add = (run: WakeTarget, label = '') => {
    prompt.targets.push(run);
    prompt.targetLabels.push(label.slice(0, 80));
    return prompt.targets.length;
  };
  const owner = prompt.owner;
  let texts: [string, string][] = [];
  let tiles: number[][] | undefined;
  if (owner.kind === 'list') {
    const numbered = wakeListNumbers(owner, add);
    if (owner.fine) {
      const model = fineListModel(owner, numbered);
      tiles = glassTiles(fineListTiles(model, owner.fine, INK_MAX, owner.selected ?? 0, owner.menuFrame ?? 0));
    } else texts = wakeNativeText(owner, numbered);
  } else if (owner.hud && isTwoBandHud(owner)) {
    for (const module of modules) add(() => openFromHud(module), module);
    owner.twinWakeNumbered = true;
  } else if (owner.hud && isCustomTileHud() && prompt.tiles.length === hudTileDefs().length) {
    const defs = hudTileDefs();
    const full = composeHudTiles(prompt.tiles.map(tile => tile.base!), defs);
    tiles = sliceHudTiles(wakeHudTiles(full, add), defs);
  } else if (owner.hud && prompt.tiles.length === 4) {
    tiles = wakeHudTiles(prompt.tiles.map(tile => tile.base!), add);
  } else {
    // The awake popup carries text-page actions. The standby caption has no action hints.
    prompt.actionHint = wakeTextActions(owner, add);
  }
  for (const [name, painted] of texts) {
    if (wakePrompt !== prompt || prompt.closing || glassesState.items !== prompt.page) return;
    const item = prompt.page.find(item => item.name === name);
    if (item?.kind !== 'text' || painted === item.content) continue;
    const before = item.content;
    if (await upgradeText(new TextContainerUpgrade({ containerID: item.id, containerName: name, content: painted }))) {
      prompt.texts.push({ id: item.id, name, before, painted });
    }
  }
  if (!tiles) return;
  for (const [i, tile] of prompt.tiles.entries()) {
    if (wakePrompt !== prompt || prompt.closing || glassesState.items !== prompt.page) return;
    const pixels = tiles[i];
    if (sameWakePixels(pixels, tile.base!)) continue;
    const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.id,
      containerName: tile.name, imageData: pixels }), prompt.page);
    if (result === undefined) continue;
    if (result !== ImageRawDataUpdateResult.success) throw new Error('Glasses rejected Jarvis numbers');
    tile.painted = pixels;
  }
}

function queueWakeCaption(write: () => Promise<void>) {
  const pending = wakeCaptionWrites.then(write);
  wakeCaptionWrites = pending.catch(error => diag((error as Error).message));
  return wakeCaptionWrites;
}

// The HUD panel draws the shared view: row 1 the state, row 2 the newest words, and the right tag ("LIVE" while
// listening, the seconds in the follow-up window).
function hudStateFor(view: JarvisView): HudJarvisState {
  const state = hudJarvisStateOf(view);
  const right = view.phase === 'followup' ? (view.right ?? '').toUpperCase()
    : state.mode === 'live' && !state.status ? 'LIVE' : '';
  return { ...state, right: right || undefined };
}

// The pixel font of the popup on a pixel-drawn page: the page's own font, else the reader or list font the user chose
// for pixel pages, else Terminus (Markets detail, help pages).
function jarvisPopupFont(owner: Screen | null): FineFont {
  if (owner?.fine) return owner.fine;
  if (readerText !== 'native') return readerText;
  if (listText !== 'native') return listText;
  return 'terminus';
}

// Close the native popup: its backing image cannot be removed in place (docs/jarvis-popup-spike.md section 2), so the
// same screen is rebuilt; the screen object keeps its scroll position and selection, and the rebuilt page mounts the
// popup containers unwritten again. A live wake prompt (follow-up window) gets its numbered targets painted again.
async function closeNativeJarvisPopup(owner: Screen) {
  const prompt = wakePrompt?.owner === owner && !wakePrompt.closing ? wakePrompt : undefined;
  // show() leaves a screen with a live wake prompt alone; the prompt is reopened on the rebuilt page below.
  if (prompt) { prompt.closing = true; wakePrompt = undefined; }
  await show(owner, false, true);
  if (!prompt || current !== owner || wakePrompt) return;
  const phase = wakeWord.phase();
  if (phase !== 'command' && phase !== 'followup') return;
  const fresh: WakePromptState = { owner, module: prompt.module, page: glassesState.items, tiles: [], texts: [],
    targets: [], targetLabels: [], writes: Promise.resolve() };
  wakePrompt = fresh;
  fresh.writes = paintWakeTargets(fresh);
  await fresh.writes.catch(error => diag((error as Error).message));
}

function clearWakeCaption(restoreSteady = true, immediate = false) {
  // During the power level explosion the sound belongs to the sequence (powerExplosionAudio): closing the HUD's Jarvis
  // panel under the explosion cover must not stop it. Before 2026-12-16 this cut the 200M build-up tone at the start of
  // the explosion phase, before the explosion was on the glasses.
  if (!powerExplosion.active()) powerLevelSound.stopCommand(0, 'wake caption cleared');
  clearTimeout(wakeCaptionTimer);
  clearTimeout(wakeChatterTimer);
  wakeCaptionPending = undefined;
  return queueWakeCaption(async () => {
    const caption = wakeCaption;
    wakeCaption = undefined;
    if (!caption || glassesState.items !== caption.page) return;
    const owner = current;
    if (caption.popup?.kind === 'native' && owner) {
      if (caption.popup.backing) {
        await closeNativeJarvisPopup(owner);
        return;
      }
      const popText = caption.page.find(item => item.name === JARVIS_POPUP_TEXT.containerName);
      if (popText?.kind === 'text' && popText.content.trim()) {
        await upgradeText(new TextContainerUpgrade({ containerID: popText.id, containerName: popText.name, content: ' ' }));
      }
    }
    // Restore the native slot texts this caption changed.
    for (const edit of caption.edits.reverse()) {
      if (glassesState.items !== caption.page) return;
      if (edit.name === WAKE_LIST_HOME.containerName) continue;
      const item = caption.page.find(item => item.name === edit.name);
      if (item?.kind === 'text' && item.content === edit.painted) {
        await upgradeText(new TextContainerUpgrade({ containerID: edit.id, containerName: edit.name, content: edit.before || ' ' }));
      }
    }
    const homeItem = caption.page.find(item => item.name === WAKE_LIST_HOME.containerName);
    if (homeItem?.kind === 'text' && glassesState.items === caption.page) {
      const target = restoreSteady ? wakeInitialHomeContent(owner) : ' ';
      if (homeItem.content !== target) {
        await upgradeText(new TextContainerUpgrade({ containerID: homeItem.id, containerName: homeItem.name, content: target }));
      }
    }
    if (caption.tiles?.length && glassesState.items === caption.page) {
      if (owner?.kind === 'text' && isTwoBandHud(owner)) {
        const wasOpen = !!owner.twinJarvisOpen;
        owner.twinJarvisOpen = false;
        owner.twinJarvisState = undefined;
        owner.twinWakeNumbered = false;
        const animator = ensureTwinFastAnimator(owner);
        const stayListening = restoreSteady && wakeHomeOn() && wakeWord.phase() === 'listening';
        if (wasOpen && stayListening && !immediate) {
          const closeFrames = hudBands().closeSteps.map(p =>
            hudHome.renderFastBox({ jarvis: twinJarvisFrameOf(owner, { mode: 'listening' }, p, true), numbered: false, userLevel: inkLevel }));
          animator.animate(closeFrames, { frameMs: hudBands().frameMs });
        } else {
          const rest = hudHome.renderFastBox({
            jarvis: stayListening ? twinJarvisFrameOf(owner) : { look: hudHome.jarvisLook(), mode: 'off', progress: 0 },
            numbered: false,
            userLevel: inkLevel,
          });
          animator.sendImmediate(rest);
        }
        syncTwinIrisLoop();
        return;
      }
      if (isSingleTileJarvis(owner)) {
        const wasOpen = !!owner.singleTileJarvisOpen;
        owner.singleTileJarvisOpen = false;
        owner.singleTileJarvisState = undefined;
        if (hudHome.style().id === 'prism-chassis' && owner.jarvisBaseTile2 && owner.prismJarvisBase3) {
          const listening = restoreSteady && wakeHomeOn() && wakeWord.phase() === 'listening';
          showPrismJarvis(owner, caption.page, listening ? { mode: 'listening' } : undefined);
          return;
        }
        const defs = hudTileDefs();
        const custom = isCustomTileHud();
        const jIdx = singleTileJarvisIndex();
        const tile2Entry = caption.tiles.find(t => t.name === defs[jIdx].containerName);
        const cleanBase2 = owner.jarvisBaseTile2 ?? tile2Entry?.base;
        if (cleanBase2) {
          const bases: number[][] = custom
            ? composeHudTiles(defs.map((tile, i) => {
                if (i === jIdx) return cleanBase2;
                const found = caption.page.find(it => it.name === tile.containerName);
                return found?.kind === 'image' && found.data ? Array.from(found.data) : new Array(tile.width * tile.height).fill(0);
              }), defs)
            : FINE_TILES.map((_, i) => {
                const found = caption.page.find(it => it.name === `fine-${i}`);
                return i === 2 ? cleanBase2 : (found?.kind === 'image' && found.data ? Array.from(found.data) : new Array(41472).fill(0));
              });
          const pickTile = (painted: number[][]) => (custom ? sliceHudTiles(painted, defs)[jIdx] : painted[2]);
          const animator = ensureSingleTileJarvisAnimator(owner);
          const styleId = hudHome.style().id;
          const hideIdle = hudJarvisHideWhenIdle(styleId);
          const frameMs = hudJarvisFrameMs(styleId);
          const closeSteps = hudJarvisCloseSteps(styleId);
          const standbyLabel = tr('wakeStandby');
          const stayListening = restoreSteady && wakeHomeOn() && wakeWord.phase() === 'listening';
          if (hideIdle) {
            animator.stopLoop();
            jarvisLoopMode = undefined;
            if (wasOpen && restoreSteady && !immediate) {
              const closeFrames = [
                pickTile(hudHome.paintJarvis(bases, { mode: 'live', text: '' }, closeSteps[0], inkLevel, false, ++jarvisIrisFrame, true, standbyLabel, tr('wakeStandbyShort'))),
                cleanBase2,
              ];
              animator.animate(closeFrames, { frameMs });
            } else {
              animator.sendImmediate(cleanBase2);
            }
          } else if (wasOpen && !immediate && stayListening) {
            const closeFrames = closeSteps.map(p => {
              const f = wakeIdleAnimOn ? ++jarvisIrisFrame : 0;
              return pickTile(hudHome.paintJarvis(bases, { mode: 'listening' }, p, inkLevel, false, f, wakeIdleAnimOn, standbyLabel, tr('wakeStandbyShort')));
            });
            animator.animate(closeFrames, { frameMs });
          } else if (wasOpen && !immediate && restoreSteady && closeSteps.length > 2) {
            const shrinkFrames = closeSteps.filter(p => p > 0).map(p =>
              pickTile(hudHome.paintJarvis(bases, { mode: 'listening' }, p, inkLevel, false, ++jarvisIrisFrame, false, standbyLabel, tr('wakeStandbyShort'))));
            shrinkFrames.push(cleanBase2);
            animator.stopLoop();
            jarvisLoopMode = undefined;
            animator.animate(shrinkFrames, { frameMs });
          } else {
            animator.stopLoop();
            jarvisLoopMode = undefined;
            const target2 = stayListening
              ? pickTile(hudHome.paintJarvis(bases, { mode: 'listening' }, 0, inkLevel, false, wakeIdleAnimOn ? jarvisIrisFrame : 0, wakeIdleAnimOn, standbyLabel, tr('wakeStandbyShort')))
              : cleanBase2;
            animator.sendImmediate(target2);
          }
          syncSingleTileJarvisLoop();
          return;
        }
      }
      for (const tile of caption.tiles) {
        const item = caption.page.find(item => item.name === tile.name);
        if (item?.kind === 'image' && item.data && tile.painted && sameWakePixels(item.data, tile.painted)) {
          await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.id, containerName: tile.name, imageData: tile.base }), caption.page);
        }
      }
      if (restoreSteady && owner?.kind === 'list' && owner.fine && wakeWord.phase() === 'listening') {
        void paintFineList(owner);
      }
    }
  });
}

function paintWakeSteadyHome() {
  const owner = current, page = glassesState.items;
  if (!owner || !wakeHomeOn() || wakePrompt || wakeCaption) return;
  if (wakeWord.phase() !== 'listening') return;
  return queueWakeCaption(async () => {
    if (current !== owner || glassesState.items !== page || wakePrompt || wakeCaption || wakeWord.phase() !== 'listening') return;
    const homeItem = page.find(item => item.name === WAKE_LIST_HOME.containerName);
    if (homeItem?.kind === 'text') {
      if (owner.kind === 'text' && owner.reader && !owner.fine && !owner.voice) {
        const voiceItem = page.find(item => item.kind === 'text' && item.name === VOICE.containerName);
        const nextLeft = readerStatusLeft(owner) || ' ';
        if (voiceItem?.kind === 'text' && voiceItem.content !== nextLeft) {
          await upgradeText(new TextContainerUpgrade({ containerID: voiceItem.id, containerName: voiceItem.name, content: nextLeft }));
        }
        const hintItem = page.find(item => item.kind === 'text' && item.name === HINT.containerName);
        const nextHint = readerHint(owner, owner.reportedSeconds);
        if (hintItem?.kind === 'text' && hintItem.content !== nextHint) {
          await upgradeText(new TextContainerUpgrade({ containerID: hintItem.id, containerName: hintItem.name, content: nextHint }));
        }
      }
      const steady = wakeInitialHomeContent(owner);
      if (homeItem.content !== steady) {
        await upgradeText(new TextContainerUpgrade({ containerID: homeItem.id, containerName: homeItem.name, content: steady }));
      }
      return;
    }
    if (owner.kind === 'list' && owner.fine) { void paintFineList(owner); return; }
    if (owner.kind === 'text' && owner.fine && (owner.reader || owner.tickerView)) { void paintFine(owner, owner.offset ?? 0); }
  });
}

// One Jarvis frame on the surface on screen (phase 3 of docs/jarvis-navigation.md). The HUD draws it in its style's
// panel; every other surface opens the centred popup (pixel pages paint it into their tiles, native pages write the
// pre-mounted backing image and text). The follow-up countdown without words stays in the small standby slot.
let wakeCaptionPending: object | undefined;
function showWakeCaption(view: JarvisView, expires = false) {
  if (powerExplosion.active()) return Promise.resolve();
  clearTimeout(wakeCaptionTimer);
  const owner = current, page = glassesState.items;
  const prompt = wakePrompt;
  const hint = view.phase === 'awake' && prompt?.owner === owner
    ? prompt.ringTarget === undefined ? prompt.actionHint : `> ${prompt.ringTarget + 1} ${prompt.targetLabels[prompt.ringTarget]}`
    : undefined;
  const shown: JarvisView = hint ? { ...view, hint } : view;
  const request = {};
  wakeCaptionPending = request;
  return queueWakeCaption(async () => {
    // Coalesce transcript updates: a newer frame queued behind this one replaces it (a G2 tile write takes ~150 ms).
    if (wakeCaptionPending !== request) return;
    wakeCaptionPending = undefined;
    if (current !== owner || glassesState.items !== page) return;
    if (owner?.kind === 'list' && hideListWakeHome(owner)) return;
    if (owner?.kind === 'text' && owner.hud && owner.hudPage !== page) return;
    const caption: WakeCaption = wakeCaption?.page === page ? wakeCaption : wakeCaption = { page, edits: [] };
    const armExpiry = () => {
      if (expires) wakeCaptionTimer = setTimeout(() => { if (wakeCaption === caption) void clearWakeCaption(); }, WAKE_RESULT_MS);
    };
    const hud = owner?.kind === 'text' && !!owner.hud;

    // 0. Two-band HUD caption animation updates only the fast image container.
    if (owner?.kind === 'text' && owner.hud && isTwoBandHud(owner)) {
      const fastImg = page.find(item => item.kind === 'image' && item.name === 'hud-fast');
      if (fastImg?.kind === 'image' && fastImg.data) {
        const jarvisState = hudStateFor(shown);
        owner.twinJarvisState = jarvisState;
        owner.twinJarvisBeat = (owner.twinJarvisBeat ?? 0) + 1;
        const animator = ensureTwinFastAnimator(owner);
        animator.noteExternalTile(Array.from(fastImg.data));
        const numbered = !!owner.twinWakeNumbered && !expires;
        let finalFast: number[];
        if (!owner.twinJarvisOpen) {
          owner.twinJarvisOpen = true;
          const openFrames = hudBands().openSteps.map(p =>
            hudHome.renderFastBox({ jarvis: twinJarvisFrameOf(owner, jarvisState, p, true), numbered, userLevel: inkLevel }));
          finalFast = openFrames[openFrames.length - 1];
          animator.animate(openFrames, { frameMs: hudBands().frameMs });
        } else {
          finalFast = hudHome.renderFastBox({ jarvis: twinJarvisFrameOf(owner, jarvisState, 1, true), numbered, userLevel: inkLevel });
          animator.sendImmediate(finalFast);
        }
        caption.tiles = [{ ...fastImg, base: Array.from(fastImg.data), painted: finalFast }];
        syncTwinIrisLoop();
        armExpiry();
        return;
      }
    }

    // 1. Pixel pages (HUD, pixel lists and readers, Markets detail, help and utility pages)
    const customHud = hud && isCustomTileHud();
    const captionDefs = customHud ? hudTileDefs() : FINE_TILE_IDS;
    const images = captionDefs.map(tile => page.find(item => item.name === tile.containerName));
    if (images.every(img => img?.kind === 'image' && img.data)) {
      const fineImgs = images as (Extract<typeof page[number], { kind: 'image' }> & { data: number[] })[];
      const oldMap = new Map((caption.tiles ?? []).map(t => [t.name, t]));
      // The latest underlying frame: a tile still showing what this caption painted keeps its base; a tile the page
      // repainted since is the new base.
      const bases = fineImgs.map(img => {
        const old = oldMap.get(img.name);
        return old?.painted && sameWakePixels(img.data, old.painted) ? old.base! : Array.from(img.data);
      });
      let nextTiles: number[][] | undefined;
      if (owner?.kind === 'text' && owner.hud) {
        const jarvisState = hudStateFor(shown);
        // The animator serializes the iris tile and the steady Prism companion tile.
        if (isSingleTileJarvis(owner)) {
          owner.singleTileJarvisState = jarvisState;
          if (hudHome.style().id === 'prism-chassis') {
            owner.jarvisBaseTile2 ??= bases[2];
            owner.prismJarvisBase3 ??= bases[3];
            const clean = singleTileJarvisBases(owner);
            const painted = showPrismJarvis(owner, page, jarvisState);
            caption.tiles = [2, 3].map(i => ({ ...fineImgs[i], base: clean[i], painted: painted[i] }));
            armExpiry();
            return;
          }
          const jIdx = singleTileJarvisIndex();
          const promptTile = customHud && wakePrompt?.owner === owner && !wakePrompt.closing
            ? wakePrompt.tiles.find(t => t.name === captionDefs[jIdx].containerName)?.painted
            : undefined;
          const cleanMounted = bases.slice();
          if (promptTile) cleanMounted[jIdx] = promptTile;
          else if (owner.jarvisBaseTile2) cleanMounted[jIdx] = owner.jarvisBaseTile2;
          const cleanFull = customHud ? composeHudTiles(cleanMounted, captionDefs) : cleanMounted;
          const pickTile = (painted: number[][]) => (customHud ? sliceHudTiles(painted, captionDefs)[jIdx] : painted[2]);
          const animator = ensureSingleTileJarvisAnimator(owner);
          const frameMs = hudJarvisFrameMs(hudHome.style().id);
          animator.noteExternalTile(fineImgs[jIdx].data);
          let finalTile2: number[];
          if (!owner.singleTileJarvisOpen) {
            owner.singleTileJarvisOpen = true;
            const openFrames = VECTOR_LEDGER_JARVIS_OPEN_STEPS.map(p => {
              const f = jarvisState.mode === 'final' ? 0 : ++jarvisIrisFrame;
              return pickTile(hudHome.paintJarvis(cleanFull, jarvisState, p, inkLevel, false, f, true, tr('wakeStandby'), tr('wakeStandbyShort')));
            });
            finalTile2 = openFrames[openFrames.length - 1];
            animator.animate(openFrames, { frameMs });
          } else {
            const f = jarvisState.mode === 'final' ? 0 : ++jarvisIrisFrame;
            if (jarvisState.mode === 'final') {
              animator.stopLoop();
              jarvisLoopMode = undefined;
            }
            finalTile2 = pickTile(hudHome.paintJarvis(cleanFull, jarvisState, 1, inkLevel, false, f, true, tr('wakeStandby'), tr('wakeStandbyShort')));
            animator.sendImmediate(finalTile2);
          }
          syncSingleTileJarvisLoop();
          caption.tiles = [{ ...fineImgs[jIdx], base: owner.jarvisBaseTile2 ?? cleanMounted[jIdx], painted: finalTile2 }];
          armExpiry();
          return;
        }
        const painted = hudHome.paintJarvis(customHud ? composeHudTiles(bases, captionDefs) : bases, jarvisState, undefined, inkLevel, false, undefined, undefined, tr('wakeStandby'), tr('wakeStandbyShort'));
        nextTiles = customHud ? sliceHudTiles(painted, captionDefs) : painted;
      } else if (shown.phase === 'followup' && !shown.words) {
        // The follow-up countdown stays in the small standby slot; painting it over the bases also closes a popup.
        caption.popup = undefined;
        const text = followupSlotText(shown);
        if (owner?.kind === 'list' && owner.fine) nextTiles = paintPixelListWakeHome(bases, owner.fine, text, inkByte(), !!shown.dim, inkLevel);
        else if (owner?.kind === 'text' && owner.tickerView) nextTiles = paintMarketWakeHome(bases, text, inkByte(), !!shown.dim, true, inkLevel);
        else if (owner?.kind === 'text' && owner.fine && owner.reader) nextTiles = paintPixelTextWakeHome(bases, owner.fine, text, '', inkByte(), !!shown.dim, true, inkLevel);
        else nextTiles = bases;
      } else {
        const font = jarvisPopupFont(owner);
        const lines = jarvisPopupLines(shown, JARVIS_POPUP_PIXEL_TEXT.width, fineMeasure(font));
        nextTiles = paintJarvisPopupTiles(bases, lines, font, inkByte(), inkLevel, !!shown.dim);
        caption.popup = { kind: 'pixel', view: shown };
      }
      if (nextTiles) {
        const updated: WakeTile[] = [];
        for (let i = 0; i < fineImgs.length; i++) {
          if (current !== owner || glassesState.items !== page) return;
          const img = fineImgs[i];
          const prev = oldMap.get(img.name);
          if (!sameWakePixels(img.data, nextTiles[i])) {
            const outcome = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: img.id, containerName: img.name, imageData: nextTiles[i] }), page);
            if (outcome === ImageRawDataUpdateResult.success) updated.push({ ...img, base: bases[i], painted: nextTiles[i] });
            else if (prev) updated.push(prev);
          } else if (prev) {
            updated.push({ ...prev, base: bases[i], painted: nextTiles[i] });
          } else {
            updated.push({ ...img, base: bases[i], painted: nextTiles[i] });
          }
        }
        caption.tiles = updated;
      }
      armExpiry();
      return;
    }

    // 2. Native pages: the pre-mounted popup (black bordered image + borderless text); the slot keeps standby and the
    // follow-up countdown.
    const homeItem = page.find(item => item.name === WAKE_LIST_HOME.containerName);
    const popText = page.find(item => item.name === JARVIS_POPUP_TEXT.containerName);
    const popImage = page.find(item => item.name === JARVIS_POPUP_BACKING.containerName);
    if (shown.phase === 'followup' && !shown.words) {
      if (caption.popup?.kind === 'native' && caption.popup.backing && owner) {
        wakeCaption = undefined;
        await closeNativeJarvisPopup(owner);
        if (current === owner) void showWakeCaption(shown, expires);
        return;
      }
      if (homeItem?.kind !== 'text') return;
      const room = owner?.kind === 'text' && owner.reader && !owner.fine && !owner.voice ? WAKE_HOME_TEXT_SLOT_NATIVE.width : wakeListHomeRoom(owner);
      const slot = clipToWidth(followupSlotText(shown), room, glassWidth);
      const content = owner?.kind === 'text' && owner.reader && !owner.fine && !owner.voice ? wakeSlotCentered(slot) : wakeCentered(slot, room);
      const before = homeItem.content;
      if (content !== before && await upgradeText(new TextContainerUpgrade({ containerID: homeItem.id, containerName: homeItem.name, content }))) {
        const existing = caption.edits.find(e => e.name === homeItem.name);
        if (existing) existing.painted = content;
        else caption.edits.push({ id: homeItem.id, name: homeItem.name, before, painted: content });
      }
      armExpiry();
      return;
    }
    if (popText?.kind === 'text' && popImage?.kind === 'image') {
      if (!(caption.popup?.kind === 'native' && caption.popup.backing)) {
        const outcome = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: popImage.id,
          containerName: popImage.name, imageData: jarvisPopupBacking(inkByte(), inkLevel) }), page);
        if (outcome !== ImageRawDataUpdateResult.success) return;
        caption.popup = { kind: 'native', view: shown, backing: true };
      }
      if (current !== owner || glassesState.items !== page) return;
      const content = jarvisPopupLines(shown, JARVIS_POPUP_NATIVE.maxPx, glassWidth, JARVIS_POPUP_NATIVE.lines).join('\n');
      if (popText.content !== content) await upgradeText(new TextContainerUpgrade({ containerID: popText.id, containerName: popText.name, content }));
      if (caption.popup) caption.popup.view = shown;
      armExpiry();
      return;
    }
    // A native page without room for the popup keeps one line in its slot.
    if (homeItem?.kind !== 'text') return;
    const room = owner?.kind === 'text' && owner.reader && !owner.fine && !owner.voice ? VOICE.width - 14 : wakeListHomeRoom(owner);
    const content = jarvisOneLine(shown, room, glassWidth);
    const before = homeItem.content;
    if (content !== before && await upgradeText(new TextContainerUpgrade({ containerID: homeItem.id, containerName: homeItem.name, content }))) {
      const existing = caption.edits.find(e => e.name === homeItem.name);
      if (existing) existing.painted = content;
      else caption.edits.push({ id: homeItem.id, name: homeItem.name, before, painted: content });
    }
    armExpiry();
  });
}

// The standby slot of a native reader, centred on x 288 (wakeInitialHomeContent uses the same placement).
function wakeSlotCentered(label: string): string {
  const targetX = WAKE_HOME_TEXT_SLOT_NATIVE.x + Math.floor((WAKE_HOME_TEXT_SLOT_NATIVE.width - glassWidth(label)) / 2);
  const offset = Math.max(0, targetX - WAKE_TEXT_HOME.xPosition);
  return ' '.repeat(Math.floor(offset / glassWidth(' '))) + label;
}

function wakeFollowSecondsUnit(seconds: number) {
  return new Intl.NumberFormat(getLang(), { style: 'unit', unit: 'second', unitDisplay: 'narrow' }).format(seconds);
}

// The follow-up window needs no wake word: it asks for the next command (Eugene, 2026-12-16), never "Listening".
function wakeFollowLabel(seconds: number) {
  return `${tr('wakeFollowNext')} ${wakeFollowSecondsUnit(seconds)}`;
}

type HudMenuPower = { owner: TextScreen; timer: ReturnType<typeof setTimeout> };
let pendingHudMenuPower: HudMenuPower | undefined;
let hudForegroundRepaint: { owner: TextScreen; ready: Promise<void> } | undefined;
let powerLevelStarting = false;

function queueHudMenuPower(owner: TextScreen) {
  clearTimeout(pendingHudMenuPower?.timer);
  const pending: HudMenuPower = { owner, timer: setTimeout(() => {
    // Some hosts never send FOREGROUND_ENTER after the menu click. If a repaint did
    // arrive and is still mounting, its completion owns the start.
    void readerWrites.then(() => {
      if (hudForegroundRepaint?.owner !== owner) return startHudMenuPower(pending, wakeForegroundRevision);
    }).catch(e => diag((e as Error).message));
  }, 400) };
  pendingHudMenuPower = pending;
}

function startHudMenuPower(pending: HudMenuPower, fallbackRevision?: number) {
  if (pendingHudMenuPower !== pending) return;
  pendingHudMenuPower = undefined;
  clearTimeout(pending.timer);
  return startPowerLevelScan(pending.owner, { menu: { fallbackRevision } });
}

async function startPowerLevelScan(owner: Screen, options: {
  force?: boolean;
  active?: () => boolean;
  menu?: { fallbackRevision?: number };
  announce?: (result: string) => void;
  keyboard?: boolean;
} = {}): Promise<boolean> {
  if (current !== owner || powerLevelStarting || powerExplosion.active() || options.active?.() === false) return false;
  powerLevelStarting = true;
  try {
    const value = await nextPowerLevelReading(options.force);
    // A late foreground event can start remounting the HUD while the fallback reads phone storage.
    if (options.menu && hudForegroundRepaint?.owner === owner) await hudForegroundRepaint.ready;
    if (current !== owner || options.active?.() === false) return false;
    if (owner.kind === 'text' && owner.hud && (options.menu || isTwoBandHud(owner)
      || isSingleTileJarvis(owner) && hudJarvisSupportsPower(hudHome.style().id))) {
      await runPowerLevelEasterEgg(owner, value, options.menu?.fallbackRevision);
    } else if (value === POWER_LEVEL_MAX) {
      // On any other surface, the takeover draws the build-up too.
      wakeLastResult = undefined;
      void clearWakeCaption();
      beginPowerExplosion(true);
    } else if (options.keyboard && !wakeHomeOn() && !(owner.kind === 'text' && owner.hud)) {
      // Native pages can omit the Jarvis caption when wake is off. Use the HUD's scan there.
      await showHud();
      if (current?.kind === 'text' && current.hud) await runPowerLevelEasterEgg(current, value);
    } else {
      const formatted = value.toLocaleString('en-US');
      const label = value >= POWER_LEVEL_OVERLOAD ? `POWER LEVEL ${formatted} · OVERLOAD` : `POWER LEVEL ${formatted}`;
      if (options.announce) options.announce(label);
      else void showWakeResult('', label);
    }
    return true;
  } finally {
    powerLevelStarting = false;
  }
}

function runPowerLevelEasterEgg(owner: TextScreen, value: number, menuPowerFallbackRevision?: number) {
  clearTimeout(wakeCaptionTimer);
  const page = glassesState.items;
  return queueWakeCaption(async () => {
    if (current !== owner || glassesState.items !== page || owner.hudPage !== page) return;
    const styleId = hudHome.style().id;
    // The run's frames, pace and length come from the one plan the phone's run uses too (power-level-explosion.ts).
    const plan = powerLevelRunPlan(value, isTwoBandHud(owner) ? hudBands().frameMs : hudJarvisFrameMs(styleId));
    const timeline = plan.timeline;
    const stateAt = (index: number): HudJarvisState => {
      const f = timeline[index];
      return {
        mode: f.phase === 'scan' ? 'live' : 'final',
        power: {
          phase: f.phase,
          value: f.value,
          progress: f.progress,
          spin: f.spin,
          triangles: f.triangles,
          flash: f.flash,
        },
      };
    };
    const finalState = stateAt(timeline.length - 1);
    const explodes = value >= POWER_LEVEL_MAX;
    const scheduleAutoHide = (caption: WakeCaption) => {
      if (explodes) { powerExplosion.explode(); return; }
      powerLevelSound.stopCommand(0, 'power level scan finished');
      if (wakeCaption === caption && current === owner && glassesState.items === page) {
        clearTimeout(wakeCaptionTimer);
        wakeCaptionTimer = setTimeout(() => { if (wakeCaption === caption) void clearWakeCaption(); }, POWER_LEVEL_HOLD_MS);
      }
    };

    if (isTwoBandHud(owner)) {
      const fastImg = page.find(item => item.kind === 'image' && item.name === 'hud-fast');
      if (!fastImg || fastImg.kind !== 'image' || !fastImg.data) { if (explodes) beginPowerExplosion(true); return; }
      if (explodes) beginPowerExplosion(false);
      owner.twinJarvisOpen = true;
      owner.twinJarvisState = finalState;
      const caption: WakeCaption = wakeCaption?.page === page ? wakeCaption : wakeCaption = { page, edits: [] };
      caption.menuPowerFallbackRevision = menuPowerFallbackRevision;
      caption.tiles = [{ ...fastImg, base: Array.from(fastImg.data) }];
      const animator = ensureTwinFastAnimator(owner);
      animator.stopLoop();
      twinLoopMode = undefined;
      animator.noteExternalTile(Array.from(fastImg.data));
      const frameMs = plan.frameMs;
      const soundFrame = powerLevelSound.start(value, frameMs);
      animator.animate({
        length: timeline.length,
        at: index => {
          owner.twinJarvisBeat = (owner.twinJarvisBeat ?? 0) + 1;
          const tile = hudHome.renderFastBox({
            jarvis: twinJarvisFrameOf(owner, stateAt(index), 1, true),
            numbered: false,
            userLevel: inkLevel,
          });
          if (caption.tiles?.[0]) caption.tiles[0].painted = tile;
          return tile;
        },
      }, { frameMs, onComplete: () => scheduleAutoHide(caption), onShown: index => soundFrame?.(index) });
      return;
    }

    // A HUD with no power readout still explodes at 200M, with the takeover's own build-up.
    if (!isSingleTileJarvis(owner) || !hudJarvisSupportsPower(styleId)) { if (explodes) beginPowerExplosion(true); return; }
    const customHud = isCustomTileHud();
    const defs = customHud ? hudTileDefs() : FINE_TILE_IDS;
    const images = defs.map(tile => page.find(item => item.name === tile.containerName));
    if (!images.every(img => img?.kind === 'image' && img.data)) { if (explodes) beginPowerExplosion(true); return; }
    if (explodes) beginPowerExplosion(false);
    const fineImgs = images as (Extract<typeof page[number], { kind: 'image' }> & { data: number[] })[];
    const jIdx = singleTileJarvisIndex();
    const cleanMounted = fineImgs.map((img, i) => (i === jIdx && owner.jarvisBaseTile2 ? owner.jarvisBaseTile2 : Array.from(img.data)));
    owner.jarvisBaseTile2 ??= cleanMounted[jIdx];
    const prism = styleId === 'prism-chassis';
    if (prism) {
      owner.prismJarvisBase3 ??= Array.from(fineImgs[3].data);
      cleanMounted[3] = owner.prismJarvisBase3;
    }
    const cleanFull = customHud ? composeHudTiles(cleanMounted, defs) : cleanMounted;
    const pickTile = (painted: number[][]) => (customHud ? sliceHudTiles(painted, defs)[jIdx] : painted[2]);
    const frameMs = plan.frameMs;
    const wasOpen = !!owner.singleTileJarvisOpen;
    owner.singleTileJarvisOpen = true;
    owner.singleTileJarvisState = finalState;
    const caption: WakeCaption = wakeCaption?.page === page ? wakeCaption : wakeCaption = { page, edits: [] };
    caption.menuPowerFallbackRevision = menuPowerFallbackRevision;
    caption.tiles = prism
      ? [2, 3].map(i => ({ ...fineImgs[i], base: cleanMounted[i] }))
      : [{ ...fineImgs[jIdx], base: cleanMounted[jIdx] }];
    const animator = ensureSingleTileJarvisAnimator(owner);
    animator.stopLoop();
    jarvisLoopMode = undefined;
    animator.noteExternalTile(fineImgs[jIdx].data);
    let lastPrismRight: number[] | undefined;
    const expandCurve = [0.28, 0.58, 0.85];
    const standbyLabel = tr('wakeStandby');
    const soundFrame = powerLevelSound.start(value, frameMs);
    // Lazy frame rendering: skips dropped intermediate frames without paying render cost or lagging behind ~10 s.
    animator.animate({
      length: timeline.length,
      at: index => {
        const progress = !wasOpen && index < expandCurve.length ? expandCurve[index] : 1;
        const painted = hudHome.paintJarvis(cleanFull, stateAt(index), progress, inkLevel, false, ++jarvisIrisFrame, true, standbyLabel, tr('wakeStandbyShort'));
        const tile = pickTile(painted);
        if (prism) {
          owner.prismJarvisCaption2 = tile;
          if (caption.tiles?.[0]) caption.tiles[0].painted = tile;
          if (caption.tiles?.[1]) caption.tiles[1].painted = painted[3];
          if (!lastPrismRight || !sameWakePixels(lastPrismRight, painted[3])) {
            lastPrismRight = painted[3];
            queueHudQuadrant(animator, owner, page, 3, painted[3]);
          }
        } else if (caption.tiles?.[0]) {
          caption.tiles[0].painted = tile;
        }
        return tile;
      },
    // The sound steps with the frames the glasses have shown (write acknowledged), not the ones being drawn.
    }, { frameMs, onComplete: () => scheduleAutoHide(caption), onShown: index => soundFrame?.(index) });
  });
}

function showWakeResult(heard: string, result: string) {
  wakeLastResult = { heard, result, until: performance.now() + WAKE_RESULT_MS };
  return showWakeCaption({ phase: 'result', words: heard, result }, true);
}

function showWakeFollowChatter() {
  clearTimeout(wakeChatterTimer);
  wakeLastResult = undefined;
  wakeChatterUntil = performance.now() + WAKE_CHATTER_MS;
  const seconds = wakeFollowSeconds;
  void showWakeCaption({ phase: 'followup', dim: true, right: seconds !== undefined ? wakeFollowSecondsUnit(seconds) : '' });
  wakeChatterTimer = setTimeout(() => {
    wakeChatterUntil = 0;
    if (wakeWord.phase() === 'followup' && wakeFollowSeconds !== undefined) updateWakeFollowCaption(wakeFollowSeconds);
  }, WAKE_CHATTER_MS);
}

function updateWakeFollowCaption(seconds?: number) {
  clearTimeout(wakeFollowCaptionTimer);
  wakeFollowSeconds = seconds;
  renderWakeStatus();
  if (seconds === undefined || powerExplosion.active()) return;
  const ready = wakeCue;
  void ready?.then(() => {
    if (ready !== wakeCue || wakeWord.phase() !== 'followup' || wakeFollowSeconds !== seconds) return;
    const result = wakeLastResult;
    const remaining = (result?.until ?? 0) - performance.now();
    if (result && remaining > 0) {
      void showWakeCaption({ phase: 'result', words: result.heard, result: result.result });
      wakeFollowCaptionTimer = setTimeout(() => updateWakeFollowCaption(seconds), Math.ceil(remaining));
    } else if (wakeChatterUntil > performance.now()) {
      void showWakeCaption({ phase: 'followup', dim: true, right: wakeFollowSecondsUnit(seconds) });
    } else {
      void showWakeCaption({ phase: 'followup', state: tr('wakeFollowNext'), right: wakeFollowSecondsUnit(seconds) });
    }
  }).catch(() => {});
}

async function closeWakePrompt(prompt: NonNullable<typeof wakePrompt>, keepCaption = false) {
  if (prompt.closing) return;
  prompt.closing = true;
  await prompt.writes.catch(() => {});
  if (wakePrompt !== prompt) return;
  wakePrompt = undefined;
  if (!keepCaption) await clearWakeCaption();
  await clearWakeMarks(prompt);
  if (!keepCaption && prompt.owner === current && current.kind === 'list' && current.fine) void paintWakeSteadyHome();
}

// A pixel popup drawn over numbered tiles holds the numbered frame as its base. Hand it the clean frame instead, so the
// popup's next frame and its close restore the page without the numbers (the marks under the box are not visible
// until then).
function rebaseJarvisPopup(prompt: WakePromptState) {
  return queueWakeCaption(async () => {
    const caption = wakeCaption;
    if (!caption || caption.page !== prompt.page || caption.popup?.kind !== 'pixel') return;
    for (const tile of prompt.tiles) {
      const entry = caption.tiles?.find(t => t.name === tile.name);
      if (entry?.base && tile.painted && tile.base && sameWakePixels(entry.base, tile.painted)) {
        entry.base = tile.base;
        tile.painted = undefined;
      }
    }
  });
}

async function clearWakeMarks(prompt: NonNullable<typeof wakePrompt>) {
  const isMounted = () => current === prompt.owner && glassesState.items === prompt.page;
  await rebaseJarvisPopup(prompt);
  if (prompt.owner.kind === 'text' && prompt.owner.hud && hudHome.style().id === 'prism-chassis') {
    if (isMounted()) {
      const state = prompt.owner.singleTileJarvisState
        ?? (wakeHomeOn() && wakeWord.phase() === 'listening' ? { mode: 'listening' } : undefined);
      showPrismJarvis(prompt.owner, prompt.page, state);
    }
    return;
  }
  if (prompt.owner.kind === 'text' && isTwoBandHud(prompt.owner)) {
    prompt.owner.twinWakeNumbered = false;
    if (isMounted() && prompt.owner.twinJarvisState) {
      const clean = hudHome.renderFastBox({ jarvis: twinJarvisFrameOf(prompt.owner), numbered: false, userLevel: inkLevel });
      ensureTwinFastAnimator(prompt.owner).sendImmediate(clean);
    }
    prompt.texts.length = 0;
    return;
  }
  for (const text of prompt.texts.reverse()) {
    if (!isMounted()) return;
    const actual = prompt.page.find(item => item.name === text.name);
    if (actual?.kind === 'text' && actual.content === text.painted) {
      await upgradeText(new TextContainerUpgrade({ containerID: text.id, containerName: text.name, content: text.before || ' ' }));
    }
  }
  for (const tile of prompt.tiles) {
    if (!isMounted()) return;
    const actual = prompt.page.find(item => item.name === tile.name);
    if (tile.painted && tile.base && actual?.kind === 'image' && actual.data && sameWakePixels(actual.data, tile.painted)) {
      const result = await glassesTransport.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.id,
        containerName: tile.name, imageData: tile.base }), prompt.page);
      if (result === ImageRawDataUpdateResult.success) tile.painted = undefined;
    }
  }
  prompt.texts.length = 0;
}

function wakePhaseChanged(phase: WakePhase) {
  // The power level explosion's cancel window: no prompt, numbers or popup on the page underneath (it is restored as
  // it was), only the phone's status line.
  if (powerExplosion.active()) {
    if (phase !== 'followup' && phase !== 'command') { wakeCueRevision++; wakeCue = undefined; }
    clearTimeout(wakeFollowCaptionTimer);
    clearTimeout(wakeChatterTimer);
    renderWakeStatus();
    return;
  }
  const openingCue = phase === 'command' || phase === 'followup';
  // Restore before Jarvis targets and the transcribed command use the mounted page.
  const restored = phase === 'command' ? screenTimeout.activity() : undefined;
  if (phase !== 'followup') {
    clearTimeout(wakeFollowCaptionTimer);
    clearTimeout(wakeChatterTimer);
    wakeFollowSeconds = undefined;
    wakeChatterUntil = 0;
  }
  renderWakeStatus();
  syncHudIrisLoops();
  if (!openingCue && !wakePrompt && current?.kind === 'text' && current.hud) void repaintHud(current);
  if (phase === 'listening' && !wakePrompt && !wakeCaption) void paintWakeSteadyHome();
  if (wakeChoice) {
    if ((phase === 'idle' || phase === 'unavailable') && wakeReady) void finishWakeChoice(wakeChoice, -1);
    if (openingCue) return;
  }
  if (openingCue) {
    wakeBattery.interrupt();
    // Returning to follow-up on the exact same mounted prompt keeps numbered targets untouched (zero flash!).
    if (phase === 'followup' && wakePrompt && !wakePrompt.closing && wakePrompt.owner === current && wakePrompt.page === glassesState.items) {
      return wakeCue;
    }
    // Let an in-flight page finish before claiming it as the cue's return page.
    const pending = Promise.allSettled([...wakePageLoads, pageBuilds, sessionCursorWrites, readerWrites, listTileWrites]);
    const revision = ++wakeCueRevision;
    const opening = (async () => {
      if (restored) await restored;
      // A native popup still open on this page (the acknowledgement of a repeated wake word) is reused by the new
      // command window: closing it would rebuild the page only to open it again. Pixel popups close first, because the
      // numbered tiles are painted from the page's current pixels.
      const keepNativePopup = wakeCaption?.popup?.kind === 'native' && wakeCaption.page === glassesState.items;
      if (keepNativePopup) clearTimeout(wakeCaptionTimer);
      else if (wakeCaption && phase === 'command') await clearWakeCaption(false);
      await wakeDeadline(pending, 12_000, 'Previous page load timed out');
      if (revision !== wakeCueRevision || !current) return;
      const owner = current;
      if (owner.kind === 'list' && owner.strip !== undefined) {
        closeStrip(owner);
        await sessionCursorWrites;
        if (owner.strip !== undefined) return;
      }
      // Firmware list rows cannot be updated individually. Use the already
      // supported compact text layout if this screen predates enabling Jarvis.
      if (owner.kind === 'list' && plainList(owner) && !owner.fine && !owner.compat) await show(owner, false, true);
      if (revision !== wakeCueRevision || current !== owner) return;
      const page = glassesState.items;
      const customNames = owner.kind === 'text' && owner.hud && isCustomTileHud()
        ? new Set(hudTileDefs().map(t => t.containerName))
        : null;
      const tiles: WakeTile[] = page.flatMap(item => {
        if (item.kind !== 'image') return [];
        return (item.name.startsWith('fine-') || item.name === 'hud-fast' || !!customNames?.has(item.name)) && item.data
          ? [{ ...item, base: Array.from(item.data) }] : [];
      });
      const prompt: NonNullable<typeof wakePrompt> = { owner, module: activeModule, page, tiles, texts: [], targets: [], targetLabels: [], writes: Promise.resolve() };
      wakePrompt = prompt;
      prompt.writes = paintWakeTargets(prompt);
      await prompt.writes;
      if (wakePrompt === prompt && wakeWord.phase() === 'command') {
        // Right after an acknowledgement of a repeated wake word, the popup keeps it under the prompt (1.0.392).
        const ack = wakeLastResult && wakeLastResult.until > performance.now() ? wakeLastResult.result : '';
        void showWakeCaption({ phase: 'awake', state: tr('wakeSpeak'), ...(ack && { hint: ack }) });
      }
    })();
    return wakeCue = opening;
  } else if (phase === 'idle' || phase === 'unavailable') {
    wakeCueRevision++;
    wakeCue = undefined;
    if (wakePrompt) void closeWakePrompt(wakePrompt).catch(error => diag((error as Error).message));
    else if (wakeCaption && (phase === 'unavailable' || !wakeHomeOn() && !wakeLastResult || wakePauseReason())) void clearWakeCaption(false);
  }
  if (phase === 'unavailable') wakeBattery.interrupt();
}

function wakeDispatching() {
  return wakePrompt?.dispatching && current === wakePrompt.owner && glassesState.items === wakePrompt.page;
}

function wakeOwnsTargets(screen: Screen) {
  return wakePrompt?.owner === screen && !wakePrompt.dispatching && !wakePrompt.closing;
}

function pickWakeTarget(prompt: WakePromptState, index: number) {
  if (wakePrompt !== prompt || prompt.manualPick || !wakeOwnsTargets(prompt.owner) || !prompt.targets[index]) return;
  prompt.manualPick = true;
  const revision = wakeCueRevision;
  const connection = connectionRevision;
  const active = () => revision === wakeCueRevision && connection === connectionRevision;
  void runWakeCommand({ select: index + 1 }, active, false, '').then(result => {
    if (result !== undefined && active() && (!wakePrompt || wakePrompt === prompt)) wakeWord.interrupt();
  }).catch(error => diag((error as Error).message));
}

function wakeIntentScreen(prompt: NonNullable<typeof wakePrompt>): IntentScreen {
  const s = prompt.owner;
  const allowed = new Set<VoiceJarvisId>(['recent', 'stop']);
  if (s.kind !== 'text' || !s.keysPage || !s.keysVoice) allowed.add('commands');
  if (canOpenActionMenu(s)) allowed.add('menu');
  const hud = s.kind === 'text' && !!s.hud;
  if (!hud) { allowed.add('back'); allowed.add('hud'); }
  for (const id of modules) allowed.add(id);
  if (modules.length > 1 && !modulePending) { allowed.add('nextModule'); allowed.add('previousModule'); }
  if (prompt.targets.length) allowed.add('select');
  if (s.menuActions?.some(action => action.id === 1001)) allowed.add('refresh');
  let lastPage: number | undefined;
  let page: string;
  if (s.kind === 'list') {
    if (s.onNextPage && !s.paging) allowed.add('next');
    if (s.onPreviousPage && !s.paging) allowed.add('previous');
    lastPage = s.pageJump?.last === undefined ? undefined : s.pageJump.last + 1;
    page = s.textPicker ? 'picker' : s.module ? 'module list' : 'list';
  } else {
    const doc = s.reader instanceof DocReader ? s.reader : undefined;
    if (!s.voice && (s.hud || s.reader?.coding || s.reader?.refreshOnEnd)) allowed.add('refresh');
    if (!s.voice && doc?.real && doc.structure) allowed.add('percent');
    const readerCount = s.reader && !s.voice ? readerLayout(s).length : undefined;
    lastPage = s.tickerView?.pages.length ?? (s.sharePage ? sharePages(s).length : undefined)
      ?? (doc?.structure?.pages.length || undefined)
      ?? readerCount;
    const offset = s.pageTarget ?? s.offset ?? 0;
    const renderedCount = readerCount ?? lastPage;
    if (s.keysPage && !s.keysVoice || s.imageView || s.comparison || (renderedCount !== undefined && offset + 1 < renderedCount)) allowed.add('next');
    if (s.keysPage && s.keysVoice || s.imageView || s.comparison || offset > 0) allowed.add('previous');
    page = hud ? 'HUD home' : s.tickerView ? 'stock detail' : s.imageView ? 'image' : s.reader?.mail ? 'open mail'
      : doc ? 'document' : s.keysPage ? 'command help' : s.reader ? 'reader page' : 'text page';
  }
  if (lastPage && lastPage > 1) allowed.add('page');
  const targets = prompt.targetLabels;
  return { module: hud ? 'hud' : prompt.module, page, commands: allowed, targets, lastPage, answers: true };
}

function clearWakeChoice(choice: WakeChoice) {
  if (wakeChoice !== choice) return;
  clearTimeout(choice.timer);
  wakeChoice = undefined;
}

async function finishWakeChoice(choice: WakeChoice, index: number, voiceActive?: () => boolean) {
  const { prompt, picker } = choice;
  if (wakeChoice !== choice || current !== picker) return false;
  clearWakeChoice(choice);
  if (!voiceActive) wakeWord.interrupt();
  const revision = connectionRevision;
  const moduleAtPick = activeModule;
  await show(prompt.owner, false, true);
  if (prompt.owner.kind === 'text' && prompt.owner.hud && current === prompt.owner) hudHome.start();
  const valid = () => (!voiceActive || voiceActive()) && revision === connectionRevision
    && !wakePauseReason() && (wakeEnabled || phoneWakeAvailable());
  if (index < 0 || !valid() || current !== prompt.owner || activeModule !== moduleAtPick) return false;
  // The picker replaced the page. The numbered actions still refer to the
  // captured owner, never to the picker's rows or a later module screen.
  wakePrompt = { ...prompt, page: glassesState.items, closing: false, dispatching: false,
    tiles: [], texts: [], writes: Promise.resolve() };
  wakeCue = undefined;
  return choice.run(index, valid);
}

async function offerWakeChoice(prompt: NonNullable<typeof wakePrompt>, labels: string[],
  active: () => boolean, run: WakeChoice['run']) {
  await closeWakePrompt(prompt);
  if (!active() || current !== prompt.owner) return false;
  const choice: WakeChoice = { prompt, labels, run };
  wakeChoice = choice;
  const opened = showTextPicker(prompt.owner, labels.map((label, i) => `${i + 1}. ${label}`), 0,
    i => finishWakeChoice(choice, i), () => finishWakeChoice(choice, -1), tr('wakeIntentConfirm'));
  // show() sets current before painting. The picker must own all ring input.
  choice.picker = current ?? undefined;
  await opened;
  if (!active() || wakeChoice !== choice || current !== choice.picker) {
    clearWakeChoice(choice);
    return false;
  }
  choice.timer = setTimeout(() => { void finishWakeChoice(choice, -1); }, 12_000);
  return true;
}

function wakeIntentLabel(command: IntentAction) {
  if (typeof command === 'string') {
    const index = VOICE_JARVIS_ORDER.indexOf(command as VoiceJarvisId);
    if (index >= 0) {
      const label = tr('voiceJarvisRows').split('\n')[index];
      return ['coding', 'email', 'chat', 'reader', 'ai', 'markets'].includes(command) ? tr('wakeIntentOpen', label) : label;
    }
  }
  return wakeCommandLabel(command);
}

// The last acknowledgement shown, so the next random one differs (pickWakeAck).
let wakeLastAck: string | undefined;
function nextWakeAck() {
  wakeLastAck = pickWakeAck(tr('wakeAcks').split('|').map(ack => ack.trim()).filter(Boolean), wakeLastAck);
  return wakeLastAck;
}

async function runWakeCommand(command: WakeCommand | undefined, active: () => boolean, failed: boolean, heard: string,
  inFollowUp = false, resolved = false, intentBadge = ''): Promise<boolean | void> {
  // During the power level explosion only the cancel words act; everything else heard (the explosion sound itself if the
  // glasses microphone picks it up) is ignored and the cancel window stays open.
  if (powerExplosion.active()) {
    if (isPowerExplosionCancel(heard)) {
      powerExplosionLog(`Power level explosion: cancelled by voice ("${heard.trim()}")`);
      void powerExplosion.cancel();
    } else powerExplosionLog(`Power level explosion: heard "${heard.trim()}" (ignored, ${powerExplosion.phase() ?? 'ending'})`);
    return false;
  }
  await wakeCue;
  if (wakeChoice && current === wakeChoice.picker) {
    const choice = wakeChoice;
    const words = heard.trim().toLowerCase().replace(/[.!?]+$/, '');
    const index = typeof command === 'object' && 'select' in command
      ? choice.labels.length === 1 && choice.labels[0] === String(command.select) ? 0 : command.select - 1
      : ['first', 'second', 'third'].indexOf(words);
    if (command === 'stop' || command === 'back' || words === 'cancel') return finishWakeChoice(choice, -1, active);
    if (index >= 0 && index < choice.labels.length) return finishWakeChoice(choice, index, active);
    return false;
  }
  const prompt = wakePrompt;
  if (!prompt || !active() || prompt.dispatching || prompt.closing || current !== prompt.owner) return;
  // The wake word said again while Jarvis listens (Eugene, 2026-12-16): an acknowledgement, then a fresh command
  // window (wake-word.ts finishCommand); never Understanding or "Not a navigation command".
  if (command === 'ack') {
    await closeWakePrompt(prompt, true);
    if (active()) void showWakeResult('', nextWakeAck());
    return true;
  }
  // No speech after a wake (no onset within 1.5 s, or no words in the transcript): back to standby with nothing
  // shown, not "Not a navigation command" (2026-12-16). In the follow-up window the chatter mark below stays.
  if (!command && !failed && !heard.trim() && !inFollowUp) {
    await closeWakePrompt(prompt);
    return false;
  }
  // The personal answers (jarvis-answers.ts, Eugene 2026-12-18): fixed phrases after the navigation grammar missed, before
  // the number correction, the funnel and Understanding. No model sees these words.
  // "ask AI" / "ask AI <words>" (jarvis-ask-ai.ts): the exact prefix only, never Understanding's guess.
  if (!command && !failed && !resolved) {
    const ask = matchAskAi(heard);
    const answer = ask ? undefined : matchJarvisAnswer(heard);
    if (ask) command = { askAi: ask };
    else if (answer) command = { answer };
  }
  if (!command && !failed) {
    const target = wakeNumberCorrection(heard, prompt.targets.length);
    if (target) return offerWakeChoice(prompt, [String(target)], active,
      (_index, valid) => runWakeCommand({ select: target }, valid, false, '', false, true));
  }
  // The speech-error funnel (voice-funnel.ts): a mishearing of a command word ("ai chet") is repaired before any
  // Understanding provider sees it. Outside a follow-up window a sure match runs like a grammar match; in one (chatter
  // is likely) it is only context for Understanding, "ai chet (likely: ai chat)".
  let likely: string | undefined;
  if (!command && !failed && !resolved && heard.trim()) {
    const funnel = funnelTranscript(heard, wakeIntentScreen(prompt).commands);
    likely = funnel.hint;
    if (funnel.match && !inFollowUp) {
      command = funnel.match.command;
      diag(`Wake word funnel ${funnel.match.via} -> ${funnel.match.command}`, true, 'wake-word-timing');
    }
  }
  let understood = false;
  const parsed = command;
  const mode = wakeUnderstanding;
  const attempted = !resolved && !command && !failed && heard.trim() && mode !== 'off';
  const understand = attempted ? wakeIntentProvider(mode) : undefined;
  const badgeFor = (score: number) => mode === 'off' ? '' : `${understandingName[mode]} ${score}%`;
  const withBadge = (label: string) => intentBadge ? `${intentBadge} · ${label}` : label;
  if (attempted && !understand) {
    const missing = mode === 'jev-openrouter' && !demoConnection || mode === 'jev' && wakeJevReady && wakeJevKey?.saved === false;
    recordUnderstanding(mode, heard, { failure: { reason: missing ? 'missing-key' : 'unavailable' } });
  }
  // Understanding runs only for a paraphrase of a navigation command (docs/jarvis-navigation.md): its choices are the
  // commands that apply on this screen plus NOT_NAVIGATION. Jarvis never sends a transcript to AI Chat, a Claude or
  // Codex session or a lookup; anything else ends at "Not a navigation command".
  if (understand && mode !== 'off') {
    understood = true;
    const stillCurrent = () => active() && wakePrompt === prompt && !prompt.closing && current === prompt.owner
      && glassesState.items === prompt.page && activeModule === prompt.module && mode === wakeUnderstanding && !wakePauseReason();
    const start = performance.now();
    // A slow provider must not look like a missed command: the transcript and "Understanding…" until it answers.
    void showWakeCaption({ phase: 'understanding', state: tr('wakeIntentThinking'), words: heard });
    try {
      const verdict = await timeWakeWork('understand', understandVoice(heard, wakeIntentScreen(prompt), understand, inFollowUp, voiceIntentAutoRunScore[mode], likely));
      if (!stillCurrent()) return;
      recordUnderstanding(mode, heard, { ranking: verdict.ranking, failure: verdict.kind === 'retry' ? verdict.failure : undefined });
      if (verdict.ranking) intentBadge = badgeFor(verdict.ranking[0].score);
      diag(`Wake word understanding ${mode} ${verdict.kind} ${Math.round(performance.now() - start)}ms`, true, 'wake-word-timing');
      if (verdict.kind === 'confirm') return offerWakeChoice(prompt,
        verdict.choices.map(choice => `${clipBytes(wakeIntentLabel(choice.action!), 32)} ${choice.score}%`),
        active, (i, valid) => runWakeCommand(verdict.choices[i].action!, valid, false, '', false, true,
          badgeFor(verdict.choices[i].score)) as Promise<boolean>);
      if (verdict.kind === 'run') command = verdict.choice.action;
    } catch (error) {
      if (!stillCurrent()) return;
      recordUnderstanding(mode, heard, { failure: intentFailureFromError(error) });
      diag(`Wake word understanding ${mode} unavailable`, true, 'wake-word-timing');
    }
  }
  if (command && (typeof command !== 'object' || !('select' in command) || prompt.targets[command.select - 1])) {
    prompt.dispatching = true;
    try {
      await prompt.writes;
      if (!active() || prompt.closing || current !== prompt.owner) return;
      if (command === 'powerLevel' || command === 'maximumPowerLevel') {
        await closeWakePrompt(prompt, true);
        return await startPowerLevelScan(prompt.owner, {
          force: command === 'maximumPowerLevel',
          active,
          announce: label => { void showWakeResult(intentBadge ? '' : heard, withBadge(label)); },
        });
      }
      const changed = await wakeDeadline(dispatchWakeCommand(command, prompt, active), 15_000, 'Command page load timed out');
      if (!active() || wakePrompt !== prompt) return;
      if (changed || changed === 0) {
        await closeWakePrompt(prompt, true);
        if (!active()) return false;
        const label = typeof changed === 'string' ? changed : intentBadge ? wakeIntentLabel(command) : wakeCommandLabel(command);
        // Phase 3: the HUD shows the result in its panel. Elsewhere a navigation replaces the popup with the new page,
        // and a command that stays on the page closes it, unless it returns a note to read ("Page 5 (last page)").
        if (current?.kind === 'text' && current.hud || typeof changed === 'string') void showWakeResult(intentBadge ? '' : heard, withBadge(label));
        else {
          wakeLastResult = undefined;
          void clearWakeCaption();
        }
        if (command === 'stop' && parsed !== 'stop') wakeWord.interrupt();
        // Learn from use: a command that followed a miss within 10 s names what the miss meant.
        if (typeof command === 'string' && command !== 'stop') mishearings.resolved(command, 'voice', heard);
        return true;
      }
      failed = true;
    } catch (error) {
      cancelModuleSwitch();
      failed = true;
      diag(`Wake word: ${(error as Error).message}`, true, 'wake-word');
      if (active() && wakePrompt === prompt && current !== prompt.owner) {
        if (activeModule !== prompt.module) { selectModule(prompt.module); cancelModuleSwitch(); }
        await show(prompt.owner, false, true);
        if (prompt.owner.kind === 'text' && prompt.owner.hud && current === prompt.owner) hudHome.start();
        prompt.page = glassesState.items;
      }
    } finally { prompt.dispatching = false; }
  }
  if (!active() || wakePrompt !== prompt || current !== prompt.owner) return;
  if (activeModule !== prompt.module) { selectModule(prompt.module); cancelModuleSwitch(); }
  // In the follow-up window, unrecognised nearby speech never flashes "Not a navigation command" and never closes
  // targets; a sentence Understanding read and rejected does.
  if (heard.trim() && !failed && !resolved) mishearings.miss(heard);
  if (inFollowUp && !failed) {
    if (understood) void showWakeResult('', tr('wakeNotNavigation'));
    else showWakeFollowChatter();
    return false;
  }
  // Initial wake unmatched (or failed command): clear numbered marks and show note in the home for 1.5 s without flashing.
  // "Not a navigation command" carries no score badge: it has to fit one line of the 280 px list home, and the
  // phone's "Last result" line keeps the scores.
  await closeWakePrompt(prompt, true);
  if (active()) await showWakeResult('', failed ? withBadge(tr('wakeFailed')) : tr('wakeNotNavigation'));
  return false;
}

async function resolveListPage(pages: ListPageJump, target: number, active: () => boolean) {
  if (pages.last !== undefined) return Math.min(target, pages.last);
  if (target <= pages.index) return target;
  if (!pages.exists) return pages.index;
  if (await pages.exists(target)) return target;
  // Live lists can expose only "of many" until the bridge finishes counting.
  // Probe halfway between the mounted page and the empty one without drawing intermediate pages.
  let first = pages.index, end = target;
  while (active() && end - first > 1) {
    const middle = Math.floor((first + end) / 2);
    if (await pages.exists(middle)) first = middle;
    else end = middle;
  }
  return first;
}

async function jumpWakePage(screen: Screen, requested: number, active: () => boolean): Promise<boolean | string> {
  const clampNote = (at: number) => at < requested ? tr('wakeLastPage', at) : true;
  const index = requested - 1;
  if (screen.kind === 'list') {
    const pages = screen.pageJump;
    if (!pages || screen.paging || modulePending) return false;
    screen.paging = true;
    try {
      const target = await resolveListPage(pages, index, active);
      if (!active() || current !== screen || !wakeDispatching()) return false;
      if (target !== pages.index) await pages.open(target);
      const actual = current?.kind === 'list' ? current.pageJump?.index : undefined;
      return actual === undefined ? false : clampNote(actual + 1);
    } finally { screen.paging = false; }
  }
  const before = screen.pageTarget ?? screen.offset ?? 0;
  if (screen.imageView) {
    const view = screen.imageView;
    if (view.mode === 'read' && view.text !== undefined && !view.note) {
      const target = Math.min(index, imageTextPages(view.text).length - 1);
      if (target !== view.textPage) await moveImage(screen, target - view.textPage);
      await readerWrites;
      return clampNote(target + 1);
    }
    const regions = view.mode === 'zoom' && view.image && view.regions > 1;
    const target = Math.min(index, (regions ? view.regions : view.count) - 1);
    const step = target - (regions ? view.region : view.numbers.indexOf(view.n));
    if (!regions && view.mode === 'zoom' && step) view.image = undefined;
    if (step) await moveImage(screen, step);
    return clampNote(target + 1);
  }
  if (screen.tickerView || screen.sharePage) {
    const count = screen.tickerView?.pages.length ?? sharePages(screen).length;
    if (!count) return false;
    const target = Math.min(index, count - 1);
    if (target !== before) {
      const moved = screen.tickerView ? await moveTickerPage(screen, target - before) : await moveSharePage(screen, target - before);
      if (!moved) return false;
    }
    return clampNote(target + 1);
  }
  if (!screen.reader || screen.voice) return false;
  if (screen.reader instanceof DocReader && screen.reader.structure?.pages.length) {
    const pages = screen.reader.structure.pages;
    const target = Math.min(index, pages.length - 1);
    await jumpDocument(screen, screen.reader, pages[target], true, true);
    return screen.reader.position === pages[target] && clampNote(target + 1);
  }
  const target = Math.min(index, readerLayout(screen).length - 1);
  if (target !== before) {
    await flipReader(screen, target - before, false);
    await readerWrites;
    if (screen.offset !== target) return false;
  }
  return clampNote(target + 1);
}

// Polls for a page change that a handler started without returning it, up to `ms`.
async function waitForWakeChange(changed: () => boolean, ms: number) {
  const until = performance.now() + ms;
  while (!changed() && performance.now() < until) await new Promise(resolve => setTimeout(resolve, 50));
  return changed();
}

async function dispatchWakeCommand(command: Exclude<WakeCommand, 'powerLevel' | 'maximumPowerLevel'>, prompt: NonNullable<typeof wakePrompt>,
  active: () => boolean): Promise<boolean | string | number> {
  const s = prompt.owner;
  const changed = () => current !== s || glassesState.items !== prompt.page;
  const remount = async () => {
    if (wakeDispatching() && wakePrompt === prompt) await show(s, false, true);
  };
  if (typeof command === 'object') {
    if ('select' in command) {
      await prompt.targets[command.select - 1]();
      return true;
    }
    if ('page' in command) return jumpWakePage(s, command.page, active);
    if ('answer' in command) return runJarvisAnswer(command.answer, s, active);
    if ('askAi' in command) return runAskAiByVoice(command.askAi, s);
    if (s.kind !== 'text' || !(s.reader instanceof DocReader) || !s.reader.real || !s.reader.structure) return false;
    const offset = goToOffset(String(command.percent), s.text.length, []);
    if (offset === null) return false;
    await jumpDocument(s, s.reader, offset, true, true);
    return s.reader.position === offset;
  }
  switch (command) {
    case 'stop': return true;
    // runWakeCommand answers a repeated wake word before dispatch; nothing changes on the page.
    case 'ack': return false;
    case 'hud': await showHud(); return true;
    case 'next': case 'previous': {
      const step = command === 'next' ? 1 : -1;
      if (s.kind === 'list') return turnListPage(s, step);
      if (s.keysPage) return turnKeysPage(s, step > 0);
      if (s.imageView) return moveImage(s, step, remount);
      if (s.comparison) { await moveComparison(s, step, remount); return true; }
      if (s.sharePage) return moveSharePage(s, step, remount);
      if (s.tickerView) return moveTickerPage(s, step, remount);
      return s.reader ? flipReader(s, step, false, remount) : false;
    }
    case 'refresh':
      if (s.kind === 'text' && s.hud) { await hudHome.feed.tick(); await remount(); if (current === s) hudHome.start(); }
      else if (s.kind === 'text' && (s.reader?.coding || s.reader?.refreshOnEnd)) {
        const loaded = await s.reader.load();
        if (wakePrompt !== prompt || !wakeDispatching()) return false;
        if (s.reader instanceof ChatReader) { s.reader.clearNotice(); s.reader.clearCarriedTranscribed(); }
        Object.assign(s, loaded, { pages: undefined, offset: undefined, pageText: undefined, reading: false, tail: true });
        await remount();
        if (s.reader instanceof ChatReader && current === s) void translateChat(s, s.reader);
      } else await s.menuActions?.find(action => action.id === 1001)?.run();
      return changed();
    // Esc / u / double-click: back, or the HUD from a page with no way back. Already on the HUD: nothing to do.
    case 'back':
      if (s.kind === 'text' && s.hud) return false;
      if (s.onBack) await Promise.resolve(s.onBack());
      else await showHud();
      // Some back handlers start a page that loads first (a module list fetches its rows) and return at once.
      return changed() || waitForWakeChange(changed, 3000);
    // Tab / Shift+Tab from anywhere: the next or previous module's list (the keyboard does it on a module list).
    case 'nextModule': case 'previousModule': {
      const target = stepModule(modules, activeModule, command === 'nextModule' ? 1 : -1);
      if (target === activeModule || modulePending) return false;
      await finishModuleSwitch(s, selectModule(target));
      return changed();
    }
    // Ctrl+, and Ctrl+E: lists whose rows the follow-up window then numbers ('menu', then 'three').
    case 'menu':
      await showActionMenu(s);
      return changed();
    case 'recent':
      await showRecent(1, undefined, s);
      return changed();
    // ?: the voice commands page itself.
    case 'commands':
      if (s.kind === 'text' && s.keysPage) return turnKeysPage(s, true);
      await showKeys(undefined, true);
      return changed();
    case 'coding': case 'email': case 'chat': case 'reader': case 'ai': case 'markets':
      if (!modules.includes(command)) return false;
      if (activeModule === command && !modulePending) await showModule(undefined, true);
      else await finishModuleSwitch(s, selectModule(command));
      return changed();
  }
}

// ---- wake-word personal answers (Eugene, 2026-12-18: "Yes add", NO AI and NO tokens; app/src/jarvis-answers.ts) ----
// Each answer reads data the app already reads (the usage dials' /api/usage, the Messaging and Email modules, the email
// search) and shows fixed-wording rows on a Jarvis answer page: row 0 'JARVIS · <answer>', the rows in the list font,
// swipe pages, a tap (or the number key, or "number N" while Jarvis listens) opens the chat or email, double tap returns
// to the page Jarvis was called from. Nothing is sent to a model; reading a chat here does not mark it read.
const JARVIS_ANSWER_READ_MS = 10_000;
const jarvisRead = <T,>(work: Promise<T>, what: string) => wakeDeadline(work, JARVIS_ANSWER_READ_MS, `${what} timed out`);

async function runJarvisAnswer(answer: JarvisAnswer, owner: Screen, active: () => boolean): Promise<boolean> {
  // The popup says Jarvis is reading while the data comes in (a list read can take a second or two).
  void showWakeCaption({ phase: 'understanding', state: tr('jarvisLooking') });
  let view: AnswerView;
  try { view = await jarvisAnswerView(answer, owner); }
  catch (error) {
    diag(`Wake word answer ${answer.kind}: ${(error as Error).message}`, true, 'wake-word');
    return false;
  }
  if (!active() || current !== owner) return false;
  await showJarvisAnswer(owner, view);
  return current !== owner;
}

function jarvisAnswerView(answer: JarvisAnswer, owner: Screen): Promise<AnswerView> {
  switch (answer.kind) {
    case 'usage': return jarvisUsageView(answer);
    case 'catchUp': return jarvisCatchUpView();
    case 'mailFrom': return jarvisMailFromView(answer, owner);
    case 'latestFrom': return jarvisLatestView(answer, owner);
  }
}

// Usage: a fresh read through the PC bridge; without the bridge (or when the read fails) the last read of this app
// session, marked 'Saved <time> · PC not connected'; with neither, 'Usage needs the PC bridge'.
async function jarvisUsageView(answer: Extract<JarvisAnswer, { kind: 'usage' }>): Promise<AnswerView> {
  let usage: Usage | undefined;
  let saved: string | undefined;
  if (hudBridgeUp || demoConnection) {
    try { usage = await jarvisRead(readUsage(), 'Usage'); }
    catch (error) { diag(`Wake word usage: ${(error as Error).message}`); }
  }
  if (!usage && lastUsage) { usage = lastUsage.usage; saved = chatTime(lastUsage.at); }
  return usageAnswer(answer, usage, limit => formatReset(limit, usageResetMode), saved);
}

// The newest message's text of an unread chat for its catch-up row (the HUD's own read and cache, hudMessages).
async function jarvisChatPreview(item: ChatItem): Promise<string> {
  if (item.last) return item.last;
  const kept = hudMessageCache.get(item.id);
  if (kept && kept.date === item.date) return kept.message.text;
  const conversation = await activeChatApi().messages(item.id).catch(() => null);
  const last = conversation?.messages.filter(message => !message.own).at(-1);
  return last ? last.text || last.voice?.transcript || (last.media ? `[${last.media.toLowerCase()}]` : '') : '';
}

async function jarvisUnreadChats(): Promise<CatchUpChats> {
  if (!chat || !modules.includes('chat')) return 'off';
  try {
    const page = await jarvisRead(chat.list(0, 15, true), 'Messaging');
    const unread = page.items.filter(item => item.unread).sort((a, b) => b.date - a.date).slice(0, CATCH_UP_ITEMS);
    const items = await Promise.all(unread.map(async item => ({ chat: item, preview: await jarvisChatPreview(item), time: chatTime(item.date) })));
    return { unread: Math.max(page.unread ?? 0, unread.length), items };
  } catch (error) {
    diag(`Wake word catch up, Messaging: ${(error as Error).message}`);
    return 'failed';
  }
}

async function jarvisUnreadMail(): Promise<CatchUpMail> {
  if (!mail || !modules.includes('email')) return 'off';
  try {
    const page = await jarvisRead(mail.list(0, 9), 'Email');
    const items = page.items.filter(thread => thread.unread).sort((a, b) => b.date - a.date).slice(0, CATCH_UP_ITEMS)
      .map(thread => ({ thread, time: chatTime(thread.date) }));
    // Chesly: the unread thread count of its own read (a list page counts only the threads on it; 2026-12-18 fix).
    const count = cheslyMailActive() ? await chesly.hud.mailUnread().catch(() => null) : page.unread;
    return { unread: Math.max(typeof count === 'number' ? count : 0, items.length), items };
  } catch (error) {
    diag(`Wake word catch up, Email: ${(error as Error).message}`);
    return 'failed';
  }
}

async function jarvisCatchUpView(): Promise<AnswerView> {
  const [chats, mails] = await Promise.all([jarvisUnreadChats(), jarvisUnreadMail()]);
  return catchUpAnswer(chats, mails);
}

// Email from <name>: the senders of the newest Inbox threads (two pages) and of an email search for the spoken name,
// matched by name like the Messaging search (sound-alike names, spelled letters); several close senders make a numbered
// choice. The answer is the sender's newest threads, at most MAIL_FROM_ITEMS.
async function jarvisMailFromView(answer: Extract<JarvisAnswer, { kind: 'mailFrom' }>, owner: Screen): Promise<AnswerView> {
  const shown = displayName(answer.name);
  if (!mail || !modules.includes('email')) return { title: tr('jarvisMailFromTitle', shown), rows: [{ text: tr('jarvisMailOff') }] };
  // The email search (Ctrl+F's). A source without one (an older bridge) leaves the Inbox senders only.
  const searchMail = cheslyMailActive() ? chesly.mail.search : api.search?.mail;
  const search = async (q: string): Promise<MailThread[]> => {
    if (!searchMail) return [];
    try { return (await jarvisRead(searchMail(mail.currentMailbox(), q, 0, 20), 'Email search')).items; }
    catch (error) { diag(`Wake word email from: ${(error as Error).message}`); return []; }
  };
  const recent = async () => {
    const first = await jarvisRead(mail.list(0, 9), 'Email');
    return first.hasMore ? [...first.items, ...(await jarvisRead(mail.list(1, 9), 'Email')).items] : first.items;
  };
  const [hits, inbox] = await Promise.all([search(answer.name), recent().catch(() => [] as MailThread[])]);
  const outcome = matchName(answer.name, answer.spelled, sendersOf([...hits, ...inbox]), sender => sender.name);
  if (outcome.kind === 'none') return mailFromAnswer(shown, []);
  const senderView = async (sender: ReturnType<typeof sendersOf>[number]) => {
    // A sender found under another spelling ("Veronica" heard, "Veronika" in the Inbox): search the sender's own name too.
    const more = sender.name.toLowerCase() === answer.name.toLowerCase() ? [] : await search(sender.name);
    const own = sendersOf([...sender.threads, ...more]).find(other => other.key === sender.key)?.threads ?? sender.threads;
    return mailFromAnswer(sender.name, own.slice(0, MAIL_FROM_ITEMS).map(thread => ({ thread, time: chatTime(thread.date) })));
  };
  if (outcome.kind === 'one') return senderView(outcome.item);
  return choiceAnswer(tr('jarvisMailFromTitle', shown), outcome.choices, outcome.extra, sender => sender.name,
    async sender => showJarvisAnswer(owner, await senderView(sender)));
}

// Latest from <name>: the chat the name means in the Messaging list (the search pool: 400 chats, 30 s), then its newest
// message, who and when. Reading the messages does not mark the chat read; opening it from the answer does.
async function jarvisLatestView(answer: Extract<JarvisAnswer, { kind: 'latestFrom' }>, owner: Screen): Promise<AnswerView> {
  const shown = displayName(answer.name);
  if (!chat || !modules.includes('chat')) return { title: tr('jarvisLatestTitle', shown), rows: [{ text: tr('jarvisChatsOff') }] };
  const pool = await jarvisRead(loadChatPool(), 'Messaging');
  const outcome = matchName(answer.name, answer.spelled, pool.chats, item => item.title);
  if (outcome.kind === 'none') return { title: tr('jarvisLatestTitle', shown), rows: [{ text: tr('chatSearchNone', shown) }] };
  const latest = async (item: ChatItem) => {
    const conversation = await jarvisRead(activeChatApi().messages(item.id), 'Messaging');
    return latestAnswer(item, conversation.messages, date => chatTime(date));
  };
  if (outcome.kind === 'one') return latest(outcome.item);
  return choiceAnswer(tr('jarvisLatestTitle', shown), outcome.choices, outcome.extra, item => item.title,
    async item => showJarvisAnswer(owner, await latest(item)));
}

// The width an answer row's text may use, and its measure, in the list font (native text: the body's title width and
// its 60-byte cut, session-list.ts menuTitle; a pixel font: the module rows' title column).
function jarvisAnswerMetrics() {
  if (listText !== 'native') {
    const L = fineListLayout(listText);
    const measure = fineMeasure(listText);
    // Row 0 left of the Jarvis standby slot while wake-word is on (wakePixelButton), else the whole row.
    return { maxPx: L.right - L.titleX, measure, gap: L.space * 2, headPx: wakeHomeOn() ? 162 - L.titleX : L.right - L.titleX };
  }
  const bytes = (text: string) => new TextEncoder().encode(text).length;
  const measure = (text: string) => bytes(text) > 56 ? Number.POSITIVE_INFINITY : glassWidth(` ${text}`);
  return { maxPx: MENU_LEFT.width - 4, measure, gap: 8,
    headPx: wakeHomeOn() ? WAKE_LIST_HOME.xPosition - MENU_HEAD.xPosition - 6 : MENU_HEAD.width - 6 };
}

// The answer page. page: the page to show (swipes turn pages, as on every list).
async function showJarvisAnswer(owner: Screen, view: AnswerView, page = 0): Promise<void> {
  const { maxPx, measure, gap, headPx } = jarvisAnswerMetrics();
  // Row 0 is '<NAME> · <title>' where it fits; else the title alone where that fits (the standby slot beside it
  // already shows the name: "Krakora standby"); else row 0 is the name and the title is the first row ("Latest from
  // Veronika Kern"), so the title is never cut. A name too long for row 0 ends with '…' (assistant-name.ts).
  const full = answerHead(view.title, Number.POSITIVE_INFINITY, measure);
  const titleOnly = oneLine(view.title.replace(/[\p{Cc}\p{Cf}]/gu, ' '));
  const headFits = measure(full) <= headPx || measure(titleOnly) <= headPx;
  const lines = layoutAnswer(headFits ? view : { ...view, rows: [{ text: view.title, heading: true }, ...view.rows] }, maxPx, measure, gap);
  const pages = answerPages(lines, Math.max(2, listRows() - 1));
  const at = Math.max(0, Math.min(page, pages.length - 1));
  const shown: AnswerLine[] = pages[at];
  const head = measure(full) <= headPx ? full : headFits ? titleOnly : fitWithName(assistantLabel(), headPx, measure);
  const columns: SessionColumns[] = shown.map(line => ({ marker: line.marker ?? '', title: line.text, right: line.right, preserveSuffix: false }));
  const headings = [0, ...shown.flatMap((line, i) => line.heading ? [i + 1] : [])];
  const first = shown.findIndex(line => !line.heading);
  // The items a number picks: each row's open target once, in the answer's order (a choice's number is its own).
  const opens: AnswerOpen[] = [];
  for (const line of lines) if (line.open && !opens.includes(line.open)) opens.push(line.open);
  const open = (target: AnswerOpen | undefined) => target ? openJarvisAnswerItem(owner, view, at, target) : undefined;
  const screen: SessionMenuScreen = { kind: 'list', title: ' ', pickHead: head, items: [head, ...columns.map(compactRow)], columns, headings,
    selected: first < 0 ? -1 : first + 1, paintedSelection: first < 0 ? -1 : first + 1,
    count: pages.length > 1 ? `${at + 1}/${pages.length}` : '',
    onBack: () => { void leaveJarvisAnswer(owner); },
    onPick: i => { void open(shown[i - 1]?.open); },
    numberPick: n => open(opens[n - 1]),
    onPreviousPage: at > 0 ? () => showJarvisAnswer(owner, view, at - 1) : undefined,
    onNextPage: at + 1 < pages.length ? () => showJarvisAnswer(owner, view, at + 1) : undefined };
  await show(screen);
}

// Back from an answer: the page Jarvis was called from (the HUD restarts its feed).
async function leaveJarvisAnswer(owner: Screen) {
  if (owner.kind === 'text' && owner.hud) { await showHud(); return; }
  await show(owner, false, true);
}

function openJarvisAnswerItem(owner: Screen, view: AnswerView, page: number, target: AnswerOpen): unknown {
  const back = () => { void showJarvisAnswer(owner, view, page); };
  if ('chat' in target) return openChat(target.chat, back);
  if ('mail' in target) return openMail(target.mail, back);
  if ('usage' in target) {
    // The Usage page reads the bridge; without it the answer already shows what the app has.
    if (!hudBridgeUp && !demoConnection) return;
    enterPage('usage', back);
    return usage();
  }
  return target.run();
}

// ---- "Okay Krakora, ask AI" (Eugene approved 2026-12-18; app/src/jarvis-ask-ai.ts) ----
// Ask AI is offered where the long-press menu offers it (openAskAi, 2026-12-18): a chat, email or Reader document page,
// a module list, the HUD home or a Markets company page, with the AI Chat module on and the PC bridge reachable or the
// phone's own AI set up. Anywhere else Jarvis says so.
const ASK_AI_CANCEL_MS = 3000;
function askAiOffered(s: Screen): boolean {
  return !!askAiSourceFor(s);
}

async function runAskAiByVoice(ask: AskAiCommand, s: Screen): Promise<boolean | string> {
  if (!askAiOffered(s)) return tr('wakeAskAiUnavailable');
  // "ask AI": the screen's Ask AI as the long-press menu opens it (a new chat, or New and Continue).
  if (!ask.prompt) return openAskAi({ screen: s });
  await confirmAskAiPrompt(s, ask.prompt);
  return current !== s;
}

// "ask AI <words>": the prompt on a Jarvis page for ASK_AI_CANCEL_MS, then sent in a new Ask AI chat about this screen.
// Decision (2026-12-18): a cancel window rather than a confirm tap, as the coordinator's brief offered; the words were
// said on purpose after a fixed prefix, so the common case needs no second step. Send now skips the wait; Cancel, a
// double tap or "Okay Krakora, cancel" stop it and return to the page. Leaving the page in any other way stops it too.
// The chat is a draft until the prompt is sent (app/src/ai-draft.ts), so a cancel inside the window creates nothing.
async function confirmAskAiPrompt(owner: Screen, prompt: string) {
  // The page's source now (a list's rows as they are when the words were said).
  const source = askAiSourceFor(owner);
  if (!source) return;
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const send = async () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    await openAskAi({ context: source, prompt, screen: owner });
  };
  const cancel = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    // A module list draws itself again (its rows may have changed); any other page is shown as it was.
    if (owner.kind === 'list' && owner.module) void showModule();
    else if (owner.kind === 'text' && owner.hud) void showHud();
    else void show(owner, false, true);
  };
  await showJarvisAnswer(owner, { title: tr('jarvisAskAiTitle'), rows: [
    { text: `“${prompt}”`, heading: true, maxLines: 6 },
    { text: tr('jarvisAskAiSending', ASK_AI_CANCEL_MS / 1000), heading: true },
    { text: tr('jarvisAskAiSendNow'), open: { run: send } },
    { text: tr('jarvisAskAiCancel'), open: { run: cancel } },
  ] });
  const page = current;
  timer = setTimeout(() => { if (current === page) void send().catch(error => diag((error as Error).message)); else settled = true; }, ASK_AI_CANCEL_MS);
}

function resetGlassHold() {
  // Drop a pending or active Space hold with the glasses hold (no leftover recording / timer).
  if (spaceDown) {
    clearTimeout(spaceDown.timer);
    spaceDown = null;
  }
  holding = false;
  holdRevision++;
  releaseCapture = null;
  const closing = cancelCapture?.(true);
  if (closing) voiceClosing = closing.finally(() => { voiceClosing = undefined; });
  reconcileWakeWord();
}

// Voice hints on the full-screen voice page's instruction row.
const voiceReview = () => tr('voiceReview');
const voiceReturn = () => tr('voiceReturn');

// search(text, live): live() turns false when the user backs out (double tap) while the words are being transcribed or searched.
type VoiceTarget = { thread: Thread } | { search: (text: string, live: () => boolean) => Promise<void>; readerInput?: boolean } |
  { reply: (text: string) => Promise<boolean>; onResult: (sent: boolean) => void };
async function record(target: VoiceTarget, hold = false) {
  if ((hold && !holding) || recording !== null || cancelCapture || voiceClosing) return;
  wakeDictationRequests++;
  reconcileWakeWord();
  try { await recordVoice(target, hold); }
  finally {
    wakeDictationRequests--;
    reconcileWakeWord();
  }
}

async function recordVoice(target: VoiceTarget, hold: boolean) {
  const revision = holdRevision;
  diag('Hold received. Opening voice screen…');
  const background = current;
  const search = 'search' in target ? target.search : undefined;
  const voiceListening = () => hold ? tr(search ? 'voiceSearchListening' : 'voiceListening') : tr('recordingHint').split('\n')[0];
  if (search ? background?.kind !== 'list' || !(background.mailPicker || background.chatSearch || ('readerInput' in target && target.readerInput && background.textPicker))
    : background?.kind !== 'text' || !background.reader) return;
  if (!background) return;
  const phoneId = 'thread' in target && isAiHandle(target.thread.handle) && isPhoneAi(target.thread.handle.slice(3))
    ? target.thread.handle.slice(3) : '';
  // The bridge supplies live captions and handles the final transcript by default when reachable.
  // A selected phone voice mode uses the whole recording on release.
  const bridgeVoice = aiConnection === 'connected' && voiceAvailable;
  let phoneVoice: ReturnType<PhoneAi['voice']>;
  if (phoneId) {
    let notice = '';
    if (!phoneAi.keySaved) notice = tr('aiPhoneKeyError');
    else if (!bridgeVoice || phoneAi.transcriber) {
      try {
        phoneVoice = phoneAi.voice((await phoneAi.detail(phoneId)).model);
        if (!bridgeVoice && !phoneVoice) notice = tr('aiPhoneVoice');
      } catch (error) { notice = aiError((error as Error).message); }
    }
    if (current !== background || revision !== holdRevision || (hold && !holding)) return;
    if (notice) {
      if (background.kind === 'text') {
        document.getElementById('reply-status')!.textContent = notice;
        showVoiceOff(background, notice, true);
      }
      return;
    }
  }
  if (!phoneId && !voiceAvailable) {
    if (background.kind === 'text') showVoiceOff(background);
    return;
  }
  await (background.kind === 'text' ? readerWrites : sessionCursorWrites);
  if (current !== background || revision !== holdRevision || (hold && !holding)) return;
  const choiceMenu = background.kind === 'text' ? background.choiceMenu : undefined;
  const spokenChoice = (text: string) => choiceMenu?.kind === 'text'
    ? parseChoiceNumber(text)?.toString() ?? null
    : choiceNumber(text);
  const priorReading = background.kind === 'text' ? background.reading : undefined;
  // Hold opens a full-screen voice page that is already listening. Send or
  // cancel rebuilds the chat at its newest (bottom) page.
  if (background.kind === 'text') background.reading = true;
  stopPoll();
  clearInterval(statusAnimation);
  let overlayActive = true;
  let voiceWrites: Promise<void> = Promise.resolve();
  const voiceScreen: TextScreen = { kind: 'text', title: ' ', text: ' ', voice: true, voiceHint: voiceListening(), voiceTail: true };
  // Serialize page and row writes; the first call builds the voice page and
  // later calls replace only its transcript and instruction rows.
  const voiceShow = (text: string, hint: string, handlers: { onClick?: () => void; onBack?: () => void } = {}, tail = false) => {
    const write = voiceWrites.then(async () => {
      if (!overlayActive) return;
      const before = { text: voiceScreen.text, hint: voiceScreen.voiceHint, tail: voiceScreen.voiceTail };
      Object.assign(voiceScreen, { text: text || ' ', voiceHint: hint, voiceTail: tail, onClick: handlers.onClick, onBack: handlers.onBack });
      if (current !== voiceScreen) { await show(voiceScreen); return; }
      if (before.text !== voiceScreen.text || before.tail !== voiceScreen.voiceTail) {
        if (!await upgradeText(new TextContainerUpgrade({ containerID: VOICE_BODY.containerID, containerName: VOICE_BODY.containerName, content: voiceBodyText(voiceScreen) })))
          throw new Error('Glasses rejected the voice text update.');
      }
      if (before.hint !== hint && !await upgradeText(new TextContainerUpgrade({ containerID: VOICE_HINT.containerID, containerName: VOICE_HINT.containerName, content: hint || ' ' })))
        throw new Error('Glasses rejected the voice instruction update.');
    });
    voiceWrites = write.catch(() => {});
    return write;
  };
  // Return to the chat at its newest page (not the latest-response page).
  const closeVoice = async () => {
    if (!overlayActive) return;
    overlayActive = false;
    await voiceWrites;
    if (current === background && background.kind === 'text') {
      // The app can go into the background before the first voice page is mounted.
      background.reading = priorReading;
    }
    if (current !== voiceScreen && current !== background) return;
    if (current === voiceScreen && background.kind === 'text') {
      Object.assign(background, { reading: false, tail: true, offset: undefined, openAtResponse: false, pageTarget: undefined, pageWriting: false });
    }
    try { await show(background, false, true); }
    catch (e) { diag((e as Error).message); void showModule(); }
  };
  recording = [];
  const chunks = recording;
  const t0 = Date.now();
  let stopped = false, cancelled = false, submitted = false;
  let micStart: Promise<boolean> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let pending: Promise<void> | null = null;
  let lastBytes = 0, caption = '';
  const snapshot = () => {
    const pcm = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
    let offset = 0;
    for (const c of chunks) { pcm.set(c, offset); offset += c.length; }
    return pcm;
  };
  const cleanup = () => {
    clearInterval(tick);
    recording = null;
    releaseCapture = null;
  };
  const cancel = (restorePage = false) => {
    cancelled = true;
    stopped = true;
    cleanup();
    cancelCapture = null;
    const micOff = closeManualMic();
    if (restorePage) return Promise.all([closeVoice(), micOff, micStart]).then(() => {});
  };
  cancelCapture = cancel;
  const back = () => { cancel(); void closeVoice(); };
  const sendText = async (text: string, shown: string) => {
    if (cancelled || submitted || sending || 'search' in target) return;
    submitted = true;
    sending = true;
    cancelCapture = null;
    try {
      await voiceShow(shown, tr('sending'));
      if ('reply' in target) {
        target.onResult(await target.reply(text).catch(() => false));
        if (background.kind === 'text') background.activityLabel = background.reader?.statusText?.();
      } else if (choiceMenu && (choiceMenu.kind !== 'text' || spokenChoice(text))) {
        const value = spokenChoice(text);
        if (!value || !choiceMenu.options.some(o => o.value === value)) throw new Error(tr('sayOptionNumber'));
        await api.choice(target.thread.handle, choiceMenu.id, value);
      } else await sayToThread(target.thread, text);
      await closeVoice();
      if ('reply' in target && background.kind === 'text' && current === background) void refreshReader(background);
    } catch (e) {
      await voiceShow((e as Error).message, voiceReturn(), { onBack: () => { void closeVoice(); }, onClick: () => { void closeVoice(); } }).catch(e => diag((e as Error).message));
    } finally { sending = false; }
  };
  const stop = async (finish: boolean) => {
    // Root cause of "back goes too far" (2026-12-18): a double tap between the release (stopped) and the 'transcribing'
    // page (which brings the back handler) used to return here and do nothing, so the dictation finished and its result
    // replaced the list. Back after the release now cancels the dictation too.
    if (stopped) { if (!finish && !cancelled) back(); return; }
    if (!finish) { back(); return; }
    stopped = true;
    cleanup();
    await closeManualMic();
    try {
      await voiceShow(caption || tr('finishingTranscription'), tr('transcribing'), { onBack: back }, true);
      await pending;
      if (cancelled) return;
      const pcm = snapshot();
      if (phoneVoice === 'audio' && pcm.length) {
        await phoneAi.send(phoneId, tr('aiPhoneAudio'), pcm, phoneAiSendOptions());
        phone?.refreshAiChats();
        cancelCapture = null;
        await closeVoice();
        return;
      }
      const text = phoneVoice === 'transcribe' && pcm.length ? await phoneAi.transcribe(pcm)
        : pcm.length === lastBytes ? caption : (await api.transcribe(pcm)).text.trim();
      if (cancelled) return;
      cancelCapture = null;
      if (!text) {
        await voiceShow(tr('notHeard'), voiceReturn(), { onClick: () => { void closeVoice(); }, onBack: () => { void closeVoice(); } });
      } else if (search) {
        if (current === voiceScreen) await search(text, () => !cancelled);
        overlayActive = false;
      } else {
        cancelCapture = cancel;
        const choice = choiceMenu?.options.find(o => o.value === spokenChoice(text));
        const shown = choice ? `${choice.value}. ${choice.label}` : text;
        await voiceShow(shown, voiceReview(), { onClick: () => { void sendText(text, shown); }, onBack: back });
      }
    } catch (e) {
      if (cancelled) return;
      cancelCapture = null;
      const notice = e instanceof PhoneAiError ? aiPhoneFailure(e) : (e as Error).message;
      if (phoneId) document.getElementById('reply-status')!.textContent = notice;
      await voiceShow(notice, voiceReturn(), { onBack: () => { void closeVoice(); }, onClick: () => { void closeVoice(); } }).catch(e => diag((e as Error).message));
    }
  };
  if (hold) releaseCapture = () => { void stop(true); };
  const listeningHandlers = { onClick: hold ? undefined : () => { void stop(true); }, onBack: () => { void stop(false); } };
  try {
    await voiceShow(hold ? ' ' : tr('recordingHint').split('\n').slice(1).join('\n'), voiceListening(), listeningHandlers, true);
  } catch (e) {
    if (cancelled) return;
    // The voice page was rejected: the chat is still mounted, so resume it.
    cancel();
    overlayActive = false;
    current = background;
    if (background.kind === 'text') { background.reading = false; startReaderUpdates(background); }
    reconcileWakeWord();
    diag((e as Error).message);
    return;
  }
  if (stopped) return;
  micStart = (async () => {
    await micWrites;
    if (stopped) return false;
    const ok = await bridge.audioControl(true, AudioInputSource.Glasses).catch(() => false);
    if (stopped) await closeManualMic();
    return ok;
  })();
  const ok = await micStart;
  if (stopped) return;
  if (!ok) {
    cancel();
    await voiceShow(tr('micFailed'), voiceReturn(), { onClick: () => { void closeVoice(); }, onBack: () => { void closeVoice(); } });
    return;
  }
  diag('Recording — full-screen voice page.');
  tick = setInterval(() => {
    if (stopped) return;
    const sec = Math.floor((Date.now() - t0) / 1000);
    if (sec >= MAX_REC_SEC) { void stop(true); return; }
    if ((phoneId && !bridgeVoice) || pending) return; // Phone audio is sent on release, never for live captions.
    const pcm = snapshot();
    if (pcm.length < 16000 || pcm.length === lastBytes) return;
    pending = (async () => {
      try {
        const result = await api.transcribe(pcm);
        if (cancelled) return;
        lastBytes = pcm.length;
        caption = result.text.trim();
        if (!stopped && caption) await voiceShow(caption, voiceListening(), listeningHandlers, true);
      } catch { /* Final transcription reports errors; transient preview failure is not a send. */ }
      finally { pending = null; }
    })();
  }, 1500);
}

// The Usage page as bars, with separate headings for Antigravity model pools.
function usagePage(u: Usage, mode: ResetMode): UsagePage {
  const all = usageProviders(u);
  const ok = all.filter(([, v]) => v.status === 'ok');
  const ng = all.filter(([, v]) => v.status !== 'ok').map(([name, v]) => providerName(v.provider || name));
  const groups = ok.flatMap(([name, v]) => usageSections(v, 'glasses').map((section, index) => {
    const label = usageSectionLabel(section);
    return {
      name: index ? `  ${label}` : [providerName(v.provider || name), label].filter(Boolean).join(' · '),
      bars: section.rows.map(({ label, limit }) => ({
        label, percent: limit.remainingPercent ?? limit.usedPercent, reset: formatReset(limit, mode),
      })),
    };
  }));
  return { title: tr('usageTitle'), reset: tr('resetLine', resetModeLabel(mode)), groups,
    note: ng.length ? tr('unavailable', ng.join(', ')) : '', none: tr('noInfo') };
}

// Back: home, or the menu that opened it (pageUp.usage; kept while a reset-mode change redraws it).
function usage() {
  const leave = () => { void leavePage('usage', home); };
  return guard(tr('usageTitle'), async () => {
    const u = await readUsage();
    let writing = false;
    const screen: Extract<Screen, { kind: 'text' }> = { kind: 'text', title: tr('usageTitle'), text: '',
      fine: smallFont, usagePage: usagePage(u, usageResetMode), onBack: leave,
      onClick: () => { void update(true); } };
    const update = async (cycle = false) => {
      if (current !== screen || writing || (!cycle && screen.reading)) return;
      writing = true;
      try {
        if (cycle) {
          const next = RESET_MODES[(RESET_MODES.indexOf(usageResetMode) + 1) % RESET_MODES.length];
          await prefs.set('usage-reset-mode', next);
          if (current !== screen) return;
          usageResetMode = next;
          phone?.render();
        }
        if (current !== screen) return;
        // Redraw the page; paintFine sends only the tiles that changed (the reset row, the times).
        screen.usagePage = usagePage(u, usageResetMode);
        await paintFine(screen, 0);
      } catch (e) { diag((e as Error).message); }
      finally { writing = false; }
    };
    await show(screen);
    if (current === screen) poll = setInterval(() => {
      if (usageResetMode === 'absolute') void update();
    }, 60000);
  }, leave);
}

// 新規セッション: 作業場所 → エージェント → モデル → 最初の指示 → 確認
// Each step goes back one step; the first goes home, or to the menu that opened it
// (pageUp.newSession, kept while the later steps come back to this one).
function newSession() {
  const leave = () => { void leavePage('newSession', home); };
  return guard(tr('newTitle'), async () => {
    const ws = await api.workspaces();
    await show({
      kind: 'list',
      title: tr('step1'),
      items: ws.map((w) => w.name),
      onPick: (i) => ws[i] && pickAgent(ws[i]),
      onBack: leave,
    });
  }, leave);
}

function pickAgent(w: Workspace) {
  return guard(tr('newTitle'), async () => {
    const ps = await api.providers();
    await show({
      kind: 'list',
      title: tr('step2', w.name),
      items: ps.map((p) => `${p.ok ? '○' : '×'} ${p.id}  ${p.note}`),
      onPick: (i) => ps[i]?.ok && pickModel(w, ps[i]),
      onBack: newSession,
    });
  }, newSession);
}

function pickModel(w: Workspace, p: Provider) {
  if (p.models.length === 1) return pickPrompt(w, p, p.models[0]);
  return show({
    kind: 'list',
    title: tr('step3', p.id),
    items: p.models,
    onPick: (i) => pickPrompt(w, p, p.models[i]),
    onBack: () => pickAgent(w),
  });
}

function pickPrompt(w: Workspace, p: Provider, model: string) {
  return guard(tr('newTitle'), async () => {
    const prompts = await api.prompts();
    await show({
      kind: 'list',
      title: tr('step4'),
      items: prompts,
      onPick: (i) => confirm(w, p, model, i, prompts[i]),
      onBack: () => pickModel(w, p),
    });
  }, () => pickModel(w, p));
}

function confirm(w: Workspace, p: Provider, model: string, prompt: number, label: string) {
  return show({
    kind: 'list',
    title: `${w.name} / ${p.id} ${model} / ${label}`,
    items: [tr('launch'), tr('cancel')],
    onPick: async (i) => {
      if (i !== 0) return home();
      await show({ kind: 'text', title: tr('launching'), text: tr('waitingAgent') });
      await guard(tr('newTitle'), async () => {
        const r = await api.startSession({ workspaceId: w.id, agent: p.id, model, prompt });
        const text = r.sent || !prompt ? tr('launched') : tr('launchedNotSent', r.reason ?? '');
        await show({ kind: 'text', title: tr('newTitle'), text, onClick: home, onBack: home });
      }, home);
    },
    onBack: () => pickPrompt(w, p, model),
  });
}

// ---- 入力 ----

// Keys reach this page only while its WebView has keyboard focus. Eugene, 2026-11-27: the keyboard
// "does not work right away", only after switching modules on the phone. The page takes the focus
// itself at start, when it is shown again, and on every glasses gesture, unless a text box has it.
// Android gives the keyboard to the Even app's page only after a tap on it, which the page cannot
// do for itself. The phone page's top button (1.0.84; Eugene: "one press wakes the keyboard ...
// better than toggling back and forth") is that tap. Its state follows what is seen, not
// document.hasFocus() (1.0.83's banner hid on hasFocus() and did not help on G2):
// off at start, working after a tap that gives the WebView focus or after a key reaches it.
// The button and its hint return to off when the WebView loses focus or the page is hidden.
let keyState: KeyState = 'off';
const KEY_BLUR_GRACE_MS = 200;
let keyBlurTimer: ReturnType<typeof setTimeout> | undefined;
// Keeping the screen on while the keyboard is in use (Eugene, 2026-12-02: the keys stopped the moment the
// phone's screen went off; app/src/key-awake.ts says why only a screen kept on helps). Every key and the
// keyboard button's press hold the screen; Settings > Bluetooth keyboard shows how
// (wake lock, video, or not available). The black cover (app/src/black-cover.ts) is opened by the header's
// Black screen button, shown while the keyboard is in use (Settings had a second one until 2026-12-03).
let awakeStatus: AwakeStatus = 'idle';
// After an unlock (Eugene, 2026-12-03, on 1.0.160: "HUD desk not get the BT keyboard back, I have to presss the
// keyboard again"). Android sends a key to the native view that has the focus. After the lock screen that is no
// longer the Even app's WebView, and the page's own focus() (ensureKeyFocus) only asks; a touch on the WebView
// gives it the focus back (Android focuses a touched view that can take focus in touch mode; the keyboard
// button's press works only because it is such a touch: its handler calls nothing native). So when keys were
// in use as the page lost them (window blur, or the page hidden), the page shows
// 'Tap anywhere to reconnect the keyboard' when it is visible again, and the first tap anywhere does what the
// keyboard button does (reconnectTap); a tap on a control still does that control's job too.
let keysLost = false;
let reconnecting = false;
const pageTimers = {
  setTimeout: (fn: () => void, ms: number): unknown => setTimeout(fn, ms),
  clearTimeout: (id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>),
};
const awake = createKeyAwake({
  // navigator.wakeLock is undefined outside a secure context (and in the controller tests' host).
  wakeLock: () => typeof navigator === 'undefined' ? undefined : (navigator as unknown as { wakeLock?: WakeLockLike }).wakeLock,
  video: () => createAwakeVideo(typeof document === 'undefined' ? undefined : document),
  visible: () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  timers: pageTimers,
  changed: status => { awakeStatus = status; showKeyAwake(); },
  log: line => diag(line),
});
let cover: ReturnType<typeof createBlackCover> | undefined;
// A tap gave the WebView focus, or a key reached it. Hold the screen for KEY_AWAKE_IDLE_MS.
function confirmKeyCapture() {
  if (document.visibilityState === 'hidden') return;
  cancelKeyBlur();
  keysBack();
  setKeyState('working');
  awake.keyUsed();
}
function cancelKeyBlur() {
  if (keyBlurTimer === undefined) return;
  clearTimeout(keyBlurTimer);
  keyBlurTimer = undefined;
}
// The window lost the keys (blur) or the page was hidden: off, and remembered when keys were in use.
// A Space that was held must not leave a recording running when the key-up never arrives.
function loseKeys() {
  cancelKeyBlur();
  clearSpaceDown(true);
  if (keyState !== 'off') keysLost = true;
  setKeyState('off');
}
function keysBack() {
  keysLost = false;
  showReconnect(false);
}
function showReconnect(on: boolean) {
  reconnecting = on;
  const banner = document.getElementById('key-reconnect');
  if (banner) banner.hidden = !on;
}
// The first tap anywhere while the banner shows (a capture listener on the document, so it runs before the
// tapped control's own click): what the keyboard button does. The tap itself gave the WebView the keys back;
// here the DOM focus leaves a tapped button (Enter and Space then reach the glasses, as after the keyboard
// button), a tapped text box keeps it (ensureKeyFocus leaves text boxes alone), the button turns green and the
// screen is held. The control's own click still follows.
function reconnectTap(ev: Event) {
  if (!reconnecting) return;
  const target = ev.target as { tagName?: string; id?: string } | null;
  diag(`Keyboard: reconnected by a tap${target?.id ? ` on #${target.id}` : target?.tagName ? ` on ${target.tagName.toLowerCase()}` : ''}`);
  const active = document.activeElement as HTMLElement | null;
  if (active?.tagName === 'BUTTON') active.blur?.();
  ensureKeyFocus();
  confirmKeyCapture();
}
// Settings > Bluetooth keyboard: the switch and the method in use now.
function showKeyAwake() {
  const toggle = document.getElementById('key-awake') as HTMLInputElement | null;
  if (toggle) toggle.checked = awake.enabled();
  const status = document.getElementById('key-awake-status');
  if (status) status.textContent = tr(AWAKE_TEXT[awakeStatus]);
  const hudStartSelect = document.getElementById('hud-start') as HTMLSelectElement | null;
  if (hudStartSelect) hudStartSelect.value = hudStart ? 'on' : 'off';
}
// The page gets the key focus back after the cover opens or closes; the button that opened it (Black screen)
// must not keep the DOM focus, or Space and Enter would press it again under the cover. A draft's text box
// keeps its focus (ensureKeyFocus).
function coverKeepsFocus() {
  const active = document.activeElement as HTMLElement | null;
  if (active?.tagName === 'BUTTON') active.blur?.();
  ensureKeyFocus();
}
function setKeyState(next: KeyState) {
  if (next === keyState) return;
  keyState = next;
  showKeyFocus();
}
function showKeyFocus() {
  const button = document.getElementById('key-focus');
  if (!button) return;
  const text = tr(keyState === 'working' ? 'keyFocusWorking' : 'keyFocusWarn');
  button.className = keyButtonClass(keyState);
  button.setAttribute?.('data-state', keyState);
  button.setAttribute?.('aria-label', text); // the visible label is an icon (and a word where it fits)
  button.title = text;
  // The header's Black screen button: while the keyboard is in use, and not over its own cover. The header row
  // is fitted again when it shows or hides (its word shows where the row has room).
  const black = document.getElementById('black-screen');
  if (black) {
    const hidden = keyState === 'off' || !!cover?.isOpen();
    if (black.hidden !== hidden) { black.hidden = hidden; layoutHeader(); }
  }
  const hint = document.getElementById('key-hint');
  if (hint && hint.textContent !== text) hint.textContent = text;
}
// The header row: the language sets the tab names and the button's word, the viewport the room.
function layoutHeader() {
  fitHeader(document.getElementById('app-header') as HTMLElement | null);
}
function pressKeyButton() {
  // The tap has already given this page the keyboard. Move the DOM focus off the button to the body
  // (ensureKeyFocus), so Enter or Space reaches the glasses handlers instead of pressing it again.
  (document.activeElement as HTMLElement | null)?.blur?.();
  ensureKeyFocus();
  diag('Keyboard: button pressed');
  confirmKeyCapture();
}

function ensureKeyFocus() {
  const active = document.activeElement as HTMLElement | null;
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
  try {
    const body = document.body as HTMLElement | null;
    if (body && body.tabIndex < 0 && !body.hasAttribute?.('tabindex')) body.setAttribute('tabindex', '-1');
    window.focus?.();
    body?.focus?.({ preventScroll: true });
  } catch { /* A host without focus control: keys still arrive once the user taps the page. */ }
}

function onEvent(e: EvenHubEvent, fromGlasses = true) {
  const systemType = e.sysEvent?.eventType;
  if (systemType === OsEventTypeList.IMU_DATA_REPORT) {
    if (imuStart) {
      imuStart.reports++;
      renderImuDiagnostics();
      if (imuStart.reports === 1 || Date.now() - imuStart.lastLog >= 10_000) logImuStart();
    }
    const value = imuVector(e.sysEvent?.imuData);
    if (value) {
      const now = performance.now();
      if (headMotionSession) headMotionSession.test.sample(now, value);
      else sampleHeadMotionHud(now, value);
    }
    return;
  }
  // Press/release are system events even when another envelope accompanies them.
  const ev = [e.sysEvent, e.textEvent, e.listEvent].find(event =>
    event && [OsEventTypeList.LONG_PRESS_EVENT, OsEventTypeList.LONG_PRESS_RELEASE_EVENT].includes(event.eventType as OsEventTypeList))
    ?? e.listEvent ?? e.textEvent ?? e.sysEvent;
  // CLICK_EVENT(0) may be omitted from the event JSON.
  const type = ev?.eventType ?? OsEventTypeList.CLICK_EVENT;
  const physicalInput = !!e.menuItemClickEvent || (!!ev && (
    type <= OsEventTypeList.DOUBLE_CLICK_EVENT || type === OsEventTypeList.LONG_PRESS_EVENT || type === OsEventTypeList.LONG_PRESS_RELEASE_EVENT));
  if (fromGlasses && !e.audioEvent && physicalInput && powerExplosion.active()) {
    if ([e.sysEvent, e.textEvent, e.listEvent].some(event => event?.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT)) {
      powerExplosionLog('Power level explosion: cancelled by double-click');
      void powerExplosion.cancel();
    }
    return;
  }
  if (fromGlasses && !e.audioEvent && physicalInput && screenTimeout.consumeInput()) return;
  if (headMotionSession) {
    if (systemType === OsEventTypeList.SYSTEM_EXIT_EVENT || systemType === OsEventTypeList.ABNORMAL_EXIT_EVENT
      || systemType === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
      current = stopHeadMotionTest() ?? null;
      if (systemType === OsEventTypeList.FOREGROUND_EXIT_EVENT) headMotionRestore = current ?? undefined;
    } else {
      if ([e.sysEvent, e.textEvent, e.listEvent].some(event => event?.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT)) {
        closeHeadMotionTest();
      }
      return;
    }
  }
  if (g2SpeedSession) {
    if (systemType === OsEventTypeList.SYSTEM_EXIT_EVENT || systemType === OsEventTypeList.ABNORMAL_EXIT_EVENT
      || systemType === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
      current = stopG2SpeedTest() ?? null;
    } else {
      if ([e.sysEvent, e.textEvent, e.listEvent].some(event => event?.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT)) closeG2SpeedTest();
      return;
    }
  }
  if (systemType === OsEventTypeList.SYSTEM_EXIT_EVENT || systemType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    void powerExplosion.cancel(false);
    screenTimeout.stop();
    wakeForegroundRevision++;
    setWakeGlassesForeground('exited', systemType === OsEventTypeList.SYSTEM_EXIT_EVENT ? 'SYSTEM_EXIT' : 'ABNORMAL_EXIT');
    wakeHoldPending = false;
    if (current?.kind === 'text' && current.reader instanceof DocReader) void current.reader.flush();
    cancelModuleSwitch();
    cancelHudJarvisAnimations();
    stopBootAnimation(systemType === OsEventTypeList.SYSTEM_EXIT_EVENT ? 'SYSTEM_EXIT' : 'ABNORMAL_EXIT');
    stopPoll();
    clearInterval(statusAnimation);
    clearInterval(menuAnimation);
    clearInterval(menuPoll);
    current = null;
    applyMirrorPage(glassesState, undefined);
    strip?.changed();
    reconcileWakeWord();
    cancelCapture?.();
    return;
  }
  if (systemType === OsEventTypeList.FOREGROUND_EXIT_EVENT) {
    // Another app takes the glasses: end the sequence; FOREGROUND_ENTER repaints the page as usual.
    void powerExplosion.cancel(false);
    wakeForegroundRevision++;
    if (wakeGlassesForeground !== 'exited') setWakeGlassesForeground('background', 'FOREGROUND_EXIT');
    wakeHoldPending = false;
    stopBootAnimation('FOREGROUND_EXIT');
    reconcileWakeWord('FOREGROUND_EXIT');
    resetGlassHold();
    return;
  }
  if (!e.audioEvent) ensureKeyFocus();
  if (systemType === OsEventTypeList.FOREGROUND_ENTER_EVENT) {
    setWakeGlassesForeground('foreground', 'FOREGROUND_ENTER');
    const restoringHeadMotion = headMotionRestore && current === headMotionRestore;
    reconcileWakeWord('FOREGROUND_ENTER');
    // A cancelled recording is already returning to and repainting its underlying page.
    if (voiceClosing || restoringHeadMotion) return;
    const screen = current;
    if (!screen) return;
    const writes = screen.kind === 'text' ? readerWrites : sessionCursorWrites;
    if (screen.kind === 'text' && screen.hud) {
      // A delayed enter for the same menu return must leave the already-running scan
      // on its acknowledged page. A subsequent foreground exit changes the revision.
      if (pendingHudMenuPower?.owner !== screen && wakeCaption?.menuPowerFallbackRevision === wakeForegroundRevision
        && wakeCaption.page === screen.hudPage && screen.hudPage === glassesState.items
        && (screen.singleTileJarvisState?.power || screen.twinJarvisState?.power)) return;
      const previous = hudForegroundRepaint;
      const ready = (previous?.owner === screen ? previous.ready.catch(() => {}) : writes).then(async () => {
        if (current === screen) await show(screen, false, true);
      });
      const repaint = { owner: screen, ready };
      hudForegroundRepaint = repaint;
      void ready.then(() => {
        if (hudForegroundRepaint !== repaint) return;
        const pending = pendingHudMenuPower;
        if (pending?.owner === screen) return startHudMenuPower(pending);
      }).catch(e => {
        if (hudForegroundRepaint === repaint && pendingHudMenuPower?.owner === screen) {
          clearTimeout(pendingHudMenuPower.timer);
          pendingHudMenuPower = undefined;
        }
        diag((e as Error).message);
      }).finally(() => {
        if (hudForegroundRepaint === repaint) hudForegroundRepaint = undefined;
      });
      return;
    }
    void writes.then(() => {
      if (current === screen) return show(screen, false, true);
    }).catch(e => diag((e as Error).message));
    return;
  }
  if (e.menuItemClickEvent) {
    if (fromGlasses) confirmWakeForeground('menu input');
    const screen = current;
    if (screen?.kind === 'list' && ((screen.module && !modulePending) || screen.listRedraw)) {
      const action = (screen.menuActions && withKeysMenu(screen, screen.menuActions))?.find(a => a.id === e.menuItemClickEvent!.itemID);
      if (action) {
        closeReaderTabStrip(screen);
        void sessionCursorWrites.then(() => { if (current === screen) action.run(); });
      }
    } else if (screen?.kind === 'text' && ((screen.reader && !screen.voice) || screen === marketDetailScreen || screen === marketCompanyScreen || screen.hud)) {
      const action = (screen.menuActions && withKeysMenu(screen, screen.menuActions))?.find(a => a.id === e.menuItemClickEvent!.itemID);
      if (action) void readerWrites.then(() => { if (current === screen) return action.run(); }).catch(err => diag((err as Error).message));
    }
    return;
  }
  if (e.audioEvent) {
    if (fromGlasses && e.audioEvent.source !== AudioInputSource.Phone) confirmWakeForeground('glasses audio');
    if (recording) recording.push(e.audioEvent.audioPcm);
    else wakeWord.audio(e.audioEvent.audioPcm);
    return;
  }
  if (!ev) return;
  if (fromGlasses && (e.listEvent || e.textEvent || type === OsEventTypeList.CLICK_EVENT
    || type === OsEventTypeList.DOUBLE_CLICK_EVENT || type === OsEventTypeList.SCROLL_TOP_EVENT
    || type === OsEventTypeList.SCROLL_BOTTOM_EVENT || type === OsEventTypeList.LONG_PRESS_EVENT
    || type === OsEventTypeList.LONG_PRESS_RELEASE_EVENT)) confirmWakeForeground('glasses input');
  if (type === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) {
    wakeHoldPending = false;
    holding = false;
    releaseCapture?.();
    reconcileWakeWord();
    return;
  }
  const s = current;
  if (!s) return;
  const prompt = wakePrompt;
  if (wakeWord.following() && type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    if (prompt?.dispatching) cancelModuleSwitch();
    wakeWord.interrupt();
    return;
  }
  if (prompt?.owner === s && !prompt.closing) {
    if (!prompt.dispatching && prompt.actionHint && wakeCaption?.popup?.view.phase === 'awake') {
      if (type === OsEventTypeList.CLICK_EVENT) pickWakeTarget(prompt, prompt.ringTarget ?? 0);
      if (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
        const step = type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : 1;
        const count = prompt.targets.length;
        prompt.ringTarget = ((prompt.ringTarget ?? 0) + step + count) % count;
        void showWakeCaption({ phase: 'awake', state: tr('wakeSpeak') });
      }
    }
    if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
      if (prompt.dispatching) cancelModuleSwitch();
      wakeWord.interrupt();
    }
    if (type === OsEventTypeList.LONG_PRESS_EVENT) {
      wakeHoldPending = true;
      // Release the overlay and microphone before replaying the user's dictation hold.
      const closed = closeWakePrompt(prompt);
      reconcileWakeWord();
      void closed.then(() => {
        const replay = wakeHoldPending && current === prompt.owner && wakeForeground();
        wakeHoldPending = false;
        if (replay) onEvent(e, false);
      }).catch(error => diag((error as Error).message)).finally(reconcileWakeWord);
    }
    return;
  }
  // Finish old-page cursor writes before reusing the same native containers.
  // Ignore repeated swipes/clicks during a fetch so one edge gesture changes
  // exactly one page and cannot activate a row from the page being replaced.
  if (s.kind === 'list' && s.paging) return;
  // A HUD swipe cycles through the offered modules. A click opens the selected module.
  // A double-click ON THE HUD closes the app, as a module list's double-click did before the HUD (coordinator review
  // of b71a5de: the glasses must keep a way out). The keyboard never sends it here (gmailKey: Esc on the HUD does
  // nothing). A hold leaves the firmware's menu.
  if (s.kind === 'text' && s.hud) {
    if (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
      stepHudBall(s, type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : 1);
    } else if (type === OsEventTypeList.CLICK_EVENT) {
      if (pendingHudMenuPower?.owner === s) return; // The menu is still returning to the HUD.
      if (s.singleTileJarvisState?.power || s.twinJarvisState?.power) {
        void clearWakeCaption(true, true);
        return;
      }
      void openFromHud();
    } else if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
      // Exit mode 1 opens a confirmation. Only a host exit event can tell us
      // the user actually left the glasses page.
      cancelHudJarvisAnimations();
      hudHome.stop();
      cancelModuleSwitch();
      void glassesTransport.shutDownPageContainer(1).catch(error => diag((error as Error).message));
    }
    return;
  }
  // Swipes along an open strip leave the list's cursor in place.
  if (s.kind === 'list' && stripOpen(s)) {
    if (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
      moveListStrip(s, type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : 1);
      return;
    }
    if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) { closeListStrip(s); return; }
    if (type === OsEventTypeList.CLICK_EVENT) { pickListStrip(s); return; }
  }
  if (s.kind === 'list' && appListCursor(s) && (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT)) {
    if (s.module && modulePending) return;
    const step = type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : 1;
    let next = (s.selected || 0) + step;
    while (s.headings?.includes(next)) next += step; // Headings are not selectable.
    if ((next < 0 && s.onPreviousPage) || (next >= s.items.length && s.onNextPage)) {
      void turnListPage(s, step);
      return;
    }
    if (s.dimmingSaved !== undefined || s.twoColLeftRows !== undefined) {
      // Skip the title when wrapping, and repaint only the cursor on the same page.
      if (next < 1) next = s.items.length - 1;
      else if (next >= s.items.length) next = 1;
    } else if (next < 0 || next >= s.items.length || s.headings?.includes(next)) {
      // Past the first or last selectable row, and no page to turn: stay.
      return;
    }
    s.selected = next;
    if (s.module) { positions[s.module].cursor = s.selected; phone?.renderLists(); }
    if (!s.cursorWriting) sessionCursorWrites = updateSessionCursor(s);
    return;
  }
  if (s.kind === 'text' && (type === OsEventTypeList.SCROLL_TOP_EVENT || type === OsEventTypeList.SCROLL_BOTTOM_EVENT)) {
    if (s.keysPage) { void turnKeysPage(s, type === OsEventTypeList.SCROLL_BOTTOM_EVENT).catch(e => diag((e as Error).message)); return; }
    if (s.imageView || s.comparison || s.sharePage || s.tickerView || s.reader) {
      void turnGlassPage(s, type === OsEventTypeList.SCROLL_TOP_EVENT ? -1 : 1, true);
    } else s.reading = true;
    return;
  }
  if (type === OsEventTypeList.LONG_PRESS_EVENT) {
    diag(holding ? 'Hold received; waiting for button release.' : 'Hold event received.');
    if (!holding) {
      holding = true;
      reconcileWakeWord();
      const revision = ++holdRevision;
      const startHold = () => {
        if (!holding || holdRevision !== revision) return;
        const screen = current;
        if (screen?.kind === 'text') {
          if (screen.chatChoice !== undefined) {
            screen.chatChoice = undefined;
            void syncChatStatus(screen);
          }
          if (screen.reader instanceof DocReader) screen.reader.onHold?.();
          else screen.reader?.hold?.();
        } else screen?.onHold?.();
      };
      // A new hold can arrive before the previous microphone start has finished shutting down.
      if (voiceClosing) void voiceClosing.then(startHold);
      else startHold();
    }
    return;
  }
  if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    if (s.kind === 'text' && s.chatChoice !== undefined && s.reader instanceof ChatReader && !s.voice) {
      s.chatChoice = undefined;
      void syncChatStatus(s);
      return;
    }
    // A page with no way back (a module's list, a top-level notice) returns to the HUD.
    if (s.onBack) s.onBack();
    else void showHud();
    return;
  }
  if (type !== OsEventTypeList.CLICK_EVENT) return;
  if (s.kind === 'list') {
    if (appListCursor(s)) void pickGlassListRow(s, e.listEvent?.currentSelectItemIndex ?? s.selected ?? 0);
    else if (e.listEvent) void pickGlassListRow(s, e.listEvent.currentSelectItemIndex ?? 0);
  } else {
    s.onClick?.();
  }
}

async function pickGlassListRow(screen: SessionMenuScreen, index: number) {
  if (current !== screen || !listRowSelectable(screen, index)) return;
  if (screen.module && index === 0) { openStrip(screen); return; }
  // An active search: a tap on its row offers the two targets, the search box and Clear.
  if (index === 1 && screen.chatSearch && screen.module === 'chat' && chatSearchActive() && !chatSearch!.typing && !modulePending) {
    screen.chatSearchChoice = 'search';
    paintReaderTabStrip(screen);
    return;
  }
  const tabs = index === 1 && listReaderTabs(screen);
  if (tabs && !modulePending) {
    screen.readerTabChoice = selectedReaderTab(tabs, readerTab);
    paintReaderTabStrip(screen);
    return;
  }
  // The opened row is the list position: Back returns to it, and j/k navigate from it.
  if (screen.module) { positions[screen.module].cursor = index; phone?.renderLists(); }
  if (appListCursor(screen)) await sessionCursorWrites;
  if (current === screen) return screen.onPick(index);
}

// ---- 接続設定(スマホ側の画面) ----

const $ = (id: string) => document.getElementById(id) as HTMLInputElement;

// Share what my glasses see (glasses-shot.ts): use the preview's scene pictures, loaded once each.
const sceneImages = new Map<Scene, Promise<HTMLImageElement | null>>();
function sceneImage(scene: Scene): Promise<HTMLImageElement | null> {
  const url = sceneUrl(scene);
  if (!url) return Promise.resolve(null);
  let image = sceneImages.get(scene);
  if (!image) {
    image = new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => { sceneImages.delete(scene); resolve(null); };
      img.src = url;
    });
    sceneImages.set(scene, image);
  }
  return image;
}
async function glassesPicture() {
  if (isBlank(glassesState)) return null;
  const canvas = await drawGlassesShot({
    makeCanvas: (width, height) => Object.assign(document.createElement('canvas'), { width, height }) as unknown as ShotCanvas,
    scene: sceneImage,
    font: '"HD Mono", ui-monospace, monospace',
  }, glassesState, strip?.scene() ?? 'office');
  return { png: await canvasPng(canvas), name: shotName(new Date()) };
}

const retainedDiagnostics: { line: string; key?: string }[] = [];
// key (2026-12-04): a retained line that replaces its own previous value (the Email open timing), moved to the end,
// so repeated opens keep one line and never push the startup line out of the twelve.
function diag(line: string, retain = false, key?: string) {
  // Keep hardware events visible when a fallback or a routine update replaces the latest message.
  if (retain) {
    const previous = key === undefined ? -1 : retainedDiagnostics.findIndex(entry => entry.key === key);
    if (previous >= 0) retainedDiagnostics.splice(previous, 1);
    retainedDiagnostics.push({ line, key });
    if (retainedDiagnostics.length > 12) retainedDiagnostics.shift();
  }
  const lines = retainedDiagnostics.map(entry => entry.line);
  $('diag').textContent = (retain ? lines : [...lines, line]).join('\n');
}

const HEAD_MOTION_KEY = 'hud-head-motion';
let imuStart: { pace: ImuReportPace; result: string; reports: number; lastLog: number } | undefined;
function logMotion(line: string) {
  void api.diagPage(`[diag] Head motion: ${line}`).catch(() => {});
}
function logImuStart() {
  if (!imuStart) return;
  imuStart.lastLog = Date.now();
  logMotion(`IMU start (P${imuStart.pace}): ${imuStart.result} | IMU reports received: ${imuStart.reports}`);
}
function renderImuDiagnostics() {
  const output = document.getElementById('imu-diagnostics');
  if (!output || !imuStart) return;
  output.hidden = false;
  output.textContent = `IMU start (P${imuStart.pace}): ${imuStart.result}\nIMU reports received: ${imuStart.reports}`;
}
const controlImu = createImuControl<ImuReportPace>(async (on, pace) => {
  if (pace === undefined) {
    logImuStart();
    return bridge.imuControl(on, pace);
  }
  imuStart = { pace, result: 'pending', reports: 0, lastLog: 0 };
  renderImuDiagnostics();
  logImuStart();
  try {
    const accepted = await bridge.imuControl(on, pace);
    // The SDK maps a missing host acknowledgement to false. Report that separately from a rejected call.
    imuStart.result = accepted === true ? 'accepted' : 'no positive acknowledgement';
    return accepted;
  } catch (error) {
    imuStart.result = 'error';
    throw error;
  } finally {
    renderImuDiagnostics();
    logImuStart();
  }
});
let headMotionGui: ReturnType<typeof mountHeadMotionTest>;
let headMotionSession: { previous: Screen; test: ReturnType<typeof createHeadMotionTest>; mounting: boolean } | undefined;
let headMotionRestore: Screen | undefined;
let headMotionOn = false;
let headMotionCalibration = DEFAULT_G2_IMU;
let headMotionStatus: ImuHudStatus = 'off';
let headMotionOffset = IMU_CENTER;
let motionForegroundRevision: number | undefined;
let headMotionHud: { owner: TextScreen; config: ImuConfig; stream: ReturnType<ImuHudStreamFactory> } | undefined;

function motionPause(allowBackgroundProbe = false) {
  if (wakeGlassesForeground === 'exited') return 'glasses app exited';
  if (document.visibilityState === 'hidden' || !wakePageActive) return 'phone page hidden';
  if (wakeGlassesDisconnected() || glassesStatus?.isInCase === true) return 'glasses disconnected or in case';
  // Wear detection can disagree with a connected host actively displaying a page.
  if (!allowBackgroundProbe && wakeGlassesForeground === 'background' && motionForegroundRevision !== wakeForegroundRevision) {
    return 'awaiting glasses foreground';
  }
}

function refreshMotionPhoneForeground() {
  // An action in visible Settings is also evidence of a resumed WebView if pageshow was missed.
  if (document.visibilityState === 'visible') setWakePageActive(true, 'motion settings');
}

function publishHeadMotionStatus(status: ImuHudStatus) {
  if (headMotionStatus === status) return;
  headMotionStatus = status;
  phoneHud?.renderHeadMotionStatus?.();
  const reason = {
    style: 'Select a HUD style with motion support', paused: 'Open the HUD on the connected glasses',
    refused: 'IMU reporting refused', noReports: 'No IMU reports within 2 s', active: 'Active',
    waiting: 'Waiting for IMU reports', off: 'Off',
  }[status];
  diag(`[diag] Head-motion HUD: ${reason}`, true, HEAD_MOTION_KEY);
}

let motionBlock: string | undefined;
function syncHeadMotionHud(repaint = true) {
  const s = current;
  const config = headMotionCalibration;
  const style = hudHome.style().id;
  // The host must have acknowledged the HUD page before the HUD takes over from the probe.
  const block = motionPause() ?? (headMotionSession ? 'calibrating' :
    s?.kind !== 'text' || !s.hudPage || s.hudPage !== glassesState.items || s.hudPageStyle !== style ? 'HUD page not mounted' : undefined);
  const visibleHud = !block && s?.kind === 'text';
  const motion = privateHudStyle(style)?.motion;
  const nextBlock = headMotionOn && motion ? block : undefined;
  if (nextBlock !== motionBlock) {
    motionBlock = nextBlock;
    if (nextBlock) logMotion(`paused: ${nextBlock}`);
  }
  const unavailable = imuHudAvailability(headMotionOn, !!motion, visibleHud);
  const owner = !unavailable && visibleHud ? s : undefined;
  if (owner && headMotionHud?.owner === owner && headMotionHud.config === config) return;
  const previous = headMotionHud;
  headMotionHud = undefined;
  if (previous) {
    previous.stream.stop();
    void controlImu().catch(() => undefined);
    if (headMotionOffset !== IMU_CENTER) {
      headMotionOffset = IMU_CENTER;
      if (repaint && s === previous.owner) void repaintHud(s);
    }
  }
  if (!owner || !motion) {
    if (unavailable) publishHeadMotionStatus(unavailable);
    return;
  }
  const stream = motion.createStream(config.calibration, publishHeadMotionStatus, next => {
    if (headMotionOffset === next) return;
    headMotionOffset = next;
    if (current === owner && owner.hudPage) void repaintHud(owner);
  });
  headMotionHud = { owner, config, stream };
  phoneHud?.renderHeadMotionStatus?.();
  const acknowledge = (accepted: boolean | void) => {
    stream.result(accepted);
    if (headMotionHud?.stream === stream) phoneHud?.renderHeadMotionStatus?.();
  };
  void controlImu(config.pace).then(acknowledge, () => acknowledge(false));
}

function sampleHeadMotionHud(now: number, value: ImuVector) {
  const motion = headMotionHud;
  if (!motion || current !== motion.owner || !motion.owner.hudPage) return;
  motion.stream.sample(now, value);
  phoneHud?.renderHeadMotionStatus?.();
}

function stopHeadMotionTest() {
  const session = headMotionSession;
  if (!session) return;
  headMotionSession = undefined;
  session.test.stop();
  return session.previous;
}

function closeHeadMotionTest() {
  const previous = stopHeadMotionTest();
  if (previous) resumeHeadMotionPage(previous);
}

function resumeHeadMotionPage(previous: Screen) {
  void show(previous, false, true).then(() => {
    if (current === previous && previous.kind === 'text' && previous.hud) hudHome.start();
  }).catch(error => diag(String(error)));
}

function toggleHeadMotionTest(pace: ImuReportPace) {
  if (headMotionSession) { closeHeadMotionTest(); return; }
  if (!headMotionGui) return;
  refreshMotionPhoneForeground();
  const blocked = motionPause(true) ?? (!current ? 'no current page' :
    (current.kind === 'text' && current.voice || holding || composing || recording || cancelCapture) ? 'input in progress' : undefined);
  if (!current || blocked) {
    logMotion(`calibration blocked: ${blocked}`);
    headMotionGui.status(tr('imuUnavailable'));
    return;
  }
  const previous = current;
  const write = <T,>(operation: () => Promise<T>): Promise<T> => {
    const next = pageBuilds.then(() => {
      if (headMotionSession?.test !== test) throw new Error('Head motion test ended');
      return operation();
    });
    pageBuilds = next.catch(() => undefined);
    return next;
  };
  const test = createHeadMotionTest(headMotionGui, {
    rebuildPageContainer: page => write(async () => {
      const revision = wakeForegroundRevision;
      const accepted = await glassesTransport.rebuildPageContainer(page);
      if (headMotionSession?.test === test) {
        headMotionSession.mounting = false;
        if (accepted && revision === wakeForegroundRevision) motionForegroundRevision = revision;
      }
      logMotion(accepted ? 'calibration page accepted' : 'calibration page refused');
      return accepted;
    }),
    textContainerUpgrade: data => write(() => bridge.textContainerUpgrade(data)),
  }, controlImu, pace, calibration => {
    if (headMotionSession?.test !== test) return;
    if (calibration) {
      headMotionCalibration = { calibration, pace, calibratedAt: Date.now() };
      phoneHud?.render();
      void realPrefs.set(IMU_CALIBRATION_KEY, JSON.stringify(headMotionCalibration))
        .then(saved => { if (saved === false) diag('[diag] Head-motion HUD: calibration save refused', true); })
        .catch(() => diag('[diag] Head-motion HUD: calibration save failed', true));
    }
    closeHeadMotionTest();
  });
  // A user-requested calibration can probe a mounted page after a missed FOREGROUND_ENTER.
  headMotionSession = { previous, test, mounting: true };
  current = null;
  cancelModuleSwitch();
  cancelHudJarvisAnimations();
  hudHome.stop();
  stopPoll();
  clearInterval(statusAnimation);
  clearInterval(menuAnimation);
  clearInterval(menuPoll);
  reconcileWakeWord();
  void Promise.allSettled([pageBuilds, readerWrites, panelWrites, sessionCursorWrites, listTileWrites, wakeCaptionWrites, micWrites])
    .then(() => { if (headMotionSession?.test === test) void test.start(); });
}

let g2SpeedSession: { previous: Screen; abort: AbortController; finished: boolean } | undefined;

function stopG2SpeedTest() {
  const session = g2SpeedSession;
  if (!session) return;
  g2SpeedSession = undefined;
  session.abort.abort();
  $('g2-speed-test').textContent = 'Run G2 display test';
  if (!session.finished) $('g2-speed-status').textContent = 'Test stopped.';
  return session.previous;
}

function closeG2SpeedTest() {
  const previous = stopG2SpeedTest();
  if (previous) void show(previous, false, true).catch(error => diag(String(error)));
}

async function openG2SpeedTest() {
  if (g2SpeedSession) { closeG2SpeedTest(); return; }
  const status = $('g2-speed-status');
  status.hidden = false;
  if (!current || glassesAway() || current.kind === 'text' && current.voice || holding || composing || recording || cancelCapture) {
    status.textContent = 'Open a page on connected glasses and finish any recording first.';
    return;
  }
  const output = document.querySelector<HTMLTextAreaElement>('#g2-speed-results')!;
  const copy = $('g2-speed-copy');
  output.value = '';
  copy.textContent = 'Copy results';
  output.hidden = copy.hidden = true;
  status.textContent = 'Preparing the G2 display test… Keep the phone app open for about one minute.';
  $('g2-speed-test').textContent = 'Stop G2 display test';

  const session = { previous: current, abort: new AbortController(), finished: false };
  g2SpeedSession = session;
  // Detach the normal screen so its pending writes stop at their ownership checks.
  // The existing idle lifecycle also pauses microphone work until the screen returns.
  current = null;
  cancelModuleSwitch();
  hudHome.stop();
  stopPoll();
  clearInterval(statusAnimation);
  clearInterval(menuAnimation);
  clearInterval(menuPoll);
  reconcileWakeWord();
  const signal = session.abort.signal;
  const write = <T,>(operation: () => Promise<T>): Promise<T> => {
    // A normal page rebuild waits for the last diagnostic call after a cancellation.
    const next = pageBuilds.then(() => { signal.throwIfAborted(); return operation(); });
    pageBuilds = next.catch(() => undefined);
    return next;
  };
  try {
    await Promise.allSettled([pageBuilds, readerWrites, panelWrites, sessionCursorWrites, listTileWrites, wakeCaptionWrites, micWrites]);
    await runG2SpeedTest({
      rebuildPageContainer: page => write(() => glassesTransport.rebuildPageContainer(page)),
      updateImageRawData: data => write(() => glassesTransport.updateImageRawData(data)),
      textContainerUpgrade: data => write(() => bridge.textContainerUpgrade(data)),
    }, signal, (message, results) => {
      status.textContent = message;
      if (results !== output.value) copy.textContent = 'Copy results';
      output.value = results;
      output.hidden = copy.hidden = !results;
    });
    if (signal.aborted) return;
    session.finished = true;
    $('g2-speed-test').textContent = 'Exit G2 display test';
  } catch (error) {
    if (signal.aborted) return;
    closeG2SpeedTest();
    status.textContent = `G2 display test stopped. ${error instanceof Error ? error.message : String(error)}`;
  }
}

async function copyG2SpeedResults() {
  const results = document.querySelector<HTMLTextAreaElement>('#g2-speed-results')!;
  try {
    await navigator.clipboard.writeText(results.value);
    $('g2-speed-copy').textContent = 'Copied';
  } catch {
    results.focus();
    results.select();
    $('g2-speed-status').textContent = 'Results selected. Use your phone’s Copy command.';
  }
}

type GlassesStatus = Pick<DeviceStatus, 'connectType' | 'isWearing' | 'batteryLevel' | 'isInCase'>;
let glassesStatus: GlassesStatus | undefined;
let hasReportedWorn = false;
const glassesAway = () => glassesStatus?.isWearing === false || glassesStatus?.isInCase === true
  || glassesStatus?.connectType === DeviceConnectType.Disconnected || glassesStatus?.connectType === DeviceConnectType.ConnectionFailed;

function renderGlassesStatus() {
  const line = $('glasses-device-status');
  if (!line) return;
  const status = glassesStatus;
  const parts: string[] = [];
  switch (status?.connectType) {
    case DeviceConnectType.Connected: parts.push(tr('glassesConnected')); break;
    case DeviceConnectType.Connecting: parts.push(tr('glassesConnecting')); break;
    case DeviceConnectType.Disconnected: parts.push(tr('glassesDisconnected')); break;
    case DeviceConnectType.ConnectionFailed: parts.push(tr('glassesConnectionFailed')); break;
  }
  if (status?.batteryLevel !== undefined) parts.push(new Intl.NumberFormat(getLang(), { style: 'percent' }).format(status.batteryLevel / 100));
  if (status?.isWearing === false) parts.push(tr('glassesNotWorn'));
  if (status?.isInCase) parts.push(tr('glassesInCase'));
  line.hidden = parts.length === 0;
  line.textContent = parts.length ? tr('glassesDeviceStatus', parts.join(' · ')) : '';
}

function updateGlassesStatus(status: DeviceStatus) {
  batteryDevice = { status, time: Date.now() };
  // Some hosts may always report false without a working wear sensor. Trust the
  // negative reading only after this session has received a positive reading.
  if (status.isWearing === true) hasReportedWorn = true;
  const next: GlassesStatus = {
    connectType: status.connectType ?? DeviceConnectType.None,
    isWearing: hasReportedWorn ? status.isWearing : undefined,
    isInCase: status.isInCase,
    batteryLevel: typeof status.batteryLevel === 'number' && status.batteryLevel >= 0 && status.batteryLevel <= 100 ? status.batteryLevel : undefined,
  };
  const previous = glassesStatus;
  if (previous?.connectType === next.connectType && previous.isWearing === next.isWearing
    && previous.isInCase === next.isInCase && previous.batteryLevel === next.batteryLevel) {
    reconcileWakeWord();
    return;
  }
  const wasAway = glassesAway();
  glassesStatus = next;
  hudHome.feed.syncLive();
  reconcileWakeWord();
  renderGlassesStatus();
  diag(`Glasses status: ${next.connectType}, battery=${next.batteryLevel ?? '?'}, worn=${next.isWearing ?? '?'}, in case=${next.isInCase ?? '?'}`, true);
  const away = glassesAway();
  if (wasAway === away) return;
  scheduleReaderPoll();
  if (!away) void readerPoll?.refresh().catch(e => diag((e as Error).message));
}

async function watchGlassesStatus() {
  // SDK 0.0.16 fills omitted fields with false/zero in both getDeviceInfo and the event.
  // Preserve absence at the shared parser, while it still has the original host fields.
  const fromJson = DeviceStatus.fromJson;
  DeviceStatus.fromJson = (raw: Partial<GlassesStatus & Pick<DeviceStatus, 'isCharging'>> | null | undefined) => {
    const status = fromJson(raw);
    if (typeof raw?.isWearing !== 'boolean') status.isWearing = undefined;
    if (typeof raw?.isInCase !== 'boolean') status.isInCase = undefined;
    if (typeof raw?.isCharging !== 'boolean') status.isCharging = undefined;
    if (typeof raw?.batteryLevel !== 'number') status.batteryLevel = undefined;
    return status;
  };
  let eventReceived = false;
  bridge.onDeviceStatusChanged?.(status => {
    eventReceived = true;
    updateGlassesStatus(status);
  });
  const info = await glassesTransport.getDeviceInfo();
  // A delayed initial read cannot overwrite a newer event. The phone can also have a ring.
  if (!eventReceived && info?.status && info.model !== DeviceModel.Ring1) updateGlassesStatus(info.status);
}

function showCodeOrigin(pairing: Pairing | null) {
  const hint = document.getElementById('pair-code-origin');
  if (!hint) return;
  const origin = pairing && 'origin' in pairing ? pairing.origin : undefined;
  hint.textContent = origin ? tr('codeAddress', origin) : '';
  hint.hidden = !origin;
}

// Demo mode keeps the pairing in a saved slot (app/src/demo-mode.ts; Eugene, 2026-12-01): the phone's
// storage through the bridge, read at call time.
const pairingStore: PairingStore = {
  get: key => bridge.getLocalStorage(key),
  set: (key, value) => bridge.setLocalStorage(key, value),
};
const powerLevelSecret = createPowerLevelSecret(pairingStore, randomPowerLevel);
async function nextPowerLevelReading(force = false) {
  try {
    return await powerLevelSecret.nextReading(force);
  } catch (error) {
    diag((error as Error).message, true, 'power-level');
    return force ? POWER_LEVEL_MAX : randomPowerLevel();
  }
}
const phoneAi = new PhoneAi({ get: key => bridge.getLocalStorage(key), set: (key, value) => bridge.setLocalStorage(key, value) });
let bridgeHasChat = false;
let bridgeHasMail = false;
let cheslyEventTimer: ReturnType<typeof setTimeout> | undefined;
const chesly = new CheslyClient({
  prefs: pairingStore,
  onStatus: () => { phone?.render(); },
  onEvent: event => onCheslyEvent(event),
});
const cheslyChatActive = () => !demoConnection && chesly.hasKey &&
  (chesly.chatSource === 'chesly' || (chesly.chatSource === 'auto' && (!hudBridgeUp || !bridgeHasChat)));
const cheslyMailActive = () => !demoConnection && chesly.hasKey &&
  (chesly.mailSource === 'chesly' || (chesly.mailSource === 'auto' && (!hudBridgeUp || !bridgeHasMail)));
const activeChatApi = (): ChatApi => cheslyChatActive() ? { ...chesly.chat, imageWithoutReadout: true } : api.chat;
const activeMailApi = (): MailApi => cheslyMailActive() ? { ...chesly.mail, imageWithoutReadout: true } : api.mail;
const activeChatSend = (chatId: string, text: string) => cheslyChatActive() ? chesly.chat.send(chatId, text) : api.chat.send(chatId, text);
const activeChatRead = (chatId: string) => cheslyChatActive() ? chesly.chat.read(chatId) : api.chat.read(chatId);
const withCheslyModules = (offered: GlassModule[]): GlassModule[] => {
  if (demoConnection || !chesly.hasKey) return offered;
  const set = new Set<GlassModule>(offered);
  if (cheslyChatActive()) set.add('chat');
  if (cheslyMailActive()) set.add('email');
  return offeredModules([...set], set.has('coding'));
};
function syncCheslyStream() {
  if (!demoConnection && (cheslyChatActive() || cheslyMailActive())) {
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden') chesly.startStream();
  } else {
    chesly.stopStream();
  }
}
function onCheslyEvent(event: CheslyEvent) {
  if (demoConnection) return;
  const chatObj = event.data?.chat as { id?: string; network?: string } | undefined;
  const isEmailEvt = chatObj?.network === 'email';
  moduleCache.delete(isEmailEvt ? 'email' : 'chat');
  // A new message while a search is active: the 30 s search pool would hide it.
  if (!isEmailEvt) chatPool = null;
  if (isEmailEvt) hudHome.feed.forget('mail');
  else hudHome.feed.forget('messages');
  clearTimeout(cheslyEventTimer);
  cheslyEventTimer = setTimeout(() => {
    if (current?.kind === 'text' && current.hud) {
      void hudHome.feed.tick();
      return;
    }
    if (current?.kind === 'list' && current.module === 'chat' && cheslyChatActive() && !current.paging) {
      void chatHome(positions.chat.page, undefined, current);
    } else if (current?.kind === 'list' && current.module === 'email' && cheslyMailActive() && !current.paging) {
      void mailHome(positions.email.page, undefined, current);
    } else if (current?.kind === 'text' && current.reader instanceof ChatReader && cheslyChatActive()) {
      const targetChatId = chatObj?.id || (typeof event.data?.chat_id === 'string' ? event.data.chat_id : '');
      if (targetChatId && current.reader.chat.id === targetChatId) {
        void current.reader.load().then(() => { if (current?.kind === 'text') void repaintChat(current); }).catch(() => {});
      }
    }
  }, 350);
}
async function applyCheslyChange() {
  const base = hudBridgeUp
    ? withPhoneAiModule(phoneMarketsModules(offeredModules([
      ...(bridgeHasChat ? ['chat'] : []),
      ...(bridgeHasMail ? ['email'] : []),
      ...modules.filter(m => m !== 'chat' && m !== 'email'),
    ]), !demoConnection), bridgeAiAvailable)
    : awayModules();
  modules = withCheslyModules(base);
  if (cheslyChatActive()) searchModules.add('chat');
  if (cheslyMailActive()) searchModules.add('email');
  chat?.setSortOffered(cheslyChatActive() ? true : chatSortBridge);
  mail?.resetCatalog();
  // A new chat source (bridge, Chesly): the search pool of the old one is wrong; the query itself stays.
  chatPool = null;
  moduleCache.delete('chat');
  moduleCache.delete('email');
  positions.chat.page = 0;
  positions.email.page = 0;
  hudHome.feed.forget('messages');
  hudHome.feed.forget('mail');
  syncCheslyStream();
  if (!modules.includes(activeModule)) {
    activeModule = modules[0] ?? 'reader';
  }
  phone?.refreshChesly?.();
  if (current?.kind === 'list' && current.module === 'chat' && modules.includes('chat')) {
    void chatHome(0);
  } else if (current?.kind === 'list' && current.module === 'email' && modules.includes('email')) {
    void mailHome(0);
  } else if (current?.kind === 'text' && current.hud) {
    void hudHome.feed.tick();
  }
}
const phoneAiSendOptions = () => ({
  bridgeReachable: aiConnection === 'connected' && aiCalendarOffered,
  calendarContext: (zone: string) => api.ai.calendarContext(zone),
  mailContext: !demoConnection && chesly.hasKey ? (question: string) => chesly.aiContext(question) : undefined,
});
// Draft-aware (app/src/ai-draft.ts, 2026-12-18): a new chat exists only once its first question is sent.
const aiDeskBase = deskAi(api.ai, phoneAi, () => aiConnection, () => aiCalendarOffered, () => !demoConnection && chesly.hasKey);
const aiDesk = withAiDrafts(aiDeskBase, createAiDrafts(aiDeskBase));
const realPrefs = preferenceStore(pairingStore, false);
const demoPrefs = preferenceStore(pairingStore, true);
let prefs = realPrefs;
let demoBusy = false;
// The live copy of the glasses' screen for the phone page, and the strip that draws it.
const glassesState = emptyMirror();
const screenTimeout = createScreenTimeout(glassesState, () => strip?.changed(), error => diag(String(error)));
let strip: ReturnType<typeof createGlassesStrip> | undefined;
// Phone extras (2026-12-16, phone-extras.ts): private phone-side features, switched by the licence; told when a power
// level starts, reads, ends. None in a public build.
// The frame pace the glasses' run uses on the active HUD style (the two-band styles' bands, else the single tile's Jarvis).
function powerRunFrameMs(): number {
  const id = hudHome.style().id;
  return privateHudStyle(id)?.bands?.frameMs ?? hudJarvisFrameMs(id);
}
let phoneExtras: PhoneExtras | null = null;
let phoneExplosionScene: ReturnType<typeof explosionScene> | null = null;
// Phone-only choices the phone page reads synchronously (loaded once at start).
// 'phone-closed' (2026-12-01): the collapsible module-page cards closed on this phone.
// 'phone-open' (2026-12-03): the closed-by-default cards (Filters, Mailbox, Add to Reader) opened on this phone.
// 'phone-settings-open' (2026-12-07): the Settings cards and Reader parts opened on this phone (all start folded).
// 'phone-share-footer' (2026-12-01): the HUD Desk line on shared documents (share.ts; 'off' leaves it off).
const PHONE_PREF_KEYS = ['phone-ai-open', 'phone-closed', 'phone-open', 'phone-settings-open', SHARE_FOOTER_KEY, COMPANY_SHARE_FORMAT_KEY] as const;
const phonePrefs = new Map<string, string>();
let demoNote: 'demoKept' | 'demoNoSlot' | null = null;

// The Demo mode switch and the line under it follow the stored state; the note says whether a pairing
// is kept to come back to.
function showDemoMode(on: boolean, kept: boolean) {
  const toggle = document.getElementById('demo-mode') as HTMLInputElement | null;
  if (toggle) { toggle.checked = on; toggle.disabled = demoBusy || noPcTest; }
  demoNote = on ? (kept ? 'demoKept' : 'demoNoSlot') : null;
  showDemoNote();
}
function showDemoNote() {
  const note = document.getElementById('demo-note');
  if (!note) return;
  note.textContent = demoNote ? tr(demoNote) : '';
  note.hidden = !demoNote;
}

function showNoPcTest() {
  const toggle = document.getElementById('no-pc-test') as HTMLInputElement | null;
  if (toggle) toggle.checked = noPcTest;
  const marker = document.getElementById('no-pc-test-marker');
  if (marker) marker.hidden = !noPcTest;
  $('conn-save').hidden = noPcTest;
  layoutHeader();
}

// Not while Demo mode is on: its preferences live in the 'demo:' namespace and the real sources must not change.
async function applyNoPcProfile(on: boolean) {
  try {
    if (isDemoCode(await pairingStore.get('code'))) return;
    if (on) await enterNoPcProfile(pairingStore);
    else await leaveNoPcProfile(pairingStore);
    // Read the changed sources into memory: Chesly, Markets and the AI Chat default engine.
    await chesly.load();
    await deskMarkets.init();
    aiDefaultEngine = parseAiDefaultEngine(await pairingStore.get(AI_DEFAULT_ENGINE_KEY));
    refreshAiHomeDefault();
    // Settings' "Now using" lines follow the new sources.
    phone?.render();
    phone?.refreshChesly?.();
  } catch (e) {
    diag(tr('noPcProfileFailed', (e as Error).message));
  }
}

async function setNoPcTest(toggle: HTMLInputElement) {
  const on = toggle.checked;
  toggle.disabled = true;
  // Cut the transport before waiting for the phone SDK's storage write.
  if (on) {
    noPcTest = true;
    connectionRevision++;
    setConnection(null);
    diag(tr('connNoPcTest'), true, 'connection');
    showNoPcTest();
  }
  try {
    if (!await pairingStore.set(NO_PC_TEST_KEY, on ? 'on' : 'off')) throw new Error('Storage write rejected');
    noPcTest = on;
  } catch (e) {
    noPcTest = !on;
    diag((e as Error).message);
  }
  // The switch is a profile (no-pc-profile.ts): On saves the sources and picks each module's no-PC provider,
  // Off puts the saved sources back. Done before connect(), which builds the module list from them.
  if (noPcTest === on) await applyNoPcProfile(on);
  try {
    await connect();
  } finally {
    toggle.disabled = false;
  }
}

// The switch (or 'demo' typed as the code). On: the pairing goes to the slot first. Off: the slot comes
// back, then the app reconnects with it. A failure leaves the stored pairing as it was.
async function setDemoMode(on: boolean, fromMarkets = false) {
  if (demoBusy || noPcTest) return;
  demoBusy = true;
  const toggle = document.getElementById('demo-mode') as HTMLInputElement | null;
  if (toggle) toggle.disabled = true;
  cancelCapture?.();
  holding = false;
  try {
    try {
      if (on) {
        if (fromMarkets) await demoPrefs.set('module', 'markets');
        await enterDemo(pairingStore);
      }
      else await leaveDemo(pairingStore);
    } catch (e) { diag(tr('demoFailed', (e as Error).message)); }
    await connect();
  } catch (e) {
    diag(tr('demoFailed', (e as Error).message));
  } finally {
    demoBusy = false;
    if (toggle) toggle.disabled = false;
  }
}

// The address of the bridge for a pairing, and the API pointed at it.
async function pointBridge(pairing: Pairing, typedOrigin: string, revision = connectionRevision) {
  const base = await resolveBase(pairing, typedOrigin);
  if (noPcTest || revision !== connectionRevision) return false;
  if (!base) throw new Error(tr('noRelay'));
  setConnection('routeId' in pairing
    ? { base, relay: pairing }
    : { base, token: pairing.token, resolve: () => resolveBase(pairing, typedOrigin) });
  return true;
}

async function awayStartModule(): Promise<GlassModule> {
  const saved = await prefs.get('module') as GlassModule;
  if (modules.includes(saved)) return saved;
  return cheslyChatActive() ? 'chat' : phoneAiCanOpen() ? 'ai' : deskMarkets.phoneSelected() ? 'markets' : 'reader';
}

const awayModules = () => withCheslyModules(withPhoneAiModule(offeredModules(['reader', 'markets'], false), false));

type ConnectionScreen = 'hud' | 'list' | 'resume';

async function openAwayModule(screen: ConnectionScreen) {
  hudBridgeUp = false;
  if (screen === 'hud') return showHud();
  if (screen === 'resume' && activeModule === 'ai') {
    const handle = await prefs.get('open-thread');
    if (handle?.startsWith('ai:') && isPhoneAi(handle.slice(3))) return openAi(handle.slice(3), () => aiHome());
  }
  return showModule(undefined, true);
}

async function connect(reason: 'open' | 'reconnect' = 'reconnect') {
  stopBootAnimation('reconnect');
  // A mode switch can clear the current screen before the new connection is ready.
  let reconnectScreen: ConnectionScreen = 'list';
  if (current?.kind === 'text') reconnectScreen = current.hud ? 'hud' : 'resume';
  phone?.commitSwipeDelete();
  const revision = ++connectionRevision;
  wakeWord.interrupt();
  wakeIntentReady = false;
  wakeJevReady = wakeJevBusy = wakeJevError = wakeJevReplacing = false;
  wakeJevKey = undefined;
  wakeJevField?.clear();
  renderWakeJevKey();
  wakeReady = false;
  reconcileWakeWord();
  const active = () => revision === connectionRevision;
  resetMarketsReads();
  marketsProviders = [];
  cancelModuleSwitch();
  moduleCache.clear();
  // The phone's list cards show nothing from the last connection (or the other namespace).
  for (const module of Object.keys(lastLists) as GlassModule[]) delete lastLists[module];
  const code = await pairingStore.get('code');
  const typedOrigin = await pairingStore.get('bridge-origin');
  if (!active()) return;
  const pairing = noPcTest ? null : parseCode(code);
  aiConnection = 'away';
  bridgeAiAvailable = false;
  bridgeAiEngines = [];
  aiDefaultChoice = null;
  lastAiSettingsEngines = [];
  await Promise.all([phoneAi.load().catch(() => {}), chesly.load().catch(() => {})]);
  if (!active()) return;
  // In demo mode the form shows the kept pairing, never the word 'demo': Save and reconnect then leaves
  // the demo with it (or with what the user typed instead).
  const savedDemo = isDemoCode(code);
  const demoOn = !noPcTest && savedDemo;
  const nextPrefs = demoOn ? demoPrefs : realPrefs;
  if (nextPrefs !== prefs) {
    // Stop callbacks from the old screen before changing the API's transport or preference store.
    current = null;
    phone?.connection({ state: 'connecting' });
    clearTimeout(mailPreloadTimer);
    clearTimeout(mailRetryTimer);
    clearTimeout(chatRetryTimer);
    clearTimeout(typedLabelTimer);
    stopPoll();
    clearInterval(menuPoll);
    clearInterval(menuAnimation);
    clearInterval(statusAnimation);
    hideMailFilterReset();
    for (const key of Object.keys(pageUp) as UpPage[]) delete pageUp[key];
    for (const module of Object.keys(moduleUnread) as GlassModule[]) delete moduleUnread[module];
    await openDoc?.flush();
    openDoc = undefined;
    await closeCompose();
    drafts = demoOn ? demoDrafts : realDrafts;
    lastMailAction = null;
    selectedThread = null;
    setReplyTarget(null);
    slashLists.clear();
    workspaceNames = new Map();
    readerDocs = new Reader();
    positions = demoOn ? demoPositions : realPositions;
    // A write may still be queued from a prior visit to the namespace we are about to load.
    await Promise.all([moduleStorageWrites, mailStorageWrites, chatStorageWrites, codingSeenWrites, chatTranslateWrites]);
    batteryLog.configure(false, batteryScope());
    prefs = nextPrefs;
    await loadPreferences();
    await strip?.load();
  }
  const kept = savedDemo ? await readSlot(pairingStore) : null;
  if (!active()) return;
  const screen = reason === 'open' ? (hudStart ? 'hud' : 'list') : reconnectScreen;
  const shown = savedDemo ? kept?.code ?? '' : code;
  $('code').value = shown;
  showCodeOrigin(parseCode(shown));
  showDemoMode(demoOn, kept !== null);
  showNoPcTest();
  const originInput = document.getElementById('bridge-origin') as HTMLInputElement | null;
  if (originInput) originInput.value = typedOrigin;
  // A saved override stays visible; otherwise the override section stays folded.
  const addressAdvanced = document.getElementById('conn-address-advanced') as HTMLDetailsElement | null;
  if (addressAdvanced && typedOrigin) addressAdvanced.open = true;
  const t0 = Date.now();
  setDemo(demoOn);
  demoConnection = demoOn;
  if (demoOn) {
    chesly.stopStream();
    // Retained: later ephemeral diags (compact-menu fallback, etc.) must not erase the startup line.
    diag(tr('diagOk', 0, tr('viaDemo'), '-', 3, 0, 0, 0, 0), true, 'connection');
    return openSavedOrHome({ state: 'demo' }, screen, undefined, undefined, reason === 'open');
  }
  await phoneAi.list().catch(() => []);
  if (!active()) return;
  if (!pairing) {
    setConnection(null);
    current = null;
    cancelCapture?.(false);
    holding = false;
    hudHome.stop();
    stopPoll();
    clearInterval(menuPoll);
    clearInterval(menuAnimation);
    clearInterval(statusAnimation);
    clearTimeout(offlineRetryTimer);
    clearTimeout(offlineSyncTimer);
    clearTimeout(mailPreloadTimer);
    clearTimeout(mailRetryTimer);
    clearTimeout(chatRetryTimer);
    clearTimeout(readerRetryTimer);
    clearTimeout(aiRetryTimer);
    for (const key of Object.keys(pageUp) as UpPage[]) delete pageUp[key];
    for (const module of Object.keys(moduleUnread) as GlassModule[]) delete moduleUnread[module];
    visited.length = recentPlaces.length = 0;
    visitedAt = -1;
    selectedThread = null;
    setReplyTarget(null);
    readerMirror = null;
    readerTabsShown = [];
    phone?.setReaderMirror(null);
    bridgeAway = true;
    await openDoc?.flush();
    openDoc = undefined;
    await closeCompose();
    if (!active()) return;
    diag(tr(noPcTest ? 'connNoPcTest' : 'notPairedDiag'), true, 'connection');
    voiceAvailable = false;
    hudAgendaOffered = hudCodingMessagesOffered = hudChangesOffered = false;
    hudHome.feed.reset();
    readerDocs.cloudProxy = undefined;
    applyCapabilities({ chatFeatures: { transcribe: true, translate: true } });
    bridgeHasChat = false;
    bridgeHasMail = false;
    marketsBridgeOffered = false;
    mail = new Mail(await prefs.get(MAIL_LABELS_KEY), await prefs.get(MAIL_ACCOUNTS_KEY), (key, value) => { void saveMailPref(key, value, prefs); }, activeMailApi);
    chat = new Chat(await prefs.get(CHAT_NETWORKS_KEY), value => enqueueChatPref(prefs, value), await prefs.get(CHAT_SORT_KEY), activeChatApi);
    chat.setSortOffered(cheslyChatActive());
    modules = awayModules();
    activeModule = await awayStartModule();
    syncCheslyStream();
    if (!active()) return;
    phone?.connection({ state: 'unpaired', test: noPcTest });
    if (reason === 'open' && screen === 'hud') phone?.showSettingsWithPreview?.();
    return openAwayModule(screen);
  }
  phone?.connection({ state: 'connecting' });
  let bootReport: string | undefined;
  let bridgePointed = false;
  const reportBoot = (summary: string) => {
    bootReport = `[diag] Opening animation target=${screen} ${summary}`;
    diag(bootReport, true, 'opening-animation');
    if (bridgePointed) void api.diagPage(bootReport).catch(() => {});
  };
  try {
    // Airplane mode (2026-12-07): no network at all, so no waiting for the bridge to answer.
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (reason === 'open') {
      if (!bootAnimOn || started || offline) {
        reportBoot(`stop=${!bootAnimOn ? 'setting-off' : started ? 'already-started' : 'offline'}`);
      } else startBootAnimation(reportBoot);
    }
    if (offline) throw new Error('offline');
    if (!await pointBridge(pairing, typedOrigin, revision)) return;
    bridgePointed = true;
    if (bootReport) void api.diagPage(bootReport).catch(() => {});
    // Capabilities starts with health (2026-12-04): no wait for threads first. Threads stay on the
    // critical path only when the saved start module is Coding (or unset → Coding); other modules draw
    // without the Orca list, and openSavedOrHome fetches later if it falls back to Coding.
    const capsStarted = Date.now();
    let capsMs = 0;
    const capsPromise = api.capabilities().catch(() => null).then(caps => {
      capsMs = Date.now() - capsStarted;
      return caps;
    });
    const healthStarted = Date.now();
    await api.health();
    if (!active()) return;
    const healthMs = Date.now() - healthStarted;
    const startModule = await prefs.get('module') as GlassModule | '';
    if (!active()) return;
    const needThreads = screen !== 'hud' && (!startModule || startModule === 'coding');
    let threads: Thread[] | undefined;
    let threadsMs = 0;
    if (needThreads) {
      const threadsStarted = Date.now();
      threads = await api.threads();
      threadsMs = Date.now() - threadsStarted;
    }
    const capabilities = await capsPromise;
    if (!active()) return;
    const drawStarted = Date.now();
    await openSavedOrHome({ state: 'connected', ms: Date.now() - t0 }, screen, threads, capabilities, reason === 'open');
    if (!active()) return;
    const drawMs = Date.now() - drawStarted;
    // Retained so a later ephemeral diag (page rejection, widget key) keeps the step times on Diagnostics.
    diag(tr('diagOk', Date.now() - t0, tr('viaCode'), currentBase(), threads?.length ?? 0,
      healthMs, threadsMs, capsMs, drawMs), true, 'connection');
  } catch (e) {
    if (!active()) return;
    diag(tr('diagNg', (e as Error).message, tr('viaCode'), currentBase()), true, 'connection');
    marketsBridgeOffered = false;
    // Reading without the PC (2026-12-07; airplane fix 2026-12-11, worker reader-airplane): the Reader is ALWAYS offered
    // when the bridge cannot be reached, on the glasses (module list, strip, Tab, Ctrl+4) and the phone bar, and it opens on
    // the phone's copy (an empty copy says so). Until 2026-12-11 it was offered only when the saved module was 'reader'
    // (13f1e27f), so a start in airplane mode from any other module had no Reader at all; since beta 1.0.244 (1ab5a784)
    // the offline start shows a module list and a phone bar with Markets in them, where the Reader was simply missing.
    // Any connect failure counts (not only isUnreachable): the copies are on the phone, whatever the bridge answered.
    aiConnection = 'away';
    wakeReady = false;
    reconcileWakeWord();
    bridgeAiAvailable = false;
    bridgeHasChat = false;
    bridgeHasMail = false;
    bridgeAway = true;
    mail = new Mail(await prefs.get(MAIL_LABELS_KEY), await prefs.get(MAIL_ACCOUNTS_KEY), (key, value) => { void saveMailPref(key, value, prefs); }, activeMailApi);
    chat = new Chat(await prefs.get(CHAT_NETWORKS_KEY), value => enqueueChatPref(prefs, value), await prefs.get(CHAT_SORT_KEY), activeChatApi);
    chat.setSortOffered(cheslyChatActive());
    modules = awayModules();
    syncCheslyStream();
    visited.length = recentPlaces.length = 0;
    visitedAt = -1;
    activeModule = await awayStartModule();
    if (!active()) return;
    phone?.connection({ state: 'offline', error: (e as Error).message });
    if (reason === 'open' && screen === 'hud') phone?.showSettingsWithPreview?.();
    return openAwayModule(screen);
  }
}

async function openSavedOrHome(connection: Connection, screen: ConnectionScreen, known?: Thread[], knownCapabilities?: Awaited<ReturnType<typeof api.capabilities>> | null, coldOpen = false) {
  const revision = connectionRevision;
  const active = () => revision === connectionRevision;
  const capabilities = knownCapabilities !== undefined ? knownCapabilities : await api.capabilities().catch(() => null);
  if (!active()) return;
  aiConnection = connection.state === 'demo' ? 'demo' : 'connected';
  voiceAvailable = capabilities?.voice === true;
  wakeReady = voiceAvailable && capabilities?.wakeWord === true;
  wakeIntentReady = wakeReady && capabilities?.wakeIntent === true;
  wakeJevReady = !demoConnection && wakeReady && capabilities?.wakeJev === true;
  if (wakeJevReady && wakeUnderstanding === 'jev') void updateWakeJevKey();
  wakeFollowUpReady = wakeReady && capabilities?.wakeFollowUp === true;
  wakeWaitReady = wakeReady && capabilities?.wakeWait === true;
  marketsBridgeOffered = connection.state === 'connected' && capabilities?.modules?.includes('markets') === true;
  bridgeHasChat = connection.state === 'connected' && capabilities?.modules?.includes('chat') === true;
  bridgeHasMail = connection.state === 'connected' && capabilities?.modules?.includes('email') === true;
  marketsProviders = capabilities?.markets?.providers ?? [];
  hudBridgeUp = connection.state === 'connected';
  modules = withCheslyModules(withPhoneAiModule(phoneMarketsModules(offeredModules(capabilities?.modules), !demoConnection),
    capabilities?.modules?.includes('ai') === true));
  applyCapabilities(capabilities);
  // Reading without the PC (2026-12-07): the bridge answered, so the phone copy syncs in the background soon.
  bridgeAway = false;
  clearTimeout(offlineRetryTimer);
  // Open the phone-copy store before the first Reader list so Location / Keep / |P do not race a lazy open
  // (2026-12-07: Location row missing online while offlineStore was still null).
  if (!demoConnection && modules.includes('reader')) {
    await openOffline();
    if (!active()) return;
    scheduleOfflineSync(OFFLINE_SYNC_FIRST_MS);
  }
  // HUD Desk Personal (2026-12-04; app/src/widget-key.ts): the Dashboard Widget's key and the phone's zone, into
  // the SDK storage the Widget manifest binds. Only when this bridge has the Widget on (never in Demo mode).
  if (!demoConnection && capabilities?.widget === true) {
    void syncWidgetKey(true, () => api.widgetKey(), pairingStore, Intl.DateTimeFormat().resolvedOptions().timeZone)
      // Shown once when stored, kept when it failed (the reason is technical: the call and what it returned).
      .then(({ result, reason }) => {
        if (result === 'stored') diag(tr('widgetKeyStored'));
        else if (result === 'failed') diag(tr('widgetKeyFailed', reason ?? '-'), true);
      });
  }
  const store = prefs;
  const stored = await store.get('module') as GlassModule;
  activeModule = modules.includes(stored) ? stored : 'coding';
  mail = new Mail(await store.get(MAIL_LABELS_KEY), await store.get(MAIL_ACCOUNTS_KEY), (key, value) => { void saveMailPref(key, value, store); }, activeMailApi);
  chat = new Chat(await store.get(CHAT_NETWORKS_KEY), value => enqueueChatPref(store, value), await store.get(CHAT_SORT_KEY), activeChatApi);
  chat.setSortOffered(cheslyChatActive() ? true : chatSortBridge);
  syncCheslyStream();
  if (modules.includes('email') && !demoConnection) scheduleMailPreload(MAIL_PRELOAD_FIRST_MS);
  chatTranslate = parseChatTranslate(await prefs.get(CHAT_TRANSLATE_KEY));
  if (!active()) return;
  phone?.connection(connection);
  if (coldOpen && screen === 'hud') phone?.showSettingsWithPreview?.();
  if (coldOpen) await lastPage?.restore(); // after the HUD preview page: the saved place wins
  hudBridgeUp = connection.state === 'connected';
  hudAgendaOffered = capabilities?.hudAgenda === true;
  hudCodingMessagesOffered = capabilities?.hudCodingMessages === true;
  hudChangesOffered = capabilities?.hudChanges === true;
  hudHome.feed.reset();
  if (screen === 'hud') return showHud();
  if (screen === 'list') return showModule(undefined, true);
  if (activeModule === 'ai') {
    const handle = await prefs.get('open-thread');
    if (handle && isAiHandle(handle)) return openAi(handle.slice(3), () => aiHome());
    return aiHome();
  }
  if (activeModule === 'email') return mailHome();
  if (activeModule === 'chat') return chatHome();
  if (activeModule === 'reader') return readerHome();
  if (activeModule === 'markets') return refreshMarkets();
  const handle = await prefs.get('open-thread');
  if (handle) {
    const list = known ?? await api.threads().catch(() => []);
    const t = list.find(row => row.handle === handle);
    if (t) return thread(t);
    await store.set('open-thread', '');
  }
  return home();
}

// The saved choice: 'auto' (Automatic, also when nothing is saved) or one of the nine languages.
let langPref: LangPref = LANG_AUTO;
// Automatic follows the phone's language list as the Even app's WebView reports it (i18n.ts
// phoneLanguages; SDK 0.0.16 has no call for the Even app's own language). A saved 'en' or 'ja' from
// an older version stays as it is.
function useLang(saved: string | null | undefined) {
  langPref = parseLangPref(saved);
  const l = resolveLang(langPref);
  setLang(l);
  setApiLang(l);
  applyPage();
  phoneExtras?.relabel();
  renderGlassesStatus();
  renderWakeStatus();
  renderWakeJevKey();
  void renderBatteryLog();
  showCodeOrigin(parseCode($('code').value));
  $('code').placeholder = tr('pairPlaceholder');
  showDemoNote();
  if (noPcTest) diag(tr('connNoPcTest'), true, 'connection');
  // Automatic names the language it resolved to, as the style lab's 'Automatic (English)'.
  const langList = document.getElementById('lang') as HTMLSelectElement | null;
  const auto = langList?.querySelector?.('option[value="auto"]');
  if (auto) auto.textContent = `${tr('langAuto')} (${langList?.querySelector?.(`option[value="${l}"]`)?.textContent ?? l})`;
  syncPickRows();
  showKeyFocus(); // its aria-label, title and hint are not data-i18n texts
  showKeyAwake(); // Settings > Bluetooth keyboard's status line
  whatsNew?.render(); // the note's text and the 'listed in English' line
  helpLinks?.render(); // the Help rows' note line
  theme?.render(); // the Appearance card's "Following your phone: ..." line
  strip?.render(); // its caption and the canvas's description
  phoneHud?.render(); // Settings > HUD home's translated selects and slot labels
  layoutHeader(); // new tab names and keyboard word: fit the header row again
}
// The page title: the name on its first line, the version under it in small text (D Lens, 2026-12-01).
// A host without DOM building (the controller tests' stub page) gets the plain heading.
function showHeading() {
  const helpVersion = document.getElementById('help-version');
  if (helpVersion && typeof __APP_VERSION__ === 'string') helpVersion.textContent = `${PHONE_APP_NAME} ${__APP_VERSION__}`;
  const heading = document.getElementById('app-heading');
  if (!heading) return;
  if (typeof document.createElement !== 'function' || typeof heading.replaceChildren !== 'function') { heading.textContent = `${PHONE_APP_NAME} ${__APP_VERSION__}`; return; }
  const version = document.createElement('span');
  version.className = 'ver';
  version.textContent = __APP_VERSION__;
  heading.replaceChildren(PHONE_APP_NAME, version);
}

// Phone Settings language change: redraw the glasses screen that shows
// dictionary text. Voice pages and one-off messages keep their text until closed.
function redrawForLanguage() {
  moduleCache.clear();
  const s = current;
  if (!s) return;
  if (s.kind === 'list' && s.module) { if (!modulePending) void showModule(); return; }
  if (s.kind === 'list' && s.mailPicker) { void mailLabels(s.mailPicker.page, s.selected ?? 0, false, s.mailPicker.search); return; }
  if (s.kind === 'list' && s.chatPicker) { void chatNetworks(s.chatPicker.page, s.selected, s.chatPicker.networks); return; }
  if (s.kind === 'list' && (s.workspacePicker || s.agentPicker)) { refreshGlasses(); return; }
  if (s.kind === 'text' && s.usagePage) { void usage(); return; }
  if (s.kind === 'text' && s.reader && !s.voice) {
    const reader = s.reader;
    if (reader instanceof ChatReader) {
      s.chatChoice = undefined;
      reader.clearCarriedTranscribed();
      const content = reader.content();
      s.text = content.text;
      s.messageLines = content.messageLines;
      s.activityLabel = chatStatusForPage(s);
    } else {
      s.activityLabel = reader.statusText?.() ?? readerStatus(s.activityState || 'unknown', s.statusFrame || 0,
        Date.now() - (s.statusStartedAt ?? Date.now()), !!reader.coding && isAiHandle(reader.coding.handle));
    }
    s.fineLabel = undefined;
    void show(s).catch(e => diag((e as Error).message));
  }
}

async function loadPreferences() {
  // Nothing saved (every install before 2026-11-30 that never touched the selector): Automatic.
  const pref = await prefs.get('lang');
  viewProvider = (await prefs.get('view-provider')) || 'all';
  viewOrigin = parseSessionOrigin(await prefs.get(SESSION_ORIGIN_KEY));
  codingSort = parseCodingSort(await prefs.get(CODING_SORT_KEY));
  codingSeen = parseSeen(await prefs.get(CODING_SEEN_KEY));
  const savedText = await prefs.get('reader-text');
  if (FINE_FONTS.includes(savedText as FineFont)) readerText = savedText as FineFont;
  else readerText = replacedFont(savedText) ?? 'native';
  const savedFont = await prefs.get('reader-font');
  smallFont = FINE_FONTS.includes(savedFont as FineFont) ? savedFont as FineFont : replacedFont(savedFont)
    ?? (readerText === 'native' ? DEFAULT_SMALL_FONT : readerText);
  // The menu font: a reader font id or 'native' (nothing saved: native). A removed font moves to its replacement.
  const savedList = await prefs.get(LIST_TEXT_KEY);
  listText = FINE_FONTS.includes(savedList as FineFont) ? savedList as FineFont : replacedFont(savedList) ?? 'native';
  turnBackground = parseTurnBackground(await prefs.get('reader-turn-bg'));
  turnHalo = await prefs.get(HALO_KEY) !== 'off'; // no saved choice = on
  inkLevel = parseInk(await prefs.get('reader-ink'));
  await screenTimeout.load(prefs, document.getElementById('glasses-screen-timeout') as HTMLSelectElement | null);
  mailSignatureOn = await prefs.get(MAIL_SIGNATURE_KEY) === 'on';
  const resetMode = await prefs.get('usage-reset-mode');
  usageResetMode = RESET_MODES.includes(resetMode as ResetMode) ? resetMode as ResetMode : 'computer';
  viewWorkspaces = { orca: null, hermes: null };
  for (const scope of workspaceScopes('all')) {
    try {
      const stored = JSON.parse(await prefs.get(workspaceKeys[scope]) || 'null');
      if (Array.isArray(stored) && stored.every(id => typeof id === 'string')) viewWorkspaces[scope] = new Set(stored);
    } catch { /* Older or corrupt preferences safely restore all workspaces. */ }
  }
  for (const key of PHONE_PREF_KEYS) phonePrefs.set(key, await prefs.get(key));
  aiDefaultEngine = parseAiDefaultEngine(await prefs.get(AI_DEFAULT_ENGINE_KEY));
  wakeEnabled = (await prefs.get(WAKE_WORD_KEY)) === 'on';
  const understanding = await prefs.get(WAKE_UNDERSTANDING_KEY);
  wakeUnderstanding = parseUnderstanding(understanding);
  if (understanding === 'openrouter') await prefs.set(WAKE_UNDERSTANDING_KEY, wakeUnderstanding).catch(() => {});
  const wakeUnderstandingSelect = document.getElementById('wake-understanding') as HTMLSelectElement | null;
  if (wakeUnderstandingSelect) wakeUnderstandingSelect.value = wakeUnderstanding;
  wakeIdleAnimOn = (await prefs.get(WAKE_IDLE_ANIM_KEY)) !== 'off';
  savedAssistantName = (await prefs.get(WAKE_NAME_KEY)) ?? '';
  wakeModelChoice = parseWakeModel(await prefs.get(WAKE_MODEL_KEY));
  applyAssistantIdentity(false);
  setPowerLevelSound((await prefs.get(POWER_LEVEL_SOUND_KEY)) !== 'off');
  bootAnimOn = bootAnimEnabled(await prefs.get(BOOT_ANIM_KEY));
  setBatteryLog((await prefs.get(BATTERY_LOG_KEY)) === 'on');
  wakeFollowUpSeconds = parseWakeFollowUp(await prefs.get(WAKE_FOLLOW_UP_KEY));
  wakeWaitSeconds = parseWakeWait(await prefs.get(WAKE_WAIT_KEY));
  const wakeWaitSelect = $('wake-wait');
  if (wakeWaitSelect) wakeWaitSelect.value = String(wakeWaitSeconds);
  const wakeFollowSelect = $('wake-follow-up');
  if (wakeFollowSelect) wakeFollowSelect.value = wakeFollowUpSeconds ? String(wakeFollowUpSeconds) : 'off';
  const wakeSwitch = $('wake-word-enabled');
  if (wakeSwitch) wakeSwitch.checked = wakeEnabled;
  const wakeIdleAnimSwitch = $('wake-idle-anim');
  if (wakeIdleAnimSwitch) wakeIdleAnimSwitch.checked = wakeIdleAnimOn;
  const bootAnimSwitch = $('boot-anim');
  if (bootAnimSwitch) bootAnimSwitch.checked = bootAnimOn;
  hudStart = hudStartOn(await prefs.get(HUD_START_KEY));
  hudLicenceResult = null;
  hudLicencePicks = [];
  if (usesPremiumLicences()) {
    try {
      const savedLicence = (await prefs.get(HUD_LICENCE_KEY))?.trim() ?? '';
      hudLicencePicks = parseLicencePicks(await prefs.get(HUD_LICENCE_PICKS_KEY));
      if (savedLicence) {
        const res = await verifyLicence(savedLicence, {
          installedPremiumIds: PREMIUM_HUD_STYLES,
          picks: hudLicencePicks,
        });
        hudLicenceResult = res;
        if (res.ok && res.mode === 'pack') hudLicencePicks = res.picks;
      }
    } catch {
      hudLicenceResult = { ok: false, error: 'unavailable' };
    }
  }
  hudHome.setUnlockedPremiumStyles(hudEntitledIds());
  phoneExtras?.setEntitlements(hudEntitledIds());
  await restoreHudStylePrefs(prefs, hudHome.installedStyles(), {
    setOverridesFor: (id, raw, style) => hudHome.setOverridesFor(id, parseOverrides(raw, style.design, hudHome.hud)),
    setStyle: id => { hudHome.setStyle(id); },
  }, e => diag((e as Error).message), hudHome.styles());
  hudHome.setTextSize(parseHudTextSize(await prefs.get(HUD_TEXT_SIZE_KEY)));
  hudHome.setNames(parseHudNames(await prefs.get(HUD_NAMES_KEY)));
  hudHome.setCodeLabel(parseHudCodeLabel(await prefs.get(HUD_CODE_LABEL_KEY)));
  hudHome.setNightMode(parseHudNightMode(await prefs.get(HUD_NIGHT_MODE_KEY)));
  headMotionOn = privateHudStyles.some(style => style.motion) && await prefs.get(HEAD_MOTION_KEY) === 'on';
  syncHeadMotionHud(false);
  await hudWeather.load();
  phoneHud?.render();
  preferredReaderTab = parseReaderTab(await prefs.get(READER_TAB_KEY));
  readerTab = preferredReaderTab ?? 'saved';
  readerPhoneOnly = parsePhoneOnly(await prefs.get(PHONE_ONLY_KEY));
  newsViewPrefs = parseNewsView(await prefs.get(NEWS_VIEW_KEY));
  useLang(pref);
  $('lang').value = langPref;
}

function setPowerLevelSound(enabled: boolean) {
  powerLevelSound.setEnabled(enabled);
  const toggle = $('power-level-sound');
  const test = $('power-level-test');
  if (toggle) toggle.checked = enabled;
  if (test) test.disabled = !enabled;
}

async function main() {
  // An in-place link (support, feedback, key sign-ups, premium) leaves the WebView: save the page first (last-page.ts).
  installExternalUrls(document, () => lastPage?.save());
  // A trusted tap can unlock Web Audio even when it lands outside the Jarvis settings.
  document.addEventListener('click', event => {
    // The switch's change handler sees the new value before deciding whether to unlock.
    if (event.isTrusted && !(event.target as Element | null)?.closest?.('#power-level-sound-row')) void powerLevelSound.unlock();
  }, true);
  // The phone's audio context is suspended again after the Even app's camera or album UI, a lock or another app
  // (2026-12-18: "sometimes there is sound, sometimes not"). Resume it at each touch and each return to the page, so a
  // run from the glasses finds it running. (Where the WebView refuses a resume without a touch, the first touch does it.)
  for (const type of ['pointerdown', 'touchend', 'keydown']) {
    document.addEventListener(type, event => { if (event.isTrusted) void powerLevelSound.unlock(); }, true);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void powerLevelSound.unlock(); });
  window.addEventListener('pageshow', () => { void powerLevelSound.unlock(); });
  window.addEventListener('focus', () => { void powerLevelSound.unlock(); });
  showHeading();
  layoutHeader(); // the title and its version; English until the saved language loads
  window.addEventListener('resize', layoutHeader); // rotation, or a WebView that changes width
  // The page font (HD Mono) arrives after the first layout (font-display: swap): fit the row again.
  if (typeof document.fonts?.ready?.then === 'function') void document.fonts.ready.then(layoutHeader);
  // Every page, text and image the glasses accept is copied for the phone's 'On your glasses' strip
  // (glasses-mirror.ts, 2026-12-01).
  bridge = screenTimeout.attach(await waitForEvenAppBridge());
  glassesTransport = createGlassesTransport(bridge, glassesState);
  const timeoutSelect = document.getElementById('glasses-screen-timeout') as HTMLSelectElement | null;
  timeoutSelect?.addEventListener('change', async () => {
    const store = prefs;
    const choice = timeoutSelect.value;
    try {
      await screenTimeout.save(store, choice);
      if (store !== prefs || timeoutSelect.value !== choice) return;
      screenTimeout.use(choice);
      const screen = current;
      if (screenTimeout.enabled() && screen?.kind === 'list' && !appListCursor(screen)) await show(screen, false, true);
    } catch (error) {
      diag(String(error));
      if (store === prefs && timeoutSelect.value === choice) {
        await screenTimeout.load(store, timeoutSelect).catch(e => diag(String(e)));
        syncPickRows();
      }
    }
  });
  renderWakeCommandList();
  $('wake-name')?.addEventListener('change', () => {
    const input = $('wake-name');
    const typed = input.value.trim();
    // Empty restores the default; anything else is cleaned (assistant-name.ts) and shown back as saved.
    savedAssistantName = typed ? cleanAssistantName(typed) : '';
    input.value = savedAssistantName;
    void prefs.set(WAKE_NAME_KEY, savedAssistantName).catch(error => diag((error as Error).message));
    applyAssistantIdentity(true);
  });
  for (const id of ['wake-model-path', 'wake-model-phrase', 'wake-model-threshold']) {
    $(id)?.addEventListener('change', () => saveWakeModel());
  }
  $('battery-log-enabled')?.addEventListener('change', () => {
    const enabled = $('battery-log-enabled').checked;
    setBatteryLog(enabled);
    void prefs.set(BATTERY_LOG_KEY, enabled ? 'on' : 'off').catch(() => {
      batteryLogWriteFailed = true;
      void renderBatteryLog();
    });
  });
  document.getElementById('phone-diagnostics')?.addEventListener('toggle', () => void renderBatteryLog());
  $('battery-log-copy')?.addEventListener('click', () => void copyBatteryLog());
  void batteryStore.prune().catch(() => undefined);
  // Applies from the next wake; a command already waiting keeps its wait.
  $('wake-wait')?.addEventListener('change', () => {
    const selected = $('wake-wait').value;
    wakeWaitSeconds = parseWakeWait(selected);
    void prefs.set(WAKE_WAIT_KEY, String(wakeWaitSeconds)).catch(error => diag((error as Error).message));
  });
  $('wake-follow-up')?.addEventListener('change', () => {
    const selected = $('wake-follow-up').value;
    wakeFollowUpSeconds = parseWakeFollowUp(selected);
    if (wakeWord.following()) wakeWord.interrupt();
    void prefs.set(WAKE_FOLLOW_UP_KEY, selected).catch(error => diag((error as Error).message));
  });
  $('wake-understanding')?.addEventListener('change', () => {
    const value = (document.getElementById('wake-understanding') as HTMLSelectElement | null)?.value;
    wakeUnderstanding = parseUnderstanding(value);
    wakeJevField?.clear();
    wakeJevReplacing = false;
    wakeWord.interrupt();
    if (wakeChoice) void finishWakeChoice(wakeChoice, -1);
    renderVoiceUnderstanding();
    renderWakeJevKey();
    if (wakeUnderstanding === 'jev') void updateWakeJevKey();
    void prefs.set(WAKE_UNDERSTANDING_KEY, wakeUnderstanding).catch(() => {});
  });
  $('wake-phone-talk')?.addEventListener('click', () => {
    if (phoneWakeAvailable() && !wakePauseReason()) void wakeWord.activate();
  });
  $('power-level-sound')?.addEventListener('change', () => {
    const enabled = $('power-level-sound').checked;
    setPowerLevelSound(enabled);
    if (enabled) void powerLevelSound.unlock();
    void prefs.set(POWER_LEVEL_SOUND_KEY, enabled ? 'on' : 'off').catch(error => diag((error as Error).message));
  });
  $('power-level-test')?.addEventListener('click', () => void powerLevelSound.preview());
  $('wake-idle-anim')?.addEventListener('change', () => {
    const enabled = $('wake-idle-anim').checked;
    if (wakeIdleAnimOn === enabled) return;
    wakeIdleAnimOn = enabled;
    void prefs.set(WAKE_IDLE_ANIM_KEY, enabled ? 'on' : 'off').catch(error => diag((error as Error).message));
    syncHudIrisLoops();
    const owner = current;
    const idleList = isSingleTileJarvis(owner) && !owner.singleTileJarvisState;
    const idleTwin = owner?.kind === 'text' && isTwoBandHud(owner) && hudHome.jarvisLook() === 'iris' && !owner.twinJarvisState;
    if (!enabled && (idleList || idleTwin) && owner?.kind === 'text' && wakeHomeOn() && wakeWord.phase() === 'listening') {
      void repaintHud(owner);
    }
  });
  $('boot-anim')?.addEventListener('change', () => {
    const enabled = $('boot-anim').checked;
    if (bootAnimOn === enabled) return;
    bootAnimOn = enabled;
    if (!enabled) stopBootAnimation('setting-off');
    void prefs.set(BOOT_ANIM_KEY, enabled ? 'on' : 'off').catch(error => diag((error as Error).message));
  });
  $('wake-word-enabled')?.addEventListener('change', () => {
    const enabled = $('wake-word-enabled').checked;
    if (wakeEnabled === enabled) return;
    wakeEnabled = enabled;
    if (wakeBattery.mode()) wakeBattery.interrupt();
    const owner = current;
    const closed = wakePrompt ? closeWakePrompt(wakePrompt) : clearWakeCaption();
    reconcileWakeWord();
    void closed.then(() => {
      if (owner && current === owner && wakeReady && !wakePauseReason()) return show(owner, false, true);
    }).catch(error => diag((error as Error).message));
    void prefs.set(WAKE_WORD_KEY, wakeEnabled ? 'on' : 'off').catch(error => diag((error as Error).message));
  });
  $('wake-battery-toggle')?.addEventListener('click', () => {
    if (wakeBattery.mode()) wakeBattery.stop();
    else if (!$('wake-battery-toggle').disabled) wakeBattery.start(wakeEnabled ? 'on' : 'off');
  });
  await Promise.all([
    marketsCache.init(() => selectMarketsCacheBackend({ indexedDB: typeof indexedDB !== 'undefined' ? indexedDB : null })),
    deskMarkets.init(marketsCache),
    marketMarks.init(),
  ]);
  void watchGlassesStatus().catch(() => { /* Older Even hosts may lack the status API. */ });
  // 開発用URLからも接続コードと言語だけを読み込む
  const q = new URLSearchParams(location.search);
  for (const k of ['code']) {
    // Accept escaped QR query keys; the language comes from Settings or the phone, not the URL.
    const v = q.get(k) ?? q.get(`amp;${k}`);
    if (v != null) await pairingStore.set(k, v);
  }
  noPcTest = await pairingStore.get(NO_PC_TEST_KEY) === 'on';
  prefs = !noPcTest && isDemoCode(await pairingStore.get('code')) ? demoPrefs : realPrefs;
  positions = prefs === demoPrefs ? demoPositions : realPositions;
  drafts = prefs === demoPrefs ? demoDrafts : realDrafts;
  // Settings > HUD home's slot rows (app/src/hud-home/phone-hud.ts); a stub page without DOM building has none.
  mountPrivateHudMotionControls(document);
  if (typeof document.createElement === 'function') phoneHud = createPhoneHud(document, {
    design: () => hudHome.base,
    hud: () => hudHome.hud,
    overrides: () => hudHome.overrides(),
    save: saveHudOverrides,
    styles: () => hudHome.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective, twoBand: s.twoBand })),
    allStyles: () => {
      if (!usesPremiumLicences()) {
        return hudHome.styles().map(s => ({ id: s.id, name: s.name, resetLabel: s.resetLabel, perspective: s.perspective, twoBand: s.twoBand }));
      }
      const unlocked = new Set(hudHome.styles().map(s => s.id));
      return hudHome.installedStyles().map(s => {
        const premium = isPremiumHudStyle(s.id);
        return {
          id: s.id,
          name: s.name,
          resetLabel: s.resetLabel,
          perspective: s.perspective,
          twoBand: s.twoBand,
          ...(premium && { premium: true, locked: !unlocked.has(s.id), price: premiumStylePrice(s.id) }),
        };
      });
    },
    previewStyle: id => (usesPremiumLicences() ? hudHome.previewStyle(id) : null),
    licence: phoneHudLicenceView,
    activateLicence: activateHudLicence,
    removeLicence: removeHudLicence,
    togglePackPick: toggleHudPackPick,
    revealLicence: () => { phone?.revealCard?.('part-licence-fold'); },
    style: () => hudHome.style().id,
    setStyle: setHudStyle,
    textSize: () => hudHome.textSize(),
    setTextSize: setHudTextSize,
    names: () => hudHome.names(),
    setNames: setHudNames,
    codeLabel: () => hudHome.codeLabel(),
    setCodeLabel: async value => {
      hudHome.setCodeLabel(value);
      await saveHudLabelPreference(HUD_CODE_LABEL_KEY, value);
    },
    nightMode: () => hudHome.nightMode(),
    setNightMode: setHudNightMode,
    headMotion: () => headMotionOn,
    headMotionStatus: () => headMotionStatus,
    headMotionCalibration: () => headMotionCalibration === DEFAULT_G2_IMU ? null : headMotionCalibration,
    headMotionDebug: () => ({
      ...(headMotionHud?.stream.debug() ?? { samples: 0, enabled: false }),
      offset: headMotionOffset,
    }),
    setHeadMotion: on => {
      refreshMotionPhoneForeground();
      headMotionOn = on;
      syncHeadMotionHud();
      const s = current;
      if (on && s?.kind === 'text' && s.hudPage === glassesState.items && privateHudStyle(hudHome.style().id)?.motion
        && wakeGlassesForeground === 'background' && !motionPause(true) && motionPause()) {
        // A still clock frame may have nothing to repaint. An explicit On can revalidate the mounted HUD immediately.
        void show(s, false, true).catch(e => diag(String(e)));
      }
      if (!privateHudStyle(hudHome.style().id)?.motion) phoneHud?.render();
      void prefs.set(HEAD_MOTION_KEY, on ? 'on' : 'off').catch(e => diag(String(e)));
    },
    provider: () => (demoConnection ? 'demo' : deskMarkets.selectedProvider()),
    providerName: () => (demoConnection ? 'Demo data' : marketProviderName(deskMarkets.selectedProvider())),
    watchlist: async () => (await (demoConnection ? api.markets.settings() : deskMarkets.source.settings())).watchlist ?? [],
    checkTicker: hudCheckTicker,
    unavailable: () => new Set(phoneBatteryApi() ? [] : ['battery.phone']),
    weather: hudWeather,
    keepInPlace,
    weatherChanged: () => { hudHome.feed.forget('weather'); if (current?.kind === 'text' && current.hud) void hudHome.feed.tick().then(() => repaintHud(current as TextScreen)); },
  });
  headMotionCalibration = restoreImuConfig(await realPrefs.get(IMU_CALIBRATION_KEY).catch(() => ''));
  await loadPreferences();
  void phoneHud?.refreshWatchlist();
  theme = createTheme({
    win: typeof window === 'undefined' ? undefined : window,
    doc: document,
    load: () => prefs.get(THEME_KEY),
    save: pref => prefs.set(THEME_KEY, pref),
  });
  void theme.start().catch(e => diag((e as Error).message));
  // The colour theme (Settings > Appearance; app/src/colour-theme.ts): only html[data-palette], the CSS is in the page.
  void createColourTheme({
    doc: document,
    win: typeof window === 'undefined' ? undefined : window,
    load: () => prefs.get(COLOUR_THEME_KEY),
    save: id => prefs.set(COLOUR_THEME_KEY, id),
    changed: () => syncPickRows(),
  }).start().catch(e => diag((e as Error).message));
  strip = createGlassesStrip({
    doc: document,
    sceneUrl,
    state: glassesState,
    turnPage: step => current ? turnGlassPage(current, step, false) : false,
    // The preview as the ring (2026-12-10): tap, double-tap, hold and swipes on the module page's preview.
    gesture: previewGesture,
    gestureTimers: { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id as ReturnType<typeof setTimeout>) },
    report: e => diag((e as Error).message),
    load: key => prefs.get(key),
    save: (key, value) => prefs.set(key, value),
    label: key => tr(key),
  });
  void strip.start().catch(e => diag((e as Error).message));
  // Phone extras (phone-extras.ts): none in a public build. An extra mounts only once the build or licence entitles it
  // (hudEntitledIds); a failing one must not stop the app starting.
  if (privatePhoneExtras.length) {
    try {
      phoneExtras = createPhoneExtras(privatePhoneExtras, {
        load: async key => (await prefs.get(key)) ?? '',
        save: (key, value) => prefs.set(key, value),
        log: line => {
          diag(line, true, 'phone-extra');
          if (!demoConnection) void api.diagPage(`[extra] ${line}`).catch(() => {});
        },
        exportOffered: () => readerExport && !demoConnection,
        exportImage: (name, png) => api.reader.exportImage(name, png),
        // One photo through the Even app's camera or album UI (SDK 0.0.16; permissions 'camera' / 'album' in
        // app.json). A host without the call (browser preview) throws, and the extra falls back to a file input.
        photos: {
          camera: () => phoneImage('captureImageFromCamera'),
          album: () => phoneImage('pickImageFromAlbum'),
        },
        // The glasses' modules in the phone bar's order, the active one marked.
        modules: () => ({ labels: modules.map(moduleShortLabel), active: modules.indexOf(activeModule) }),
        // The reading for an extra's own power level run: the same function as the glasses' runs, so the saved prime
        // (seven taps on the version) gives the maximum on either path and is used up once (2026-12-18).
        nextReading: () => nextPowerLevelReading(),
        // The power level sound for an extra's own short run (only while the power level sound is on). unlock() inside
        // the tap resumes the shared audio context; play() resolves false when the sound was skipped.
        sound: {
          play: (value, frameMs) => powerLevelSound.play(value, frameMs),
          stop: () => powerLevelSound.stop('phone extra closed'),
          unlock: () => powerLevelSound.unlock(),
        },
        // The run's plan for an extra's own run: the glasses' function and the active style's pace (powerRunFrameMs).
        powerRun: { plan: value => powerLevelRunPlan(value, powerRunFrameMs()) },
        // The 200,000,000 explosion for an extra's own run: the glasses' own frames (one grey picture) and sound.
        explosion: {
          durationMs: POWER_EXPLOSION_MS,
          prepare: () => { phoneExplosionScene = explosionScene(); powerExplosionSound.prepare(); },
          frame: ms => renderExplosionGray(phoneExplosionScene ??= explosionScene(), ms),
          boom: () => powerExplosionSound.play('explosion'),
          stop: () => powerExplosionSound.stop('phone extra closed'),
        },
        // A picture to a chat: the phone's own picker, review and Send (phone-chat.ts), the same bridge call as the
        // glasses picture's sheet (api.chat.shareImage, image/png).
        chat: {
          offered: () => canSendToChat(),
          picker: (png, name, done, close) => sendToChatView({
            chats: async page => withSelfTitles(await api.chat.list([], page, PHONE_CHAT_PAGE, chat?.sort() ?? 'recent')),
            what: async () => ({ message: '', file: { name: `${name}.png`, size: png.length } }),
            send: async (target, sendId) => {
              if (target.readOnly) throw new Error('chat-read-only');
              const result = await api.chat.shareImage(target.id, png, sendId, name);
              if (!result.ok) throw new Error(tr('readerNotDone'));
            },
            done: (result, target) => done(result, target ? chatTarget(target) : undefined),
            leaveOnSent: true,
            close,
          }),
        },
      });
      phoneExtras.setEntitlements(hudEntitledIds());
    } catch (e) {
      console.warn('Phone extras not mounted', e);
    }
  }
  phone = createPhone({
    onPageChange: () => powerLevelSound.stop('phone page changed'),
    phonePref: key => phonePrefs.get(key) ?? '',
    setPhonePref: async (key, value) => { phonePrefs.set(key, value); await prefs.set(key, value); },
    mailAccounts: () => mail?.accounts() ?? Promise.resolve([]),
    aiChats: async () => (await aiDesk.chats(0)).items,
    aiChatEngineOffered: () => aiChatEngineOffered,
    aiDefaultEngine: () => aiDefaultEngine,
    setAiDefaultEngine: engine => setAiDefaultEngine(engine),
    aiEngineChoices: id => aiDesk.engines(id),
    aiDetail: id => aiDesk.detail(id),
    aiSettings: async existing => {
      const settings = await aiDesk.settings(existing);
      if (Array.isArray(settings?.engines)) syncAiDefaultChoice(settings.engines);
      return settings;
    },
    phoneAiSettings: () => !demoConnection,
    phoneAiAvailable,
    phoneAiCanOpen,
    phoneAiCatalog: () => phoneAi.catalog(),
    phoneAiTranscriber: () => phoneAi.transcriber,
    phoneAiKeyHint: () => phoneAi.keyHint,
    setPhoneAiPreset: (model, effort, transcriber) => phoneAi.setPreset(model, effort, transcriber),
    setPhoneAiWeb: enabled => phoneAi.setWeb(enabled),
    setPhoneAiKey: updatePhoneAiKey,
    newAiChat: () => {
      void screenTimeout.activity();
      return startDefaultAiChat(() => { void aiHome(); });
    },
    changeAiChatEngine: saveAiEngine,
    openAiChat: id => openAiFromPhone(id),
    deleteAiChat: id => deleteAiFromPhone(id),
    swipeDeleteChanged: (list, preview) => {
      moduleCache.delete(list);
      if (listFinding?.module === list) listFinding.pages.clear();
      const s = current;
      if (s?.kind === 'list' && s.module === list && !modulePending) {
        if (preview && s.previewSwipeDelete) void s.previewSwipeDelete(s);
        else if (list === 'reader') void readerHome(positions.reader.page, undefined, s);
        else void aiHome(positions.ai.page, undefined, s);
      }
    },
    glassesList,
    openGlassesRow: (module, key) => openRowFromPhone(module, key),
    chatSearch: chatSearchFromPhone,
    aiSupported: () => aiSupported,
    // Google Calendar (2026-12-02): Settings > Calendars, and the event the open AI chat proposed, reviewed with the
    // glasses page (one review and one send ID for both screens).
    aiCalendarOffered: () => aiSupported && aiCalendarOffered,
    localCloudAiOffered: () => localCloudAiOffered,
    aiEventReview: () => {
      const view = aiCalendarView;
      if (!view?.event || replyTarget?.key !== 'ai:' + view.chatId) return null;
      const review = eventReview?.chatId === view.chatId && eventReview.event.id === view.event.id ? eventReview : null;
      return { event: view.event, sending: review?.sending ?? false, note: review?.note ?? '' };
    },
    addAiEvent: async () => {
      const view = aiCalendarView;
      if (view?.event) await addAiEvent(eventReviewFor(view.chatId, view.event));
    },
    cancelAiEvent: async () => {
      const view = aiCalendarView;
      if (view?.event) await cancelAiEvent(eventReviewFor(view.chatId, view.event));
    },
    updateAiEngines: applyAiEngines,
    modules: () => ({ offered: modules, selected: activeModule }),
    setModule: choosePhoneModule,
    mailLabels: async () => {
      const owner = mail;
      const groups = await owner?.labelGroups(true) ?? [];
      if (owner === mail) showMailFilterReset();
      return groups;
    },
    selectedMailLabels: () => mail?.selectedLabels() ?? new Set(),
    toggleMailLabel: key => toggleMailLabel(key, true),
    mailAccount: () => mail?.currentMailbox(),
    selectMailAccount: id => selectMailAccount(id),
    chatNetworks: () => chat?.networks() ?? Promise.resolve([]),
    chatNetworkSelected: name => chat?.isSelected(name) ?? false,
    toggleChatNetwork: (name, networks) => toggleChatNetwork(name, networks, true),
    chatTranslate: chatTranslateDisplay,
    chatTranslateTargets: () => chatTranslateTargets,
    chatTranslateAvailable: () => chatFeatures.translate,
    setChatTranslation: target => setChatTranslation(target),
    chatSort: () => chat?.sort() ?? 'recent',
    chatSortOffered: () => chat?.sortOffered() ?? chatSortBridge,
    setChatSort: sort => setChatSort(sort, true),
    filters: () => ({ origin: viewOrigin, provider: viewProvider, ...viewWorkspaces }),
    reconcileSessionFilters,
    setSessionOrigin: async origin => { await setSessionOrigin(parseSessionOrigin(origin)); refreshGlasses(); },
    codingSort: () => codingSort,
    codingSortOffered: () => codingSortBridge,
    codingBoardOffered: () => codingBoardOffered,
    openBoardCard: card => {
      void screenTimeout.activity();
      return showBoardSessions(card, () => openCodingBoard());
    },
    setCodingSort: sort => changeCodingSort(sort, true).then(() => {}),
    setProvider: async id => {
      const store = prefs;
      viewProvider = id;
      await store.set('view-provider', id);
      if (store === prefs) refreshGlasses();
    },
    setWorkspaces: async (scopes, value) => {
      const store = prefs;
      await setWorkspaces(scopes, value);
      if (store !== prefs) return;
      refreshGlasses();
    },
    resetMode: () => usageResetMode,
    setResetMode: async mode => {
      const store = prefs;
      await store.set('usage-reset-mode', mode);
      if (store !== prefs) return;
      usageResetMode = mode;
      if (current?.kind === 'text' && current.usagePage) void usage();
    },
    agentName: providerName,
    reader: phoneReaderSettings,
    setReaderFont: async id => {
      if (id !== 'native' && !FINE_FONTS.includes(id as FineFont)) return;
      // setReaderText lays an open reader out again in the new font; a comparison page moves its '>'.
      await setReaderText(id as ReaderText, current);
      if (current?.kind === 'text' && current.comparison) await redrawReaderSettings();
    },
    // Menu font (2026-11-30): the lists' font, 'list-text', as the glasses' list menu sets it. A module
    // list on the glasses is drawn again in it at once; the menu font's Compare fonts page moves its '>'.
    setMenuFont: async id => {
      if (id !== 'native' && !FINE_FONTS.includes(id as FineFont)) return;
      const owner = current;
      await setListText(id as ReaderText);
      if (current !== owner) return;
      if (modulePending) {
        cancelModuleSwitch();
        modulePending = true;
        await finishModuleSwitch(owner, moduleRevision);
      } else if (owner?.kind === 'list' && owner.module) await showModule();
      else if (owner?.kind === 'text' && owner.listFonts) await redrawReaderSettings();
    },
    setReaderBackground: async id => {
      if (!(TURN_BACKGROUNDS as readonly string[]).includes(id)) return;
      const store = prefs;
      if (!await store.set('reader-turn-bg', id)) throw new Error(tr('backgroundSaveFailed'));
      if (store !== prefs) return;
      turnBackground = id as TurnBackground;
      await redrawReaderSettings();
    },
    setReaderHalo: async on => {
      const store = prefs;
      if (!await store.set(HALO_KEY, on ? 'on' : 'off')) throw new Error(tr('backgroundSaveFailed'));
      if (store !== prefs) return;
      turnHalo = on;
      await redrawReaderSettings();
    },
    setReaderInk: async level => {
      if (!Number.isInteger(level) || level < 1 || level > INK_MAX) return;
      if (await saveExtraDimming(level)) await redrawExtraDimming();
    },
    readerList: page => readerDocs.list(page),
    readerChoices: item => readerDocs.choices(item),
    // Reading without the PC (2026-12-07; app/src/phone-offline.ts): Settings > Reader > Offline reading, and the Keep button.
    copyAvailable: () => !demoConnection,
    pasteOffered: phoneSaveOn,
    pastePage: raw => pastePage(raw),
    openPhoneFile: (file, progress) => openPhoneFile(file, progress),
    copyStatus: () => offlineStore?.status() ?? null,
    copyWhy: () => offlineWhy,
    copySyncing: () => offlineSyncing,
    copyOpen: () => { void openOffline().then(() => phone?.refreshOffline?.()); },
    copySyncNow: () => runOfflineSync(),
    copyClear: async () => { await (await openOffline())?.clear(); phone?.refreshOffline?.(); },
    copySetLimitMb: async mb => { await (await openOffline())?.setLimitMb(mb); phone?.refreshOffline?.(); },
    copyKept: id => offlineStore?.info(id)?.pinned === true,
    copyKeep: (item, on) => setKept(item, on),
    // The 'PDF conversion' setting (2026-11-30): null when the bridge has none.
    pdfSetting: () => readerDocs.pdfOptions ? { value: readerDocs.pdfSetting, options: readerDocs.pdfOptions, choices: readerDocs.pdfChoices(),
      proxy: readerDocs.cloudProxy } : null,
    setPdfSetting: setting => setPdfSetting(setting),
    addToReader: value => addDocument(value),
    convertDocument: (item, engine) => convertDocument(item, engine, true),
    deleteDocument: item => deleteDocument(item, true),
    removePhoneCopy,
    openOnGlasses: item => openFromPhone(item),
    readerSelectTab: tab => selectReaderTabFromPhone(tab),
    libraryOffered: () => readerLibrary && modules.includes('reader'),
    newsOffered: () => readerNewsApi && modules.includes('reader'),
    newsChanged: overview => {
      readerNewsRevision++;
      readerNewsFeeds = overview.feeds.length;
      readerNewsOverview = overview;
      void offlineStore?.updateFeedDetails(overview.feeds).catch(e => diag((e as Error).message));
      if (activeModule === 'reader' && current?.kind === 'list' && !modulePending) {
        void readerHome(0, 1, current.module === 'reader' ? current : undefined);
      }
    },
    // Markets (2026-12-10; app/src/phone-markets.ts): the phone's Markets card edits the watchlist the glasses show.
    marketsOffered: () => demoConnection ? modules.includes('markets') : true,
    marketsNeedsPhoneKey,
    marketsAutomaticSource: deskMarkets.automaticSource,
    marketsSource: () => marketsSource(),
    marketsReadWatchlist: refreshMarketsFromPhone,
    marketsSavedWatchlist: provider => marketsCache.getWatchlist(provider),
    marketsSavedSecurity: (provider, symbol, company) => marketsCache.getSecurity(provider, company ? 'company' : 'detail', symbol),
    marketsSaveWatchlist: (provider, answer) => marketsCache.setWatchlist(provider, answer),
    marketsSaveSecurity: (provider, symbol, company, result) => marketsCache.setSecurity(provider, company ? 'company' : 'detail', symbol, result),
    marketsDiag: line => diag(line, true, 'markets-phone'),
    // In Demo mode Settings > Markets edits the saved choice, not the invented data on screen: re-read the demo source.
    marketsChanged: settings => { void marketsChanged(demoConnection ? undefined : settings); },
    marketsKeySaved: provider => deskMarkets.keySaved(provider),
    marketsKeyHint: provider => deskMarkets.keyHint(provider),
    marketsSaveKey: (key, provider) => deskMarkets.saveKey(key, provider),
    marketsCreditsToday: provider => deskMarkets.creditsToday(provider),
    marketsQuota: provider => demoConnection ? [] : deskMarkets.quota(provider),
    marketsMark: marketMarks.marker,
    marketsThreshold: marketMarks.threshold,
    marketsSetThreshold: setMarketThreshold,
    marketsSeenOnPhone: recordMarketOpen,
    marketsChoiceSource: () => deskMarkets.source,
    // Settings > Markets 'Cached on your PC / phone' (docs/markets.md 'Markets cache'): the bridge's cache for a PC
    // source, this phone's IndexedDB cache for Twelve Data and FMP.
    marketsCacheStats: async where => where === 'phone' ? marketsCache.stats() : api.markets.cacheStats(),
    marketsClearCache: async where => {
      if (where !== 'phone') return api.markets.clearCache();
      marketsCache.clearAll();
      marketSecurities.clear();
      await marketsCache.flush();
      return marketsCache.stats();
    },
    marketsOpenOnGlasses: (symbol, request) => openMarketFromPhone(symbol, request),
    openLibraryFile: openLibraryFromPhone,
    readerFilesOffered: () => readerDocs.files && modules.includes('reader'),
    uploadToReader: file => uploadFile(file),
    readerLinkActions: item => readerDocs.linkActions(item),
    readerPagesOffered: () => readerDocs.pages,
    // The bookmark points at the origin this app reaches the bridge at (the tailnet address).
    readerBookmarklet: async fresh => {
      const result = await (fresh ? api.reader.newBookmarklet(currentBase()) : api.reader.bookmarklet(currentBase()));
      if (!result.ok || typeof result.code !== 'string' || !result.code.startsWith('javascript:')) throw new Error(tr('readerNotDone'));
      // setup (2026-12-04, capabilities.readerLink): the share target's and the extension's setup address, used
      // only in its exact shape (an older bridge sends none, and the two parts stay hidden).
      const setup = typeof result.setup === 'string' && SETUP_ADDRESS.test(result.setup) ? result.setup : undefined;
      return { code: result.code, ...(setup && { setup }) };
    },
    readerBrowserSites: async sites => {
      const result = await (sites === undefined ? api.reader.settings() : api.reader.setBrowserSites(sites));
      if (Array.isArray(result.browserSites) && result.browserSites.every(site => typeof site === 'string')) return result.browserSites;
      if (sites !== undefined) throw new Error(tr('readerNotDone'));
      return undefined;
    },
    linkDocument: (item, action) => linkDocument(item, action, true),
    // Sharing (2026-12-01): the phone shares from these; Save on the PC goes through the bridge.
    readerDocument: async id => {
      const doc = await api.reader.doc(id);
      return { title: doc.title, text: doc.text, ...(typeof doc.url === 'string' && { url: doc.url }) };
    },
    exportOffered: () => readerExport,
    exportFolder: () => api.reader.exports(),
    setExportFolder: (path, create) => api.reader.setExportFolder(path, create),
    exportText: (name, text) => api.reader.exportText(name, text),
    exportImage: (name, png) => api.reader.exportImage(name, png),
    glassesPicture,
    glassesPrivate: () => sharePictureNote(activeModule, currentMarketProvider()) != null,
    glassesShareNote: () => sharePictureNote(activeModule, currentMarketProvider()),
    // Send to a chat (2026-12-02): the phone's picker lists every network's recent chats (its search finds the
    // one) in Messaging's saved order (Unread first too, where the bridge sorts); a send is one bridge call,
    // once per send id.
    chatShareOffered: () => canSendToChat(),
    marketsMountShare: (panel, company, provider) => addCompanyShare(panel, company, provider, companyShareDelivery),
    // The owner's own chat as '<name> (You)' (2026-12-02), as on the glasses.
    recentChats: async page => withSelfTitles(await api.chat.list([], page, PHONE_CHAT_PAGE, chat?.sort() ?? 'recent')),
    shareSource: id => api.reader.share(id),
    sendDocToChat: async (target, readerId, text, sendId, attach) => {
      if (target.readOnly) throw new Error('chat-read-only');
      const result = await api.chat.share(target.id, readerId, text, sendId, attach);
      if (!result.ok) throw new Error(tr('readerNotDone'));
    },
    sendPictureToChat: async (target, png, name, sendId) => {
      if (target.readOnly) throw new Error('chat-read-only');
      const result = await api.chat.shareImage(target.id, png, sendId, name);
      if (!result.ok) throw new Error(tr('readerNotDone'));
    },
    mailSignature: () => mailSignatureOn,
    setMailSignature: async on => {
      const store = prefs;
      await store.set(MAIL_SIGNATURE_KEY, on ? 'on' : 'off');
      if (store === prefs) mailSignatureOn = on;
    },
    chesly: {
      status: () => chesly.status(),
      chatSource: () => chesly.chatSource,
      mailSource: () => chesly.mailSource,
      chatUsingChesly: cheslyChatActive,
      mailUsingChesly: cheslyMailActive,
      bridgeConnected: () => hudBridgeUp,
      bridgeHasChat: () => bridgeHasChat,
      bridgeHasMail: () => bridgeHasMail,
      demo: () => demoConnection,
      setKey: async key => { await chesly.setKey(key); await applyCheslyChange(); },
      setChatSource: async (source: CheslyModuleSource) => { await chesly.setChatSource(source); await applyCheslyChange(); },
      setMailSource: async (source: CheslyModuleSource) => { await chesly.setMailSource(source); await applyCheslyChange(); },
      setAllowReplies: async on => { await chesly.setAllowReplies(on); await applyCheslyChange(); },
    },
  });
  // What's new (Eugene, 2026-12-16): the last-seen version lives in the phone's storage, outside the demo namespace;
  // a stored pairing code marks a phone that used HUD Desk before this note existed.
  whatsNew = createWhatsNew(document, {
    // typeof: the controller tests run main.ts without Vite's define (an undeclared name would throw).
    version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
    store: pairingStore,
    previousInstall: async () => Boolean(await pairingStore.get('code')),
    open: () => phone?.revealSetting('whats-new') ?? false,
  });
  void whatsNew.check();
  helpLinks = createHelpLinks({
    doc: document,
    context: () => ({
      appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
      bridgeVersion: bridgeVersionSeen,
      phoneOs: phoneOsFromUserAgent(typeof navigator === 'object' ? navigator.userAgent ?? '' : ''),
      evenApp: '', // the Even app does not report its version to the page
      module: activeModule,
      language: getLang(),
    }),
  });
  helpLinks.render();
  // Return to where the user left (last-page.ts): the phone page and scroll; the glasses module is the 'module' pref.
  lastPage = createLastPage({
    doc: document,
    win: window,
    store: pairingStore,
    now: () => Date.now(),
    page: () => phone?.page?.(),
    showPage: page => { if (page === 'settings') phone?.showSettings?.(); else phone?.showModulePage?.(); },
  });
  const versionStatus = document.getElementById('help-version-status');
  if (versionStatus) {
    let clearVersionStatus: ReturnType<typeof setTimeout> | undefined;
    $('help-version')?.addEventListener('click', async () => {
      try {
        const hint = await powerLevelSecret.tapVersion();
        clearTimeout(clearVersionStatus);
        versionStatus.textContent = hint === undefined ? ''
          : hint === 'primed' ? tr('powerLevelPrimed')
          : hint === 'already-primed' ? tr('powerLevelAlreadyPrimed')
          : hint === 1 ? tr('powerLevelOneTap') : tr('powerLevelTapsAway', hint);
        clearVersionStatus = setTimeout(() => { versionStatus.textContent = ''; },
          typeof hint === 'number' ? POWER_LEVEL_TAP_WINDOW_MS : 2500);
      } catch (error) {
        diag((error as Error).message, true, 'power-level');
      }
    });
  }
  const langSelect = document.getElementById('lang') as HTMLSelectElement;
  langSelect.value = langPref;
  syncPickRows();
  langSelect.addEventListener('change', async () => {
    const next = parseLangPref(langSelect.value);
    const store = prefs;
    await store.set('lang', next);
    if (store !== prefs) return;
    useLang(next);
    phone?.retranslate();
    redrawForLanguage();
  });
  // Automatic: the phone's language changed while the app runs (the WebView fires languagechange).
  window.addEventListener('languagechange', () => {
    if (langPref !== LANG_AUTO) return;
    const before = getLang();
    useLang(LANG_AUTO);
    if (getLang() === before) return;
    phone?.retranslate();
    redrawForLanguage();
  });
  const draft = document.getElementById('reply-text') as HTMLTextAreaElement;
  const send = document.getElementById('send-reply') as HTMLButtonElement;
  const status = document.getElementById('reply-status')!;
  let reviewed: { key: string; text: string } | null = null;
  const draftChanged = () => { reviewed = null; send.hidden = true; };
  draft.addEventListener('input', draftChanged);
  // The reply open on the glasses for the box's item, if any (one draft, two views; 2026-12-03).
  const glassesReply = (key: string) => {
    const c = composing;
    return c && !c.draft.mail && c.draft.key === `reply:${key}` ? c : null;
  };
  // Review first, send second: the same two steps whether tapped or typed (Enter, Enter). The glasses show the same
  // review as the phone (their page then sends with a click or Enter, the phone's with its Send button: one send).
  const reviewDraft = () => {
    if (!replyTarget || replyTarget.readOnly || sending || !draft.value.trim()) return;
    reviewed = { key: replyTarget.key, text: draft.value.trim() };
    status.textContent = tr('readyToSend', replyTarget.label, reviewed.text);
    send.hidden = false;
    const c = glassesReply(replyTarget.key);
    if (c && !c.review && !c.sending) composeReview();
  };
  const sendDraft = async () => {
    const target = replyTarget;
    if (sending || !target || target.readOnly || !reviewed || reviewed.key !== target.key || reviewed.text !== draft.value.trim()) return;
    const c = glassesReply(target.key);
    if (c?.sending) return;
    const message = reviewed;
    reviewed = null;
    sending = true;
    send.hidden = true;
    status.textContent = tr('sending');
    if (c) { c.sending = true; c.note = ''; void renderCompose(); }
    try {
      await target.send(message.text);
      if (replyTarget?.key === message.key) {
        draft.value = '';
        status.textContent = tr('sentDone');
      }
      // Sent from the phone: the glasses' reply page closes as after their own send (the kept draft goes).
      if (c && composing === c) {
        drafts.delete(c.draft.key);
        c.sending = false;
        await closeCompose(true);
      }
    } catch (e) {
      if (replyTarget?.key === message.key) status.textContent = (e as Error).message;
      if (c && composing === c) { c.sending = false; c.note = tr('composeNotSent', (e as Error).message); void renderCompose(); }
    } finally { sending = false; }
  };
  document.getElementById('reply-form')!.addEventListener('submit', ev => { ev.preventDefault(); reviewDraft(); });
  send.addEventListener('click', () => { void sendDraft(); });
  // Bluetooth keyboard paired with the phone (Eugene, 2026-11-27). Keys reach this page only while
  // it is open in the Even app. Gmail's PC shortcuts drive the glasses (gmailKey above); a draft
  // open on the glasses takes Enter/Ctrl+Enter/Esc; the label picker takes letters as a search.
  // In the phone's reply box tapped by hand (no draft on the glasses), Enter reviews then sends
  // as before. A short Space pages like Gmail; hold Space past SPACE_HOLD_MS is the ring's hold
  // (talk / long-press menus) through the same LONG_PRESS path; Space in a text box still types.
  // Every box of a draft redraws the glasses as it changes, including cursor moves.
  // One draft, two views (Eugene, 2026-12-03: "click on the existing message box on the phone opens the reply page on
  // the G2 ... i want the user to be able to see the message being typed into the G2 and the phone app at the same
  // time"): the reply box (Coding, Messaging, AI Chat) taking the focus, by a tap or the keyboard's r, opens the reply
  // page on the glasses for the item the box sends to, with the box's text (startReplyDraft). The page opens over
  // whatever the glasses show and goes back there when it closes; it names the box's item ('Reply to: ...'), and the
  // reply goes to that item. Leaving the box with no text closes the glasses' page (Esc closes it too); with text the
  // draft stays open, so the keyboard keeps typing into it from any phone page (typeIntoDraft), and once closed it is
  // kept and opens again with the next focus. Typing in the box while the glasses show the review goes back to
  // editing, as the phone's own review is cleared. Email's compose boxes keep their behaviour.
  for (const id of [...Object.values(COMPOSE_IDS), 'reply-text']) {
    const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
    for (const name of ['input', 'keyup', 'click', 'focus', 'blur']) {
      el?.addEventListener(name, () => {
        const c = composing;
        if (!c) {
          if (name === 'focus' && id === 'reply-text') void startReplyDraft();
          return;
        }
        const field = composeFieldsOf(c.draft).find(key => fieldId(c.draft, key) === id);
        if (name === 'blur') {
          if (!c.draft.mail && field && !c.review && !c.sending && !el!.value.trim()) void closeCompose();
          return;
        }
        if (name === 'focus' && field && !c.review) c.focus = field;
        if (name === 'input') {
          c.note = '';
          if (c.review && !c.sending) c.review = false;
        }
        void renderCompose();
      });
    }
  }
  document.addEventListener?.('selectionchange', () => { if (composing && !composing.review) void renderCompose(); });
  // An arrow whose keydown never reached the page (the host app may take it for its own focus)
  // acts on its keyup instead; one that had a keydown does not act twice.
  const arrowsDown = new Set<string>();
  const wakeKeys = new Set<string>();
  const wakeOnKey = (ev: KeyboardEvent) => {
    confirmKeyCapture(); // Observe delivery before a phone control, dialog or the glasses wake handler consumes it.
    const key = ev.code || keyName(ev);
    const swallowed = ev.type === 'keyup' ? wakeKeys.delete(key) : wakeKeys.has(key);
    if (!swallowed && !screenTimeout.consumeInput()) return;
    if (ev.type === 'keydown') wakeKeys.add(key);
    ev.preventDefault();
    ev.stopImmediatePropagation();
  };
  // Capture the wake key ahead of both the glasses shortcuts and the phone's own controls.
  window.addEventListener('keydown', wakeOnKey, true);
  window.addEventListener('keyup', wakeOnKey, true);
  window.addEventListener('input', ev => {
    // Android's input connection can commit an edit to the composer without a DOM key event. Count native
    // typing and deletion, excluding programmatic draft redraws, clipboard actions, and non-text controls.
    if (ev.isTrusted && /^(?:insert(?:Text|CompositionText|FromComposition|ReplacementText|LineBreak|Paragraph)|delete\w*(?:Backward|Forward))$/.test((ev as InputEvent).inputType)) {
      confirmKeyCapture();
    }
  }, true);
  // Leave Escape, Tab, and button activation to the phone dialogs while they have focus.
  const inHelpDialog = (ev: KeyboardEvent) =>
    (ev.target as Element | null)?.closest?.('#full-changelog[open], .external-url-sheet[open]');
  window.addEventListener('keyup', (ev: KeyboardEvent) => {
    if (inHelpDialog(ev)) return;
    const key = keyName(ev);
    // Space: short press pages (Reader); a hold that already started releases through LONG_PRESS_RELEASE.
    if (key === ' ' || key === 'Spacebar') {
      if (!spaceDown) return;
      const { shift, held } = spaceDown;
      clearTimeout(spaceDown.timer);
      spaceDown = null;
      if (held) glassEvent(OsEventTypeList.LONG_PRESS_RELEASE_EVENT);
      else spaceShortPage(shift);
      ev.preventDefault();
      return;
    }
    if ((key === 'Control' || key === 'Meta') && switcher && current === switcher) { glassEvent(OsEventTypeList.CLICK_EVENT); return; }
    if (key === 'Tab' && switcher && current === switcher) {
      if (!tabDown) { diag('Key up only: Tab in Recent'); glassEvent(ev.shiftKey ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT); }
      tabDown = false;
      return;
    }
    if (!ARROWS.has(key)) return;
    if (arrowsDown.delete(key)) return;
    diag(`Key up only: ${key} (${ev.code || '-'}/${ev.keyCode ?? '-'})`);
    const target = ev.target as HTMLElement | null;
    if (composing || (target && (['TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable === true ||
      (target.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((target as HTMLInputElement).type))))) return;
    const s = current;
    if (s && !(ev.ctrlKey || ev.metaKey || ev.altKey) && gmailKey(ev, s, glassEvent)) ev.preventDefault();
  });
  window.addEventListener('keydown', (ev: KeyboardEvent) => {
    if (inHelpDialog(ev)) return;
    const target = ev.target as HTMLElement | null;
    const arrow = keyName(ev);
    if (ARROWS.has(arrow)) { arrowsDown.add(arrow); diag(`Key: ${arrow} (${ev.key || '-'}/${ev.code || '-'}/${ev.keyCode ?? '-'})`); }
    // Text boxes keep their keys; a checkbox, radio or button with the focus does not (a tapped
    // filter checkbox on the phone page must not swallow the arrows).
    const editing = !!target && (['TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable === true ||
      (target.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((target as HTMLInputElement).type)));
    const prompt = wakePrompt;
    const digit = !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.shiftKey && !ev.repeat && /^[1-9]$/.test(arrow) ? Number(arrow) : 0;
    if (!editing && digit && wakeChoice?.picker === current && wakeChoice.labels[digit - 1]) {
      ev.preventDefault();
      void finishWakeChoice(wakeChoice, digit - 1).catch(error => diag((error as Error).message));
      return;
    }
    // A numbered list (the Claude question dialog's options) picks its row by digit.
    if (!editing && digit && !prompt && choiceDigits && choiceDigits.owner === current && choiceDigits.pick(digit)) { ev.preventDefault(); return; }
    if (!editing && prompt?.owner === current && !prompt.closing) {
      if (arrow === 'Escape') wakeWord.interrupt();
      else if (digit) pickWakeTarget(prompt, digit - 1);
      ev.preventDefault();
      return;
    }
    const c = composing;
    if (c) {
      const inDraft = editing && composeFieldsOf(c.draft).some(field => fieldId(c.draft, field) === target!.id);
      if (c.review) {
        if (ev.key === 'Enter') { ev.preventDefault(); void composeSend(); }
        else if (ev.key === 'Escape' || (!inDraft && ev.key === 'Backspace')) { ev.preventDefault(); composeEdit(); }
        else if (inDraft) ev.preventDefault(); // no edits while the glasses show the review
        return;
      }
      // The '/' picker (2026-12-03): Up/Down, Tab, Enter and Esc are its keys while it shows; letters filter it.
      if (slashKey(c, ev)) { ev.preventDefault(); return; }
      if (inDraft) {
        // The box kept the focus while the phone went to Settings: its page comes back with the key (typed as usual).
        if (phone?.page?.() === 'settings') phone.showModulePage?.();
        if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey || (!c.draft.mail && !ev.shiftKey))) { ev.preventDefault(); composeReview(); }
        else if (ev.key === 'Escape') { ev.preventDefault(); void closeCompose(); }
        return;
      }
      // A text box of the phone page that is not the draft's (a Settings field, the bridge address, a search box)
      // keeps its keys.
      if (editing) return;
      // A draft is open but no box has the focus: the phone shows Settings or another page, or a tap elsewhere took
      // the focus (the keyboard follows the glasses, 2026-12-03). A typing key goes into the draft's box, once and in
      // order (typeIntoDraft); Enter goes back to the box, Esc closes the draft (kept).
      if (typeIntoDraft(c, ev)) { ev.preventDefault(); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); composeEdit(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); void closeCompose(); }
      return;
    }
    if (editing) {
      if (target!.id === 'reply-text' && ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        if (send.hidden) reviewDraft(); else void sendDraft();
      } else if (ev.key === 'Escape') { ev.preventDefault(); target!.blur?.(); }
      return;
    }
    // Another key while Space is armed: drop the pending short press or release an active hold.
    if (spaceDown && keyName(ev) !== ' ' && keyName(ev) !== 'Spacebar') clearSpaceDown(true);
    // In the Ctrl+Tab list every Tab moves (G2 1.0.82: the list opened, later Tabs did not move).
    if (switcher && current === switcher && keyName(ev) === 'Tab') {
      ev.preventDefault();
      tabDown = true;
      diag(`Key: Tab in Recent${ev.ctrlKey ? ' (Ctrl)' : ''}`);
      glassEvent(ev.shiftKey ? OsEventTypeList.SCROLL_TOP_EVENT : OsEventTypeList.SCROLL_BOTTOM_EVENT);
      return;
    }
    // The module strip takes its keys first (before Find's typing or the IDE keys); any other key closes it, then does
    // what it does on the list (Tab/Shift+Tab cycle modules, Ctrl+1..5 choose a module, Ctrl+F finds, c starts a mail).
    const strip = current?.kind === 'list' && stripOpen(current) ? current : null;
    const stripName = keyName(ev);
    // A modifier pressed alone (the Ctrl of a coming Ctrl+1) leaves the strip open until its key arrives.
    if (strip && !['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(stripName)) {
      if (!(ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey) && stripKey(strip, stripName)) { ev.preventDefault(); return; }
      closeListStrip(strip);
    }
    if (ev.ctrlKey && !ev.metaKey && !ev.altKey
      && (ev.code === 'Digit9' || (!ev.code || ev.code === 'Unidentified') && (ev.key === '9' || ev.keyCode === 57))) {
      ev.preventDefault();
      const owner = current;
      if (ev.repeat || !owner || pendingHudMenuPower || powerExplosion.active()) return;
      if (owner.kind === 'text' && (owner.singleTileJarvisState?.power || owner.twinJarvisState?.power)) return;
      void startPowerLevelScan(owner, { force: ev.shiftKey, keyboard: true }).catch(e => diag((e as Error).message));
      return;
    }
    if (ideKey(ev)) { ev.preventDefault(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const s = current;
    if (!s) return;
    // Typing into a quick-open or command list, or a Ctrl+F query, before any other key use
    // (including Space: those queries type a space; hold Space is only outside them).
    if (finder && current === finder.screen && finderType(finder, ev.key)) { ev.preventDefault(); return; }
    if (finding && (current !== finding.screen)) finding = null;
    if (finding && findType(ev)) { ev.preventDefault(); return; }
    // Find marks on without the Ctrl+F typing (F3, or a search result opened on its match): Esc clears them first
    // and keeps the page; the next Esc goes back (2026-12-02).
    if (!finding && s.kind === 'text' && s.findMarks?.length && keyName(ev) === 'Escape') {
      ev.preventDefault();
      setFindMarks(s, undefined);
      void writePanel(s.activityLabel ?? ' ', () => current === s);
      return;
    }
    // Typing into the Messaging Search row (2026-12-18): it ends when the Messaging list is no longer on screen.
    if (chatSearch?.typing && !(s.kind === 'list' && s.module === 'chat' && s.chatSearch)) chatSearch.typing = false;
    if (chatSearch?.typing && chatSearchKey(ev)) { ev.preventDefault(); return; }
    // A Jarvis answer page (2026-12-18): the number keys 1-9 pick the numbered choice or the nth item, as saying the number does.
    if (s.kind === 'list' && s.numberPick && /^[1-9]$/.test(ev.key ?? '') && !ev.shiftKey) {
      ev.preventDefault();
      void Promise.resolve(s.numberPick(Number(ev.key))).catch(error => diag((error as Error).message));
      return;
    }
    // Esc on the Messaging list with a search active (not typed): clear it, as the Clear target does.
    if (keyName(ev) === 'Escape' && chatSearchActive() && s.kind === 'list' && s.module === 'chat' && s.chatSearch && !modulePending) {
      ev.preventDefault();
      clearChatSearchNow(s);
      return;
    }
    // Find in a module list (2026-12-02): it ends when its list is no longer on screen.
    if (listFinding && !listFindScreen(listFinding)) { clearTimeout(listFinding.timer); listFinding = null; }
    if (listFinding && listFindType(ev)) { ev.preventDefault(); return; }
    if (s.kind === 'list' && s.mailPicker && typeLabelSearch(ev.key, s.mailPicker.search)) { ev.preventDefault(); return; }
    // Space outside text boxes and typed queries: arm a short-vs-hold decision (auto-repeat ignored).
    if (keyName(ev) === ' ' || keyName(ev) === 'Spacebar') {
      if (!ev.repeat && !spaceDown) armSpaceDown(ev.shiftKey);
      ev.preventDefault();
      return;
    }
    if (gmailKey(ev, s, glassEvent)) ev.preventDefault();
  });
  $('code').addEventListener('input', () => showCodeOrigin(parseCode($('code').value)));
  $('conn').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    cancelCapture?.();
    holding = false;
    const code = $('code').value.trim();
    // 'demo' typed as the code is the switch turned on: the stored pairing is kept, as with the switch.
    if (isDemoCode(code)) return setDemoMode(true);
    if (code && !parseCode(code)) return diag(tr('badCode'));
    const typed = ((document.getElementById('bridge-origin') as HTMLInputElement | null)?.value ?? '').trim();
    const origin = typed ? parseOrigin(typed) : '';
    if (origin === null) return diag(tr('badAddress'));
    if (demoBusy) return;
    if (await pairingStore.get('code') === DEMO_CODE) {
      // Save and reconnect while demo is on leaves the demo first, with the pairing in the form: the
      // kept one, unless the user typed a new one, which replaces it by this press only.
      demoBusy = true;
      try {
        try { await leaveDemo(pairingStore, { code, origin }); }
        catch (e) { diag(tr('demoFailed', (e as Error).message)); }
        await connect();
      } finally {
        demoBusy = false;
        const toggle = document.getElementById('demo-mode') as HTMLInputElement | null;
        if (toggle) toggle.disabled = false;
      }
      return;
    } else {
      await pairingStore.set('code', code);
      await pairingStore.set('bridge-origin', origin);
    }
    await connect();
  });
  document.getElementById('demo-mode')?.addEventListener('change', () => {
    void setDemoMode((document.getElementById('demo-mode') as HTMLInputElement).checked);
  });
  document.getElementById('no-pc-test')?.addEventListener('change', event => {
    void setNoPcTest(event.target as HTMLInputElement).catch(e => diag((e as Error).message));
  });
  $('g2-speed-test').addEventListener('click', () => void openG2SpeedTest());
  $('g2-speed-copy').addEventListener('click', () => void copyG2SpeedResults());
  headMotionGui = mountHeadMotionTest(document, toggleHeadMotionTest, headMotionCalibration.pace);
  bridge.onEvenHubEvent(event => onEvent(event));
  ensureKeyFocus();
  showKeyFocus();
  document.getElementById('key-focus')?.addEventListener('click', pressKeyButton);
  document.getElementById('key-awake')?.addEventListener('change', event => {
    const on = (event.target as HTMLInputElement).checked;
    awake.setEnabled(on);
    prefs.set(KEY_AWAKE_KEY, on ? 'on' : 'off').catch(e => diag((e as Error).message));
  });
  // Settings > HUD home (2026-12-11): start on the HUD (default) or on the module list. Takes effect at the next start.
  document.getElementById('hud-start')?.addEventListener('change', event => {
    hudStart = hudStartOn((event.target as HTMLSelectElement).value);
    prefs.set(HUD_START_KEY, hudStart ? 'on' : 'off').catch(e => diag((e as Error).message));
  });
  cover = createBlackCover({
    cover: document.getElementById('black-cover'),
    hint: document.getElementById('black-cover-hint'),
    timers: pageTimers,
    keepFocus: coverKeepsFocus,
    changed: () => showKeyFocus(),
  });
  cover.start();
  document.getElementById('black-screen')?.addEventListener('click', () => cover?.show());
  window.addEventListener('pageshow', ensureKeyFocus);
  // A focus event alone does not prove that keys arrive (1.0.83 on G2), so it leaves the label as is.
  window.addEventListener('focus', () => {
    cancelKeyBlur();
    reconcileWakeWord('focus', true);
    ensureKeyFocus();
  });
  window.addEventListener('blur', () => {
    wakeKeys.clear();
    clearSpaceDown(true);
    // Let focus settle during native control handoffs. A key or refocus supersedes the pending blur.
    cancelKeyBlur();
    keyBlurTimer = setTimeout(() => {
      keyBlurTimer = undefined;
      if (document.hasFocus?.() !== true) loseKeys();
    }, KEY_BLUR_GRACE_MS);
  });
  // Capture: runs before the tapped control's own click (reconnectTap).
  document.addEventListener?.('click', reconnectTap, true);
  document.addEventListener?.('pointerdown', checkWakePhoneInteraction, { capture: true, passive: true });
  document.addEventListener?.('touchstart', checkWakePhoneInteraction, { capture: true, passive: true });
  document.addEventListener?.('click', checkWakePhoneInteraction, true);
  document.addEventListener?.('visibilitychange', () => {
    const visible = document.visibilityState === 'visible';
    // Either lifecycle signal can be missing when the Even WebView unlocks.
    if (!visible) wakeHoldPending = false;
    reconcileWakeWord('visibilitychange', visible);
    // Shown again (the phone unlocked): the page takes the focus (ensureKeyFocus) and asks for the screen
    // again. Keys come back only if the Even app gives the WebView the focus; when they were in use, the banner
    // asks for a tap anywhere (a touch gives the focus back). A key that arrives first hides it.
    if (visible) {
      ensureKeyFocus();
      chesly.resumeStream();
      if (keysLost) { showReconnect(true); diag('Keyboard: tap to reconnect (shown again after keys were in use)'); }
    } else {
      // The phone can hide while the glasses are still foregrounded.
      bootPhoneEvents?.add(`visibility-${document.visibilityState}`);
      chesly.pauseStream();
      resetGlassHold();
      loseKeys(); // the phone locked or the Even app in the background: no keys reach the page
      cover?.close(); // whoever comes back to the phone sees the page, not a black screen
    }
    awake.visibilityChanged(visible);
  });
  window.addEventListener('online', () => { chesly.resumeStream(); });
  window.addEventListener('pagehide', () => {
    loseKeys();
    powerLevelSound.stop('phone page hidden');
    bootPhoneEvents?.add('pagehide');
    setWakePageActive(false, 'pagehide');
    wakeHoldPending = false;
    reconcileWakeWord('pagehide');
  });
  window.addEventListener('pageshow', () => {
    reconcileWakeWord('pageshow', true);
    if (keysLost) showReconnect(true);
  });
  // Settings > Bluetooth keyboard: keep the screen on (saved on the phone, on unless switched off). Read after
  // the listeners above, so no key waits for the phone's storage.
  awake.setEnabled(await prefs.get(KEY_AWAKE_KEY) !== 'off');
  showKeyAwake();
  showKeyFocus();
  // Screen off delivers pagehide while this installed page stays alive, the same
  // way Workout Glass's countdown keeps ticking. Clearing the polls here made
  // chats stop until the phone was opened again. A real exit still stops them.
  await connect('open');
  void lastPage?.restore(); // no-op when the open already restored it; covers an open without a bridge
}

main();

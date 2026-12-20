/**
 * The look: one import for screens and features.
 *   import { Giant, PosterCard, toast, useOverlay, setPalette } from '../look'
 * Docs: src/look/README.md.
 */

/* type + art */
export { Giant, Badge, Sticker, Img, HeroArt, type GiantProps, type BadgeProps, type StickerProps, type ImgProps, type HeroArtProps, type HeroShape } from './type'
export { PosterCard, PosterImg, Marks, type PosterCardProps, type PosterImgProps } from './PosterCard'
export { Stars, StarsInput, type StarsProps, type StarsInputProps } from './Stars'
export { Seg, type SegOption, type SegProps } from './Seg'
export { Icon, type IconName } from './Icon'
export { fitGiant, fitGiants, fitBatch, fitMany, queueFit, pinBadge, pinBadges, twoLines } from './fit'
export { queueBatchFit } from './fitQueue'
export { usePinBadge, useFilmDay } from './hooks'
export { STAR_PATH, starText, starWords, RATING_QUIPS, ratingFromDigit, snapRating } from './starText'

/* motion + feedback */
export { SPRING, SOFT, reduce, animOK, clamp, wob, haptic, announce, enter, quickRise, countUp, boing, collapseOut, insertIn, press, settleImages } from './motion'
export { toast, hideToast, isMac, ringSpin, type ToastAction, type ToastOptions } from './toastStore'
export { openMenu, closeMenu, menuOpen, type MenuAction, type MenuSection, type MenuItem, type MenuOptions } from './menuStore'
export { quickMenu, installPosterMenu, type PosterMenuDeps } from './posterMenu'
export { placePill, syncPills, PILLS_EVENT } from './pills'

/* colour */
export {
  PALETTES,
  paletteStyle,
  paletteVars,
  isPaletteIndex,
  type PaletteIndex,
  setPalette,
  pickPalette,
  printShell,
  shellPalette,
  shownPalette,
  filmPrintsShell,
  onPalette,
  onFilmOverride,
  applyColours,
  setThemeColour,
  getHue,
  autoPalette,
  contrast,
  auditPalettes,
  type ReprintOrigin,
} from './palette'
export { useFilmPair, useFilmPrint } from './film'

/* overlays, log target, navigation */
export { useOverlay, parseOverlay, overlayPath, isOverlayPath, useOverlayEscape, setOverlayEscape, useOverlayPresence, type OverlayApi, type OverlayKind, type LogTarget, type OverlayRoute } from './overlay'
export { setLogTarget, getLogTarget, useLogTarget, useLogTargetValue } from './logTarget'
export { screenName, takeMorph, skipNavTransition, type ScreenName } from './nav'

/* film day + tonight */
export { filmDay, filmDayShift, filmDayStart, nightWord, getTonight, setTonight, clearTonight, useTonight, TONIGHT_KEY, type TonightPin } from './filmDay'

/* hosts (rendered once by main.tsx / Layout; screens never render these) */
export { ToastHost } from './Toast'
export { PopMenuHost } from './PopMenu'
export { DuoFilters } from './DuoFilters'
export { Minibar } from './Minibar'

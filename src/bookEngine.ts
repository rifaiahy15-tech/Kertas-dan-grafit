export type BookTypeId = 'spiral' | 'leather' | 'sketchbook' | 'pocket';
export type PaperTypeId = 'lined' | 'grid' | 'dot' | 'blank';
export type PaperToneId = 'cream' | 'white';
export type PencilGradeId = '2H' | 'HB' | '2B' | '4B';

export interface BookDimensions {
  id: BookTypeId;
  label: string;
  pageW: number;
  pageH: number;
  coverMarginX: number;
  coverMarginY: number;
  coverThickness: number;
  totalStackThickness: number;
  canvasW: number;
  canvasH: number;
}

export const BOOK_SPECS: Record<BookTypeId, BookDimensions> = {
  spiral: {
    id: 'spiral',
    label: 'Buku Tulis Spiral',
    pageW: 1.95,
    pageH: 2.65,
    coverMarginX: 0.06,
    coverMarginY: 0.06,
    coverThickness: 0.03,
    totalStackThickness: 0.16,
    canvasW: 832,
    canvasH: 1130,
  },
  leather: {
    id: 'leather',
    label: 'Jurnal Kulit',
    pageW: 1.85,
    pageH: 2.55,
    coverMarginX: 0.08,
    coverMarginY: 0.08,
    coverThickness: 0.045,
    totalStackThickness: 0.22,
    canvasW: 832,
    canvasH: 1148,
  },
  sketchbook: {
    id: 'sketchbook',
    label: 'Buku Sketsa',
    pageW: 1.76,
    pageH: 2.65,
    coverMarginX: 0.07,
    coverMarginY: 0.07,
    coverThickness: 0.04,
    totalStackThickness: 0.18,
    canvasW: 760,
    canvasH: 1144,
  },
  pocket: {
    id: 'pocket',
    label: 'Buku Catatan Saku',
    pageW: 1.48,
    pageH: 2.12,
    coverMarginX: 0.05,
    coverMarginY: 0.05,
    coverThickness: 0.03,
    totalStackThickness: 0.14,
    canvasW: 720,
    canvasH: 1032,
  },
};

export interface PencilGradeSpec {
  id: PencilGradeId;
  opacity: number;
  widthMultiplier: number;
  grainDensity: number;
}

export const PENCIL_GRADES: Record<PencilGradeId, PencilGradeSpec> = {
  '2H': { id: '2H', opacity: 0.34, widthMultiplier: 0.75, grainDensity: 0.65 },
  HB: { id: 'HB', opacity: 0.56, widthMultiplier: 1.0, grainDensity: 0.8 },
  '2B': { id: '2B', opacity: 0.76, widthMultiplier: 1.24, grainDensity: 0.92 },
  '4B': { id: '4B', opacity: 0.92, widthMultiplier: 1.5, grainDensity: 1.0 },
};

/**
 * Computes stroke radius and opacity modulated by pointer velocity and optional stylus pressure.
 * Slower deliberate strokes produce slightly thicker, darker graphite; fast strokes are lighter/thinner.
 */
export function computeStrokeDynamics(
  baseSize: number,
  grade: PencilGradeId,
  velocityPxPerMs: number,
  pressure = 0.5
): { radius: number; opacity: number } {
  const spec = PENCIL_GRADES[grade];
  const clampedVel = Math.max(0, Math.min(velocityPxPerMs, 3.5));
  const speedNorm = clampedVel / 3.5;
  const clampedPressure = pressure > 0 ? Math.max(0.15, Math.min(pressure, 1.0)) : 0.55;

  const pressureScale = 0.65 + clampedPressure * 0.7;
  const velocityWidthScale = 1.08 - speedNorm * 0.28;
  const velocityAlphaScale = 1.1 - speedNorm * 0.38;

  const radius = Math.max(0.6, baseSize * spec.widthMultiplier * pressureScale * velocityWidthScale * 0.5);
  const opacity = Math.max(0.08, Math.min(0.98, spec.opacity * pressureScale * velocityAlphaScale));
  return { radius, opacity };
}

/**
 * Computes realistic 3D page bend displacement during a page flip.
 * @param u Normalized distance from spine (0 at spine, 1 at outer page edge)
 * @param v Normalized vertical coordinate (0 at bottom, 1 at top)
 * @param progress Flip progress from 0 (right) to 1 (left)
 */
export function computePageFlipDeformation(
  u: number,
  v: number,
  progress: number
): { angle: number; archY: number } {
  const p = Math.max(0, Math.min(1, progress));
  const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const angle = eased * Math.PI;
  const midCurve = Math.sin(p * Math.PI);
  const archAlongX = Math.sin(u * Math.PI);
  const cornerCurl = u * u * (1 - v) * 0.06;
  const archY = midCurve * (archAlongX * 0.2 + cornerCurl);
  return { angle, archY };
}

/**
 * Computes left and right page stack thicknesses for a given spread index.
 * @param spreadIndex 0-based active spread
 * @param totalSpreads Total number of spreads (e.g., 8 spreads = 16 pages)
 * @param totalThickness Total combined stack thickness
 */
export function computeStackThicknesses(
  spreadIndex: number,
  totalSpreads: number,
  totalThickness: number
): { leftThickness: number; rightThickness: number } {
  const clamped = Math.max(0, Math.min(spreadIndex, totalSpreads - 1));
  const ratio = totalSpreads <= 1 ? 0.5 : (clamped + 0.5) / totalSpreads;
  const minThickness = Math.max(0.012, totalThickness * 0.08);
  const usable = Math.max(0.01, totalThickness - minThickness * 2);
  const leftThickness = minThickness + usable * ratio;
  const rightThickness = minThickness + usable * (1 - ratio);
  return { leftThickness, rightThickness };
}

export function canFlipPrev(spreadIndex: number, isOpen: boolean): boolean {
  return isOpen && spreadIndex > 0;
}

export function canFlipNext(spreadIndex: number, totalSpreads: number, isOpen: boolean): boolean {
  return isOpen && spreadIndex < totalSpreads - 1;
}

export function canWriteToBook(
  isOpen: boolean,
  openFactor: number,
  isFlipping: boolean,
  tool: 'pencil' | 'eraser' | 'camera'
): boolean {
  return isOpen && openFactor >= 0.96 && !isFlipping && tool !== 'camera';
}

export type BookNotebookMeta = {
  spreadIndex: number;
  singlePageIndex: number;
  paperType: PaperTypeId;
  paperTone: PaperToneId;
  strokesByPage: Record<number, number>;
};

export type PageModeId = 'double' | 'single';

export function resolvePageNavigation(
  pageMode: PageModeId,
  spreadIndex: number,
  singlePageIndex: number,
  dir: -1 | 1,
  totalSpreads: number
): { nextSpread: number; nextSinglePage: number; needsLeafFlip: boolean } | null {
  const totalPages = totalSpreads * 2;
  if (pageMode === 'single') {
    const nextSingle = singlePageIndex + dir;
    if (nextSingle < 0 || nextSingle >= totalPages) return null;
    const nextSpread = Math.floor(nextSingle / 2);
    return {
      nextSpread,
      nextSinglePage: nextSingle,
      needsLeafFlip: nextSpread !== spreadIndex,
    };
  }
  const nextSpread = spreadIndex + dir;
  if (nextSpread < 0 || nextSpread >= totalSpreads) return null;
  return {
    nextSpread,
    nextSinglePage: nextSpread * 2,
    needsLeafFlip: true,
  };
}

export function resolveSpreadPageToClear(
  pageMode: PageModeId,
  spreadIndex: number,
  singlePageIndex: number,
  lastActivePageIdx: number | null,
  leftHasContent: boolean,
  rightHasContent: boolean,
  leftLastEditedAt = 0,
  rightLastEditedAt = 0
): number {
  if (pageMode === 'single') {
    return singlePageIndex;
  }
  const leftIdx = spreadIndex * 2;
  const rightIdx = spreadIndex * 2 + 1;

  if (leftHasContent && !rightHasContent) {
    return leftIdx;
  }
  if (rightHasContent && !leftHasContent) {
    return rightIdx;
  }

  if (lastActivePageIdx === leftIdx && leftHasContent) {
    return leftIdx;
  }
  if (lastActivePageIdx === rightIdx && rightHasContent) {
    return rightIdx;
  }

  if (leftLastEditedAt > rightLastEditedAt) {
    return leftIdx;
  }
  if (rightLastEditedAt > leftLastEditedAt) {
    return rightIdx;
  }

  if (lastActivePageIdx === leftIdx) return leftIdx;
  if (lastActivePageIdx === rightIdx) return rightIdx;

  return rightIdx;
}

export const resolveClearPageTarget = resolveSpreadPageToClear;

export function computeSinglePageCenterX(
  singlePageIndex: number,
  pageW: number,
  spineGap: number
): number {
  const isLeft = singlePageIndex % 2 === 0;
  const offset = pageW * 0.5 + spineGap * 0.5;
  return isLeft ? -offset : offset;
}

export function isTopBoundBook(bookType: BookTypeId): boolean {
  return bookType === 'sketchbook';
}

export function computeClosedBookCenterX(
  bookType: BookTypeId
): number {
  if (isTopBoundBook(bookType)) return 0;
  const spec = BOOK_SPECS[bookType];
  const spineGap = bookType === 'spiral' ? 0.09 : 0.04;
  const coverW = spec.pageW + spec.coverMarginX;
  const spineOverhang =
    bookType === 'spiral' ? 0.09 :
    bookType === 'leather' ? 0.12 : 0.065;
  const leftEdge = spineGap * 0.5 - spineOverhang;
  const rightEdge = spineGap * 0.5 + coverW;
  return (leftEdge + rightEdge) * 0.5;
}

export function computeClosedBookFraming(
  bookType: BookTypeId,
  fovDeg: number,
  aspect: number,
  bookRootZ = 0.05
): { centerX: number; centerY: number; centerZ: number; dist: number; camPos: Point3; target: Point3 } {
  const spec = BOOK_SPECS[bookType];
  const topBound = isTopBoundBook(bookType);
  const spineGap = bookType === 'spiral' || topBound ? 0.09 : 0.04;
  const coverW = topBound ? spec.pageW + spec.coverMarginX * 2 : spec.pageW + spec.coverMarginX;
  const coverH = topBound ? spec.pageH + spec.coverMarginY : spec.pageH + spec.coverMarginY * 2;
  const centerX = computeClosedBookCenterX(bookType);
  const closedHeight = spec.coverThickness * 2 + spec.totalStackThickness + 0.006;
  const centerY = closedHeight * 0.5 + 0.02;
  const closedMidZ = topBound ? bookRootZ + spineGap * 0.5 + coverH * 0.5 : bookRootZ;
  const centerZ = closedMidZ - coverH * (topBound ? 0.14 : 0.12);

  const tanHalfV = Math.tan(((fovDeg * 0.5) * Math.PI) / 180);
  const safeAspect = Math.max(0.35, aspect);
  const distV = (coverH * (topBound ? 0.84 : 0.78)) / tanHalfV;
  const distH = (coverW * 0.78) / (tanHalfV * safeAspect);
  const dist = Math.max(distV, distH, 3.8);

  const target: Point3 = { x: centerX, y: centerY, z: centerZ };
  const camPos: Point3 = {
    x: centerX,
    y: centerY + dist * 0.88,
    z: centerZ + dist * 0.44,
  };
  return { centerX, centerY, centerZ, dist, camPos, target };
}

export function computeCoverTextureSize(
  bookType: BookTypeId,
  maxDim = 1024
): { w: number; h: number; aspect: number; coverW: number; coverH: number } {
  const spec = BOOK_SPECS[bookType];
  const topBound = isTopBoundBook(bookType);
  const coverW = topBound ? spec.pageW + spec.coverMarginX * 2 : spec.pageW + spec.coverMarginX;
  const coverH = topBound ? spec.pageH + spec.coverMarginY : spec.pageH + spec.coverMarginY * 2;
  const aspect = coverW / coverH;
  const w = aspect >= 1 ? maxDim : Math.round(maxDim * aspect);
  const h = aspect >= 1 ? Math.round(maxDim / aspect) : maxDim;
  return { w, h, aspect, coverW, coverH };
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface PanBounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  zoomFraction: number;
}

/**
 * Computes zoom-scaled horizontal (X, Z) pan boundaries constrained around the book area.
 * At default zoom or zoomed out (currentDist >= baseDist - 0.14), zoomFraction is 0 so the
 * camera target smoothly pulls back to baseTarget.
 */
export function computeBookPanBounds(
  pageMode: PageModeId,
  singlePageIndex: number,
  isOpen: boolean,
  bookType: BookTypeId,
  baseTarget: Point3,
  baseDist: number,
  currentDist: number,
  minDist: number,
  bookRootZ = 0.05,
  keepZoomBounds = false
): PanBounds2D {
  const spec = BOOK_SPECS[bookType];
  const topBound = isTopBoundBook(bookType);
  const spineGap = bookType === 'spiral' || topBound ? 0.09 : 0.04;
  const openHalfW = spec.pageW + spec.coverMarginX + spineGap * 0.5;
  const openHalfH = spec.pageH * 0.5 + spec.coverMarginY;
  const margin = 0.92;

  let fullMinX: number;
  let fullMaxX: number;
  let fullMinZ = bookRootZ - openHalfH - margin;
  let fullMaxZ = bookRootZ + openHalfH + margin;

  if (topBound) {
    const coverW = spec.pageW + spec.coverMarginX * 2;
    const coverH = spec.pageH + spec.coverMarginY;
    fullMinX = -coverW * 0.5 - margin;
    fullMaxX = coverW * 0.5 + margin;
    if (!isOpen) {
      fullMinZ = bookRootZ - 0.18 - margin;
      fullMaxZ = bookRootZ + spineGap * 0.5 + coverH + margin;
    } else if (pageMode === 'single') {
      const isTop = singlePageIndex % 2 === 0;
      const cz = bookRootZ + (isTop ? -(spec.pageH * 0.5 + spineGap * 0.5) : spec.pageH * 0.5 + spineGap * 0.5);
      fullMinZ = cz - spec.pageH * 0.56 - margin;
      fullMaxZ = cz + spec.pageH * 0.56 + margin;
    } else {
      fullMinZ = bookRootZ - (spec.pageH + spec.coverMarginY + spineGap * 0.5) - margin;
      fullMaxZ = bookRootZ + (spec.pageH + spec.coverMarginY + spineGap * 0.5) + margin;
    }
  } else if (!isOpen) {
    const cx = computeClosedBookCenterX(bookType);
    const coverHalfW = (spec.pageW + spec.coverMarginX) * 0.5 + 0.06;
    fullMinX = cx - coverHalfW - margin;
    fullMaxX = cx + coverHalfW + margin;
  } else if (pageMode === 'single') {
    const cx = computeSinglePageCenterX(singlePageIndex, spec.pageW, spineGap);
    fullMinX = cx - spec.pageW * 0.56 - margin;
    fullMaxX = cx + spec.pageW * 0.56 + margin;
  } else {
    fullMinX = -openHalfW - margin;
    fullMaxX = openHalfW + margin;
  }

  const threshold = 0.14;
  const rawFrac =
    currentDist >= baseDist - threshold
      ? 0
      : (baseDist - currentDist) / Math.max(0.5, baseDist - minDist);
  const clampedFrac = Math.max(0, Math.min(1, rawFrac));
  const zoomFraction = keepZoomBounds
    ? 1
    : clampedFrac === 0
      ? 0
      : Math.min(1, Math.pow(clampedFrac, 0.55) * 1.15);

  const rawMinX = baseTarget.x + (fullMinX - baseTarget.x) * zoomFraction;
  const rawMaxX = baseTarget.x + (fullMaxX - baseTarget.x) * zoomFraction;
  const rawMinZ = baseTarget.z + (fullMinZ - baseTarget.z) * zoomFraction;
  const rawMaxZ = baseTarget.z + (fullMaxZ - baseTarget.z) * zoomFraction;

  return {
    minX: Math.min(rawMinX, rawMaxX),
    maxX: Math.max(rawMinX, rawMaxX),
    minZ: Math.min(rawMinZ, rawMaxZ),
    maxZ: Math.max(rawMinZ, rawMaxZ),
    zoomFraction,
  };
}

export function clampCameraPanTarget(
  target: Point3,
  baseTargetY: number,
  bounds: PanBounds2D
): { x: number; y: number; z: number; dx: number; dy: number; dz: number; clamped: boolean } {
  const x = Math.max(bounds.minX, Math.min(bounds.maxX, target.x));
  const y = baseTargetY;
  const z = Math.max(bounds.minZ, Math.min(bounds.maxZ, target.z));
  const dx = x - target.x;
  const dy = y - target.y;
  const dz = z - target.z;
  return {
    x,
    y,
    z,
    dx,
    dy,
    dz,
    clamped: dx !== 0 || dy !== 0 || dz !== 0,
  };
}

/**
 * Pinching out must NOT auto-reset to the original camera view.
 * Only an explicit double-tap (or the Reset button) returns to default framing.
 */
export function shouldAutoReturnToOrigin(
  _wasZoomedIn: boolean,
  _currentDist: number,
  _baseDist: number
): boolean {
  return false;
}

export interface TapSample {
  x: number;
  y: number;
  time: number;
  pointerType?: string;
}

export function isDoubleTapGesture(
  prevTap: TapSample | null,
  currTap: TapSample,
  maxIntervalMs = 320,
  maxDistPx = 28
): boolean {
  if (!prevTap) return false;
  const dt = currTap.time - prevTap.time;
  if (dt < 0 || dt > maxIntervalMs) return false;
  const dist = Math.hypot(currTap.x - prevTap.x, currTap.y - prevTap.y);
  return dist <= maxDistPx;
}

export function computeDoubleTapZoomTarget(
  hitPoint: Point3,
  camPos: Point3,
  camTarget: Point3,
  baseDist: number,
  minDist: number,
  bounds: PanBounds2D
): { pos: Point3; target: Point3; dist: number } {
  const dx = camPos.x - camTarget.x;
  const dy = camPos.y - camTarget.y;
  const dz = camPos.z - camTarget.z;
  const len = Math.max(1e-4, Math.hypot(dx, dy, dz));
  const nx = dx / len;
  const ny = dy / len;
  const nz = dz / len;

  const zoomDist = Math.max(minDist + 0.25, Math.min(baseDist * 0.5, baseDist - 1.8));
  const tx = Math.max(bounds.minX, Math.min(bounds.maxX, hitPoint.x));
  const ty = camTarget.y;
  const tz = Math.max(bounds.minZ, Math.min(bounds.maxZ, hitPoint.z));

  return {
    target: { x: tx, y: ty, z: tz },
    pos: {
      x: tx + nx * zoomDist,
      y: ty + ny * zoomDist,
      z: tz + nz * zoomDist,
    },
    dist: zoomDist,
  };
}

export interface TwoFingerSample {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface TwoFingerGestureDelta {
  prevMidX: number;
  prevMidY: number;
  currMidX: number;
  currMidY: number;
  prevDist: number;
  currDist: number;
  zoomScale: number;
  currAngleRad: number;
  deltaAngleRad: number;
  rotateUnlocked: boolean;
  rotateActive: boolean;
}

export function wrapAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function computeTwoFingerMapGestureDelta(
  prev: TwoFingerSample,
  curr: TwoFingerSample,
  startAngleRad: number,
  prevAngleRad: number,
  rotateUnlocked: boolean,
  rotateThresholdRad = 0.18,
  rotateGain = 0.85
): TwoFingerGestureDelta {
  const prevMidX = (prev.x0 + prev.x1) * 0.5;
  const prevMidY = (prev.y0 + prev.y1) * 0.5;
  const currMidX = (curr.x0 + curr.x1) * 0.5;
  const currMidY = (curr.y0 + curr.y1) * 0.5;

  const prevDx = prev.x1 - prev.x0;
  const prevDy = prev.y1 - prev.y0;
  const currDx = curr.x1 - curr.x0;
  const currDy = curr.y1 - curr.y0;

  const prevDist = Math.max(8, Math.hypot(prevDx, prevDy));
  const currDist = Math.max(8, Math.hypot(currDx, currDy));
  const zoomScale = prevDist / currDist;

  const currAngleRad = Math.atan2(currDy, currDx);
  const totalTwist = Math.abs(wrapAngleRad(currAngleRad - startAngleRad));
  const unlocked = rotateUnlocked || totalTwist >= rotateThresholdRad;
  const deltaAngleRad = unlocked ? wrapAngleRad(currAngleRad - prevAngleRad) * rotateGain : 0;

  return {
    prevMidX,
    prevMidY,
    currMidX,
    currMidY,
    prevDist,
    currDist,
    zoomScale,
    currAngleRad,
    deltaAngleRad,
    rotateUnlocked: unlocked,
    rotateActive: unlocked && Math.abs(deltaAngleRad) > 1e-5,
  };
}

export function applyAnchorScaleXZ(
  pos: Point3,
  target: Point3,
  anchor: Point3,
  ratio: number,
  planeY: number
): { pos: Point3; target: Point3 } {
  return {
    pos: {
      x: anchor.x + (pos.x - anchor.x) * ratio,
      y: planeY + (pos.y - planeY) * ratio,
      z: anchor.z + (pos.z - anchor.z) * ratio,
    },
    target: {
      x: anchor.x + (target.x - anchor.x) * ratio,
      y: planeY,
      z: anchor.z + (target.z - anchor.z) * ratio,
    },
  };
}

export function applyAnchorRotateY(
  pos: Point3,
  target: Point3,
  anchor: Point3,
  angleRad: number
): { pos: Point3; target: Point3 } {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const pdx = pos.x - anchor.x;
  const pdz = pos.z - anchor.z;
  const tdx = target.x - anchor.x;
  const tdz = target.z - anchor.z;
  return {
    pos: {
      x: anchor.x + pdx * c - pdz * s,
      y: pos.y,
      z: anchor.z + pdx * s + pdz * c,
    },
    target: {
      x: anchor.x + tdx * c - tdz * s,
      y: target.y,
      z: anchor.z + tdx * s + tdz * c,
    },
  };
}

export function applyTwoFingerTiltOrbit(
  pos: Point3,
  target: Point3,
  deltaPolarRad: number,
  minPolarRad: number,
  maxPolarRad: number
): Point3 {
  const ox = pos.x - target.x;
  const oy = pos.y - target.y;
  const oz = pos.z - target.z;
  const radius = Math.hypot(ox, oy, oz);
  if (radius < 1e-5) return { ...pos };
  const currPolar = Math.acos(Math.max(-1, Math.min(1, oy / radius)));
  const nextPolar = Math.max(minPolarRad, Math.min(maxPolarRad, currPolar + deltaPolarRad));
  const horiz = Math.hypot(ox, oz);
  const sinNext = Math.sin(nextPolar);
  const cosNext = Math.cos(nextPolar);
  if (horiz < 1e-5) {
    return {
      x: target.x,
      y: target.y + radius * cosNext,
      z: target.z + radius * sinNext,
    };
  }
  const scaleXZ = (radius * sinNext) / horiz;
  return {
    x: target.x + ox * scaleXZ,
    y: target.y + radius * cosNext,
    z: target.z + oz * scaleXZ,
  };
}

export type TwoFingerMoveMode = 'pending' | 'pan' | 'tilt';

export function classifyTwoFingerMoveMode(
  currentMode: TwoFingerMoveMode,
  startDxSpan: number,
  startDySpan: number,
  startDist: number,
  currDist: number,
  totalMidDx: number,
  totalMidDy: number,
  totalTwistRad: number
): TwoFingerMoveMode {
  if (currentMode !== 'pending') return currentMode;
  const moveDist = Math.hypot(totalMidDx, totalMidDy);
  const distChange = Math.abs(currDist - startDist);
  if (moveDist < 8 && distChange < 10 && totalTwistRad < 0.09) {
    return 'pending';
  }
  const sideBySide = Math.abs(startDxSpan) >= Math.abs(startDySpan) * 1.05;
  const straightVertical = Math.abs(totalMidDy) > Math.abs(totalMidDx) * 1.45 && Math.abs(totalMidDy) >= 8;
  const lowPinchAndTwist = distChange < 24 && totalTwistRad < 0.22;
  if (sideBySide && straightVertical && lowPinchAndTwist) {
    return 'tilt';
  }
  return 'pan';
}

export function clampGroundPanStep(
  shiftX: number,
  shiftZ: number,
  cameraDist: number
): { shiftX: number; shiftZ: number } {
  const maxStep = Math.max(0.25, cameraDist * 0.45);
  const mag = Math.hypot(shiftX, shiftZ);
  if (mag <= maxStep) return { shiftX, shiftZ };
  const s = maxStep / mag;
  return { shiftX: shiftX * s, shiftZ: shiftZ * s };
}

export function shouldAllowCameraGestures(cameraZoomedIn: boolean): boolean {
  return cameraZoomedIn === true;
}

export function getCameraGesturePermissions(cameraZoomedIn: boolean): {
  allowPan: boolean;
  allowZoom: boolean;
  allowRotate: boolean;
} {
  const full = cameraZoomedIn === true;
  return {
    allowPan: full,
    allowZoom: full,
    allowRotate: true,
  };
}

export function shouldShowPencilForPointer(
  hasMoved: boolean,
  isTransitioning: boolean,
  isSuppressed: boolean
): boolean {
  return hasMoved && !isTransitioning && !isSuppressed;
}

export function evaluateTouchPinchGuard(
  activeTouchCount: number,
  strokeElapsedMs: number
): { blockNewStroke: boolean; abortActiveStroke: boolean; revertInitialMark: boolean } {
  const multi = activeTouchCount >= 2;
  return {
    blockNewStroke: multi,
    abortActiveStroke: multi,
    revertInitialMark: multi && strokeElapsedMs <= 420,
  };
}

export function computeSoutheastPencilDir(
  camPos: Point3,
  camTarget: Point3,
  tiltFromVerticalRad = 0.78
): Point3 {
  let fx = camTarget.x - camPos.x;
  let fz = camTarget.z - camPos.z;
  const fLen = Math.hypot(fx, fz);
  if (fLen < 1e-4) {
    fx = 0;
    fz = -1;
  } else {
    fx /= fLen;
    fz /= fLen;
  }
  // Upper end points to (+X, +Y, -Z) in default view: equal screen-right (+X) & away (-Z), upright (+Y)
  const rightX = -fz;
  const rightZ = fx;
  const rawX = rightX + fx;
  const rawZ = rightZ + fz;
  const rawLen = Math.hypot(rawX, rawZ) || 1;
  const dirX = rawX / rawLen;
  const dirZ = rawZ / rawLen;
  const s = Math.sin(tiltFromVerticalRad);
  const c = Math.cos(tiltFromVerticalRad);
  return { x: dirX * s, y: c, z: dirZ * s };
}

export const PENCIL_WRITING_EULER_DEG = { x: 30, y: 25, z: -15 } as const;

export function computePencilWritingEulerRad(swayDeg = 0): { x: number; y: number; z: number } {
  const toRad = Math.PI / 180;
  return {
    x: (PENCIL_WRITING_EULER_DEG.x + swayDeg) * toRad,
    y: PENCIL_WRITING_EULER_DEG.y * toRad,
    z: PENCIL_WRITING_EULER_DEG.z * toRad,
  };
}

export function computePerspectiveLockedToolDir(
  baseDir: Point3,
  tipPos: Point3,
  camPos: Point3,
  camTarget: Point3,
  camUp: Point3 = { x: 0, y: 1, z: 0 }
): Point3 {
  let fx = camTarget.x - camPos.x;
  let fy = camTarget.y - camPos.y;
  let fz = camTarget.z - camPos.z;
  const fLen = Math.hypot(fx, fy, fz) || 1;
  fx /= fLen;
  fy /= fLen;
  fz /= fLen;

  // r = normalize(f x camUp)
  let rx = fy * camUp.z - fz * camUp.y;
  let ry = fz * camUp.x - fx * camUp.z;
  let rz = fx * camUp.y - fy * camUp.x;
  let rLen = Math.hypot(rx, ry, rz);
  if (rLen < 1e-5) {
    rx = 1;
    ry = 0;
    rz = 0;
    rLen = 1;
  }
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  // u = r x f
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const rayX = tipPos.x - camPos.x;
  const rayY = tipPos.y - camPos.y;
  const rayZ = tipPos.z - camPos.z;
  const depth = rayX * fx + rayY * fy + rayZ * fz;
  if (depth <= 1e-4) {
    return { ...baseDir };
  }

  const vr = baseDir.x * rx + baseDir.y * ry + baseDir.z * rz;
  const vu = baseDir.x * ux + baseDir.y * uy + baseDir.z * uz;
  const vf = baseDir.x * fx + baseDir.y * fy + baseDir.z * fz;

  // Lock horizontal perspective skew only (px/depth); leave vertical component (vu) unlocked
  const px = rayX * rx + rayY * ry + rayZ * rz;
  const vrLocked = vr + vf * (px / depth);
  const vx = vrLocked * rx + vu * ux + vf * fx;
  const vy = vrLocked * ry + vu * uy + vf * fy;
  const vz = vrLocked * rz + vu * uz + vf * fz;
  const vLen = Math.hypot(vx, vy, vz) || 1;
  return { x: vx / vLen, y: vy / vLen, z: vz / vLen };
}

export function createDefaultBookLibraryMeta(): Record<BookTypeId, BookNotebookMeta> {
  return {
    spiral: { spreadIndex: 0, singlePageIndex: 0, paperType: 'grid', paperTone: 'white', strokesByPage: {} },
    leather: { spreadIndex: 0, singlePageIndex: 0, paperType: 'lined', paperTone: 'cream', strokesByPage: {} },
    sketchbook: { spreadIndex: 0, singlePageIndex: 0, paperType: 'blank', paperTone: 'white', strokesByPage: {} },
    pocket: { spreadIndex: 0, singlePageIndex: 0, paperType: 'dot', paperTone: 'cream', strokesByPage: {} },
  };
}

export function computeJoinedCasementAngles(
  openFactor: number,
  maxSwingRad = Math.PI * 0.75
): { leftRotY: number; rightRotY: number } {
  const clamped = Math.max(0, Math.min(1, openFactor));
  // Smooth ease-in-out curve for natural sash swing up to 135 degrees outward
  const eased = clamped * clamped * (3 - 2 * clamped);
  const angle = eased * maxSwingRad;
  // Left sash hinged on left swings outward (-Z) with +Y rotation; right sash hinged on right swings outward (-Z) with -Y rotation
  return {
    leftRotY: angle,
    rightRotY: angle === 0 ? 0 : -angle,
  };
}

export type TimeOfDayMode = 'day' | 'night';

export interface TimeOfDayLightingConfig {
  mode: TimeOfDayMode;
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyHex: number;
  keyIntensity: number;
  rimHex: number;
  rimIntensity: number;
  lampPoolHex: number;
  lampPoolIntensity: number;
  lampPoolDistance: number;
  lampPoolDecay: number;
  bulbEmissiveIntensity: number;
  grassTintHex: number;
  moonVisible: boolean;
  cleanNightPaper: boolean;
  exposure: number;
}

export function getTimeOfDayLightingConfig(mode: TimeOfDayMode): TimeOfDayLightingConfig {
  if (mode === 'night') {
    return {
      mode: 'night',
      bgHex: 0x0b1220,
      fogHex: 0x0b1220,
      fogDensity: 0.005,
      hemiSkyHex: 0x738bb8,
      hemiGroundHex: 0x262220,
      hemiIntensity: 0.46,
      keyHex: 0xe6eeff,
      keyIntensity: 0.88,
      rimHex: 0x7c93bf,
      rimIntensity: 0.34,
      lampPoolHex: 0xfff3de,
      lampPoolIntensity: 1.65,
      lampPoolDistance: 16,
      lampPoolDecay: 0.6,
      bulbEmissiveIntensity: 2.6,
      grassTintHex: 0x3a4d3f,
      moonVisible: true,
      cleanNightPaper: true,
      exposure: 1.04,
    };
  }
  return {
    mode: 'day',
    bgHex: 0xcfe4f5,
    fogHex: 0xd7e9f5,
    fogDensity: 0.004,
    hemiSkyHex: 0xdbeafe,
    hemiGroundHex: 0x3f281a,
    hemiIntensity: 0.62,
    keyHex: 0xfff0d4,
    keyIntensity: 2.15,
    rimHex: 0xffd2a4,
    rimIntensity: 0.45,
    lampPoolHex: 0xffdfb0,
    lampPoolIntensity: 1.35,
    lampPoolDistance: 6.5,
    lampPoolDecay: 1.5,
    bulbEmissiveIntensity: 1.6,
    grassTintHex: 0xffffff,
    moonVisible: false,
    cleanNightPaper: false,
    exposure: 1.08,
  };
}

export interface DeskLampFlashlightConfig {
  spotColorHex: number;
  spotIntensity: number;
  spotDistance: number;
  spotAngleRad: number;
  spotPenumbra: number;
  spotDecay: number;
  divergenceRad: number;
  coreIntensity: number;
  coreAngleRad: number;
  corePenumbra: number;
  poolIntensity: number;
  poolDistance: number;
  poolDecay: number;
  deskPoolOpacity: number;
  beamConeOpacity: number;
  innerConeOpacity: number;
  bulbEmissiveIntensity: number;
  reflectorEmissiveIntensity: number;
}

export function computeDivergingFlashlightConeAngle(
  mouthRadius: number,
  mouthToSurfaceDist: number,
  bulbOffsetBehindMouth: number,
  divergenceRad: number
): { surfaceBeamRadius: number; spotAngleRad: number } {
  const safeMouthR = Math.max(0.05, mouthRadius);
  const safeDist = Math.max(0.05, mouthToSurfaceDist);
  const safeBulbOffset = Math.max(0.01, bulbOffsetBehindMouth);
  const clampedDiv = Math.max(0.02, Math.min(0.45, divergenceRad));
  const surfaceBeamRadius = safeMouthR + safeDist * Math.tan(clampedDiv);
  const spotAngleRad = Math.atan2(surfaceBeamRadius, safeDist + safeBulbOffset);
  return { surfaceBeamRadius, spotAngleRad };
}

export function getDeskLampFlashlightConfig(mode: TimeOfDayMode): DeskLampFlashlightConfig {
  const divergenceRad = (8.5 * Math.PI) / 180;
  const { spotAngleRad } = computeDivergingFlashlightConeAngle(0.6437, 3.3, 0.291, divergenceRad);
  if (mode === 'night') {
    return {
      spotColorHex: 0xfff3d8,
      spotIntensity: 14.8,
      spotDistance: 10.15,
      spotAngleRad,
      spotPenumbra: 0.03,
      spotDecay: 0.45,
      divergenceRad,
      coreIntensity: 4.4,
      coreAngleRad: spotAngleRad * 0.56,
      corePenumbra: 0.5,
      poolIntensity: 0.34,
      poolDistance: 2.0,
      poolDecay: 2.0,
      deskPoolOpacity: 0.37,
      beamConeOpacity: 0.068,
      innerConeOpacity: 0.16,
      bulbEmissiveIntensity: 2.5,
      reflectorEmissiveIntensity: 0.7,
    };
  }
  return {
    spotColorHex: 0xfff5de,
    spotIntensity: 12.2,
    spotDistance: 10.15,
    spotAngleRad,
    spotPenumbra: 0.03,
    spotDecay: 0.45,
    divergenceRad,
    coreIntensity: 3.4,
    coreAngleRad: spotAngleRad * 0.56,
    corePenumbra: 0.5,
    poolIntensity: 0.22,
    poolDistance: 2.0,
    poolDecay: 2.0,
    deskPoolOpacity: 0.32,
    beamConeOpacity: 0.018,
    innerConeOpacity: 0.075,
    bulbEmissiveIntensity: 2.1,
    reflectorEmissiveIntensity: 0.52,
  };
}

export interface SpotLightConicSection {
  centerX: number;
  centerZ: number;
  radiusMinor: number;
  radiusMajor: number;
  azimuthRad: number;
  eccentricity: number;
  tiltFromVerticalRad: number;
  clampedHalfAngleRad: number;
  axisDir: Point3;
  axisHitPoint: Point3;
  nearHitPoint: Point3;
  farHitPoint: Point3;
}

/**
 * Exact 3D Vector Algebra & Conic Quadric Intersection between a circular SpotLight cone
 * (v · d_hat)^2 = cos^2(alpha) * (v · v) and a horizontal plane y = planeY.
 */
export function computeSpotLightConicSection(
  apexPos: Point3,
  beamDir: Point3,
  halfAngleRad: number,
  planeY: number
): SpotLightConicSection {
  const dLen = Math.max(1e-6, Math.hypot(beamDir.x, beamDir.y, beamDir.z));
  let dx = beamDir.x / dLen;
  let dy = beamDir.y / dLen;
  let dz = beamDir.z / dLen;
  if (dy > -1e-4) {
    dy = -1e-4;
    const nLen = Math.hypot(dx, dy, dz);
    dx /= nLen;
    dy /= nLen;
    dz /= nLen;
  }

  const cosTilt = Math.max(1e-4, Math.min(1, -dy));
  const sinTilt = Math.hypot(dx, dz);
  const tiltRad = Math.atan2(sinTilt, cosTilt);
  const clampedAngle = Math.max(0.03, Math.min(Math.PI * 0.45 - tiltRad, halfAngleRad));
  const cosCone = Math.cos(clampedAngle);
  const sinCone = Math.sin(clampedAngle);
  const denom = Math.max(1e-5, cosCone * cosCone - sinTilt * sinTilt);

  const height = Math.max(0.25, apexPos.y - planeY);
  const ux = sinTilt > 1e-6 ? dx / sinTilt : 1;
  const uz = sinTilt > 1e-6 ? dz / sinTilt : 0;
  const azimuthRad = sinTilt > 1e-6 ? Math.atan2(dz, dx) : 0;

  const sCenter = (height * sinTilt * cosTilt) / denom;
  const radiusMajor = (height * sinCone * cosCone) / denom;
  const radiusMinor = (height * sinCone) / Math.sqrt(denom);
  const eccentricity = Math.sqrt(Math.max(0, 1 - (radiusMinor * radiusMinor) / (radiusMajor * radiusMajor)));

  const centerX = apexPos.x + ux * sCenter;
  const centerZ = apexPos.z + uz * sCenter;
  const tAxis = height / cosTilt;

  return {
    centerX,
    centerZ,
    radiusMinor,
    radiusMajor,
    azimuthRad,
    eccentricity,
    tiltFromVerticalRad: tiltRad,
    clampedHalfAngleRad: clampedAngle,
    axisDir: { x: dx, y: dy, z: dz },
    axisHitPoint: {
      x: apexPos.x + dx * tAxis,
      y: planeY,
      z: apexPos.z + dz * tAxis,
    },
    nearHitPoint: {
      x: centerX - ux * radiusMajor,
      y: planeY,
      z: centerZ - uz * radiusMajor,
    },
    farHitPoint: {
      x: centerX + ux * radiusMajor,
      y: planeY,
      z: centerZ + uz * radiusMajor,
    },
  };
}

export function evaluateSpotConeVectorContainsPoint(
  apexPos: Point3,
  beamDir: Point3,
  halfAngleRad: number,
  point: Point3,
  tolerance = 1e-5
): { cosAngle: number; cosLimit: number; insideOrOn: boolean } {
  const vx = point.x - apexPos.x;
  const vy = point.y - apexPos.y;
  const vz = point.z - apexPos.z;
  const vLen = Math.hypot(vx, vy, vz);
  const dLen = Math.hypot(beamDir.x, beamDir.y, beamDir.z) || 1;
  const cosLimit = Math.cos(halfAngleRad);
  if (vLen < 1e-8) {
    return { cosAngle: 1, cosLimit, insideOrOn: true };
  }
  const cosAngle = (vx * beamDir.x + vy * beamDir.y + vz * beamDir.z) / (vLen * dLen);
  return { cosAngle, cosLimit, insideOrOn: cosAngle >= cosLimit - tolerance };
}

export function computeSpotDeskProjection(
  lampPos: Point3,
  targetPos: Point3,
  deskY: number,
  spotAngleRad: number
): { centerX: number; centerZ: number; radiusMinor: number; radiusMajor: number; azimuthRad: number } {
  const bx = targetPos.x - lampPos.x;
  const by = Math.min(-1e-4, targetPos.y - lampPos.y);
  const bz = targetPos.z - lampPos.z;
  const conic = computeSpotLightConicSection(lampPos, { x: bx, y: by, z: bz }, spotAngleRad, deskY);
  return {
    centerX: conic.centerX,
    centerZ: conic.centerZ,
    radiusMinor: conic.radiusMinor,
    radiusMajor: conic.radiusMajor,
    azimuthRad: conic.azimuthRad,
  };
}

export function computeCorotFlashlightProjection(
  mouthCenter: Point3,
  mouthAxisDir: Point3,
  mouthRadius: number,
  deskY: number,
  divergenceRad: number,
  bulbPos?: Point3
): {
  centerX: number;
  centerZ: number;
  radiusMinor: number;
  radiusMajor: number;
  azimuthRad: number;
  coneApex: Point3;
  bulbTarget: Point3;
  bulbSpotAngleRad: number;
} {
  const safeMouthR = Math.max(0.05, mouthRadius);
  const clampedDiv = Math.max(0.04, Math.min(0.4, divergenceRad));
  const axisLen = Math.max(1e-6, Math.hypot(mouthAxisDir.x, mouthAxisDir.y, mouthAxisDir.z));
  const ax = mouthAxisDir.x / axisLen;
  const ay = mouthAxisDir.y / axisLen;
  const az = mouthAxisDir.z / axisLen;

  // Virtual cone vertex behind the corot mouth so cross-section at mouthCenter equals exact mouthRadius
  const apexBackDist = safeMouthR / Math.tan(clampedDiv);
  const coneApex: Point3 = {
    x: mouthCenter.x - ax * apexBackDist,
    y: mouthCenter.y - ay * apexBackDist,
    z: mouthCenter.z - az * apexBackDist,
  };

  const proj = computeSpotDeskProjection(coneApex, mouthCenter, deskY, clampedDiv);

  // Solve internal bulb SpotLight aim & angle so its desk footprint matches the exact virtual-apex oval
  const src = bulbPos ?? mouthCenter;
  const hBulb = Math.max(0.25, src.y - deskY);
  const bdx = proj.centerX - src.x;
  const bdz = proj.centerZ - src.z;
  const bHoriz = Math.hypot(bdx, bdz);
  const bux = bHoriz > 1e-6 ? bdx / bHoriz : Math.cos(proj.azimuthRad);
  const buz = bHoriz > 1e-6 ? bdz / bHoriz : Math.sin(proj.azimuthRad);

  const tNear = Math.atan2(bHoriz - proj.radiusMajor, hBulb);
  const tFar = Math.atan2(bHoriz + proj.radiusMajor, hBulb);
  const tBulb = 0.5 * (tNear + tFar);
  const bulbSpotAngleRad = Math.max(0.05, 0.5 * (tFar - tNear));
  const sAxis = hBulb * Math.tan(tBulb);

  const bulbTarget: Point3 = {
    x: src.x + bux * sAxis,
    y: deskY,
    z: src.z + buz * sAxis,
  };

  return {
    ...proj,
    coneApex,
    bulbTarget,
    bulbSpotAngleRad,
  };
}

export function computeCorotBeamConeGeometryData(
  mouthCenter: Point3,
  mouthAxisDir: Point3,
  mouthRadius: number,
  coneApex: Point3,
  deskY: number,
  radialSegments = 64
): {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  indices: Uint16Array;
} {
  const segs = Math.max(12, Math.floor(radialSegments));
  const aLen = Math.max(1e-6, Math.hypot(mouthAxisDir.x, mouthAxisDir.y, mouthAxisDir.z));
  const ax = mouthAxisDir.x / aLen;
  const ay = mouthAxisDir.y / aLen;
  const az = mouthAxisDir.z / aLen;

  // Build orthonormal tangent frame (u, v) on the circular corot mouth plane
  const refX = Math.abs(az) < 0.9 ? 0 : 1;
  const refY = 0;
  const refZ = Math.abs(az) < 0.9 ? 1 : 0;
  let ux = ay * refZ - az * refY;
  let uy = az * refX - ax * refZ;
  let uz = ax * refY - ay * refX;
  const uLen = Math.max(1e-6, Math.hypot(ux, uy, uz));
  ux /= uLen;
  uy /= uLen;
  uz /= uLen;

  const vx = ay * uz - az * uy;
  const vy = az * ux - ax * uz;
  const vz = ax * uy - ay * ux;

  const ringCols = segs + 1;
  const vertCount = ringCols * 2;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = new Uint16Array(segs * 6);

  for (let i = 0; i <= segs; i++) {
    const frac = i / segs;
    const theta = frac * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const radDirX = c * ux + s * vx;
    const radDirY = c * uy + s * vy;
    const radDirZ = c * uz + s * vz;

    const topX = mouthCenter.x + mouthRadius * radDirX;
    const topY = mouthCenter.y + mouthRadius * radDirY;
    const topZ = mouthCenter.z + mouthRadius * radDirZ;

    const rdx = topX - coneApex.x;
    const rdy = Math.min(-1e-4, topY - coneApex.y);
    const rdz = topZ - coneApex.z;
    const tHit = (deskY - coneApex.y) / rdy;

    const botX = coneApex.x + rdx * tHit;
    const botY = deskY;
    const botZ = coneApex.z + rdz * tHit;

    // Outward normal: cross(ringTangent, rayDir)
    const tangX = -s * ux + c * vx;
    const tangY = -s * uy + c * vy;
    const tangZ = -s * uz + c * vz;
    let nx = tangY * rdz - tangZ * rdy;
    let ny = tangZ * rdx - tangX * rdz;
    let nz = tangX * rdy - tangY * rdx;
    const nLen = Math.max(1e-6, Math.hypot(nx, ny, nz));
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
    if (nx * radDirX + ny * radDirY + nz * radDirZ < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }

    const topIdx = i;
    const botIdx = ringCols + i;
    positions[topIdx * 3] = topX;
    positions[topIdx * 3 + 1] = topY;
    positions[topIdx * 3 + 2] = topZ;
    normals[topIdx * 3] = nx;
    normals[topIdx * 3 + 1] = ny;
    normals[topIdx * 3 + 2] = nz;
    uvs[topIdx * 2] = frac;
    uvs[topIdx * 2 + 1] = 0.0;

    positions[botIdx * 3] = botX;
    positions[botIdx * 3 + 1] = botY;
    positions[botIdx * 3 + 2] = botZ;
    normals[botIdx * 3] = nx;
    normals[botIdx * 3 + 1] = ny;
    normals[botIdx * 3 + 2] = nz;
    uvs[botIdx * 2] = frac;
    uvs[botIdx * 2 + 1] = 1.0;

    if (i < segs) {
      const a = topIdx;
      const b = botIdx;
      const cIdx = botIdx + 1;
      const d = topIdx + 1;
      const base = i * 6;
      indices[base] = a;
      indices[base + 1] = b;
      indices[base + 2] = d;
      indices[base + 3] = b;
      indices[base + 4] = cIdx;
      indices[base + 5] = d;
    }
  }

  return { positions, normals, uvs, indices };
}

export type AmbientSoundId = 'off' | 'nature' | 'stream' | 'rain' | 'breeze';

export interface AmbientSoundPreset {
  id: Exclude<AmbientSoundId, 'off'>;
  label: string;
  icon: string;
}

export const AMBIENT_SOUND_PRESETS: AmbientSoundPreset[] = [
  { id: 'nature', label: 'Alam & Angin', icon: 'forest' },
  { id: 'stream', label: 'Air Mengalir', icon: 'water' },
  { id: 'rain', label: 'Hujan Lembut', icon: 'rainy' },
  { id: 'breeze', label: 'Angin & Daun', icon: 'air' },
];

export interface AmbientNatureLevels {
  active: boolean;
  soundId: AmbientSoundId;
  windGain: number;
  windCutoffHz: number;
  filterType: 'lowpass' | 'bandpass';
  filterQ: number;
  subGain: number;
  subCutoffHz: number;
  lfoRateHz: number;
  lfoDepthHz: number;
  birdGain: number;
  cricketGain: number;
  dropletGain: number;
}

export function computeAmbientNatureLevels(
  soundOrEnabled: AmbientSoundId | boolean,
  windowOpen: boolean,
  mode: TimeOfDayMode,
  muted: boolean
): AmbientNatureLevels {
  const soundId: AmbientSoundId =
    typeof soundOrEnabled === 'boolean' ? (soundOrEnabled ? 'nature' : 'off') : soundOrEnabled;

  if (soundId === 'off' || muted) {
    return {
      active: false,
      soundId: 'off',
      windGain: 0,
      windCutoffHz: 320,
      filterType: 'lowpass',
      filterQ: 0.7,
      subGain: 0,
      subCutoffHz: 180,
      lfoRateHz: 0.12,
      lfoDepthHz: 0,
      birdGain: 0,
      cricketGain: 0,
      dropletGain: 0,
    };
  }

  const openBoost = windowOpen ? 1.0 : 0.48;

  if (soundId === 'stream') {
    return {
      active: true,
      soundId,
      windGain: windowOpen ? 0.24 : 0.13,
      windCutoffHz: windowOpen ? 980 : 540,
      filterType: 'bandpass',
      filterQ: 1.05,
      subGain: windowOpen ? 0.18 : 0.1,
      subCutoffHz: windowOpen ? 360 : 240,
      lfoRateHz: 0.22,
      lfoDepthHz: windowOpen ? 190 : 90,
      birdGain: mode === 'day' ? 0.045 * openBoost : 0,
      cricketGain: 0,
      dropletGain: 0.075 * openBoost,
    };
  }

  if (soundId === 'rain') {
    return {
      active: true,
      soundId,
      windGain: windowOpen ? 0.28 : 0.15,
      windCutoffHz: windowOpen ? 1650 : 620,
      filterType: 'lowpass',
      filterQ: 0.65,
      subGain: windowOpen ? 0.2 : 0.12,
      subCutoffHz: windowOpen ? 290 : 190,
      lfoRateHz: 0.11,
      lfoDepthHz: windowOpen ? 140 : 65,
      birdGain: 0,
      cricketGain: 0,
      dropletGain: 0.055 * openBoost,
    };
  }

  if (soundId === 'breeze') {
    return {
      active: true,
      soundId,
      windGain: windowOpen ? 0.23 : 0.11,
      windCutoffHz: windowOpen ? 760 : 350,
      filterType: 'lowpass',
      filterQ: 1.25,
      subGain: windowOpen ? 0.14 : 0.08,
      subCutoffHz: 220,
      lfoRateHz: 0.09,
      lfoDepthHz: windowOpen ? 210 : 95,
      birdGain: mode === 'day' ? 0.03 * openBoost : 0,
      cricketGain: mode === 'night' ? 0.026 * openBoost : 0,
      dropletGain: 0,
    };
  }

  // 'nature' default: gentle breeze + birds (day) or crickets (night)
  return {
    active: true,
    soundId: 'nature',
    windGain: windowOpen ? 0.2 : 0.095,
    windCutoffHz: windowOpen ? 820 : 370,
    filterType: 'lowpass',
    filterQ: 0.72,
    subGain: windowOpen ? 0.12 : 0.06,
    subCutoffHz: 210,
    lfoRateHz: 0.12,
    lfoDepthHz: windowOpen ? 130 : 60,
    birdGain: mode === 'day' ? 0.075 * openBoost : 0,
    cricketGain: mode === 'night' ? 0.042 * openBoost : 0,
    dropletGain: 0,
  };
}
export interface AmbientYoutubeTrack {
  videoId: string;
  title: string;
  author: string;
  license: string;
  url: string;
}

export const AMBIENT_YOUTUBE_CC_TRACK: AmbientYoutubeTrack = {
  videoId: 'Aj6gZzpSC6M',
  title: 'Escape to the Forest: 3 Hours of Gentle Stream & Birds! (No Talking)',
  author: 'Mystical Earthlings',
  license: 'Creative Commons Attribution (reuse allowed)',
  url: 'https://www.youtube.com/watch?v=Aj6gZzpSC6M',
};

export function computeAmbientYoutubeVolume(
  enabled: boolean,
  windowOpen: boolean,
  muted: boolean
): number {
  if (!enabled || muted) return 0;
  return windowOpen ? 85 : 38;
}

export interface DeskLampFKParams {
  baseOrigin: Point3;
  lampScale: number;
  turretHeight: number;
  yawRad: number;
  lowerArmLength: number;
  shoulderPitchRad: number;
  upperArmLength: number;
  elbowPitchRad: number;
  wristPitchRad: number;
  wristToMouthOffset: number;
  mouthToBulbOffset: number;
  mouthRadiusLocal: number;
}

export const DEFAULT_DESK_LAMP_FK: DeskLampFKParams = {
  baseOrigin: { x: -3.85, y: 0.016, z: -1.12 },
  lampScale: (0.38 * (BOOK_SPECS.leather.pageH / 0.297)) / 1.85,
  turretHeight: 0.255,
  yawRad: Math.atan2(0.51, 0.86),
  lowerArmLength: 0.86653,
  shoulderPitchRad: (23.445 * Math.PI) / 180,
  upperArmLength: 1.55888,
  elbowPitchRad: (-70.099 * Math.PI) / 180,
  wristPitchRad: (75.654 * Math.PI) / 180,
  wristToMouthOffset: 0.42,
  mouthToBulbOffset: 0.165,
  mouthRadiusLocal: 0.365,
};

export interface DeskLampFKResult {
  params: DeskLampFKParams;
  dirXZ: Point3;
  sideAxis: Point3;
  local: {
    basePivot: Point3;
    elbowPivot: Point3;
    wristPivot: Point3;
    mouthCenter: Point3;
    bulbCenter: Point3;
    lowerArmUp: Point3;
    upperArmUp: Point3;
    headAxisUp: Point3;
    beamDir: Point3;
  };
  world: {
    basePivot: Point3;
    elbowPivot: Point3;
    wristPivot: Point3;
    mouthCenter: Point3;
    bulbCenter: Point3;
    headAxisUp: Point3;
    beamDir: Point3;
    mouthRadius: number;
  };
}

/**
 * Computes exact 3D Forward Kinematics (FK) joint chain for the articulated architect desk lamp:
 * T(baseOrigin) * S(lampScale) * Ry(-yaw) * T(0, turretHeight, 0)
 * * Rz(shoulderPitch) * T(0, L1, 0) * Rz(elbowPitch) * T(0, L2, 0)
 * * Rz(wristPitch) * T(0, -wristToMouthOffset, 0).
 */
export function computeDeskLampForwardKinematics(
  overrides: Partial<DeskLampFKParams> = {}
): DeskLampFKResult {
  const params: DeskLampFKParams = {
    ...DEFAULT_DESK_LAMP_FK,
    ...overrides,
    baseOrigin: overrides.baseOrigin ?? DEFAULT_DESK_LAMP_FK.baseOrigin,
  };

  const dirXZ: Point3 = { x: Math.cos(params.yawRad), y: 0, z: Math.sin(params.yawRad) };
  const sideAxis: Point3 = { x: -dirXZ.z, y: 0, z: dirXZ.x };

  const rotatePitchInArmPlane = (angleRad: number): Point3 => {
    const s = Math.sin(angleRad);
    const c = Math.cos(angleRad);
    return { x: -s * dirXZ.x, y: c, z: -s * dirXZ.z };
  };

  const alpha1 = params.shoulderPitchRad;
  const alpha2 = alpha1 + params.elbowPitchRad;
  const alpha3 = alpha2 + params.wristPitchRad;

  const lowerArmUp = rotatePitchInArmPlane(alpha1);
  const upperArmUp = rotatePitchInArmPlane(alpha2);
  const headAxisUp = rotatePitchInArmPlane(alpha3);
  const beamDir: Point3 = { x: -headAxisUp.x, y: -headAxisUp.y, z: -headAxisUp.z };

  const basePivot: Point3 = { x: 0, y: params.turretHeight, z: 0 };
  const elbowPivot: Point3 = {
    x: basePivot.x + lowerArmUp.x * params.lowerArmLength,
    y: basePivot.y + lowerArmUp.y * params.lowerArmLength,
    z: basePivot.z + lowerArmUp.z * params.lowerArmLength,
  };
  const wristPivot: Point3 = {
    x: elbowPivot.x + upperArmUp.x * params.upperArmLength,
    y: elbowPivot.y + upperArmUp.y * params.upperArmLength,
    z: elbowPivot.z + upperArmUp.z * params.upperArmLength,
  };
  const mouthCenter: Point3 = {
    x: wristPivot.x - headAxisUp.x * params.wristToMouthOffset,
    y: wristPivot.y - headAxisUp.y * params.wristToMouthOffset,
    z: wristPivot.z - headAxisUp.z * params.wristToMouthOffset,
  };
  const bulbCenter: Point3 = {
    x: mouthCenter.x + headAxisUp.x * params.mouthToBulbOffset,
    y: mouthCenter.y + headAxisUp.y * params.mouthToBulbOffset,
    z: mouthCenter.z + headAxisUp.z * params.mouthToBulbOffset,
  };

  const toWorld = (p: Point3): Point3 => ({
    x: params.baseOrigin.x + p.x * params.lampScale,
    y: params.baseOrigin.y + p.y * params.lampScale,
    z: params.baseOrigin.z + p.z * params.lampScale,
  });

  return {
    params,
    dirXZ,
    sideAxis,
    local: {
      basePivot,
      elbowPivot,
      wristPivot,
      mouthCenter,
      bulbCenter,
      lowerArmUp,
      upperArmUp,
      headAxisUp,
      beamDir,
    },
    world: {
      basePivot: toWorld(basePivot),
      elbowPivot: toWorld(elbowPivot),
      wristPivot: toWorld(wristPivot),
      mouthCenter: toWorld(mouthCenter),
      bulbCenter: toWorld(bulbCenter),
      headAxisUp,
      beamDir,
      mouthRadius: params.mouthRadiusLocal * params.lampScale,
    },
  };
}

export interface DeskLampConicSpotRig {
  coneApexWorld: Point3;
  spotTargetWorld: Point3;
  spotAngleRad: number;
  effectiveMouthRadiusWorld: number;
  apexBackDistWorld: number;
  shadowCameraNear: number;
  deskConic: SpotLightConicSection;
  maxDeskSlantDist: number;
  boundedSpotDistance: number;
}

/**
 * Computes a bounded SpotLight distance that cleanly illuminates the entire desk conic oval
 * while guaranteeing zero light bleed onto the floor or chair underneath the desk slab.
 */
export function computeDeskLampBoundedSpotDistance(
  maxDeskSlantDist: number,
  underDeskFloorY: number,
  coneApexY: number,
  beamDirY: number
): number {
  const safeApexY = Math.max(0.5, coneApexY);
  const safeNegDirY = Math.max(0.15, -beamDirY);
  const floorAxisDist = (safeApexY - underDeskFloorY) / safeNegDirY;
  // Stay well past far edge of desk oval (~8.46 -> ~10.15) while stopping strictly before chair (~10.5+) and floor (~15.05)
  const desired = maxDeskSlantDist * 1.2;
  const hardCeiling = Math.max(maxDeskSlantDist + 0.85, floorAxisDist * 0.7);
  return Math.min(desired, hardCeiling);
}

/**
 * Solves exact Three.js SpotLight cone apex, aim vector (matching FK beamDir),
 * cone half-angle, and conic-section desk ellipse from Forward Kinematics state.
 */
export function computeDeskLampConicSpotRig(
  mouthCenterWorld: Point3,
  beamDirWorld: Point3,
  mouthRadiusWorld: number,
  deskY: number,
  divergenceRad: number,
  mouthRimShrinkFactor = 0.96,
  underDeskFloorY = -6.4394
): DeskLampConicSpotRig {
  const effectiveMouthRadiusWorld = Math.max(0.05, mouthRadiusWorld * mouthRimShrinkFactor);
  const clampedDiv = Math.max(0.04, Math.min(0.4, divergenceRad));
  const dLen = Math.max(1e-6, Math.hypot(beamDirWorld.x, beamDirWorld.y, beamDirWorld.z));
  const ax = beamDirWorld.x / dLen;
  const ay = beamDirWorld.y / dLen;
  const az = beamDirWorld.z / dLen;

  const apexBackDist = effectiveMouthRadiusWorld / Math.tan(clampedDiv);
  const coneApexWorld: Point3 = {
    x: mouthCenterWorld.x - ax * apexBackDist,
    y: mouthCenterWorld.y - ay * apexBackDist,
    z: mouthCenterWorld.z - az * apexBackDist,
  };

  const deskConic = computeSpotLightConicSection(
    coneApexWorld,
    { x: ax, y: ay, z: az },
    clampedDiv,
    deskY
  );

  const far = deskConic.farHitPoint;
  const maxDeskSlantDist = Math.hypot(
    far.x - coneApexWorld.x,
    far.y - coneApexWorld.y,
    far.z - coneApexWorld.z
  );
  const boundedSpotDistance = computeDeskLampBoundedSpotDistance(
    maxDeskSlantDist,
    underDeskFloorY,
    coneApexWorld.y,
    ay
  );

  // Place the SpotLight shadow near plane strictly past the shade mouth rim (+0.18 u margin)
  // so the virtual cone apex never casts shadows of the lamp's own 3-bar arm, dome, collar, or rim.
  const shadowCameraNear = Math.min(apexBackDist + 0.18, Math.max(0.5, maxDeskSlantDist - 1.0));

  return {
    coneApexWorld,
    spotTargetWorld: deskConic.axisHitPoint,
    spotAngleRad: deskConic.clampedHalfAngleRad,
    effectiveMouthRadiusWorld,
    apexBackDistWorld: apexBackDist,
    shadowCameraNear,
    deskConic,
    maxDeskSlantDist,
    boundedSpotDistance,
  };
}

export interface DirtyRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Expands and clamps a dirty pixel bounding box against canvas bounds.
 * Shared by both WebGL texSubImage2D uploads and delta-patch undo snapshots.
 */
export function mergeDirtyRect(
  existing: DirtyRect | null,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pad: number,
  maxW: number,
  maxH: number
): DirtyRect | null {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
  const maxX = Math.min(maxW, Math.ceil(Math.max(x0, x1) + pad));
  const maxY = Math.min(maxH, Math.ceil(Math.max(y0, y1) + pad));
  if (maxX <= minX || maxY <= minY) return existing;
  if (!existing) return { minX, minY, maxX, maxY };
  return {
    minX: Math.min(existing.minX, minX),
    minY: Math.min(existing.minY, minY),
    maxX: Math.max(existing.maxX, maxX),
    maxY: Math.max(existing.maxY, maxY),
  };
}

/**
 * Computes WebGL texSubImage2D destination coordinates for a canvas dirty rect
 * uploaded with UNPACK_FLIP_Y_WEBGL = false (where row 0 is the bottom of the texture).
 */
export function computeTexSubImageRegion(
  rect: DirtyRect,
  texWidth: number,
  texHeight: number,
  fullUploadRatio = 0.72
): { useSubImage: boolean; x: number; y: number; w: number; h: number } {
  const w = Math.max(0, rect.maxX - rect.minX);
  const h = Math.max(0, rect.maxY - rect.minY);
  const useSubImage = w > 0 && h > 0 && w < texWidth * fullUploadRatio && h < texHeight * fullUploadRatio;
  return {
    useSubImage,
    x: rect.minX,
    y: texHeight - rect.maxY,
    w,
    h,
  };
}

/**
 * Returns a bucketed, non-shrinking canvas dimension rounded up to multiples of step
 * so temporary patch canvases never free/reallocate GPU bitmaps on every stroke frame.
 */
export function nextPatchCanvasSize(currentSize: number, requiredSize: number, step = 128): number {
  const needed = Math.max(step, Math.ceil(requiredSize / step) * step);
  return currentSize >= needed ? currentSize : needed;
}
/**
 * Strips direct PointLight and SpotLight evaluation blocks from Three.js `lights_fragment_begin`
 * shader source so desk lamp fixture materials (outer shade/corot, capsule dome, collar, switch,
 * spring arms, and cord) never receive self-illumination or top-of-corot glowing highlights from
 * the lamp's own recessed SpotLights (`lampSpot`, `lampSpotCore`) or `lampPool` PointLight,
 * while preserving `keyLight`, `rimLight`, `hemiLight`, and environment IBL untouched.
 * Works identically on multiline and minified single-line GLSL shader chunks.
 */
export function stripSpotAndPointLightsFromLightsChunk(lightsFragmentBegin: string): string {
  let result = lightsFragmentBegin;
  const headerRe =
    /#\s*if\s*\(\s*NUM_(?:POINT|SPOT)_LIGHTS\s*>\s*0\s*\)\s*&&\s*defined\s*\(\s*RE_Direct\s*\)/g;
  const directiveRe = /#\s*(?:ifdef|ifndef|if(?![a-zA-Z0-9_])|endif)/g;

  while (true) {
    headerRe.lastIndex = 0;
    const headerMatch = headerRe.exec(result);
    if (!headerMatch) break;

    const startIdx = headerMatch.index;
    directiveRe.lastIndex = startIdx + headerMatch[0].length;
    let depth = 1;
    let endIdx = -1;

    let dirMatch: RegExpExecArray | null;
    while ((dirMatch = directiveRe.exec(result)) !== null) {
      if (/#\s*endif\b/.test(dirMatch[0])) {
        depth--;
        if (depth === 0) {
          endIdx = dirMatch.index + dirMatch[0].length;
          break;
        }
      } else {
        depth++;
      }
    }

    if (endIdx < 0) break;
    result = result.slice(0, startIdx) + result.slice(endIdx);
  }

  return result;
}

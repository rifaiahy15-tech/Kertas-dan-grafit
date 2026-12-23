import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_SPECS,
  computeStrokeDynamics,
  computePageFlipDeformation,
  computeStackThicknesses,
  canFlipPrev,
  canFlipNext,
  canWriteToBook,
  createDefaultBookLibraryMeta,
  resolvePageNavigation,
  computeSinglePageCenterX,
  computeClosedBookCenterX,
  computeClosedBookFraming,
  computeCoverTextureSize,
  computeBookPanBounds,
  clampCameraPanTarget,
  shouldAutoReturnToOrigin,
  isDoubleTapGesture,
  computeDoubleTapZoomTarget,
  wrapAngleRad,
  computeTwoFingerMapGestureDelta,
  applyAnchorScaleXZ,
  applyAnchorRotateY,
  applyTwoFingerTiltOrbit,
  classifyTwoFingerMoveMode,
  clampGroundPanStep,
  shouldAllowCameraGestures,
  getCameraGesturePermissions,
  shouldShowPencilForPointer,
  computeSoutheastPencilDir,
  evaluateTouchPinchGuard,
  resolveSpreadPageToClear,
  resolveClearPageTarget,
  computeJoinedCasementAngles,
  mergeDirtyRect,
  computeTexSubImageRegion,
  nextPatchCanvasSize,
} from './bookEngine';

test('BOOK_SPECS defines all 4 requested book types with valid aspect ratios', () => {
  assert.equal(Object.keys(BOOK_SPECS).length, 4);
  assert.ok(BOOK_SPECS.sketchbook.pageH > BOOK_SPECS.sketchbook.pageW);
  assert.ok(
    Math.abs(BOOK_SPECS.sketchbook.pageH / BOOK_SPECS.sketchbook.pageW - 22.9 / 15.2) < 0.005,
    'Sketchbook must match standard 15.2 x 22.9 cm aspect ratio'
  );
  assert.ok(BOOK_SPECS.pocket.pageW < BOOK_SPECS.spiral.pageW);
  assert.ok(BOOK_SPECS.leather.totalStackThickness > BOOK_SPECS.pocket.totalStackThickness);
});

test('computeStrokeDynamics responds to velocity and pencil grade', () => {
  const slow4B = computeStrokeDynamics(4, '4B', 0.05, 0.8);
  const fast2H = computeStrokeDynamics(4, '2H', 3.0, 0.3);
  assert.ok(slow4B.radius > fast2H.radius);
  assert.ok(slow4B.opacity > fast2H.opacity);
  assert.ok(fast2H.opacity >= 0.08 && slow4B.opacity <= 0.98);
});

test('computePageFlipDeformation starts flat, arches mid-flip, and finishes flat', () => {
  const start = computePageFlipDeformation(0.5, 0.5, 0);
  const mid = computePageFlipDeformation(0.5, 0.5, 0.5);
  const end = computePageFlipDeformation(0.5, 0.5, 1);
  assert.equal(start.angle, 0);
  assert.ok(Math.abs(start.archY) < 1e-6);
  assert.ok(Math.abs(mid.angle - Math.PI / 2) < 1e-6);
  assert.ok(mid.archY > 0.15);
  assert.ok(Math.abs(end.angle - Math.PI) < 1e-6);
  assert.ok(Math.abs(end.archY) < 1e-6);
});

test('computeStackThicknesses preserves total stack thickness across spreads', () => {
  const total = 0.2;
  const first = computeStackThicknesses(0, 8, total);
  const last = computeStackThicknesses(7, 8, total);
  assert.ok(Math.abs(first.leftThickness + first.rightThickness - total) < 1e-6);
  assert.ok(Math.abs(last.leftThickness + last.rightThickness - total) < 1e-6);
  assert.ok(first.leftThickness < first.rightThickness);
  assert.ok(last.leftThickness > last.rightThickness);
});

test('navigation guards prevent flipping when closed or out of bounds', () => {
  assert.equal(canFlipPrev(0, true), false);
  assert.equal(canFlipPrev(1, true), true);
  assert.equal(canFlipPrev(1, false), false);
  assert.equal(canFlipNext(7, 8, true), false);
  assert.equal(canFlipNext(6, 8, true), true);
  assert.equal(canFlipNext(6, 8, false), false);
});

test('closed-book write guard blocks writing when closed, closing, flipping, or in camera mode', () => {
  assert.equal(canWriteToBook(false, 0, false, 'pencil'), false);
  assert.equal(canWriteToBook(false, 1, false, 'pencil'), false);
  assert.equal(canWriteToBook(true, 0.5, false, 'pencil'), false);
  assert.equal(canWriteToBook(true, 1, true, 'pencil'), false);
  assert.equal(canWriteToBook(true, 1, false, 'camera'), false);
  assert.equal(canWriteToBook(true, 1, false, 'pencil'), true);
  assert.equal(canWriteToBook(true, 1, false, 'eraser'), true);
});

test('book library isolates spread and stroke storage per book type', () => {
  const lib = createDefaultBookLibraryMeta();
  lib.leather.strokesByPage[0] = 3;
  lib.leather.spreadIndex = 2;
  assert.equal(lib.spiral.strokesByPage[0], undefined);
  assert.equal(lib.spiral.spreadIndex, 0);
  assert.notEqual(lib.leather.paperType, lib.sketchbook.paperType);
});

test('single-page mode pans across facing pages without leaf flip and flips across spreads', () => {
  assert.equal(resolvePageNavigation('single', 0, 0, -1, 8), null);
  const p0To1 = resolvePageNavigation('single', 0, 0, 1, 8);
  assert.deepEqual(p0To1, { nextSpread: 0, nextSinglePage: 1, needsLeafFlip: false });
  const p1To2 = resolvePageNavigation('single', 0, 1, 1, 8);
  assert.deepEqual(p1To2, { nextSpread: 1, nextSinglePage: 2, needsLeafFlip: true });
  const p2To1 = resolvePageNavigation('single', 1, 2, -1, 8);
  assert.deepEqual(p2To1, { nextSpread: 0, nextSinglePage: 1, needsLeafFlip: true });
  assert.ok(computeSinglePageCenterX(0, 1.85, 0.04) < 0);
  assert.ok(computeSinglePageCenterX(1, 1.85, 0.04) > 0);
});

test('zoom pan bounds stay locked at base zoom, expand around book when zoomed in, and return on pinch out', () => {
  const baseTarget = { x: 0, y: 0.12, z: -0.16 };
  const baseDist = 6.3;
  const minDist = 1.35;

  const atDefault = computeBookPanBounds('double', 0, true, 'leather', baseTarget, baseDist, baseDist, minDist);
  assert.equal(atDefault.zoomFraction, 0);
  assert.equal(atDefault.minX, baseTarget.x);
  assert.equal(atDefault.maxX, baseTarget.x);

  const zoomedIn = computeBookPanBounds('double', 0, true, 'leather', baseTarget, baseDist, 2.5, minDist);
  assert.ok(zoomedIn.zoomFraction > 0.5);
  assert.ok(zoomedIn.maxX > 1.5 && zoomedIn.maxX < 3.0);
  assert.ok(zoomedIn.minX < -1.5 && zoomedIn.minX > -3.0);

  const clamped = clampCameraPanTarget({ x: 99, y: 5, z: -99 }, baseTarget.y, zoomedIn);
  assert.equal(clamped.clamped, true);
  assert.equal(clamped.x, zoomedIn.maxX);
  assert.equal(clamped.y, baseTarget.y);
  assert.equal(clamped.z, zoomedIn.minZ);

  assert.equal(shouldAutoReturnToOrigin(true, 3.0, baseDist), false);
  assert.equal(shouldAutoReturnToOrigin(true, 6.25, baseDist), false);
  assert.equal(shouldAutoReturnToOrigin(false, 6.25, baseDist), false);

  const keptAfterPinchOut = computeBookPanBounds(
    'double', 0, true, 'leather', baseTarget, baseDist, baseDist, minDist, 0.05, true
  );
  assert.equal(keptAfterPinchOut.zoomFraction, 1);
  assert.ok(keptAfterPinchOut.maxX > 1.5 && keptAfterPinchOut.minX < -1.5);
});

test('double-tap gesture detection and 1-step zoom target behave accurately', () => {
  const first = { x: 400, y: 300, time: 1000, pointerType: 'touch' };
  assert.equal(isDoubleTapGesture(null, first), false);
  assert.equal(isDoubleTapGesture(first, { x: 412, y: 308, time: 1220, pointerType: 'touch' }), true);
  assert.equal(isDoubleTapGesture(first, { x: 402, y: 302, time: 1450, pointerType: 'touch' }), false);
  assert.equal(isDoubleTapGesture(first, { x: 480, y: 300, time: 1180, pointerType: 'touch' }), false);

  const baseTarget = { x: 0, y: 0.12, z: -0.16 };
  const basePos = { x: 0, y: 5.65, z: 2.85 };
  const baseDist = Math.hypot(basePos.x - baseTarget.x, basePos.y - baseTarget.y, basePos.z - baseTarget.z);
  const bounds = computeBookPanBounds('double', 0, true, 'leather', baseTarget, baseDist, baseDist * 0.5, 1.35, 0.05, true);

  const zoom = computeDoubleTapZoomTarget(
    { x: 1.1, y: 0.12, z: -0.6 },
    basePos,
    baseTarget,
    baseDist,
    1.35,
    bounds
  );
  assert.ok(Math.abs(zoom.target.x - 1.1) < 1e-6);
  assert.ok(Math.abs(zoom.target.z - -0.6) < 1e-6);
  assert.equal(zoom.target.y, baseTarget.y);
  assert.ok(zoom.dist < baseDist * 0.6 && zoom.dist >= 1.6);

  const clampedZoom = computeDoubleTapZoomTarget(
    { x: 99, y: 0.12, z: -99 },
    basePos,
    baseTarget,
    baseDist,
    1.35,
    bounds
  );
  assert.equal(clampedZoom.target.x, bounds.maxX);
  assert.equal(clampedZoom.target.z, bounds.minZ);
});

test('Google Maps 2-finger gesture handles simultaneous pan, midpoint zoom, and twist rotation', () => {
  assert.ok(Math.abs(wrapAngleRad(Math.PI * 1.9) - -Math.PI * 0.1) < 1e-6);

  // Pure pinch in without twist stays locked (no accidental rotation jitter)
  const pinched = computeTwoFingerMapGestureDelta(
    { x0: 400, y0: 400, x1: 600, y1: 400 },
    { x0: 350, y0: 402, x1: 650, y1: 398 },
    0,
    0,
    false
  );
  assert.ok(pinched.zoomScale < 0.7);
  assert.equal(pinched.rotateUnlocked, false);
  assert.equal(pinched.deltaAngleRad, 0);

  // Twisting clockwise past deadzone unlocks rotation with positive deltaAngleRad
  const twisted = computeTwoFingerMapGestureDelta(
    { x0: 400, y0: 400, x1: 600, y1: 400 },
    { x0: 400, y0: 370, x1: 600, y1: 430 },
    0,
    0,
    false
  );
  assert.equal(twisted.rotateUnlocked, true);
  assert.equal(twisted.rotateActive, true);
  assert.ok(twisted.deltaAngleRad > 0.2);

  // Scaling around anchor keeps anchor point invariant
  const anchor = { x: 1.2, y: 0.12, z: -0.4 };
  const scaled = applyAnchorScaleXZ(
    { x: 1.2, y: 4.12, z: 1.6 },
    { x: 1.2, y: 0.12, z: -0.4 },
    anchor,
    0.5,
    0.12
  );
  assert.ok(Math.abs(scaled.pos.y - 2.12) < 1e-6);
  assert.ok(Math.abs(scaled.pos.z - 0.6) < 1e-6);
  assert.ok(Math.abs(scaled.target.x - anchor.x) < 1e-6);

  // Clockwise finger twist (-deltaAngleRad) moves camera east (+X) so book turns clockwise on screen
  const rotated = applyAnchorRotateY(
    { x: 0, y: 5, z: 3 },
    { x: 0, y: 0.12, z: 0 },
    { x: 0, y: 0.12, z: 0 },
    -Math.PI / 2
  );
  assert.ok(Math.abs(rotated.pos.x - 3) < 1e-6);
  assert.ok(Math.abs(rotated.pos.z - 0) < 1e-6);

  // Google Maps 2-finger vertical drag replaces pan with 3D tilt orbit (preserving distance and azimuth)
  const target = { x: 0.5, y: 0.12, z: -0.2 };
  const startPos = { x: 0.5, y: 4.12, z: 2.8 }; // radius = 5
  const tiltedDown = applyTwoFingerTiltOrbit(startPos, target, 0.35, 0.03, Math.PI / 2.15);
  const rBefore = Math.hypot(startPos.x - target.x, startPos.y - target.y, startPos.z - target.z);
  const rAfter = Math.hypot(tiltedDown.x - target.x, tiltedDown.y - target.y, tiltedDown.z - target.z);
  assert.ok(Math.abs(rAfter - rBefore) < 1e-6, 'Tilt must preserve exact zoom distance');
  assert.ok(tiltedDown.y < startPos.y, 'Increasing polar angle must tilt camera down into 3D perspective');
  assert.ok(tiltedDown.z > startPos.z, 'Increasing polar angle must swing camera outward');
  assert.ok(Math.abs(tiltedDown.x - startPos.x) < 1e-6, 'Tilt must preserve azimuth');

  const clampedTop = applyTwoFingerTiltOrbit(startPos, target, -5, 0.03, Math.PI / 2.15);
  const topPolar = Math.acos((clampedTop.y - target.y) / rBefore);
  assert.ok(Math.abs(topPolar - 0.03) < 1e-6);
  const fromPole = applyTwoFingerTiltOrbit({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, 0.5, 0.03, Math.PI / 2.15);
  assert.ok(Number.isFinite(fromPole.x) && Number.isFinite(fromPole.y) && fromPole.z > 0);

  // Google Maps 2-finger mode classifier: side-by-side straight vertical swipe -> tilt (even with slight natural angle drift), others -> pan
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 201, 2, 4, 0.01), 'pending');
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 202, 4, -22, 0.02), 'tilt');
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 206, 4, -20, 0.15), 'tilt');
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 202, 24, -4, 0.02), 'pan');
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 202, 18, -18, 0.02), 'pan');
  assert.equal(classifyTwoFingerMoveMode('pending', 10, 200, 200, 202, 2, -25, 0.02), 'pan');
  assert.equal(classifyTwoFingerMoveMode('pending', 200, 10, 200, 250, 2, -20, 0.02), 'pan');
  assert.equal(classifyTwoFingerMoveMode('tilt', 200, 10, 200, 200, 40, 0, 0), 'tilt');

  // Small accidental twist (~7 deg = 0.12 rad) must stay locked during normal pan & tilt
  const smallDrift = computeTwoFingerMapGestureDelta(
    { x0: 400, y0: 400, x1: 600, y1: 400 },
    { x0: 400, y0: 388, x1: 600, y1: 412 },
    0,
    0,
    false
  );
  assert.equal(smallDrift.rotateUnlocked, false);
  assert.equal(smallDrift.deltaAngleRad, 0);

  // Tilt mode suppresses twist even further (0.34 rad threshold)
  const tiltWobble = computeTwoFingerMapGestureDelta(
    { x0: 400, y0: 400, x1: 600, y1: 400 },
    { x0: 400, y0: 375, x1: 600, y1: 425 },
    0,
    0,
    false,
    0.34,
    0.82
  );
  assert.equal(tiltWobble.rotateUnlocked, false);
  assert.equal(tiltWobble.deltaAngleRad, 0);

  const clampedPan = clampGroundPanStep(5, 0, 2);
  assert.ok(Math.abs(clampedPan.shiftX - 0.9) < 1e-6);
  const normalPan = clampGroundPanStep(0.12, -0.08, 2);
  assert.equal(normalPan.shiftX, 0.12);
  assert.equal(normalPan.shiftZ, -0.08);
});

test('camera allows only 3D rotate before double-tap zoom and unlocks pan/zoom/rotate after', () => {
  assert.equal(shouldAllowCameraGestures(false), false);
  assert.equal(shouldAllowCameraGestures(true), true);

  assert.deepEqual(getCameraGesturePermissions(false), {
    allowPan: false,
    allowZoom: false,
    allowRotate: true,
  });
  assert.deepEqual(getCameraGesturePermissions(true), {
    allowPan: true,
    allowZoom: true,
    allowRotate: true,
  });

  assert.equal(shouldShowPencilForPointer(false, false, false), false);
  assert.equal(shouldShowPencilForPointer(true, true, false), false);
  assert.equal(shouldShowPencilForPointer(true, false, true), false);
  assert.equal(shouldShowPencilForPointer(true, false, false), true);
});

test('3D pencil upper end points toward +X, +Y, -Z with equal X/Z diagonal at natural ~45° angle', () => {
  // Default view: camera at south (+Z) looking north (-Z) -> exact (+X, +Y, -Z) with |x| == |z|
  const def = computeSoutheastPencilDir({ x: 0, y: 5.65, z: 2.85 }, { x: 0, y: 0.12, z: -0.16 });
  assert.ok(def.x > 0.45 && def.z < -0.45 && def.y > 0.68 && def.y < 0.75, `Expected (+X,+Y,-Z) ~45° vector, got ${JSON.stringify(def)}`);
  assert.ok(Math.abs(def.x + def.z) < 1e-6, 'Expected equal magnitude for +X and -Z');

  // Camera rotated 180° (looking South +Z): keeps same relative upper-right (+Y) posture
  const rot180 = computeSoutheastPencilDir({ x: 0, y: 5.65, z: -2.85 }, { x: 0, y: 0.12, z: 0 });
  assert.ok(rot180.x < -0.45 && rot180.z > 0.45 && rot180.y > 0.68 && rot180.y < 0.75);

  // Top-down pole fallback still points (+X, +Y, -Z)
  const top = computeSoutheastPencilDir({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 });
  assert.ok(top.x > 0.45 && top.z < -0.45 && top.y > 0.68 && top.y < 0.75);
});

test('two-finger touch pinch guard blocks writing and reverts brief initial touch mark', () => {
  assert.deepEqual(evaluateTouchPinchGuard(1, 10), {
    blockNewStroke: false,
    abortActiveStroke: false,
    revertInitialMark: false,
  });
  assert.deepEqual(evaluateTouchPinchGuard(2, 65), {
    blockNewStroke: true,
    abortActiveStroke: true,
    revertInitialMark: true,
  });
  assert.deepEqual(evaluateTouchPinchGuard(2, 1200), {
    blockNewStroke: true,
    abortActiveStroke: true,
    revertInitialMark: false,
  });
});

test('closed-book framing centers camera symmetrically over the folded book for all types and aspect ratios', () => {
  const bookTypes = ['spiral', 'leather', 'sketchbook', 'pocket'] as const;
  for (const bookType of bookTypes) {
    const cx = computeClosedBookCenterX(bookType);
    if (bookType === 'sketchbook') {
      assert.equal(cx, 0, 'Top-bound sketchbook should be dead-center horizontally at X=0');
    } else {
      assert.ok(cx > 0.5 && cx < 1.5, `Expected positive centerX for folded ${bookType}, got ${cx}`);
    }

    const desktop = computeClosedBookFraming(bookType, 38, 16 / 9);
    const mobile = computeClosedBookFraming(bookType, 38, 9 / 19.5);
    assert.equal(desktop.camPos.x, cx);
    assert.equal(desktop.target.x, cx);
    assert.equal(mobile.camPos.x, cx);
    assert.equal(mobile.target.x, cx);
    assert.ok(mobile.dist > desktop.dist, `Portrait mobile should step camera further back for ${bookType}`);

    const closedPan = computeBookPanBounds('double', 0, false, bookType, desktop.target, desktop.dist, desktop.dist * 0.5, 1.35);
    const midPanX = (closedPan.minX + closedPan.maxX) * 0.5;
    assert.ok(Math.abs(midPanX - cx) < 0.08, `Closed pan bounds should center near ${cx}, got ${midPanX}`);
  }
});

test('cover texture dimensions match 3D cover aspect ratios without stretching', () => {
  const bookTypes = ['spiral', 'leather', 'sketchbook', 'pocket'] as const;
  for (const bookType of bookTypes) {
    const { w, h, aspect, coverW, coverH } = computeCoverTextureSize(bookType, 1024);
    assert.ok(Math.abs(w / h - coverW / coverH) < 0.005, `Aspect mismatch on ${bookType}`);
    assert.equal(aspect, coverW / coverH);
  }
  const sketch = computeCoverTextureSize('sketchbook', 1024);
  assert.ok(sketch.h > sketch.w, 'Sketchbook cover texture must be vertical portrait');
});

test('clear targets only ONE page per action, prioritizing active or drawn page and enabling sequential clearing', () => {
  assert.equal(resolveClearPageTarget, resolveSpreadPageToClear);

  // Single-page mode clears exactly that single page
  assert.equal(resolveClearPageTarget('single', 0, 0, null, true, true, 100, 200), 0);
  assert.equal(resolveClearPageTarget('single', 0, 1, null, true, true, 100, 200), 1);
  assert.equal(resolveClearPageTarget('single', 1, 3, 2, true, true, 100, 200), 3);

  // Spread 0 (pages 0 and 1) in double-page mode
  // Only left page has drawing -> target left page (0)
  assert.equal(resolveClearPageTarget('double', 0, 0, null, true, false, 0, 0), 0);

  // Only right page has drawing -> target right page (1)
  assert.equal(resolveClearPageTarget('double', 0, 0, null, false, true, 0, 0), 1);

  // Both pages have drawings:
  // Active page is left (0) -> target left page (0)
  assert.equal(resolveClearPageTarget('double', 0, 0, 0, true, true, 100, 200), 0);

  // Active page is right (1) -> target right page (1)
  assert.equal(resolveClearPageTarget('double', 0, 0, 1, true, true, 200, 100), 1);

  // Sequential clear simulation:
  // Spread 0 starts with both pages 0 & 1 drawn.
  // User last interacted with right page (1).
  const firstClearTarget = resolveClearPageTarget('double', 0, 1, 1, true, true, 100, 200);
  assert.equal(firstClearTarget, 1, 'First clear should wipe page 1 only');

  // After page 1 is wiped, page 0 still has content, page 1 is empty:
  const secondClearTarget = resolveClearPageTarget('double', 0, 1, 1, true, false, 100, 200);
  assert.equal(secondClearTarget, 0, 'Second clear should wipe remaining page 0, never wiping both simultaneously');

  // When neither is active, more recently edited page is targeted first
  assert.equal(resolveClearPageTarget('double', 2, 4, null, true, true, 500, 300), 4);
  assert.equal(resolveClearPageTarget('double', 2, 4, null, true, true, 300, 500), 5);
});

test('joined casement window sashes close flush at 0 and swing symmetrically up to 135 degrees outward', () => {
  const closed = computeJoinedCasementAngles(0);
  assert.equal(closed.leftRotY, 0);
  assert.equal(closed.rightRotY, 0);

  const half = computeJoinedCasementAngles(0.5);
  assert.ok(half.leftRotY > 0 && half.rightRotY < 0);
  assert.ok(Math.abs(half.leftRotY + half.rightRotY) < 1e-6);

  const open = computeJoinedCasementAngles(1);
  const expected135Rad = (135 * Math.PI) / 180;
  assert.ok(Math.abs(open.leftRotY - expected135Rad) < 1e-6);
  assert.ok(Math.abs(open.rightRotY + expected135Rad) < 1e-6);
  assert.ok(Math.abs(open.leftRotY + open.rightRotY) < 1e-6);
});

test('day and night lighting configurations adjust exterior and uniform night paper lighting cleanly', async () => {
  const { getTimeOfDayLightingConfig } = await import('./bookEngine.ts');
  const day = getTimeOfDayLightingConfig('day');
  const night = getTimeOfDayLightingConfig('night');

  assert.equal(day.mode, 'day');
  assert.equal(night.mode, 'night');
  assert.equal(day.moonVisible, false);
  assert.equal(night.moonVisible, true);
  assert.equal(day.cleanNightPaper, false);
  assert.equal(night.cleanNightPaper, true);
  assert.ok(day.keyIntensity > night.keyIntensity, 'Daytime overhead key light should be brighter than night');
  assert.ok(night.lampPoolIntensity > day.lampPoolIntensity, 'Nighttime desk lamp should brighten gently');
  assert.ok(night.lampPoolDistance > day.lampPoolDistance, 'Nighttime lamp spread should cover full pages without spotlight vignette');
  assert.ok(night.lampPoolDecay < day.lampPoolDecay, 'Nighttime lamp falloff should stay uniform across pages');
  assert.ok(night.bulbEmissiveIntensity > day.bulbEmissiveIntensity);
});

test('architect desk lamp flashlight config casts an angle-accurate oval diverging beam expanding beyond the shade mouth', async () => {
  const {
    getDeskLampFlashlightConfig,
    computeCorotFlashlightProjection,
    computeDivergingFlashlightConeAngle,
  } = await import('./bookEngine.ts');
  const day = getDeskLampFlashlightConfig('day');
  const night = getDeskLampFlashlightConfig('night');

  assert.ok(night.spotIntensity > day.spotIntensity, 'Night flashlight beam should be stronger');
  assert.ok(day.spotIntensity >= 8 && day.spotIntensity <= 13.5, 'Daytime flashlight beam should be clearly lit without blowing out');
  assert.ok(night.spotIntensity >= 10 && night.spotIntensity <= 16, 'Nighttime flashlight beam should be brightly lit like a flashlight');
  assert.ok(night.spotPenumbra >= 0.02 && night.spotPenumbra <= 0.05, 'Flashlight edge should have only a slight perimeter feather');
  assert.ok(night.poolIntensity < 1.0, 'Local bulb fill should stay subtle so it never washes out the beam');
  assert.ok(night.deskPoolOpacity > day.deskPoolOpacity && night.deskPoolOpacity <= 0.42);

  const mouthRadius = 0.6437;
  const nearBeam = computeDivergingFlashlightConeAngle(mouthRadius, 1.5, 0.291, night.divergenceRad);
  const farBeam = computeDivergingFlashlightConeAngle(mouthRadius, 3.3, 0.291, night.divergenceRad);
  assert.ok(nearBeam.surfaceBeamRadius > mouthRadius, 'Diverging beam must grow larger than the lamp shade mouth');
  assert.ok(farBeam.surfaceBeamRadius > nearBeam.surfaceBeamRadius, 'Farther surface distance must yield a larger diameter');

  // Vertical corot produces circular spot; tilted corot produces accurate conic-section oval
  const dirLen = Math.hypot(0.86, 0.51);
  const ux = 0.86 / dirLen;
  const uz = 0.51 / dirLen;
  const straightDown = computeCorotFlashlightProjection(
    { x: -2.34, y: 3.11, z: -0.21 },
    { x: 0, y: -1, z: 0 },
    mouthRadius,
    0.016,
    night.divergenceRad
  );
  assert.ok(Math.abs(straightDown.radiusMajor / straightDown.radiusMinor - 1.0) < 0.01, 'Straight-down corot yields a circle');
  assert.ok(straightDown.radiusMinor > mouthRadius * 1.4, 'Straight-down spot still expands beyond corot mouth');

  const tilt29 = (29 * Math.PI) / 180;
  const tiltedCorot = computeCorotFlashlightProjection(
    { x: -2.34, y: 3.11, z: -0.21 },
    { x: Math.sin(tilt29) * ux, y: -Math.cos(tilt29), z: Math.sin(tilt29) * uz },
    mouthRadius,
    0.016,
    night.divergenceRad,
    { x: -2.46, y: 3.36, z: -0.28 }
  );
  assert.ok(tiltedCorot.radiusMinor > mouthRadius * 1.6, 'Tilted beam must expand clearly wider than the corot mouth');
  assert.ok(tiltedCorot.radiusMajor / tiltedCorot.radiusMinor > 1.12, 'Tilted corot angle must project a clear oval onto the desk');
  assert.ok(tiltedCorot.bulbTarget.y === 0.016);
  assert.ok(tiltedCorot.bulbSpotAngleRad > 0.25 && tiltedCorot.bulbSpotAngleRad < 0.45);
  assert.ok(night.beamConeOpacity > day.beamConeOpacity && day.beamConeOpacity > 0);
  assert.ok(day.beamConeOpacity <= 0.025, 'Daytime mid-air cone scatter should stay near-invisible in real-world daylight');
  assert.ok(night.beamConeOpacity >= 0.05 && night.beamConeOpacity <= 0.085, 'Nighttime mid-air cone should stay subtle and natural without stage-fog opacity');
  assert.ok(night.innerConeOpacity > night.beamConeOpacity && day.innerConeOpacity > day.beamConeOpacity);

  const { computeCorotBeamConeGeometryData } = await import('./bookEngine.ts');
  const segs = 32;
  const coneGeo = computeCorotBeamConeGeometryData(
    { x: -2.34, y: 3.11, z: -0.21 },
    { x: Math.sin(tilt29) * ux, y: -Math.cos(tilt29), z: Math.sin(tilt29) * uz },
    mouthRadius,
    tiltedCorot.coneApex,
    0.016,
    segs
  );
  assert.equal(coneGeo.positions.length, (segs + 1) * 2 * 3);
  assert.equal(coneGeo.indices.length, segs * 6);
  // Bottom ring vertices must all lie on desk plane y = 0.016 and span wider than mouthRadius
  const botStart = segs + 1;
  let maxBotDist = 0;
  for (let i = 0; i <= segs; i++) {
    const bx = coneGeo.positions[(botStart + i) * 3];
    const by = coneGeo.positions[(botStart + i) * 3 + 1];
    const bz = coneGeo.positions[(botStart + i) * 3 + 2];
    assert.ok(Math.abs(by - 0.016) < 1e-5, 'Bottom ring of cone must terminate flush on the desk');
    maxBotDist = Math.max(maxBotDist, Math.hypot(bx - tiltedCorot.centerX, bz - tiltedCorot.centerZ));
  }
  assert.ok(Math.abs(maxBotDist - tiltedCorot.radiusMajor) < 0.02, 'Bottom ring semi-major extent must match desk oval');
});

test('ambient nature ASMR presets react to window open/close, day/night mode, and mute state', async () => {
  const { computeAmbientNatureLevels, AMBIENT_SOUND_PRESETS } = await import('./bookEngine.ts');

  assert.equal(AMBIENT_SOUND_PRESETS.length, 4);
  assert.ok(AMBIENT_SOUND_PRESETS.some((p) => p.id === 'stream'));
  assert.ok(AMBIENT_SOUND_PRESETS.some((p) => p.id === 'rain'));
  assert.ok(AMBIENT_SOUND_PRESETS.some((p) => p.id === 'breeze'));

  const off = computeAmbientNatureLevels('off', true, 'day', false);
  assert.equal(off.active, false);
  assert.equal(off.windGain, 0);
  assert.equal(off.dropletGain, 0);

  const muted = computeAmbientNatureLevels('rain', true, 'day', true);
  assert.equal(muted.active, false);
  assert.equal(muted.windGain, 0);

  const dayClosed = computeAmbientNatureLevels('nature', false, 'day', false);
  const dayOpen = computeAmbientNatureLevels('nature', true, 'day', false);
  assert.equal(dayOpen.active, true);
  assert.ok(dayOpen.windGain > dayClosed.windGain, 'Opening window should let clearer breeze in');
  assert.ok(dayOpen.windCutoffHz > dayClosed.windCutoffHz, 'Opening window should reduce muffled lowpass filtering');
  assert.ok(dayOpen.birdGain > dayClosed.birdGain);
  assert.equal(dayOpen.cricketGain, 0);

  const streamOpen = computeAmbientNatureLevels('stream', true, 'day', false);
  assert.equal(streamOpen.filterType, 'bandpass');
  assert.ok(streamOpen.dropletGain > 0, 'Flowing water stream should enable gentle water droplets');
  assert.ok(streamOpen.subGain > 0);

  const rainOpen = computeAmbientNatureLevels('rain', true, 'night', false);
  assert.ok(rainOpen.windGain > streamOpen.windGain * 0.8);
  assert.ok(rainOpen.dropletGain > 0);
  assert.equal(rainOpen.birdGain, 0);

  const breezeNight = computeAmbientNatureLevels('breeze', true, 'night', false);
  assert.ok(breezeNight.lfoDepthHz > dayOpen.lfoDepthHz, 'Breeze preset should swell gently with wider filter modulation');
  assert.ok(breezeNight.cricketGain > 0);
});

test('Creative Commons YouTube ambient stream track and volume respond to window and mute state', async () => {
  const { AMBIENT_YOUTUBE_CC_TRACK, computeAmbientYoutubeVolume } = await import('./bookEngine.ts');
  assert.equal(AMBIENT_YOUTUBE_CC_TRACK.videoId, 'Aj6gZzpSC6M');
  assert.ok(AMBIENT_YOUTUBE_CC_TRACK.license.includes('Creative Commons'));
  assert.equal(computeAmbientYoutubeVolume(false, true, false), 0);
  assert.equal(computeAmbientYoutubeVolume(true, true, true), 0);
  const closedVol = computeAmbientYoutubeVolume(true, false, false);
  const openVol = computeAmbientYoutubeVolume(true, true, false);
  assert.ok(closedVol > 0 && openVol > closedVol, 'Opening window should raise YouTube ambient nature volume');
});

test('3D pencil writing Euler rotation uses exact X:30 Y:25 Z:-15 degrees', async () => {
  const { PENCIL_WRITING_EULER_DEG, computePencilWritingEulerRad } = await import('./bookEngine.ts');
  assert.deepEqual(PENCIL_WRITING_EULER_DEG, { x: 30, y: 25, z: -15 });
  const rad = computePencilWritingEulerRad(0);
  const toRad = Math.PI / 180;
  assert.ok(Math.abs(rad.x - 30 * toRad) < 1e-6);
  assert.ok(Math.abs(rad.y - 25 * toRad) < 1e-6);
  assert.ok(Math.abs(rad.z - -15 * toRad) < 1e-6);
});

test('3D pencil and eraser lock horizontal rotation across left/right while keeping vertical unlocked', async () => {
  const { computePencilWritingEulerRad, computePerspectiveLockedToolDir } = await import('./bookEngine.ts');
  const rad = computePencilWritingEulerRad(0);
  const cx = Math.cos(rad.x), sx = Math.sin(rad.x);
  const cy = Math.cos(rad.y), sy = Math.sin(rad.y);
  const cz = Math.cos(rad.z), sz = Math.sin(rad.z);
  const x1 = -sz, y1 = cz, z1 = 0;
  const x2 = x1 * cy + z1 * sy, y2 = y1, z2 = -x1 * sy + z1 * cy;
  const baseDir = { x: x2, y: y2 * cx - z2 * sx, z: y2 * sx + z2 * cx };

  const cam = { x: 0, y: 5.65, z: 2.85 };
  const tgt = { x: 0, y: 0.12, z: -0.16 };
  const fLen = Math.hypot(tgt.x - cam.x, tgt.y - cam.y, tgt.z - cam.z);
  const f = { x: (tgt.x - cam.x) / fLen, y: (tgt.y - cam.y) / fLen, z: (tgt.z - cam.z) / fLen };
  const rLen = Math.hypot(-f.z, 0, f.x);
  const r = { x: -f.z / rLen, y: 0, z: f.x / rLen };
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };

  const projectScreenAngle = (p: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }) => {
    const proj = (pt: { x: number; y: number; z: number }) => {
      const dx = pt.x - cam.x, dy = pt.y - cam.y, dz = pt.z - cam.z;
      const pz = dx * f.x + dy * f.y + dz * f.z;
      return [(dx * r.x + dy * r.y + dz * r.z) / pz, (dx * u.x + dy * u.y + dz * u.z) / pz];
    };
    const a = proj(p);
    const b = proj({ x: p.x + dir.x * 1.5, y: p.y + dir.y * 1.5, z: p.z + dir.z * 1.5 });
    return Math.atan2(b[1] - a[1], b[0] - a[0]) * (180 / Math.PI);
  };

  const rows = [-0.85, 0, 0.85];
  const rowAngles: number[] = [];
  for (const z of rows) {
    const leftPt = { x: -1.35, y: 0.12, z };
    const midPt = { x: 0, y: 0.12, z };
    const rightPt = { x: 1.35, y: 0.12, z };
    const aLeft = projectScreenAngle(leftPt, computePerspectiveLockedToolDir(baseDir, leftPt, cam, tgt));
    const aMid = projectScreenAngle(midPt, computePerspectiveLockedToolDir(baseDir, midPt, cam, tgt));
    const aRight = projectScreenAngle(rightPt, computePerspectiveLockedToolDir(baseDir, rightPt, cam, tgt));
    assert.ok(Math.abs(aLeft - aMid) < 0.01, `Expected left==mid horizontally at z=${z}, got ${aLeft} vs ${aMid}`);
    assert.ok(Math.abs(aRight - aMid) < 0.01, `Expected right==mid horizontally at z=${z}, got ${aRight} vs ${aMid}`);
    rowAngles.push(aMid);
  }

  // Vertical rows (top vs bottom) remain unlocked and vary naturally with vertical perspective
  assert.ok(Math.abs(rowAngles[0] - rowAngles[2]) > 10, `Expected vertical tilt variation between top and bottom, got ${rowAngles[0]} vs ${rowAngles[2]}`);
});

test('room, desk, and window derive real-world scale directly from standard A4 leather journal (29.7 cm page height)', async () => {
  const { ROOM_DIMENSIONS, UNITS_PER_METER, LEATHER_JOURNAL_REAL_HEIGHT_M } = await import('./roomEnvironment.ts');
  assert.equal(LEATHER_JOURNAL_REAL_HEIGHT_M, 0.297);
  assert.ok(Math.abs(UNITS_PER_METER - BOOK_SPECS.leather.pageH / 0.297) < 1e-6);

  const unitsPerMeter = -ROOM_DIMENSIONS.floorY / 0.75; // 75 cm standard desk height
  assert.ok(Math.abs(unitsPerMeter - UNITS_PER_METER) < 0.05, `Expected desk height 0.75m at journal scale, got ${-ROOM_DIMENSIONS.floorY / UNITS_PER_METER}`);
  assert.ok(Math.abs(ROOM_DIMENSIONS.deskW / UNITS_PER_METER - 1.2) < 0.02, 'Desk width should be 120 cm');
  assert.ok(Math.abs(ROOM_DIMENSIONS.deskD / UNITS_PER_METER - 0.6) < 0.02, 'Desk depth should be 60 cm');
  assert.equal(ROOM_DIMENSIONS.leftWallX, -ROOM_DIMENSIONS.rightWallX);
  assert.ok(Math.abs((ROOM_DIMENSIONS.rightWallX - ROOM_DIMENSIONS.leftWallX) / UNITS_PER_METER - 3.3) < 0.05, 'Room width should be 3.30 m');
  assert.ok(Math.abs((ROOM_DIMENSIONS.rearWallZ - ROOM_DIMENSIONS.frontWallZ) / UNITS_PER_METER - 3.0) < 0.05, 'Room depth should be 3.00 m');
  assert.ok(Math.abs((ROOM_DIMENSIONS.ceilingY - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER - 2.65) < 0.05, 'Room height should be 2.65 m for ventilation transom headroom');
  assert.ok(Math.abs((ROOM_DIMENSIONS.winHalfW * 2) / UNITS_PER_METER - 1.0) < 0.02, 'Window width should be 100 cm');
  assert.equal(ROOM_DIMENSIONS.winMinY, 0, 'Window bottom edge should sit flush with desk tabletop (y = 0)');
  assert.ok(Math.abs((ROOM_DIMENSIONS.winMaxY - ROOM_DIMENSIONS.winMinY) / UNITS_PER_METER - 1.3) < 0.02, 'Window height should be 130 cm so top aligns with 205 cm door top');
});

test('room furniture places boxy chair, right-corner wardrobe, centered rear door, and right-corner mat at exact A4-anchored real-world meters without obstructing default POV', async () => {
  const { ROOM_DIMENSIONS, ROOM_FURNITURE_LAYOUT, ROOM_VENTILATION_CONFIG, UNITS_PER_METER } = await import('./roomEnvironment.ts');
  const { chair, wardrobe, rearDoor, doorCornerMat } = ROOM_FURNITURE_LAYOUT;

  // Chair: 44x44cm all-wood seat at 45cm height, raised 95cm backrest, behind desk front edge and default camera (z=2.85)
  assert.ok(chair.z - chair.seatD * 0.5 > ROOM_DIMENSIONS.deskD * 0.5, 'Chair should sit cleanly on user side of desk');
  assert.ok(chair.z - chair.seatD * 0.5 > 2.85, 'Chair stays completely behind default camera so writing POV is unobstructed');
  assert.ok(chair.z < ROOM_DIMENSIONS.rearWallZ - UNITS_PER_METER * 0.5);
  assert.ok(Math.abs((chair.seatY - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER - 0.45) < 0.02);
  assert.ok(Math.abs((chair.backTopY - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER - 0.95) < 0.02);

  // Wardrobe: 90cm W x 45cm D x 190cm H in front-right corner clear of desk
  assert.ok(wardrobe.x - wardrobe.width * 0.5 > ROOM_DIMENSIONS.deskW * 0.5, 'Wardrobe must not overlap desk');
  assert.ok(wardrobe.x + wardrobe.width * 0.5 < ROOM_DIMENSIONS.rightWallX);
  assert.ok(wardrobe.z - wardrobe.depth * 0.5 > ROOM_DIMENSIONS.frontWallZ);
  assert.ok(ROOM_DIMENSIONS.floorY + wardrobe.height < ROOM_DIMENSIONS.ceilingY);
  assert.ok(Math.abs(wardrobe.height / UNITS_PER_METER - 1.9) < 0.02);

  // Rear door: 86cm W x 205cm H dead-center opposite window (x = 0) flush on rear wall
  assert.equal(rearDoor.x, 0, 'Rear door must be centered directly opposite the front window at x = 0');
  assert.ok(Math.abs(rearDoor.z - ROOM_DIMENSIONS.rearWallZ) < 0.5, 'Door should sit flush against rear wall');
  assert.ok(ROOM_DIMENSIONS.floorY + rearDoor.height < ROOM_DIMENSIONS.ceilingY);
  assert.ok(Math.abs(rearDoor.height / UNITS_PER_METER - 2.05) < 0.02);
  assert.ok(Math.abs(rearDoor.width / UNITS_PER_METER - 0.86) < 0.02);

  // Top edge of front window aligns exactly with top edge of rear door
  const doorTopY = ROOM_DIMENSIONS.floorY + rearDoor.height;
  assert.ok(Math.abs(ROOM_DIMENSIONS.winMaxY - doorTopY) < 1e-4, 'Window top edge must align flush with door top edge');

  // Substantial ventilation transoms above BOTH window and door (36 cm tall, below ceiling)
  assert.ok(ROOM_VENTILATION_CONFIG.height / UNITS_PER_METER >= 0.34, 'Ventilation transom must be substantial (not tiny holes)');
  assert.ok(ROOM_VENTILATION_CONFIG.minY > ROOM_DIMENSIONS.winMaxY, 'Vent sits cleanly above aligned window/door head');
  assert.ok(ROOM_VENTILATION_CONFIG.maxY < ROOM_DIMENSIONS.ceilingY, 'Vent fits cleanly under room ceiling');
  assert.ok(ROOM_VENTILATION_CONFIG.slatCount >= 3, 'Vent should feature bold multi-slat louvers');

  // Corner modern area carpet (karpet modern): 95x130cm beside right edge of rear door inside room, clear of chair
  assert.ok(doorCornerMat.x - doorCornerMat.width * 0.5 > rearDoor.x + rearDoor.width * 0.5, 'Carpet sits beside right side of door');
  assert.ok(doorCornerMat.x + doorCornerMat.width * 0.5 < ROOM_DIMENSIONS.rightWallX);
  assert.ok(doorCornerMat.z + doorCornerMat.depth * 0.5 < ROOM_DIMENSIONS.rearWallZ);
  assert.ok(doorCornerMat.z - doorCornerMat.depth * 0.5 > chair.z + chair.seatD * 0.5, 'Carpet stays clear of chair');
  assert.ok(Math.abs(doorCornerMat.width / UNITS_PER_METER - 0.95) < 0.02);
  assert.ok(Math.abs(doorCornerMat.depth / UNITS_PER_METER - 1.3) < 0.02);

  // Simple 4-book shelf in the front-left corner, holding the 4 real book types
  const { bookshelf } = ROOM_FURNITURE_LAYOUT;
  const { getRemainingShelfBookIds, SHELF_BOOK_ORDER } = await import('./roomEnvironment.ts');
  assert.ok(bookshelf.x + bookshelf.width * 0.5 < -ROOM_DIMENSIONS.deskW * 0.5, 'Bookshelf sits cleanly to the left of the desk');
  assert.ok(bookshelf.x - bookshelf.width * 0.5 > ROOM_DIMENSIONS.leftWallX, 'Bookshelf clears left wall');
  assert.ok(bookshelf.x - bookshelf.width * 0.5 - ROOM_DIMENSIONS.leftWallX < UNITS_PER_METER * 0.1, 'Bookshelf sits tucked in the left corner');
  assert.ok(bookshelf.z - bookshelf.depth * 0.5 > ROOM_DIMENSIONS.frontWallZ, 'Bookshelf clears front wall');
  assert.ok(Math.abs(bookshelf.depth / UNITS_PER_METER - 0.28) < 0.01, 'Bookshelf Z-depth should match real-world 28 cm standard bookcase depth');
  assert.equal(bookshelf.bookCount, 4, 'Bookshelf holds exactly 4 books');
  assert.ok(ROOM_DIMENSIONS.floorY + bookshelf.height < ROOM_DIMENSIONS.ceilingY);
  for (const id of SHELF_BOOK_ORDER) {
    const remaining = getRemainingShelfBookIds(id);
    assert.equal(remaining.length, 3, 'Taking a book leaves 3 on the shelf');
    assert.ok(!remaining.includes(id), 'Selected book must be the exact one removed from the shelf');
  }
});

test('camera bounds keep 170 cm standing POV height cap, wider angled distance (10.5 u), smooth 36-52 deg FOV, and A4-anchored eraser', async () => {
  const {
    CAMERA_ROOM_BOUNDS,
    REAL_ERASER_DIMENSIONS_M,
    ROOM_DIMENSIONS,
    UNITS_PER_METER,
    computeAdaptiveStandingFov,
    computeStandingPovMaxDistance,
  } = await import('./roomEnvironment.ts');
  assert.equal(CAMERA_ROOM_BOUNDS.minDistance, 1.35);
  assert.equal(CAMERA_ROOM_BOUNDS.maxDistance, 10.5);
  assert.equal(CAMERA_ROOM_BOUNDS.maxStandingHeightM, 1.7);
  assert.equal(CAMERA_ROOM_BOUNDS.baseFov, 36);
  assert.equal(CAMERA_ROOM_BOUNDS.maxWideFov, 52);

  // Straight overhead is capped strictly at 170 cm above floor (~8.04 u from target y = 0.12)
  const overheadMaxDist = computeStandingPovMaxDistance(CAMERA_ROOM_BOUNDS.minPolarAngle, 0.12);
  const overheadHeightM = (0.12 + overheadMaxDist * Math.cos(CAMERA_ROOM_BOUNDS.minPolarAngle) - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER;
  assert.ok(Math.abs(overheadHeightM - 1.7) < 0.01, `Expected overhead height 1.70 m, got ${overheadHeightM}`);

  // Angled standing POV opens out to 10.5 u (~1.22 m) while staying at or below 170 cm
  const angledMaxDist = computeStandingPovMaxDistance(Math.PI / 4, 0.12);
  assert.equal(angledMaxDist, 10.5);
  const angledHeightM = (0.12 + angledMaxDist * Math.cos(Math.PI / 4) - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER;
  assert.ok(angledHeightM <= 1.7 + 1e-6, `Expected angled standing height <= 1.70 m, got ${angledHeightM}`);

  // Adaptive FOV stays locked at 36 deg at/below default writing distance, widens smoothly to 52 deg at max zoom-out
  assert.equal(computeAdaptiveStandingFov(6.3, 6.3, angledMaxDist), 36);
  assert.equal(computeAdaptiveStandingFov(3.0, 6.3, angledMaxDist), 36);
  const midFov = computeAdaptiveStandingFov(8.4, 6.3, angledMaxDist);
  assert.ok(midFov > 36 && midFov < 52);
  assert.equal(computeAdaptiveStandingFov(angledMaxDist, 6.3, angledMaxDist), 52);

  assert.equal(CAMERA_ROOM_BOUNDS.minPolarAngle, 0.03);
  assert.ok(Math.abs((CAMERA_ROOM_BOUNDS.maxPolarAngle * 180) / Math.PI - 89.1) < 1e-6);
  assert.equal(CAMERA_ROOM_BOUNDS.panMargin, 0.92);
  assert.ok(REAL_ERASER_DIMENSIONS_M.rubberW >= 0.018 && REAL_ERASER_DIMENSIONS_M.rubberW <= 0.026);
  assert.ok(REAL_ERASER_DIMENSIONS_M.rubberH >= 0.04 && REAL_ERASER_DIMENSIONS_M.rubberH <= 0.06);
  assert.ok(REAL_ERASER_DIMENSIONS_M.rubberD >= 0.009 && REAL_ERASER_DIMENSIONS_M.rubberD <= 0.014);
  assert.ok(REAL_ERASER_DIMENSIONS_M.sleeveH < REAL_ERASER_DIMENSIONS_M.rubberH);
});

test('desk lamp Forward Kinematics computes exact joint links, world head pose, and dynamic joint articulation', async () => {
  const { DEFAULT_DESK_LAMP_FK, computeDeskLampForwardKinematics } = await import('./bookEngine.ts');
  const fk = computeDeskLampForwardKinematics();

  const d1 = Math.hypot(
    fk.local.elbowPivot.x - fk.local.basePivot.x,
    fk.local.elbowPivot.y - fk.local.basePivot.y,
    fk.local.elbowPivot.z - fk.local.basePivot.z
  );
  const d2 = Math.hypot(
    fk.local.wristPivot.x - fk.local.elbowPivot.x,
    fk.local.wristPivot.y - fk.local.elbowPivot.y,
    fk.local.wristPivot.z - fk.local.elbowPivot.z
  );
  const dMouth = Math.hypot(
    fk.local.mouthCenter.x - fk.local.wristPivot.x,
    fk.local.mouthCenter.y - fk.local.wristPivot.y,
    fk.local.mouthCenter.z - fk.local.wristPivot.z
  );
  assert.ok(Math.abs(d1 - DEFAULT_DESK_LAMP_FK.lowerArmLength) < 1e-6);
  assert.ok(Math.abs(d2 - DEFAULT_DESK_LAMP_FK.upperArmLength) < 1e-6);
  assert.ok(Math.abs(dMouth - DEFAULT_DESK_LAMP_FK.wristToMouthOffset) < 1e-6);

  assert.ok(Math.abs(fk.local.elbowPivot.x - -0.3) < 0.005);
  assert.ok(Math.abs(fk.local.elbowPivot.y - 1.05) < 0.005);
  assert.ok(Math.abs(fk.local.wristPivot.x - 0.68) < 0.005);
  assert.ok(Math.abs(fk.local.wristPivot.y - 2.12) < 0.005);

  const tiltDeg = (Math.acos(-fk.world.beamDir.y) * 180) / Math.PI;
  assert.ok(Math.abs(tiltDeg - 29) < 1e-3, `Expected 29 deg FK beam tilt, got ${tiltDeg}`);

  const turned = computeDeskLampForwardKinematics({
    yawRad: DEFAULT_DESK_LAMP_FK.yawRad + 0.35,
    elbowPitchRad: DEFAULT_DESK_LAMP_FK.elbowPitchRad + 0.15,
  });
  assert.ok(Math.hypot(turned.world.mouthCenter.x - fk.world.mouthCenter.x, turned.world.mouthCenter.z - fk.world.mouthCenter.z) > 0.25);
  assert.ok(turned.world.beamDir.z > fk.world.beamDir.z);
});

test('vector-algebra SpotLight conic intersection satisfies exact cone equation around full ellipse perimeter', async () => {
  const {
    computeDeskLampForwardKinematics,
    computeDeskLampConicSpotRig,
    evaluateSpotConeVectorContainsPoint,
    getDeskLampFlashlightConfig,
  } = await import('./bookEngine.ts');

  const fk = computeDeskLampForwardKinematics();
  const cfg = getDeskLampFlashlightConfig('night');
  const deskY = fk.params.baseOrigin.y;
  const rig = computeDeskLampConicSpotRig(
    fk.world.mouthCenter,
    fk.world.beamDir,
    fk.world.mouthRadius,
    deskY,
    cfg.divergenceRad,
    0.96
  );

  const conic = rig.deskConic;
  assert.ok(conic.radiusMajor > conic.radiusMinor, 'Tilted cone must intersect desk as an ellipse with a > b');
  assert.ok(conic.eccentricity > 0.3 && conic.eccentricity < 0.7);
  assert.ok(conic.radiusMinor > rig.effectiveMouthRadiusWorld * 1.6);

  const ux = Math.cos(conic.azimuthRad);
  const uz = Math.sin(conic.azimuthRad);
  const wx = -uz;
  const wz = ux;
  const perimeterPts = [
    conic.nearHitPoint,
    conic.farHitPoint,
    { x: conic.centerX + wx * conic.radiusMinor, y: deskY, z: conic.centerZ + wz * conic.radiusMinor },
    { x: conic.centerX - wx * conic.radiusMinor, y: deskY, z: conic.centerZ - wz * conic.radiusMinor },
  ];
  for (const pt of perimeterPts) {
    const evalCone = evaluateSpotConeVectorContainsPoint(
      rig.coneApexWorld,
      fk.world.beamDir,
      rig.spotAngleRad,
      pt,
      1e-5
    );
    assert.ok(Math.abs(evalCone.cosAngle - evalCone.cosLimit) < 1e-4, `Perimeter point must sit on exact cone boundary: ${evalCone.cosAngle} vs ${evalCone.cosLimit}`);
  }

  const axisEval = evaluateSpotConeVectorContainsPoint(rig.coneApexWorld, fk.world.beamDir, rig.spotAngleRad, rig.spotTargetWorld);
  assert.ok(Math.abs(axisEval.cosAngle - 1.0) < 1e-6);
  assert.ok(axisEval.insideOrOn);
});

test('desk lamp SpotLight distance cuts off past desk edge and strictly before chair and floor', async () => {
  const {
    computeDeskLampForwardKinematics,
    computeDeskLampConicSpotRig,
    computeDeskLampBoundedSpotDistance,
    getDeskLampFlashlightConfig,
  } = await import('./bookEngine.ts');
  const { ROOM_DIMENSIONS } = await import('./roomEnvironment.ts');

  const fk = computeDeskLampForwardKinematics();
  const cfg = getDeskLampFlashlightConfig('night');
  const deskY = 0.016;
  const rig = computeDeskLampConicSpotRig(
    fk.world.mouthCenter,
    fk.world.beamDir,
    fk.world.mouthRadius,
    deskY,
    cfg.divergenceRad,
    0.96,
    ROOM_DIMENSIONS.floorY
  );

  const floorSlantDist = (ROOM_DIMENSIONS.floorY - rig.coneApexWorld.y) / fk.world.beamDir.y;
  const explicit = computeDeskLampBoundedSpotDistance(
    rig.maxDeskSlantDist,
    ROOM_DIMENSIONS.floorY,
    rig.coneApexWorld.y,
    fk.world.beamDir.y
  );

  assert.equal(rig.boundedSpotDistance, explicit);
  assert.ok(rig.boundedSpotDistance > rig.maxDeskSlantDist, 'Bounded SpotLight must still fully illuminate the entire desk conic oval');
  assert.ok(rig.boundedSpotDistance < floorSlantDist * 0.85, 'Bounded SpotLight must cut off well before hitting the room floor');
  assert.ok(rig.boundedSpotDistance <= 10.5, 'Bounded SpotLight must stop short of the wooden chair seat under/behind the desk');
});

test('under-desk wall outlet sits cleanly on left bay and rear door switch sits on viewer left (+X) at 1.25 m height', async () => {
  const { ROOM_DIMENSIONS, ROOM_FURNITURE_LAYOUT, UNITS_PER_METER } = await import('./roomEnvironment.ts');
  const { wallOutlet, doorLightSwitch, rearDoor } = ROOM_FURNITURE_LAYOUT;

  // Outlet on interior front wall beneath left side of desk, clear of left desk leg (~-0.53 m)
  assert.ok(wallOutlet.x < 0, 'Wall outlet must sit on the left side under the desk');
  assert.ok(wallOutlet.x > -UNITS_PER_METER * 0.48, 'Wall outlet must clear the left desk leg');
  assert.ok(wallOutlet.y < 0 && wallOutlet.y > ROOM_DIMENSIONS.floorY, 'Wall outlet must sit beneath the desk tabletop and above floor');
  assert.ok(Math.abs(wallOutlet.z - (ROOM_DIMENSIONS.frontWallZ + UNITS_PER_METER * 0.025)) < 1e-4, 'Wall outlet must mount flush on interior front wall');

  // Switch on viewer's left side of rear door (+X when facing +Z door from inside room)
  assert.ok(doorLightSwitch.x - doorLightSwitch.width * 0.5 > rearDoor.x + rearDoor.width * 0.5, 'Door light switch must sit clear on the viewer-left (+X) side of the rear door');
  assert.ok(Math.abs((doorLightSwitch.y - ROOM_DIMENSIONS.floorY) / UNITS_PER_METER - 1.25) < 0.02, 'Door light switch should sit at ergonomic 1.25 m height');
  assert.ok(Math.abs(doorLightSwitch.z - (ROOM_DIMENSIONS.rearWallZ - UNITS_PER_METER * 0.025)) < 1e-4, 'Door light switch must mount flush on interior rear wall');
});

test('rear door 4-panel tile layout maintains symmetric rails/stiles, original 1.8 cm reveal margin, and frames handle cleanly inside lock rail', async () => {
  const { computeRearDoorPanelLayout, UNITS_PER_METER } = await import('./roomEnvironment.ts');
  const leafW = 0.702 * UNITS_PER_METER;
  const leafH = 1.968 * UNITS_PER_METER;
  const leafBottomY = 0.006 * UNITS_PER_METER;
  const layout = computeRearDoorPanelLayout(leafW, leafH, leafBottomY);

  const [uL, uR] = layout.upperPanels;
  const [lL, lR] = layout.lowerPanels;

  // Horizontal symmetry around center line x = 0
  assert.ok(Math.abs(uL.x + uR.x) < 1e-6);
  assert.ok(Math.abs(lL.x + lR.x) < 1e-6);
  assert.equal(uL.width, uR.width);
  assert.equal(lL.width, lR.width);
  assert.ok(uL.width > UNITS_PER_METER * 0.2, 'Panels should be wide enough to look balanced on the door');
  assert.ok(Math.abs(layout.insetMargin / UNITS_PER_METER - 0.018) < 1e-6, 'Preserve original 1.8 cm (3.6 cm total) panel reveal');

  // Outer stiles match on left and right
  const leftEdgeMargin = uL.x - uL.width * 0.5 - -leafW * 0.5;
  const rightEdgeMargin = leafW * 0.5 - (uR.x + uR.width * 0.5);
  assert.ok(Math.abs(leftEdgeMargin - rightEdgeMargin) < 1e-6);
  assert.ok(Math.abs(leftEdgeMargin - layout.sideStileW) < 1e-6);

  // Brass handle backplate (3.2 x 13.2 cm) fits completely inside left stile AND middle lock rail
  const plateW = 0.032 * UNITS_PER_METER;
  const plateH = 0.132 * UNITS_PER_METER;
  assert.ok(layout.handleX - plateW * 0.5 > -leafW * 0.5, 'Handle must clear left door edge');
  assert.ok(layout.handleX + plateW * 0.5 < uL.x - uL.width * 0.5, 'Handle must clear upper/lower panel edge');
  assert.ok(layout.handleY - plateH * 0.5 > lL.y + lL.height * 0.5, 'Handle plate must clear top of lower panel');
  assert.ok(layout.handleY + plateH * 0.5 < uL.y - uL.height * 0.5, 'Handle plate must clear bottom of upper panel');

  // Balanced upper vs lower classic proportions
  assert.ok(layout.upperPanelHeight > layout.lowerPanelHeight);
  assert.ok(layout.bottomRailH > layout.topRailH);
  assert.ok(Math.abs(uL.y + uL.height * 0.5 - (leafBottomY + leafH - layout.topRailH)) < 1e-6);
  assert.ok(Math.abs(lL.y - lL.height * 0.5 - (leafBottomY + layout.bottomRailH)) < 1e-6);
});

test('dirty-rect merge, texSubImage2D Y-flip mapping, and non-shrinking patch canvas sizing stay exact', () => {
  const r1 = mergeDirtyRect(null, 100, 200, 140, 220, 5, 832, 1148);
  assert.deepEqual(r1, { minX: 95, minY: 195, maxX: 145, maxY: 225 });

  // Union clamps cleanly to canvas bounds
  const r2 = mergeDirtyRect(r1, -20, 1140, 160, 1200, 10, 832, 1148);
  assert.deepEqual(r2, { minX: 0, minY: 195, maxX: 170, maxY: 1148 });

  // Degenerate zero-area rectangle leaves existing rect intact
  assert.deepEqual(mergeDirtyRect(r1, -50, -50, -40, -40, 2, 832, 1148), r1);

  // Small stroke uses sub-image with Y flipped to bottom-origin WebGL texture space
  const sub = computeTexSubImageRegion(r1!, 832, 1148);
  assert.equal(sub.useSubImage, true);
  assert.equal(sub.x, 95);
  assert.equal(sub.y, 1148 - 225);
  assert.equal(sub.w, 50);
  assert.equal(sub.h, 30);

  // Huge update falls back to full texture upload
  const full = computeTexSubImageRegion({ minX: 0, minY: 0, maxX: 700, maxY: 900 }, 832, 1148);
  assert.equal(full.useSubImage, false);

  // Patch canvas only grows in step buckets and never shrinks
  assert.equal(nextPatchCanvasSize(0, 32, 128), 128);
  assert.equal(nextPatchCanvasSize(128, 90, 128), 128);
  assert.equal(nextPatchCanvasSize(128, 200, 128), 256);
  assert.equal(nextPatchCanvasSize(256, 40, 128), 256);
});

test('desk lamp SpotLight shadow near plane clears shade mouth, wrist, and 3-bar arm while keeping book/desk shadows', async () => {
  const {
    computeDeskLampForwardKinematics,
    computeDeskLampConicSpotRig,
    getDeskLampFlashlightConfig,
  } = await import('./bookEngine.ts');

  const lampScale = (0.38 * (2.55 / 0.297)) / 1.85;
  const blotterH = 0.016;
  const fk = computeDeskLampForwardKinematics({
    baseOrigin: { x: -3.85, y: blotterH, z: -1.12 },
    lampScale,
  });
  const cfg = getDeskLampFlashlightConfig('night');
  const rig = computeDeskLampConicSpotRig(
    fk.world.mouthCenter,
    fk.world.beamDir,
    0.365 * lampScale,
    blotterH,
    cfg.divergenceRad,
    0.96,
    -6.4394
  );

  const depthAlongBeam = (p: { x: number; y: number; z: number }) =>
    (p.x - rig.coneApexWorld.x) * fk.world.beamDir.x +
    (p.y - rig.coneApexWorld.y) * fk.world.beamDir.y +
    (p.z - rig.coneApexWorld.z) * fk.world.beamDir.z;

  const wristDepth = depthAlongBeam(fk.world.wristPivot);
  const mouthDepth = depthAlongBeam(fk.world.mouthCenter);
  const lipBottomDepth = mouthDepth + 0.011 * lampScale;
  const bookSurfaceDepth = depthAlongBeam({ x: -1.0, y: 0.28, z: 0.0 });
  const deskCenterDepth = depthAlongBeam({ x: rig.deskConic.centerX, y: blotterH, z: rig.deskConic.centerZ });

  // Shadow near plane must sit strictly past the lowest point of the lamp head lip ring, wrist, and 3-bar upper arm
  assert.ok(rig.shadowCameraNear > wristDepth + 0.5, 'Shadow near plane must clear wrist joint & upper arm bars');
  assert.ok(rig.shadowCameraNear > lipBottomDepth, 'Shadow near plane must clear bottom edge of shade lip ring');

  // Shadow near plane must remain well in front of the book and desk surface so real object shadows still render
  assert.ok(rig.shadowCameraNear < bookSurfaceDepth - 2.0, 'Shadow near plane must preserve book shadows');
  assert.ok(rig.shadowCameraNear < deskCenterDepth - 2.5, 'Shadow near plane must preserve desk surface shadows');
  assert.ok(rig.boundedSpotDistance > rig.maxDeskSlantDist, 'Spot distance must still cover the full desk oval');
});

test('stripSpotAndPointLightsFromLightsChunk removes direct SpotLight and PointLight blocks while keeping directional and hemi lighting', async () => {
  const { stripSpotAndPointLightsFromLightsChunk } = await import('./bookEngine.ts');

  const multilineSample = [
    'IncidentLight directLight;',
    '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )',
    '  PointLight pointLight;',
    '  #if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0',
    '    PointLightShadow pointLightShadow;',
    '  #endif',
    '  RE_Direct( directLight );',
    '#endif',
    '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )',
    '  SpotLight spotLight;',
    '  #if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )',
    '    directLight.color *= 1.0;',
    '  #elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )',
    '    directLight.color *= 1.0;',
    '  #else',
    '    directLight.color *= 1.0;',
    '  #endif',
    '  #if defined( USE_SHADOWMAP )',
    '    directLight.color *= 1.0;',
    '  #endif',
    '  RE_Direct( directLight );',
    '#endif',
    '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )',
    '  DirectionalLight directionalLight;',
    '#endif',
    '#if ( NUM_HEMI_LIGHTS > 0 ) && defined( RE_IndirectDiffuse )',
    '  HemisphereLight hemiLight;',
    '#endif',
  ].join('\n');

  const strippedMultiline = stripSpotAndPointLightsFromLightsChunk(multilineSample);
  assert.ok(!strippedMultiline.includes('NUM_POINT_LIGHTS'), 'Must strip NUM_POINT_LIGHTS block');
  assert.ok(!strippedMultiline.includes('NUM_SPOT_LIGHTS'), 'Must strip NUM_SPOT_LIGHTS block');
  assert.ok(!strippedMultiline.includes('SpotLight spotLight'), 'Must strip spotLight loop body');
  assert.ok(strippedMultiline.includes('IncidentLight directLight;'), 'Must preserve directLight declaration');
  assert.ok(strippedMultiline.includes('NUM_DIR_LIGHTS'), 'Must keep directional lights for room keyLight/rimLight');
  assert.ok(strippedMultiline.includes('NUM_HEMI_LIGHTS'), 'Must keep hemisphere lights for ambient lighting');

  const minifiedSample = multilineSample.replace(/\s*\n\s*/g, '');
  const strippedMinified = stripSpotAndPointLightsFromLightsChunk(minifiedSample);
  assert.ok(!strippedMinified.includes('NUM_POINT_LIGHTS'), 'Minified: must strip NUM_POINT_LIGHTS');
  assert.ok(!strippedMinified.includes('NUM_SPOT_LIGHTS'), 'Minified: must strip NUM_SPOT_LIGHTS');
  assert.ok(strippedMinified.includes('IncidentLight directLight;'), 'Minified: must preserve directLight');
  assert.ok(strippedMinified.includes('#if ( NUM_DIR_LIGHTS > 0 )'), 'Minified: must preserve NUM_DIR_LIGHTS');
  assert.ok(strippedMinified.includes('#if ( NUM_HEMI_LIGHTS > 0 )'), 'Minified: must preserve NUM_HEMI_LIGHTS');
});




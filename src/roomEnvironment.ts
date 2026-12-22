import { BOOK_SPECS, computeJoinedCasementAngles, getTimeOfDayLightingConfig, type BookTypeId, type TimeOfDayMode } from './bookEngine.ts';

export const SHELF_BOOK_ORDER: readonly BookTypeId[] = ['spiral', 'leather', 'sketchbook', 'pocket'];

export function getRemainingShelfBookIds(activeBookType: BookTypeId): BookTypeId[] {
  return SHELF_BOOK_ORDER.filter((id) => id !== activeBookType);
}

export interface RoomEnvironmentOptions {
  scene: any;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  deskMat: any;
  woodColorTex: any;
  woodBumpTex: any;
  initialBookType?: BookTypeId;
}

// Real-world anchor: standard A4 hardcover leather journal (Jurnal Kulit) has a 29.7 cm page height.
// BOOK_SPECS.leather is 1.85 x 2.55 scene units -> ~21.5 x 29.7 cm page (~23.4 x 31.6 cm closed cover).
export const LEATHER_JOURNAL_REAL_HEIGHT_M = 0.297;
export const UNITS_PER_METER = BOOK_SPECS.leather.pageH / LEATHER_JOURNAL_REAL_HEIGHT_M; // ≈ 8.5859 units/m
const m = (meters: number) => meters * UNITS_PER_METER;

export const CAMERA_ROOM_BOUNDS = {
  minDistance: 1.35, // ~15.7 cm (~16 cm) close-up writing zoom
  maxDistance: 10.5, // ~1.22 m angled standing zoom-out distance from book center
  maxStandingHeightM: 1.7, // 170 cm max camera height above floor (95 cm above desk surface)
  minPolarAngle: 0.03, // ~1.7 deg top-down
  maxPolarAngle: (89.1 * Math.PI) / 180, // 89.1 deg nearly flush with tabletop
  panMargin: 0.92, // ~10.7 cm (~11 cm) pan margin around open book (±33 cm x ±26 cm for open Jurnal Kulit)
  baseFov: 36, // Default writing/reading vertical FOV (unchanged)
  maxWideFov: 52, // Slightly wider standing view FOV (~82 deg horizontal at 16:9) when zoomed out
} as const;

export const REAL_ERASER_DIMENSIONS_M = {
  rubberW: 0.021, // 2.1 cm wide classic rectangular rubber eraser
  rubberH: 0.046, // 4.6 cm tall
  rubberD: 0.011, // 1.1 cm thick
  sleeveH: 0.028, // 2.8 cm protective paper sleeve covering top ~61%
  sleeveWall: 0.0014, // 0.14 cm sleeve wrap thickness
} as const;

export const ROOM_DIMENSIONS = {
  // All architectural dimensions converted from real-world meters using UNITS_PER_METER (anchored to Jurnal Kulit A4)
  floorY: m(-0.75), // 75 cm standard desk height below tabletop (y = 0)
  ceilingY: m(1.9), // 265 cm ceiling height above floor (room for large ventilation transoms above window & door)
  leftWallX: m(-1.65), // 3.30 m total room width
  rightWallX: m(1.65),
  frontWallZ: m(-0.35), // 5 cm gap behind the 60 cm deep desk (rear edge at -0.30 m)
  rearWallZ: m(2.65), // 3.00 m total room depth
  deskW: m(1.2), // 120 cm wide compact study desk
  deskD: m(0.6), // 60 cm deep study desk
  deskThickness: m(0.028), // 2.8 cm solid oak tabletop
  winHalfW: m(0.5), // 100 cm wide dual-casement window
  winMinY: 0, // Bottom edge of window aligned flush with desk tabletop (y = 0, 75 cm above floor)
  winMaxY: m(1.3), // 205 cm window head above floor (130 cm tall, aligned flush with rear door top edge)
};

export function computeStandingPovMaxDistance(polarAngleRad: number, targetY: number): number {
  const maxY = ROOM_DIMENSIONS.floorY + CAMERA_ROOM_BOUNDS.maxStandingHeightM * UNITS_PER_METER;
  const maxDeltaY = Math.max(0.1, maxY - targetY);
  const cosPolar = Math.max(0.01, Math.cos(Math.max(0, polarAngleRad)));
  return Math.min(CAMERA_ROOM_BOUNDS.maxDistance, maxDeltaY / cosPolar);
}

export function computeAdaptiveStandingFov(currentDist: number, baseDist: number, effectiveMaxDist: number): number {
  const span = effectiveMaxDist - baseDist;
  if (span <= 1e-4 || currentDist <= baseDist) {
    return CAMERA_ROOM_BOUNDS.baseFov;
  }
  const t = Math.min(1, Math.max(0, (currentDist - baseDist) / span));
  const smooth = t * t * (3 - 2 * t);
  return CAMERA_ROOM_BOUNDS.baseFov + (CAMERA_ROOM_BOUNDS.maxWideFov - CAMERA_ROOM_BOUNDS.baseFov) * smooth;
}

export const ROOM_VENTILATION_CONFIG = {
  gapAboveOpening: m(0.07), // 7 cm solid lintel band between window/door head and ventilation transom
  height: m(0.36), // 36 cm tall substantial ventilation opening (not tiny holes)
  minY: m(1.37), // 212 cm above floor (aligned identically for front window vent & rear door vent)
  maxY: m(1.73), // 248 cm above floor (17 cm clean wall header below 265 cm ceiling)
  slatCount: 4, // 4 deep angled horizontal louver slats with generous airflow gaps
} as const;

export const ROOM_FURNITURE_LAYOUT = {
  chair: {
    x: m(0),
    z: m(0.58), // Front edge sits at 0.36 m (clear of desk edge 0.30 m) and well behind default camera (2.85 u)
    seatW: m(0.44), // 44 cm seat width
    seatD: m(0.44), // 44 cm seat depth
    seatY: m(-0.3), // 45 cm seat height above floor (-0.75 m)
    backTopY: m(0.2), // 95 cm total chair height above floor (raised solid-wood backrest)
  },
  wardrobe: {
    x: m(1.15), // Right corner (left edge 0.70 m, 10 cm clear of desk right edge 0.60 m)
    z: m(-0.1), // Flush near front wall (-0.35 m)
    width: m(0.9), // 90 cm wide dark-brown glass cabinet
    depth: m(0.45), // 45 cm cabinet depth
    height: m(1.9), // 190 cm cabinet height
  },
  rearDoor: {
    x: m(0), // Centered directly opposite window (x = 0)
    z: ROOM_DIMENSIONS.rearWallZ - m(0.022), // Flush on interior face of rear wall
    width: m(0.86), // 86 cm outer doorway frame (~76 cm leaf)
    height: m(2.05), // 205 cm outer doorway height (~200 cm leaf)
  },
  doorCornerMat: {
    x: m(1.06), // Woven area rug / karpet placed beside the right edge of the rear door (+X corner)
    z: m(1.9), // Near rear wall inside the room, clear of chair back (0.80 m)
    width: m(0.95), // 95 cm wide woven carpet
    depth: m(1.3), // 130 cm long woven carpet
    thickness: m(0.01), // 1.0 cm soft woven pile resting flush on floorY
  },
  bookshelf: {
    x: m(-1.42), // Front-left corner (left edge -1.61 m, 4 cm clear of left wall -1.65 m)
    z: m(-0.18), // Rear edge stays at -0.32 m (0.5 cm clear of interior front wall -0.325 m)
    width: m(0.38), // 38 cm compact simple shelf sized for the 4 book types
    depth: m(0.28), // 28 cm real-world standard bookcase Z-depth (fits deepest 24.9 cm spiral book cleanly)
    height: m(0.84), // 84 cm tall (plenty of headroom for tallest 32.5 cm sketchbook)
    bookCount: 4, // Holds the 4 app book types (spiral, leather, sketchbook, pocket)
  },
  wallOutlet: {
    x: m(-0.4), // Under the left side of the desk, clear of left desk leg (-0.531 m)
    y: m(-0.75) + m(0.36), // 36 cm above floor, visible under left bay of desk
    z: ROOM_DIMENSIONS.frontWallZ + m(0.025), // Flush on interior face of front wall
    width: m(0.155), // 15.5 cm dual Schuko faceplate width
    height: m(0.088), // 8.8 cm faceplate height
    depth: m(0.018), // 1.8 cm raised bevel body
  },
  doorLightSwitch: {
    x: m(0.57), // Left side of rear door when standing inside room facing door (+X = viewer's left)
    y: m(-0.75) + m(1.25), // 125 cm above floor (ergonomic Indonesian wall switch height)
    z: ROOM_DIMENSIONS.rearWallZ - m(0.025), // Flush on interior face of rear wall facing -Z
    width: m(0.086), // 8.6 cm square switch plate
    height: m(0.086),
    depth: m(0.014),
  },
} as const;

export interface RearDoorPanelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RearDoorPanelLayout {
  sideStileW: number;
  centerMullionW: number;
  topRailH: number;
  bottomRailH: number;
  lockRailH: number;
  lockRailCenterY: number;
  handleX: number;
  handleY: number;
  panelWidth: number;
  upperPanelHeight: number;
  lowerPanelHeight: number;
  insetMargin: number;
  upperPanels: [RearDoorPanelRect, RearDoorPanelRect];
  lowerPanels: [RearDoorPanelRect, RearDoorPanelRect];
}

export function computeRearDoorPanelLayout(
  leafW: number,
  leafH: number,
  leafBottomY: number
): RearDoorPanelLayout {
  const sideStileW = m(0.095); // 9.5 cm outer side stiles
  const centerMullionW = m(0.058); // 5.8 cm center vertical mullion
  const topRailH = m(0.125); // 12.5 cm top rail
  const bottomRailH = m(0.18); // 18.0 cm kick rail
  const lockRailH = m(0.16); // 16.0 cm middle lock rail framing the 13.2 cm handle plate

  const panelWidth = (leafW - sideStileW * 2 - centerMullionW) * 0.5;
  const colOffsetX = panelWidth * 0.5 + centerMullionW * 0.5;

  // Classic ergonomic handle height centered symmetrically inside lock rail (~93 cm above floor)
  const lockRailCenterY = leafBottomY + leafH * 0.46;
  const lockRailBottomY = lockRailCenterY - lockRailH * 0.5;
  const lockRailTopY = lockRailCenterY + lockRailH * 0.5;

  const lowerPanelBottomY = leafBottomY + bottomRailH;
  const lowerPanelHeight = lockRailBottomY - lowerPanelBottomY;
  const lowerPanelCenterY = lowerPanelBottomY + lowerPanelHeight * 0.5;

  const upperPanelTopY = leafBottomY + leafH - topRailH;
  const upperPanelHeight = upperPanelTopY - lockRailTopY;
  const upperPanelCenterY = lockRailTopY + upperPanelHeight * 0.5;

  const insetMargin = m(0.018); // Exact original 3.6 cm total reveal around inset panel
  const handleX = -leafW * 0.5 + sideStileW * 0.5;
  const handleY = lockRailCenterY;

  return {
    sideStileW,
    centerMullionW,
    topRailH,
    bottomRailH,
    lockRailH,
    lockRailCenterY,
    handleX,
    handleY,
    panelWidth,
    upperPanelHeight,
    lowerPanelHeight,
    insetMargin,
    upperPanels: [
      { x: -colOffsetX, y: upperPanelCenterY, width: panelWidth, height: upperPanelHeight },
      { x: colOffsetX, y: upperPanelCenterY, width: panelWidth, height: upperPanelHeight },
    ],
    lowerPanels: [
      { x: -colOffsetX, y: lowerPanelCenterY, width: panelWidth, height: lowerPanelHeight },
      { x: colOffsetX, y: lowerPanelCenterY, width: panelWidth, height: lowerPanelHeight },
    ],
  };
}

function createGrassTextures(THREE: any, maxAnisotropy: number) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#689c49';
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic lawn texture (grass only)
  for (let i = 0; i < 2400; i++) {
    const x = (i * 137) % size;
    const y = (i * 293) % size;
    const shade = i % 3;
    ctx.fillStyle =
      shade === 0 ? 'rgba(132, 178, 86, 0.34)' : shade === 1 ? 'rgba(72, 120, 48, 0.28)' : 'rgba(116, 162, 74, 0.25)';
    ctx.fillRect(x, y, 3, 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 13);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFloorWoodTexture(THREE: any, maxAnisotropy: number) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#7e5d40';
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const pH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * pH;
    const shift = ((i * 17) % 12) - 6;
    ctx.fillStyle = `rgb(${124 + shift}, ${92 + shift}, ${64 + shift})`;
    ctx.fillRect(0, y, size, pH);
    ctx.fillStyle = 'rgba(38, 22, 12, 0.36)';
    ctx.fillRect(0, y, size, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6.8, 6.2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCarpetTexture(THREE: any, maxAnisotropy: number) {
  const w = 512;
  const h = 704;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Clean modern oatmeal / warm greige woven base
  ctx.fillStyle = '#d3cdc3';
  ctx.fillRect(0, 0, w, h);

  // Subtle modern low-pile flat-weave heather base
  for (let i = 0; i < 6500; i++) {
    const x = (i * 197 + 13) % w;
    const y = (i * 313 + 29) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,247,0.08)' : 'rgba(62,58,54,0.05)';
    ctx.fillRect(x, y, 2, 3);
  }

  // Soft muted sage-slate architectural rectangle in upper-right quadrant
  ctx.fillStyle = '#7e8c88';
  ctx.beginPath();
  ctx.roundRect(w * 0.34, h * 0.08, w * 0.56, h * 0.42, 42);
  ctx.fill();

  // Warm sand / taupe rounded pill accent on lower-right
  ctx.fillStyle = '#b4a594';
  ctx.beginPath();
  ctx.roundRect(w * 0.46, h * 0.56, w * 0.44, h * 0.32, 90);
  ctx.fill();

  // Bold matte charcoal sweeping quarter-arch anchor on left side
  ctx.fillStyle = '#36393e';
  ctx.beginPath();
  ctx.moveTo(w * 0.09, h * 0.92);
  ctx.lineTo(w * 0.09, h * 0.36);
  ctx.arc(w * 0.09, h * 0.36, w * 0.46, -Math.PI * 0.5, 0, false);
  ctx.lineTo(w * 0.55, h * 0.92);
  ctx.closePath();
  ctx.fill();

  // Clean cream cutout arch layered inside the charcoal mass
  ctx.fillStyle = '#d3cdc3';
  ctx.beginPath();
  ctx.moveTo(w * 0.21, h * 0.92);
  ctx.lineTo(w * 0.21, h * 0.58);
  ctx.arc(w * 0.34, h * 0.58, w * 0.13, Math.PI, 0, false);
  ctx.lineTo(w * 0.47, h * 0.92);
  ctx.closePath();
  ctx.fill();

  // Crisp minimalist architectural linework balancing both zones
  ctx.strokeStyle = '#2b2d31';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.31, w * 0.17, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ede9e1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.21);
  ctx.quadraticCurveTo(w * 0.48, h * 0.14, w * 0.84, h * 0.26);
  ctx.stroke();

  ctx.strokeStyle = '#36393e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.56, h * 0.72);
  ctx.lineTo(w * 0.82, h * 0.72);
  ctx.stroke();

  // Fine horizontal low-pile loom texture overlay
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(28,28,30,0.038)';
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = 'rgba(28,28,30,0.02)';
    ctx.fillRect(x, 0, 1, h);
  }

  // Subtle dark tailored hem border line
  ctx.strokeStyle = 'rgba(54, 57, 62, 0.28)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSkyBackdropTexture(THREE: any, mode: TimeOfDayMode) {
  const c = document.createElement('canvas');
  c.width = mode === 'night' ? 1024 : 64;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (mode === 'night') {
    grad.addColorStop(0.0, '#040813');
    grad.addColorStop(0.45, '#0b152a');
    grad.addColorStop(0.74, '#13223e');
    grad.addColorStop(1.0, '#101c2d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, 512);

    for (let i = 0; i < 360; i++) {
      const sx = (i * 263 + 47) % c.width;
      const sy = (i * 131 + 23) % 330;
      const alpha = 0.35 + ((i * 37) % 60) / 100;
      const size = i % 11 === 0 ? 2 : 1;
      ctx.fillStyle = `rgba(232, 240, 255, ${alpha.toFixed(2)})`;
      ctx.fillRect(sx, sy, size, size);
    }
  } else {
    grad.addColorStop(0.0, '#74bae8');
    grad.addColorStop(0.5, '#a9d7f5');
    grad.addColorStop(0.75, '#dceefa');
    grad.addColorStop(1.0, '#cce2c6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cloneRepeatTex(tex: any, rx: number, ry: number) {
  const c = tex.clone();
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

function buildCasementSash(
  THREE: any,
  side: -1 | 1,
  sashW: number,
  sashH: number,
  sashMat: any,
  glassMat: any,
  handleMat: any,
  isSoftwareGl: boolean
) {
  // Pivot sits at outer jamb (x = 0 local); leaf extends inward along dirX (+1 for left sash, -1 for right sash)
  const pivot = new THREE.Group();
  const dirX = side < 0 ? 1 : -1;
  const midX = dirX * (sashW * 0.5);
  const railThick = m(0.022);
  const depth = m(0.02);

  const outerStile = new THREE.Mesh(new THREE.BoxGeometry(railThick, sashH, depth), sashMat);
  outerStile.position.set(dirX * (railThick * 0.5), 0, 0);
  outerStile.castShadow = !isSoftwareGl;

  const innerStile = new THREE.Mesh(new THREE.BoxGeometry(railThick, sashH, depth), sashMat);
  innerStile.position.set(dirX * (sashW - railThick * 0.5), 0, 0);
  innerStile.castShadow = !isSoftwareGl;

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(sashW, railThick, depth), sashMat);
  topRail.position.set(midX, sashH * 0.5 - railThick * 0.5, 0);
  topRail.castShadow = !isSoftwareGl;

  const bottomRail = new THREE.Mesh(new THREE.BoxGeometry(sashW, railThick, depth), sashMat);
  bottomRail.position.set(midX, -sashH * 0.5 + railThick * 0.5, 0);
  bottomRail.castShadow = !isSoftwareGl;

  pivot.add(outerStile, innerStile, topRail, bottomRail);

  // Slim grid mullions inside the vertical sash (2 columns x 4 panes)
  const innerSpanW = sashW - railThick * 2;
  const innerSpanH = sashH - railThick * 2;
  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(m(0.012), innerSpanH, m(0.013)), sashMat);
  vMullion.position.set(midX, 0, 0);
  pivot.add(vMullion);

  for (const frac of [-0.25, 0, 0.25]) {
    const hMullion = new THREE.Mesh(new THREE.BoxGeometry(innerSpanW, m(0.012), m(0.013)), sashMat);
    hMullion.position.set(midX, innerSpanH * frac, 0);
    pivot.add(hMullion);
  }

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(innerSpanW, innerSpanH), glassMat);
  glass.position.set(midX, 0, 0);
  pivot.add(glass);

  // Metallic handle mounted on inner stile facing room (+Z)
  const handleBase = new THREE.Mesh(new THREE.BoxGeometry(m(0.009), m(0.044), m(0.009)), handleMat);
  handleBase.position.set(dirX * (sashW - railThick * 0.5), m(-0.12), depth * 0.5 + m(0.0045));
  const handleLever = new THREE.Mesh(new THREE.BoxGeometry(m(0.007), m(0.038), m(0.016)), handleMat);
  handleLever.position.set(dirX * (sashW - railThick * 0.5), m(-0.132), depth * 0.5 + m(0.014));
  pivot.add(handleBase, handleLever);

  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(sashW, sashH, m(0.05)),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.set(midX, 0, 0);
  hitMesh.userData.isWindowToggle = true;
  pivot.add(hitMesh);

  return { pivot, hitMesh };
}

export function createRoomEnvironment(THREE: any, opts: RoomEnvironmentOptions) {
  const { scene, isSoftwareGl, maxAnisotropy, deskMat, woodColorTex, woodBumpTex } = opts;
  const root = new THREE.Group();
  root.name = 'RoomEnvironmentRoot';

  const {
    floorY,
    ceilingY,
    leftWallX,
    rightWallX,
    frontWallZ,
    rearWallZ,
    deskW,
    deskD,
    deskThickness,
    winHalfW,
    winMinY,
    winMaxY,
  } = ROOM_DIMENSIONS;

  const roomW = rightWallX - leftWallX;
  const roomD = rearWallZ - frontWallZ;
  const roomH = ceilingY - floorY;
  const roomCenterZ = (frontWallZ + rearWallZ) * 0.5;
  const wallCenterY = (floorY + ceilingY) * 0.5;

  // Oak wood grain repeat matched to real-world 120 x 60 cm tabletop at A4 scale
  woodColorTex.repeat.set(1.66, 0.94);
  woodBumpTex.repeat.set(1.66, 0.94);

  const legWoodColor = cloneRepeatTex(woodColorTex, 0.5, 1.4);
  const legWoodBump = cloneRepeatTex(woodBumpTex, 0.5, 1.4);
  const tableFrameMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: legWoodColor,
    bumpMap: legWoodBump,
    bumpScale: 0.013,
    roughness: 0.56,
    metalness: 0.04,
  });

  // =========================================================================
  // 1. REAL-WORLD WOODEN DESK (120 x 60 x 75 cm) + UNDER-DESK STORAGE RACK
  // =========================================================================
  const tableGroup = new THREE.Group();
  tableGroup.name = 'RectangularDesk';

  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(deskW, deskThickness, deskD), deskMat);
  topSlab.position.set(0, -deskThickness * 0.5, 0);
  topSlab.receiveShadow = true;
  topSlab.castShadow = !isSoftwareGl;
  tableGroup.add(topSlab);

  const apronH = m(0.06);
  const apronW = deskW - m(0.09);
  const apronD = deskD - m(0.08);
  const apronY = -deskThickness - apronH * 0.5;
  const apronT = m(0.02);

  const frontApron = new THREE.Mesh(new THREE.BoxGeometry(apronW, apronH, apronT), tableFrameMat);
  frontApron.position.set(0, apronY, apronD * 0.5 - apronT * 0.5);
  const backApron = frontApron.clone();
  backApron.position.z = -apronD * 0.5 + apronT * 0.5;
  const leftApron = new THREE.Mesh(new THREE.BoxGeometry(apronT, apronH, apronD - apronT * 2), tableFrameMat);
  leftApron.position.set(-apronW * 0.5 + apronT * 0.5, apronY, 0);
  const rightApron = leftApron.clone();
  rightApron.position.x = apronW * 0.5 - apronT * 0.5;
  tableGroup.add(frontApron, backApron, leftApron, rightApron);

  const legH = -deskThickness - floorY;
  const legW = m(0.048);
  const legGeo = new THREE.BoxGeometry(legW, legH, legW);
  const legOffsets: [number, number][] = [
    [-apronW * 0.5 + legW * 0.5, -apronD * 0.5 + legW * 0.5],
    [apronW * 0.5 - legW * 0.5, -apronD * 0.5 + legW * 0.5],
    [-apronW * 0.5 + legW * 0.5, apronD * 0.5 - legW * 0.5],
    [apronW * 0.5 - legW * 0.5, apronD * 0.5 - legW * 0.5],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, tableFrameMat);
    leg.position.set(lx, floorY + legH * 0.5, lz);
    leg.castShadow = !isSoftwareGl;
    leg.receiveShadow = true;
    tableGroup.add(leg);
  }

  // Under-desk wooden rack: 2-tier open right side rack + slim rear upper shelf (leaves center knee bay clear)
  const rackGroup = new THREE.Group();
  rackGroup.name = 'UnderDeskRack';
  const rackDividerX = m(0.26);
  const rightInnerLegX = apronW * 0.5 - legW * 0.5;
  const rackSpanW = rightInnerLegX - rackDividerX - legW * 0.35;
  const rackCenterX = rackDividerX + rackSpanW * 0.5 + m(0.012);
  const rackD = apronD - m(0.055);

  const innerPostH = -deskThickness - apronH - floorY;
  const innerPostGeo = new THREE.BoxGeometry(m(0.03), innerPostH, m(0.03));
  const rackFrontPost = new THREE.Mesh(innerPostGeo, tableFrameMat);
  rackFrontPost.position.set(rackDividerX, floorY + innerPostH * 0.5, apronD * 0.5 - m(0.036));
  rackFrontPost.castShadow = !isSoftwareGl;
  rackFrontPost.receiveShadow = true;
  const rackBackPost = rackFrontPost.clone();
  rackBackPost.position.z = -apronD * 0.5 + m(0.036);
  rackGroup.add(rackFrontPost, rackBackPost);

  const sideShelfGeo = new THREE.BoxGeometry(rackSpanW, m(0.022), rackD);
  const shelfHeightsY = [floorY + m(0.15), floorY + m(0.4)]; // 15 cm and 40 cm above floor
  for (const sy of shelfHeightsY) {
    const shelf = new THREE.Mesh(sideShelfGeo, tableFrameMat);
    shelf.position.set(rackCenterX, sy, 0);
    shelf.castShadow = !isSoftwareGl;
    shelf.receiveShadow = true;
    rackGroup.add(shelf);
  }
  const rackBackRail = new THREE.Mesh(new THREE.BoxGeometry(rackSpanW, m(0.03), m(0.016)), tableFrameMat);
  rackBackRail.position.set(rackCenterX, floorY + m(0.428), -rackD * 0.5 + m(0.008));
  const rackLowerBackRail = rackBackRail.clone();
  rackLowerBackRail.position.y = floorY + m(0.178);
  rackGroup.add(rackBackRail, rackLowerBackRail);

  // Slim upper under-desk book/tray shelf recessed at rear under apron
  const cubbyW = rackDividerX - (-apronW * 0.5 + legW);
  const cubbyD = m(0.24);
  const cubbyY = -deskThickness - apronH - m(0.085);
  const cubbyCenterX = (-apronW * 0.5 + legW + rackDividerX) * 0.5;
  const cubbyZ = -apronD * 0.5 + cubbyD * 0.5 + m(0.024);
  const cubbyShelf = new THREE.Mesh(new THREE.BoxGeometry(cubbyW, m(0.02), cubbyD), tableFrameMat);
  cubbyShelf.position.set(cubbyCenterX, cubbyY, cubbyZ);
  cubbyShelf.receiveShadow = true;
  const cubbySideBracketGeo = new THREE.BoxGeometry(m(0.02), m(0.085), cubbyD);
  const cubbyLeftBracket = new THREE.Mesh(cubbySideBracketGeo, tableFrameMat);
  cubbyLeftBracket.position.set(-apronW * 0.5 + legW * 0.6, cubbyY + m(0.0425), cubbyZ);
  const cubbyRightBracket = cubbyLeftBracket.clone();
  cubbyRightBracket.position.x = rackDividerX - m(0.01);
  rackGroup.add(cubbyShelf, cubbyLeftBracket, cubbyRightBracket);

  tableGroup.add(rackGroup);
  root.add(tableGroup);

  // =========================================================================
  // 2. PLAIN MATTE GRAY WALLS TOP-TO-BOTTOM + REAL-WORLD DUAL-SASH WINDOW
  // =========================================================================
  const floorTex = createFloorWoodTexture(THREE, maxAnisotropy);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex,
    roughness: 0.78,
    metalness: 0.02,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(roomW + m(0.12), roomD + m(0.12)), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, floorY, roomCenterZ);
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  const plainGrayWallMat = new THREE.MeshStandardMaterial({
    color: 0x464a50,
    roughness: 0.9,
    metalness: 0.0,
  });
  const wallDepth = m(0.05);

  const sideSpanW = rightWallX - winHalfW;
  const openW = winHalfW * 2;
  const lowerH = winMinY - floorY;
  const ventMinY = ROOM_VENTILATION_CONFIG.minY;
  const ventMaxY = ROOM_VENTILATION_CONFIG.maxY;
  const frontMidBandH = ventMinY - winMaxY;
  const frontUpperHeaderH = ceilingY - ventMaxY;

  const frontLeftWall = new THREE.Mesh(new THREE.BoxGeometry(sideSpanW, roomH, wallDepth), plainGrayWallMat);
  frontLeftWall.position.set(leftWallX + sideSpanW * 0.5, wallCenterY, frontWallZ);
  frontLeftWall.receiveShadow = true;

  const frontRightWall = new THREE.Mesh(new THREE.BoxGeometry(sideSpanW, roomH, wallDepth), plainGrayWallMat);
  frontRightWall.position.set(winHalfW + sideSpanW * 0.5, wallCenterY, frontWallZ);
  frontRightWall.receiveShadow = true;

  const frontLowerWall = new THREE.Mesh(new THREE.BoxGeometry(openW, lowerH, wallDepth), plainGrayWallMat);
  frontLowerWall.position.set(0, floorY + lowerH * 0.5, frontWallZ);
  frontLowerWall.receiveShadow = true;

  const frontMidBand = new THREE.Mesh(new THREE.BoxGeometry(openW, frontMidBandH, wallDepth), plainGrayWallMat);
  frontMidBand.position.set(0, winMaxY + frontMidBandH * 0.5, frontWallZ);
  frontMidBand.receiveShadow = true;

  const frontUpperWall = new THREE.Mesh(new THREE.BoxGeometry(openW, frontUpperHeaderH, wallDepth), plainGrayWallMat);
  frontUpperWall.position.set(0, ventMaxY + frontUpperHeaderH * 0.5, frontWallZ);
  frontUpperWall.receiveShadow = true;

  root.add(frontLeftWall, frontRightWall, frontLowerWall, frontMidBand, frontUpperWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallDepth, roomH, roomD), plainGrayWallMat);
  leftWall.position.set(leftWallX, wallCenterY, roomCenterZ);
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallDepth, roomH, roomD), plainGrayWallMat);
  rightWall.position.set(rightWallX, wallCenterY, roomCenterZ);
  rightWall.receiveShadow = true;

  // Rear wall split around the large transom ventilation opening directly above the rear door
  const rearDoorHalfW = ROOM_FURNITURE_LAYOUT.rearDoor.width * 0.5;
  const rearSideSpanW = rightWallX - rearDoorHalfW;
  const rearLowerH = ventMinY - floorY;
  const rearHeaderH = ceilingY - ventMaxY;

  const rearLeftWall = new THREE.Mesh(new THREE.BoxGeometry(rearSideSpanW, roomH, wallDepth), plainGrayWallMat);
  rearLeftWall.position.set(leftWallX + rearSideSpanW * 0.5, wallCenterY, rearWallZ);
  rearLeftWall.receiveShadow = true;

  const rearRightWall = new THREE.Mesh(new THREE.BoxGeometry(rearSideSpanW, roomH, wallDepth), plainGrayWallMat);
  rearRightWall.position.set(rearDoorHalfW + rearSideSpanW * 0.5, wallCenterY, rearWallZ);
  rearRightWall.receiveShadow = true;

  const rearLowerWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_FURNITURE_LAYOUT.rearDoor.width, rearLowerH, wallDepth), plainGrayWallMat);
  rearLowerWall.position.set(0, floorY + rearLowerH * 0.5, rearWallZ);
  rearLowerWall.receiveShadow = true;

  const rearUpperWall = new THREE.Mesh(new THREE.BoxGeometry(ROOM_FURNITURE_LAYOUT.rearDoor.width, rearHeaderH, wallDepth), plainGrayWallMat);
  rearUpperWall.position.set(0, ventMaxY + rearHeaderH * 0.5, rearWallZ);
  rearUpperWall.receiveShadow = true;

  const ceilingMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW + m(0.12), roomD + m(0.12)),
    new THREE.MeshStandardMaterial({ color: 0x555960, roughness: 0.92, metalness: 0.0 })
  );
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, ceilingY, roomCenterZ);

  root.add(leftWall, rightWall, rearLeftWall, rearRightWall, rearLowerWall, rearUpperWall, ceilingMesh);

  // Unified Vertical Double-Casement Window (100 x 115 cm, bottom edge flush with desk top y = 0)
  const winGroup = new THREE.Group();
  winGroup.name = 'JoinedVerticalDualWindow';
  const winH = winMaxY - winMinY;
  const winMidY = (winMinY + winMaxY) * 0.5;
  const frameDepth = wallDepth + m(0.02);

  const outerFrameMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.46, metalness: 0.16 });
  const sashMat = new THREE.MeshStandardMaterial({ color: 0x2d3137, roughness: 0.44, metalness: 0.14 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xc7ccd1, roughness: 0.28, metalness: 0.8 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdcf0ff,
    roughness: 0.08,
    metalness: 0.08,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sillH = m(0.022);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(openW + m(0.07), sillH, wallDepth + m(0.05)), outerFrameMat);
  sill.position.set(0, winMinY + sillH * 0.5, frontWallZ + m(0.015));
  sill.receiveShadow = true;

  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(openW + m(0.04), m(0.026), frameDepth), outerFrameMat);
  topFrame.position.set(0, winMaxY - m(0.008), frontWallZ);

  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(m(0.026), winH, frameDepth), outerFrameMat);
  leftJamb.position.set(-winHalfW + m(0.008), winMidY, frontWallZ);

  const rightJamb = leftJamb.clone();
  rightJamb.position.x = winHalfW - m(0.008);

  winGroup.add(sill, topFrame, leftJamb, rightJamb);

  const sashW = winHalfW - m(0.02);
  const sashH = winH - m(0.048);
  const sashPivotZ = frontWallZ - m(0.024);
  const leftSash = buildCasementSash(THREE, -1, sashW, sashH, sashMat, glassMat, handleMat, isSoftwareGl);
  leftSash.pivot.position.set(-winHalfW + m(0.02), winMidY, sashPivotZ);

  const rightSash = buildCasementSash(THREE, 1, sashW, sashH, sashMat, glassMat, handleMat, isSoftwareGl);
  rightSash.pivot.position.set(winHalfW - m(0.02), winMidY, sashPivotZ);

  winGroup.add(leftSash.pivot, rightSash.pivot);

  const apertureHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(openW, winH, m(0.09)),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  apertureHitMesh.position.set(0, winMidY, frontWallZ - m(0.012));
  apertureHitMesh.userData.isWindowToggle = true;
  winGroup.add(apertureHitMesh);

  root.add(winGroup);

  // Large Recessed Transom Ventilation Opening helper (used above both Window and Rear Door)
  const buildTransomVent = (
    name: string,
    width: number,
    height: number,
    zPos: number,
    frameMat: any,
    slatMat: any,
    facingSign: 1 | -1,
    hasDarkBacking: boolean
  ) => {
    const ventGroup = new THREE.Group();
    ventGroup.name = name;
    ventGroup.position.set(0, (ventMinY + ventMaxY) * 0.5, zPos);

    const fT = m(0.026);
    const fD = wallDepth + m(0.022);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + m(0.036), fT, fD), frameMat);
    topBar.position.y = height * 0.5 - fT * 0.5;
    const botBar = topBar.clone();
    botBar.position.y = -height * 0.5 + fT * 0.5;
    const lBar = new THREE.Mesh(new THREE.BoxGeometry(fT, height, fD), frameMat);
    lBar.position.x = -width * 0.5 + fT * 0.5;
    const rBar = lBar.clone();
    rBar.position.x = width * 0.5 - fT * 0.5;
    const midMullion = new THREE.Mesh(new THREE.BoxGeometry(m(0.024), height - fT * 2, fD * 0.86), frameMat);
    ventGroup.add(topBar, botBar, lBar, rBar, midMullion);

    // Bold angled 3D louver slats spanning wide airflow gaps
    const innerSpanH = height - fT * 2;
    const bayW = (width - fT * 2 - m(0.024)) * 0.5;
    const slatCount = ROOM_VENTILATION_CONFIG.slatCount;
    const slatGeo = new THREE.BoxGeometry(bayW - m(0.004), m(0.011), m(0.068));
    for (const side of [-1, 1] as const) {
      const bayX = side * (m(0.012) + bayW * 0.5);
      for (let i = 0; i < slatCount; i++) {
        const sy = -innerSpanH * 0.5 + ((i + 0.5) / slatCount) * innerSpanH;
        const slat = new THREE.Mesh(slatGeo, slatMat);
        slat.position.set(bayX, sy, 0);
        // Tilt louvers downward toward exterior to allow airflow while blocking direct rain
        slat.rotation.x = facingSign * 0.58;
        slat.castShadow = !isSoftwareGl;
        slat.receiveShadow = true;
        ventGroup.add(slat);
      }
    }

    if (hasDarkBacking) {
      const cavityD = m(0.16);
      const cavityMat = new THREE.MeshStandardMaterial({ color: 0x0f1216, roughness: 0.98, metalness: 0.0, side: THREE.BackSide });
      const cavityBox = new THREE.Mesh(new THREE.BoxGeometry(width - m(0.012), height - m(0.012), cavityD), cavityMat);
      cavityBox.position.z = wallDepth * 0.5 + cavityD * 0.5 - m(0.005);
      ventGroup.add(cavityBox);
    }

    return ventGroup;
  };

  // Large daylight ventilation transom directly above the front window (100 x 36 cm)
  const frontVent = buildTransomVent(
    'FrontWindowVentilation',
    openW,
    ROOM_VENTILATION_CONFIG.height,
    frontWallZ,
    outerFrameMat,
    sashMat,
    1,
    false
  );
  root.add(frontVent);

  function setWindowOpenFactor(factor: number) {
    const { leftRotY, rightRotY } = computeJoinedCasementAngles(factor);
    leftSash.pivot.rotation.y = leftRotY;
    rightSash.pivot.rotation.y = rightRotY;
  }
  setWindowOpenFactor(0);

  // =========================================================================
  // 2B. SIMPLE REAL-WORLD DESK CHAIR, DARK-BROWN GLASS WARDROBE & REAR DOOR
  // =========================================================================
  const createRoundedRectShape = (w: number, h: number, r: number) => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    const rad = Math.min(r, hw * 0.45, hh * 0.45);
    const s = new THREE.Shape();
    s.moveTo(-hw + rad, -hh);
    s.lineTo(hw - rad, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
    s.lineTo(hw, hh - rad);
    s.quadraticCurveTo(hw, hh, hw - rad, hh);
    s.lineTo(-hw + rad, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
    s.lineTo(-hw, -hh + rad);
    s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
    return s;
  };

  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0x2a2523,
    roughness: 0.88,
    metalness: 0.03,
  });

  const cabinetWoodColor = cloneRepeatTex(woodColorTex, 0.9, 1.6);
  const cabinetWoodBump = cloneRepeatTex(woodBumpTex, 0.9, 1.6);
  const darkBrownWoodMat = new THREE.MeshStandardMaterial({
    color: 0x623d2a,
    map: cabinetWoodColor,
    bumpMap: cabinetWoodBump,
    bumpScale: 0.014,
    roughness: 0.48,
    metalness: 0.04,
  });
  const darkBrownTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2c1910,
    roughness: 0.52,
    metalness: 0.06,
  });
  const darkBrownInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x523222,
    map: cabinetWoodColor,
    bumpMap: cabinetWoodBump,
    bumpScale: 0.01,
    roughness: 0.56,
    metalness: 0.03,
  });
  const cabinetGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdff1fc,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
    envMapIntensity: 1.25,
  });
  const doorWoodMat = new THREE.MeshStandardMaterial({
    color: 0x7b523b,
    map: cloneRepeatTex(woodColorTex, 0.95, 1.9),
    bumpMap: cloneRepeatTex(woodBumpTex, 0.95, 1.9),
    bumpScale: 0.012,
    roughness: 0.68,
    metalness: 0.01,
  });
  const doorPanelRecessMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.92,
    metalness: 0.0,
  });
  const brassHandleMat = new THREE.MeshStandardMaterial({
    color: 0xc9a15a,
    roughness: 0.24,
    metalness: 0.88,
  });

  // 1) Sharp Boxy All-Wood Study Chair (no cushions, all sharp 90° box corners; 44 x 44 cm, 45 cm seat, raised 95 cm total backrest)
  const { chair, wardrobe, rearDoor, doorCornerMat, bookshelf } = ROOM_FURNITURE_LAYOUT;
  const chairGroup = new THREE.Group();
  chairGroup.name = 'SimpleDeskChair';
  chairGroup.position.set(chair.x, 0, chair.z);
  chairGroup.rotation.y = 0.04;

  // Solid wooden seat slab with sharp 90° square corners (no bevel/rounding), matching desk oak texture
  const seatSlabThickness = m(0.034);
  const seatSlabGeo = new THREE.BoxGeometry(chair.seatW, seatSlabThickness, chair.seatD);
  const seatSlab = new THREE.Mesh(seatSlabGeo, deskMat);
  seatSlab.position.set(0, chair.seatY - m(0.009), 0); // Top flush at seatY + 0.008 m, bottom seated flush at seatY - 0.026 m
  seatSlab.castShadow = !isSoftwareGl;
  seatSlab.receiveShadow = true;
  chairGroup.add(seatSlab);

  const apronW_c = chair.seatW - m(0.032);
  const apronD_c = chair.seatD - m(0.032);
  const chairApronH = m(0.038);
  const chairApronY = chair.seatY - m(0.026) - chairApronH * 0.5;
  const chairApronT = m(0.016);
  const cFrontApron = new THREE.Mesh(new THREE.BoxGeometry(apronW_c, chairApronH, chairApronT), deskMat);
  cFrontApron.position.set(0, chairApronY, -apronD_c * 0.5 + chairApronT * 0.5);
  const cBackApron = cFrontApron.clone();
  cBackApron.position.z = apronD_c * 0.5 - chairApronT * 0.5;
  const cLeftApron = new THREE.Mesh(new THREE.BoxGeometry(chairApronT, chairApronH, apronD_c - chairApronT * 2), deskMat);
  cLeftApron.position.set(-apronW_c * 0.5 + chairApronT * 0.5, chairApronY, 0);
  const cRightApron = cLeftApron.clone();
  cRightApron.position.x = apronW_c * 0.5 - chairApronT * 0.5;
  chairGroup.add(cFrontApron, cBackApron, cLeftApron, cRightApron);

  const chairLegTopY = chair.seatY - m(0.024);
  const chairLegH = chairLegTopY - floorY;
  const legBoxSize = m(0.038);
  const chairLegGeo = new THREE.BoxGeometry(legBoxSize, chairLegH, legBoxSize);
  const legOffX = apronW_c * 0.5 - legBoxSize * 0.5;
  const legOffZ = apronD_c * 0.5 - legBoxSize * 0.5;
  const chairLegCoords: [number, number][] = [
    [-legOffX, -legOffZ],
    [legOffX, -legOffZ],
    [-legOffX, legOffZ],
    [legOffX, legOffZ],
  ];
  for (const [cx, cz] of chairLegCoords) {
    const leg = new THREE.Mesh(chairLegGeo, deskMat);
    leg.position.set(cx, floorY + chairLegH * 0.5, cz);
    leg.castShadow = !isSoftwareGl;
    leg.receiveShadow = true;
    chairGroup.add(leg);
  }

  const stretcherY = floorY + m(0.145);
  const sideStretcherGeo = new THREE.BoxGeometry(m(0.022), m(0.022), apronD_c - legBoxSize);
  const leftStretcher = new THREE.Mesh(sideStretcherGeo, deskMat);
  leftStretcher.position.set(-legOffX, stretcherY, 0);
  const rightStretcher = leftStretcher.clone();
  rightStretcher.position.x = legOffX;
  const midStretcher = new THREE.Mesh(new THREE.BoxGeometry(apronW_c - legBoxSize, m(0.022), m(0.022)), deskMat);
  midStretcher.position.set(0, stretcherY, m(0.016));
  const rearStretcher = midStretcher.clone();
  rearStretcher.position.z = legOffZ;
  chairGroup.add(leftStretcher, rightStretcher, midStretcher, rearStretcher);

  // Raised all-wood backrest (top at 95 cm from floor, wider upper support slat + lower lumbar rail)
  const backGroup = new THREE.Group();
  backGroup.position.set(0, chair.seatY - m(0.01), legOffZ);
  backGroup.rotation.x = 0.06;
  const backSpanH = chair.backTopY - (chair.seatY - m(0.01));
  const postGeo = new THREE.BoxGeometry(m(0.036), backSpanH, m(0.036));
  const leftPost = new THREE.Mesh(postGeo, deskMat);
  leftPost.position.set(-legOffX, backSpanH * 0.5, 0);
  leftPost.castShadow = !isSoftwareGl;
  const rightPost = leftPost.clone();
  rightPost.position.x = legOffX;

  const backWoodW = chair.seatW - m(0.01);
  const backWoodH = m(0.24);
  const backWood = new THREE.Mesh(new THREE.BoxGeometry(backWoodW, backWoodH, m(0.024)), deskMat);
  backWood.position.set(0, backSpanH - backWoodH * 0.5 - m(0.012), m(0.002));
  backWood.castShadow = !isSoftwareGl;
  backWood.receiveShadow = true;

  const backTopCap = new THREE.Mesh(new THREE.BoxGeometry(backWoodW + m(0.01), m(0.016), m(0.03)), deskMat);
  backTopCap.position.set(0, backSpanH - m(0.004), m(0.002));

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(backWoodW - m(0.06), m(0.042), m(0.02)), deskMat);
  midRail.position.set(0, backSpanH * 0.36, m(0.002));
  midRail.castShadow = !isSoftwareGl;
  midRail.receiveShadow = true;

  backGroup.add(leftPost, rightPost, backWood, backTopCap, midRail);
  chairGroup.add(backGroup);
  root.add(chairGroup);

  // 2) Real-World Dark-Brown Vitrine Wardrobe (90 x 45 x 190 cm, glass doors + glass sides)
  const wardrobeGroup = new THREE.Group();
  wardrobeGroup.name = 'RightCornerWardrobe';
  wardrobeGroup.position.set(wardrobe.x, floorY, wardrobe.z);

  const plinthH = m(0.07);
  const topCapH = m(0.045);
  const bodyH = wardrobe.height - plinthH - topCapH;
  const postT = m(0.04);
  const halfW = wardrobe.width * 0.5;
  const halfD = wardrobe.depth * 0.5;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(wardrobe.width - m(0.028), plinthH, wardrobe.depth - m(0.028)),
    darkBrownTrimMat
  );
  plinth.position.set(0, plinthH * 0.5, 0);
  plinth.castShadow = !isSoftwareGl;
  plinth.receiveShadow = true;

  const baseDeck = new THREE.Mesh(
    new THREE.BoxGeometry(wardrobe.width, m(0.024), wardrobe.depth),
    darkBrownWoodMat
  );
  baseDeck.position.set(0, plinthH + m(0.012), 0);
  baseDeck.receiveShadow = true;

  const topDeck = new THREE.Mesh(
    new THREE.BoxGeometry(wardrobe.width, m(0.028), wardrobe.depth),
    darkBrownWoodMat
  );
  topDeck.position.set(0, wardrobe.height - topCapH - m(0.014), 0);
  topDeck.castShadow = !isSoftwareGl;

  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(wardrobe.width + m(0.04), topCapH, wardrobe.depth + m(0.032)),
    darkBrownTrimMat
  );
  crown.position.set(0, wardrobe.height - topCapH * 0.5, m(0.006));
  crown.castShadow = !isSoftwareGl;

  const backPanel = new THREE.Mesh(
    new THREE.BoxGeometry(wardrobe.width - postT * 0.8, bodyH, m(0.022)),
    darkBrownInteriorMat
  );
  backPanel.position.set(0, plinthH + bodyH * 0.5, -halfD + m(0.011));
  backPanel.receiveShadow = true;

  const postGeoW = new THREE.BoxGeometry(postT, bodyH, postT);
  const postPositions: [number, number][] = [
    [-halfW + postT * 0.5, -halfD + postT * 0.5],
    [halfW - postT * 0.5, -halfD + postT * 0.5],
    [-halfW + postT * 0.5, halfD - postT * 0.5],
    [halfW - postT * 0.5, halfD - postT * 0.5],
  ];
  for (const [px, pz] of postPositions) {
    const post = new THREE.Mesh(postGeoW, darkBrownWoodMat);
    post.position.set(px, plinthH + bodyH * 0.5, pz);
    post.castShadow = !isSoftwareGl;
    post.receiveShadow = true;
    wardrobeGroup.add(post);
  }

  const shelfCount = 4;
  const shelfW = wardrobe.width - postT * 2.1;
  const shelfD = wardrobe.depth - postT * 1.4 - m(0.016);
  const shelfGeo = new THREE.BoxGeometry(shelfW, m(0.02), shelfD);
  for (let i = 1; i <= shelfCount; i++) {
    const sy = plinthH + (bodyH * i) / (shelfCount + 1);
    const shelf = new THREE.Mesh(shelfGeo, darkBrownInteriorMat);
    shelf.position.set(0, sy, m(-0.006));
    shelf.receiveShadow = true;
    wardrobeGroup.add(shelf);
  }

  const sideOpeningH = bodyH - m(0.052);
  const sideOpeningD = wardrobe.depth - postT * 2;
  const sideGlassGeo = new THREE.PlaneGeometry(sideOpeningD, sideOpeningH);
  sideGlassGeo.rotateY(Math.PI / 2);

  const leftSideGlass = new THREE.Mesh(sideGlassGeo, cabinetGlassMat);
  leftSideGlass.position.set(-halfW + postT * 0.5, plinthH + bodyH * 0.5, 0);
  leftSideGlass.renderOrder = 2;

  const rightSideGlass = new THREE.Mesh(sideGlassGeo, cabinetGlassMat);
  rightSideGlass.position.set(halfW - postT * 0.5, plinthH + bodyH * 0.5, 0);
  rightSideGlass.renderOrder = 2;

  const sideMullionGeo = new THREE.BoxGeometry(m(0.017), m(0.017), sideOpeningD);
  const leftSideMidBar = new THREE.Mesh(sideMullionGeo, darkBrownTrimMat);
  leftSideMidBar.position.set(-halfW + postT * 0.5, plinthH + bodyH * 0.5, 0);
  const rightSideMidBar = leftSideMidBar.clone();
  rightSideMidBar.position.x = halfW - postT * 0.5;

  const doorGap = m(0.008);
  const doorOuterW = (wardrobe.width - postT * 2 - doorGap) * 0.5;
  const doorOuterH = bodyH - m(0.052);
  const doorStileW = m(0.034);
  const doorRailH = m(0.034);
  const doorDepth = m(0.018);
  const doorZ = halfD - postT * 0.45;
  const doorCenterY = plinthH + bodyH * 0.5;

  const buildGlassCabinetDoor = (sideSign: -1 | 1) => {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(sideSign * (doorOuterW * 0.5 + doorGap * 0.5), doorCenterY, doorZ);

    const outerVStile = new THREE.Mesh(
      new THREE.BoxGeometry(doorStileW, doorOuterH, doorDepth),
      darkBrownWoodMat
    );
    outerVStile.position.set(sideSign * (doorOuterW * 0.5 - doorStileW * 0.5), 0, 0);
    outerVStile.castShadow = !isSoftwareGl;

    const innerVStile = new THREE.Mesh(
      new THREE.BoxGeometry(doorStileW, doorOuterH, doorDepth),
      darkBrownWoodMat
    );
    innerVStile.position.set(-sideSign * (doorOuterW * 0.5 - doorStileW * 0.5), 0, 0);
    innerVStile.castShadow = !isSoftwareGl;

    const topDoorRail = new THREE.Mesh(
      new THREE.BoxGeometry(doorOuterW - doorStileW * 2, doorRailH, doorDepth),
      darkBrownWoodMat
    );
    topDoorRail.position.set(0, doorOuterH * 0.5 - doorRailH * 0.5, 0);

    const botDoorRail = topDoorRail.clone();
    botDoorRail.position.y = -doorOuterH * 0.5 + doorRailH * 0.5;

    const midDoorBar = new THREE.Mesh(
      new THREE.BoxGeometry(doorOuterW - doorStileW * 2, m(0.015), doorDepth * 0.8),
      darkBrownTrimMat
    );
    midDoorBar.position.set(0, 0, 0);

    const glassPane = new THREE.Mesh(
      new THREE.PlaneGeometry(doorOuterW - doorStileW * 2, doorOuterH - doorRailH * 2),
      cabinetGlassMat
    );
    glassPane.renderOrder = 3;

    const handleX = -sideSign * (doorOuterW * 0.5 - doorStileW * 0.5);
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(m(0.005), m(0.005), m(0.16), 12), brassHandleMat);
    handleBar.position.set(handleX, m(-0.036), doorDepth * 0.5 + m(0.014));
    const standOffGeo = new THREE.CylinderGeometry(m(0.0036), m(0.0036), m(0.016), 10);
    standOffGeo.rotateX(Math.PI / 2);
    const topMount = new THREE.Mesh(standOffGeo, brassHandleMat);
    topMount.position.set(handleX, m(0.032), doorDepth * 0.5 + m(0.007));
    const botMount = topMount.clone();
    botMount.position.y = m(-0.104);

    doorPivot.add(
      outerVStile,
      innerVStile,
      topDoorRail,
      botDoorRail,
      midDoorBar,
      glassPane,
      handleBar,
      topMount,
      botMount
    );
    return doorPivot;
  };

  wardrobeGroup.add(
    plinth,
    baseDeck,
    topDeck,
    crown,
    backPanel,
    leftSideGlass,
    rightSideGlass,
    leftSideMidBar,
    rightSideMidBar,
    buildGlassCabinetDoor(-1),
    buildGlassCabinetDoor(1)
  );
  root.add(wardrobeGroup);

  // 2b) Simple Compact Wooden Bookshelf for 4 Books (left of desk, sharp boxy oak matching desk)
  const shelfGroup = new THREE.Group();
  shelfGroup.name = 'LeftBookShelf';
  shelfGroup.position.set(bookshelf.x, floorY, bookshelf.z);

  const sW = bookshelf.width;
  const sD = bookshelf.depth;
  const sH = bookshelf.height;
  const panelT = m(0.022);
  const backT = m(0.008); // Realistic 8 mm HDF backing panel
  const kickH = m(0.05);
  const midShelfY = m(0.41); // Upper open compartment height ~34.6 cm fits A4/hardcover books cleanly
  const innerShelfW = sW - panelT * 2;
  const innerShelfD = sD - backT;

  const sLeftSide = new THREE.Mesh(new THREE.BoxGeometry(panelT, sH, sD), deskMat);
  sLeftSide.position.set(-sW * 0.5 + panelT * 0.5, sH * 0.5, 0);
  sLeftSide.castShadow = !isSoftwareGl;
  sLeftSide.receiveShadow = true;

  const sRightSide = sLeftSide.clone();
  sRightSide.position.x = sW * 0.5 - panelT * 0.5;

  const sTopBoard = new THREE.Mesh(new THREE.BoxGeometry(innerShelfW, panelT, sD), deskMat);
  sTopBoard.position.set(0, sH - panelT * 0.5, 0);
  sTopBoard.castShadow = !isSoftwareGl;
  sTopBoard.receiveShadow = true;

  const sBottomBoard = new THREE.Mesh(new THREE.BoxGeometry(innerShelfW, panelT, sD), deskMat);
  sBottomBoard.position.set(0, kickH + panelT * 0.5, 0);
  sBottomBoard.castShadow = !isSoftwareGl;
  sBottomBoard.receiveShadow = true;

  const sKickPlate = new THREE.Mesh(new THREE.BoxGeometry(innerShelfW, kickH, m(0.018)), deskMat);
  sKickPlate.position.set(0, kickH * 0.5, sD * 0.5 - m(0.022));
  sKickPlate.receiveShadow = true;

  const sMidBoard = new THREE.Mesh(new THREE.BoxGeometry(innerShelfW, panelT, innerShelfD), deskMat);
  sMidBoard.position.set(0, midShelfY + panelT * 0.5, backT * 0.5);
  sMidBoard.castShadow = !isSoftwareGl;
  sMidBoard.receiveShadow = true;

  const sBackPanel = new THREE.Mesh(new THREE.BoxGeometry(innerShelfW, sH - kickH - panelT, backT), deskMat);
  sBackPanel.position.set(0, kickH + (sH - kickH - panelT) * 0.5, -sD * 0.5 + backT * 0.5);
  sBackPanel.receiveShadow = true;

  shelfGroup.add(sLeftSide, sRightSide, sTopBoard, sBottomBoard, sKickPlate, sMidBoard, sBackPanel);

  // Mount point for the EXACT 4 real closed 3D desk book models (injected from index.html via mountShelfBooks)
  const upperShelfTopY = midShelfY + panelT;
  const shelfFrontEdgeZ = sD * 0.5 - m(0.016);
  const shelfBooksGroup = new THREE.Group();
  shelfBooksGroup.name = 'ShelfBooksMount';
  shelfBooksGroup.position.set(0, upperShelfTopY, shelfFrontEdgeZ);
  shelfGroup.add(shelfBooksGroup);

  const shelfBooksByType: Partial<Record<BookTypeId, any>> = {};
  let currentActiveBookType: BookTypeId = opts.initialBookType ?? 'leather';

  function mountShelfBooks(models: Record<BookTypeId, any>) {
    while (shelfBooksGroup.children.length > 0) {
      shelfBooksGroup.remove(shelfBooksGroup.children[0]);
    }
    const widths: number[] = [];
    const prepared: Array<{ id: BookTypeId; wrapper: any; width: number }> = [];
    for (const id of SHELF_BOOK_ORDER) {
      const obj = models[id];
      if (!obj) continue;
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj);
      const width = Math.max(0.01, box.max.x - box.min.x);
      // Center book horizontally around 0, sit bottom flush at y = 0, align front spine face flush at z = 0
      const wrapper = new THREE.Group();
      wrapper.name = `ShelfBook_${id}`;
      obj.position.set(-(box.min.x + box.max.x) * 0.5, -box.min.y, -box.max.z);
      wrapper.add(obj);
      widths.push(width);
      prepared.push({ id, wrapper, width });
    }
    const totalW = widths.reduce((sum, w) => sum + w, 0);
    const padX = m(0.024);
    const gap = (innerShelfW - padX * 2 - totalW) / Math.max(1, prepared.length - 1);
    let cursorX = -innerShelfW * 0.5 + padX;
    for (const item of prepared) {
      item.wrapper.position.set(cursorX + item.width * 0.5, 0, 0);
      shelfBooksGroup.add(item.wrapper);
      shelfBooksByType[item.id] = item.wrapper;
      cursorX += item.width + gap;
    }
    setActiveBookType(currentActiveBookType);
  }

  function setActiveBookType(bookType: BookTypeId) {
    currentActiveBookType = bookType;
    for (const id of SHELF_BOOK_ORDER) {
      const entry = shelfBooksByType[id];
      if (entry) entry.visible = id !== bookType;
    }
  }

  root.add(shelfGroup);

  // 3) Real-World Architectural Rear-Wall Door (86 x 205 cm, centered at x = 0 opposite window)
  const doorGroup = new THREE.Group();
  doorGroup.name = 'RearWallDoor';
  doorGroup.position.set(rearDoor.x, floorY, rearDoor.z);

  const outerArchW = m(0.05);
  const outerArchD = m(0.044);
  const jambInnerT = m(0.026);
  const jambD = m(0.036);
  const doorFullH = rearDoor.height;

  const leftArch = new THREE.Mesh(
    new THREE.BoxGeometry(outerArchW, doorFullH, outerArchD),
    darkBrownTrimMat
  );
  leftArch.position.set(-rearDoor.width * 0.5 + outerArchW * 0.5, doorFullH * 0.5, -outerArchD * 0.5);
  const rightArch = leftArch.clone();
  rightArch.position.x = rearDoor.width * 0.5 - outerArchW * 0.5;

  const topArch = new THREE.Mesh(
    new THREE.BoxGeometry(rearDoor.width, outerArchW, outerArchD),
    darkBrownTrimMat
  );
  topArch.position.set(0, doorFullH - outerArchW * 0.5, -outerArchD * 0.5);

  const corniceCap = new THREE.Mesh(
    new THREE.BoxGeometry(rearDoor.width + m(0.068), m(0.026), outerArchD + m(0.016)),
    darkBrownTrimMat
  );
  corniceCap.position.set(0, doorFullH + m(0.013), -outerArchD * 0.5 - m(0.006));

  const innerOpenW = rearDoor.width - outerArchW * 2;
  const innerOpenH = doorFullH - outerArchW;
  const leftInnerJamb = new THREE.Mesh(
    new THREE.BoxGeometry(jambInnerT, innerOpenH, jambD),
    darkBrownWoodMat
  );
  leftInnerJamb.position.set(-innerOpenW * 0.5 + jambInnerT * 0.5, innerOpenH * 0.5, -jambD * 0.5);
  const rightInnerJamb = leftInnerJamb.clone();
  rightInnerJamb.position.x = innerOpenW * 0.5 - jambInnerT * 0.5;
  const topInnerJamb = new THREE.Mesh(
    new THREE.BoxGeometry(innerOpenW, jambInnerT, jambD),
    darkBrownWoodMat
  );
  topInnerJamb.position.set(0, innerOpenH - jambInnerT * 0.5, -jambD * 0.5);

  const leafW = innerOpenW - jambInnerT * 2 - m(0.006);
  const leafH = innerOpenH - jambInnerT - m(0.006);
  const leafBottomY = m(0.006);
  const leafZ = m(-0.016);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, m(0.022)), doorWoodMat);
  doorLeaf.position.set(0, leafBottomY + leafH * 0.5, leafZ);
  doorLeaf.receiveShadow = true;

  const panelLayout = computeRearDoorPanelLayout(leafW, leafH, leafBottomY);
  const frontFaceZ = leafZ - m(0.011);
  const addDoorPanelTile = (rect: RearDoorPanelRect) => {
    const tileGroup = new THREE.Group();
    tileGroup.position.set(rect.x, rect.y, 0);

    // Original clean 2-layer door tile: dark matte recessed base + centered wood inset panel
    const recessDepth = m(0.006);
    const recessMesh = new THREE.Mesh(
      new THREE.BoxGeometry(rect.width, rect.height, recessDepth),
      doorPanelRecessMat
    );
    recessMesh.position.z = frontFaceZ - recessDepth * 0.5 + m(0.0015);
    recessMesh.receiveShadow = true;

    const insetW = rect.width - panelLayout.insetMargin * 2;
    const insetH = rect.height - panelLayout.insetMargin * 2;
    const insetDepth = m(0.008);
    const insetMesh = new THREE.Mesh(
      new THREE.BoxGeometry(insetW, insetH, insetDepth),
      doorWoodMat
    );
    insetMesh.position.z = frontFaceZ - insetDepth * 0.5 - m(0.002);
    insetMesh.receiveShadow = true;

    tileGroup.add(recessMesh, insetMesh);
    doorGroup.add(tileGroup);
  };

  for (const rect of panelLayout.upperPanels) {
    addDoorPanelTile(rect);
  }
  for (const rect of panelLayout.lowerPanels) {
    addDoorPanelTile(rect);
  }

  const handleY = panelLayout.handleY;
  const handleX = panelLayout.handleX;
  const handlePlate = new THREE.Mesh(new THREE.BoxGeometry(m(0.032), m(0.132), m(0.007)), brassHandleMat);
  handlePlate.position.set(handleX, handleY, frontFaceZ - m(0.0035));

  const spindleBoss = new THREE.Mesh(new THREE.CylinderGeometry(m(0.011), m(0.011), m(0.024), 16), brassHandleMat);
  spindleBoss.rotation.x = Math.PI / 2;
  spindleBoss.position.set(handleX, handleY + m(0.024), frontFaceZ - m(0.013));

  const doorLever = new THREE.Mesh(new THREE.BoxGeometry(m(0.092), m(0.013), m(0.011)), brassHandleMat);
  doorLever.position.set(handleX + m(0.04), handleY + m(0.024), frontFaceZ - m(0.024));

  const keyholeRosette = new THREE.Mesh(new THREE.CylinderGeometry(m(0.0096), m(0.0096), m(0.0084), 16), brassHandleMat);
  keyholeRosette.rotation.x = Math.PI / 2;
  keyholeRosette.position.set(handleX, handleY - m(0.034), frontFaceZ - m(0.0066));

  const hingeGeo = new THREE.CylinderGeometry(m(0.0068), m(0.0068), m(0.076), 12);
  const topHinge = new THREE.Mesh(hingeGeo, brassHandleMat);
  topHinge.position.set(leafW * 0.5 - m(0.003), leafH * 0.82, leafZ - m(0.012));
  const botHinge = topHinge.clone();
  botHinge.position.y = leafH * 0.2;

  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(rearDoor.width, m(0.01), m(0.064)),
    darkBrownTrimMat
  );
  threshold.position.set(0, m(0.005), m(-0.026));

  doorGroup.add(
    leftArch,
    rightArch,
    topArch,
    corniceCap,
    leftInnerJamb,
    rightInnerJamb,
    topInnerJamb,
    doorLeaf,
    handlePlate,
    spindleBoss,
    doorLever,
    keyholeRosette,
    topHinge,
    botHinge,
    threshold
  );
  root.add(doorGroup);

  // Large wooden louvered ventilation transom directly above the rear door (86 x 36 cm, open recessed airway)
  const rearVent = buildTransomVent(
    'RearDoorVentilation',
    rearDoor.width,
    ROOM_VENTILATION_CONFIG.height,
    rearWallZ,
    darkBrownTrimMat,
    darkBrownWoodMat,
    -1,
    true
  );
  root.add(rearVent);

  // 3b) Electrical Fixtures: Under-Desk Dual Wall Outlet (left) + Rear Door Light Switch (left of door)
  const fixtureIvoryMat = new THREE.MeshStandardMaterial({
    color: 0xedeae2,
    roughness: 0.42,
    metalness: 0.04,
  });
  const fixtureBezelMat = new THREE.MeshStandardMaterial({
    color: 0xcbc7be,
    roughness: 0.52,
    metalness: 0.06,
  });
  const socketWellMat = new THREE.MeshStandardMaterial({
    color: 0x202226,
    roughness: 0.85,
    metalness: 0.08,
  });
  const blackPlugMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.62,
    metalness: 0.1,
  });
  const brassPinMat = new THREE.MeshStandardMaterial({
    color: 0xc8a252,
    roughness: 0.28,
    metalness: 0.88,
  });
  const steelClipMat = new THREE.MeshStandardMaterial({
    color: 0xbac0c8,
    roughness: 0.24,
    metalness: 0.9,
  });

  // Under-desk Dual Schuko Type-F Wall Outlet (front wall under left side of desk, facing +Z)
  const { wallOutlet, doorLightSwitch } = ROOM_FURNITURE_LAYOUT;
  const outletGroup = new THREE.Group();
  outletGroup.name = 'UnderDeskWallOutlet';
  outletGroup.position.set(wallOutlet.x, wallOutlet.y, wallOutlet.z);

  const oW = wallOutlet.width;
  const oH = wallOutlet.height;
  const oD = wallOutlet.depth;
  const outletBackFrame = new THREE.Mesh(
    new THREE.BoxGeometry(oW + m(0.006), oH + m(0.006), oD * 0.45),
    fixtureBezelMat
  );
  outletBackFrame.position.z = oD * 0.225;
  const outletPlate = new THREE.Mesh(new THREE.BoxGeometry(oW, oH, oD), fixtureIvoryMat);
  outletPlate.position.z = oD * 0.5;
  outletPlate.castShadow = !isSoftwareGl;
  outletPlate.receiveShadow = true;
  outletGroup.add(outletBackFrame, outletPlate);

  // Subtle top/bottom corner mounting screws
  const screwGeo = new THREE.CylinderGeometry(m(0.0032), m(0.0032), m(0.002), 10);
  screwGeo.rotateX(Math.PI / 2);
  for (const sx of [-oW * 0.42, oW * 0.42]) {
    const sc = new THREE.Mesh(screwGeo, steelClipMat);
    sc.position.set(sx, 0, oD + m(0.0008));
    outletGroup.add(sc);
  }

  // Two recessed circular Schuko sockets
  const socketOffsetX = m(0.036);
  const socketR = m(0.022);
  const wellGeo = new THREE.CylinderGeometry(socketR, socketR * 0.96, m(0.004), 24);
  wellGeo.rotateX(Math.PI / 2);
  const ringGeo = new THREE.TorusGeometry(socketR, m(0.0024), 8, 24);
  const pinHoleGeo = new THREE.CylinderGeometry(m(0.0028), m(0.0028), m(0.005), 10);
  pinHoleGeo.rotateX(Math.PI / 2);
  const clipGeo = new THREE.BoxGeometry(m(0.008), m(0.003), m(0.004));

  for (const sx of [-socketOffsetX, socketOffsetX]) {
    const ring = new THREE.Mesh(ringGeo, fixtureBezelMat);
    ring.position.set(sx, 0, oD + m(0.001));
    const well = new THREE.Mesh(wellGeo, socketWellMat);
    well.position.set(sx, 0, oD - m(0.001));
    outletGroup.add(ring, well);

    // Pin holes & brass contacts
    for (const px of [-m(0.0095), m(0.0095)]) {
      const hole = new THREE.Mesh(pinHoleGeo, socketWellMat);
      hole.position.set(sx + px, 0, oD + m(0.0005));
      const brass = new THREE.Mesh(
        new THREE.CylinderGeometry(m(0.0018), m(0.0018), m(0.003), 8).rotateX(Math.PI / 2),
        brassPinMat
      );
      brass.position.set(sx + px, 0, oD + m(0.0002));
      outletGroup.add(hole, brass);
    }
    // Top & bottom earth ground clips
    for (const gy of [-socketR * 0.84, socketR * 0.84]) {
      const clip = new THREE.Mesh(clipGeo, steelClipMat);
      clip.position.set(sx, gy, oD + m(0.0015));
      outletGroup.add(clip);
    }
  }

  // Inserted matte-black molded right-angle power plug seated in LEFT socket well
  const plugGroup = new THREE.Group();
  plugGroup.name = 'DeskLampPowerPlug';
  plugGroup.position.set(-socketOffsetX, 0, oD);
  const plugCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(socketR * 0.84, socketR * 0.88, m(0.022), 20).rotateX(Math.PI / 2),
    blackPlugMat
  );
  plugCollar.position.z = m(0.011);
  plugCollar.castShadow = !isSoftwareGl;
  const plugBody = new THREE.Mesh(
    new THREE.BoxGeometry(m(0.036), m(0.04), m(0.03)),
    blackPlugMat
  );
  plugBody.position.set(0, -m(0.006), m(0.032));
  plugBody.castShadow = !isSoftwareGl;
  const plugCap = new THREE.Mesh(
    new THREE.CylinderGeometry(m(0.012), m(0.014), m(0.016), 14).rotateX(Math.PI / 2),
    blackPlugMat
  );
  plugCap.position.set(0, -m(0.006), m(0.049));
  // Downward rubber strain-relief tail emerging from underside of right-angle plug
  const plugStrainTail = new THREE.Mesh(
    new THREE.CylinderGeometry(m(0.006), m(0.0046), m(0.028), 12),
    blackPlugMat
  );
  plugStrainTail.position.set(0, -m(0.036), m(0.034));
  plugGroup.add(plugCollar, plugBody, plugCap, plugStrainTail);
  outletGroup.add(plugGroup);
  root.add(outletGroup);

  const outletPlugTipWorld = new THREE.Vector3(
    wallOutlet.x - socketOffsetX,
    wallOutlet.y - m(0.05),
    wallOutlet.z + oD + m(0.034)
  );

  // Rear Door Wall Light Switch (mounted on viewer's LEFT side of door: +X on rearWallZ facing -Z into room)
  const switchGroup = new THREE.Group();
  switchGroup.name = 'RearDoorLightSwitch';
  switchGroup.position.set(doorLightSwitch.x, doorLightSwitch.y, doorLightSwitch.z);
  switchGroup.rotation.y = Math.PI; // Face interior of room (-Z)

  const swW = doorLightSwitch.width;
  const swH = doorLightSwitch.height;
  const swD = doorLightSwitch.depth;
  const swBackTrim = new THREE.Mesh(
    new THREE.BoxGeometry(swW + m(0.006), swH + m(0.006), swD * 0.45),
    fixtureBezelMat
  );
  swBackTrim.position.z = swD * 0.225;
  const swPlate = new THREE.Mesh(new THREE.BoxGeometry(swW, swH, swD), fixtureIvoryMat);
  swPlate.position.z = swD * 0.5;
  swPlate.castShadow = !isSoftwareGl;
  swPlate.receiveShadow = true;

  const swRecess = new THREE.Mesh(
    new THREE.BoxGeometry(swW * 0.64, swH * 0.62, m(0.003)),
    fixtureBezelMat
  );
  swRecess.position.z = swD + m(0.0005);

  const rockerPaddles: any[] = [];
  const paddleW = swW * 0.27;
  const paddleH = swH * 0.54;
  const paddleD = m(0.009);
  for (const px of [-swW * 0.16, swW * 0.16]) {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(paddleW, paddleH, paddleD), fixtureIvoryMat);
    paddle.position.set(px, 0, swD + paddleD * 0.42);
    paddle.rotation.x = 0.12;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(paddleW * 0.55, m(0.003), m(0.002)), fixtureBezelMat);
    bar.position.set(0, -paddleH * 0.28, paddleD * 0.51);
    paddle.add(bar);
    rockerPaddles.push(paddle);
    switchGroup.add(paddle);
  }

  const switchHitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(swW + m(0.06), swH + m(0.06), m(0.06)),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  switchHitMesh.position.z = swD;
  switchHitMesh.userData.isWallLightSwitch = true;

  switchGroup.add(swBackTrim, swPlate, swRecess, switchHitMesh);
  root.add(switchGroup);

  function setWallSwitchState(isOn: boolean) {
    const angle = isOn ? -0.12 : 0.12;
    for (const p of rockerPaddles) {
      p.rotation.x = angle;
    }
  }
  setWallSwitchState(false);

  // 4) Modern Minimalist Area Carpet (Karpet Modern, 95 x 130 cm, clean hemmed edges, no fringe tassels)
  const carpetGroup = new THREE.Group();
  carpetGroup.name = 'RearRightCornerCarpet';
  carpetGroup.position.set(doorCornerMat.x, floorY, doorCornerMat.z);

  const carpetTex = createCarpetTexture(THREE, maxAnisotropy);
  const carpetMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: carpetTex,
    roughness: 0.93,
    metalness: 0.0,
  });
  const carpetEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d41,
    roughness: 0.92,
    metalness: 0.0,
  });

  const carpetBody = new THREE.Mesh(
    new THREE.BoxGeometry(doorCornerMat.width, doorCornerMat.thickness, doorCornerMat.depth),
    [carpetEdgeMat, carpetEdgeMat, carpetMat, carpetEdgeMat, carpetEdgeMat, carpetEdgeMat]
  );
  carpetBody.position.y = doorCornerMat.thickness * 0.5;
  carpetBody.receiveShadow = true;
  carpetBody.castShadow = !isSoftwareGl;
  carpetGroup.add(carpetBody);
  root.add(carpetGroup);

  // =========================================================================
  // 3. SIMPLE OUTDOOR VIEW OUTSIDE: GREEN GRASS ONLY + DAY / NIGHT SKY
  // =========================================================================
  const outdoorGroup = new THREE.Group();
  outdoorGroup.name = 'OutdoorGrassView';

  const daySkyTex = createSkyBackdropTexture(THREE, 'day');
  const nightSkyTex = createSkyBackdropTexture(THREE, 'night');
  const skyDomeMat = new THREE.MeshBasicMaterial({ map: daySkyTex, side: THREE.BackSide, fog: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(m(15.5), 20, 14), skyDomeMat);
  skyDome.position.set(0, m(0.8), m(-2.0));
  outdoorGroup.add(skyDome);

  const moonMesh = new THREE.Mesh(
    new THREE.CircleGeometry(m(0.14), 32),
    new THREE.MeshBasicMaterial({ color: 0xe8eefc, fog: false })
  );
  moonMesh.position.set(m(-0.48), m(1.65), m(-10.5));
  moonMesh.visible = false;
  outdoorGroup.add(moonMesh);

  const grassTex = createGrassTextures(THREE, maxAnisotropy);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: grassTex,
    roughness: 0.94,
    metalness: 0.0,
  });
  const grassGround = new THREE.Mesh(new THREE.PlaneGeometry(m(40), m(32)), grassMat);
  grassGround.rotation.x = -Math.PI / 2;
  grassGround.position.set(0, floorY - m(0.01), m(-8.5));
  grassGround.receiveShadow = true;
  outdoorGroup.add(grassGround);

  function setDayNightMode(mode: TimeOfDayMode) {
    const cfg = getTimeOfDayLightingConfig(mode);
    skyDomeMat.map = mode === 'night' ? nightSkyTex : daySkyTex;
    skyDomeMat.needsUpdate = true;
    moonMesh.visible = cfg.moonVisible;
    grassMat.color.setHex(cfg.grassTintHex);
  }

  root.add(outdoorGroup);
  scene.add(root);

  return {
    root,
    windowHitMeshes: [leftSash.hitMesh, rightSash.hitMesh, apertureHitMesh],
    wallSwitchHitMeshes: [switchHitMesh],
    outletPlugTipWorld,
    setWallSwitchState,
    setWindowOpenFactor,
    setDayNightMode,
    mountShelfBooks,
    setActiveBookType,
  };
}

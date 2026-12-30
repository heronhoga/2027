import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  Raycaster,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { StickyNoteDoc } from "../shared/types";
import { formatDisplayDate, getTranslations, type Locale } from "./i18n";

interface Rocket {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  targetY: number;
  color: Color;
  trailTimer: number;
}

interface NoteMeshEntry {
  note: StickyNoteDoc;
  group: Group;
  paperMesh: Mesh;
  texture: CanvasTexture;
  material: MeshLambertMaterial;
  basePos: Vector3;
  baseRotZ: number;
  pinProgress: number;
  hoverAmount: number;
  isMatched: boolean;
  isDimmed: boolean;
}

export interface WallSceneCallbacks {
  onSelectNote(note: StickyNoteDoc): void;
  onWebGLUnavailable(): void;
}

export interface WallScene3D {
  setNotes(
    notes: StickyNoteDoc[],
    options?: {
      matchedIds?: Set<string>;
      exactMatchId?: string | null;
      justPinnedId?: string;
      query?: string;
    },
  ): void;
  focusNote(noteId: string): void;
  resetView(): void;
  zoomBy(delta: number): void;
  nudgeOrbit(yawDelta: number, pitchDelta: number): void;
  triggerCelebration(): void;
  setLocale(locale: Locale): void;
  refreshTextures(): void;
  destroy(): void;
}

const MAX_PARTICLES = 1600;
const MAX_ROCKETS = 9;
const STAR_COUNT = 180;
const NOTE_SIZE = 3.25;
const NOTE_GAP = 0.62;
const FRAME_THICKNESS = 0.5;
const FRAME_DEPTH = 0.58;
const BOARD_DEPTH = 0.28;
const MASTHEAD_HEIGHT = 1.9;
const FONT_STACK = '"DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

interface PaperPalette {
  bg: string;
  fold: string;
  ink: string;
  muted: string;
}

const NOTE_PALETTE: Record<string, PaperPalette> = {
  ivory: { bg: "#ffffff", fold: "#dbe2ec", ink: "#141b29", muted: "#414e66" },
  mist: { bg: "#edf2f8", fold: "#cdd7e6", ink: "#141b29", muted: "#414e66" },
  champagne: { bg: "#f4f6fa", fold: "#d5dde8", ink: "#141b29", muted: "#414e66" },
  slate: { bg: "#e2e8f0", fold: "#c4cfde", ink: "#141b29", muted: "#414e66" },
  butter: { bg: "#ffffff", fold: "#dbe2ec", ink: "#141b29", muted: "#414e66" },
  peach: { bg: "#f4f6fa", fold: "#d5dde8", ink: "#141b29", muted: "#414e66" },
  sage: { bg: "#edf2f8", fold: "#cdd7e6", ink: "#141b29", muted: "#414e66" },
  cream: { bg: "#e2e8f0", fold: "#c4cfde", ink: "#141b29", muted: "#414e66" },
};

const FIREWORK_PALETTE = [
  new Color("#ffffff"),
  new Color("#f1f5f9"),
  new Color("#dbe7ff"),
  new Color("#c7d9f8"),
  new Color("#e2ecff"),
];

const VERTEX_SHADER = `
  uniform float uTime;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aTwinkle;
  attribute vec3 aColor;
  varying float vAlpha;
  varying float vSparkle;
  varying vec3 vColor;

  void main() {
    float shimmer = 1.0;
    if (aTwinkle > 0.0) {
      float wave = 0.5 + 0.5 * sin(uTime * (10.0 + mod(aTwinkle, 9.0)) + aTwinkle * 6.2831);
      shimmer = 0.45 + 0.75 * pow(wave, 2.0);
    }
    vAlpha = aAlpha * shimmer;
    vSparkle = aTwinkle > 0.0 ? 1.0 : 0.0;
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (0.85 + 0.25 * shimmer) * (295.0 / max(-mvPosition.z, 1.0));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = `
  varying float vAlpha;
  varying float vSparkle;
  varying vec3 vColor;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float dist = length(p);
    if (dist > 0.5 || vAlpha <= 0.01) discard;
    float core = smoothstep(0.5, 0.03, dist);
    float glow = core * core;
    // Crisp four-point star glint on twinkling sparks.
    float crossX = smoothstep(0.09, 0.0, abs(p.y)) * smoothstep(0.48, 0.04, abs(p.x));
    float crossY = smoothstep(0.09, 0.0, abs(p.x)) * smoothstep(0.48, 0.04, abs(p.y));
    float star = max(crossX, crossY) * 0.65 * vSparkle;
    float intensity = min(1.0, glow + star);
    gl_FragColor = vec4(vColor, intensity * vAlpha);
  }
`;

function createLinenBoardTexture(): CanvasTexture {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#182234";
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? "rgba(255, 255, 255, 0.028)" : "rgba(7, 11, 20, 0.09)";
      ctx.fillRect(0, y, size, 1.5);
    }
    for (let x = 0; x < size; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? "rgba(255, 255, 255, 0.022)" : "rgba(7, 11, 20, 0.07)";
      ctx.fillRect(x, 0, 1.5, size);
    }

    let seed = 2027;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 1200; i += 1) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle =
        rand() > 0.5 ? "rgba(180, 198, 228, 0.035)" : "rgba(6, 10, 18, 0.08)";
      ctx.fillRect(x, y, 2.5, 2.5);
    }
  }

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(2.4, 2.0);
  return tex;
}

function createFrameTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#222f46";
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const tone = Math.sin(y * 0.2) > 0 ? "rgba(235, 242, 255, 0.03)" : "rgba(8, 12, 22, 0.09)";
      ctx.fillStyle = tone;
      ctx.fillRect(0, y, 256, 1.5);
    }
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  return tex;
}

function createMastheadTexture(
  noteCount: number,
  activeQuery: string,
  locale: Locale,
): CanvasTexture {
  const t = getTranslations(locale);
  const w = 1024;
  const h = 200;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#1d283d";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "#3a4c6b";
    ctx.lineWidth = 3;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    ctx.fillStyle = "#edf1f7";
    ctx.font = `600 52px ${FONT_STACK}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(t.headline, w / 2, 74);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.32)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 122);
    ctx.lineTo(w - 96, 122);
    ctx.stroke();

    ctx.fillStyle = "#a9b5cb";
    ctx.font = `400 25px ${FONT_STACK}`;
    const subtitle = activeQuery
      ? t.boardPlaqueSearch(activeQuery)
      : noteCount === 0
        ? t.boardPlaqueEmpty
        : t.boardPlaqueCount(noteCount);
    ctx.fillText(subtitle, w / 2, 160);
  }

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      let chunk = word;
      while (chunk.length > 1 && ctx.measureText(`${chunk}...`).width > maxWidth) {
        chunk = chunk.slice(0, -1);
      }
      lines.push(chunk);
      if (lines.length === maxLines) return lines;
    } else {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -3)}...` : `${last}...`;
        return lines;
      }
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function createStickyNoteTexture(
  note: StickyNoteDoc,
  isExactMatch: boolean,
  isDimmed: boolean,
  locale: Locale,
): CanvasTexture {
  const t = getTranslations(locale);
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  if (ctx) {
    const palette = NOTE_PALETTE[note.color] ?? NOTE_PALETTE.ivory;
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, size, size);

    const grad = ctx.createLinearGradient(0, 0, 0, 88);
    grad.addColorStop(0, "rgba(20, 27, 41, 0.06)");
    grad.addColorStop(1, "rgba(20, 27, 41, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, 88);

    if (isExactMatch) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, size - 14, size - 14);

      ctx.fillStyle = "#16233b";
      ctx.font = `500 18px ${FONT_STACK}`;
      const tagWidth = Math.ceil(ctx.measureText(t.matchedTag).width) + 28;
      ctx.fillRect(36, 70, tagWidth, 36);
      ctx.fillStyle = "#f3f6fb";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(t.matchedTag, 50, 89);
    } else {
      ctx.strokeStyle = "rgba(20, 27, 41, 0.14)";
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
    }

    ctx.fillStyle = palette.ink;
    ctx.font = `400 31px ${FONT_STACK}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const startY = isExactMatch ? 124 : 84;
    const maxLines = isExactMatch ? 5 : 6;
    const lines = wrapTextLines(ctx, note.resolution, size - 76, maxLines);
    lines.forEach((line, idx) => {
      ctx.fillText(line, 38, startY + idx * 45);
    });

    ctx.save();
    ctx.strokeStyle = "rgba(20, 27, 41, 0.18)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(38, 386);
    ctx.lineTo(size - 38, 386);
    ctx.stroke();
    ctx.restore();

    const shownName = note.isAnonymous ? t.anonymousName : note.displayName;
    ctx.fillStyle = palette.ink;
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText(shownName, 38, 404);

    ctx.fillStyle = palette.muted;
    ctx.font = `400 21px ${FONT_STACK}`;
    ctx.fillText(`@${note.username}`, 38, 442);

    ctx.textAlign = "right";
    ctx.fillText(formatDisplayDate(note.createdAt, locale, false), size - 46, 442);

    const fold = 34;
    ctx.fillStyle = palette.fold;
    ctx.beginPath();
    ctx.moveTo(size - fold, size);
    ctx.lineTo(size, size - fold);
    ctx.lineTo(size - fold, size - fold);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(20, 27, 41, 0.34)";
    ctx.beginPath();
    ctx.moveTo(size - fold, size);
    ctx.lineTo(size, size - fold);
    ctx.lineTo(size, size);
    ctx.closePath();
    ctx.fill();

    if (isDimmed) {
      ctx.fillStyle = "rgba(11, 16, 27, 0.44)";
      ctx.fillRect(0, 0, size, size);
    }
  }

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createCurledPaperGeometry(): PlaneGeometry {
  const geom = new PlaneGeometry(NOTE_SIZE, NOTE_SIZE, 1, 5);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    // Top of note stays pinned flat; bottom edge gently curls forward off the board.
    const t = Math.max(0, (NOTE_SIZE / 2 - y) / NOTE_SIZE);
    const curl = Math.pow(t, 2.2) * 0.14;
    pos.setZ(i, curl);
  }
  geom.computeVertexNormals();
  return geom;
}

export function createWallScene3D(
  canvas: HTMLCanvasElement,
  reducedMotion: boolean,
  initialLocale: Locale,
  callbacks: WallSceneCallbacks,
): WallScene3D {
  let activeLocale: Locale = initialLocale;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
  } catch {
    callbacks.onWebGLUnavailable();
    return {
      setNotes() {},
      focusNote() {},
      resetView() {},
      zoomBy() {},
      nudgeOrbit() {},
      triggerCelebration() {},
      setLocale() {},
      refreshTextures() {},
      destroy() {},
    };
  }

  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  const scene = new Scene();
  const camera = new PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.5, 140);

  // Neutral gallery lighting paired with a silver-white firework rim light behind the frame.
  const ambient = new AmbientLight(0xeef3ff, 0.78);
  const hemi = new HemisphereLight(0xf2f6ff, 0x162033, 0.55);
  const keyLight = new DirectionalLight(0xf8f9fc, 1.05);
  keyLight.position.set(8, 12, 18);
  const rimLight = new PointLight(0xe2ecff, 0, 48, 1.5);
  rimLight.position.set(0, 5, -7);
  scene.add(ambient, hemi, keyLight, rimLight);

  const boardGroup = new Group();
  scene.add(boardGroup);

  const boardTexture = createLinenBoardTexture();
  boardTexture.anisotropy = maxAnisotropy;
  const frameTexture = createFrameTexture();
  frameTexture.anisotropy = maxAnisotropy;

  const boardMat = new MeshLambertMaterial({ map: boardTexture });
  const frameMat = new MeshStandardMaterial({
    map: frameTexture,
    roughness: 0.62,
    metalness: 0.22,
  });
  const backMat = new MeshLambertMaterial({ color: 0x111827 });
  const pinHeadMat = new MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.28,
    metalness: 0.65,
  });
  const pinStemMat = new MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.58,
  });
  const shadowMat = new MeshBasicMaterial({
    color: 0x050810,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const sharedNoteGeom = createCurledPaperGeometry();
  const sharedShadowGeom = new PlaneGeometry(NOTE_SIZE * 1.02, NOTE_SIZE * 1.02);
  const sharedPinHeadGeom = new SphereGeometry(0.105, 12, 10);
  const sharedPinStemGeom = new CylinderGeometry(0.03, 0.024, 0.14, 8);
  sharedPinStemGeom.rotateX(Math.PI / 2);

  const frameGroup = new Group();
  const notesGroup = new Group();
  boardGroup.add(frameGroup, notesGroup);

  let boardCols = window.innerWidth / Math.max(window.innerHeight, 1) < 0.85 ? 2 : 3;
  let boardWidth = 12.6;
  let boardHeight = 10.6;
  let mastheadTexture = createMastheadTexture(0, "", activeLocale);
  mastheadTexture.anisotropy = maxAnisotropy;
  const mastheadMat = new MeshLambertMaterial({ map: mastheadTexture });

  function getDesiredCols(): number {
    return window.innerWidth / Math.max(window.innerHeight, 1) < 0.85 ? 2 : 3;
  }

  function rebuildBoardFrame(rows: number, cols: number): void {
    while (frameGroup.children.length > 0) {
      const child = frameGroup.children.pop() as Mesh;
      child.geometry.dispose();
    }

    boardCols = cols;
    const visibleRows = Math.max(2, rows);
    boardWidth = boardCols * NOTE_SIZE + (boardCols - 1) * NOTE_GAP + (boardCols === 2 ? 1.5 : 2.2);
    boardHeight =
      MASTHEAD_HEIGHT + visibleRows * NOTE_SIZE + Math.max(0, visibleRows - 1) * NOTE_GAP + 2.0;

    boardTexture.repeat.set(boardWidth / 5.2, boardHeight / 5.2);

    const boardMesh = new Mesh(new BoxGeometry(boardWidth, boardHeight, BOARD_DEPTH), boardMat);
    boardMesh.position.z = 0;

    const backPanel = new Mesh(
      new PlaneGeometry(boardWidth + FRAME_THICKNESS * 2, boardHeight + FRAME_THICKNESS * 2),
      backMat,
    );
    backPanel.rotation.y = Math.PI;
    backPanel.position.z = -FRAME_DEPTH / 2 + 0.01;

    const topRail = new Mesh(
      new BoxGeometry(boardWidth + FRAME_THICKNESS * 2, FRAME_THICKNESS, FRAME_DEPTH),
      frameMat,
    );
    topRail.position.set(0, boardHeight / 2 + FRAME_THICKNESS / 2, 0.08);

    const bottomRail = new Mesh(
      new BoxGeometry(boardWidth + FRAME_THICKNESS * 2, FRAME_THICKNESS, FRAME_DEPTH),
      frameMat,
    );
    bottomRail.position.set(0, -boardHeight / 2 - FRAME_THICKNESS / 2, 0.08);

    const leftRail = new Mesh(
      new BoxGeometry(FRAME_THICKNESS, boardHeight, FRAME_DEPTH),
      frameMat,
    );
    leftRail.position.set(-boardWidth / 2 - FRAME_THICKNESS / 2, 0, 0.08);

    const rightRail = new Mesh(
      new BoxGeometry(FRAME_THICKNESS, boardHeight, FRAME_DEPTH),
      frameMat,
    );
    rightRail.position.set(boardWidth / 2 + FRAME_THICKNESS / 2, 0, 0.08);

    const plaqueW = boardWidth - 1.35;
    const plaqueH = MASTHEAD_HEIGHT * 0.86;
    const plaqueY = boardHeight / 2 - plaqueH / 2 - 0.52;

    const plaqueShadow = new Mesh(new PlaneGeometry(plaqueW, plaqueH), shadowMat);
    plaqueShadow.position.set(0.07, plaqueY - 0.07, BOARD_DEPTH / 2 + 0.01);

    const mastheadMesh = new Mesh(new PlaneGeometry(plaqueW, plaqueH), mastheadMat);
    mastheadMesh.position.set(0, plaqueY, BOARD_DEPTH / 2 + 0.04);

    const leftPin = new Mesh(new SphereGeometry(0.1, 10, 8), pinHeadMat);
    leftPin.position.set(-plaqueW / 2 + 0.38, plaqueY + plaqueH / 2 - 0.3, BOARD_DEPTH / 2 + 0.11);
    const rightPin = new Mesh(new SphereGeometry(0.1, 10, 8), pinHeadMat);
    rightPin.position.set(plaqueW / 2 - 0.38, plaqueY + plaqueH / 2 - 0.3, BOARD_DEPTH / 2 + 0.11);

    frameGroup.add(
      boardMesh,
      backPanel,
      topRail,
      bottomRail,
      leftRail,
      rightRail,
      plaqueShadow,
      mastheadMesh,
      leftPin,
      rightPin,
    );
  }

  const positions = new Float32Array(MAX_PARTICLES * 3);
  const velocities = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const sizes = new Float32Array(MAX_PARTICLES);
  const alphas = new Float32Array(MAX_PARTICLES);
  const twinkles = new Float32Array(MAX_PARTICLES);
  const ages = new Float32Array(MAX_PARTICLES);
  const lifetimes = new Float32Array(MAX_PARTICLES);
  const drags = new Float32Array(MAX_PARTICLES);

  const fwGeom = new BufferGeometry();
  const posAttr = new BufferAttribute(positions, 3);
  const colAttr = new BufferAttribute(colors, 3);
  const sizeAttr = new BufferAttribute(sizes, 1);
  const alphaAttr = new BufferAttribute(alphas, 1);
  const twinkleAttr = new BufferAttribute(twinkles, 1);
  fwGeom.setAttribute("position", posAttr);
  fwGeom.setAttribute("aColor", colAttr);
  fwGeom.setAttribute("aSize", sizeAttr);
  fwGeom.setAttribute("aAlpha", alphaAttr);
  fwGeom.setAttribute("aTwinkle", twinkleAttr);

  const fwUniforms = { uTime: { value: 0 } };
  const fwMat = new ShaderMaterial({
    uniforms: fwUniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });

  const fwPoints = new Points(fwGeom, fwMat);
  fwPoints.frustumCulled = false;
  scene.add(fwPoints);

  // GPU-twinkled background starlight field behind the fireworks.
  const starPositions = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  const starSizes = new Float32Array(STAR_COUNT);
  const starAlphas = new Float32Array(STAR_COUNT);
  const starTwinkles = new Float32Array(STAR_COUNT);
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const i3 = i * 3;
    starPositions[i3] = (Math.random() * 2 - 1) * 58;
    starPositions[i3 + 1] = (Math.random() * 2 - 1) * 34;
    starPositions[i3 + 2] = -34 - Math.random() * 24;
    const c = FIREWORK_PALETTE[i % FIREWORK_PALETTE.length];
    starColors[i3] = c.r;
    starColors[i3 + 1] = c.g;
    starColors[i3 + 2] = c.b;
    starSizes[i] = 1.1 + Math.random() * 1.9;
    starAlphas[i] = 0.28 + Math.random() * 0.45;
    starTwinkles[i] = 0.5 + Math.random() * 6.0;
  }
  const starGeom = new BufferGeometry();
  starGeom.setAttribute("position", new BufferAttribute(starPositions, 3));
  starGeom.setAttribute("aColor", new BufferAttribute(starColors, 3));
  starGeom.setAttribute("aSize", new BufferAttribute(starSizes, 1));
  starGeom.setAttribute("aAlpha", new BufferAttribute(starAlphas, 1));
  starGeom.setAttribute("aTwinkle", new BufferAttribute(starTwinkles, 1));
  const starPoints = new Points(starGeom, fwMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  const rockets: Rocket[] = Array.from({ length: MAX_ROCKETS }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: -16,
    vx: 0,
    vy: 0,
    targetY: 8,
    color: FIREWORK_PALETTE[0],
    trailTimer: 0,
  }));

  let particleCursor = 0;
  let spawnTimer = 0.35;
  let flashIntensity = 0;

  function spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: Color,
    size: number,
    life: number,
    drag: number,
    twinkle = 0,
  ): void {
    const i = particleCursor;
    particleCursor = (particleCursor + 1) % MAX_PARTICLES;
    const i3 = i * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;
    velocities[i3] = vx;
    velocities[i3 + 1] = vy;
    velocities[i3 + 2] = vz;
    colors[i3] = color.r;
    colors[i3 + 1] = color.g;
    colors[i3 + 2] = color.b;
    sizes[i] = size;
    alphas[i] = 1;
    twinkles[i] = twinkle;
    ages[i] = 0;
    lifetimes[i] = life;
    drags[i] = drag;
  }

  function explode(x: number, y: number, z: number, baseColor: Color, count: number): void {
    const secondary = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 5.0 + Math.random() * 10.8;
      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.sin(phi) * Math.sin(theta) * speed;
      const vz = Math.cos(phi) * speed * 0.6;
      const color = i % 3 === 0 ? secondary : baseColor;
      const twinkle = i % 2 === 0 ? 1.5 + Math.random() * 8.0 : 0;
      spawnParticle(
        x,
        y,
        z,
        vx,
        vy,
        vz,
        color,
        2.2 + Math.random() * 2.3,
        1.15 + Math.random() * 0.95,
        0.96,
        twinkle,
      );
    }

    // Secondary glitter ring of slow-drifting star-glint sparks.
    const glitterCount = Math.round(count * 0.35);
    for (let i = 0; i < glitterCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.4 + Math.random() * 5.2;
      spawnParticle(
        x,
        y,
        z,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        Math.cos(phi) * speed * 0.5,
        FIREWORK_PALETTE[0],
        2.8 + Math.random() * 2.2,
        1.6 + Math.random() * 1.0,
        0.935,
        2.0 + Math.random() * 10.0,
      );
    }

    rimLight.color.copy(baseColor);
    rimLight.position.set(x * 0.45, Math.min(y * 0.6, 8), -7);
    flashIntensity = Math.min(2.8, flashIntensity + 1.9);
  }

  function launchRocket(sideBias?: -1 | 1): void {
    const slot = rockets.find((r) => !r.active);
    if (!slot) return;

    const side = sideBias ?? (Math.random() < 0.5 ? -1 : 1);
    const highSky = !sideBias && Math.random() < 0.5;

    slot.active = true;
    slot.x = highSky
      ? (Math.random() * 2 - 1) * (boardWidth * 0.95)
      : side * (boardWidth * 0.56 + Math.random() * 7.5);
    slot.y = -boardHeight * 0.85 - 6;
    slot.z = -14 - Math.random() * 12;
    slot.vx = (Math.random() - 0.5) * 2.2;
    slot.vy = 21 + Math.random() * 8;
    slot.targetY = highSky
      ? boardHeight * 0.48 + Math.random() * 6.5
      : (Math.random() * 0.8 + 0.1) * boardHeight * 0.72;
    slot.color = FIREWORK_PALETTE[Math.floor(Math.random() * FIREWORK_PALETTE.length)];
    slot.trailTimer = 0;
  }

  function stepFireworks(dt: number, allowSpawn: boolean): void {
    fwUniforms.uTime.value += dt;

    if (allowSpawn) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        launchRocket();
        if (Math.random() < 0.38) {
          launchRocket();
        }
        spawnTimer = 0.55 + Math.random() * 0.7;
      }
    }

    for (const rocket of rockets) {
      if (!rocket.active) continue;
      rocket.x += rocket.vx * dt;
      rocket.y += rocket.vy * dt;
      rocket.vy -= 7.8 * dt;
      rocket.trailTimer += dt;
      if (rocket.trailTimer >= 0.022) {
        rocket.trailTimer = 0;
        spawnParticle(
          rocket.x,
          rocket.y,
          rocket.z,
          (Math.random() - 0.5) * 1.1,
          -2.1,
          0,
          FIREWORK_PALETTE[0],
          1.8,
          0.4,
          0.92,
          2.0 + Math.random() * 6.0,
        );
      }
      if (rocket.y >= rocket.targetY || rocket.vy <= 2.2) {
        rocket.active = false;
        explode(rocket.x, rocket.y, rocket.z, rocket.color, 80);
      }
    }

    const gravity = 6.6;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const life = lifetimes[i];
      if (life <= 0) continue;
      ages[i] += dt;
      if (ages[i] >= life) {
        lifetimes[i] = 0;
        alphas[i] = 0;
        continue;
      }
      const i3 = i * 3;
      const damp = Math.pow(drags[i], dt * 60);
      velocities[i3] *= damp;
      velocities[i3 + 1] = velocities[i3 + 1] * damp - gravity * dt;
      velocities[i3 + 2] *= damp;
      positions[i3] += velocities[i3] * dt;
      positions[i3 + 1] += velocities[i3 + 1] * dt;
      positions[i3 + 2] += velocities[i3 + 2] * dt;
      const progress = ages[i] / life;
      alphas[i] = Math.max(0, 1 - progress * progress);
    }

    flashIntensity = Math.max(0, flashIntensity - dt * 2.6);
    rimLight.intensity = flashIntensity;

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    twinkleAttr.needsUpdate = true;
  }

  let overviewDist = 20;
  let targetYaw = -0.05;
  let targetPitch = 0.04;
  let targetDist = 20;
  const targetLook = new Vector3(0, 0.72, 0);

  let currentYaw = targetYaw;
  let currentPitch = targetPitch;
  let currentDist = targetDist;
  const currentLook = targetLook.clone();

  let pointerParallaxX = 0;
  let pointerParallaxY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = 0;
  let lastPointerX = 0;
  let lastPointerY = 0;

  let noteEntries: NoteMeshEntry[] = [];
  let hoveredEntry: NoteMeshEntry | null = null;
  let currentNotes: StickyNoteDoc[] = [];
  let lastMatchedIds: Set<string> | undefined;
  let lastExactMatchId: string | null | undefined;
  let lastSearchQuery = "";

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();

  function computeOverviewDistance(): number {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const isPortrait = aspect < 0.85;

    const totalW = boardWidth + FRAME_THICKNESS * 2 + (isPortrait ? 1.55 : 3.2);
    const totalH =
      Math.min(boardHeight, isPortrait ? 15.2 : 12.2) +
      FRAME_THICKNESS * 2 +
      (isPortrait ? 7.2 : 4.8);

    const distForH = totalH / (2 * Math.tan(vFov / 2));
    const distForW = totalW / (2 * Math.tan(hFov / 2));
    return Math.max(distForH, distForW, isPortrait ? 17.5 : 17.0);
  }

  function updateViewportSize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();

    const desiredCols = getDesiredCols();
    if (desiredCols !== boardCols) {
      setNotes(currentNotes, {
        matchedIds: lastMatchedIds,
        exactMatchId: lastExactMatchId,
        query: lastSearchQuery,
      });
      return;
    }

    const prevOverview = overviewDist;
    overviewDist = computeOverviewDistance();
    if (Math.abs(targetDist - prevOverview) < 1.5) {
      targetDist = overviewDist;
    }
  }

  function resetView(): void {
    const isPortrait = window.innerWidth / Math.max(window.innerHeight, 1) < 0.85;
    overviewDist = computeOverviewDistance();
    targetYaw = isPortrait ? 0 : -0.05;
    targetPitch = isPortrait ? 0.02 : 0.04;
    targetDist = overviewDist;
    const visibleSpan = isPortrait ? 14.2 : 11.4;
    const topCenterY = Math.max(0, (boardHeight - visibleSpan) / 2);
    // Offset camera look target so the 3D board clears both the top header and mobile footer.
    targetLook.set(0, topCenterY + (isPortrait ? 1.45 : 0.72), 0);
    if (reducedMotion) {
      currentYaw = targetYaw;
      currentPitch = targetPitch;
      currentDist = targetDist;
      currentLook.copy(targetLook);
    }
  }

  function clearNoteMeshes(): void {
    for (const entry of noteEntries) {
      entry.texture.dispose();
      entry.material.dispose();
      notesGroup.remove(entry.group);
    }
    noteEntries = [];
    hoveredEntry = null;
  }

  function updateMasthead(count: number, query: string): void {
    const nextTex = createMastheadTexture(count, query, activeLocale);
    nextTex.anisotropy = maxAnisotropy;
    mastheadMat.map = nextTex;
    mastheadMat.needsUpdate = true;
    mastheadTexture.dispose();
    mastheadTexture = nextTex;
  }

  function setNotes(
    notes: StickyNoteDoc[],
    options?: {
      matchedIds?: Set<string>;
      exactMatchId?: string | null;
      justPinnedId?: string;
      query?: string;
    },
  ): void {
    currentNotes = notes;
    lastMatchedIds = options?.matchedIds;
    lastExactMatchId = options?.exactMatchId;
    if (options?.query !== undefined) {
      lastSearchQuery = options.query;
    }

    clearNoteMeshes();

    const cols = getDesiredCols();
    const rows = Math.max(2, Math.ceil(Math.max(notes.length, 1) / cols));
    rebuildBoardFrame(rows, cols);
    updateMasthead(notes.length, lastSearchQuery);

    const gridWidth = cols * NOTE_SIZE + (cols - 1) * NOTE_GAP;
    const startX = -gridWidth / 2 + NOTE_SIZE / 2;
    const topContentY = boardHeight / 2 - MASTHEAD_HEIGHT - 0.85 - NOTE_SIZE / 2;
    const hasFilter = Boolean(options?.matchedIds && options.matchedIds.size > 0);

    notes.forEach((note, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (NOTE_SIZE + NOTE_GAP);
      const y = topContentY - row * (NOTE_SIZE + NOTE_GAP);
      const z = BOARD_DEPTH / 2 + 0.055;

      const isExact = Boolean(options?.exactMatchId && options.exactMatchId === note._id);
      const isMatched = hasFilter ? Boolean(options?.matchedIds?.has(note._id)) : false;
      const isDimmed = hasFilter && !isMatched;

      const texture = createStickyNoteTexture(note, isExact, isDimmed, activeLocale);
      texture.anisotropy = maxAnisotropy;
      const material = new MeshLambertMaterial({ map: texture });

      const group = new Group();
      const rotZ = isExact ? 0 : (note.rotation * Math.PI) / 180;
      const basePos = new Vector3(x, y, isExact ? z + 0.14 : z);
      group.position.copy(basePos);
      group.rotation.z = rotZ;

      const shadowMesh = new Mesh(sharedShadowGeom, shadowMat);
      shadowMesh.position.set(0.08, -0.09, -0.025);

      const paperMesh = new Mesh(sharedNoteGeom, material);
      paperMesh.userData.noteId = note._id;

      const pinHead = new Mesh(sharedPinHeadGeom, pinHeadMat);
      pinHead.position.set(0, NOTE_SIZE / 2 - 0.22, 0.1);
      const pinStem = new Mesh(sharedPinStemGeom, pinStemMat);
      pinStem.position.set(0, NOTE_SIZE / 2 - 0.22, 0.03);

      group.add(shadowMesh, paperMesh, pinHead, pinStem);
      notesGroup.add(group);

      const isJustPinned = Boolean(options?.justPinnedId && options.justPinnedId === note._id);
      noteEntries.push({
        note,
        group,
        paperMesh,
        texture,
        material,
        basePos,
        baseRotZ: rotZ,
        pinProgress: isJustPinned && !reducedMotion ? 0 : 1,
        hoverAmount: 0,
        isMatched: isExact || isMatched,
        isDimmed,
      });
    });

    if (options?.exactMatchId) {
      focusNote(options.exactMatchId);
    } else if (hasFilter && noteEntries.length > 0) {
      const firstMatch = noteEntries.find((e) => e.isMatched);
      if (firstMatch) focusNote(firstMatch.note._id);
      else resetView();
    } else {
      resetView();
    }
  }

  function focusNote(noteId: string): void {
    const entry = noteEntries.find((e) => e.note._id === noteId);
    if (!entry) return;
    targetLook.set(entry.basePos.x, entry.basePos.y, entry.basePos.z);
    targetDist = Math.min(8.2, overviewDist * 0.52);
    targetYaw = entry.basePos.x > 0.5 ? -0.09 : entry.basePos.x < -0.5 ? 0.09 : 0.02;
    targetPitch = 0.02;
    if (reducedMotion) {
      currentLook.copy(targetLook);
      currentDist = targetDist;
      currentYaw = targetYaw;
      currentPitch = targetPitch;
    }
  }

  function isZoomedIn(): boolean {
    return targetDist < overviewDist * 0.88;
  }

  function panByWorld(dxWorld: number, dyWorld: number): void {
    const maxPanX = boardWidth * 0.48;
    const maxPanY = boardHeight * 0.48;
    targetLook.x = Math.max(-maxPanX, Math.min(maxPanX, targetLook.x + dxWorld));
    targetLook.y = Math.max(-maxPanY, Math.min(maxPanY, targetLook.y + dyWorld));
  }

  function panByPixels(dxPx: number, dyPx: number): void {
    const vFov = (camera.fov * Math.PI) / 180;
    const worldHeight = 2 * Math.tan(vFov / 2) * currentDist;
    const unitsPerPx = worldHeight / Math.max(window.innerHeight, 1);
    panByWorld(-dxPx * unitsPerPx, dyPx * unitsPerPx);
  }

  function zoomBy(delta: number): void {
    targetDist = Math.max(6.8, Math.min(overviewDist * 1.28, targetDist + delta));
    if (targetDist >= overviewDist * 0.96) {
      targetLook.x *= 0.5;
    }
  }

  function nudgeOrbit(yawDelta: number, pitchDelta: number): void {
    if (isZoomedIn()) {
      panByWorld(yawDelta * 12, pitchDelta * 12);
      return;
    }
    targetYaw = Math.max(-0.58, Math.min(0.58, targetYaw + yawDelta));
    targetPitch = Math.max(-0.36, Math.min(0.36, targetPitch + pitchDelta));
  }

  function pickNoteAtClient(clientX: number, clientY: number): NoteMeshEntry | null {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const meshes = noteEntries.map((e) => e.paperMesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length === 0) return null;
    const hitId = hits[0].object.userData.noteId as string | undefined;
    return noteEntries.find((e) => e.note._id === hitId) ?? null;
  }

  const activePointers = new Map<number, { x: number; y: number }>();
  let lastPinchDist = 0;
  let lastPinchMidX = 0;
  let lastPinchMidY = 0;
  let dragMode: "pan" | "orbit" = "orbit";

  function onPointerDown(e: PointerEvent): void {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      lastPinchMidX = (pts[0].x + pts[1].x) / 2;
      lastPinchMidY = (pts[0].y + pts[1].y) / 2;
      isDragging = false;
      return;
    }

    const isSecondary = e.button === 2 || e.shiftKey;
    if (isZoomedIn()) {
      dragMode = isSecondary ? "orbit" : "pan";
    } else {
      dragMode = isSecondary ? "pan" : "orbit";
    }

    isDragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    dragMoved = 0;
    canvas.style.cursor = "grabbing";
  }

  function onPointerMove(e: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    pointerParallaxX = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
    pointerParallaxY = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;

    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (lastPinchDist > 0) {
        zoomBy((lastPinchDist - dist) * 0.04);
        panByPixels(midX - lastPinchMidX, midY - lastPinchMidY);
      }
      lastPinchDist = dist;
      lastPinchMidX = midX;
      lastPinchMidY = midY;
      return;
    }

    if (isDragging) {
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      dragMoved = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);

      if (dragMode === "pan") {
        panByPixels(dx, dy);
      } else {
        targetYaw = Math.max(-0.58, Math.min(0.58, targetYaw - dx * 0.0045));
        targetPitch = Math.max(-0.36, Math.min(0.36, targetPitch + dy * 0.0038));
        panByPixels(0, dy * 0.45);
      }
      return;
    }

    const hit = pickNoteAtClient(e.clientX, e.clientY);
    hoveredEntry = hit;
    canvas.style.cursor = hit ? "pointer" : "grab";
  }

  function onPointerUp(e: PointerEvent): void {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}

    if (!isDragging) return;
    isDragging = false;

    if (dragMoved < 6 && e.button !== 2) {
      const hit = pickNoteAtClient(e.clientX, e.clientY);
      if (hit) {
        focusNote(hit.note._id);
        callbacks.onSelectNote(hit.note);
      }
    }
    canvas.style.cursor = hoveredEntry ? "pointer" : "grab";
  }

  function onContextMenu(e: MouseEvent): void {
    e.preventDefault();
  }

  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      zoomBy(e.deltaY * 0.012);
    }
  }

  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("contextmenu", onContextMenu);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("resize", updateViewportSize);

  let rafId = 0;
  let lastTime = performance.now();
  let destroyed = false;

  function updateCameraAndNotes(dt: number): void {
    const smooth = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);
    const swayYaw = reducedMotion || isDragging ? 0 : -pointerParallaxX * 0.05;
    const swayPitch = reducedMotion || isDragging ? 0 : pointerParallaxY * 0.03;

    currentYaw += (targetYaw + swayYaw - currentYaw) * smooth;
    currentPitch += (targetPitch + swayPitch - currentPitch) * smooth;
    currentDist += (targetDist - currentDist) * smooth;
    currentLook.lerp(targetLook, smooth);

    const cosP = Math.cos(currentPitch);
    camera.position.set(
      currentLook.x + Math.sin(currentYaw) * cosP * currentDist,
      currentLook.y + Math.sin(currentPitch) * currentDist,
      currentLook.z + Math.cos(currentYaw) * cosP * currentDist,
    );
    camera.lookAt(currentLook);

    for (const entry of noteEntries) {
      if (entry.pinProgress < 1) {
        entry.pinProgress = Math.min(1, entry.pinProgress + dt * 2.4);
      }
      const easeOut = 1 - Math.pow(1 - entry.pinProgress, 3);
      const liftFromPin = (1 - easeOut) * 2.8;

      const wantHover = hoveredEntry === entry ? 1 : 0;
      entry.hoverAmount +=
        (wantHover - entry.hoverAmount) * (reducedMotion ? 1 : Math.min(1, dt * 12));

      entry.group.position.set(
        entry.basePos.x,
        entry.basePos.y + entry.hoverAmount * 0.09,
        entry.basePos.z + liftFromPin + entry.hoverAmount * 0.24,
      );
      entry.group.rotation.z = entry.baseRotZ * (1 - entry.hoverAmount * 0.8);
      const scale = 1 + (1 - easeOut) * 0.14 + entry.hoverAmount * 0.03;
      entry.group.scale.setScalar(scale);
    }
  }

  function frame(now: number): void {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    stepFireworks(dt, true);
    updateCameraAndNotes(dt);
    renderer.render(scene, camera);
  }

  function handleVisibilityChange(): void {
    if (document.hidden) {
      cancelAnimationFrame(rafId);
    } else if (!destroyed) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  document.addEventListener("visibilitychange", handleVisibilityChange);

  rebuildBoardFrame(2, getDesiredCols());
  updateViewportSize();
  resetView();

  launchRocket(-1);
  launchRocket(1);

  lastTime = performance.now();
  rafId = requestAnimationFrame(frame);

  return {
    setNotes,
    focusNote,
    resetView,
    zoomBy,
    nudgeOrbit,
    triggerCelebration() {
      explode(-boardWidth * 0.62, boardHeight * 0.56, -15, FIREWORK_PALETTE[0], 80);
      explode(boardWidth * 0.62, boardHeight * 0.52, -15, FIREWORK_PALETTE[2], 80);
    },
    setLocale(locale: Locale) {
      if (locale === activeLocale) return;
      activeLocale = locale;
      updateMasthead(currentNotes.length, lastSearchQuery);
      for (const entry of noteEntries) {
        const isExact = Boolean(lastExactMatchId && lastExactMatchId === entry.note._id);
        const nextTex = createStickyNoteTexture(entry.note, isExact, entry.isDimmed, activeLocale);
        nextTex.anisotropy = maxAnisotropy;
        entry.material.map = nextTex;
        entry.material.needsUpdate = true;
        entry.texture.dispose();
        entry.texture = nextTex;
      }
    },
    refreshTextures() {
      updateMasthead(currentNotes.length, lastSearchQuery);
      for (const entry of noteEntries) {
        const isExact = Boolean(lastExactMatchId && lastExactMatchId === entry.note._id);
        const nextTex = createStickyNoteTexture(entry.note, isExact, entry.isDimmed, activeLocale);
        nextTex.anisotropy = maxAnisotropy;
        entry.material.map = nextTex;
        entry.material.needsUpdate = true;
        entry.texture.dispose();
        entry.texture = nextTex;
      }
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("contextmenu", onContextMenu);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateViewportSize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearNoteMeshes();
      boardTexture.dispose();
      frameTexture.dispose();
      mastheadTexture.dispose();
      sharedNoteGeom.dispose();
      sharedShadowGeom.dispose();
      sharedPinHeadGeom.dispose();
      sharedPinStemGeom.dispose();
      fwGeom.dispose();
      starGeom.dispose();
      fwMat.dispose();
      renderer.dispose();
    },
  };
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Info,
  Play,
  RotateCcw,
} from 'lucide-react';
import { XTRIO_ASSETS } from '../constants/assets';
import type { MembershipTier, MovieDoc, SeriesDoc } from '../types/streaming';

export interface Stage3DItem {
  id: string;
  kind: 'movie' | 'series' | 'showcase';
  title: string;
  description: string;
  genre: string;
  rating: number;
  year: string;
  durationLabel?: string;
  membershipRequired: MembershipTier;
  posterUrl: string;
  movie?: MovieDoc;
  series?: SeriesDoc;
}

type CameraPreset = 'front' | 'angle' | 'low';

interface CinemaStage3DProps {
  items: Stage3DItem[];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  onSelectItem: (item: Stage3DItem) => void;
  onPlayItem: (item: Stage3DItem) => void;
  emptyAction?: React.ReactNode;
  compact?: boolean;
}

const PRESET_VIEWS: Record<
  CameraPreset,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  front: {
    label: 'Stage',
    pos: [0, 1.55, 6.7],
    target: [0, 1.32, 0.45],
  },
  angle: {
    label: 'Angle',
    pos: [2.85, 2.05, 6.1],
    target: [-0.15, 1.28, 0.35],
  },
  low: {
    label: 'Low Hero',
    pos: [-1.75, 0.85, 5.55],
    target: [0, 1.48, 0.4],
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderPosterArtwork(
  canvas: HTMLCanvasElement,
  item: Stage3DItem,
  loadedImage?: HTMLImageElement
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // Base cinema backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#16161d');
  bg.addColorStop(0.55, '#0b0b10');
  bg.addColorStop(1, '#050507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (loadedImage && loadedImage.naturalWidth > 0 && loadedImage.naturalHeight > 0) {
    // Cover-crop poster image cleanly
    const imgRatio = loadedImage.naturalWidth / loadedImage.naturalHeight;
    const canvasRatio = w / h;
    let drawW = w;
    let drawH = h;
    let offsetX = 0;
    let offsetY = 0;

    if (imgRatio > canvasRatio) {
      drawH = h;
      drawW = h * imgRatio;
      offsetX = (w - drawW) * 0.5;
    } else {
      drawW = w;
      drawH = w / imgRatio;
      offsetY = (h - drawH) * 0.5;
    }
    ctx.drawImage(loadedImage, offsetX, offsetY, drawW, drawH);

    // Subtle cinema bottom & top scrim for legibility
    const scrim = ctx.createLinearGradient(0, h * 0.42, 0, h);
    scrim.addColorStop(0, 'rgba(8, 8, 10, 0)');
    scrim.addColorStop(0.65, 'rgba(8, 8, 10, 0.72)');
    scrim.addColorStop(1, 'rgba(8, 8, 10, 0.95)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Procedural editorial cinema poster when external image is missing or CORS-locked
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.34, 16, w * 0.5, h * 0.34, w * 0.72);
    glow.addColorStop(0, 'rgba(229, 9, 20, 0.42)');
    glow.addColorStop(0.45, 'rgba(130, 12, 24, 0.16)');
    glow.addColorStop(1, 'rgba(8, 8, 10, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Architectural cinema aperture rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.36, w * 0.32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(229, 9, 20, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.36, w * 0.22, -Math.PI * 0.35, Math.PI * 0.85);
    ctx.stroke();

    // Film perforation bars on left edge
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (let i = 0; i < 11; i++) {
      drawRoundedRectPath(ctx, 18, 42 + i * 62, 12, 26, 3);
      ctx.fill();
    }
  }

  // Crimson top accent bar
  ctx.fillStyle = '#e50914';
  ctx.fillRect(0, 0, w, 6);

  // Membership / Tier label top-left
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = item.membershipRequired === 'premium' ? '#f87171' : '#a1a1aa';
  ctx.textAlign = 'left';
  ctx.fillText(
    item.membershipRequired === 'premium' ? 'XTRIO PREMIUM' : 'XTRIO STREAM',
    32,
    46
  );

  // Rating badge-free numeric accent top-right
  if (item.rating > 0) {
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f4f4f5';
    ctx.textAlign = 'right';
    ctx.fillText(item.rating.toFixed(1), w - 32, 46);
  }

  // Bottom title typography with crisp line wrapping (max 2 lines)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';

  const words = item.title.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const maxW = w - 64;

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxW) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === 1) break;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current);
  }

  const baseTitleY = h - 76 - (lines.length - 1) * 38;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 32, baseTitleY + idx * 38);
  });

  // Bottom metadata line
  ctx.font = '500 18px "DM Sans", system-ui, sans-serif';
  ctx.fillStyle = '#a1a1aa';
  const meta = [item.year || 'Cinema', item.genre || 'Feature', item.kind === 'series' ? 'Series' : 'Movie']
    .filter(Boolean)
    .join(' · ');
  ctx.fillText(meta, 32, h - 34);
}

function createFloorShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 248);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function CinemaStage3D({
  items,
  activeIndex,
  onChangeIndex,
  onSelectItem,
  onPlayItem,
  emptyAction,
  compact = false,
}: CinemaStage3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [preset, setPreset] = useState<CameraPreset>('front');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [hoveredTitle, setHoveredTitle] = useState<string | null>(null);
  const [webglStatus, setWebglStatus] = useState<'ready' | 'lost' | 'unsupported'>('ready');

  // Keep latest callbacks/indices in refs for the imperative Three.js loop
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const presetRef = useRef<CameraPreset>(preset);
  presetRef.current = preset;

  const onChangeIndexRef = useRef(onChangeIndex);
  onChangeIndexRef.current = onChangeIndex;

  const onSelectItemRef = useRef(onSelectItem);
  onSelectItemRef.current = onSelectItem;

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...PRESET_VIEWS.front.pos),
    target: new THREE.Vector3(...PRESET_VIEWS.front.target),
  });

  const safeItems = useMemo<Stage3DItem[]>(() => {
    if (items.length > 0) return items;
    return [
      {
        id: 'showcase_orbital',
        kind: 'showcase',
        title: 'Orbital Horizon',
        description:
          'Deep-space telemetry thriller exploring humanity’s first autonomous relay beyond Neptune.',
        genre: 'Sci-Fi',
        rating: 8.8,
        year: '2026',
        durationLabel: '128m',
        membershipRequired: 'free',
        posterUrl: XTRIO_ASSETS.posterOrbital,
      },
      {
        id: 'showcase_crimson',
        kind: 'showcase',
        title: 'Crimson Protocol',
        description:
          'A counter-intelligence archivist uncovers a phantom broadcast network hidden inside archival reels.',
        genre: 'Thriller',
        rating: 8.5,
        year: '2026',
        durationLabel: '116m',
        membershipRequired: 'premium',
        posterUrl: XTRIO_ASSETS.posterCrimson,
      },
      {
        id: 'showcase_deep',
        kind: 'showcase',
        title: 'Deep Current',
        description:
          'Subsea acoustic engineers track an uncharted thermal trench across the South Atlantic.',
        genre: 'Mystery',
        rating: 8.2,
        year: '2025',
        durationLabel: '122m',
        membershipRequired: 'free',
        posterUrl: XTRIO_ASSETS.posterDeepCurrent,
      },
      {
        id: 'showcase_cinema',
        kind: 'showcase',
        title: 'Midnight Screening',
        description:
          'Curated cinema and adaptive HLS playback across Free and Premium tiers.',
        genre: 'Drama',
        rating: 8.6,
        year: '2026',
        durationLabel: '134m',
        membershipRequired: 'premium',
        posterUrl: XTRIO_ASSETS.heroBackdrop1,
      },
      {
        id: 'showcase_pulse',
        kind: 'showcase',
        title: 'Nightline Dispatch',
        description:
          'An encrypted late-night radio chronicle connecting three coastal cities during a blackout.',
        genre: 'Crime',
        rating: 8.4,
        year: '2025',
        durationLabel: '110m',
        membershipRequired: 'free',
        posterUrl: XTRIO_ASSETS.heroBackdrop2,
      },
    ];
  }, [items]);

  const safeActiveIndex =
    safeItems.length > 0 ? ((activeIndex % safeItems.length) + safeItems.length) % safeItems.length : 0;
  const activeItem = safeItems[safeActiveIndex] || safeItems[0];

  const handleSelectPreset = (nextPreset: CameraPreset) => {
    setPreset(nextPreset);
    const cfg = PRESET_VIEWS[nextPreset];
    cameraGoalRef.current.pos.set(...cfg.pos);
    cameraGoalRef.current.target.set(...cfg.target);
    cameraGoalRef.current.active = true;
  };

  const handleResetView = () => {
    handleSelectPreset('front');
  };

  useEffect(() => {
    const mount = canvasMountRef.current;
    const wrapper = containerRef.current;
    if (!mount || !wrapper) return;

    // 1. Software GL probe — affects render budget only, never scene composition
    const isSoftwareGl = detectSoftwareWebGL();
    const initialW = Math.max(320, wrapper.clientWidth || 960);
    const initialH = Math.max(420, wrapper.clientHeight || 560);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglStatus('unsupported');
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialW, initialH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x08080a);
    scene.fog = new THREE.FogExp2(0x08080a, 0.044);

    const initAspect = initialW / initialH;
    const initFov = initAspect < 1 ? Math.min(58, Math.round(42 / Math.max(0.72, initAspect))) : 42;
    const camera = new THREE.PerspectiveCamera(initFov, initAspect, 0.1, 60);
    camera.position.set(...PRESET_VIEWS.front.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...PRESET_VIEWS.front.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 10.2;
    controls.minPolarAngle = 0.72;
    controls.maxPolarAngle = 1.62;
    controls.minAzimuthAngle = -1.15;
    controls.maxAzimuthAngle = 1.15;
    controls.update();

    // Environment & Lighting
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;

    const hemiLight = new THREE.HemisphereLight(0x8fa4c8, 0x0c0c12, 0.58);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e4, 2.15);
    keyLight.position.set(5.5, 8.5, 7.5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const crimsonRimLight = new THREE.DirectionalLight(0xe50914, 1.05);
    crimsonRimLight.position.set(-5.5, 3.8, -5.0);
    scene.add(crimsonRimLight);

    const disposableTextures: THREE.Texture[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      disposableTextures.push(t);
      return t;
    };

    // --- Architectural Theater Stage (multi-part composite) ---
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x101016,
        roughness: 0.44,
        metalness: 0.38,
      })
    );
    const trimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1c24,
        roughness: 0.3,
        metalness: 0.78,
      })
    );
    const crimsonAccentMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe50914,
        emissive: 0xe50914,
        emissiveIntensity: 0.85,
        roughness: 0.3,
        metalness: 0.4,
      })
    );

    // Main circular obsidian stage plinth
    const mainStageGeo = trackGeo(new THREE.CylinderGeometry(7.2, 7.6, 0.28, 48));
    const mainStageMesh = new THREE.Mesh(mainStageGeo, floorMat);
    mainStageMesh.position.set(0, -0.34, 0);
    mainStageMesh.receiveShadow = !isSoftwareGl;
    stageGroup.add(mainStageMesh);

    // Inner elevated turntable disc
    const innerDiscGeo = trackGeo(new THREE.CylinderGeometry(5.85, 6.05, 0.14, 48));
    const innerDiscMesh = new THREE.Mesh(innerDiscGeo, trimMat);
    innerDiscMesh.position.set(0, -0.14, 0);
    innerDiscMesh.receiveShadow = !isSoftwareGl;
    stageGroup.add(innerDiscMesh);

    // Crimson glowing stage ring
    const glowRingGeo = trackGeo(new THREE.TorusGeometry(5.88, 0.025, 12, 72));
    glowRingGeo.rotateX(Math.PI / 2);
    const glowRingMesh = new THREE.Mesh(glowRingGeo, crimsonAccentMat);
    glowRingMesh.position.set(0, -0.06, 0);
    stageGroup.add(glowRingMesh);

    // Outer ambient shadow/floor grounding plane
    const shadowTex = trackTex(createFloorShadowTexture());
    const groundMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      })
    );
    const groundGeo = trackGeo(new THREE.PlaneGeometry(18, 18));
    groundGeo.rotateX(-Math.PI / 2);
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.set(0, -0.49, 0);
    stageGroup.add(groundMesh);

    // Twin vertical architectural cinema towers + overhead arch framing the stage
    const archGeo = trackGeo(new THREE.TorusGeometry(6.15, 0.06, 12, 64, Math.PI));
    const archMesh = new THREE.Mesh(archGeo, trimMat);
    archMesh.position.set(0, 0.15, -3.2);
    stageGroup.add(archMesh);

    const archInnerNeonGeo = trackGeo(new THREE.TorusGeometry(6.04, 0.018, 8, 64, Math.PI));
    const archInnerNeonMesh = new THREE.Mesh(archInnerNeonGeo, crimsonAccentMat);
    archInnerNeonMesh.position.set(0, 0.15, -3.16);
    stageGroup.add(archInnerNeonMesh);

    const pillarGeo = trackGeo(new THREE.BoxGeometry(0.24, 4.4, 0.42));
    [-6.15, 6.15].forEach((xPos) => {
      const pillar = new THREE.Mesh(pillarGeo, trimMat);
      pillar.position.set(xPos, 1.85, -3.2);
      stageGroup.add(pillar);
    });

    // --- 3D Poster Carousel Ring ---
    const carouselGroup = new THREE.Group();
    scene.add(carouselGroup);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
    const cardFrameGeo = trackGeo(new THREE.BoxGeometry(1.78, 2.54, 0.1));
    const cardBevelGeo = trackGeo(new THREE.BoxGeometry(1.68, 2.44, 0.115));
    const posterPlaneGeo = trackGeo(new THREE.PlaneGeometry(1.58, 2.34));
    const pedestalBaseGeo = trackGeo(new THREE.BoxGeometry(1.45, 0.1, 0.46));
    const pedestalNeckGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.08, 0.24));
    const hitProxyGeo = trackGeo(new THREE.PlaneGeometry(1.9, 2.75));

    const sharedHitMat = trackMat(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );

    const idleBevelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262630,
        roughness: 0.35,
        metalness: 0.8,
      })
    );
    const activeBevelMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe50914,
        emissive: 0xe50914,
        emissiveIntensity: 0.72,
        roughness: 0.25,
        metalness: 0.5,
      })
    );

    interface CardNode {
      index: number;
      group: THREE.Group;
      bevelMesh: THREE.Mesh;
      hitMesh: THREE.Mesh;
      hoverLift: number;
      scaleCurrent: number;
    }

    const cardNodes: CardNode[] = [];
    const hitMeshes: THREE.Mesh[] = [];
    let currentOrbitAngle = 0;
    let hoveredIndex: number | null = null;
    let isDisposed = false;

    const count = safeItems.length;
    const radiusX = count <= 3 ? 3.2 : 4.25;
    const radiusZ = count <= 3 ? 2.1 : 3.2;

    safeItems.forEach((item, idx) => {
      const cardGroup = new THREE.Group();

      // Backing frame housing
      const housingMesh = new THREE.Mesh(cardFrameGeo, trimMat);
      housingMesh.position.set(0, 1.56, 0);
      housingMesh.castShadow = !isSoftwareGl;
      cardGroup.add(housingMesh);

      // Inner accent bezel
      const bevelMesh = new THREE.Mesh(cardBevelGeo, idleBevelMat);
      bevelMesh.position.set(0, 1.56, 0.01);
      cardGroup.add(bevelMesh);

      // High-res CanvasTexture for poster screen (guaranteed zero-CORS fallback)
      const texCanvas = document.createElement('canvas');
      texCanvas.width = 512;
      texCanvas.height = 758;
      renderPosterArtwork(texCanvas, item);

      const canvasTex = trackTex(new THREE.CanvasTexture(texCanvas));
      canvasTex.colorSpace = THREE.SRGBColorSpace;
      canvasTex.anisotropy = maxAnisotropy;

      const posterMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: canvasTex,
          roughness: 0.32,
          metalness: 0.08,
          emissive: new THREE.Color(0xffffff),
          emissiveMap: canvasTex,
          emissiveIntensity: 0.28,
        })
      );

      const posterMesh = new THREE.Mesh(posterPlaneGeo, posterMat);
      posterMesh.position.set(0, 1.56, 0.072);
      cardGroup.add(posterMesh);

      // Back face subtle dark branding panel so 360 orbit looks crisp
      const backMesh = new THREE.Mesh(posterPlaneGeo, floorMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.set(0, 1.56, -0.056);
      cardGroup.add(backMesh);

      // Floating pedestal stand beneath frame
      const pedBase = new THREE.Mesh(pedestalBaseGeo, floorMat);
      pedBase.position.set(0, 0.14, 0);
      cardGroup.add(pedBase);

      const pedNeck = new THREE.Mesh(pedestalNeckGeo, trimMat);
      pedNeck.position.set(0, 0.22, 0);
      cardGroup.add(pedNeck);

      // Invisible raycast hit proxy
      const hitMesh = new THREE.Mesh(hitProxyGeo, sharedHitMat);
      hitMesh.position.set(0, 1.56, 0.12);
      hitMesh.userData.cardIndex = idx;
      cardGroup.add(hitMesh);
      hitMeshes.push(hitMesh);

      carouselGroup.add(cardGroup);
      cardNodes.push({
        index: idx,
        group: cardGroup,
        bevelMesh,
        hitMesh,
        hoverLift: 0,
        scaleCurrent: 1,
      });

      // Attempt async image load with anonymous crossOrigin; only composites if CORS allows
      if (item.posterUrl) {
        const img = new Image();
        if (/^https?:\/\//i.test(item.posterUrl)) {
          img.crossOrigin = 'anonymous';
        }
        img.onload = () => {
          if (isDisposed) return;
          try {
            renderPosterArtwork(texCanvas, item, img);
            canvasTex.needsUpdate = true;
            requestRender();
          } catch {
            // Keep clean procedural canvas artwork if host rejects canvas read
          }
        };
        img.src = item.posterUrl;
      }
    });

    // --- Render-on-demand / Paced animation loop ---
    let rafId: number | null = null;
    let renderRequested = true;
    let lastTime = performance.now();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const downPoint = { x: 0, y: 0 };

    const positionCards = (orbitAngle: number) => {
      const step = (Math.PI * 2) / Math.max(1, cardNodes.length);
      const activeIdx = ((activeIndexRef.current % cardNodes.length) + cardNodes.length) % cardNodes.length;

      cardNodes.forEach((node) => {
        const angle = node.index * step - orbitAngle;
        const x = Math.sin(angle) * radiusX;
        const z = Math.cos(angle) * radiusZ - 1.15;
        const isActive = node.index === activeIdx;

        node.bevelMesh.material = isActive ? activeBevelMat : idleBevelMat;
        node.group.position.set(x, node.hoverLift, z);
        // Face slightly outward along arc toward the viewer camera
        node.group.rotation.y = Math.sin(angle) * 0.42;
        node.group.scale.setScalar(node.scaleCurrent);
      });
    };

    // Initial placement
    const stepInit = (Math.PI * 2) / Math.max(1, cardNodes.length);
    currentOrbitAngle = safeActiveIndex * stepInit;
    positionCards(currentOrbitAngle);

    let animating = true;

    const tick = (now: number) => {
      if (isDisposed) return;
      rafId = null;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const step = (Math.PI * 2) / Math.max(1, cardNodes.length);
      const targetIdx = ((activeIndexRef.current % cardNodes.length) + cardNodes.length) % cardNodes.length;

      // Shortest angular wrap to target card
      let targetAngle = targetIdx * step;
      let diff = targetAngle - currentOrbitAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      targetAngle = currentOrbitAngle + diff;

      const prevAngle = currentOrbitAngle;
      currentOrbitAngle = THREE.MathUtils.damp(currentOrbitAngle, targetAngle, 7.5, dt);
      let stillMoving = Math.abs(targetAngle - currentOrbitAngle) > 0.0008 || Math.abs(currentOrbitAngle - prevAngle) > 0.0005;

      // Card hover lift & active prominence scale
      cardNodes.forEach((node) => {
        const isActive = node.index === targetIdx;
        const isHovered = node.index === hoveredIndex;
        const desiredLift = isActive ? 0.14 : isHovered ? 0.08 : 0;
        const desiredScale = isActive ? 1.12 : isHovered ? 1.03 : 0.92;

        node.hoverLift = THREE.MathUtils.damp(node.hoverLift, desiredLift, 9, dt);
        node.scaleCurrent = THREE.MathUtils.damp(node.scaleCurrent, desiredScale, 9, dt);

        if (
          Math.abs(desiredLift - node.hoverLift) > 0.001 ||
          Math.abs(desiredScale - node.scaleCurrent) > 0.001
        ) {
          stillMoving = true;
        }
      });

      positionCards(currentOrbitAngle);

      // Camera preset tween
      if (cameraGoalRef.current.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoalRef.current.pos.x, 6.5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoalRef.current.pos.y, 6.5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoalRef.current.pos.z, 6.5, dt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, cameraGoalRef.current.target.x, 6.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, cameraGoalRef.current.target.y, 6.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, cameraGoalRef.current.target.z, 6.5, dt);

        if (
          camera.position.distanceToSquared(cameraGoalRef.current.pos) < 0.0004 &&
          controls.target.distanceToSquared(cameraGoalRef.current.target) < 0.0004
        ) {
          cameraGoalRef.current.active = false;
        } else {
          stillMoving = true;
        }
      }

      const controlsChanged = controls.update();
      renderer.render(scene, camera);

      if (stillMoving || controlsChanged || renderRequested) {
        renderRequested = false;
        scheduleNext();
      } else {
        animating = false;
      }
    };

    const scheduleNext = () => {
      if (isDisposed || rafId !== null) return;
      rafId = requestAnimationFrame(tick);
    };

    const requestRender = () => {
      renderRequested = true;
      if (!animating) {
        animating = true;
        lastTime = performance.now();
      }
      scheduleNext();
    };

    // Kick initial render
    scheduleNext();

    // Pointer interaction for raycast hover/click & canceling preset tween on manual orbit
    const handleControlsStart = () => {
      cameraGoalRef.current.active = false;
      requestRender();
    };
    const handleControlsChange = () => {
      requestRender();
    };

    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', handleControlsChange);

    const updatePointerRaycast = (clientX: number, clientY: number): number | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.cardIndex;
        return typeof idx === 'number' ? idx : null;
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const hitIdx = updatePointerRaycast(e.clientX, e.clientY);
      if (hitIdx !== hoveredIndex) {
        hoveredIndex = hitIdx;
        renderer.domElement.style.cursor = hitIdx !== null ? 'pointer' : 'grab';
        setHoveredTitle(hitIdx !== null ? safeItems[hitIdx]?.title || null : null);
        requestRender();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      downPoint.x = e.clientX;
      downPoint.y = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dx = e.clientX - downPoint.x;
      const dy = e.clientY - downPoint.y;
      if (dx * dx + dy * dy > 36) return; // Was a drag/orbit, not a click

      const hitIdx = updatePointerRaycast(e.clientX, e.clientY);
      if (hitIdx === null) return;

      const currentIdx =
        ((activeIndexRef.current % safeItems.length) + safeItems.length) % safeItems.length;
      if (hitIdx === currentIdx) {
        const chosen = safeItems[hitIdx];
        if (chosen) onSelectItemRef.current(chosen);
      } else {
        onChangeIndexRef.current(hitIdx);
        requestRender();
      }
    };

    const handlePointerLeave = () => {
      if (hoveredIndex !== null) {
        hoveredIndex = null;
        setHoveredTitle(null);
        renderer.domElement.style.cursor = 'grab';
        requestRender();
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // ResizeObserver for crisp viewport scaling
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 10 && height > 10) {
          const nextAspect = width / height;
          camera.aspect = nextAspect;
          camera.fov = nextAspect < 1 ? Math.min(58, Math.round(42 / Math.max(0.72, nextAspect))) : 42;
          camera.updateProjectionMatrix();
          renderer.setSize(width, height);
          requestRender();
        }
      }
    });
    resizeObserver.observe(wrapper);

    // WebGL context loss/restoration safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglStatus('lost');
    };
    const onContextRestored = () => {
      setWebglStatus('ready');
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Watch external activeIndex changes via tiny interval/trigger? No—use effect below via ref callback!
    // Store requestRender on wrapper element symbol-free via ref? Let's attach to window-free ref:
    renderTriggerRef.current = requestRender;

    return () => {
      isDisposed = true;
      renderTriggerRef.current = null;
      if (rafId !== null) cancelAnimationFrame(rafId);

      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', handleControlsChange);
      controls.dispose();

      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposableTextures.forEach((t) => t.dispose());
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [safeItems]);

  const renderTriggerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    renderTriggerRef.current?.();
  }, [activeIndex, preset]);

  const goPrev = () => {
    if (safeItems.length <= 1) return;
    onChangeIndex((safeActiveIndex - 1 + safeItems.length) % safeItems.length);
  };

  const goNext = () => {
    if (safeItems.length <= 1) return;
    onChangeIndex((safeActiveIndex + 1) % safeItems.length);
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-[#08080A] overflow-hidden select-none ${
        compact ? 'h-[430px]' : 'h-[450px] sm:h-[600px] lg:h-[640px]'
      }`}
    >
      {/* Isolated empty mount node for WebGL canvas */}
      <div ref={canvasMountRef} className="absolute inset-0" />

      {/* Subtle top and bottom edge integration gradients (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#08080A]/80 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-[#08080A] via-[#08080A]/80 to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-72 sm:w-96 bg-gradient-to-r from-[#08080A]/85 via-[#08080A]/35 to-transparent" />

      {/* WebGL fallback notice if unsupported or context lost */}
      {webglStatus !== 'ready' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#08080A]/95 p-6 text-center">
          <div className="max-w-md space-y-2">
            <p className="text-sm font-semibold text-white">
              {webglStatus === 'lost' ? '3D Graphics Context Paused' : '3D Stage Unavailable'}
            </p>
            <p className="text-xs text-zinc-400">
              Switch to Classic View above or reload if hardware acceleration is disabled in your browser.
            </p>
          </div>
        </div>
      )}

      {/* Active Title Info Overlay (Bottom-Left, zero-pill typography, unobstructed center stage) */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-16 z-10 max-w-[1440px] mx-auto flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 ${
          compact ? 'px-4' : 'px-4 sm:px-8 sm:bottom-20'
        }`}
      >
        <div className="pointer-events-auto max-w-lg space-y-2">
          <p className="text-[11px] sm:text-xs font-semibold tracking-wider text-[#E50914] uppercase">
            {activeItem.kind === 'showcase' ? '3D Cinema Showcase' : 'Featured in 3D Stage'}
            {' · '}
            {activeItem.membershipRequired === 'premium' ? 'Premium' : 'Free'}
          </p>

          <h1
            className={`font-display font-extrabold text-white tracking-tight text-balance ${
              compact ? 'text-xl' : 'text-2xl sm:text-4xl'
            }`}
          >
            {activeItem.title}
          </h1>

          <p className="text-xs sm:text-sm text-zinc-300 line-clamp-2 leading-relaxed">
            {activeItem.description}
          </p>

          <p className="text-xs text-zinc-400 font-mono-tabular">
            {activeItem.year || '—'} · {activeItem.genre}
            {activeItem.rating > 0 ? ` · ${activeItem.rating.toFixed(1)}` : ''}
            {activeItem.durationLabel ? ` · ${activeItem.durationLabel}` : ''}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {activeItem.kind !== 'showcase' ? (
              <>
                <button
                  type="button"
                  onClick={() => onPlayItem(activeItem)}
                  className="px-5 py-2.5 bg-[#E50914] hover:bg-[#F40612] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white" />
                  Watch Now
                </button>
                <button
                  type="button"
                  onClick={() => onSelectItem(activeItem)}
                  className="px-4 py-2.5 bg-[#18181F] hover:bg-[#23232D] border border-white/15 text-white text-sm font-medium rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                  More Details
                </button>
              </>
            ) : (
              emptyAction
            )}
          </div>
        </div>
      </div>

      {/* Hover hint subtle label at top-left without obstructing center stage */}
      {hoveredTitle && (
        <div className="pointer-events-none absolute top-4 left-4 sm:left-8 z-10 text-xs font-medium text-zinc-300 bg-[#111115]/95 border border-white/10 px-3 py-1.5 rounded-lg">
          {hoveredTitle} — click to focus or open
        </div>
      )}

      {/* Consolidated Bottom-Center 3D Stage Controls Dock (no backdrop-filter over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 bg-[#111116]/95 border border-white/12 rounded-xl px-2 py-1.5 shadow-xl max-w-[calc(100%-1.5rem)] overflow-x-auto no-scrollbar">
        {controlsVisible ? (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous 3D poster"
              className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 text-xs font-mono-tabular text-zinc-300 whitespace-nowrap shrink-0">
              {String(safeActiveIndex + 1).padStart(2, '0')} / {String(safeItems.length).padStart(2, '0')}
            </span>

            <button
              type="button"
              onClick={goNext}
              aria-label="Next 3D poster"
              className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="h-4 w-px bg-white/10 mx-1 shrink-0" />

            <div className="flex items-center gap-1 shrink-0">
              <Compass className="w-3.5 h-3.5 text-zinc-500 mr-0.5 hidden sm:inline" />
              {(Object.keys(PRESET_VIEWS) as CameraPreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectPreset(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    preset === key
                      ? 'bg-[#E50914] text-white'
                      : 'text-zinc-400 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {PRESET_VIEWS[key].label}
                </button>
              ))}
            </div>

            <span className="h-4 w-px bg-white/10 mx-1 shrink-0" />

            <button
              type="button"
              onClick={handleResetView}
              title="Reset 3D camera"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setControlsVisible(false)}
              title="Hide 3D controls"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setControlsVisible(true)}
            className="px-2.5 py-1 text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            Show 3D Controls
          </button>
        )}
      </div>
    </div>
  );
}

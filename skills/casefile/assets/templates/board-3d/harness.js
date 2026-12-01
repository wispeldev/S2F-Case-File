// CaseFile Fixed 3D Harness
// Manages WebGLRenderer, CasePost, responsive aspect/size/safe-area framing,
// URL diagnostic flags (?capture, ?test, ?mood=, ?size=, ?aspect=, ?safe=, ?ss=,
// ?res=, ?diag=key, ?dof=debug, ?subtitles=0|1), interactive documentary player HUD,
// free-camera + click-evidence-to-focus inspection, live WebAudio playback,
// and the full window.__casefile runtime hook contract.

import * as THREE from 'three';
import { MOOD_NAMES, SAFE_AREAS } from 'casefile/lib/case-contract.js';
import { setPrintScale } from 'casefile/lib/casekit-2d.js';
import { CasePost } from 'casefile/lib/casekit-3d.js';
import { compileCaseBoard } from 'casefile/lib/case-board.js';
import { CaseSound } from 'casefile/lib/case-sound.js';
import { CaseMusicPlayer } from 'casefile/lib/case-music.js';

function parsePair(str, re) {
  const m = re.exec(String(str ?? ''));
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function createDomLayer(id, cssText) {
  const el = document.createElement('div');
  el.id = id;
  el.style.cssText = cssText;
  document.body.appendChild(el);
  return el;
}

/**
 * Bootstraps the CaseFile 3D runtime for a case manifest and exposes `window.__casefile`.
 * @param {object} manifest
 * @param {object} [opts]
 */
export async function createHarness(manifest, opts = {}) {
  const Q = new URLSearchParams(location.search);

  const flags = {
    CAPTURE: Q.has('capture'),
    TEST: Q.has('test'),
    SCROLL: Q.get('mode') === 'scroll' || manifest?.meta?.interactiveMode === 'scroll',
    MOOD: Q.get('mood') || manifest?.meta?.mood || 'noir-tungsten',
    DIAG: Q.get('diag') || null,
    DOF_DEBUG: Q.get('dof') === 'debug' || Q.get('dof') === '1',
    SUBTITLES: Q.has('subtitles') ? Q.get('subtitles') !== '0' : true,
    SAFE: Q.get('safe') || null,
  };

  const SS = Math.max(1, Number(Q.get('ss')) || 1);
  const SIZE = parsePair(Q.get('size'), /^(\d+)x(\d+)$/i) || opts.size || null;
  const ASPECT = (() => {
    const raw = Q.get('aspect') ?? opts.aspect ?? manifest?.meta?.aspect ?? null;
    if (typeof raw === 'number') return raw;
    const p = parsePair(raw, /^([\d.]+)\s*[:x/]\s*([\d.]+)$/i);
    return p ? p[0] / p[1] : null;
  })();

  const computeFrameBox = () => {
    if (SIZE) {
      const scale = Math.min(1, innerWidth / SIZE[0], innerHeight / SIZE[1]);
      return { w: SIZE[0], h: SIZE[1], cw: SIZE[0] * scale, ch: SIZE[1] * scale, pr: SS };
    }
    const pr = Math.min(3, Math.min(devicePixelRatio || 1, 2) * SS);
    if (ASPECT) {
      const cw = Math.min(innerWidth, innerHeight * ASPECT);
      const ch = cw / ASPECT;
      return { w: Math.round(cw), h: Math.round(ch), cw, ch, pr };
    }
    return { w: innerWidth, h: innerHeight, cw: innerWidth, ch: innerHeight, pr };
  };

  // Pre-register window.__casefile with ready: false BEFORE async compile
  const hook = {
    ready: false,
    scene: null,
    camera: null,
    post: null,
    frame: 0,
    time: 0,
    buildMs: 0,
    step: () => 0,
    seek: () => 0,
    restart: () => {},
    resume: () => {},
    setMood: () => {},
    shots: () => [],
    evidence: () => [],
    checkContinuity: () => ({ ok: true, issues: [] }),
    projectPoint: () => ({ ndcX: 0, ndcY: 0, visible: false }),
    renderAudioStems: async () => ({}),
    inspect: () => ({}),
    printStats: () => ({ buildMs: 0, prints: 0, printMs: 0, mpx: 0, top: [] }),
  };
  window.__casefile = hook;

  // WebGLRenderer + HalfFloat post pipeline
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.domElement.className = 'casefile-webgl';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070a0d');

  const box0 = computeFrameBox();
  const camera = new THREE.PerspectiveCamera(34, box0.w / box0.h, 0.2, 120);
  camera.position.set(0, 0.4, 14);
  camera.lookAt(0, 0, 0);

  // Calibrate print scale for high-res / close renders (?res= overrides)
  const resOverride = Number(Q.get('res'));
  const autoPrintScale = SIZE ? Math.min(2.2, Math.max(1.0, Math.min(...SIZE) / 1080)) : 1.0;
  setPrintScale(Number.isFinite(resOverride) && resOverride > 0 ? resOverride : autoPrintScale);

  const post = new CasePost(renderer, scene, camera);
  if (flags.DOF_DEBUG) post.view = 1;

  // Compile full CaseBoard (awaits fonts, media, 2D prints, 3D meshes, lights, cue sheet)
  const board = await compileCaseBoard({
    manifest,
    renderer,
    scene,
    camera,
    post,
    aspect: manifest?.meta?.aspect || '16:9',
    moodOverride: MOOD_NAMES.includes(flags.MOOD) ? flags.MOOD : null,
  });

  if (flags.DIAG === 'key') {
    board.lights.fill.intensity = 0;
    board.lights.hemi.intensity = 0;
  }

  // Live WebAudio players (unlocked on user gesture / resume)
  const sound = new CaseSound({
    boardWidth: board.manifest.board.width,
    seed: board.manifest.meta.seed,
  });
  const music = new CaseMusicPlayer({
    tensionCurve: board.audioCueSheet.tensionCurve,
    musicCues: board.audioCueSheet.musicCues,
    musicProfile: board.audioCueSheet.musicProfile,
    musicProfileCues: board.audioCueSheet.musicProfileCues,
    seed: board.manifest.meta.seed,
  });

  let audioMuted = false;
  const unlockAudio = () => {
    const ctx = sound.unlock();
    if (ctx) {
      music.unlock(ctx);
      if (board.manifest.meta.roomTone !== 'none' && !sound.roomNode) {
        sound.startRoomTone(board.manifest.meta.roomTone, { gain: 0.22 });
      }
      if (!music.running) music.start();
    }
  };

  // Subtitle bar (respects 9:16 safe area; hidden in ?subtitles=0)
  const subtitleEl = createDomLayer(
    'casefile-subtitles',
    [
      'position:fixed',
      'left:50%',
      'transform:translateX(-50%)',
      'bottom:7.5%',
      'max-width:78%',
      'padding:8px 16px',
      'border-radius:6px',
      'background:rgba(7,10,13,0.82)',
      'border:1px solid rgba(255,235,205,0.16)',
      'color:#f4efe2',
      'font:400 17px/1.38 "CaseUI",system-ui,sans-serif',
      'text-align:center',
      'letter-spacing:0.015em',
      'text-shadow:0 1px 2px #000',
      'pointer-events:none',
      'z-index:12',
      'display:none',
    ].join(';')
  );

  // Safe-area preview overlay (?safe=all|meta|tiktok|shorts)
  const SAFE_BOXES = {
    meta: [0.14, 0.06, 0.35, 0.06],
    tiktok: [0.125, 0.111, 0.344, 0.111],
    shorts: [0.15, 0.178, 0.35, 0.044],
    all: [0.15, 0.178, 0.35, 0.111],
  };
  let safeOverlayEl = null;
  const drawSafeOverlay = (b) => {
    if (!flags.SAFE) return;
    if (!safeOverlayEl) {
      safeOverlayEl = createDomLayer(
        'casefile-safe-overlay',
        'position:absolute;pointer-events:none;z-index:15;'
      );
    }
    Object.assign(safeOverlayEl.style, {
      left: `${(innerWidth - b.cw) / 2}px`,
      top: `${(innerHeight - b.ch) / 2}px`,
      width: `${b.cw}px`,
      height: `${b.ch}px`,
    });
    const rect = SAFE_BOXES[flags.SAFE] || SAFE_BOXES.all;
    const boxHtml = ([t, r, bo, l], css) =>
      `<div style="position:absolute;top:${t * 100}%;right:${r * 100}%;bottom:${bo * 100}%;left:${l * 100}%;${css}"></div>`;
    safeOverlayEl.innerHTML =
      boxHtml(rect, 'border:2px solid rgba(255,68,58,0.9)') +
      [0.148, 0.125, 0.219]
        .map((c) => boxHtml([c, 0, c, 0], 'border-top:1px dashed rgba(255,255,255,0.8);border-bottom:1px dashed rgba(255,255,255,0.8)'))
        .join('');
  };

  // Timeline state & Free-Cam inspection state
  const duration = board.manifest.meta.duration;
  const fpsDefault = board.manifest.meta.fps || 30;
  let playing = !flags.CAPTURE && !flags.TEST;
  let freeCam = false;
  let time = 0;
  let frameIndex = 0;
  let frameInfo = { aspect: box0.w / box0.h, safeArea: SAFE_AREAS[board.manifest.meta.aspect] || SAFE_AREAS['16:9'] };

  const freeState = {
    pos: new THREE.Vector3(0, 0.5, 11),
    target: new THREE.Vector3(0, 0, 0),
    focusTarget: new THREE.Vector3(0, 0, 0),
    focusBlend: 1,
  };

  const applyFrameSize = () => {
    const b = computeFrameBox();
    renderer.setPixelRatio(b.pr);
    renderer.setSize(b.w, b.h, false);
    Object.assign(renderer.domElement.style, {
      width: `${b.cw}px`,
      height: `${b.ch}px`,
      left: `${(innerWidth - b.cw) / 2}px`,
      top: `${(innerHeight - b.ch) / 2}px`,
    });

    const aspectNum = b.w / Math.max(1, b.h);
    camera.aspect = aspectNum;
    camera.updateProjectionMatrix();
    post.setSize(b.w, b.h);
    post.bandScale = aspectNum < 1 ? 1 / Math.max(0.5, aspectNum) : 1.0;
    post.magnify = aspectNum < 1 ? 1.15 : 1.0;
    board.hud.resize(b.w, b.h);

    frameInfo = {
      aspect: aspectNum,
      safeArea:
        aspectNum <= 0.62
          ? SAFE_AREAS['9:16']
          : aspectNum <= 0.85
          ? SAFE_AREAS['4:5']
          : aspectNum <= 1.15
          ? SAFE_AREAS['1:1']
          : SAFE_AREAS['16:9'],
    };
    drawSafeOverlay(b);
  };

  addEventListener('resize', () => {
    applyFrameSize();
    renderAtCurrentState();
  });
  applyFrameSize();

  const renderAtCurrentState = () => {
    board.update(time, frameInfo, {
      freeCam,
      subtitleEl,
      showSubtitles: flags.SUBTITLES,
      subtitleMinBottomPct: flags.CAPTURE ? 0 : 14,
      aspectStr: board.manifest.meta.aspect,
    });
    if (freeCam) {
      camera.position.copy(freeState.pos);
      camera.lookAt(freeState.target);
      camera.rotation.z = 0;
      camera.updateMatrixWorld();
      post.focus.copy(freeState.target);
      post.aperture = 0.85;
    }
    post.render(time);
  };

  // Interactive Player HUD OR Scrollytelling Investigation Page (?mode=scroll)
  let hudControls = null;
  if (!flags.CAPTURE && flags.SCROLL) {
    playing = false;
    document.documentElement.style.overflowY = 'auto';
    document.body.style.overflowY = 'auto';
    renderer.domElement.style.position = 'fixed';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.zIndex = '1';

    const scrollLayer = createDomLayer(
      'casefile-scrollytelling',
      'position:relative;z-index:10;width:min(440px,90vw);margin:0 0 0 clamp(16px,4vw,56px);padding:20vh 0 45vh 0;pointer-events:none;'
    );
    const headerCard = document.createElement('section');
    headerCard.style.cssText =
      'background:rgba(8,11,15,0.84);backdrop-filter:blur(8px);border:1px solid rgba(244,239,226,0.16);border-left:4px solid #a8161a;border-radius:6px;padding:22px 24px;margin-bottom:46vh;pointer-events:auto;box-shadow:0 12px 32px rgba(0,0,0,0.55);';
    headerCard.innerHTML = `<div style="font:600 11px/1.4 'CaseTypewriter',monospace;color:#d6b98c;letter-spacing:0.12em;margin-bottom:8px;">INTERACTIVE CASE DOSSIER // SCROLL TO INVESTIGATE</div><h1 style="margin:0 0 8px 0;font:700 28px/1.2 'CaseNews',Georgia,serif;color:#f4efe2;">${board.manifest.meta.title}</h1><p style="margin:0;font:400 14px/1.5 'CaseUI',sans-serif;color:#cfc5b0;">${board.manifest.meta.subtitle || ''}</p>`;
    scrollLayer.appendChild(headerCard);

    const beats = board.manifest.shots || [];
    const subs = board.manifest.subtitles || [];
    beats.forEach((sh, idx) => {
      const sub = subs.find((s) => s.start >= sh.start - 0.5 && s.start < sh.start + sh.duration) || null;
      const card = document.createElement('section');
      card.style.cssText =
        'background:rgba(8,11,15,0.82);backdrop-filter:blur(8px);border:1px solid rgba(244,239,226,0.14);border-left:3px solid rgba(168,22,26,0.85);border-radius:6px;padding:18px 20px;margin-bottom:58vh;pointer-events:auto;box-shadow:0 10px 28px rgba(0,0,0,0.48);';
      const badge = `${String(idx + 1).padStart(2, '0')} // ${sh.start.toFixed(1)}s · ${(sh.side || 'front').toUpperCase()} · ${sh.move}`;
      const bodyText = sub?.text || sh.caption || '';
      card.innerHTML = `<div style="font:600 11px/1.3 'CaseTypewriter',monospace;color:#d6b98c;margin-bottom:6px;">${badge}</div><h2 style="margin:0 0 8px 0;font:700 20px/1.25 'CaseNews',Georgia,serif;color:#f4efe2;">${sh.name}</h2><p style="margin:0;font:400 15px/1.55 'CaseUI',sans-serif;color:#e6dfd0;">${bodyText}</p>`;
      scrollLayer.appendChild(card);
    });

    const onScrollSync = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const u = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      seek(u * duration, fpsDefault);
    };
    window.addEventListener('scroll', onScrollSync, { passive: true });
  } else if (!flags.CAPTURE) {
    hudControls = buildPlayerHud({
      manifest: board.manifest,
      initialMood: board.lights.mood,
      initialSubtitles: flags.SUBTITLES,
      onTogglePlay: () => {
        playing = !playing;
        if (playing) unlockAudio();
        syncHudUi();
      },
      onSeek: (t) => {
        playing = false;
        seek(t, fpsDefault);
        syncHudUi();
      },
      onPrevShot: () => {
        const list = board.shots();
        const prev = [...list].reverse().find((s) => s.start < time - 0.25) || list[0];
        if (prev) {
          seek(prev.heroTime ?? prev.start, fpsDefault);
          syncHudUi();
        }
      },
      onNextShot: () => {
        const list = board.shots();
        const next = list.find((s) => s.start > time + 0.1) || list[list.length - 1];
        if (next) {
          seek(next.heroTime ?? next.start, fpsDefault);
          syncHudUi();
        }
      },
      onMoodChange: (m) => {
        board.setMood(m);
        renderAtCurrentState();
      },
      onToggleSubtitles: () => {
        flags.SUBTITLES = !flags.SUBTITLES;
        renderAtCurrentState();
        syncHudUi();
      },
      onToggleFreeCam: () => {
        freeCam = !freeCam;
        if (freeCam) {
          freeState.pos.copy(camera.position);
          const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
          freeState.target.copy(camera.position).addScaledVector(fwd, Math.max(2.5, camera.position.z));
          freeState.target.z = 0;
          playing = false;
        }
        renderAtCurrentState();
        syncHudUi();
      },
      onToggleMute: () => {
        audioMuted = !audioMuted;
        sound.setMuted(audioMuted);
        music.setMuted(audioMuted);
        syncHudUi();
      },
    });
  }

  function syncHudUi() {
    if (!hudControls) return;
    hudControls.update({
      time,
      duration,
      playing,
      freeCam,
      subtitles: flags.SUBTITLES,
      muted: audioMuted,
      mood: board.lights.mood,
    });
  }

  // Free-camera drag orbit/pan + click evidence to focus
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let dragging = false;
  let dragMoved = false;
  let dragButton = 0;
  let lastX = 0;
  let lastY = 0;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragMoved = false;
    dragButton = e.button;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!flags.CAPTURE) unlockAudio();
  });

  addEventListener('pointermove', (e) => {
    if (!dragging || !freeCam) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;

    const span = Math.max(1.5, freeState.pos.distanceTo(freeState.target));
    if (dragButton === 2 || e.shiftKey) {
      // Pan across board XY
      freeState.pos.x -= dx * 0.0022 * span;
      freeState.pos.y += dy * 0.0022 * span;
      freeState.target.x -= dx * 0.0022 * span;
      freeState.target.y += dy * 0.0022 * span;
    } else {
      // Orbit around target
      const offset = freeState.pos.clone().sub(freeState.target);
      const spherical = new THREE.Spherical().setFromVector3(offset);
      spherical.theta -= dx * 0.005;
      spherical.phi = THREE.MathUtils.clamp(spherical.phi - dy * 0.005, 0.25, Math.PI * 0.82);
      offset.setFromSpherical(spherical);
      freeState.pos.copy(freeState.target).add(offset);
    }
    renderAtCurrentState();
  });

  addEventListener('pointerup', (e) => {
    if (!dragging) return;
    const wasClick = !dragMoved;
    dragging = false;

    if (wasClick && !flags.CAPTURE) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(board.evidenceEntries.map((x) => x.group), true);
      if (hits.length > 0) {
        const evId = hits[0].object.userData?.evidenceId;
        const entry = board.evidenceEntries.find((x) => x.id === evId);
        if (entry) {
          freeCam = true;
          playing = false;
          const worldCenter = new THREE.Vector3();
          entry.group.updateMatrixWorld(true);
          entry.group.getWorldPosition(worldCenter);
          const [ew, eh] = entry.ev.size;
          const dist = Math.max(2.6, Math.max(ew, eh) * 1.65);
          freeState.target.set(worldCenter.x, worldCenter.y, worldCenter.z + 0.04);
          freeState.pos.set(worldCenter.x + 0.35, worldCenter.y + 0.2, worldCenter.z + dist);
          renderAtCurrentState();
          syncHudUi();
        }
      }
    }
  });

  renderer.domElement.addEventListener(
    'wheel',
    (e) => {
      if (!freeCam) return;
      e.preventDefault();
      const offset = freeState.pos.clone().sub(freeState.target);
      const factor = Math.exp(e.deltaY * 0.0011);
      const len = THREE.MathUtils.clamp(offset.length() * factor, 1.4, 24);
      offset.setLength(len);
      freeState.pos.copy(freeState.target).add(offset);
      renderAtCurrentState();
    },
    { passive: false }
  );

  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  addEventListener('keydown', (e) => {
    if (flags.CAPTURE) return;
    if (e.code === 'Space') {
      e.preventDefault();
      playing = !playing;
      if (playing) unlockAudio();
      syncHudUi();
    } else if (e.code === 'ArrowRight') {
      playing = false;
      seek(Math.min(duration, time + 0.5), fpsDefault);
      syncHudUi();
    } else if (e.code === 'ArrowLeft') {
      playing = false;
      seek(Math.max(0, time - 0.5), fpsDefault);
      syncHudUi();
    }
  });

  // Deterministic contract methods
  function seek(t, fps = 60) {
    playing = false;
    const clamped = Math.max(0, Number.isFinite(t) ? t : 0);
    frameIndex = Math.round(clamped * fps);
    time = clamped;
    hook.frame = frameIndex;
    hook.time = time;
    renderAtCurrentState();
    syncHudUi();
    return time;
  }

  function step(sec, fps = 60) {
    playing = false;
    const dtStep = Math.max(0, Number.isFinite(sec) ? sec : 0);
    const steps = Math.max(1, Math.round(dtStep * fps));
    const h = dtStep / steps;
    for (let i = 0; i < steps; i++) {
      time += h;
      frameIndex += 1;
    }
    hook.frame = frameIndex;
    hook.time = time;
    renderAtCurrentState();
    syncHudUi();
    return time;
  }

  function restart() {
    time = 0;
    frameIndex = 0;
    freeCam = false;
    hook.frame = 0;
    hook.time = 0;
    renderAtCurrentState();
    syncHudUi();
  }

  function resume() {
    freeCam = false;
    playing = true;
    lastRafMs = performance.now();
    unlockAudio();
    syncHudUi();
  }

  function projectPoint(x, y, z) {
    camera.updateMatrixWorld();
    const v = new THREE.Vector3(x, y, z).project(camera);
    const visible =
      Number.isFinite(v.x) &&
      Number.isFinite(v.y) &&
      Number.isFinite(v.z) &&
      Math.abs(v.x) <= 1 &&
      Math.abs(v.y) <= 1 &&
      v.z >= -1 &&
      v.z <= 1;
    return { ndcX: +v.x.toFixed(5), ndcY: +v.y.toFixed(5), visible };
  }

  // Diagnostic ?test mode jumps to the best-lit front-side hero print detail
  if (flags.TEST && board.manifest.evidence.length > 0) {
    const preferredTypes = new Set(['typed_document', 'polaroid', 'newspaper_clipping', 'manila_folder']);
    const firstBackFlip = (board.manifest.board?.flips || [])
      .filter((f) => f.toSide === 'back')
      .sort((a, b) => a.t - b.t)[0];
    const maxFrontT = firstBackFlip ? Math.max(0.2, firstBackFlip.t - 0.4) : duration;

    const frontItems = board.manifest.evidence.filter(
      (ev) => (ev.side || 'front') === 'front' && ev.type !== 'tape_strip' && (ev.enterAt ?? 0) < maxFrontT
    );
    const dist2 = (ev) => {
      const px = ev.pos?.[0] ?? 0;
      const py = (ev.pos?.[1] ?? 0) - 0.5; // slight bias toward overhead spotlight hotspot
      return px * px + py * py;
    };
    const area = (ev) => (ev.size?.[0] ?? 0) * (ev.size?.[1] ?? 0);

    const heroCandidates = frontItems
      .filter((ev) => preferredTypes.has(ev.type) && area(ev) >= 4.0)
      .sort((a, b) => dist2(a) - dist2(b));
    const fallbackCandidates = [...frontItems].sort((a, b) => dist2(a) - dist2(b));
    const ev0 =
      heroCandidates[0] ||
      fallbackCandidates[0] ||
      board.manifest.evidence[Math.min(1, board.manifest.evidence.length - 1)];

    time = Math.min(maxFrontT, (ev0.enterAt ?? 0) + 1.4);
    freeCam = true;
    const camDist = Math.max(3.4, Math.max(ev0.size?.[0] ?? 2.2, ev0.size?.[1] ?? 2.6) * 1.35);
    freeState.target.set(ev0.pos[0], ev0.pos[1], 0.05);
    freeState.pos.set(ev0.pos[0] + 0.4, ev0.pos[1] + 0.2, camDist);
  }

  // Warm-up render pass BEFORE flipping ready = true
  renderAtCurrentState();
  syncHudUi();

  const _vProj = new THREE.Vector3();
  const inspect = () => ({
    buildMs: board.buildMs,
    frame: frameIndex,
    mood: board.lights.mood,
    time: +time.toFixed(4),
    evidenceCount: board.evidenceEntries.length,
    connectionCount: board.connectionEntries.length,
    shotCount: board.manifest.shots.length,
    continuity: board.checkContinuity(frameInfo),
  });

  Object.assign(hook, {
    scene,
    camera,
    post,
    frame: frameIndex,
    time,
    buildMs: board.buildMs,
    step,
    seek,
    restart,
    resume,
    setMood: (name) => {
      board.setMood(name);
      renderAtCurrentState();
      syncHudUi();
    },
    shots: () => board.shots(),
    evidence: () => board.evidence(),
    checkContinuity: () => board.checkContinuity(frameInfo),
    projectPoint: (x, y, z) => {
      camera.updateMatrixWorld();
      _vProj.set(x, y, z).project(camera);
      return {
        ndcX: +_vProj.x.toFixed(5),
        ndcY: +_vProj.y.toFixed(5),
        visible:
          Math.abs(_vProj.x) <= 1 &&
          Math.abs(_vProj.y) <= 1 &&
          _vProj.z >= -1 &&
          _vProj.z <= 1,
      };
    },
    renderAudioStems: (dur, o) => board.renderAudioStems(dur, o),
    inspect,
    printStats: (n = 10) => board.printStats(n),
    ready: true,
  });

  // Real-time interactive animation loop (pauses cleanly when step()/seek() used)
  let lastRafMs = performance.now();
  renderer.setAnimationLoop((now) => {
    if (!playing) {
      lastRafMs = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - lastRafMs) / 1000));
    lastRafMs = now;
    if (dt <= 0) return;

    const prevT = time;
    time += dt;
    if (time > duration) {
      time = 0;
      frameIndex = 0;
    } else {
      frameIndex += 1;
    }
    hook.frame = frameIndex;
    hook.time = time;

    board.triggerLiveAudio(prevT, time, sound, music);
    renderAtCurrentState();
    syncHudUi();
  });

  return {
    hook,
    board,
    renderer,
    scene,
    camera,
    post,
    projectPoint,
  };
}

// ---------------------------------------------------------------------------
// Interactive Documentary Player HUD (auto-hidden under ?capture)
// ---------------------------------------------------------------------------

function buildPlayerHud({
  manifest,
  initialMood,
  initialSubtitles,
  onTogglePlay,
  onSeek,
  onPrevShot,
  onNextShot,
  onMoodChange,
  onToggleSubtitles,
  onToggleFreeCam,
  onToggleMute,
}) {
  const bar = createDomLayer(
    'casefile-player-hud',
    [
      'position:fixed',
      'left:50%',
      'bottom:14px',
      'transform:translateX(-50%)',
      'display:flex',
      'flex-direction:column',
      'gap:6px',
      'width:min(760px,92vw)',
      'padding:10px 14px',
      'border-radius:10px',
      'background:rgba(10,14,18,0.82)',
      'backdrop-filter:blur(8px)',
      'border:1px solid rgba(255,235,205,0.14)',
      'box-shadow:0 10px 28px rgba(0,0,0,0.55)',
      'z-index:20',
      'user-select:none',
    ].join(';')
  );

  const btnCss =
    'background:rgba(255,255,255,0.08);color:#f2ede2;border:1px solid rgba(255,255,255,0.14);border-radius:5px;padding:4px 10px;font:600 12px/1.2 "CaseUI",sans-serif;cursor:pointer;';

  const topRow = document.createElement('div');
  topRow.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';

  const playBtn = document.createElement('button');
  playBtn.style.cssText = btnCss + 'min-width:64px;background:rgba(168,22,26,0.85);border-color:rgba(255,140,140,0.35);';
  playBtn.onclick = onTogglePlay;

  const prevBtn = document.createElement('button');
  prevBtn.textContent = 'Prev';
  prevBtn.style.cssText = btnCss;
  prevBtn.onclick = onPrevShot;

  const nextBtn = document.createElement('button');
  nextBtn.textContent = 'Next';
  nextBtn.style.cssText = btnCss;
  nextBtn.onclick = onNextShot;

  const timeLabel = document.createElement('span');
  timeLabel.style.cssText = 'font:400 12px/1 "CaseTypewriter",monospace;color:#d6cebc;min-width:112px;';

  const spacer = document.createElement('span');
  spacer.style.flex = '1';

  const moodSel = document.createElement('select');
  moodSel.style.cssText = btnCss + 'background:#141a20;';
  for (const m of MOOD_NAMES) {
    const opt = document.createElement('option');
    opt.value = m;
    opt.textContent = m;
    moodSel.appendChild(opt);
  }
  moodSel.value = initialMood;
  moodSel.onchange = () => onMoodChange(moodSel.value);

  const ccBtn = document.createElement('button');
  ccBtn.textContent = initialSubtitles ? 'CC: On' : 'CC: Off';
  ccBtn.style.cssText = btnCss;
  ccBtn.onclick = onToggleSubtitles;

  const camBtn = document.createElement('button');
  camBtn.textContent = 'Free Cam';
  camBtn.style.cssText = btnCss;
  camBtn.onclick = onToggleFreeCam;

  const muteBtn = document.createElement('button');
  muteBtn.textContent = 'Audio';
  muteBtn.style.cssText = btnCss;
  muteBtn.onclick = onToggleMute;

  topRow.append(playBtn, prevBtn, nextBtn, timeLabel, spacer, moodSel, ccBtn, camBtn, muteBtn);

  // Scrub slider with shot markers
  const scrubWrap = document.createElement('div');
  scrubWrap.style.cssText = 'position:relative;height:18px;display:flex;align-items:center;';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(manifest.meta.duration);
  slider.step = '0.02';
  slider.value = '0';
  slider.style.cssText = 'width:100%;accent-color:#b51c22;cursor:pointer;margin:0;position:relative;z-index:2;';
  slider.oninput = () => onSeek(Number(slider.value));
  scrubWrap.appendChild(slider);

  for (const shot of manifest.shots) {
    const pct = Math.min(100, Math.max(0, (shot.start / Math.max(0.01, manifest.meta.duration)) * 100));
    const tick = document.createElement('div');
    tick.title = `${shot.name} (${shot.start.toFixed(1)}s)`;
    tick.style.cssText = `position:absolute;left:${pct}%;top:1px;width:2px;height:14px;background:rgba(255,214,163,0.65);pointer-events:none;z-index:1;`;
    scrubWrap.appendChild(tick);
  }

  bar.append(scrubWrap, topRow);

  const fmt = (sec) => {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const rem = (s - m * 60).toFixed(1).padStart(4, '0');
    return `${String(m).padStart(2, '0')}:${rem}`;
  };

  return {
    update({ time, duration, playing, freeCam, subtitles, muted, mood }) {
      playBtn.textContent = playing ? 'Pause' : 'Play';
      slider.value = String(Math.min(duration, Math.max(0, time)));
      timeLabel.textContent = `${fmt(time)} / ${fmt(duration)}`;
      ccBtn.textContent = subtitles ? 'CC: On' : 'CC: Off';
      camBtn.textContent = freeCam ? 'Director Cam' : 'Free Cam';
      camBtn.style.background = freeCam ? 'rgba(210,150,50,0.35)' : 'rgba(255,255,255,0.08)';
      muteBtn.textContent = muted ? 'Muted' : 'Audio';
      if (moodSel.value !== mood) moodSel.value = mood;
    },
  };
}

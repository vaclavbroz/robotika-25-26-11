import * as THREE from "three";

const WORLD_SIZE = 500;
const TERRAIN_SEGMENTS = 220;
const PLAYER_HEIGHT = 1.55;
const AVATAR_BALL_RADIUS = 0.75;
const AVATAR_LABEL_Y = 1.15;
const PARACHUTE_CANOPY_Y = 2.9;
const GROUND_CONTACT_VISUAL_BIAS = 0.03;
const LABEL_PIXELS_TO_WORLD_X = 1.9 / 384;
const LABEL_PIXELS_TO_WORLD_Y = 0.48 / 96;
const AVATAR_PATTERNS = new Set(["stripes", "checker"]);
const DEFAULT_AVATAR_COLOR = "#3c74d4";
const DEFAULT_AVATAR_PATTERN = "stripes";
const MAX_PITCH = THREE.MathUtils.degToRad(75);
const FACE_PITCH_UP_BIAS = THREE.MathUtils.degToRad(4);
const LOOK_AHEAD_DISTANCE = 16.0;
const THIRD_PERSON_FOV = 62;
const FIRST_PERSON_FOV = 75;
const INPUT_SEND_HZ = 20;
const INPUT_SEND_DT = 1 / INPUT_SEND_HZ;
const INTERPOLATION_BACK_TICKS = 2;
const THIRD_PERSON_DISTANCE = 6.0;
const THIRD_PERSON_HEIGHT = 2.4;
const THIRD_PERSON_TARGET_OFFSET_Y = 0.0;
const THIRD_PERSON_MIN_TARGET_OFFSET_Y = 0.45;
const THIRD_PERSON_MIN_DISTANCE = 1.8;
const THIRD_PERSON_COLLISION_STEP = 0.1;
const THIRD_PERSON_OBSTRUCTION_STEPS = 28;
const THIRD_PERSON_LIFT_STEP = 0.12;
const THIRD_PERSON_MAX_LIFT = 1.8;
const THIRD_PERSON_CAMERA_COLLISION_RADIUS = 0.35;
const THIRD_PERSON_GROUND_CLEARANCE = 0.2;
const THIRD_PERSON_AVATAR_CLEARANCE = 0.35;
const THIRD_PERSON_LOCAL_AVATAR_CLEARANCE = 0.25;
const THIRD_PERSON_RAYCAST_MARGIN = THIRD_PERSON_CAMERA_COLLISION_RADIUS + THIRD_PERSON_GROUND_CLEARANCE;
const THIRD_PERSON_RAYCAST_NEAR = 0.02;
const THIRD_PERSON_MIN_FOLLOW_DISTANCE = 0.7;
const INPUT_BUTTON_JUMP = 1 << 0;
const INPUT_BUTTON_FORWARD = 1 << 1;
const INPUT_BUTTON_BACKWARD = 1 << 2;
const INPUT_BUTTON_LEFT = 1 << 3;
const INPUT_BUTTON_RIGHT = 1 << 4;
const INPUT_BUTTON_FIRE = 1 << 5;
const WEAPON_FLASH_DURATION_MS = 120;
const WEAPON_HIT_FLASH_DURATION_MS = 150;
const SHOT_TRACE_DURATION_MS = 120;
const MAX_SHOT_TRACES = 24;
const MAX_DAMAGE_FEED_ENTRIES = 8;
const DAMAGE_FEED_DURATION_MS = 1700;
const LOCAL_PLAYER_MAX_HEALTH_FALLBACK = 150;
const DEBUG_NET = new URLSearchParams(window.location.search).get("debugNet") === "1";
const WS_PORT = parsePort(import.meta.env.VITE_WS_PORT, 9000);
const WORLD_DECORATION_WHEEL = {
  position: { x: 64, z: -84 },
  radius: 4.4,
  tubeRadius: 0.65,
};
const WORLD_VILLAGERS = [
  {
    id: "villager-01",
    name: "Mira",
    x: 53.2,
    z: -74.8,
    yaw: 2.1,
    bodyColor: 0x8fc6ff,
    clothingColor: 0x3b3f55,
    hatColor: 0x8d5a3b,
    scale: 1,
  },
  {
    id: "villager-02",
    name: "Jirka",
    x: 70.4,
    z: -82.1,
    yaw: -0.6,
    bodyColor: 0xf2d5b8,
    clothingColor: 0x4f3f84,
    hatColor: 0x5f6f4b,
    scale: 1,
  },
  {
    id: "villager-03",
    name: "Eva",
    x: 59.8,
    z: -69.9,
    yaw: 1.8,
    bodyColor: 0xffdca9,
    clothingColor: 0x6b8f62,
    hatColor: 0x905f3f,
    scale: 0.95,
  },
  {
    id: "villager-04",
    name: "Karel",
    x: 66.6,
    z: -90.4,
    yaw: 0.5,
    bodyColor: 0xeed3aa,
    clothingColor: 0xb14f58,
    hatColor: 0x6d5c4f,
    scale: 1,
  },
];
const WORLD_DECORATION_TRIANGLES = [
  { angle: 0.4, distance: 12, height: 3.9, base: 2.7, hueShift: 0.0 },
  { angle: 2.35, distance: 12, height: 3.9, base: 2.7, hueShift: 0.12 },
  { angle: 4.7, distance: 12, height: 3.9, base: 2.7, hueShift: 0.24 },
];
const WORLD_DECORATION_MATERIAL = {
  wheelColor: 0x5f4f3a,
  wheelRimColor: 0xa8ecff,
  triangleColor: 0xffe18a,
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87c9ff);
scene.fog = new THREE.Fog(0x87c9ff, 80, 420);

const camera = new THREE.PerspectiveCamera(
  FIRST_PERSON_FOV,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const ambient = new THREE.HemisphereLight(0xe8f0ff, 0x344022, 0.62);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff2d9, 1.1);
sun.position.set(140, 220, 100);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -150;
sun.shadow.camera.right = 150;
sun.shadow.camera.top = 150;
sun.shadow.camera.bottom = -150;
scene.add(sun);

const bounce = new THREE.DirectionalLight(0xbfd2ff, 0.28);
bounce.position.set(-120, 80, -130);
scene.add(bounce);

const terrainGeometry = new THREE.PlaneGeometry(
  WORLD_SIZE,
  WORLD_SIZE,
  TERRAIN_SEGMENTS,
  TERRAIN_SEGMENTS,
);
terrainGeometry.rotateX(-Math.PI / 2);

const terrainPosition = terrainGeometry.attributes.position;
for (let i = 0; i < terrainPosition.count; i += 1) {
  const x = terrainPosition.getX(i);
  const z = terrainPosition.getZ(i);
  terrainPosition.setY(i, terrainHeight(x, z));
}
terrainGeometry.computeVertexNormals();
const terrainDetailTexture = createTerrainDetailTexture(renderer);

const terrainMaterial = new THREE.MeshStandardMaterial({
  color: 0x6f8f58,
  map: terrainDetailTexture,
  bumpMap: terrainDetailTexture,
  bumpScale: 0.45,
  roughness: 0.88,
  metalness: 0.02,
});

const terrain = new THREE.Mesh(terrainGeometry, terrainMaterial);
terrain.receiveShadow = true;
scene.add(terrain);

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(900, 32, 16),
  new THREE.MeshBasicMaterial({
    color: 0x94d6ff,
    side: THREE.BackSide,
  }),
);
scene.add(skyDome);

const worldDecoration = createWheelAndTriangles();
scene.add(worldDecoration.group);
const worldVillagers = createVillagers();
scene.add(worldVillagers.group);

const keys = {
  forward: false,
  backward: false,
  left: false,
  right: false,
};

const player = {
  position: new THREE.Vector3(0, PLAYER_HEIGHT + terrainHeight(0, 0), 0),
  courseYaw: 0,
  pitch: 0,
};

const audio = {
  context: null,
};

const net = {
  socket: null,
  connected: false,
  connecting: false,
  nickname: "pilot",
  avatarColor: DEFAULT_AVATAR_COLOR,
  avatarPattern: DEFAULT_AVATAR_PATTERN,
  playerId: null,
  tickRate: INPUT_SEND_HZ,
  interpolationDelayMs: (INTERPOLATION_BACK_TICKS / INPUT_SEND_HZ) * 1000,
  inputSeq: 0,
  inputAccumulator: 0,
  jumpQueued: false,
  fireQueued: false,
  playersById: new Map(),
  samplesByPlayerId: new Map(),
  playerAvatarsById: new Map(),
  shotVisuals: [],
  weaponFlashUntil: 0,
  weaponHitFlashUntil: 0,
  localMaxHealth: LOCAL_PLAYER_MAX_HEALTH_FALLBACK,
  damageFeed: [],
  latestServerTick: 0,
  lastStateAtMs: 0,
  sentInputs: 0,
  recvStates: 0,
  lastDebugLogAtMs: 0,
  reconnectTimer: null,
  restartExpectedUntilMs: 0,
  reconnectEnabled: false,
};

const cameraTarget = new THREE.Vector3();
const lookDirection = new THREE.Vector3();
const thirdPersonOffset = new THREE.Vector3();
const thirdPersonTarget = new THREE.Vector3();
const thirdPersonCameraCandidate = new THREE.Vector3();
const thirdPersonLine = new THREE.Vector3();
const thirdPersonLineDirection = new THREE.Vector3();
const thirdPersonLineSample = new THREE.Vector3();
const thirdPersonClosestPoint = new THREE.Vector3();
const thirdPersonAvatarCenter = new THREE.Vector3();
const rollDelta = new THREE.Vector3();
const rollAxis = new THREE.Vector3();
const rollQuat = new THREE.Quaternion();
const terrainRaycaster = new THREE.Raycaster();
let thirdPersonHeightLift = 0;
let dragLookActive = false;
let hasEverCapturedPointer = false;
let thirdPersonCamera = false;

const help = document.getElementById("help");
const crosshair = document.getElementById("crosshair");
const combatHud = document.getElementById("combat-hud");
const hpValue = document.getElementById("hp-value");
const killsValue = document.getElementById("kills-value");
const deathsValue = document.getElementById("deaths-value");
const damageFeedElement = document.getElementById("damage-feed");
const hpRoster = document.getElementById("hp-roster");
const helpTitle = document.getElementById("help-title");
const helpText = document.getElementById("help-text");
const devOverlay = document.getElementById("dev-overlay");
const devOverlayTitle = document.getElementById("dev-overlay-title");
const devOverlayText = document.getElementById("dev-overlay-text");
const nickInput = document.getElementById("nick-input");
const connectButton = document.getElementById("connect-btn");
const colorInput = document.getElementById("color-input");
const patternSelect = document.getElementById("pattern-select");
const avatarPreviewCanvas = document.getElementById("avatar-preview-canvas");
const CLIENT_UPDATE_OVERLAY_DEBOUNCE_MS = 160;

const onKey = (pressed) => (event) => {
  switch (event.code) {
    case "KeyW":
      keys.forward = pressed;
      break;
    case "KeyS":
      keys.backward = pressed;
      break;
    case "KeyA":
      keys.left = pressed;
      break;
    case "KeyD":
      keys.right = pressed;
      break;
    case "Space":
      if (pressed) net.jumpQueued = true;
      break;
    case "KeyL":
      if (pressed) togglePointerLock();
      break;
    case "KeyV":
      if (pressed && !event.repeat) {
        thirdPersonCamera = !thirdPersonCamera;
      }
      break;
    default:
      break;
  }
};

document.addEventListener("keydown", onKey(true));
document.addEventListener("keyup", onKey(false));

function lockPointer() {
  if (!net.connected) {
    return;
  }
  ensureAudioContext();
  renderer.domElement.requestPointerLock();
}

function unlockPointer() {
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
}

function togglePointerLock() {
  if (document.pointerLockElement === renderer.domElement) {
    unlockPointer();
  } else {
    lockPointer();
  }
}

help.addEventListener("click", lockPointer);
if (connectButton) {
  connectButton.addEventListener("click", startConnectFromUi);
}
if (nickInput) {
  nickInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      startConnectFromUi();
    }
  });
}
if (colorInput) {
  colorInput.addEventListener("input", onAvatarOptionsChanged);
}
if (patternSelect) {
  patternSelect.addEventListener("change", onAvatarOptionsChanged);
}

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) {
    hasEverCapturedPointer = true;
    net.fireQueued = false;
    document.body.classList.add("playing");
    document.body.classList.remove("mouse-free");
    setHelpStatus("Mouse captured. Press Esc or L to release.", "Playing");
    return;
  }

  document.body.classList.remove("playing");
  net.fireQueued = false;
  if (hasEverCapturedPointer) {
    document.body.classList.add("mouse-free");
    setHelpStatus("Mouse released. Click panel or press L to capture again.", "Mouse Free");
  }
});

document.addEventListener("mousemove", (event) => {
  const pointerLocked = document.pointerLockElement === renderer.domElement;
  if (!pointerLocked && !dragLookActive) return;

  const sensitivity = 0.0022;
  player.courseYaw += event.movementX * sensitivity;
  player.pitch -= event.movementY * sensitivity;
  player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch));
});

renderer.domElement.addEventListener("mousedown", (event) => {
  if (event.button === 0) {
    if (document.pointerLockElement === renderer.domElement) {
      net.fireQueued = true;
      return;
    }

    dragLookActive = true;
  }
});

window.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    net.fireQueued = false;
  }
  dragLookActive = false;
});

window.addEventListener("blur", () => {
  keys.forward = false;
  keys.backward = false;
  keys.left = false;
  keys.right = false;
  dragLookActive = false;
  net.jumpQueued = false;
  net.fireQueued = false;
});

const clock = new THREE.Clock();
initConnectUi();
initDevNotifications();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  sendInputTicks(dt);
  syncLocalPlayerFromServer();
  syncRenderedPlayersFromServer();
  updateShotVisuals();
  updateNetDebug();
  updateCombatHud();
  updateWeaponUi();
  updateCombatFeed();
  updateWorldVillagers(dt);

  lookDirection.set(
    Math.sin(player.courseYaw) * Math.cos(player.pitch),
    Math.sin(player.pitch),
    -Math.cos(player.courseYaw) * Math.cos(player.pitch),
  );
  const desiredFov = thirdPersonCamera ? THIRD_PERSON_FOV : FIRST_PERSON_FOV;
  if (camera.fov !== desiredFov) {
    camera.fov = desiredFov;
    camera.updateProjectionMatrix();
  }

  if (thirdPersonCamera) {
    updateThirdPersonCamera();
  } else {
    camera.position.copy(player.position);
    cameraTarget.copy(camera.position).addScaledVector(lookDirection, LOOK_AHEAD_DISTANCE);
  }
  camera.lookAt(cameraTarget);
  updateWorldDecoration(dt);

  renderer.render(scene, camera);
}

function updateThirdPersonCamera() {
  const localAvatarCenterY = player.position.y - (PLAYER_HEIGHT - AVATAR_BALL_RADIUS);
  thirdPersonOffset.copy(lookDirection).normalize();
  const playerGroundBase = terrainBaseForSphereAt(player.position.x, player.position.z, AVATAR_BALL_RADIUS);
  thirdPersonTarget.set(
    player.position.x,
    Math.max(
      player.position.y + THIRD_PERSON_TARGET_OFFSET_Y,
      playerGroundBase + AVATAR_BALL_RADIUS + THIRD_PERSON_MIN_TARGET_OFFSET_Y,
      localAvatarCenterY + AVATAR_BALL_RADIUS + 0.05,
    ),
    player.position.z,
  );

  const safeDistance = resolveThirdPersonCameraDistance();
  camera.position.copy(player.position).addScaledVector(thirdPersonOffset, -safeDistance);
  camera.position.y += THIRD_PERSON_HEIGHT + thirdPersonHeightLift;

  const requiredGroundY = terrainBaseForSphereAt(
    camera.position.x,
    camera.position.z,
    THIRD_PERSON_CAMERA_COLLISION_RADIUS,
  );
  if (camera.position.y < requiredGroundY + THIRD_PERSON_GROUND_CLEARANCE) {
    camera.position.y = requiredGroundY + THIRD_PERSON_GROUND_CLEARANCE;
  }
  cameraTarget.copy(thirdPersonTarget);
}

function resolveThirdPersonCameraDistance() {
  let bestSafeDistance = null;
  let bestSafeLift = THIRD_PERSON_MAX_LIFT;

  let distance = THIRD_PERSON_DISTANCE;
  while (distance >= THIRD_PERSON_MIN_DISTANCE) {
    for (let lift = 0; lift <= THIRD_PERSON_MAX_LIFT; lift += THIRD_PERSON_LIFT_STEP) {
      const terrainSafeDistance = getThirdPersonTerrainSafeDistance(distance, lift);
      if (terrainSafeDistance < THIRD_PERSON_MIN_FOLLOW_DISTANCE) {
        continue;
      }

      thirdPersonCameraCandidate.copy(player.position).addScaledVector(thirdPersonOffset, -terrainSafeDistance);
      thirdPersonCameraCandidate.y = player.position.y + THIRD_PERSON_HEIGHT + lift;
      if (!isThirdPersonLineClearOfLocalAvatar(thirdPersonCameraCandidate)) {
        continue;
      }

      if (isThirdPersonLineClearOfAvatars(thirdPersonCameraCandidate, thirdPersonTarget)) {
        thirdPersonHeightLift = lift;
        return terrainSafeDistance;
      }

      if (bestSafeDistance === null || terrainSafeDistance > bestSafeDistance) {
        bestSafeDistance = terrainSafeDistance;
        bestSafeLift = lift;
      }
    }

    distance -= THIRD_PERSON_COLLISION_STEP;
  }

  if (bestSafeDistance !== null) {
    thirdPersonHeightLift = bestSafeLift;
    return bestSafeDistance;
  }

  thirdPersonHeightLift = THIRD_PERSON_MAX_LIFT;
  return THIRD_PERSON_MIN_FOLLOW_DISTANCE;
}

function getThirdPersonTerrainSafeDistance(desiredDistance, lift) {
  thirdPersonCameraCandidate.copy(player.position).addScaledVector(thirdPersonOffset, -desiredDistance);
  thirdPersonCameraCandidate.y = player.position.y + THIRD_PERSON_HEIGHT + lift;

  thirdPersonLine.subVectors(thirdPersonCameraCandidate, thirdPersonTarget);
  const lineLength = thirdPersonLine.length();
  if (lineLength === 0) {
    return THIRD_PERSON_MIN_FOLLOW_DISTANCE;
  }

  thirdPersonLineDirection.copy(thirdPersonLine).normalize();
  terrainRaycaster.set(thirdPersonTarget, thirdPersonLineDirection);
  terrainRaycaster.near = THIRD_PERSON_RAYCAST_NEAR;
  terrainRaycaster.far = lineLength;
  const terrainIntersections = terrainRaycaster.intersectObject(terrain, false);

  let safeDistance = lineLength;
  if (
    terrainIntersections.length > 0 &&
    terrainIntersections[0].distance > THIRD_PERSON_RAYCAST_NEAR
  ) {
    safeDistance = Math.max(0, terrainIntersections[0].distance - THIRD_PERSON_RAYCAST_MARGIN);
  }

  const samples = THIRD_PERSON_OBSTRUCTION_STEPS * 2;
  for (let i = 1; i <= samples; i += 1) {
    const t = i / samples;
    const sampleDistance = safeDistance * t;
    thirdPersonLineSample.copy(thirdPersonLineDirection).multiplyScalar(sampleDistance).add(thirdPersonTarget);

    const terrainY = terrainBaseForSphereAt(
      thirdPersonLineSample.x,
      thirdPersonLineSample.z,
      THIRD_PERSON_CAMERA_COLLISION_RADIUS,
    );
    if (thirdPersonLineSample.y < terrainY + THIRD_PERSON_GROUND_CLEARANCE) {
      return Math.max(THIRD_PERSON_MIN_FOLLOW_DISTANCE, sampleDistance - THIRD_PERSON_COLLISION_STEP);
    }
  }

  return safeDistance;
}

function isThirdPersonCameraPlacementClear(cameraPos, targetPos) {
  if (!isThirdPersonLineClearOfTerrain(cameraPos, targetPos)) {
    return false;
  }
  if (!isThirdPersonLineClearOfAvatars(cameraPos, targetPos)) {
    return false;
  }
  return true;
}

function isThirdPersonLineClearOfTerrain(cameraPos, targetPos) {
  thirdPersonLine.subVectors(cameraPos, targetPos);
  const lineLength = thirdPersonLine.length();
  if (lineLength === 0) {
    return true;
  }

  thirdPersonLineDirection.copy(thirdPersonLine).normalize();
  terrainRaycaster.set(targetPos, thirdPersonLineDirection);
  terrainRaycaster.near = THIRD_PERSON_RAYCAST_NEAR;
  terrainRaycaster.far = lineLength;
  const terrainIntersections = terrainRaycaster.intersectObject(terrain, false);
  if (
    terrainIntersections.length > 0 &&
    terrainIntersections[0].distance < Math.max(0, lineLength - THIRD_PERSON_RAYCAST_MARGIN)
  ) {
    return false;
  }

  thirdPersonLine.subVectors(cameraPos, targetPos);
  for (let i = 1; i <= THIRD_PERSON_OBSTRUCTION_STEPS; i += 1) {
    const t = i / THIRD_PERSON_OBSTRUCTION_STEPS;
    thirdPersonLineSample.copy(targetPos).addScaledVector(thirdPersonLine, t);

    const terrainY = terrainBaseForSphereAt(
      thirdPersonLineSample.x,
      thirdPersonLineSample.z,
      THIRD_PERSON_CAMERA_COLLISION_RADIUS,
    );
    if (thirdPersonLineSample.y < terrainY + THIRD_PERSON_GROUND_CLEARANCE) {
      return false;
    }
  }
  return true;
}

function isThirdPersonLineClearOfLocalAvatar(cameraPos) {
  const localAvatarCenterY = player.position.y - (PLAYER_HEIGHT - AVATAR_BALL_RADIUS);
  const localClearanceSq = Math.pow(
    AVATAR_BALL_RADIUS + THIRD_PERSON_CAMERA_COLLISION_RADIUS + THIRD_PERSON_LOCAL_AVATAR_CLEARANCE,
    2,
  );
  thirdPersonAvatarCenter.set(player.position.x, localAvatarCenterY, player.position.z);
  return thirdPersonAvatarCenter.distanceToSquared(cameraPos) > localClearanceSq;
}

function isThirdPersonLineClearOfAvatars(cameraPos, targetPos) {
  thirdPersonLine.subVectors(cameraPos, targetPos);
  const lineLengthSq = thirdPersonLine.lengthSq();
  if (lineLengthSq === 0) {
    return true;
  }

  const clearanceSq = Math.pow(AVATAR_BALL_RADIUS + THIRD_PERSON_CAMERA_COLLISION_RADIUS + THIRD_PERSON_AVATAR_CLEARANCE, 2);

  for (const [otherId, state] of net.playersById) {
    if (otherId === net.playerId) {
      continue;
    }

    const sample = sampleInterpolatedPosition(otherId) ?? state?.position;
    if (!sample) {
      continue;
    }

    const x = Number(sample.x) || 0;
    const z = Number(sample.z) || 0;
    const worldY = terrainBaseForSphereAt(x, z, AVATAR_BALL_RADIUS) + Math.max(0, Number(sample.y) || 0) + AVATAR_BALL_RADIUS;
    thirdPersonAvatarCenter.set(x, worldY, z);

    thirdPersonClosestPoint.subVectors(thirdPersonAvatarCenter, targetPos);
    let projection = thirdPersonClosestPoint.dot(thirdPersonLine) / lineLengthSq;
    projection = THREE.MathUtils.clamp(projection, 0, 1);

    thirdPersonClosestPoint
      .copy(targetPos)
      .addScaledVector(thirdPersonLine, projection);

    if (thirdPersonClosestPoint.distanceToSquared(thirdPersonAvatarCenter) <= clearanceSq) {
      return false;
    }
  }

  return true;
}

animate();

function connectToServer() {
  clearReconnectTimer();
  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  const host = window.location.hostname || "127.0.0.1";
  const url = `${protocol}://${host}:${WS_PORT}`;

  setHelpStatus(`Connecting as ${net.nickname} to ${url}...`, "Connecting");
  net.connecting = true;
  updateConnectUi();
  const socket = new WebSocket(url);
  net.socket = socket;

  socket.addEventListener("open", () => {
    net.connected = true;
    net.connecting = false;
    net.reconnectEnabled = true;
    net.restartExpectedUntilMs = 0;
    updateConnectUi();
    socket.send(
      JSON.stringify({
        type: "hello",
        name: net.nickname,
        avatar: {
          color: net.avatarColor,
          pattern: net.avatarPattern,
        },
      }),
    );
    hideDevOverlay();
    setHelpStatus("Connected. Click panel or press L to capture mouse.", "Connected");
  });

  socket.addEventListener("message", (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }
    onServerMessage(message);
  });

  socket.addEventListener("close", () => {
    const reconnectExpected = isReconnectExpected();
    net.connected = false;
    net.connecting = false;
    net.playerId = null;
    net.weaponFlashUntil = 0;
    net.weaponHitFlashUntil = 0;
    net.damageFeed.length = 0;
    net.localMaxHealth = LOCAL_PLAYER_MAX_HEALTH_FALLBACK;
    for (const visual of net.shotVisuals) {
      if (visual?.mesh) {
        scene.remove(visual.mesh);
        visual.geometry?.dispose();
        visual.material?.dispose();
      }
    }
    net.shotVisuals.length = 0;
    net.playersById.clear();
    net.samplesByPlayerId.clear();
    if (damageFeedElement) {
      damageFeedElement.replaceChildren();
    }
    if (hpRoster) {
      hpRoster.textContent = "";
    }
    if (hpValue) {
      hpValue.textContent = `0/${LOCAL_PLAYER_MAX_HEALTH_FALLBACK}`;
    }
    if (killsValue) {
      killsValue.textContent = "0";
    }
    if (deathsValue) {
      deathsValue.textContent = "0";
    }
    if (combatHud) {
      combatHud.classList.remove("combat-hud-dead");
    }
    for (const playerId of net.playerAvatarsById.keys()) {
      removePlayerAvatar(playerId);
    }
    document.body.classList.remove("connected");
    document.body.classList.remove("playing");
    updateConnectUi();
    if (reconnectExpected && net.reconnectEnabled) {
      showDevOverlay("Server Restarting", "Server update in progress. Reconnecting soon.");
      scheduleReconnect(Math.max(250, net.restartExpectedUntilMs - performance.now()));
      setHelpStatus("Server restart in progress. Reconnecting soon.", "Reconnecting");
      return;
    }
    setHelpStatus("Disconnected from server.", "Disconnected");
  });

  socket.addEventListener("error", () => {
    net.connecting = false;
    updateConnectUi();
    if (!isReconnectExpected()) {
      setHelpStatus(`Connection error. Ensure server is running on port ${WS_PORT}.`, "Connection Error");
    }
  });
}

function onServerMessage(message) {
  if (!message || typeof message !== "object") {
    return;
  }

  if (message.type === "welcome") {
    net.playerId = message.playerId;
    if (typeof message.tickRate === "number" && Number.isFinite(message.tickRate) && message.tickRate > 0) {
      net.tickRate = message.tickRate;
      net.interpolationDelayMs = (INTERPOLATION_BACK_TICKS / net.tickRate) * 1000;
    }
    net.localMaxHealth = LOCAL_PLAYER_MAX_HEALTH_FALLBACK;
    net.damageFeed.length = 0;
    net.playersById.clear();
    net.samplesByPlayerId.clear();
    for (const playerId of net.playerAvatarsById.keys()) {
      removePlayerAvatar(playerId);
    }
    for (const visual of net.shotVisuals) {
      if (visual?.mesh) {
        scene.remove(visual.mesh);
        visual.geometry?.dispose();
        visual.material?.dispose();
      }
    }
    net.shotVisuals.length = 0;

    const snapshotPlayers = Array.isArray(message.snapshot?.players) ? message.snapshot.players : [];
    applyServerPlayerStates(snapshotPlayers, message.snapshot?.tick, { replaceAll: true });
    return;
  }

  if (message.type === "spawn") {
    if (message.state && typeof message.state.playerId === "string") {
      applyServerPlayerStates([message.state], message.tick);
    }
    return;
  }

  if (message.type === "despawn" && typeof message.playerId === "string") {
    net.playersById.delete(message.playerId);
    net.samplesByPlayerId.delete(message.playerId);
    removePlayerAvatar(message.playerId);
    return;
  }

  if (message.type === "snapshot") {
    const nextPlayers = Array.isArray(message.players) ? message.players : [];
    applyServerPlayerStates(nextPlayers, message.tick, { replaceAll: true });
    return;
  }

  if (message.type === "delta") {
    const nextPlayers = Array.isArray(message.players) ? message.players : [];
    applyServerPlayerStates(nextPlayers, message.tick);
    return;
  }

  if (message.type === "state") {
    const nextPlayers = Array.isArray(message.players) ? message.players : [];
    applyServerPlayerStates(nextPlayers, message.tick);
    return;
  }

  if (message.type === "collisions") {
    handleCollisionAudio(message.collisions);
    return;
  }

  if (message.type === "combat") {
    handleCombatEvent(message);
    return;
  }

  if (message.type === "serverRestarting") {
    const delayMs = Number(message.delayMs);
    net.restartExpectedUntilMs = performance.now() + (Number.isFinite(delayMs) ? Math.max(250, delayMs) : 1400);
    showDevOverlay("Server Restarting", message.message || "Server update in progress. Reconnecting soon.");
    return;
  }
}

function applyServerPlayerStates(playerStates, tick, options = {}) {
  const replaceAll = options.replaceAll === true;
  const now = performance.now();

  if (replaceAll) {
    net.playersById.clear();
  }

  for (const state of playerStates) {
    if (!state || typeof state.playerId !== "string") {
      continue;
    }
    if (state.playerId === net.playerId && Number.isFinite(state.health) && state.health > 0) {
      const stateHealth = Math.max(0, Math.round(state.health));
      if (stateHealth > 0) {
        net.localMaxHealth = Math.max(net.localMaxHealth, stateHealth);
      }
    }
    net.playersById.set(state.playerId, state);
    pushSample(state.playerId, state, tick, now);
  }

  if (typeof tick === "number" && Number.isFinite(tick)) {
    net.latestServerTick = Math.max(net.latestServerTick, tick);
  }

  if (replaceAll) {
    for (const playerId of net.samplesByPlayerId.keys()) {
      if (!net.playersById.has(playerId)) {
        net.samplesByPlayerId.delete(playerId);
      }
    }
    for (const playerId of net.playerAvatarsById.keys()) {
      if (!net.playersById.has(playerId)) {
        removePlayerAvatar(playerId);
      }
    }
  }

  net.lastStateAtMs = now;
  net.recvStates += 1;
}

function pushSample(playerId, state, tick, nowMs) {
  const position = state?.position;
  if (!position) {
    return;
  }

  const sample = {
    tick: Number.isFinite(tick) ? tick : net.latestServerTick,
    atMs: nowMs,
    x: Number(position.x) || 0,
    y: Number(position.y) || 0,
    z: Number(position.z) || 0,
  };

  let samples = net.samplesByPlayerId.get(playerId);
  if (!samples) {
    samples = [];
    net.samplesByPlayerId.set(playerId, samples);
  }

  const last = samples[samples.length - 1];
  if (last && last.tick === sample.tick) {
    samples[samples.length - 1] = sample;
  } else {
    samples.push(sample);
  }

  if (samples.length > 40) {
    samples.splice(0, samples.length - 40);
  }
}

function sendInputTicks(frameDt) {
  if (!net.connected || !net.socket || net.socket.readyState !== WebSocket.OPEN) {
    return;
  }

  net.inputAccumulator += frameDt;
  while (net.inputAccumulator >= INPUT_SEND_DT) {
    net.inputAccumulator -= INPUT_SEND_DT;
    const buttonsBitmask = buildButtonsBitmask();
    net.inputSeq += 1;
    net.socket.send(
      JSON.stringify({
        type: "input",
        seq: net.inputSeq,
        buttonsBitmask,
        yaw: player.courseYaw,
        pitch: player.pitch,
      }),
    );
    net.sentInputs += 1;
    net.jumpQueued = false;
  }
}

function buildButtonsBitmask() {
  let mask = 0;
  if (net.jumpQueued) mask |= INPUT_BUTTON_JUMP;
  if (net.fireQueued) mask |= INPUT_BUTTON_FIRE;
  if (keys.forward) mask |= INPUT_BUTTON_FORWARD;
  if (keys.backward) mask |= INPUT_BUTTON_BACKWARD;
  if (keys.left) mask |= INPUT_BUTTON_LEFT;
  if (keys.right) mask |= INPUT_BUTTON_RIGHT;
  return mask;
}

function syncLocalPlayerFromServer() {
  if (!net.playerId) {
    return;
  }
  const authoritative = net.playersById.get(net.playerId);
  const sample = sampleInterpolatedPosition(net.playerId);
  if (!sample && !authoritative?.position) {
    if (DEBUG_NET && net.connected) {
      const now = performance.now();
      if (net.lastStateAtMs > 0 && now - net.lastStateAtMs > 2000) {
        setHelpStatus("Connected, but no fresh state updates from server (>2s).");
      }
    }
    return;
  }

  const x = sample ? sample.x : Number(authoritative.position.x) || 0;
  const z = sample ? sample.z : Number(authoritative.position.z) || 0;
  const y = sample ? sample.y : Number(authoritative.position.y) || 0;
  const terrainY = terrainBaseForSphereAt(x, z, AVATAR_BALL_RADIUS);
  const worldY = terrainY + Math.max(0, y);
  player.position.set(x, worldY + PLAYER_HEIGHT, z);
}

function syncRenderedPlayersFromServer() {
  for (const [playerId, state] of net.playersById) {
    if (playerId === net.playerId && !thirdPersonCamera) {
      const localAvatar = net.playerAvatarsById.get(playerId);
      if (localAvatar) {
        removePlayerAvatar(playerId);
      }
      continue;
    }
    const isLocalAvatar = playerId === net.playerId;
    const avatar = getOrCreatePlayerAvatar(playerId);

    const sample = sampleInterpolatedPosition(playerId);
    const position = sample ?? state?.position;
    if (!position) {
      continue;
    }

    const x = Number(position.x) || 0;
    const y = Number(position.y) || 0;
    const z = Number(position.z) || 0;
    const terrainY = terrainBaseForSphereAt(x, z, AVATAR_BALL_RADIUS);
    const worldY = terrainY + Math.max(0, y);
    avatar.root.position.set(x, worldY + AVATAR_BALL_RADIUS, z);
    updateAvatarRolling(avatar, state?.parachuteActive === true);
    const yaw = Number(state?.yaw) || 0;
    const pitch = Number(state?.pitch) || 0;
    avatar.face.rotation.set(
      THREE.MathUtils.clamp(pitch, -MAX_PITCH, MAX_PITCH) + FACE_PITCH_UP_BIAS,
      -yaw,
      0,
      "YXZ",
    );
    avatar.parachute.visible = state?.parachuteActive === true;
    applyAvatarAppearance(avatar, state?.avatar, state?.isBot === true);
    updateAvatarLabel(avatar, state?.name, state?.isBot === true);

    if (isLocalAvatar) {
      avatar.label.visible = false;
      avatar.root.visible = true;
    } else {
      avatar.label.visible = true;
    }
  }
}

function getOrCreatePlayerAvatar(playerId) {
  const existing = net.playerAvatarsById.get(playerId);
  if (existing) {
    return existing;
  }

  const root = new THREE.Group();
  const ball = new THREE.Group();
  root.add(ball);

  const bodyGeometry = new THREE.SphereGeometry(AVATAR_BALL_RADIUS, 28, 22);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.08,
  });
  const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
  body.castShadow = true;
  ball.add(body);

  const face = new THREE.Group();
  root.add(face);

  const eyeGeometry = new THREE.SphereGeometry(0.1, 16, 14);
  const eyeMaterial = new THREE.MeshStandardMaterial({
    color: 0xf6fbff,
    emissive: 0x93cfff,
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.02,
  });
  const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
  leftEye.position.set(-0.23, 0.13, -AVATAR_BALL_RADIUS + 0.03);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.23;
  face.add(leftEye, rightEye);

  const mouthGeometry = new THREE.BoxGeometry(0.34, 0.07, 0.028);
  const mouthMaterial = new THREE.MeshStandardMaterial({ color: 0xc77b82, roughness: 0.28, metalness: 0.02 });
  const mouth = new THREE.Mesh(mouthGeometry, mouthMaterial);
  mouth.position.set(0, -0.2, -AVATAR_BALL_RADIUS + 0.043);
  mouth.rotation.z = 0.05;
  face.add(mouth);

  const toothGeometry = new THREE.BoxGeometry(0.05, 0.07, 0.025);
  const toothMaterial = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.2, metalness: 0.01 });
  const leftTooth = new THREE.Mesh(toothGeometry, toothMaterial);
  leftTooth.position.set(-0.07, -0.19, -AVATAR_BALL_RADIUS + 0.052);
  leftTooth.rotation.z = 0.1;
  const midTooth = leftTooth.clone();
  midTooth.position.x = 0;
  midTooth.rotation.z = 0;
  const rightTooth = leftTooth.clone();
  rightTooth.position.x = 0.07;
  rightTooth.rotation.z = -0.1;
  face.add(leftTooth, midTooth, rightTooth);

  const browGeometry = new THREE.BoxGeometry(0.2, 0.03, 0.03);
  const browMaterial = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.45, metalness: 0.02 });
  const leftBrow = new THREE.Mesh(browGeometry, browMaterial);
  leftBrow.position.set(-0.23, 0.27, -AVATAR_BALL_RADIUS + 0.045);
  leftBrow.rotation.z = -0.55;
  const rightBrow = leftBrow.clone();
  rightBrow.position.x = 0.23;
  rightBrow.rotation.z = 0.55;
  face.add(leftBrow, rightBrow);

  const label = createAvatarLabelSprite();
  label.position.set(0, AVATAR_LABEL_Y, 0);
  root.add(label);

  const parachute = createParachute();
  parachute.visible = false;
  root.add(parachute);

  scene.add(root);
  const avatar = {
    root,
    ball,
    face,
    bodyMaterial,
    label,
    labelTexture: label.material.map,
    labelCanvas: label.userData.labelCanvas,
    labelCtx: label.userData.labelCtx,
    parachute,
    labelName: "",
    appearanceKey: "",
    bodyPatternTexture: null,
    rollingReady: false,
  };
  net.playerAvatarsById.set(playerId, avatar);
  return avatar;
}

function updateAvatarRolling(avatar, parachuteActive = false) {
  if (!avatar.rollingReady) {
    avatar.rollingReady = true;
    avatar.lastX = avatar.root.position.x;
    avatar.lastZ = avatar.root.position.z;
    return;
  }

  const dx = avatar.root.position.x - avatar.lastX;
  const dz = avatar.root.position.z - avatar.lastZ;
  avatar.lastX = avatar.root.position.x;
  avatar.lastZ = avatar.root.position.z;

  if (parachuteActive) {
    return;
  }

  rollDelta.set(dx, 0, dz);
  const distance = rollDelta.length();
  if (distance <= 1e-6) {
    return;
  }

  rollAxis.set(rollDelta.z, 0, -rollDelta.x).normalize();
  const angle = distance / AVATAR_BALL_RADIUS;
  rollQuat.setFromAxisAngle(rollAxis, angle);
  avatar.ball.quaternion.premultiply(rollQuat);
}

function createParachute() {
  const group = new THREE.Group();

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(1.9, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({
      color: 0xfff1d6,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  canopy.position.y = PARACHUTE_CANOPY_Y;
  canopy.scale.set(1, 0.62, 1);
  canopy.castShadow = true;
  group.add(canopy);

  const stripeGeometry = new THREE.BoxGeometry(0.18, 0.04, 1.95);
  const stripeMaterial = new THREE.MeshStandardMaterial({
    color: 0xd95a43,
    roughness: 0.58,
    metalness: 0.04,
  });
  const stripeA = new THREE.Mesh(stripeGeometry, stripeMaterial);
  stripeA.position.y = PARACHUTE_CANOPY_Y + 0.05;
  stripeA.rotation.y = Math.PI / 3;
  group.add(stripeA);
  const stripeB = stripeA.clone();
  stripeB.rotation.y = -Math.PI / 3;
  group.add(stripeB);

  const lineMaterial = new THREE.LineBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.82 });
  const anchors = [
    [-0.52, 0.2, -0.52],
    [0.52, 0.2, -0.52],
    [-0.52, 0.2, 0.52],
    [0.52, 0.2, 0.52],
  ];

  for (const [x, y, z] of anchors) {
    const points = [
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x * 1.85, PARACHUTE_CANOPY_Y - 0.48, z * 1.85),
    ];
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
  }

  return group;
}

function handleCollisionAudio(rawCollisions) {
  if (!Array.isArray(rawCollisions) || rawCollisions.length === 0) {
    return;
  }

  const context = ensureAudioContext();
  if (!context || context.state !== "running") {
    return;
  }

  const listenerX = player.position.x;
  const listenerY = player.position.y;
  const listenerZ = player.position.z;
  const maxDistance = 36;

  for (const collision of rawCollisions) {
    if (!collision || typeof collision !== "object") {
      continue;
    }

    const x = Number(collision.x) || 0;
    const y = Number(collision.y) || 0;
    const z = Number(collision.z) || 0;
    const intensity = Number(collision.intensity) || 0;
    if (intensity <= 0) {
      continue;
    }

    const distance = Math.hypot(x - listenerX, y - listenerY, z - listenerZ);
    if (distance > maxDistance) {
      continue;
    }

    const distanceGain = THREE.MathUtils.clamp(1 - distance / maxDistance, 0, 1);
    const gain = THREE.MathUtils.clamp(distanceGain * distanceGain * (0.08 + intensity * 0.065), 0, 0.42);
    if (gain <= 0.001) {
      continue;
    }

    playCollisionClick(context, gain, intensity);
  }
}

function createWheelAndTriangles() {
  const group = new THREE.Group();
  const { x, z } = WORLD_DECORATION_WHEEL.position;
  const groundY = terrainHeight(x, z);

  const wheel = new THREE.Group();
  const wheelBody = new THREE.Mesh(
    new THREE.TorusGeometry(
      WORLD_DECORATION_WHEEL.radius,
      WORLD_DECORATION_WHEEL.tubeRadius,
      20,
      64,
    ),
    new THREE.MeshStandardMaterial({
      color: WORLD_DECORATION_MATERIAL.wheelColor,
      roughness: 0.38,
      metalness: 0.42,
    }),
  );
  wheelBody.castShadow = true;
  wheelBody.receiveShadow = true;
  wheelBody.rotation.x = Math.PI / 2;
  wheelBody.position.y = WORLD_DECORATION_WHEEL.radius;
  wheel.add(wheelBody);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(
      WORLD_DECORATION_WHEEL.tubeRadius * 0.25,
      WORLD_DECORATION_WHEEL.tubeRadius * 0.25,
      WORLD_DECORATION_WHEEL.radius * 2.15,
      16,
    ),
    new THREE.MeshStandardMaterial({
      color: WORLD_DECORATION_MATERIAL.wheelRimColor,
      roughness: 0.18,
      metalness: 0.82,
      emissive: 0x112734,
      emissiveIntensity: 0.15,
    }),
  );
  rim.castShadow = true;
  rim.receiveShadow = true;
  rim.rotation.z = Math.PI / 2;
  rim.position.y = WORLD_DECORATION_WHEEL.radius;
  wheel.add(rim);

  const spokeGeometry = new THREE.BoxGeometry(0.14, 0.12, WORLD_DECORATION_WHEEL.radius * 1.9);
  const spokeMaterial = new THREE.MeshStandardMaterial({
    color: WORLD_DECORATION_MATERIAL.wheelRimColor,
    roughness: 0.16,
    metalness: 0.6,
    emissive: 0x101a28,
    emissiveIntensity: 0.2,
  });
  for (let i = 0; i < 6; i += 1) {
    const spoke = new THREE.Mesh(spokeGeometry, spokeMaterial);
    spoke.position.y = WORLD_DECORATION_WHEEL.radius;
    spoke.rotation.y = (Math.PI / 3) * i;
    spoke.castShadow = true;
    spoke.receiveShadow = true;
    wheel.add(spoke);
  }

  wheel.position.set(x, groundY, z);

  const triangleMaterial = new THREE.MeshStandardMaterial({
    color: WORLD_DECORATION_MATERIAL.triangleColor,
    roughness: 0.32,
    metalness: 0.16,
    emissive: 0x3c2a00,
    emissiveIntensity: 0.15,
  });
  const triangles = [];
  for (const config of WORLD_DECORATION_TRIANGLES) {
    const geometry = new THREE.ConeGeometry(config.base, config.height, 3);
    const material = triangleMaterial.clone();
    material.color.setHSL(0.14 + config.hueShift, 0.75, 0.62);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const px = x + Math.cos(config.angle) * config.distance;
    const pz = z + Math.sin(config.angle) * config.distance;
    const triY = terrainHeight(px, pz);
    mesh.position.set(px, triY + config.height * 0.5, pz);
    mesh.rotation.y = -config.angle + Math.PI;
    mesh.rotation.x = 0.08;
    mesh.rotation.z = 0.14 * Math.sin(config.angle);
    wheel.add(mesh);
    triangles.push(mesh);
  }

  const shadowFloor = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD_DECORATION_WHEEL.radius * 1.04, 24),
    new THREE.MeshStandardMaterial({
      color: 0x2b3a48,
      roughness: 0.84,
      metalness: 0,
      transparent: true,
      opacity: 0.32,
    }),
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.set(x, groundY + 0.005, z);
  wheel.add(shadowFloor);

  group.add(wheel);
  return { group, wheel, triangles };
}

function updateWorldDecoration(dt) {
  const spinSpeed = 0.7;
  worldDecoration.wheel.rotation.y += dt * spinSpeed;
  for (let i = 0; i < worldDecoration.triangles.length; i += 1) {
    const tri = worldDecoration.triangles[i];
    const phase = (performance.now() * 0.001) + i;
    tri.rotation.z = 0.08 * Math.sin(phase * 2);
  }
}

function updateWorldVillagers() {
  const now = performance.now() * 0.001;
  for (let i = 0; i < worldVillagers.people.length; i += 1) {
    const person = worldVillagers.people[i];
    const groundY = terrainHeight(person.baseX, person.baseZ);
    const phase = person.phase;
    person.root.position.y = groundY + 0.01;
    person.root.rotation.y = person.baseYaw + Math.sin(now * 0.7 + phase) * 0.06;
    person.head.position.y = person.headBaseY + Math.sin(now * 1.8 + phase) * 0.03;
    person.legs.rotation.x = Math.sin(now * 2.3 + phase) * 0.18;
    person.legs.rotation.z = Math.cos(now * 2.3 + phase) * 0.08;
  }
}

function createVillagers() {
  const group = new THREE.Group();
  const people = [];
  for (const definition of WORLD_VILLAGERS) {
    const person = createVillagePerson(definition);
    group.add(person.root);
    people.push(person);
  }
  return { group, people };
}

function createVillagePerson(definition) {
  const root = new THREE.Group();
  const scale = Number(definition.scale) > 0 ? definition.scale : 1;
  const baseX = Number(definition.x) || 0;
  const baseZ = Number(definition.z) || 0;
  const baseYaw = Number(definition.yaw) || 0;
  const bodyColor = Number.isFinite(definition.bodyColor) ? definition.bodyColor : 0xaed8ff;
  const clothingColor = Number.isFinite(definition.clothingColor)
    ? definition.clothingColor
    : 0x3f4c60;
  const hatColor = Number.isFinite(definition.hatColor) ? definition.hatColor : 0x67452f;

  const x = baseX;
  const z = baseZ;
  root.position.set(x, terrainHeight(x, z), z);
  root.scale.setScalar(scale);
  root.rotation.y = baseYaw;

  const coat = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 0.62, 4, 8),
    new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.68,
      metalness: 0.08,
    }),
  );
  coat.position.set(0, 0.8, 0);
  coat.castShadow = true;
  root.add(coat);

  const shirt = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.22, 0.3, 4, 8),
    new THREE.MeshStandardMaterial({
      color: clothingColor,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  shirt.position.set(0, 1.08, 0);
  shirt.castShadow = true;
  root.add(shirt);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 16, 14),
    new THREE.MeshStandardMaterial({
      color: 0xf7ddc1,
      roughness: 0.58,
      metalness: 0.02,
    }),
  );
  head.position.set(0, 1.28, 0);
  root.add(head);

  const hat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.16, 14),
    new THREE.MeshStandardMaterial({
      color: hatColor,
      roughness: 0.62,
      metalness: 0.08,
    }),
  );
  hat.position.set(0, 1.46, 0);
  root.add(hat);

  const legs = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.42, 10);
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x2d3644,
    roughness: 0.8,
    metalness: 0.03,
  });
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.12, 0.27, 0);
  rightLeg.position.set(0.12, 0.27, 0);
  legs.add(leftLeg, rightLeg);
  legs.position.set(0, 0.0, 0);
  root.add(legs);

  const nameTag = createNameTagSprite(definition.name || "Vesnican");
  nameTag.position.set(0, 1.8, 0);
  root.add(nameTag);

  return {
    root,
    head,
    legs,
    baseX,
    baseZ,
    baseYaw,
    headBaseY: 1.28,
    phase: Number.isFinite(definition.phase) ? definition.phase : hashToSeed(definition.id || ""),
  };
}

function createNameTagSprite(name) {
  const safeName = sanitizeNickname(name);
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.Object3D();
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(10, 18, 28, 0.78)";
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(224, 0);
  ctx.lineTo(240, 20);
  ctx.lineTo(224, 40);
  ctx.lineTo(16, 40);
  ctx.lineTo(0, 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(200, 225, 255, 0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#f5fbff";
  ctx.font = "bold 28px Segoe UI";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(safeName, canvas.width / 2, 20);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.3, 0.35, 1);
  sprite.renderOrder = 4;
  return sprite;
}

function hashToSeed(value) {
  if (typeof value !== "string" || value.length === 0) {
    return 0.17;
  }
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 0xffffffff;
}

function handleCombatEvent(message) {
  const shots = Array.isArray(message.shots) ? message.shots : [];
  const hits = Array.isArray(message.hits) ? message.hits : [];
  if (shots.length === 0 && hits.length === 0) {
    return;
  }

  const now = performance.now();
  let localShots = 0;
  let localHits = 0;
  if (shots.some((shot) => shot?.shooterId === net.playerId)) {
    net.weaponFlashUntil = now + WEAPON_FLASH_DURATION_MS;
    localShots += 1;
  }

  for (const shot of shots) {
    const start = shot?.start;
    const end = shot?.end;
    if (!start || !end) {
      continue;
    }
    createShotTrace({
      start: {
        x: Number(start.x) || 0,
        y: Number(start.y) || 0,
        z: Number(start.z) || 0,
      },
      end: {
        x: Number(end.x) || 0,
        y: Number(end.y) || 0,
        z: Number(end.z) || 0,
      },
    });
  }

  for (const hit of hits) {
    if (!hit || typeof hit !== "object") {
      continue;
    }

    const rawDamage = Number(hit.damage);
    const damage = Number.isFinite(rawDamage) ? Math.max(0, Math.floor(rawDamage)) : 0;
    const newHealth = Number(hit.newHealth);
    const targetIsLocal = hit.targetId === net.playerId;
    const shooterIsLocal = hit.shooterId === net.playerId;
    const targetState = net.playersById.get(targetIsLocal ? hit.shooterId : hit.targetId);
    const targetName = targetState ? sanitizeNickname(targetState.name) : "Unknown";

    if (hit.targetId === net.playerId) {
      net.weaponHitFlashUntil = performance.now() + WEAPON_HIT_FLASH_DURATION_MS;
      addCombatFeedEntry(
        `- ${damage} HP (${targetName})`,
        {
          kind: "incoming",
          isKill: Number.isFinite(newHealth) && newHealth <= 0,
        },
      );
    }
    if (shooterIsLocal) {
      localHits += 1;
      const suffix = Number.isFinite(newHealth)
        ? ` -> ${Math.max(0, Math.floor(newHealth))}`
        : "";
      addCombatFeedEntry(
        `${targetName}: -${damage} HP${suffix}`,
        {
          kind: "outgoing",
          isKill: Number.isFinite(newHealth) && newHealth <= 0,
        },
      );
    }
  }

  if (localShots > 0 && localHits === 0) {
    addCombatFeedEntry("Miss", { kind: "outgoing", isKill: false });
  }
}

function createShotTrace(rawData) {
  const shotStart = rawData?.start ?? {};
  const shotEnd = rawData?.end ?? {};

  const start = {
    x: shotStart.x ?? 0,
    y: shotStart.y ?? 0,
    z: shotStart.z ?? 0,
  };
  const end = {
    x: shotEnd.x ?? 0,
    y: shotEnd.y ?? 0,
    z: shotEnd.z ?? 0,
  };

  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(start.x, start.y, start.z),
    new THREE.Vector3(end.x, end.y, end.z),
  ]);
  const material = new THREE.LineBasicMaterial({
    color: 0x97d2ff,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
  });
  const trace = new THREE.Line(geometry, material);
  trace.renderOrder = 5;
  scene.add(trace);
  net.shotVisuals.push({
    mesh: trace,
    material,
    geometry,
    expiresAt: performance.now() + SHOT_TRACE_DURATION_MS,
  });
  if (net.shotVisuals.length > MAX_SHOT_TRACES) {
    const old = net.shotVisuals.shift();
    if (old?.mesh) {
      scene.remove(old.mesh);
      old.geometry?.dispose();
      old.material?.dispose();
    }
  }
}

function updateShotVisuals() {
  const now = performance.now();
  for (let i = net.shotVisuals.length - 1; i >= 0; i -= 1) {
    const visual = net.shotVisuals[i];
    if (!visual || now < visual.expiresAt) {
      continue;
    }

    net.shotVisuals.splice(i, 1);
    if (visual.mesh) {
      scene.remove(visual.mesh);
      visual.geometry?.dispose();
      visual.material?.dispose();
    }
  }
}

function updateWeaponUi() {
  const now = performance.now();
  if (!crosshair) {
    return;
  }

  if (net.weaponFlashUntil > now || net.weaponHitFlashUntil > now) {
    const intensity = net.weaponHitFlashUntil > now ? 0.85 : 0.55;
    crosshair.style.color = net.weaponHitFlashUntil > now ? "#ffb8b8" : "#ffe1a8";
    crosshair.style.transform = `translate(-50%, -50%) scale(${1 + intensity})`;
  } else {
    crosshair.style.color = "";
    crosshair.style.transform = "translate(-50%, -50%)";
  }
}

function addCombatFeedEntry(text, options = {}) {
  if (!damageFeedElement || !text) {
    return;
  }

  net.damageFeed.push({
    text: String(text),
    kind: options?.kind === "incoming" ? "incoming" : "outgoing",
    isKill: options?.isKill === true,
    expiresAt: performance.now() + DAMAGE_FEED_DURATION_MS,
  });

  if (net.damageFeed.length > MAX_DAMAGE_FEED_ENTRIES) {
    net.damageFeed.splice(0, net.damageFeed.length - MAX_DAMAGE_FEED_ENTRIES);
  }
}

function updateCombatFeed() {
  if (!damageFeedElement) {
    return;
  }

  const now = performance.now();
  for (let i = net.damageFeed.length - 1; i >= 0; i -= 1) {
    if (net.damageFeed[i].expiresAt <= now) {
      net.damageFeed.splice(i, 1);
    }
  }

  if (net.damageFeed.length === 0) {
    if (damageFeedElement.childElementCount > 0) {
      damageFeedElement.replaceChildren();
    }
    return;
  }

  const fragment = new DocumentFragment();
  for (const entry of net.damageFeed) {
    const line = document.createElement("div");
    line.className = "damage-line";
    if (entry.kind === "incoming") {
      line.classList.add("damage-line-incoming");
    } else {
      line.classList.add("damage-line-outgoing");
    }
    if (entry.isKill) {
      line.classList.add("damage-line-kill");
    }
    const ttl = Math.max(0, entry.expiresAt - now);
    const alpha = THREE.MathUtils.clamp(ttl / DAMAGE_FEED_DURATION_MS, 0.2, 1);
    line.style.opacity = String(alpha);
    line.textContent = entry.text;
    fragment.appendChild(line);
  }
  damageFeedElement.replaceChildren(fragment);
}

function updateCombatHud() {
  const localState = net.playerId ? net.playersById.get(net.playerId) : null;

  if (combatHud) {
    combatHud.classList.toggle("combat-hud-dead", localState?.isDead === true);
  }

  if (hpValue) {
    const localHealth = Number(localState?.health);
    const maxHealth = Math.max(
      LOCAL_PLAYER_MAX_HEALTH_FALLBACK,
      Number.isFinite(net.localMaxHealth) ? net.localMaxHealth : LOCAL_PLAYER_MAX_HEALTH_FALLBACK,
    );
    hpValue.textContent = Number.isFinite(localHealth)
      ? `${Math.max(0, Math.round(localHealth))}/${maxHealth}`
      : `--/${maxHealth}`;
  }

  if (killsValue) {
    const kills = Number.isFinite(localState?.kills) ? Math.max(0, Math.round(localState.kills)) : 0;
    killsValue.textContent = String(kills);
  }

  if (deathsValue) {
    const deaths = Number.isFinite(localState?.deaths) ? Math.max(0, Math.round(localState.deaths)) : 0;
    deathsValue.textContent = String(deaths);
  }

  if (!hpRoster) {
    return;
  }

  const lines = [];
  for (const [playerId, state] of net.playersById) {
    if (playerId === net.playerId) {
      continue;
    }

    const baseName = sanitizeNickname(state?.name);
    const name = state?.isBot ? `[BOT] ${baseName}` : baseName;
    const health = Number(state?.health);
    if (!Number.isFinite(health)) {
      continue;
    }
    const deadSuffix = state?.isDead ? " ✝" : "";
    const maxHealth = Math.max(LOCAL_PLAYER_MAX_HEALTH_FALLBACK, net.localMaxHealth);
    const showHealth = Math.max(0, Math.round(health));
    lines.push(`${name}: ${showHealth}/${maxHealth}`);
    if (deadSuffix) {
      lines[lines.length - 1] += deadSuffix;
    }
  }
  hpRoster.textContent = lines.length > 0 ? lines.join("\n") : "No other players";
}

function ensureAudioContext() {
  if (!audio.context) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    audio.context = new AudioCtx();
  }

  if (audio.context.state === "suspended") {
    audio.context.resume().catch(() => {});
  }

  return audio.context;
}

function playCollisionClick(context, gainAmount, intensity) {
  const now = context.currentTime;
  const duration = 0.055;
  const oscillator = context.createOscillator();
  const gainNode = context.createGain();
  const highpass = context.createBiquadFilter();
  const pitch = 220 + Math.min(420, intensity * 120);

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(pitch, now);
  oscillator.frequency.exponentialRampToValueAtTime(Math.max(90, pitch * 0.58), now + duration);

  highpass.type = "highpass";
  highpass.frequency.setValueAtTime(110, now);

  gainNode.gain.setValueAtTime(0.0001, now);
  gainNode.gain.exponentialRampToValueAtTime(gainAmount, now + 0.006);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  oscillator.connect(highpass);
  highpass.connect(gainNode);
  gainNode.connect(context.destination);

  oscillator.start(now);
  oscillator.stop(now + duration + 0.01);
}

function applyAvatarAppearance(avatar, rawAvatarStyle, isBot = false) {
  const colorHex = normalizeAvatarColor(rawAvatarStyle?.color);
  const pattern = sanitizeAvatarPattern(rawAvatarStyle?.pattern);
  const key = `${colorHex}|${pattern}|${isBot ? "bot" : "player"}`;
  if (avatar.appearanceKey === key) {
    return;
  }
  avatar.appearanceKey = key;

  if (avatar.bodyPatternTexture) {
    avatar.bodyPatternTexture.dispose();
    avatar.bodyPatternTexture = null;
  }

  const texture = createAvatarBodyTexture(colorHex, pattern);
  avatar.bodyPatternTexture = texture;
  avatar.bodyMaterial.color.set(0xffffff);
  avatar.bodyMaterial.map = texture;
  avatar.bodyMaterial.emissive.set(isBot ? 0x281010 : 0x000000);
  avatar.bodyMaterial.emissiveIntensity = isBot ? 0.45 : 0;
  avatar.bodyMaterial.needsUpdate = true;
}

function createAvatarBodyTexture(colorHex, pattern) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  const base = new THREE.Color(colorHex);
  const dark = base.clone().multiplyScalar(0.42);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.16);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = `#${dark.getHexString()}`;
  if (pattern === "stripes") {
    const stripe = 14;
    for (let x = 0; x < size; x += stripe * 2) {
      ctx.fillRect(x, 0, stripe, size);
    }
    ctx.fillStyle = `#${light.getHexString()}`;
    for (let x = stripe; x < size; x += stripe * 2) {
      ctx.fillRect(x, 0, Math.max(2, Math.floor(stripe * 0.24)), size);
    }
  } else if (pattern === "checker") {
    const cell = 14;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        if (((x / cell) + (y / cell)) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    ctx.strokeStyle = `#${light.getHexString()}`;
    ctx.lineWidth = 1;
    for (let n = 0; n <= size; n += cell) {
      ctx.beginPath();
      ctx.moveTo(n, 0);
      ctx.lineTo(n, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, n);
      ctx.lineTo(size, n);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.4, 1.4);
  return texture;
}

function updateAvatarLabel(avatar, rawName, isBot = false) {
  const safeName = sanitizeNickname(rawName);
  const displayName = isBot ? `[BOT] ${safeName}` : safeName;
  if (avatar.labelName === displayName) {
    return;
  }
  avatar.labelName = displayName;

  const ctx = avatar.labelCtx;
  const canvas = avatar.labelCanvas;
  if (!ctx || !canvas) {
    return;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "bold 60px Segoe UI";
  const textWidth = ctx.measureText(displayName).width;
  const boxWidth = Math.max(120, Math.min(canvas.width - 8, Math.ceil(textWidth + 40)));
  const boxHeight = 92;
  const boxX = Math.floor((canvas.width - boxWidth) * 0.5);
  const boxY = Math.floor((canvas.height - boxHeight) * 0.5);

  drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 14);
  ctx.fillStyle = isBot ? "rgba(38, 8, 8, 0.82)" : "rgba(7, 12, 20, 0.72)";
  ctx.fill();
  ctx.strokeStyle = isBot ? "rgba(255, 170, 170, 0.82)" : "rgba(210, 232, 255, 0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isBot ? "#ffd6d6" : "#f3f8ff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(displayName, canvas.width / 2, canvas.height / 2);
  avatar.label.scale.set(boxWidth * LABEL_PIXELS_TO_WORLD_X, boxHeight * LABEL_PIXELS_TO_WORLD_Y, 1);
  avatar.labelTexture.needsUpdate = true;
}

function createAvatarLabelSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.9, 0.48, 1);
  sprite.renderOrder = 3;
  sprite.userData.labelCanvas = canvas;
  sprite.userData.labelCtx = ctx;
  return sprite;
}

function removePlayerAvatar(playerId) {
  const avatar = net.playerAvatarsById.get(playerId);
  if (!avatar) {
    return;
  }

  scene.remove(avatar.root);
  avatar.root.traverse((node) => {
    if (node.geometry) {
      node.geometry.dispose();
    }
    if (node.material) {
      if (Array.isArray(node.material)) {
        for (const material of node.material) {
          if (material.map) {
            material.map.dispose();
          }
          material.dispose();
        }
      } else {
        if (node.material.map) {
          node.material.map.dispose();
        }
        node.material.dispose();
      }
    }
  });
  if (avatar.labelTexture) {
    avatar.labelTexture.dispose();
  }
  net.playerAvatarsById.delete(playerId);
}

function sampleInterpolatedPosition(playerId) {
  const samples = net.samplesByPlayerId.get(playerId);
  if (!samples || samples.length < 2) {
    return null;
  }

  const renderAtMs = performance.now() - net.interpolationDelayMs;
  if (renderAtMs <= samples[0].atMs) {
    return samples[0];
  }

  const lastSample = samples[samples.length - 1];
  if (renderAtMs >= lastSample.atMs) {
    return lastSample;
  }

  for (let i = 1; i < samples.length; i += 1) {
    const current = samples[i];
    if (renderAtMs > current.atMs) {
      continue;
    }
    const previous = samples[i - 1];
    const spanMs = Math.max(1, current.atMs - previous.atMs);
    const alpha = THREE.MathUtils.clamp((renderAtMs - previous.atMs) / spanMs, 0, 1);
    return {
      x: THREE.MathUtils.lerp(previous.x, current.x, alpha),
      y: THREE.MathUtils.lerp(previous.y, current.y, alpha),
      z: THREE.MathUtils.lerp(previous.z, current.z, alpha),
    };
  }

  return lastSample;
}

function setHelpStatus(text, title = "Click to Play") {
  const nextText = text;
  const nextTitle = title;

  if (helpTitle) {
    helpTitle.textContent = nextTitle;
  }
  if (helpText) {
    helpText.textContent = nextText;
  }
}

function initConnectUi() {
  const savedNickname = window.localStorage.getItem("hra.nickname");
  const savedAvatarColor = window.localStorage.getItem("hra.avatarColor");
  const savedAvatarPattern = window.localStorage.getItem("hra.avatarPattern");
  if (typeof savedNickname === "string" && savedNickname.trim() !== "") {
    net.nickname = sanitizeNickname(savedNickname);
  }
  if (typeof savedAvatarColor === "string") {
    net.avatarColor = normalizeAvatarColor(savedAvatarColor);
  }
  if (typeof savedAvatarPattern === "string") {
    net.avatarPattern = sanitizeAvatarPattern(savedAvatarPattern);
  }
  if (nickInput) {
    nickInput.value = net.nickname;
  }
  if (colorInput) {
    colorInput.value = net.avatarColor;
  }
  if (patternSelect) {
    patternSelect.value = net.avatarPattern;
  }
  renderAvatarPreview(net.avatarColor, net.avatarPattern);
  updateConnectUi();
  setHelpStatus(
    "Enter nickname and connect. Then click panel or press L to capture mouse. Hold left mouse to shoot.",
    "Ready",
  );
}

function startConnectFromUi() {
  if (net.connected || net.connecting) {
    return;
  }
  net.reconnectEnabled = true;
  ensureAudioContext();
  net.nickname = sanitizeNickname(nickInput?.value);
  net.avatarColor = normalizeAvatarColor(colorInput?.value);
  net.avatarPattern = sanitizeAvatarPattern(patternSelect?.value);
  renderAvatarPreview(net.avatarColor, net.avatarPattern);
  if (nickInput) {
    nickInput.value = net.nickname;
  }
  if (colorInput) {
    colorInput.value = net.avatarColor;
  }
  if (patternSelect) {
    patternSelect.value = net.avatarPattern;
  }
  window.localStorage.setItem("hra.nickname", net.nickname);
  window.localStorage.setItem("hra.avatarColor", net.avatarColor);
  window.localStorage.setItem("hra.avatarPattern", net.avatarPattern);
  connectToServer();
}

function initDevNotifications() {
  if (!import.meta.hot) {
    return;
  }

  let clientUpdateOverlayTimer = null;
  import.meta.hot.on("dev:client-update-pending", (data) => {
    clearTimeout(clientUpdateOverlayTimer);
    clientUpdateOverlayTimer = setTimeout(() => {
      const delayMs = Number(data?.delayMs);
      const seconds = Math.max(1, Math.round((Number.isFinite(delayMs) ? delayMs : 1400) / 100) / 10);
      showDevOverlay("Client Updating", `Client changes detected. Reloading this tab in about ${seconds}s.`);
    }, CLIENT_UPDATE_OVERLAY_DEBOUNCE_MS);
  });
}

function showDevOverlay(title, text) {
  unlockPointer();
  if (devOverlayTitle) {
    devOverlayTitle.textContent = title;
  }
  if (devOverlayText) {
    devOverlayText.textContent = text;
  }
  if (devOverlay) {
    devOverlay.hidden = false;
  }
}

function hideDevOverlay() {
  if (devOverlay) {
    devOverlay.hidden = true;
  }
}

function scheduleReconnect(delayMs) {
  if (!net.reconnectEnabled) {
    return;
  }

  clearReconnectTimer();
  net.reconnectTimer = window.setTimeout(() => {
    net.reconnectTimer = null;
    if (!net.connected && !net.connecting) {
      connectToServer();
    }
  }, delayMs);
}

function clearReconnectTimer() {
  if (net.reconnectTimer !== null) {
    window.clearTimeout(net.reconnectTimer);
    net.reconnectTimer = null;
  }
}

function isReconnectExpected() {
  return net.restartExpectedUntilMs > performance.now();
}

function onAvatarOptionsChanged() {
  const color = normalizeAvatarColor(colorInput?.value);
  const pattern = sanitizeAvatarPattern(patternSelect?.value);
  renderAvatarPreview(color, pattern);
}

function renderAvatarPreview(colorHex, pattern) {
  if (!(avatarPreviewCanvas instanceof HTMLCanvasElement)) {
    return;
  }

  const ctx = avatarPreviewCanvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const size = avatarPreviewCanvas.width;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.5 - 1, 0, Math.PI * 2);
  ctx.clip();

  const base = new THREE.Color(colorHex);
  const dark = base.clone().multiplyScalar(0.42);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.16);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, size, size);

  if (pattern === "stripes") {
    const stripe = 10;
    ctx.fillStyle = `#${dark.getHexString()}`;
    for (let x = 0; x < size; x += stripe * 2) {
      ctx.fillRect(x, 0, stripe, size);
    }
    ctx.fillStyle = `#${light.getHexString()}`;
    for (let x = stripe; x < size; x += stripe * 2) {
      ctx.fillRect(x, 0, 2, size);
    }
  } else if (pattern === "checker") {
    const cell = 9;
    ctx.fillStyle = `#${dark.getHexString()}`;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        if (((x / cell) + (y / cell)) % 2 === 0) {
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
  }

  const gloss = ctx.createRadialGradient(size * 0.34, size * 0.28, 2, size * 0.34, size * 0.28, size * 0.46);
  gloss.addColorStop(0, "rgba(255,255,255,0.42)");
  gloss.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, size, size);

  ctx.restore();
}

function updateConnectUi() {
  document.body.classList.toggle("connected", net.connected);
  const disabled = net.connected || net.connecting;
  if (nickInput) {
    nickInput.disabled = disabled;
  }
  if (colorInput) {
    colorInput.disabled = disabled;
  }
  if (patternSelect) {
    patternSelect.disabled = disabled;
  }
  if (connectButton) {
    connectButton.disabled = disabled;
    connectButton.textContent = net.connecting ? "Connecting..." : "Connect";
  }
}

function updateNetDebug() {
  if (!DEBUG_NET) {
    return;
  }

  const now = performance.now();
  if (now - net.lastDebugLogAtMs < 1000) {
    return;
  }
  net.lastDebugLogAtMs = now;

  const stateAgeMs = net.lastStateAtMs > 0 ? Math.round(now - net.lastStateAtMs) : -1;
  console.debug(
    "[client][net]",
    `connected=${net.connected}`,
    `inputsSent=${net.sentInputs}`,
    `statesRecv=${net.recvStates}`,
    `stateAgeMs=${stateAgeMs}`,
  );
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function terrainHeight(x, z) {
  const distanceFromCenter = Math.hypot(x, z);
  const centerRadius = WORLD_SIZE * 0.2;
  const transition = WORLD_SIZE * 0.25;
  const t = THREE.MathUtils.clamp((distanceFromCenter - centerRadius) / transition, 0, 1);
  const roughness = smoothstep(t);

  const mountains = fbm(x * 0.01, z * 0.01, 4, 2.0, 0.5) * (6.0 + roughness * 11.0);
  const hills = fbm(x * 0.03, z * 0.03, 3, 2.1, 0.55) * (2.8 + roughness * 3.4);
  const ripples = fbm(x * 0.085, z * 0.085, 2, 2.0, 0.5) * 0.9;

  return mountains + hills + ripples;
}

function terrainBaseForSphereAt(x, z, radius) {
  let requiredCenterY = terrainHeight(x, z) + radius;

  const rings = [
    { scale: 0.5, samples: 8 },
    { scale: 0.95, samples: 12 },
  ];

  for (const ring of rings) {
    const d = radius * ring.scale;
    const centerLift = Math.sqrt(Math.max(0, radius * radius - d * d));
    for (let i = 0; i < ring.samples; i += 1) {
      const angle = (i / ring.samples) * Math.PI * 2;
      const sx = x + Math.cos(angle) * d;
      const sz = z + Math.sin(angle) * d;
      const h = terrainHeight(sx, sz);
      requiredCenterY = Math.max(requiredCenterY, h + centerLift);
    }
  }

  return requiredCenterY - radius - GROUND_CONTACT_VISUAL_BIAS;
}

function fbm(x, z, octaves, lacunarity, gain) {
  let sum = 0;
  let amp = 1;
  let freq = 1;

  for (let i = 0; i < octaves; i += 1) {
    sum += amp * valueNoise(x * freq, z * freq);
    freq *= lacunarity;
    amp *= gain;
  }

  return sum;
}

function valueNoise(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const tz = z - z0;

  const u = smoothstep(tx);
  const v = smoothstep(tz);

  const n00 = rand2(x0, z0);
  const n10 = rand2(x0 + 1, z0);
  const n01 = rand2(x0, z0 + 1);
  const n11 = rand2(x0 + 1, z0 + 1);

  const nx0 = THREE.MathUtils.lerp(n00, n10, u);
  const nx1 = THREE.MathUtils.lerp(n01, n11, u);
  return THREE.MathUtils.lerp(nx0, nx1, v) * 2 - 1;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function rand2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function sanitizeNickname(rawName) {
  if (typeof rawName !== "string") {
    return "pilot";
  }
  const cleaned = rawName.replace(/\s+/g, " ").trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : "pilot";
}

function normalizeAvatarColor(rawColor) {
  if (typeof rawColor !== "string") {
    return DEFAULT_AVATAR_COLOR;
  }
  const trimmed = rawColor.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return DEFAULT_AVATAR_COLOR;
}

function sanitizeAvatarPattern(rawPattern) {
  if (typeof rawPattern !== "string") {
    return DEFAULT_AVATAR_PATTERN;
  }
  return AVATAR_PATTERNS.has(rawPattern) ? rawPattern : DEFAULT_AVATAR_PATTERN;
}

function parsePort(value, fallback) {
  const parsed = Number(value);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535) {
    return parsed;
  }
  return fallback;
}

function drawRoundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width * 0.5, height * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function createTerrainDetailTexture(rendererInstance) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  ctx.fillStyle = "#8aac70";
  ctx.fillRect(0, 0, size, size);

  // Macro checker gives better motion perception than fine noise alone.
  const macro = 32;
  for (let y = 0; y < size; y += macro) {
    for (let x = 0; x < size; x += macro) {
      const even = ((x / macro) + (y / macro)) % 2 === 0;
      ctx.fillStyle = even ? "rgba(120, 152, 96, 0.22)" : "rgba(86, 120, 68, 0.22)";
      ctx.fillRect(x, y, macro, macro);
    }
  }

  for (let i = 0; i < 3600; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const shade = 112 + Math.floor(Math.random() * 72);
    ctx.fillStyle = `rgb(${shade - 22}, ${shade}, ${shade - 28})`;
    ctx.fillRect(x, y, 1, 1);
  }

  ctx.strokeStyle = "rgba(55, 82, 44, 0.45)";
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 20) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - size, size);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(132, 170, 108, 0.22)";
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(56, 56);
  texture.anisotropy = rendererInstance.capabilities.getMaxAnisotropy();
  return texture;
}

import { PlayerState } from "./player-state.js";

const WORLD_DECORATION_WHEEL = {
  type: "wheel",
  x: 64,
  z: -84,
  majorRadius: 4.4,
  tubeRadius: 0.65,
  minY: -0.2,
  maxY: 6.8,
};
const WORLD_DECORATION_TRIANGLES = [
  { angle: 0.4, distance: 12, height: 3.9, base: 2.7, top: 0.15 },
  { angle: 2.35, distance: 12, height: 3.9, base: 2.7, top: 0.15 },
  { angle: 4.7, distance: 12, height: 3.9, base: 2.7, top: 0.15 },
];
const WORLD_DECORATION_COLLIDERS = createWorldDecorationColliders();
const DEFAULT_HUMAN_SHOT_COUNT = 2;
const DEFAULT_SHOT_SPREAD_RADIANS = 0.0045;
const DEFAULT_WEAPON_DAMAGE = 20;
const DEFAULT_WEAPON_RANGE = 250;
const DEFAULT_WEAPON_MUZZLE_HEIGHT = 0.68;
const DEFAULT_WEAPON_TARGET_HEIGHT = 0.75;
const DEFAULT_WEAPON_TARGET_RADIUS = 0.85;
const DEFAULT_BOT_TARGET_RADIUS_BOOST = 0.35;
const DEFAULT_WEAPON_RESPAWN_SECONDS = 2.8;
const DEFAULT_WEAPON_ORIGIN_FORWARD_OFFSET = 0;
const DEFAULT_BOT_AGGRO_RANGE = 140;
const DEFAULT_BOT_FIRE_RANGE = 90;
const DEFAULT_BOT_STRAFE_SWITCH_SECONDS = 1.6;
const FIXED_BOT_SPAWNS = [
  { x: 54, z: -76 },
  { x: 72, z: -78 },
  { x: 58, z: -94 },
  { x: 76, z: -92 },
  { x: 64, z: -68 },
  { x: 48, z: -86 },
  { x: 80, z: -84 },
];

export class WorldState {
  constructor() {
    this.tick = 0;
    this.players = new Map();
    this.recentCollisions = [];
    this.recentShots = [];
    this.recentHits = [];
  }

  incrementTick() {
    this.tick += 1;
    return this.tick;
  }

  simulateTick(dtSeconds, config) {
    this.incrementTick();
    this.recentCollisions = [];
    this.recentShots = [];
    this.recentHits = [];
    const safeConfig = config ?? {};
    const previousPositionsById = new Map();
    const shootersWithShotRequest = [];
    for (const player of this.players.values()) {
      this.updateRespawn(player, dtSeconds, safeConfig);
      this.updateBotBehavior(player, dtSeconds, safeConfig);
      previousPositionsById.set(player.playerId, {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
      });
      player.simulateTick(dtSeconds, safeConfig);
      if (player.consumeShotRequest()) {
        shootersWithShotRequest.push(player);
      }
    }
    this.resolveStaticObstacleCollisions(safeConfig, previousPositionsById);
    this.resolvePlayerCollisions(safeConfig, previousPositionsById);
    for (const shooter of shootersWithShotRequest) {
      const shotCount = shooter.isBot ? 1 : this.getShotCountForPlayer(shooter);
      for (let index = 0; index < shotCount; index += 1) {
        this.handleShot(shooter, safeConfig, index, shotCount);
      }
    }
    const spawnBots = typeof this.ensureInitialBots === "function"
      ? this.ensureInitialBots
      : typeof this.ensureInitialBotPopulation === "function"
        ? this.ensureInitialBotPopulation
        : null;
    if (typeof spawnBots === "function") {
      spawnBots.call(this, safeConfig, Number.isFinite(safeConfig.initialBotCount) ? Math.max(1, Math.floor(safeConfig.initialBotCount)) : 3);
    }
    return this.tick;
  }

  getShotCountForPlayer(player) {
    if (player && player.isBot) {
      return 1;
    }
    return DEFAULT_HUMAN_SHOT_COUNT;
  }

  handleShot(shooter, config, shotIndex = 0, shotCount = 1) {
    if (!shooter || shooter.isDead) {
      return;
    }

    const muzzleHeight = safeNumber(config.weaponMuzzleHeight, DEFAULT_WEAPON_MUZZLE_HEIGHT);
    const weaponRange = Math.max(0.01, safeNumber(config.weaponRange, DEFAULT_WEAPON_RANGE));
    const halfShotCount = Math.max(1, shotCount);
    const spreadRatio = halfShotCount > 1 ? (shotIndex / (halfShotCount - 1) - 0.5) : 0;
    const spread = safeNumber(config.weaponSpreadRadians, DEFAULT_SHOT_SPREAD_RADIANS);
    const yaw = shooter.yaw + spreadRatio * spread * 2;
    const pitch = shooter.pitch + spreadRatio * spread * 0.45;
    const bodyYaw = shooter.yaw;
    const shooterBodyCenter = this.getEntityBodyCenter(shooter, muzzleHeight);
    const bodyForward = {
      x: Math.sin(bodyYaw),
      z: -Math.cos(bodyYaw),
    };
    const originForwardOffset = safeNumber(config.weaponOriginForwardOffset, DEFAULT_WEAPON_ORIGIN_FORWARD_OFFSET);
    const start = {
      x: shooterBodyCenter.x + bodyForward.x * originForwardOffset,
      y: shooterBodyCenter.y,
      z: shooterBodyCenter.z + bodyForward.z * originForwardOffset,
    };
    const shotDirection = this.calculateShotDirection(yaw, pitch);
    const end = {
      x: start.x + shotDirection.x * weaponRange,
      y: start.y + shotDirection.y * weaponRange,
      z: start.z + shotDirection.z * weaponRange,
    };

    this.recentShots.push({
      shooterId: shooter.playerId,
      shotIndex,
      totalShots: halfShotCount,
      start,
      end,
      tick: this.tick,
    });

    const hit = this.resolveShotHit(shooter, start, end, config);
    if (!hit) {
      return;
    }

    const target = hit.player;
    const damage = safeNumber(config.weaponDamage, DEFAULT_WEAPON_DAMAGE);
    const wasKilled = target.applyDamage(damage);
    this.recentHits.push({
      shooterId: shooter.playerId,
      targetId: target.playerId,
      damage,
      newHealth: target.health,
      distance: hit.distance,
      point: hit.point,
      tick: this.tick,
    });

    if (wasKilled) {
      shooter.kills += 1;
      target.respawnIn = safeNumber(config.weaponRespawnSeconds, DEFAULT_WEAPON_RESPAWN_SECONDS);
    }
  }

  resolveShotHit(shooter, start, end, config) {
    const targetHeight = safeNumber(config.weaponTargetHeight, DEFAULT_WEAPON_TARGET_HEIGHT);
    const baseTargetRadius = safeNumber(config.weaponTargetRadius, DEFAULT_WEAPON_TARGET_RADIUS);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const dz = end.z - start.z;
    const lineLengthSq = dx * dx + dy * dy + dz * dz;
    if (lineLengthSq <= 0) {
      return null;
    }

    let closestHit = null;

    for (const target of this.players.values()) {
      if (!target || target === shooter || target.isDead) {
        continue;
      }
      const targetRadius = this.getTargetRadiusForShot(baseTargetRadius, target);
      const targetBodyCenter = this.getEntityBodyCenter(target, targetHeight);
      const radiusSq = targetRadius * targetRadius;
      const cx = targetBodyCenter.x;
      const cy = targetBodyCenter.y;
      const cz = targetBodyCenter.z;
      const tNumerator =
        (cx - start.x) * dx + (cy - start.y) * dy + (cz - start.z) * dz;
      const t = clamp(tNumerator / lineLengthSq, 0, 1);
      const closestX = start.x + dx * t;
      const closestY = start.y + dy * t;
      const closestZ = start.z + dz * t;
      const distSq =
        (cx - closestX) * (cx - closestX) +
        (cy - closestY) * (cy - closestY) +
        (cz - closestZ) * (cz - closestZ);
      if (distSq > radiusSq) {
        continue;
      }

      const distance = Math.hypot(closestX - start.x, closestY - start.y, closestZ - start.z);
      if (!closestHit || distance < closestHit.distance) {
        closestHit = {
          player: target,
          distance,
          point: { x: closestX, y: closestY, z: closestZ },
          t,
        };
      }
    }

    return closestHit;
  }

  calculateShotDirection(yaw, pitch) {
    const clampedPitch = clamp(pitch, -Math.PI / 2, Math.PI / 2);
    const cosPitch = Math.cos(clampedPitch);
    return {
      x: Math.sin(yaw) * cosPitch,
      y: Math.sin(clampedPitch),
      z: -Math.cos(yaw) * cosPitch,
    };
  }

  getTargetRadiusForShot(baseRadius, target) {
    const normalizedRadius = safeNumber(baseRadius, DEFAULT_WEAPON_TARGET_RADIUS);
    const boost = target && target.isBot ? DEFAULT_BOT_TARGET_RADIUS_BOOST : 0;
    return normalizedRadius + boost;
  }

  getEntityBodyCenter(player, heightOffset = 0) {
    return {
      x: Number(player?.position?.x) || 0,
      y: (Number(player?.position?.y) || 0) + safeNumber(heightOffset, 0),
      z: Number(player?.position?.z) || 0,
    };
  }

  updateRespawn(player, dtSeconds, config) {
    if (!player.isDead || player.respawnIn <= 0) {
      return;
    }

    player.respawnIn = Math.max(0, player.respawnIn - dtSeconds);
    if (player.respawnIn > 0) {
      return;
    }
    this.respawnPlayer(player, config);
  }

  respawnPlayer(player, config) {
    if (!player) {
      return;
    }

    player.resetForRespawn(config);
    player.yaw = 0;
    player.pitch = 0;
    const spawnRadius = Number.isFinite(config?.worldHalfExtent) ? config.worldHalfExtent * 0.4 : 100;
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * Math.max(2, spawnRadius);
    if (player.isBot) {
      const botSpawn = getBotSpawnPosition(config, player.playerId);
      player.position.x = botSpawn.x;
      player.position.z = botSpawn.z;
      player.position.y = config?.groundY ?? 0;
      player.onGround = true;
      player.parachuteActive = false;
      return;
    }

    player.position.x = 0;
    player.position.z = 0;
    player.position.y = config?.groundY ?? 0;
    player.onGround = true;
    player.parachuteActive = false;
  }

  ensureInitialBots(config = {}, targetCount = 3) {
    return this.ensureInitialBotPopulation(config, targetCount);
  }

  ensureInitialBotPopulation(config = {}, targetCount = 3) {
    const existingBotCount = Array.from(this.players.values()).filter((player) => player.isBot).length;
    const desiredCount = Number.isFinite(targetCount) ? Math.max(1, Math.floor(targetCount)) : 3;
    for (let i = 0; i < Math.max(0, desiredCount - existingBotCount); i += 1) {
      const suffix = i + 1 + existingBotCount;
      this.createPlayer(`bot-${suffix}`, config, {
        isBot: true,
        name: `Bot ${suffix}`,
        spawnOnGround: true,
      });
    }
  }

  updateBotBehavior(player, dtSeconds, config) {
    if (!player?.isBot || player.isDead) {
      return;
    }

    const state = player.botState ?? (player.botState = {});
    state.moveTimer = Math.max(0, safeNumber(state.moveTimer, 0) - dtSeconds);
    if (!Number.isFinite(state.strafeDirection) || state.strafeDirection === 0) {
      state.strafeDirection = Math.random() < 0.5 ? -1 : 1;
    }
    if (state.moveTimer <= 0) {
      state.moveTimer = DEFAULT_BOT_STRAFE_SWITCH_SECONDS * (0.7 + Math.random() * 0.9);
      state.strafeDirection *= -1;
    }

    const target = this.findNearestHumanTarget(player, config);
    state.targetPlayerId = target?.playerId ?? null;
    if (!target) {
      player.moveX = 0;
      player.moveZ = 0;
      return;
    }

    const dx = target.position.x - player.position.x;
    const dz = target.position.z - player.position.z;
    const horizontalDistance = Math.hypot(dx, dz);
    const safeDistance = Math.max(horizontalDistance, 1e-6);
    const toTargetX = dx / safeDistance;
    const toTargetZ = dz / safeDistance;
    const idealRange = Math.max(8, safeNumber(config.botIdealRange, 24));
    const strafeX = -toTargetZ * state.strafeDirection;
    const strafeZ = toTargetX * state.strafeDirection;
    const rangePressure = clamp((horizontalDistance - idealRange) / idealRange, -1, 1);
    const desiredMoveX = toTargetX * rangePressure + strafeX * 0.72;
    const desiredMoveZ = toTargetZ * rangePressure + strafeZ * 0.72;
    const desiredMoveLength = Math.hypot(desiredMoveX, desiredMoveZ);

    player.moveX = desiredMoveLength > 1e-6 ? desiredMoveX / desiredMoveLength : 0;
    player.moveZ = desiredMoveLength > 1e-6 ? desiredMoveZ / desiredMoveLength : 0;
    player.yaw = Math.atan2(dx, -dz);

    const muzzleHeight = safeNumber(config.weaponMuzzleHeight, DEFAULT_WEAPON_MUZZLE_HEIGHT);
    const targetHeight = safeNumber(config.weaponTargetHeight, DEFAULT_WEAPON_TARGET_HEIGHT);
    player.pitch = Math.atan2(
      target.position.y + targetHeight - (player.position.y + muzzleHeight),
      safeDistance,
    );

    if (horizontalDistance <= safeNumber(config.botFireRange, DEFAULT_BOT_FIRE_RANGE)) {
      player.requestFire();
    }
  }

  findNearestHumanTarget(bot, config) {
    const maxDistance = safeNumber(config.botAggroRange, DEFAULT_BOT_AGGRO_RANGE);
    if (!bot) {
      return null;
    }

    let closest = null;
    let closestDistanceSq = maxDistance * maxDistance;
    for (const candidate of this.players.values()) {
      if (!candidate || candidate === bot || candidate.isDead) {
        continue;
      }

      const dx = candidate.position.x - bot.position.x;
      const dz = candidate.position.z - bot.position.z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq >= closestDistanceSq) {
        continue;
      }
      closestDistanceSq = distanceSq;
      closest = candidate;
    }

    return closest;
  }

  createPlayer(playerId, config = {}, options = {}) {
    const safeConfig = config ?? {};
    const player = PlayerState.createInitial(playerId, {
      isBot: options.isBot === true,
      name: options.name,
    });
    if (options.isBot === true) {
      const hue = (Math.abs(hashString(playerId)) % 360) / 360;
      player.avatar = {
        color: hslToHex(hue, 0.72, 0.58),
        pattern: "checker",
      };
    }
    const xSpread = Number.isFinite(safeConfig.worldHalfExtent) ? safeConfig.worldHalfExtent * 0.5 : 120;
    const worldHalfExtent = Number.isFinite(safeConfig.worldHalfExtent) ? safeConfig.worldHalfExtent : 248;
    const spawnRadius = Number.isFinite(options.spawnRadius) ? Math.abs(options.spawnRadius) : xSpread;
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.random() * Math.min(spawnRadius, Math.max(2, worldHalfExtent));
    const spawnHeight = Number.isFinite(configSpawnHeightFromFlight(safeConfig))
      ? configSpawnHeightFromFlight(safeConfig)
      : 0;
    const playerY = Number.isFinite(options.spawnHeight) ? options.spawnHeight : spawnHeight;
    const baseGround = Number.isFinite(safeConfig.groundY) ? safeConfig.groundY : 0;

    const botSpawn = options.isBot === true ? getBotSpawnPosition(safeConfig, playerId) : null;
    const spawnX =
      Number.isFinite(options.positionX)
        ? options.positionX
        : options.isBot === true
          ? botSpawn.x
          : 0;
    const spawnZ =
      Number.isFinite(options.positionZ)
        ? options.positionZ
        : options.isBot === true
          ? botSpawn.z
          : 0;
    player.position.x = spawnX;
    player.position.z = spawnZ;
    const spawnOnGround = options.spawnOnGround === true;
    player.position.y = spawnOnGround ? baseGround : (playerY > 0 ? playerY : 0);
    player.parachuteActive = !spawnOnGround && player.position.y > baseGround;
    player.onGround = !player.parachuteActive;
    this.players.set(playerId, player);
    return player;
  }

  getPlayer(playerId) {
    return this.players.get(playerId);
  }

  removePlayer(playerId) {
    const player = this.players.get(playerId);
    this.players.delete(playerId);
    return player;
  }

  getPlayerCount() {
    return this.players.size;
  }

  createSnapshot() {
    return {
      tick: this.tick,
      players: Array.from(this.players.values()),
    };
  }

  resolveStaticObstacleCollisions(config, previousPositionsById = new Map()) {
    const players = Array.from(this.players.values());
    if (players.length === 0) {
      return;
    }

    const radius = config?.playerCollisionRadius ?? 0.75;
    const restitution = clamp01(config?.playerCollisionRestitution ?? 0.9);
    for (const player of players) {
      const previous = previousPositionsById.get(player.playerId) ?? player.position;
      for (const obstacle of WORLD_DECORATION_COLLIDERS) {
        if (obstacle.type === "wheel") {
          this.resolveWheelCollision(player, obstacle, radius, restitution, previous);
        } else if (obstacle.type === "cone") {
          this.resolveConeCollision(player, obstacle, radius, restitution);
        }
      }
    }
  }

  resolveWheelCollision(player, obstacle, radius, restitution, previous) {
    if (
      !hasVerticalOverlap(
        player.position.y - radius,
        player.position.y + radius,
        obstacle.minY,
        obstacle.maxY,
      )
    ) {
      return;
    }

    const toCenterX = player.position.x - obstacle.x;
    const toCenterZ = player.position.z - obstacle.z;
    const radial = Math.hypot(toCenterX, toCenterZ);
    const overlapRadius = radius + obstacle.tubeRadius;
    if (radial === 0) {
      player.position.x += overlapRadius;
      return;
    }

    const signedDistance = radial - obstacle.majorRadius;
    const penetration = overlapRadius - Math.abs(signedDistance);
    if (penetration <= 0) {
      return;
    }

    const dirX = toCenterX / radial;
    const dirZ = toCenterZ / radial;
    const sideSign = signedDistance >= 0 ? 1 : -1;
    const wallNormalX = dirX * sideSign;
    const wallNormalZ = dirZ * sideSign;

    player.position.x += wallNormalX * penetration;
    player.position.z += wallNormalZ * penetration;

    const moveTowardWall = player.velocity.x * wallNormalX + player.velocity.z * wallNormalZ;
    if (moveTowardWall <= 0) {
      return;
    }

    const impulseMagnitude = (1 + restitution) * moveTowardWall;
    player.velocity.x -= wallNormalX * impulseMagnitude;
    player.velocity.z -= wallNormalZ * impulseMagnitude;

    if (impulseMagnitude > 0.08) {
      this.recentCollisions.push({
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        intensity: impulseMagnitude,
      });
    }

    const prevDx = previous.x - obstacle.x;
    const prevDz = previous.z - obstacle.z;
    const prevRadial = Math.hypot(prevDx, prevDz);
    const prevSigned = prevRadial - obstacle.majorRadius;
    if (prevSigned * signedDistance < 0) {
      player.velocity.y *= Math.max(0, 1 - restitution);
    }
  }

  resolveConeCollision(player, obstacle, radius, restitution) {
    if (
      !hasVerticalOverlap(
        player.position.y - radius,
        player.position.y + radius,
        obstacle.minY,
        obstacle.maxY,
      )
    ) {
      return;
    }

    const localHeight = clamp(Math.max(0, player.position.y - obstacle.minY), 0, obstacle.height);
    const heightRatio = obstacle.height > 0 ? localHeight / obstacle.height : 0;
    const localRadius = obstacle.baseRadius + (obstacle.topRadius - obstacle.baseRadius) * heightRatio;
    const collisionRadius = localRadius + radius;
    const dx = player.position.x - obstacle.centerX;
    const dz = player.position.z - obstacle.centerZ;
    const dist = Math.hypot(dx, dz);
    if (dist >= collisionRadius) {
      return;
    }

    const normalX = dist > 0 ? dx / dist : 1;
    const normalZ = dist > 0 ? dz / dist : 0;
    const penetration = collisionRadius - dist;
    player.position.x += normalX * penetration;
    player.position.z += normalZ * penetration;

    const moveTowardWall = player.velocity.x * normalX + player.velocity.z * normalZ;
    if (moveTowardWall <= 0) {
      return;
    }

    const impulseMagnitude = (1 + restitution) * moveTowardWall;
    player.velocity.x -= normalX * impulseMagnitude;
    player.velocity.z -= normalZ * impulseMagnitude;

    if (impulseMagnitude > 0.08) {
      this.recentCollisions.push({
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        intensity: impulseMagnitude,
      });
    }
  }

  resolvePlayerCollisions(config, previousPositionsById = new Map()) {
    const players = Array.from(this.players.values());
    if (players.length < 2) {
      return;
    }

    const radius = config.playerCollisionRadius ?? 0.75;
    const minDistance = radius * 2;
    const minDistanceSq = minDistance * minDistance;
    const restitution = clamp01(config.playerCollisionRestitution ?? 0.9);
    const iterations = Math.max(1, Math.floor(config.playerCollisionIterations ?? 2));
    const tiny = 1e-8;

    for (let pass = 0; pass < iterations; pass += 1) {
      for (let i = 0; i < players.length - 1; i += 1) {
        const a = players[i];
        for (let j = i + 1; j < players.length; j += 1) {
          const b = players[j];

          const dx = b.position.x - a.position.x;
          const dy = b.position.y - a.position.y;
          const dz = b.position.z - a.position.z;
          const distanceSq = dx * dx + dy * dy + dz * dz;
          if (distanceSq >= minDistanceSq) {
            continue;
          }

          let nx;
          let ny;
          let nz;
          let distance = Math.sqrt(distanceSq);
          if (distance <= tiny) {
            const rvx = b.velocity.x - a.velocity.x;
            const rvy = b.velocity.y - a.velocity.y;
            const rvz = b.velocity.z - a.velocity.z;
            const relativeLen = Math.hypot(rvx, rvy, rvz);
            if (relativeLen > tiny) {
              nx = rvx / relativeLen;
              ny = rvy / relativeLen;
              nz = rvz / relativeLen;
            } else {
              nx = 1;
              ny = 0;
              nz = 0;
            }
            distance = 0;
          } else {
            nx = dx / distance;
            ny = dy / distance;
            nz = dz / distance;
          }

          const penetration = minDistance - distance;
          if (penetration > 0) {
            const separation = penetration * 0.5;
            a.position.x -= nx * separation;
            a.position.y -= ny * separation;
            a.position.z -= nz * separation;
            b.position.x += nx * separation;
            b.position.y += ny * separation;
            b.position.z += nz * separation;
          }

          const previousA = previousPositionsById.get(a.playerId);
          const previousB = previousPositionsById.get(b.playerId);
          const previousDx = previousA && previousB ? previousB.x - previousA.x : 0;
          const previousDy = previousA && previousB ? previousB.y - previousA.y : 0;
          const previousDz = previousA && previousB ? previousB.z - previousA.z : 0;
          const previousDistance =
            previousA && previousB
              ? Math.hypot(previousDx, previousDy, previousDz)
              : Number.POSITIVE_INFINITY;
          const movedCloserThisTick = Number.isFinite(previousDistance) && previousDistance > distance;

          let rvx = b.velocity.x - a.velocity.x;
          let rvy = b.velocity.y - a.velocity.y;
          let rvz = b.velocity.z - a.velocity.z;
          let closingVelocity = rvx * nx + rvy * ny + rvz * nz;
          if (closingVelocity >= 0 && movedCloserThisTick && previousDistance > tiny) {
            nx = previousDx / previousDistance;
            ny = previousDy / previousDistance;
            nz = previousDz / previousDistance;
            rvx = b.velocity.x - a.velocity.x;
            rvy = b.velocity.y - a.velocity.y;
            rvz = b.velocity.z - a.velocity.z;
            closingVelocity = rvx * nx + rvy * ny + rvz * nz;
          }

          if (closingVelocity < 0) {
            const impulseMagnitude = (-(1 + restitution) * closingVelocity) / 2;
            const impulseX = nx * impulseMagnitude;
            const impulseY = ny * impulseMagnitude;
            const impulseZ = nz * impulseMagnitude;
            a.velocity.x -= impulseX;
            a.velocity.y -= impulseY;
            a.velocity.z -= impulseZ;
            b.velocity.x += impulseX;
            b.velocity.y += impulseY;
            b.velocity.z += impulseZ;

            if (pass === 0 && impulseMagnitude > 0.08) {
              this.recentCollisions.push({
                x: (a.position.x + b.position.x) * 0.5,
                y: (a.position.y + b.position.y) * 0.5,
                z: (a.position.z + b.position.z) * 0.5,
                intensity: impulseMagnitude,
              });
            }
          }

          a.enforceWorldBounds(config);
          b.enforceWorldBounds(config);
          enforceGroundContact(a, config);
          enforceGroundContact(b, config);
        }
      }
    }
  }
}

function clamp01(value) {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

function enforceGroundContact(player, config) {
  if (player.position.y <= config.groundY) {
    player.position.y = config.groundY;
    if (player.velocity.y < 0) {
      player.velocity.y = 0;
    }
    player.onGround = true;
    player.parachuteActive = false;
    return;
  }

  player.onGround = false;
}

function configSpawnHeightFromFlight(config) {
  const duration = Number(config.parachuteFlightDurationSeconds) || 0;
  const descentSpeed = Number(config.parachuteDescentSpeed) || 0;
  return duration * descentSpeed;
}

function createWorldDecorationColliders() {
  const triangles = WORLD_DECORATION_TRIANGLES.map((triangle) => {
    const centerX = WORLD_DECORATION_WHEEL.x + Math.cos(triangle.angle) * triangle.distance;
    const centerZ = WORLD_DECORATION_WHEEL.z + Math.sin(triangle.angle) * triangle.distance;
    return {
      type: "cone",
      centerX,
      centerZ,
      height: triangle.height,
      minY: 0,
      maxY: triangle.height + 0.5,
      baseRadius: triangle.base * 0.5,
      topRadius: triangle.top,
    };
  });

  return [WORLD_DECORATION_WHEEL, ...triangles];
}

function hasVerticalOverlap(minA, maxA, minB, maxB) {
  return !(maxA < minB || maxB < minA);
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function safeNumber(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function getBotSpawnPosition(config, playerId = "") {
  const worldHalfExtent = Math.max(12, safeNumber(config?.worldHalfExtent, 248));
  const spawnIndex = Math.abs(hashString(playerId)) % FIXED_BOT_SPAWNS.length;
  const spawn = FIXED_BOT_SPAWNS[spawnIndex];
  return {
    x: clamp(spawn.x, -worldHalfExtent + 4, worldHalfExtent - 4),
    z: clamp(spawn.z, -worldHalfExtent + 4, worldHalfExtent - 4),
  };
}

function hashString(value) {
  if (typeof value !== "string" || value.length === 0) {
    return 0;
  }

  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = ((hash << 5) - hash) + value.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function hslToHex(h, s, l) {
  const hue = ((safeNumber(h, 0) % 1) + 1) % 1;
  const sat = clamp(safeNumber(s, 0), 0, 1);
  const light = clamp(safeNumber(l, 0), 0, 1);
  if (sat === 0) {
    const gray = Math.round(light * 255);
    return `#${gray.toString(16).padStart(2, "0").repeat(3)}`;
  }

  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const red = hueToRgb(p, q, hue + (1 / 3));
  const green = hueToRgb(p, q, hue);
  const blue = hueToRgb(p, q, hue - (1 / 3));
  return `#${toHexChannel(red)}${toHexChannel(green)}${toHexChannel(blue)}`;
}

function hueToRgb(p, q, t) {
  let channel = t;
  if (channel < 0) {
    channel += 1;
  }
  if (channel > 1) {
    channel -= 1;
  }
  if (channel < 1 / 6) {
    return p + (q - p) * 6 * channel;
  }
  if (channel < 1 / 2) {
    return q;
  }
  if (channel < 2 / 3) {
    return p + (q - p) * ((2 / 3) - channel) * 6;
  }
  return p;
}

function toHexChannel(value) {
  return Math.round(clamp(value, 0, 1) * 255).toString(16).padStart(2, "0");
}

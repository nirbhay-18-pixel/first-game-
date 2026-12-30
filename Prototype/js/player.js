// BLOODWORLD — Phase C player movement rules (pure module, no THREE/DOM imports, Node-testable).
// All distances in metres, speeds in m/s, angles in radians.

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const PLAYER = {
  // Capsule: total height = 2 * (halfHeight + radius)
  capsuleRadius: 0.36,
  capsuleHalfHeight: 0.55,      // standing: height 1.82 m
  crouchHalfHeight: 0.22,       // crouched: height 1.16 m
  centerStand: 0.91,            // capsule centre above feet when standing
  centerCrouch: 0.58,           // capsule centre above feet when crouched
  eyeStand: 1.62,
  eyeCrouch: 1.05,
  baseFov: 60,
  sprintFovKick: 8,
  walkSpeed: 4.8,
  sprintSpeed: 8.2,
  crouchSpeed: 2.1,
  swimSpeed: 3.8,
  backpedalFactor: 0.78,
  strafeFactor: 0.9,
  jumpSpeed: 6.6,
  gravity: 19.6,
  coyoteTime: 0.12,
  jumpBufferTime: 0.12,
  jumpCutFactor: 0.55,
  accelWalk: 18,
  accelSprint: 26,
  accelCrouch: 14,
  accelAir: 6,
  decelGround: 30,
  decelAir: 2.5,
  crouchBlendTime: 0.16,
  fpTransitionTime: 0.22,
};

export function approach(current, target, maxDelta) {
  if (current < target) return Math.min(target, current + maxDelta);
  return Math.max(target, current - maxDelta);
}

// Distance from the feet to the capsule centre for a given crouch blend (0 = standing, 1 = crouched).
export function capsuleCenterHeight(crouchBlend) {
  const b = clamp(crouchBlend, 0, 1);
  const stand = PLAYER.capsuleRadius + PLAYER.capsuleHalfHeight;
  const crouch = PLAYER.capsuleRadius + PLAYER.crouchHalfHeight;
  return lerp(stand, crouch, b);
}

// Rapier capsule half-height (cylinder part only) for a crouch blend.
export function capsuleHalfHeight(crouchBlend) {
  return lerp(PLAYER.capsuleHalfHeight, PLAYER.crouchHalfHeight, clamp(crouchBlend, 0, 1));
}

export function eyeHeight(crouchBlend) {
  return lerp(PLAYER.eyeStand, PLAYER.eyeCrouch, clamp(crouchBlend, 0, 1));
}

// Target ground speed for the current movement state.
export function moveSpeed({ crouch = false, sprint = false, swim = false, backpedal = false, strafe = false, firstPerson = false } = {}) {
  let s;
  if (swim) s = PLAYER.swimSpeed;
  else if (crouch) s = PLAYER.crouchSpeed;
  else if (sprint) s = PLAYER.sprintSpeed;
  else s = PLAYER.walkSpeed;
  if ((backpedal || strafe) && !swim) s *= backpedal ? PLAYER.backpedalFactor : PLAYER.strafeFactor;
  if (firstPerson && strafe && !swim) s *= 0.95;
  return s;
}

// Acceleration gets the player to speed quickly on the ground but keeps air control limited.
export function accelerateSpeed(current, target, dt, { sprint = false, grounded = true, crouch = false } = {}) {
  if (current < target) {
    const accel = !grounded ? PLAYER.accelAir : (crouch ? PLAYER.accelCrouch : (sprint ? PLAYER.accelSprint : PLAYER.accelWalk));
    return Math.min(target, current + accel * dt);
  }
  const decel = grounded ? PLAYER.decelGround : PLAYER.decelAir;
  return Math.max(target, current - decel * dt);
}

// Field of view with sprint kick.
export function sprintFov(baseFov, sprintBlend) {
  return baseFov + PLAYER.sprintFovKick * clamp(sprintBlend, 0, 1);
}

// Can the player start a jump? Grounded or inside the coyote window, with a buffered press.
export function canJump({ grounded, coyote = 0, jumpBuffer = 0, swim = false }) {
  return !swim && jumpBuffer > 0 && (grounded || coyote > 0);
}

// Releasing jump early cuts the upward speed for a shorter hop.
export function jumpCutVelocity(vy, jumpHeld, jumpNowHeld) {
  if (!jumpHeld || jumpNowHeld) return vy;
  return vy > 2 ? vy * PLAYER.jumpCutFactor : vy;
}

// Landing dip (0..1) by impact speed; starts at 4 m/s for a subtle dip, full at 20 m/s.
export function landingDip(impactSpeed) {
  const s = Math.abs(impactSpeed);
  if (s < 4) return 0;
  return clamp((s - 4) / 16, 0, 1);
}

// First-person look direction (matches the camera convention used by the prototype).
export function aimDirection(camYaw, camPitch) {
  const cp = Math.cos(camPitch);
  return { x: -Math.sin(camYaw) * cp, y: -Math.sin(camPitch), z: -Math.cos(camYaw) * cp };
}

// First-person interaction aiming: nearest target within `maxDist` whose centre is within its
// radius of the aim ray. `targets`: [{ x, y, z, radius?, ref? }].
export function pickAimTarget(origin, dir, { maxDist = 6.5, targets = [] } = {}) {
  let best = null;
  for (const t of targets) {
    const ox = t.x - origin.x, oy = t.y - origin.y, oz = t.z - origin.z;
    const along = ox * dir.x + oy * dir.y + oz * dir.z;
    if (along < 0.2 || along > maxDist) continue;
    const px = ox - dir.x * along, py = oy - dir.y * along, pz = oz - dir.z * along;
    const perp = Math.hypot(px, py, pz);
    const radius = t.radius ?? 1.1;
    if (perp <= radius && (!best || along < best.along)) best = { ref: t.ref, along, perp };
  }
  return best;
}

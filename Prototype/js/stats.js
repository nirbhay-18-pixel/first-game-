// BLOODWORLD — pure gameplay damage rules (no THREE/DOM imports so Node tests can load this file).
// Speeds are in m/s. Health is 0..100.

export function clampHealth(v) {
  return Math.min(100, Math.max(0, v));
}

// Hard landing damage: falls below FALL_SAFE_SPEED are free; above it damage grows linearly.
export const FALL_SAFE_SPEED = 9.0;
export function fallDamage(impactSpeed) {
  const s = Math.abs(impactSpeed);
  if (s <= FALL_SAFE_SPEED) return 0;
  return Math.min(100, Math.round((s - FALL_SAFE_SPEED) * 7));
}

// Vehicle crash damage: a sudden speed loss (m/s) inside one 60 Hz step means an impact.
// Threshold 4.5 m/s per step filters out normal braking on wet roads.
export const IMPACT_THRESHOLD = 4.5;
export function vehicleImpactDamage(prevSpeed, speed) {
  const delta = Math.abs(prevSpeed - speed);
  if (delta <= IMPACT_THRESHOLD) return 0;
  return Math.min(45, Math.round((delta - IMPACT_THRESHOLD) * 4.5));
}

// Vehicle engine power factor: 1 when healthy, 0 when wrecked, half power below 30 HP.
export function vehiclePowerFactor(health) {
  if (health <= 0) return 0;
  if (health < 30) return 0.5;
  return 1;
}

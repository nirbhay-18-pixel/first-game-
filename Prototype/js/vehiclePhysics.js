// BLOODWORLD — Phase E vehicle tuning rules (pure module, no THREE/DOM imports, Node-testable).
// Shared by the Rapier raycast vehicle rig, the no-Rapier fallback and the HUD.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

export const VEHICLE_SPECS = {
  car: {
    kind: 'car', label: 'Car',
    engineForce: 4200, reverseFactor: 0.62,
    brakeForce: 215, idleBrake: 14, coastBrake: 70,
    steerMax: 0.52, steerHighSpeed: 0.32, steerRate: 8,
    maxSpeed: 33, maxReverse: 9,
    frontDriveShare: 0.45,
    grip: 1.85, wetGrip: 0.72,
    suspensionStiffness: 34, suspensionCompression: 3.6, suspensionRelaxation: 4.8, suspensionTravel: 0.3,
    wheelRadius: 0.37, restLength: 0.34,
    fallbackAccel: 10.5, wheelbase: 2.84,
  },
  motorcycle: {
    kind: 'motorcycle', label: 'Motorcycle',
    engineForce: 2350, reverseFactor: 0.35,
    brakeForce: 200, idleBrake: 12, coastBrake: 60,
    steerMax: 0.48, steerHighSpeed: 0.28, steerRate: 9,
    maxSpeed: 38, maxReverse: 6,
    frontDriveShare: 0.5,
    grip: 2.2, wetGrip: 0.74,
    suspensionStiffness: 28, suspensionCompression: 4.0, suspensionRelaxation: 5.2, suspensionTravel: 0.28,
    wheelRadius: 0.35, restLength: 0.30,
    fallbackAccel: 13.0, wheelbase: 1.88,
  },
};

export function vehicleSpec(kind) {
  return VEHICLE_SPECS[kind] || VEHICLE_SPECS.car;
}

// Engine force in newtons. Positive = forward, negative = reverse.
// Force fades near top speed (torque curve) and stops pushing the wrong way while rolling.
export function engineForce(spec, { gas = 0, rev = 0, speed = 0, power = 1 } = {}) {
  if (power <= 0) return 0;
  if (gas > 0 && rev === 0) {
    const f = clamp(1 - Math.pow(Math.max(0, speed) / spec.maxSpeed, 1.6), 0, 1);
    return spec.engineForce * (0.18 + 0.82 * f) * power * gas;
  }
  if (rev > 0 && gas === 0) {
    if (speed > 0.5) return 0; // brake first, then reverse
    const f = clamp(1 - Math.max(0, -speed) / spec.maxReverse, 0, 1);
    return -spec.engineForce * spec.reverseFactor * (0.2 + 0.8 * f) * power * rev;
  }
  return 0;
}

// Brake force per wheel: Space = full brake, pressing the opposite direction brakes first,
// an empty driver seat rolls to a stop, and a coasting driver feels slight engine braking.
export function brakeForceFor(spec, { brake = false, driver = false, gas = 0, rev = 0, speed = 0 } = {}) {
  if (brake) return spec.brakeForce;
  if (rev > 0 && speed > 0.8) return spec.brakeForce * 0.75;
  if (gas > 0 && speed < -0.8) return spec.brakeForce * 0.75;
  if (!driver) return spec.coastBrake;
  if (gas === 0 && rev === 0) return spec.idleBrake;
  return 0;
}

// Maximum steering angle shrinks with speed so high-speed steering stays stable.
export function steerLimit(spec, speed) {
  const t = clamp(Math.abs(speed) / spec.maxSpeed, 0, 1);
  return spec.steerMax * lerp(1, spec.steerHighSpeed, t);
}

// Tyre grip falls on wet roads.
export function wheelFriction(spec, wetness) {
  return spec.grip * lerp(1, spec.wetGrip, clamp(wetness, 0, 1));
}

// The player may only get out when slow enough.
export const EXIT_MAX_SPEED = 6.0;
export function canExitVehicle(speed) {
  return Math.abs(speed) <= EXIT_MAX_SPEED;
}

export function kmh(speed) {
  return Math.round(Math.abs(speed) * 3.6);
}

export function gearLabel(speed) {
  if (speed < -0.5) return 'R';
  const k = kmh(speed);
  if (k < 2) return 'P';
  return `D${Math.min(5, 1 + Math.floor(k / 24))}`;
}

// Fallback (no Rapier) integration step: returns the new forward speed.
export function fallbackSpeedStep(spec, speed, { gas = 0, rev = 0, brake = false, driver = false, power = 1 } = {}, dt) {
  let v = speed;
  if (driver) {
    if (gas) {
      const f = clamp(1 - Math.max(0, v) / spec.maxSpeed, 0, 1);
      v += spec.fallbackAccel * (0.2 + 0.8 * f) * power * dt;
    }
    if (rev) {
      if (v > 0.5) v -= spec.brakeForce * 0.12 * dt;
      else {
        const f = clamp(1 - Math.max(0, -v) / spec.maxReverse, 0, 1);
        v -= spec.fallbackAccel * spec.reverseFactor * (0.2 + 0.8 * f) * power * dt;
      }
    }
    if (brake) v *= Math.max(0, 1 - (spec.brakeForce / 42) * dt);
  } else {
    v *= Math.max(0, 1 - 0.9 * dt);
  }
  if (driver && !gas && !rev) v *= Math.max(0, 1 - 0.4 * dt); // engine braking while coasting
  return clamp(v, -spec.maxReverse, spec.maxSpeed);
}

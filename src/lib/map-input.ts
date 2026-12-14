export const JOYSTICK_RADIUS = 40;
export const JOYSTICK_DEADZONE = 4;

export function joystickVector(dx: number, dy: number) {
  const distance = Math.hypot(dx, dy);
  if (distance <= JOYSTICK_DEADZONE) return { x: 0, y: 0, knobX: dx, knobY: dy };
  const radius = Math.min(distance, JOYSTICK_RADIUS);
  const strength = (radius - JOYSTICK_DEADZONE) / (JOYSTICK_RADIUS - JOYSTICK_DEADZONE);
  return {
    x: dx / distance * strength,
    y: dy / distance * strength,
    knobX: dx / distance * radius,
    knobY: dy / distance * radius,
  };
}
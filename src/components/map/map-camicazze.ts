import Phaser from 'phaser';
import { CAMICAZZE_FLEE_SPEED, CAMICAZZE_RESPAWN_MS, CAMICAZZE_START, CAMICAZZE_WANDER_SPEED, CAMICAZZE_DODGE_COOLDOWN_MS, CAMICAZZE_DODGE_MS, CAMICAZZE_DODGE_SPEED, dodgeDirection, fleeDirection, type Bounds } from '@/lib/map-camicazze';
import type { Palette } from './map-art';

function runnerTexture(p: Palette) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  if (g) for (let f = 0; f < 2; f++) {
    const r = (x: number, y: number, w: number, h: number, k: string) => { g.fillStyle = p[k]; g.fillRect(f * 32 + x, y, w, h); };
    r(9, 29, 14, 2, 'grass-dark');
    // legs (alternating stride)
    r(11, 21, 4, 8 - f * 2, 'outline'); r(17, 21, 4, 6 + f * 2, 'outline');
    // body: red tank top
    r(9, 12, 14, 10, 'outline'); r(10, 13, 12, 8, 'red');
    // arms swinging
    r(6, 13 + f * 2, 3, 6, 'skin'); r(23, 15 - f * 2, 3, 6, 'skin');
    // head with white headband
    r(10, 3, 12, 10, 'outline'); r(11, 4, 10, 8, 'skin'); r(10, 5, 12, 2, 'paper'); r(7, 5 - f, 3, 2, 'paper');
    r(13, 8, 2, 2, 'outline'); r(18, 8, 2, 2, 'outline');
  }
  return c;
}

export function createCamicazze(scene: Phaser.Scene, palette: Palette, walls: Phaser.Physics.Arcade.StaticGroup, bounds: Bounds) {
  const tex = scene.textures.addCanvas('camicazze', runnerTexture(palette));
  if (tex) { tex.add(0, 0, 0, 0, 32, 32); tex.add(1, 0, 32, 0, 32, 32); }
  const sprite = scene.physics.add.sprite(CAMICAZZE_START.x, CAMICAZZE_START.y, 'camicazze', 0).setDepth(2);
  sprite.setSize(12, 8).setOffset(10, 22).setCollideWorldBounds(true);
  scene.physics.add.collider(sprite, walls);
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const label = scene.add.text(sprite.x, sprite.y + 18, 'camicazze', { fontFamily: font, fontSize: '9px', color: palette.paper, stroke: palette.outline, strokeThickness: 3, resolution: 4 }).setOrigin(0.5, 0).setDepth(3);
  let heading = Math.random() * Math.PI * 2;
  let nextTurn = 0;
  let dodgeUntil = 0;
  let deadUntil = 0;
  let sidestepUntil = 0, sidestepReady = 0, side = { x: 0, y: 0 };
  return {
    sprite,
    update(time: number, threat: { x: number; y: number } | null) {
      if (!sprite.active) {
        if (deadUntil && time > deadUntil) {
          deadUntil = 0;
          sprite.enableBody(true, CAMICAZZE_START.x, CAMICAZZE_START.y, true, true); sidestepUntil = 0;
          label.setVisible(true);
        }
        return;
      }
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      const flee = threat ? fleeDirection({ x: sprite.x, y: sprite.y }, threat, bounds) : null;
      let vx: number, vy: number;
      const dodge = threat && time > sidestepReady ? dodgeDirection({ x: sprite.x, y: sprite.y }, threat, bounds) : null;
      if (dodge) { side = dodge; sidestepUntil = time + CAMICAZZE_DODGE_MS; sidestepReady = time + CAMICAZZE_DODGE_COOLDOWN_MS; }
      if (time < sidestepUntil) {
        sprite.setVelocity(side.x * CAMICAZZE_DODGE_SPEED, side.y * CAMICAZZE_DODGE_SPEED);
        sprite.setFlipX(side.x < 0); sprite.setFrame(Math.floor(time / 60) % 2);
        label.setPosition(Math.round(sprite.x), Math.round(sprite.y + 16));
        return;
      }
      if (body.blocked.left || body.blocked.right || body.blocked.up || body.blocked.down) {
        // Bumped into something: sidestep quickly so he never stays cornered for long.
        if (time > dodgeUntil) { heading += Math.PI / 2 * (Math.random() < .5 ? 1 : -1); dodgeUntil = time + 350; }
      }
      if (flee && time > dodgeUntil) {
        heading = Math.atan2(flee.y, flee.x) + Math.sin(time / 140) * 0.6; // zig-zag
        vx = Math.cos(heading) * CAMICAZZE_FLEE_SPEED; vy = Math.sin(heading) * CAMICAZZE_FLEE_SPEED;
      } else {
        if (time > nextTurn && time > dodgeUntil) { heading += (Math.random() - .5) * 2.2; nextTurn = time + 900 + Math.random() * 1400; }
        const speed = flee ? CAMICAZZE_FLEE_SPEED : CAMICAZZE_WANDER_SPEED;
        vx = Math.cos(heading) * speed; vy = Math.sin(heading) * speed;
      }
      sprite.setVelocity(vx, vy);
      sprite.setFlipX(vx < 0);
      sprite.setFrame(Math.floor(time / 90) % 2);
      label.setPosition(Math.round(sprite.x), Math.round(sprite.y + 16));
    },
    kill(time: number) {
      if (!sprite.active || time < sidestepUntil) return false; // mid-dive he slips away
      const stain = scene.add.graphics().setDepth(.5);
      const color = Phaser.Display.Color.HexStringToColor(getComputedStyle(document.documentElement).getPropertyValue('--map-blood').trim()).color;
      stain.fillStyle(color, 1);
      for (const [dx, dy, w, h] of [[-12, -3, 24, 8], [-8, -6, 14, 13], [-17, 3, 4, 3], [13, -4, 3, 3]]) stain.fillRect(sprite.x + dx, sprite.y + dy, w, h);
      sprite.disableBody(true, true);
      label.setVisible(false);
      deadUntil = time + CAMICAZZE_RESPAWN_MS;
      return true;
    },
  };
}

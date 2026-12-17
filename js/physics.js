/**
 * Matter.js 2D Physics Simulation Manager
 * Handles world setup, stable can stacking, ball launching, collision events, and cleanup.
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const FIXED_DT = 1000 / 60;
  const GRAVITY_Y = 1.15;
  const BALL_AIR_FRICTION = 0.003;
  const MAX_SPEED = 42;

  function normalizeAngle(rad) {
    let a = rad % (Math.PI * 2);
    if (a > Math.PI) a -= Math.PI * 2;
    if (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  class PhysicsWorld {
    constructor(onCollision) {
      this.onCollision = onCollision;
      this.engine = null;
      this.world = null;
      this.cans = [];
      this.platforms = [];
      this.obstacles = [];
      this.activeBalls = [];
      this.ground = null;
      this._accumulator = 0;
      this._collisionHandler = null;
    }

    initLevel(levelDef) {
      this.destroy();

      const { Engine, Bodies, Composite, Events } = global.Matter;
      const Levels = CanSmash.Levels;

      this.engine = Engine.create({
        gravity: { x: 0, y: GRAVITY_Y, scale: 0.001 },
        positionIterations: 10,
        velocityIterations: 8,
        constraintIterations: 4
      });
      this.world = this.engine.world;
      this._accumulator = 0;

      // Ground floor
      this.ground = Bodies.rectangle(
        Levels.WORLD_W / 2,
        Levels.GROUND_Y + 60,
        Levels.WORLD_W + 900,
        120,
        {
          isStatic: true,
          friction: 0.8,
          restitution: 0.35,
          label: 'ground'
        }
      );
      Composite.add(this.world, this.ground);

      // Target shelf platforms
      this.platforms = levelDef.platforms.map((p) => {
        const body = Bodies.rectangle(p.x, p.y, p.w, p.h, {
          isStatic: true,
          friction: 0.9,
          frictionStatic: 1.0,
          restitution: 0.2,
          label: 'platform'
        });
        body.customData = { w: p.w, h: p.h };
        Composite.add(this.world, body);
        return body;
      });

      // Static obstacles / barriers / deflectors
      this.obstacles = (levelDef.obstacles || []).map((o) => {
        const body = Bodies.rectangle(o.x, o.y, o.w, o.h, {
          isStatic: true,
          angle: o.angle || 0,
          friction: 0.35,
          restitution: 0.65,
          label: 'obstacle'
        });
        body.customData = { w: o.w, h: o.h };
        Composite.add(this.world, body);
        return body;
      });

      // Metallic Cans
      this.cans = levelDef.cans.map((c, idx) => {
        const isHeavy = c.kind === 'heavy';
        const isGold = c.kind === 'gold';
        const body = Bodies.rectangle(c.x, c.y, Levels.CAN_W, Levels.CAN_H, {
          density: isHeavy ? 0.0044 : 0.0022,
          friction: 0.85,
          frictionStatic: 1.1,
          frictionAir: 0.008,
          restitution: 0.14,
          slop: 0.01,
          chamfer: { radius: 3 },
          label: 'can'
        });
        body.customData = {
          id: idx,
          kind: c.kind || 'normal',
          color: c.color || 'red',
          points: isGold ? 250 : isHeavy ? 150 : 100,
          initialY: c.y,
          knocked: false,
          hitFlash: 0
        };
        Composite.add(this.world, body);
        return body;
      });

      // Collision listener
      this._collisionHandler = (event) => {
        if (!this.onCollision) return;
        for (let i = 0; i < event.pairs.length; i++) {
          const pair = event.pairs[i];
          const a = pair.bodyA;
          const b = pair.bodyB;

          const relVx = a.velocity.x - b.velocity.x;
          const relVy = a.velocity.y - b.velocity.y;
          const impactSpeed = Math.hypot(relVx, relVy);

          if (impactSpeed < 1.1) continue;

          const contact = pair.activeContacts && pair.activeContacts[0];
          const cx = contact ? contact.vertex.x : (a.position.x + b.position.x) * 0.5;
          const cy = contact ? contact.vertex.y : (a.position.y + b.position.y) * 0.5;

          this.onCollision({
            bodyA: a,
            bodyB: b,
            impactSpeed,
            x: cx,
            y: cy
          });
        }
      };

      Events.on(this.engine, 'collisionStart', this._collisionHandler);
    }

    launchBall(startX, startY, vx, vy) {
      if (!this.world) return null;
      const { Bodies, Body, Composite } = global.Matter;
      const r = CanSmash.Levels.BALL_RADIUS;

      const ball = Bodies.circle(startX, startY, r, {
        density: 0.0055,
        friction: 0.06,
        frictionAir: BALL_AIR_FRICTION,
        restitution: 0.56,
        slop: 0.01,
        label: 'ball'
      });

      ball.customData = {
        radius: r,
        trail: [],
        launchedAt: performance.now()
      };

      Composite.add(this.world, ball);
      Body.setVelocity(ball, { x: vx, y: vy });
      Body.setAngularVelocity(ball, vx * 0.012);

      this.activeBalls.push(ball);
      return ball;
    }

    /**
     * Predicts parabolic ball trajectory using Matter.js velocity integration.
     */
    predictTrajectory(startX, startY, vx, vy, steps = 26) {
      const points = [];
      let x = startX;
      let y = startY;
      let curVx = vx;
      let curVy = vy;

      // Matter.js gravity step: velocity += gravity.y * gravity.scale * dt^2
      const gravDelta = GRAVITY_Y * 0.001 * (FIXED_DT * FIXED_DT);
      const damp = 1 - BALL_AIR_FRICTION;

      for (let i = 0; i < steps; i++) {
        curVy = (curVy + gravDelta) * damp;
        curVx = curVx * damp;
        x += curVx;
        y += curVy;

        if (i % 2 === 0) {
          points.push({ x, y });
        }
        if (y > CanSmash.Levels.GROUND_Y) break;
      }
      return points;
    }

    step(dtMs) {
      if (!this.engine) return;
      const { Engine, Body, Composite } = global.Matter;

      const clampedDt = Math.min(dtMs, 50);
      this._accumulator += clampedDt;

      let substeps = 0;
      while (this._accumulator >= FIXED_DT && substeps < 3) {
        Engine.update(this.engine, FIXED_DT);
        this._accumulator -= FIXED_DT;
        substeps++;
      }

      // Prevent runaway velocities & record ball trails
      for (let i = this.activeBalls.length - 1; i >= 0; i--) {
        const ball = this.activeBalls[i];
        const speed = Math.hypot(ball.velocity.x, ball.velocity.y);
        if (speed > MAX_SPEED) {
          const s = MAX_SPEED / speed;
          Body.setVelocity(ball, { x: ball.velocity.x * s, y: ball.velocity.y * s });
        }

        const trail = ball.customData.trail;
        trail.push({ x: ball.position.x, y: ball.position.y });
        if (trail.length > 14) trail.shift();

        // Remove balls that roll far off screen
        if (
          ball.position.x > CanSmash.Levels.WORLD_W + 260 ||
          ball.position.x < -260 ||
          ball.position.y > CanSmash.Levels.WORLD_H + 200
        ) {
          Composite.remove(this.world, ball);
          this.activeBalls.splice(i, 1);
        }
      }

      // Decay hit flashes and cap runaway can speeds
      for (let i = 0; i < this.cans.length; i++) {
        const can = this.cans[i];
        if (can.customData.hitFlash > 0) {
          can.customData.hitFlash = Math.max(0, can.customData.hitFlash - clampedDt * 0.005);
        }
        const speed = Math.hypot(can.velocity.x, can.velocity.y);
        if (speed > MAX_SPEED) {
          const s = MAX_SPEED / speed;
          Body.setVelocity(can, { x: can.velocity.x * s, y: can.velocity.y * s });
        }
      }
    }

    /**
     * Checks newly knocked-down cans and returns them.
     */
    checkKnockdowns() {
      const newlyKnocked = [];
      const Levels = CanSmash.Levels;

      for (let i = 0; i < this.cans.length; i++) {
        const can = this.cans[i];
        const data = can.customData;
        if (data.knocked) continue;

        const tilt = Math.abs(normalizeAngle(can.angle));
        const droppedBelowShelf = can.position.y > data.initialY + 46;
        const onFloor = can.position.y > Levels.GROUND_Y - Levels.CAN_H * 0.72;
        const outOfBounds = can.position.x < -40 || can.position.x > Levels.WORLD_W + 40;
        const tippedOver = tilt > 0.92; // ~52.7 degrees

        if (droppedBelowShelf || onFloor || outOfBounds || tippedOver) {
          data.knocked = true;
          newlyKnocked.push(can);
        }
      }
      return newlyKnocked;
    }

    isWorldSettled() {
      // If any ball is still on screen and moving noticeably
      for (let i = 0; i < this.activeBalls.length; i++) {
        const b = this.activeBalls[i];
        if (
          b.position.x > -60 &&
          b.position.x < CanSmash.Levels.WORLD_W + 60 &&
          b.position.y < CanSmash.Levels.GROUND_Y + 40
        ) {
          const speed = Math.hypot(b.velocity.x, b.velocity.y);
          if (speed > 0.55) return false;
        }
      }

      // Check if cans are still tumbling
      for (let i = 0; i < this.cans.length; i++) {
        const c = this.cans[i];
        if (c.position.y > CanSmash.Levels.WORLD_H + 50) continue;
        const speed = Math.hypot(c.velocity.x, c.velocity.y);
        if (speed > 0.45 || Math.abs(c.angularVelocity) > 0.045) {
          return false;
        }
      }
      return true;
    }

    destroy() {
      if (this.engine && this._collisionHandler) {
        global.Matter.Events.off(this.engine, 'collisionStart', this._collisionHandler);
      }
      if (this.world) {
        global.Matter.World.clear(this.world, false);
      }
      if (this.engine) {
        global.Matter.Engine.clear(this.engine);
      }
      this.engine = null;
      this.world = null;
      this.cans = [];
      this.platforms = [];
      this.obstacles = [];
      this.activeBalls = [];
      this.ground = null;
      this._collisionHandler = null;
    }
  }

  CanSmash.PhysicsWorld = PhysicsWorld;
})(window);

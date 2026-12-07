export class EntityRenderer {
  constructor(scene) {
    this.scene = scene;

    this.shadow = scene.add.image(0, 0, 'atlas_actors', 'shadow_blob');
    this.shadow.setDepth(1);

    this.playerSprite = scene.add.image(0, 0, 'atlas_actors', 'player_s');
    this.playerSprite.setOrigin(0.5, 0.88);

    this.targetRing = scene.add.image(0, 0, 'atlas_world', 'fx_target_ring');
    this.targetRing.setDepth(2);
    this.targetRing.setVisible(false);

    this.slashFx = scene.add.image(0, 0, 'atlas_world', 'fx_slash_arc');
    this.slashFx.setVisible(false);
    this._slashTimerMs = 0;
    this._walkPhase = 0;
    this._wasDodging = false;
    this._lastRingTint = -1;
  }

  triggerActionVisual(payload) {
    this._slashTimerMs = 170;
    const angles = {
      e: 0,
      se: Math.PI * 0.25,
      s: Math.PI * 0.5,
      sw: Math.PI * 0.75,
      w: Math.PI,
      nw: -Math.PI * 0.75,
      n: -Math.PI * 0.5,
      ne: -Math.PI * 0.25,
    };
    const angle = angles[payload.facing] ?? 0;
    this.slashFx.setPosition(
      payload.x + Math.cos(angle) * 18,
      payload.y - 16 + Math.sin(angle) * 14
    );
    this.slashFx.setRotation(angle);
    this.slashFx.setDepth(payload.y + 4);
    this.slashFx.setAlpha(0.92);
    this.slashFx.setVisible(true);
  }

  sync(playerState, deltaMs, renderX = playerState.x, renderY = playerState.y) {
    const frameMap = {
      s: 'player_s',
      se: 'player_s',
      sw: 'player_s',
      n: 'player_n',
      ne: 'player_n',
      nw: 'player_n',
      e: 'player_e',
      w: 'player_w',
    };
    const frame = frameMap[playerState.facing] || 'player_s';
    if (this.playerSprite.frame.name !== frame) {
      this.playerSprite.setFrame(frame);
    }

    let bobY = 0;
    if (playerState.state === 'MOVE') {
      this._walkPhase += deltaMs * 0.014;
      bobY = -Math.abs(Math.sin(this._walkPhase)) * 3.5;
    } else {
      this._walkPhase = 0;
    }

    const isDodging = playerState.state === 'DODGE';
    if (isDodging !== this._wasDodging) {
      this._wasDodging = isDodging;
      if (isDodging) {
        this.playerSprite.setAlpha(0.72);
        this.playerSprite.setTint(0xfef08a);
      } else {
        this.playerSprite.setAlpha(1);
        this.playerSprite.clearTint();
      }
    }

    this.shadow.setPosition(renderX, renderY + 1);
    this.playerSprite.setPosition(renderX, renderY + bobY);
    this.playerSprite.setDepth(renderY); // Y-depth sorting by footY

    const activeTarget = playerState.nearbyEnemy || playerState.nearbyStructure || playerState.nearbyTarget;
    if (activeTarget) {
      this.targetRing.setPosition(activeTarget.x, activeTarget.y + 2);
      const tint = playerState.nearbyEnemy
        ? 0xf87171
        : playerState.nearbyStructure
        ? 0x34d399
        : 0xfbbf24;
      if (this._lastRingTint !== tint) {
        this._lastRingTint = tint;
        this.targetRing.setTint(tint);
      }
      if (!this.targetRing.visible) this.targetRing.setVisible(true);
    } else if (this.targetRing.visible) {
      this.targetRing.setVisible(false);
    }

    if (this._slashTimerMs > 0) {
      this._slashTimerMs -= deltaMs;
      this.slashFx.setAlpha(Math.max(0, this._slashTimerMs / 170));
      if (this._slashTimerMs <= 0) {
        this.slashFx.setVisible(false);
      }
    }
  }
}

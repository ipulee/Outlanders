export function buildGameAtlases(scene) {
  if (!scene.textures.exists('atlas_world')) {
    _buildWorldAtlas(scene);
  }
  if (!scene.textures.exists('atlas_actors')) {
    _buildActorsAtlas(scene);
  }
}

function _buildWorldAtlas(scene) {
  // 1024x512 single texture atlas for all terrain tiles & 3/4 top-down props
  const tex = scene.textures.createCanvas('atlas_world', 1024, 512);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;

  // Row 0: 64x64 Terrain Tiles (3/4 top-down palette)
  _drawGrassTile(ctx, 0, 0, false);
  tex.add('tile_grass_0', 0, 0, 0, 64, 64);

  _drawGrassTile(ctx, 64, 0, true);
  tex.add('tile_grass_1', 0, 64, 0, 64, 64);

  _drawDirtPathTile(ctx, 128, 0);
  tex.add('tile_dirt', 0, 128, 0, 64, 64);

  _drawCampWoodTile(ctx, 192, 0);
  tex.add('tile_camp', 0, 192, 0, 64, 64);

  // Target selection ring (64x64)
  _drawTargetRing(ctx, 256, 0);
  tex.add('fx_target_ring', 0, 256, 0, 64, 64);

  // Slash arc FX (96x64)
  _drawSlashArc(ctx, 320, 0);
  tex.add('fx_slash_arc', 0, 320, 0, 96, 64);

  // Row 1+: 3/4 Top-Down Props
  // Pine tree (96x136 at x=0, y=96 -> foot near y+124)
  _drawPineTree(ctx, 0, 96);
  tex.add('prop_pine_tree', 0, 0, 96, 96, 136);

  // Stone boulder (64x64 at x=112, y=128)
  _drawRock(ctx, 112, 128, false);
  tex.add('prop_stone_rock', 0, 112, 128, 64, 64);

  // Copper vein rock (64x64 at x=192, y=128)
  _drawRock(ctx, 192, 128, true);
  tex.add('prop_copper_rock', 0, 192, 128, 64, 64);

  // Berry bush (64x64 at x=272, y=128)
  _drawBerryBush(ctx, 272, 128);
  tex.add('prop_berry_bush', 0, 272, 128, 64, 64);

  // Campfire hearth (64x64 at x=352, y=128)
  _drawCampfire(ctx, 352, 128);
  tex.add('prop_campfire', 0, 352, 128, 64, 64);

  tex.refresh();
}

function _buildActorsAtlas(scene) {
  // 512x256 actor atlas for 3/4 top-down survivor
  const tex = scene.textures.createCanvas('atlas_actors', 512, 256);
  const ctx = tex.getContext();

  // 4 cardinal base poses (64x72 each): front(s), back(n), right(e), left(w)
  _drawSurvivor(ctx, 0, 0, 's');
  tex.add('player_s', 0, 0, 0, 64, 72);

  _drawSurvivor(ctx, 64, 0, 'n');
  tex.add('player_n', 0, 64, 0, 64, 72);

  _drawSurvivor(ctx, 128, 0, 'e');
  tex.add('player_e', 0, 128, 0, 64, 72);

  _drawSurvivor(ctx, 192, 0, 'w');
  tex.add('player_w', 0, 192, 0, 64, 72);

  // Ground shadow blob (48x24)
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(24, 96, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  tex.add('shadow_blob', 0, 0, 84, 48, 24);

  tex.refresh();
}

function _drawGrassTile(ctx, x, y, variant) {
  ctx.fillStyle = variant ? '#2d4732' : '#314d36';
  ctx.fillRect(x, y, 64, 64);

  // Subtle top-down grass blades & soil speckle
  ctx.fillStyle = variant ? '#263d2b' : '#2a432f';
  ctx.fillRect(x + 8, y + 12, 6, 3);
  ctx.fillRect(x + 38, y + 40, 8, 3);
  ctx.fillRect(x + 22, y + 52, 5, 2);

  ctx.fillStyle = '#3b5b3f';
  ctx.fillRect(x + 14, y + 26, 4, 4);
  ctx.fillRect(x + 48, y + 16, 4, 3);
  if (variant) {
    ctx.fillRect(x + 28, y + 34, 3, 5);
    ctx.fillStyle = '#486c48';
    ctx.fillRect(x + 29, y + 32, 2, 3);
  }
}

function _drawDirtPathTile(ctx, x, y) {
  ctx.fillStyle = '#62503c';
  ctx.fillRect(x, y, 64, 64);
  ctx.fillStyle = '#554433';
  ctx.fillRect(x + 6, y + 10, 10, 6);
  ctx.fillRect(x + 36, y + 42, 12, 6);
  ctx.fillStyle = '#73604a';
  ctx.fillRect(x + 22, y + 24, 8, 5);
  ctx.fillRect(x + 48, y + 14, 6, 4);
}

function _drawCampWoodTile(ctx, x, y) {
  // 3/4 top-down compacted earth + timber planks
  ctx.fillStyle = '#4e4235';
  ctx.fillRect(x, y, 64, 64);
  ctx.fillStyle = '#6d553e';
  ctx.fillRect(x + 2, y + 2, 60, 18);
  ctx.fillRect(x + 2, y + 23, 60, 18);
  ctx.fillRect(x + 2, y + 44, 60, 18);

  ctx.fillStyle = '#7e6349';
  ctx.fillRect(x + 4, y + 4, 56, 4);
  ctx.fillRect(x + 4, y + 25, 56, 4);
  ctx.fillRect(x + 4, y + 46, 56, 4);

  // plank nails
  ctx.fillStyle = '#322921';
  ctx.fillRect(x + 6, y + 9, 2, 2);
  ctx.fillRect(x + 56, y + 9, 2, 2);
  ctx.fillRect(x + 6, y + 30, 2, 2);
  ctx.fillRect(x + 56, y + 30, 2, 2);
}

function _drawTargetRing(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 185, 66, 0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 32, 24, 15, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function _drawSlashArc(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x + 34, y + 32, 34, -0.85, 0.85);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + 30, y + 32, 28, -0.75, 0.75);
  ctx.stroke();
  ctx.restore();
}

function _drawPineTree(ctx, x, y) {
  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 48, y + 120, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3/4 trunk
  ctx.fillStyle = '#5b3f2b';
  ctx.fillRect(x + 41, y + 84, 14, 38);
  ctx.fillStyle = '#473020';
  ctx.fillRect(x + 49, y + 84, 6, 38);

  // Layered pine canopy (bottom -> mid -> top)
  const layers = [
    { cy: y + 88, rx: 38, ry: 22, dark: '#1c3a25', mid: '#254c30', light: '#31623d' },
    { cy: y + 60, rx: 31, ry: 20, dark: '#1f4229', mid: '#2a5636', light: '#386e45' },
    { cy: y + 34, rx: 22, ry: 18, dark: '#244d30', mid: '#31643e', light: '#427d50' },
  ];

  for (const l of layers) {
    ctx.fillStyle = l.dark;
    ctx.beginPath();
    ctx.ellipse(x + 48, l.cy + 4, l.rx, l.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = l.mid;
    ctx.beginPath();
    ctx.ellipse(x + 48, l.cy, l.rx - 2, l.ry - 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = l.light;
    ctx.beginPath();
    ctx.ellipse(x + 42, l.cy - 5, l.rx * 0.55, l.ry * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function _drawRock(ctx, x, y, hasCopper) {
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(10, 14, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Base 3/4 boulder polygon
  ctx.fillStyle = '#535b62';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 46);
  ctx.lineTo(x + 10, y + 28);
  ctx.lineTo(x + 24, y + 16);
  ctx.lineTo(x + 44, y + 18);
  ctx.lineTo(x + 54, y + 34);
  ctx.lineTo(x + 48, y + 48);
  ctx.closePath();
  ctx.fill();

  // Top highlight facet
  ctx.fillStyle = '#737d85';
  ctx.beginPath();
  ctx.moveTo(x + 16, y + 29);
  ctx.lineTo(x + 25, y + 18);
  ctx.lineTo(x + 42, y + 20);
  ctx.lineTo(x + 38, y + 32);
  ctx.closePath();
  ctx.fill();

  // Front shadow facet
  ctx.fillStyle = '#3f464c';
  ctx.beginPath();
  ctx.moveTo(x + 38, y + 32);
  ctx.lineTo(x + 52, y + 34);
  ctx.lineTo(x + 47, y + 47);
  ctx.lineTo(x + 24, y + 48);
  ctx.closePath();
  ctx.fill();

  if (hasCopper) {
    ctx.fillStyle = '#d97736';
    ctx.fillRect(x + 22, y + 24, 7, 5);
    ctx.fillRect(x + 34, y + 33, 8, 6);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + 23, y + 25, 3, 2);
    ctx.fillRect(x + 36, y + 34, 4, 2);
  }
  ctx.restore();
}

function _drawBerryBush(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 50, 20, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#244b2c';
  ctx.beginPath();
  ctx.arc(x + 24, y + 36, 13, 0, Math.PI * 2);
  ctx.arc(x + 40, y + 37, 12, 0, Math.PI * 2);
  ctx.arc(x + 32, y + 28, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#356c3e';
  ctx.beginPath();
  ctx.arc(x + 31, y + 26, 10, 0, Math.PI * 2);
  ctx.arc(x + 24, y + 33, 8, 0, Math.PI * 2);
  ctx.fill();

  // Berries
  ctx.fillStyle = '#e11d48';
  const berries = [
    [22, 32],
    [35, 24],
    [40, 35],
    [29, 38],
  ];
  for (const [bx, by] of berries) {
    ctx.beginPath();
    ctx.arc(x + bx, y + by, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function _drawCampfire(ctx, x, y) {
  ctx.save();
  // Ash pit
  ctx.fillStyle = '#2d2621';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 42, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stone ring
  ctx.fillStyle = '#6b7280';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + 32 + Math.cos(a) * 18, y + 42 + Math.sin(a) * 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crossed logs
  ctx.fillStyle = '#5b3f2b';
  ctx.fillRect(x + 20, y + 38, 24, 6);
  ctx.fillRect(x + 27, y + 32, 10, 18);

  // Ember flame
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(x + 32, y + 16);
  ctx.quadraticCurveTo(x + 44, y + 32, x + 32, y + 40);
  ctx.quadraticCurveTo(x + 20, y + 32, x + 32, y + 16);
  ctx.fill();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(x + 32, y + 23);
  ctx.quadraticCurveTo(x + 38, y + 33, x + 32, y + 38);
  ctx.quadraticCurveTo(x + 26, y + 33, x + 32, y + 23);
  ctx.fill();
  ctx.restore();
}

function _drawSurvivor(ctx, x, y, dir) {
  ctx.save();
  // 3/4 top-down character centered around (x+32, foot at y+62)
  // Boots / Legs
  ctx.fillStyle = '#27272a';
  ctx.fillRect(x + 23, y + 52, 7, 10);
  ctx.fillRect(x + 34, y + 52, 7, 10);

  // Backpack when facing away or side
  if (dir === 'n') {
    ctx.fillStyle = '#785636';
    ctx.fillRect(x + 20, y + 26, 24, 20);
  } else if (dir === 'e') {
    ctx.fillStyle = '#785636';
    ctx.fillRect(x + 17, y + 27, 8, 17);
  } else if (dir === 'w') {
    ctx.fillStyle = '#785636';
    ctx.fillRect(x + 39, y + 27, 8, 17);
  }

  // Torso jacket (rugged olive/tan survival vest)
  ctx.fillStyle = '#4b5c43';
  ctx.fillRect(x + 20, y + 26, 24, 27);
  ctx.fillStyle = '#8b6f47';
  ctx.fillRect(x + 23, y + 28, 18, 18);

  // Shoulders / Arms
  ctx.fillStyle = '#d6a47e';
  if (dir === 'e') {
    ctx.fillRect(x + 36, y + 32, 10, 11);
  } else if (dir === 'w') {
    ctx.fillRect(x + 18, y + 32, 10, 11);
  } else {
    ctx.fillRect(x + 15, y + 29, 5, 16);
    ctx.fillRect(x + 44, y + 29, 5, 16);
  }

  // Head
  ctx.fillStyle = '#e5b895';
  ctx.beginPath();
  ctx.arc(x + 32, y + 18, 11, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Hood cap
  ctx.fillStyle = '#3b2d23';
  ctx.beginPath();
  if (dir === 'n') {
    ctx.arc(x + 32, y + 18, 11.5, 0, Math.PI * 2);
  } else {
    ctx.arc(x + 32, y + 15, 11.5, Math.PI, Math.PI * 2);
  }
  ctx.fill();

  // Eyes (only visible when not facing strictly north)
  if (dir !== 'n') {
    ctx.fillStyle = '#18181b';
    if (dir === 'e') {
      ctx.fillRect(x + 37, y + 17, 3, 3);
    } else if (dir === 'w') {
      ctx.fillRect(x + 24, y + 17, 3, 3);
    } else {
      ctx.fillRect(x + 27, y + 18, 2.5, 3);
      ctx.fillRect(x + 35, y + 18, 2.5, 3);
    }
  }
  ctx.restore();
}

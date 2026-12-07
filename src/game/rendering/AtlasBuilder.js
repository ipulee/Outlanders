export function buildGameAtlases(scene) {
  if (!scene.textures.exists('atlas_world')) {
    _buildWorldAtlas(scene);
  }
  if (!scene.textures.exists('atlas_actors')) {
    _buildActorsAtlas(scene);
  }
}

function _buildWorldAtlas(scene) {
  const tex = scene.textures.createCanvas('atlas_world', 1024, 512);
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;

  // Row 0: 64x64 Terrain Tiles
  _drawGrassTile(ctx, 0, 0, false);
  tex.add('tile_grass_0', 0, 0, 0, 64, 64);

  _drawGrassTile(ctx, 64, 0, true);
  tex.add('tile_grass_1', 0, 64, 0, 64, 64);

  _drawDirtPathTile(ctx, 128, 0);
  tex.add('tile_dirt', 0, 128, 0, 64, 64);

  _drawCampWoodTile(ctx, 192, 0);
  tex.add('tile_camp', 0, 192, 0, 64, 64);

  _drawTargetRing(ctx, 256, 0);
  tex.add('fx_target_ring', 0, 256, 0, 64, 64);

  _drawSlashArc(ctx, 320, 0);
  tex.add('fx_slash_arc', 0, 320, 0, 96, 64);

  // Hit particles (16x16 each)
  _drawChipParticle(ctx, 432, 0, '#a47148');
  tex.add('fx_chip_wood', 0, 432, 0, 16, 16);

  _drawChipParticle(ctx, 448, 0, '#9ca3af');
  tex.add('fx_chip_stone', 0, 448, 0, 16, 16);

  _drawChipParticle(ctx, 464, 0, '#4ade80');
  tex.add('fx_chip_leaf', 0, 464, 0, 16, 16);

  _drawTelegraphRing(ctx, 512, 0);
  tex.add('fx_telegraph_ring', 0, 512, 0, 96, 96);

  // Row 1+: 3/4 Top-Down Props
  _drawPineTree(ctx, 0, 96, false);
  tex.add('prop_pine_tree', 0, 0, 96, 96, 136);

  _drawPineTree(ctx, 0, 240, true);
  tex.add('prop_hardwood_tree', 0, 0, 240, 96, 136);

  _drawRock(ctx, 112, 128, false);
  tex.add('prop_stone_rock', 0, 112, 128, 64, 64);

  _drawRock(ctx, 192, 128, true);
  tex.add('prop_copper_rock', 0, 192, 128, 64, 64);

  _drawBerryBush(ctx, 272, 128);
  tex.add('prop_berry_bush', 0, 272, 128, 64, 64);

  _drawCampfire(ctx, 352, 128);
  tex.add('prop_campfire', 0, 352, 128, 64, 64);

  _drawHerbPatch(ctx, 432, 128);
  tex.add('prop_herb_patch', 0, 432, 128, 64, 64);

  _drawTwigPile(ctx, 512, 128);
  tex.add('prop_twig_pile', 0, 512, 128, 64, 64);

  _drawWorkbench(ctx, 592, 128);
  tex.add('prop_workbench', 0, 592, 128, 64, 64);

  _drawPrepTable(ctx, 672, 128);
  tex.add('prop_prep_table', 0, 672, 128, 64, 64);

  _drawIronRock(ctx, 752, 128);
  tex.add('prop_iron_rock', 0, 752, 128, 64, 64);

  _drawIronVein(ctx, 832, 128);
  tex.add('prop_iron_vein', 0, 832, 128, 64, 64);

  _drawCoalDeposit(ctx, 912, 128);
  tex.add('prop_coal_deposit', 0, 912, 128, 64, 64);

  // Row 2: Base Building Structures (3/4 Top-Down)
  _drawWoodenFloor(ctx, 112, 240);
  tex.add('bld_floor_wood', 0, 112, 240, 64, 64);

  _drawWoodenChest(ctx, 192, 240);
  tex.add('bld_chest_wood', 0, 192, 240, 64, 64);

  _drawWoodenWall(ctx, 272, 240);
  tex.add('bld_wall_wood', 0, 272, 240, 64, 88);

  _drawWoodenDoor(ctx, 352, 240, false);
  tex.add('bld_door_closed', 0, 352, 240, 64, 88);

  _drawWoodenDoor(ctx, 432, 240, true);
  tex.add('bld_door_open', 0, 432, 240, 64, 88);

  tex.refresh();
}

function _buildActorsAtlas(scene) {
  const tex = scene.textures.createCanvas('atlas_actors', 512, 256);
  const ctx = tex.getContext();

  _drawSurvivor(ctx, 0, 0, 's');
  tex.add('player_s', 0, 0, 0, 64, 72);

  _drawSurvivor(ctx, 64, 0, 'n');
  tex.add('player_n', 0, 64, 0, 64, 72);

  _drawSurvivor(ctx, 128, 0, 'e');
  tex.add('player_e', 0, 128, 0, 64, 72);

  _drawSurvivor(ctx, 192, 0, 'w');
  tex.add('player_w', 0, 192, 0, 64, 72);

  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(24, 96, 18, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  tex.add('shadow_blob', 0, 0, 84, 48, 24);

  _drawForestWolf(ctx, 64, 96);
  tex.add('enemy_wolf', 0, 64, 96, 64, 64);

  _drawWildBoar(ctx, 128, 96);
  tex.add('enemy_boar', 0, 128, 96, 64, 64);

  _drawDireWolf(ctx, 192, 96);
  tex.add('enemy_dire_wolf', 0, 192, 96, 64, 64);

  tex.refresh();
}

function _drawChipParticle(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 4, y + 4, 8, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x + 5, y + 4, 4, 2);
}

function _drawGrassTile(ctx, x, y, variant) {
  ctx.fillStyle = variant ? '#2d4732' : '#314d36';
  ctx.fillRect(x, y, 64, 64);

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

function _drawTelegraphRing(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 48, y + 48, 42, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x + 48, y + 48, 42, 34, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function _drawForestWolf(ctx, x, y) {
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(8, 12, 10, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tail
  ctx.fillStyle = '#4b5563';
  ctx.beginPath();
  ctx.ellipse(x + 14, y + 38, 9, 4, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#374151';
  ctx.fillRect(x + 19, y + 41, 5, 11);
  ctx.fillRect(x + 26, y + 43, 5, 10);
  ctx.fillRect(x + 37, y + 41, 5, 11);

  // Body
  ctx.fillStyle = '#6b7280';
  ctx.beginPath();
  ctx.ellipse(x + 30, y + 36, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9ca3af';
  ctx.beginPath();
  ctx.ellipse(x + 31, y + 33, 10, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head + Ears + Snout
  ctx.fillStyle = '#52525b';
  ctx.beginPath();
  ctx.arc(x + 44, y + 28, 9, 0, Math.PI * 2);
  ctx.fill();
  // Ears
  ctx.fillStyle = '#3f3f46';
  ctx.beginPath();
  ctx.moveTo(x + 38, y + 22);
  ctx.lineTo(x + 41, y + 13);
  ctx.lineTo(x + 45, y + 21);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 44, y + 21);
  ctx.lineTo(x + 48, y + 13);
  ctx.lineTo(x + 50, y + 22);
  ctx.fill();
  // Snout + Amber eye
  ctx.fillStyle = '#d1d5db';
  ctx.fillRect(x + 48, y + 27, 8, 5);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(x + 54, y + 27, 3, 3);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x + 45, y + 24, 3, 3);
  ctx.restore();
}

function _drawWildBoar(ctx, x, y) {
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(8, 12, 10, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 53, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#291d16';
  ctx.fillRect(x + 17, y + 42, 6, 10);
  ctx.fillRect(x + 26, y + 44, 6, 10);
  ctx.fillRect(x + 38, y + 42, 6, 10);

  // Heavy Body
  ctx.fillStyle = '#5b3a29';
  ctx.beginPath();
  ctx.ellipse(x + 30, y + 35, 18, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Back ridge bristles
  ctx.fillStyle = '#3b2419';
  ctx.fillRect(x + 18, y + 21, 22, 6);

  // Snout & Head
  ctx.fillStyle = '#4b2f21';
  ctx.beginPath();
  ctx.arc(x + 45, y + 32, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d6a47e';
  ctx.fillRect(x + 51, y + 31, 6, 7);
  // White Tusks
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(x + 50, y + 37);
  ctx.lineTo(x + 58, y + 33);
  ctx.lineTo(x + 54, y + 39);
  ctx.fill();
  // Eye
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 46, y + 28, 3, 3);
  ctx.restore();
}

function _drawDireWolf(ctx, x, y) {
  ctx.save();
  // Shadow
  ctx.fillStyle = 'rgba(8, 12, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 53, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bushy Tail
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.ellipse(x + 12, y + 36, 10, 5, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.fillStyle = '#111827';
  ctx.fillRect(x + 18, y + 40, 5, 12);
  ctx.fillRect(x + 26, y + 42, 5, 11);
  ctx.fillRect(x + 38, y + 40, 5, 12);

  // Darker Alpha Body + Silver Mane
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(x + 30, y + 35, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 30, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head + Pointed Alpha Ears + Fangs
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(x + 45, y + 26, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(x + 38, y + 20);
  ctx.lineTo(x + 41, y + 9);
  ctx.lineTo(x + 45, y + 18);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 45, y + 18);
  ctx.lineTo(x + 49, y + 9);
  ctx.lineTo(x + 52, y + 20);
  ctx.fill();

  // Snout + Fangs + Glowing Crimson Eye
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x + 49, y + 25, 9, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x + 52, y + 31, 2, 3);
  ctx.fillRect(x + 56, y + 31, 2, 3);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(x + 46, y + 22, 3, 3);
  ctx.restore();
}

function _drawPineTree(ctx, x, y, isHardwood) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 48, y + 120, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isHardwood ? '#3f291c' : '#5b3f2b';
  ctx.fillRect(x + 40, y + 84, isHardwood ? 16 : 14, 38);
  ctx.fillStyle = isHardwood ? '#2e1d13' : '#473020';
  ctx.fillRect(x + 49, y + 84, 7, 38);

  const layers = isHardwood
    ? [
        { cy: y + 82, rx: 40, ry: 24, dark: '#27351b', mid: '#3a4f26', light: '#4d6833' },
        { cy: y + 54, rx: 35, ry: 22, dark: '#2e3e1f', mid: '#445d2c', light: '#5c7a3b' },
        { cy: y + 30, rx: 26, ry: 18, dark: '#354724', mid: '#4f6c33', light: '#6a8b46' },
      ]
    : [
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
  ctx.fillStyle = 'rgba(10, 14, 12, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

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

  ctx.fillStyle = '#737d85';
  ctx.beginPath();
  ctx.moveTo(x + 16, y + 29);
  ctx.lineTo(x + 25, y + 18);
  ctx.lineTo(x + 42, y + 20);
  ctx.lineTo(x + 38, y + 32);
  ctx.closePath();
  ctx.fill();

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

function _drawHerbPatch(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 48, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2f6d3d';
  ctx.beginPath();
  ctx.ellipse(x + 24, y + 38, 10, 6, -0.5, 0, Math.PI * 2);
  ctx.ellipse(x + 40, y + 38, 10, 6, 0.5, 0, Math.PI * 2);
  ctx.ellipse(x + 32, y + 32, 8, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6ee7b7';
  ctx.beginPath();
  ctx.arc(x + 29, y + 26, 2.5, 0, Math.PI * 2);
  ctx.arc(x + 37, y + 31, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function _drawTwigPile(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 46, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#6c4d35';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 14, y + 44);
  ctx.lineTo(x + 48, y + 32);
  ctx.moveTo(x + 18, y + 34);
  ctx.lineTo(x + 46, y + 46);
  ctx.moveTo(x + 22, y + 48);
  ctx.lineTo(x + 40, y + 28);
  ctx.stroke();
  ctx.restore();
}

function _drawCampfire(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#2d2621';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 42, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6b7280';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + 32 + Math.cos(a) * 18, y + 42 + Math.sin(a) * 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#5b3f2b';
  ctx.fillRect(x + 20, y + 38, 24, 6);
  ctx.fillRect(x + 27, y + 32, 10, 18);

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

function _drawWorkbench(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.32)';
  ctx.fillRect(x + 8, y + 48, 48, 10);

  // Legs
  ctx.fillStyle = '#473020';
  ctx.fillRect(x + 12, y + 36, 7, 16);
  ctx.fillRect(x + 45, y + 36, 7, 16);

  // Table top (3/4 top-down)
  ctx.fillStyle = '#7e5a3b';
  ctx.fillRect(x + 8, y + 18, 48, 22);
  ctx.fillStyle = '#9a714d';
  ctx.fillRect(x + 10, y + 20, 44, 14);
  ctx.fillStyle = '#5b3f2b';
  ctx.fillRect(x + 8, y + 35, 48, 5);

  // Anvil/Tools detail
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x + 16, y + 23, 12, 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x + 18, y + 24, 8, 2);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(x + 36, y + 24, 12, 4);
  ctx.restore();
}

function _drawPrepTable(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.32)';
  ctx.fillRect(x + 8, y + 48, 48, 10);

  // Legs
  ctx.fillStyle = '#473020';
  ctx.fillRect(x + 12, y + 36, 7, 16);
  ctx.fillRect(x + 45, y + 36, 7, 16);

  // Table top (treated plank surface)
  ctx.fillStyle = '#6d4c31';
  ctx.fillRect(x + 8, y + 18, 48, 22);
  ctx.fillStyle = '#a47148';
  ctx.fillRect(x + 10, y + 20, 44, 14);
  ctx.fillStyle = '#4e3522';
  ctx.fillRect(x + 8, y + 35, 48, 5);

  // Tanning rack & leather/herb prep bowls
  ctx.fillStyle = '#9a3412';
  ctx.fillRect(x + 14, y + 23, 14, 9);
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(x + 38, y + 27, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(x + 46, y + 23, 5, 8);
  ctx.restore();
}

function _drawIronRock(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#414952';
  ctx.beginPath();
  ctx.moveTo(x + 12, y + 46);
  ctx.lineTo(x + 9, y + 28);
  ctx.lineTo(x + 24, y + 15);
  ctx.lineTo(x + 45, y + 18);
  ctx.lineTo(x + 54, y + 34);
  ctx.lineTo(x + 48, y + 48);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5e6873';
  ctx.beginPath();
  ctx.moveTo(x + 16, y + 29);
  ctx.lineTo(x + 25, y + 17);
  ctx.lineTo(x + 42, y + 20);
  ctx.lineTo(x + 38, y + 32);
  ctx.closePath();
  ctx.fill();

  // Dark coal pocket + metallic iron glint
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x + 20, y + 34, 9, 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(x + 32, y + 23, 9, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x + 34, y + 24, 4, 2);
  ctx.restore();
}

function _drawIronVein(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 25, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#474f59';
  ctx.beginPath();
  ctx.moveTo(x + 11, y + 46);
  ctx.lineTo(x + 10, y + 26);
  ctx.lineTo(x + 24, y + 14);
  ctx.lineTo(x + 46, y + 17);
  ctx.lineTo(x + 54, y + 34);
  ctx.lineTo(x + 48, y + 48);
  ctx.closePath();
  ctx.fill();

  // Prominent rusty-silver iron ore veins
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(x + 18, y + 23, 12, 7);
  ctx.fillRect(x + 34, y + 31, 11, 7);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(x + 20, y + 24, 6, 3);
  ctx.fillRect(x + 36, y + 32, 5, 3);
  ctx.fillStyle = '#b45309';
  ctx.fillRect(x + 26, y + 38, 7, 4);
  ctx.restore();
}

function _drawCoalDeposit(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 12, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x + 32, y + 52, 23, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#333942';
  ctx.beginPath();
  ctx.moveTo(x + 13, y + 46);
  ctx.lineTo(x + 12, y + 30);
  ctx.lineTo(x + 25, y + 18);
  ctx.lineTo(x + 43, y + 20);
  ctx.lineTo(x + 52, y + 36);
  ctx.lineTo(x + 46, y + 48);
  ctx.closePath();
  ctx.fill();

  // Glossy black coal seams
  ctx.fillStyle = '#111827';
  ctx.fillRect(x + 19, y + 26, 12, 9);
  ctx.fillRect(x + 33, y + 33, 11, 8);
  ctx.fillStyle = '#475569';
  ctx.fillRect(x + 21, y + 27, 4, 2);
  ctx.fillRect(x + 35, y + 34, 4, 2);
  ctx.restore();
}

function _drawWoodenFloor(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = '#5c432d';
  ctx.fillRect(x, y, 64, 64);

  const plankY = [2, 18, 34, 50];
  for (let i = 0; i < plankY.length; i += 1) {
    const py = y + plankY[i];
    ctx.fillStyle = i % 2 === 0 ? '#855e3d' : '#7b5637';
    ctx.fillRect(x + 1, py, 62, 13);
    ctx.fillStyle = '#9b704a';
    ctx.fillRect(x + 2, py + 1, 60, 3);
    // Nail studs
    ctx.fillStyle = '#3b2b1d';
    ctx.fillRect(x + 5, py + 5, 2, 2);
    ctx.fillRect(x + 57, py + 5, 2, 2);
  }
  ctx.restore();
}

function _drawWoodenChest(ctx, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 10, 0.34)';
  ctx.fillRect(x + 10, y + 48, 44, 9);

  // Chest body
  ctx.fillStyle = '#7c4e2a';
  ctx.fillRect(x + 12, y + 24, 40, 28);
  // Lid top (3/4 top-down)
  ctx.fillStyle = '#9c663b';
  ctx.fillRect(x + 11, y + 18, 42, 14);
  // Metal straps
  ctx.fillStyle = '#64748b';
  ctx.fillRect(x + 16, y + 18, 5, 34);
  ctx.fillRect(x + 43, y + 18, 5, 34);
  // Brass lock clasp
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(x + 29, y + 29, 6, 8);
  ctx.fillStyle = '#451a03';
  ctx.fillRect(x + 31, y + 32, 2, 3);
  ctx.restore();
}

function _drawWoodenWall(ctx, x, y) {
  ctx.save();
  // Base shadow
  ctx.fillStyle = 'rgba(8, 12, 10, 0.34)';
  ctx.fillRect(x, y + 80, 64, 8);

  // Top roof/beam cap (y: 0..24)
  ctx.fillStyle = '#9b704a';
  ctx.fillRect(x, y + 4, 64, 22);
  ctx.fillStyle = '#b4875e';
  ctx.fillRect(x + 2, y + 6, 60, 6);

  // Vertical front log slats (y: 26..84)
  ctx.fillStyle = '#6d4c31';
  ctx.fillRect(x, y + 26, 64, 58);

  for (let px = 4; px < 64; px += 12) {
    ctx.fillStyle = '#7e5939';
    ctx.fillRect(x + px, y + 28, 9, 52);
    ctx.fillStyle = '#533822';
    ctx.fillRect(x + px + 9, y + 26, 3, 58);
  }

  // Horizontal cross brace
  ctx.fillStyle = '#523722';
  ctx.fillRect(x, y + 52, 64, 7);
  ctx.fillStyle = '#8d6542';
  ctx.fillRect(x, y + 52, 64, 2);
  ctx.restore();
}

function _drawWoodenDoor(ctx, x, y, isOpen) {
  ctx.save();
  // Door jamb pillars on left and right
  ctx.fillStyle = '#533822';
  ctx.fillRect(x, y + 14, 10, 70);
  ctx.fillRect(x + 54, y + 14, 10, 70);
  // Top lintel beam
  ctx.fillStyle = '#9b704a';
  ctx.fillRect(x, y + 4, 64, 18);

  if (!isOpen) {
    // Closed door panel
    ctx.fillStyle = '#7c5534';
    ctx.fillRect(x + 10, y + 22, 44, 62);
    ctx.fillStyle = '#926742';
    ctx.fillRect(x + 14, y + 26, 16, 52);
    ctx.fillRect(x + 34, y + 26, 16, 52);
    // Iron handle
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(x + 44, y + 50, 4, 8);
  } else {
    // Open door swung inward on left hinge
    ctx.fillStyle = '#634329';
    ctx.fillRect(x + 10, y + 22, 12, 60);
    ctx.fillStyle = 'rgba(20, 28, 22, 0.25)';
    ctx.fillRect(x + 22, y + 24, 32, 60);
  }
  ctx.restore();
}

function _drawSurvivor(ctx, x, y, dir) {
  ctx.save();
  ctx.fillStyle = '#27272a';
  ctx.fillRect(x + 23, y + 52, 7, 10);
  ctx.fillRect(x + 34, y + 52, 7, 10);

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

  ctx.fillStyle = '#4b5c43';
  ctx.fillRect(x + 20, y + 26, 24, 27);
  ctx.fillStyle = '#8b6f47';
  ctx.fillRect(x + 23, y + 28, 18, 18);

  ctx.fillStyle = '#d6a47e';
  if (dir === 'e') {
    ctx.fillRect(x + 36, y + 32, 10, 11);
  } else if (dir === 'w') {
    ctx.fillRect(x + 18, y + 32, 10, 11);
  } else {
    ctx.fillRect(x + 15, y + 29, 5, 16);
    ctx.fillRect(x + 44, y + 29, 5, 16);
  }

  ctx.fillStyle = '#e5b895';
  ctx.beginPath();
  ctx.arc(x + 32, y + 18, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3b2d23';
  ctx.beginPath();
  if (dir === 'n') {
    ctx.arc(x + 32, y + 18, 11.5, 0, Math.PI * 2);
  } else {
    ctx.arc(x + 32, y + 15, 11.5, Math.PI, Math.PI * 2);
  }
  ctx.fill();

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

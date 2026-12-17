/**
 * Level Definitions (15 Handcrafted Arcade Stages)
 * Virtual coordinate space: 1280 x 720 (Ground surface at y = 650)
 */
(function (global) {
  'use strict';

  const CanSmash = (global.CanSmash = global.CanSmash || {});

  const CAN_W = 38;
  const CAN_H = 64;
  const SPACING = 42;

  const COLORS = ['red', 'blue', 'emerald', 'orange', 'purple'];

  function pickColor(index, override) {
    return override || COLORS[index % COLORS.length];
  }

  /**
   * Generates a centered pyramid of cans resting on shelfTopY.
   * rowCounts example: [3, 2, 1] from bottom to top.
   */
  function makePyramid(cx, shelfTopY, rowCounts, options = {}) {
    const cans = [];
    const spacing = options.spacing || SPACING;
    let colorIdx = options.colorOffset || 0;

    rowCounts.forEach((count, rowIndex) => {
      const y = shelfTopY - CAN_H / 2 - rowIndex * CAN_H;
      const startX = cx - ((count - 1) * spacing) / 2;
      for (let i = 0; i < count; i++) {
        const isTop = rowIndex === rowCounts.length - 1;
        let kind = options.kind || 'normal';
        if (options.topGold && isTop) kind = 'gold';
        if (options.bottomHeavy && rowIndex === 0) kind = 'heavy';

        cans.push({
          x: startX + i * spacing,
          y,
          kind,
          color: kind === 'gold' ? 'gold' : kind === 'heavy' ? 'steel' : pickColor(colorIdx++)
        });
      }
    });
    return cans;
  }

  /**
   * Generates a single horizontal row of cans on shelfTopY.
   */
  function makeRow(cx, shelfTopY, count, spacing = 48, options = {}) {
    const cans = [];
    const startX = cx - ((count - 1) * spacing) / 2;
    const y = shelfTopY - CAN_H / 2 - (options.rowOffset || 0) * CAN_H;
    for (let i = 0; i < count; i++) {
      const kind = options.kind || 'normal';
      cans.push({
        x: startX + i * spacing,
        y,
        kind,
        color: kind === 'gold' ? 'gold' : kind === 'heavy' ? 'steel' : pickColor(i + (options.colorOffset || 0))
      });
    }
    return cans;
  }

  /**
   * Generates a vertical column stack of cans.
   */
  function makeColumn(x, shelfTopY, height, options = {}) {
    const cans = [];
    for (let r = 0; r < height; r++) {
      const isTop = r === height - 1;
      let kind = options.kind || 'normal';
      if (options.topGold && isTop) kind = 'gold';
      if (options.bottomHeavy && r === 0) kind = 'heavy';
      cans.push({
        x,
        y: shelfTopY - CAN_H / 2 - r * CAN_H,
        kind,
        color: kind === 'gold' ? 'gold' : kind === 'heavy' ? 'steel' : pickColor(r + (options.colorOffset || 0))
      });
    }
    return cans;
  }

  const LEVELS = [
    // 1: 6 cans in a simple pyramid
    {
      id: 1,
      name: 'Warm-Up Pyramid',
      subtitle: 'Pull back and smash the stack!',
      balls: 4,
      targetScore: 400,
      starThresholds: [400, 650, 850],
      platforms: [
        { x: 900, y: 530, w: 260, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(900, 519, [3, 2, 1], { topGold: false })
      ]
    },

    // 2: 10 cans in two rows
    {
      id: 2,
      name: 'Double Decker',
      subtitle: 'Two tidy rows across upper & lower shelves',
      balls: 4,
      targetScore: 600,
      starThresholds: [600, 950, 1250],
      platforms: [
        { x: 900, y: 560, w: 320, h: 22 },
        { x: 900, y: 375, w: 320, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makeRow(900, 549, 5, 52, { colorOffset: 0 }),
        ...makeRow(900, 364, 5, 52, { colorOffset: 2 })
      ]
    },

    // 3: 12 cans in a tall pyramid
    {
      id: 3,
      name: 'Grand Pyramid',
      subtitle: '12 cans stacked high \u2014 aim for the base!',
      balls: 4,
      targetScore: 700,
      starThresholds: [700, 1100, 1450],
      platforms: [
        { x: 910, y: 565, w: 300, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(910, 554, [4, 4, 3, 1], { topGold: true })
      ]
    },

    // 4: Cans arranged in a tall tower
    {
      id: 4,
      name: 'Skyscraper Tower',
      subtitle: 'Knock out the foundation to topple the spire',
      balls: 3,
      targetScore: 600,
      starThresholds: [600, 900, 1200],
      platforms: [
        { x: 920, y: 585, w: 200, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(920, 574, [2, 2, 2, 2, 1], { topGold: true, colorOffset: 1 })
      ]
    },

    // 5: Cans arranged in a wide formation
    {
      id: 5,
      name: 'Wide Lineup',
      subtitle: 'Sweep across the broad carnival counter',
      balls: 4,
      targetScore: 750,
      starThresholds: [750, 1150, 1500],
      platforms: [
        { x: 890, y: 530, w: 500, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makeRow(890, 519, 8, 54, { colorOffset: 0 }),
        ...makeRow(755, 455, 2, 54, { colorOffset: 3 }),
        ...makeRow(1025, 455, 2, 54, { colorOffset: 1 })
      ]
    },

    // 6: Cans arranged with gaps
    {
      id: 6,
      name: 'Mind the Gaps',
      subtitle: 'Three separated perches require smart arcs',
      balls: 4,
      targetScore: 650,
      starThresholds: [650, 1000, 1300],
      platforms: [
        { x: 700, y: 550, w: 140, h: 20 },
        { x: 910, y: 390, w: 160, h: 20 },
        { x: 1110, y: 525, w: 140, h: 20 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(700, 540, [2, 1], { colorOffset: 0 }),
        ...makePyramid(910, 380, [2, 2], { topGold: true, colorOffset: 2 }),
        ...makePyramid(1110, 515, [2, 1], { colorOffset: 4 })
      ]
    },

    // 7: Two separate can towers
    {
      id: 7,
      name: 'Twin Towers',
      subtitle: 'Two 6-can towers at staggered elevations',
      balls: 4,
      targetScore: 750,
      starThresholds: [750, 1150, 1500],
      platforms: [
        { x: 770, y: 570, w: 160, h: 22 },
        { x: 1050, y: 495, w: 160, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(770, 559, [2, 2, 2], { colorOffset: 0 }),
        ...makePyramid(1050, 484, [2, 2, 2], { topGold: true, colorOffset: 2 })
      ]
    },

    // 8: Challenging pyramid behind a front shield
    {
      id: 8,
      name: 'Fortress Pyramid',
      subtitle: 'Arc over the wooden barricade!',
      balls: 4,
      targetScore: 700,
      starThresholds: [700, 1050, 1400],
      platforms: [
        { x: 960, y: 560, w: 260, h: 22 }
      ],
      obstacles: [
        { x: 720, y: 500, w: 26, h: 170, angle: 0 }
      ],
      cans: [
        ...makePyramid(960, 549, [4, 3, 2, 1], { topGold: true })
      ]
    },

    // 9: Narrow tower with a small target area
    {
      id: 9,
      name: 'Needle Eye',
      subtitle: 'Thread the gap between the guard beams!',
      balls: 3,
      targetScore: 550,
      starThresholds: [550, 850, 1150],
      platforms: [
        { x: 990, y: 575, w: 140, h: 22 }
      ],
      obstacles: [
        { x: 760, y: 245, w: 26, h: 175, angle: 0 },
        { x: 760, y: 565, w: 26, h: 170, angle: 0 }
      ],
      cans: [
        ...makePyramid(990, 564, [2, 2, 2, 1, 1], { topGold: true, colorOffset: 2 })
      ]
    },

    // 10: Multiple stacked formations
    {
      id: 10,
      name: 'Triple Gallery',
      subtitle: 'Three tiers of stacked carnival targets',
      balls: 4,
      targetScore: 900,
      starThresholds: [900, 1350, 1750],
      platforms: [
        { x: 730, y: 575, w: 190, h: 20 },
        { x: 950, y: 440, w: 160, h: 20 },
        { x: 1140, y: 315, w: 150, h: 20 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(730, 565, [3, 2, 1], { colorOffset: 0 }),
        ...makePyramid(950, 430, [2, 2], { colorOffset: 2 }),
        ...makePyramid(1140, 305, [2, 2], { topGold: true, colorOffset: 4 })
      ]
    },

    // 11: Under & over the bridge (fewer balls, tricky split)
    {
      id: 11,
      name: 'The Bridge',
      subtitle: 'Smash both above and beneath the bridge deck',
      balls: 4,
      targetScore: 800,
      starThresholds: [800, 1250, 1600],
      platforms: [
        { x: 930, y: 585, w: 270, h: 20 },
        { x: 930, y: 390, w: 290, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(930, 575, [4, 2], { bottomHeavy: false, colorOffset: 1 }),
        ...makePyramid(930, 379, [3, 2, 1], { topGold: true, colorOffset: 3 })
      ]
    },

    // 12: Bunker ricochet
    {
      id: 12,
      name: 'Ricochet Bunker',
      subtitle: 'Bank off the overhead plank or bounce off the floor!',
      balls: 4,
      targetScore: 750,
      starThresholds: [750, 1150, 1500],
      platforms: [
        { x: 980, y: 565, w: 260, h: 22 }
      ],
      obstacles: [
        { x: 750, y: 470, w: 26, h: 170, angle: 0 },
        { x: 890, y: 185, w: 200, h: 22, angle: 0.22 }
      ],
      cans: [
        ...makePyramid(980, 554, [4, 3, 2, 1], { topGold: true })
      ]
    },

    // 13: Domino chain with only 3 balls!
    {
      id: 13,
      name: 'Domino Cascade',
      subtitle: 'Only 3 balls \u2014 trigger a chain reaction!',
      balls: 3,
      targetScore: 700,
      starThresholds: [700, 1050, 1400],
      platforms: [
        { x: 910, y: 555, w: 460, h: 22 }
      ],
      obstacles: [],
      cans: [
        ...makeColumn(730, 544, 2, { colorOffset: 0 }),
        ...makeColumn(815, 544, 2, { colorOffset: 1 }),
        ...makeColumn(900, 544, 2, { colorOffset: 2 }),
        ...makeColumn(985, 544, 2, { colorOffset: 3 }),
        ...makeColumn(1070, 544, 2, { topGold: true, colorOffset: 4 })
      ]
    },

    // 14: Heavy steel cans guarding golden cans
    {
      id: 14,
      name: 'Iron Bastion',
      subtitle: 'Heavy steel cans guard the golden prizes',
      balls: 4,
      targetScore: 950,
      starThresholds: [950, 1450, 1900],
      platforms: [
        { x: 750, y: 560, w: 160, h: 22 },
        { x: 1040, y: 465, w: 230, h: 22 },
        { x: 865, y: 255, w: 135, h: 20 }
      ],
      obstacles: [],
      cans: [
        ...makePyramid(750, 549, [2, 2, 1], { bottomHeavy: true, colorOffset: 0 }),
        ...makePyramid(1040, 454, [3, 2, 1], { bottomHeavy: true, topGold: true, colorOffset: 2 }),
        ...makeRow(865, 245, 2, 50, { kind: 'gold' })
      ]
    },

    // 15: Grand Carnival Finale
    {
      id: 15,
      name: 'Grand Finale',
      subtitle: 'The ultimate 15-can carnival challenge!',
      balls: 4,
      targetScore: 1150,
      starThresholds: [1150, 1700, 2200],
      platforms: [
        { x: 710, y: 575, w: 150, h: 20 },
        { x: 935, y: 515, w: 220, h: 22 },
        { x: 1155, y: 365, w: 185, h: 20 }
      ],
      obstacles: [
        { x: 790, y: 240, w: 120, h: 20, angle: 0.2 }
      ],
      cans: [
        ...makePyramid(710, 565, [2, 1], { bottomHeavy: true, colorOffset: 1 }),
        ...makePyramid(935, 504, [3, 2, 1], { topGold: true, colorOffset: 0 }),
        ...makePyramid(1155, 355, [3, 2, 1], { bottomHeavy: true, topGold: true, colorOffset: 3 })
      ]
    }
  ];

  CanSmash.Levels = {
    CAN_W,
    CAN_H,
    WORLD_W: 1280,
    WORLD_H: 720,
    GROUND_Y: 650,
    LAUNCHER_X: 205,
    LAUNCHER_Y: 465,
    BALL_RADIUS: 22,
    getAll() {
      return LEVELS;
    },
    getCount() {
      return LEVELS.length;
    },
    getById(id) {
      return LEVELS.find((lvl) => lvl.id === id) || LEVELS[0];
    }
  };
})(window);

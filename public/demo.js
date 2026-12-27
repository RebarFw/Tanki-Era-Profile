export const demo = {
  username: 'Perfect',
  playerRank: 27,
  xp: 1094820,
  kills: 62691,
  deaths: 48571,
  crystals: 2383772,
  gold: 3719,
  minutes: 21408,
  equipped: { Turrets: 'railgun', Hulls: 'hornet', Paints: 'zeus', Protections: 'falcon' },
  garage: {
    Turrets: [
      ['railgun', 'Railgun', 342880, 6404], ['thunder', 'Thunder', 241590, 4451],
      ['freeze', 'Freeze', 172320, 3188], ['firebird', 'Firebird', 109735, 2240],
      ['ricochet', 'Ricochet', 81300, 1756], ['twins', 'Twins', 60750, 1320],
      ['shaft', 'Shaft', 32700, 707], ['hammer', 'Hammer', 26600, 598],
      ['smoky', 'Smoky', 13145, 349], ['isida', 'Isida', 6770, 189],
      ['striker', 'Striker', 4010, 115], ['vulcan', 'Vulcan', 3020, 91],
    ],
    Hulls: [
      ['hornet', 'Hornet', 469250, 8794], ['viking', 'Viking', 294350, 5933],
      ['wasp', 'Wasp', 165320, 3072], ['hunter', 'Hunter', 90600, 2078],
      ['titan', 'Titan', 36500, 751], ['mammoth', 'Mammoth', 25000, 514],
      ['dictator', 'Dictator', 13800, 266],
    ],
    Protections: [
      ['falcon', 'Falcon', 298420, 5840, 'Railgun'], ['grizzly', 'Grizzly', 177490, 3635, 'Thunder'],
      ['lion', 'Lion', 148900, 3011, 'Ricochet'], ['wolf', 'Wolf', 67840, 1390, 'Hammer'],
      ['spider', 'Spider', 39940, 987, 'Mine'], ['badger', 'Badger', 19240, 450, 'Freeze'],
    ],
    Paints: [
      ['zeus', 'Zeus', 408700, 8132], ['carbon', 'Carbon', 235840, 4455],
      ['storm', 'Storm', 169200, 3260], ['marine', 'Marine', 108560, 2240],
      ['lava', 'Lava', 79820, 1432], ['irbis', 'Irbis', 41200, 882],
      ['sapphire', 'Sapphire', 33700, 654], ['gold_alloy', 'Gold Alloy', 11000, 210],
      ['dragon', 'Dragon', 6800, 143],
    ],
  },
  supplies: [
    ['health', 'Repair kit', 8241], ['armor', 'Double armor', 6518],
    ['double_damage', 'Double damage', 5792], ['n2o', 'Speed boost', 4365],
    ['mine', 'Mine', 3720], ['gold_box', 'Gold box', 112],
    ['drone_booster', 'Booster drone', 1201], ['drone_lifeguard', 'Lifeguard drone', 784],
  ],
}

for (const [category, rows] of Object.entries(demo.garage)) {
  demo.garage[category] = rows.map(([key, name, xp, minutes, protection]) => ({
    key, name, xp, minutes, equipped: demo.equipped[category] === key,
    image: protection ? `garage/items/protection_${key}-3` : `items/${key}`,
    level: category === 'Paints' ? 0 : 3, tier: category === 'Paints' ? '' : 'M3',
    protection: protection ? `50% vs ${protection}` : '',
  }))
}

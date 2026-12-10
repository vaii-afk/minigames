/* Stepwell levels. Each room is 10 squares wide and 3 floors tall.
   You start at the bottom and climb out the top.
   Key:  ' ' air   '-' floor   '#' stone   '@' start   '>' way out
         '^' spikes   '~' loose stone   '|' slicer   'h' water jar (heal)   'H' big jar (+1 max)
         'w' sword    'G' guard   'C' captain   'a'/'b' pressure plate that opens gate 'A'/'B' */
window.STEPWELL_LEVELS = [
  {
    name: 'The Lower Steps',
    guard: { hp: 2, skill: 0.18 },
    sky: ['#3b2550', '#c9774a'],
    map: [
      '#>------  ----     #',
      '#      ---h  ---   #',
      '#  ------G---      #',
      '#---------  ---    #',
      '#      ---  ----   #',
      '#@--w---------^^---#',
    ],
    hints: {
      '0,1': 'Arrows to run. Stand by a ledge and press Up to climb.',
      '1,1': 'Running, then Up, clears a gap. Fall too far and it hurts.',
      '0,0': 'A water jar. Walk over it.',
      '1,0': 'Climb out before the water reaches the top.',
    },
  },
  {
    name: 'The Galleries',
    guard: { hp: 3, skill: 0.38 },
    sky: ['#26304f', '#b8664a'],
    map: [
      '#                        --->#',
      '#    ----G-----  ---|----#####',
      '#  -----h----------~~------  #',
      '#    ------|-----  ---G----- #',
      '#---------------A---~~-----  #',
      '#@------|---a---^-----G------#',
    ],
    hints: {
      '0,1': 'Slicers snap shut on a beat. Watch, then go.',
      '1,1': 'Spikes spring up when you run at them. Hold Shift to tiptoe through.',
      '2,1': 'Loose stones drop a moment after you touch them. Keep moving.',
    },
  },
  {
    name: 'The Mouth',
    guard: { hp: 3, skill: 0.52 },
    captain: { hp: 5, skill: 0.72 },
    sky: ['#1c2440', '#e09a5a'],
    map: [
      '#   ---------->    #',
      '#  --------C----   #',
      '#   ---  ----H---  #',
      '#  -----|---G---   #',
      '#   ---~~-----A--  #',
      '#  ---G--a-----    #',
      '#   -----|-----h   #',
      '#  ---G------~~--- #',
      '#@----  ------^----#',
    ],
    hints: {
      '0,2': 'That gap at the bottom is the well itself. Don’t.',
      '0,0': 'The captain. He blocks more than he swings.',
    },
  },
];

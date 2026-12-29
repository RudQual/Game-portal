// What each kind of block looks like, for the 2D and the 3D view. [background, text]
const LOOKS = {
  'tile-2': ['#eee4da', '#4a4038'], 'tile-4': ['#ede0c8', '#4a4038'], 'tile-8': ['#f2b179', '#3b2410'], 'tile-16': ['#f59563', '#3b1a08'],
  'tile-32': ['#f67c5f', '#3a1008'], 'tile-64': ['#d9482b', '#ffffff'], 'tile-128': ['#edcf72', '#43360c'], 'tile-256': ['#e8c33f', '#3f3104'],
  'tile-512': ['#5fb48f', '#0b2b1e'], 'tile-1024': ['#2e7f9e', '#ffffff'], 'tile-2048': ['#5a3f9e', '#ffffff'],
  snake: ['#3f9d5f'], head: ['#1f6f3d'], dead: ['#8c2f2f'], food: ['#e5484d'],
  closed: ['#8fa6ba', '#7a1414'], mine: ['#5b6673', '#ffffff'], exploded: ['#e5484d', '#ffffff'],
  'count-0': ['#e7ecf0'], 'count-1': ['#e7ecf0', '#1c5fa8'], 'count-2': ['#e7ecf0', '#1e7340'], 'count-3': ['#e7ecf0', '#b3261e'], 'count-4': ['#e7ecf0', '#4b2a86'],
  'count-5': ['#e7ecf0', '#7a2e0e'], 'count-6': ['#e7ecf0', '#0f6a70'], 'count-7': ['#e7ecf0', '#1f2b38'], 'count-8': ['#e7ecf0', '#55636f'],
  'lamp-on': ['#ffd84d', '#7a1414'], 'lamp-off': ['#33475b', '#ffffff'],
  robot: ['#1a6a8e', '#ffffff'], star: ['#f5c518', '#5a4300'],
  wall: ['#33475b'], seen: ['#c8dccd'], path: ['#f5c518'], looked: ['#c3d5ea'], exit: ['#d9482b']
};

export const lookOf = (kind) => LOOKS[kind] || ['#8fa3b5', '#1f2b38'];

// Formgeneratoren des Sandtable Studio.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/shapes/generators.js
// Uebernommen: saemtliche Generatoren (L-System-Fueller, fraktale Linien,
// Flusskacheln, Kreispacker, Wischer) samt deterministischem Seed-Zufall.
//
// Angepasst fuer die Web-App:
//  - Die Classic-Script-Datei wurde zu einem ES-Modul mit Exporten.
//  - `shapeModels.*.normalizeState` ist durch lokale Normalisierer ersetzt,
//    damit dieses Modul nicht vom Formverzeichnis abhaengt (kein Zyklus).
//  - Der Zufall kommt jetzt aus `seedrandom` (wie in Sandify) statt aus der
//    eigenen ARC4-Kopie des Studios; die Muster sind dadurch bei gleichem
//    Seed mit Sandify identisch.
//  - Der Wischwinkel wird wie in Sandify auf [0, 180) normalisiert.
//  - Die Datei ist bewusst als 1:1-Port mit `@ts-nocheck` markiert: Die
//    Generatoren arbeiten mit dynamischen Formzustaenden; die Typen werden
//    an der Modulgrenze (`registry.ts`) und in den Tests geprueft.
//
// Die Rechenwege selbst sind unveraendert. Aenderungen hier wuerden die
// erzeugten Muster gegenueber dem Studio veraendern.

// @ts-nocheck

import seedrandom from 'seedrandom';
import { Graph, getEulerianTrail, makeGraphNode } from './graph';

  /**
   * Deterministischer Zufall aus einem Seed.
   *
   * Quelle: original-source/sandify/src/features/shapes/Voronoi.js,
   *         original-source/sandify/src/features/shapes/flow_tile/FlowTile.js,
   *         original-source/sandify/src/features/shapes/circle_packer/CirclePacker.js
   *         (dort ueberall `seedrandom`)
   * Uebernommen: die Bibliothek `seedrandom` (ARC4, Schluesselableitung,
   * 2^52-Normalisierung) 1:1.
   *
   * Angepasst: Das Studio hatte eine eigene, abweichende Kopie des
   * ARC4-Generators (andere Schluesselableitung, Zahlen-Seeds ohne `\0`).
   * Wir nutzen das Original, damit die gesetzten Muster bei gleichem Seed
   * mit den Sandify-Mustern uebereinstimmen.
   */
  export function makeSeededRandom(seed) {
    return seedrandom(seed);
  }
  export function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function circlePackerArc(radius, startAngle, endAngle, x = 0, y = 0) {
    const resolution = 2 * Math.PI / 128;
    let delta = (endAngle - startAngle + 2 * Math.PI) % (2 * Math.PI);
    if (delta > Math.PI) delta -= 2 * Math.PI;
    const direction = delta < 0 ? -1 : 1;
    const points = [];
    for (let step = 0; step < Math.abs(delta) / resolution; step++) {
      const angle = startAngle + direction * resolution * step;
      points.push({ x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) });
    }
    return points;
  }
  export const spaceFillerSubtypes = {
    'Gosper (flowsnake)': {
      axiom: 'A', draw: ['A', 'B'],
      rules: { A: 'A-B--B+A++AA+B-', B: '+A-BB--B-A++A+B' },
      angle: Math.PI / 3, maxIterations: 6, grow: config => config.iterations
    },
    Hilbert: {
      axiom: 'L', draw: 'F',
      rules: { L: '+RF-LFL-FR+', R: '-LF+RFR+FL-' },
      startingAngle: Math.PI, minIterations: 2
    },
    'Hilbert 2': {
      axiom: 'X', draw: 'F',
      rules: { X: 'XFYFX+F+YFXFY-F-XFYFX', Y: 'YFXFY-F-XFYFX+F+YFXFY' },
      startingAngle: Math.PI, maxIterations: 4
    },
    Sierpinski: {
      axiom: 'F--XF--F--XF', draw: ['F', 'G'],
      rules: { X: 'XF+G+XF--F--XF+G+X' },
      startingAngle: Math.PI / 4, angle: Math.PI / 4, maxIterations: 6
    },
    'Penrose Tile': {
      axiom: '[7]++[7]++[7]++[7]++[7]', draw: ['6', '7', '8', '9'],
      rules: {
        6: '8++9----7[-8----6]++', 7: '+8--9[---6--7]+',
        8: '-6++7[+++8++9]-', 9: '--8++++6[+9++++7]--7'
      },
      angle: Math.PI / 5, maxIterations: 5, shortestPath: 5,
      grow: config => 1 + Math.max(1, 3 / config.iterations)
    },
    'Sierpinski Square': {
      axiom: 'F+XF+F+XF', draw: 'F',
      rules: { X: 'XF-F+F-XF+F+XF-F+F-X' },
      startingAngle: Math.PI / 4, maxIterations: 6
    }
  };
  export const fractalLineSubtypes = {
    '32-segment': {
      axiom: 'F+F+F+F', draw: ['F'],
      rules: { F: '-F+F-F-F+F+FF-F+F+FF+F-F-FF+FF-FF+F+F-FF-F-F+FF-F-F+F+F-F+' },
      startingAngle: Math.PI, maxIterations: 2
    },
    'Anklet of Krishna': {
      axiom: '-X--X', draw: ['F'], rules: { X: 'XFX--XFX' },
      angle: Math.PI / 4, minIterations: 2, maxIterations: 6
    },
    'Cog Triangle': {
      axiom: 'W----W----W', draw: ['F'],
      rules: { W: '+++X--F--ZFX+', X: '---W++F++YFW-', Y: '+ZFX--F--Z+++', Z: '-YFW++F++Y---' },
      angle: Math.PI / 6, maxIterations: 8
    },
    'Fractal Tree': {
      axiom: 'F', draw: ['F'], rules: { F: 'F[+FF][-FF]F[-F][+F]F' },
      angle: Math.PI / 5, maxIterations: 5
    },
    'Fractal Tree 2': {
      axiom: 'F', draw: ['F'], rules: { F: 'F[-F][+F]' },
      angle: 10 * Math.PI / 72, maxIterations: 9
    },
    'Fractal Tree 3': {
      axiom: 'X', draw: ['F'], rules: { F: 'FF', X: 'F+[-F-XF-X][+FF][--XF[+X]][++F-X]' },
      angle: Math.PI / 8, maxIterations: 6
    },
    'Fractal Tree 4': {
      axiom: 'X', draw: ['F'],
      rules: { F: 'FX[FX[+XF]]', X: 'FF[+XZ++X-F[+ZX]][-X++F-X]', Z: '[+F-X-F][++ZX]' },
      angle: Math.PI / 8, maxIterations: 5
    },
    'Fractal Tree 5': {
      axiom: 'X', draw: ['F'], rules: { X: 'F[+X]F[-X]+X', F: 'FF' },
      angle: Math.PI / 9, maxIterations: 8
    },
    'Fractal Tree 6': {
      axiom: 'F', draw: ['F'], rules: { F: 'FF+[+F-F-F]-[-F+F+F]' },
      angle: Math.PI / 8, minIterations: 2, maxIterations: 5
    },
    'Gosper (flowsnake)': {
      axiom: 'A', draw: ['A', 'B'], rules: { A: 'A-B--B+A++AA+B-', B: '+A-BB--B-A++A+B' },
      angle: Math.PI / 3, maxIterations: 5
    },
    Ice: {
      axiom: 'F+F+F+F', draw: ['F'], rules: { F: 'FF+F++F+F' },
      startingAngle: Math.PI, maxIterations: 6
    },
    'Koch Cube 1': {
      axiom: 'F-F-F-F', draw: ['F'], rules: { F: 'FF-F-F-F-FF' },
      maxIterations: 4, shortestPath: 3
    },
    'Koch Cube 2': {
      axiom: 'F-F-F-F', draw: ['F'], rules: { F: 'FF-F+F-F-FF' },
      maxIterations: 4, shortestPath: 3
    },
    'Koch Curve': {
      axiom: 'F', draw: ['F'], rules: { F: 'F+F--F+F' },
      angle: 4 * Math.PI / 9, startingAngle: Math.PI, maxIterations: 7
    },
    'Koch Flower': {
      axiom: 'F-F-F-F', draw: ['F'], rules: { F: 'FF-F-F-F-F-F+F' },
      maxIterations: 4, shortestPath: 3
    },
    'Koch Island': {
      axiom: 'F+F+F+F', draw: ['F'], rules: { F: 'F+F-F-FF+F+F-F' },
      startingAngle: Math.PI, maxIterations: 4
    },
    'Koch Snowflake': {
      axiom: 'F--F--F--', draw: ['F'], rules: { F: 'F+F--F+F' },
      angle: Math.PI / 3, startingAngle: -Math.PI / 3, maxIterations: 5
    },
    'Lévy C Curve': {
      axiom: 'F', draw: ['F'], rules: { F: '+F--F+' },
      angle: Math.PI / 4, minIterations: 6, maxIterations: 14
    },
    "McWorter's Pentadendrite": {
      axiom: 'F-F-F-F-F', draw: ['F'], rules: { F: 'F-F-F++F+F-F' },
      angle: 2 * Math.PI / 5, maxIterations: 5
    },
    'Penrose Tile': {
      axiom: '[7]++[7]++[7]++[7]++[7]', draw: ['6', '7', '8', '9'],
      rules: {
        6: '8++9----7[-8----6]++', 7: '+8--9[---6--7]+',
        8: '-6++7[+++8++9]-', 9: '--8++++6[+9++++7]--7'
      },
      angle: Math.PI / 5, maxIterations: 5, shortestPath: 5
    },
    Plusses: {
      axiom: 'XYXYXYX+XYXYXYX+XYXYXYX+XYXYXYX', draw: ['F'],
      rules: { X: 'FX+FX+FXFY-FY-', Y: '+FX+FXFY-FY-FY' },
      maxIterations: 4
    },
    'Red Dragon': {
      axiom: 'FA', draw: ['F'], rules: { A: 'A+BF+', B: '-FA-B' },
      minIterations: 9, maxIterations: 15, startingAngle: Math.PI
    },
    'Sierpinski Triangle (arrowhead)': {
      axiom: 'X', draw: ['X', 'Y'], rules: { X: 'Y+X+Y', Y: 'X-Y-X' },
      angle: Math.PI / 3, startingAngle: iterations => iterations % 2 === 0 ? 0 : -Math.PI / 3,
      maxIterations: 8
    },
    Terdragon: {
      axiom: 'F', draw: ['F'], rules: { F: 'F+F-F' },
      angle: 2 * Math.PI / 3, minIterations: 3, maxIterations: 10
    }
  };
  function makeFlowNoise(seed) {
    const table = [
      151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,20,234,
      75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,
      27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,
      209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,
      147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,
      155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,
      191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,
      138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180
    ];
    const gradients = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[1,0],[-1,0],[0,1],[0,-1],[0,1],[0,-1]];
    const permutation = new Array(512), gradient = new Array(512);
    let value = Math.floor(seed);
    if (value > 0 && value < 1) value *= 65536;
    value = Math.floor(value);
    if (value < 256) value |= value << 8;
    for (let index = 0; index < 256; index++) {
      const current = table[index] ^ (index & 1 ? value & 255 : (value >> 8) & 255);
      permutation[index] = permutation[index + 256] = current;
      gradient[index] = gradient[index + 256] = gradients[current % 12];
    }
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => (1 - t) * a + t * b;
    const perlin2 = (x, y) => {
      let ix = Math.floor(x), iy = Math.floor(y);
      x -= ix; y -= iy; ix &= 255; iy &= 255;
      const dot = (grad, dx, dy) => grad[0] * dx + grad[1] * dy;
      const n00 = dot(gradient[ix + permutation[iy]], x, y);
      const n01 = dot(gradient[ix + permutation[iy + 1]], x, y - 1);
      const n10 = dot(gradient[ix + 1 + permutation[iy]], x - 1, y);
      const n11 = dot(gradient[ix + 1 + permutation[iy + 1]], x - 1, y - 1);
      return lerp(lerp(n00, n10, fade(x)), lerp(n01, n11, fade(x)), fade(y));
    };
    const simplex2 = (xin, yin) => {
      const f2 = 0.5 * (Math.sqrt(3) - 1), g2 = (3 - Math.sqrt(3)) / 6;
      const skew = (xin + yin) * f2;
      let i = Math.floor(xin + skew), j = Math.floor(yin + skew);
      const unskew = (i + j) * g2;
      const x0 = xin - i + unskew, y0 = yin - j + unskew;
      const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
      const x1 = x0 - i1 + g2, y1 = y0 - j1 + g2;
      const x2 = x0 - 1 + 2 * g2, y2 = y0 - 1 + 2 * g2;
      i &= 255; j &= 255;
      const dot = (grad, x, y) => grad[0] * x + grad[1] * y;
      const contribution = (x, y, grad) => {
        let t = 0.5 - x * x - y * y;
        if (t < 0) return 0;
        t *= t;
        return t * t * dot(grad, x, y);
      };
      return 70 * (
        contribution(x0,y0,gradient[i+permutation[j]]) +
        contribution(x1,y1,gradient[i+i1+permutation[j+j1]]) +
        contribution(x2,y2,gradient[i+1+permutation[j+1]])
      );
    };
    return { perlin2, simplex2 };
  }
  function flowTileArc(radius, startAngle, endAngle, x = 0, y = 0) {
    let resolution = 2 * Math.PI / 128;
    let delta = (endAngle - startAngle + 2 * Math.PI) % (2 * Math.PI);
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < 0) resolution *= -1;
    const points = [];
    for (let step = 0; step < delta / resolution; step++) {
      const angle = resolution * step + startAngle;
      points.push({ x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) });
    }
    return points;
  }
  function flowTileBounds(cx, cy) {
    return { left: cx - 1, right: cx + 1, top: cy - 1, bottom: cy + 1, cx, cy, size: 2 };
  }
  function flowTileMidpoints(bounds) {
    return {
      left: { x: bounds.left, y: bounds.cy }, right: { x: bounds.right, y: bounds.cy },
      top: { x: bounds.cx, y: bounds.top }, bottom: { x: bounds.cx, y: bounds.bottom }
    };
  }
  function flowTileBorderPaths(paths, bounds, mid) {
    const { left, right, top, bottom } = bounds;
    paths.push(
      [mid.top, { x: right, y: top }, mid.right],
      [mid.right, { x: right, y: bottom }, mid.bottom],
      [mid.bottom, { x: left, y: bottom }, mid.left],
      [mid.left, { x: left, y: top }, mid.top]
    );
  }
  function flowTilePushArc(paths, radius, startAngle, endAngle, cx, cy, start, end) {
    const arc = flowTileArc(radius, startAngle, endAngle, cx, cy);
    if (arc.length) arc[0] = { ...start };
    else arc.push({ ...start });
    arc.push({ ...end });
    paths.push(arc);
  }
  function flowTileRender(bounds, orientation, strokeWidth, showBorder, style) {
    const paths = [], { left, right, top, bottom, cx, cy, size } = bounds;
    const mid = flowTileMidpoints(bounds), baseRadius = size / 2;
    if (style === 'Arc' && strokeWidth === 0) {
      if (orientation === 0) {
        flowTilePushArc(paths, baseRadius, Math.PI/2, 0, left, top, mid.left, mid.top);
        flowTilePushArc(paths, baseRadius, -Math.PI/2, -Math.PI, right, bottom, mid.right, mid.bottom);
      } else {
        flowTilePushArc(paths, baseRadius, Math.PI, Math.PI/2, right, top, mid.top, mid.right);
        flowTilePushArc(paths, baseRadius, 0, -Math.PI/2, left, bottom, mid.bottom, mid.left);
      }
    } else if (style === 'Arc') {
      const half = strokeWidth / 2, inner = baseRadius - half, outer = baseRadius + half;
      if (orientation === 0) {
        flowTilePushArc(paths, inner, Math.PI/2, 0, left, top, {x:left,y:cy-half}, {x:cx-half,y:top});
        flowTilePushArc(paths, outer, Math.PI/2, 0, left, top, {x:left,y:cy+half}, {x:cx+half,y:top});
        flowTilePushArc(paths, inner, -Math.PI/2, -Math.PI, right, bottom, {x:right,y:cy+half}, {x:cx+half,y:bottom});
        flowTilePushArc(paths, outer, -Math.PI/2, -Math.PI, right, bottom, {x:right,y:cy-half}, {x:cx-half,y:bottom});
      } else {
        flowTilePushArc(paths, inner, Math.PI, Math.PI/2, right, top, {x:cx+half,y:top}, {x:right,y:cy-half});
        flowTilePushArc(paths, outer, Math.PI, Math.PI/2, right, top, {x:cx-half,y:top}, {x:right,y:cy+half});
        flowTilePushArc(paths, inner, 0, -Math.PI/2, left, bottom, {x:cx-half,y:bottom}, {x:left,y:cy+half});
        flowTilePushArc(paths, outer, 0, -Math.PI/2, left, bottom, {x:cx+half,y:bottom}, {x:left,y:cy-half});
      }
    } else if (strokeWidth > 0) {
      const half = strokeWidth / 2;
      if (orientation === 0) {
        paths.push([{x:left,y:cy+half},{x:cx-half,y:bottom}],[{x:left,y:cy-half},{x:cx+half,y:bottom}],
          [{x:cx-half,y:top},{x:right,y:cy+half}],[{x:cx+half,y:top},{x:right,y:cy-half}]);
      } else {
        paths.push([{x:cx+half,y:top},{x:left,y:cy+half}],[{x:cx-half,y:top},{x:left,y:cy-half}],
          [{x:right,y:cy+half},{x:cx+half,y:bottom}],[{x:right,y:cy-half},{x:cx-half,y:bottom}]);
      }
    } else if (orientation === 0) {
      paths.push([mid.left,mid.bottom],[mid.top,mid.right]);
    } else {
      paths.push([mid.top,mid.left],[mid.right,mid.bottom]);
    }
    if (showBorder) flowTileBorderPaths(paths, bounds, mid);
    return paths;
  }
  function flowTileOuterBorder(width, height) {
    const paths = [], left = -1, right = width * 2 - 1, top = -1, bottom = height * 2 - 1;
    for (let col = 0; col < width; col++) {
      paths.push([{x:col*2-1,y:top},{x:col*2,y:top}], [{x:col*2,y:top},{x:(col+1)*2-1,y:top}]);
    }
    for (let row = 0; row < height; row++) {
      paths.push([{x:right,y:row*2-1},{x:right,y:row*2}], [{x:right,y:row*2},{x:right,y:(row+1)*2-1}]);
    }
    for (let col = width; col > 0; col--) {
      paths.push([{x:col*2-1,y:bottom},{x:(col-1)*2,y:bottom}], [{x:(col-1)*2,y:bottom},{x:(col-1)*2-1,y:bottom}]);
    }
    for (let row = height; row > 0; row--) {
      paths.push([{x:left,y:row*2-1},{x:left,y:(row-1)*2}], [{x:left,y:(row-1)*2},{x:left,y:(row-1)*2-1}]);
    }
    return paths;
  }
  export function normalizeFlowTileState(shape) {
    return {
      tileWidth: clamp(Math.round(Number(shape.tileWidth) || 8), 1, Number(shape.tileStrokeWidth) > 0 ? 18 : 50),
      tileHeight: clamp(Math.round(Number(shape.tileHeight) || 8), 1, Number(shape.tileStrokeWidth) > 0 ? 18 : 50),
      tileStyle: shape.tileStyle === 'Diagonal' ? 'Diagonal' : 'Arc',
      tileNoise: ['Random', 'Perlin', 'Simplex'].includes(shape.tileNoise) ? shape.tileNoise : 'Random',
      tileNoiseScale: clamp(Number(shape.tileNoiseScale) || 0.2, 0.05, 1),
      tileStrokeWidth: clamp(Math.round(Number(shape.tileStrokeWidth) || 0), 0, 5),
      tileBorder: shape.tileBorder !== false,
      seed: clamp(Math.round(Number(shape.seed) || 1), 1, 1000)
    };
  }
  export function makeFlowTileVertices(shape) {
    const config = normalizeFlowTileState(shape);
    const width = config.tileWidth, height = config.tileHeight;
    const noise = makeFlowNoise(config.seed);
    const strokeScale = config.tileStyle === 'Arc' ? 0.125 : 0.15;
    const strokeWidth = config.tileStrokeWidth * strokeScale;
    const paths = [];
    // Reihenfolge wie in Sandify: zeilenweise von oben nach unten.
    for (let row = 0; row < height; row++) {
      for (let col = 0; col < width; col++) {
        let orientation;
        if (config.tileNoise === 'Random') {
          orientation = makeSeededRandom(`${config.seed}-${col}-${row}`)() < 0.5 ? 0 : 1;
        } else {
          const sample = config.tileNoise === 'Perlin'
            ? noise.perlin2(col * config.tileNoiseScale, row * config.tileNoiseScale)
            : noise.simplex2(col * config.tileNoiseScale, row * config.tileNoiseScale);
          orientation = sample > 0 ? 0 : 1;
        }
        const bounds = flowTileBounds(col * 2, row * 2);
        paths.push(...flowTileRender(bounds, orientation, strokeWidth, config.tileBorder, config.tileStyle));
      }
    }
    paths.push(...flowTileOuterBorder(width, height));
    return flowConnectPaths(paths, strokeWidth);
  }
  // ---------------------------------------------------------------------
  // Verwandelt mehrere Pfade in einen durchgehenden Werkzeugweg.
  //
  // Quelle: original-source/sandify/src/features/shapes/flow_tile/FlowTile.js
  //         (`connectPaths`, `buildPathGraph`, `buildRoutingGraph`,
  //          `addPerimeterRouting`, `preferBorderRouting`, `expandTrail`,
  //          `appendSegment`, `routeViaGraph`, `getBounds`, `edgeWeight`)
  // Uebernommen: die komplette Abbruchlogik 1:1 (nur `Victor` -> `{x, y}`
  // und der Graph aus `graph.ts` statt `common/Graph.js`).
  // ---------------------------------------------------------------------
  function flowVertexToNode(v) {
    return makeGraphNode(v.x, v.y, `${v.x},${v.y}`);
  }
  function flowEdgeWeight(v1, v2) {
    const isAxisAligned = v1.x === v2.x || v1.y === v2.y;
    return isAxisAligned ? 0.01 : 1;
  }
  function flowSplitEdgeKey(edgeKey) {
    const parts = edgeKey.split(',');
    return [parts.slice(0, 2).join(','), parts.slice(2).join(',')];
  }
  function flowStoreSegment(pathSegments, node1, node2, vertices) {
    const key = [node1.toString(), node2.toString()].sort().toString();
    pathSegments.set(key, {
      vertices,
      needsReverse: node1.toString() > node2.toString()
    });
  }
  function flowGetBounds(paths) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const path of paths) {
      for (const v of path) {
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
    }
    return { minX, maxX, minY, maxY };
  }
  function flowBuildPathGraph(paths, strokeWidth, pathSegments) {
    const graph = new Graph();
    for (const path of paths) {
      const isLongPath = path.length > 3;
      const splitAtMidpoint = isLongPath && strokeWidth === 0;
      if (splitAtMidpoint) {
        // Bogen in der Mitte teilen, damit die Eulersche Route durch die
        // Kachelmitte laufen kann.
        const midIdx = Math.floor(path.length / 2);
        const startNode = flowVertexToNode(path[0]);
        const midNode = flowVertexToNode(path[midIdx]);
        const endNode = flowVertexToNode(path[path.length - 1]);
        graph.addNode(startNode);
        graph.addNode(midNode);
        graph.addNode(endNode);
        graph.addEdge(startNode, midNode, flowEdgeWeight(path[0], path[midIdx]));
        graph.addEdge(midNode, endNode, flowEdgeWeight(path[midIdx], path[path.length - 1]));
        flowStoreSegment(pathSegments, startNode, midNode, path.slice(0, midIdx + 1));
        flowStoreSegment(pathSegments, midNode, endNode, path.slice(midIdx));
      } else if (isLongPath) {
        // Langer Pfad mit Strichbreite: nur Endpunkte als Knoten (verhindert
        // Kreuzungen des inneren und aeusseren Bandes).
        const startNode = flowVertexToNode(path[0]);
        const endNode = flowVertexToNode(path[path.length - 1]);
        graph.addNode(startNode);
        graph.addNode(endNode);
        graph.addEdge(startNode, endNode, flowEdgeWeight(path[0], path[path.length - 1]));
        flowStoreSegment(pathSegments, startNode, endNode, path);
      } else {
        // Kurze Pfade (Kachelraender): jeden Punkt als Knoten aufnehmen.
        for (const v of path) graph.addNode(flowVertexToNode(v));
        for (let i = 0; i < path.length - 1; i++) {
          const node1 = flowVertexToNode(path[i]);
          const node2 = flowVertexToNode(path[i + 1]);
          graph.addEdge(node1, node2, flowEdgeWeight(path[i], path[i + 1]));
          const segKey = [node1.toString(), node2.toString()].sort().toString();
          if (!pathSegments.has(segKey)) {
            pathSegments.set(segKey, {
              vertices: [path[i], path[i + 1]],
              needsReverse: node1.toString() > node2.toString()
            });
          }
        }
      }
    }
    return graph;
  }
  function flowBuildRoutingGraph(graph, pathSegments) {
    const routingGraph = new Graph();
    for (const edgeKey of pathSegments.keys()) {
      const [key1, key2] = flowSplitEdgeKey(edgeKey);
      const node1 = graph.nodeMap[key1];
      const node2 = graph.nodeMap[key2];
      if (node1 && node2) {
        routingGraph.addNode(node1);
        routingGraph.addNode(node2);
        routingGraph.addEdge(node1, node2, flowEdgeWeight(node1, node2));
      }
    }
    return routingGraph;
  }
  function flowAddPerimeterRouting(routingGraph, pathSegments, bounds) {
    const { minX, maxX, minY, maxY } = bounds;
    // Kachelmitten liegen auf geraden Zahlen, Kachelecken auf ungeraden.
    // Versetzte Strichpunkte werden auf die naechste Ecke gerundet.
    const snapToOddInt = v => {
      const lower = Math.floor(v);
      const lowerOdd = lower % 2 === 0 ? lower - 1 : lower;
      const upperOdd = lowerOdd + 2;
      return Math.abs(v - lowerOdd) <= Math.abs(v - upperOdd) ? lowerOdd : upperOdd;
    };
    for (const nodeKey of routingGraph.nodeKeys) {
      const node = routingGraph.nodeMap[nodeKey];
      const xIsInt = Number.isInteger(node.x);
      const yIsInt = Number.isInteger(node.y);
      let nearestKey = null;
      if (node.x === minX && !yIsInt) nearestKey = `${minX},${snapToOddInt(node.y)}`;
      else if (node.x === maxX && !yIsInt) nearestKey = `${maxX},${snapToOddInt(node.y)}`;
      else if (node.y === minY && !xIsInt) nearestKey = `${snapToOddInt(node.x)},${minY}`;
      else if (node.y === maxY && !xIsInt) nearestKey = `${snapToOddInt(node.x)},${maxY}`;
      if (nearestKey) {
        const nearestNode = routingGraph.nodeMap[nearestKey];
        if (nearestNode) {
          routingGraph.addEdge(node, nearestNode, 0.01);
          const segKey = [nodeKey, nearestKey].sort().toString();
          if (!pathSegments.has(segKey)) {
            pathSegments.set(segKey, {
              vertices: [node, nearestNode],
              needsReverse: nodeKey > nearestKey
            });
          }
        }
      }
    }
    // Getrennte Teilstuecke verbinden und die neuen Kanten merken.
    const edgesBefore = new Set(routingGraph.edgeKeys);
    routingGraph.connectComponents();
    for (const edgeKey of routingGraph.edgeKeys) {
      if (!edgesBefore.has(edgeKey) && !pathSegments.has(edgeKey)) {
        const [key1, key2] = flowSplitEdgeKey(edgeKey);
        const node1 = routingGraph.nodeMap[key1];
        const node2 = routingGraph.nodeMap[key2];
        if (node1 && node2) {
          pathSegments.set(edgeKey, {
            vertices: [node1, node2],
            needsReverse: key1 > key2
          });
        }
      }
    }
  }
  function flowPreferBorderRouting(routingGraph, bounds) {
    const { minX, maxX, minY, maxY } = bounds;
    const isOnBorder = node =>
      node.x === minX || node.x === maxX || node.y === minY || node.y === maxY;
    for (const nodeKey of Object.keys(routingGraph.adjacencyList)) {
      for (const neighbor of routingGraph.adjacencyList[nodeKey]) {
        const node1 = routingGraph.nodeMap[nodeKey];
        const node2 = routingGraph.nodeMap[neighbor.node.toString()];
        if (node1 && node2) {
          neighbor.weight = isOnBorder(node1) && isOnBorder(node2) ? 0.01 : 1.0;
        }
      }
    }
  }
  function flowAppendSegment(segment, fromKey, toKey, result) {
    const goingForward = fromKey <= toKey;
    const shouldReverse = goingForward ? segment.needsReverse : !segment.needsReverse;
    const vertices = shouldReverse ? [...segment.vertices].reverse() : segment.vertices;
    // Der erste Punkt ist der Endpunkt des vorherigen Abschnitts und wird
    // nicht doppelt ausgegeben.
    const startIdx = result.length === 0 ? 0 : 1;
    for (let j = startIdx; j < vertices.length; j++) {
      result.push({ x: vertices[j].x, y: vertices[j].y });
    }
  }
  function flowRouteViaGraph(fromKey, toKey, pathSegments, routingGraph, graph, result) {
    const fromNode = routingGraph.nodeMap[fromKey];
    const toNode = routingGraph.nodeMap[toKey];
    if (fromNode && toNode && routingGraph.nodeKeys.has(fromKey) && routingGraph.nodeKeys.has(toKey)) {
      const pathNodes = routingGraph.dijkstraShortestPath(fromKey, toKey);
      if (pathNodes && pathNodes.length > 1) {
        for (let p = 0; p < pathNodes.length - 1; p++) {
          const pFromKey = pathNodes[p].toString();
          const pToKey = pathNodes[p + 1].toString();
          const pEdgeKey = [pFromKey, pToKey].sort().toString();
          const pSegment = pathSegments.get(pEdgeKey);
          if (pSegment) {
            flowAppendSegment(pSegment, pFromKey, pToKey, result);
          } else {
            if (result.length === 0) {
              const pFrom = routingGraph.nodeMap[pFromKey];
              if (pFrom) result.push({ x: pFrom.x, y: pFrom.y });
            }
            const pTo = routingGraph.nodeMap[pToKey];
            if (pTo) result.push({ x: pTo.x, y: pTo.y });
          }
        }
        return;
      }
    }
    // Notfall: direkte Verbindung.
    if (result.length === 0) {
      const fallbackFrom = graph.nodeMap[fromKey];
      if (fallbackFrom) result.push({ x: fallbackFrom.x, y: fallbackFrom.y });
    }
    const fallbackTo = graph.nodeMap[toKey];
    if (fallbackTo) result.push({ x: fallbackTo.x, y: fallbackTo.y });
  }
  function flowExpandTrail(trail, pathSegments, routingGraph, graph) {
    const result = [];
    for (let i = 0; i < trail.length - 1; i++) {
      const fromKey = trail[i];
      const toKey = trail[i + 1];
      const edgeKey = [fromKey, toKey].sort().toString();
      const segment = pathSegments.get(edgeKey);
      if (segment) flowAppendSegment(segment, fromKey, toKey, result);
      else flowRouteViaGraph(fromKey, toKey, pathSegments, routingGraph, graph, result);
    }
    return result;
  }
  function flowConnectPaths(paths, strokeWidth = 0) {
    if (paths.length === 0) return [];
    if (paths.length === 1) return paths[0];
    const bounds = flowGetBounds(paths);
    const pathSegments = new Map();
    const graph = flowBuildPathGraph(paths, strokeWidth, pathSegments);
    const routingGraph = flowBuildRoutingGraph(graph, pathSegments);
    flowAddPerimeterRouting(routingGraph, pathSegments, bounds);
    flowPreferBorderRouting(routingGraph, bounds);
    graph.connectComponents();
    const trail = getEulerianTrail(graph);
    return flowExpandTrail(trail, pathSegments, routingGraph, graph);
  }
  export function makeSpaceFillerVertices(shape, maxRadius) {
    const subtype = spaceFillerSubtypes[shape.fillerSubtype];
    const iterations = shape.iterations || 1;
    let instructions = subtype.axiom;
    for (let iteration = 0; iteration < iterations; iteration++) {
      let next = '';
      for (const symbol of instructions) next += subtype.rules[symbol] === undefined ? symbol : subtype.rules[symbol];
      instructions = next;
    }

    const round = value => Math.round(value * 100) / 100;
    let vertex = { x: 0, y: 0 };
    const vertices = [vertex];
    let angle = -Math.PI / 2;
    if (subtype.startingAngle !== undefined) angle = subtype.startingAngle;
    const returnPaths = [];
    const draws = typeof subtype.draw === 'string' ? subtype.draw : subtype.draw.join('');
    const skipBranch = start => {
      let depth = 1, index = start + 1;
      while (index < instructions.length && depth > 0) {
        if (instructions[index] === '[') depth++;
        else if (instructions[index] === ']') depth--;
        index++;
      }
      return index - 1;
    };
    for (let index = 0; index < instructions.length; index++) {
      const symbol = instructions[index];
      if (symbol === '+') {
        angle += subtype.angle === undefined ? Math.PI / 2 : subtype.angle;
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('-');
      } else if (symbol === '-') {
        angle -= subtype.angle === undefined ? Math.PI / 2 : subtype.angle;
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('+');
      } else if (draws.includes(symbol)) {
        vertex = {
          x: round(vertex.x - 5 * Math.cos(angle)),
          y: round(vertex.y - 5 * Math.sin(angle))
        };
        vertices.push(vertex);
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('B');
      } else if (symbol === '[') {
        returnPaths.push([]);
      } else if (symbol === ']') {
        const returnPath = returnPaths.pop();
        if (!returnPath) continue;
        returnPath.reverse();
        for (const reverse of returnPath) {
          if (reverse === '+') angle += subtype.angle === undefined ? Math.PI / 2 : subtype.angle;
          else if (reverse === '-') angle -= subtype.angle === undefined ? Math.PI / 2 : subtype.angle;
          else if (reverse === 'B') {
            vertex = {
              x: round(vertex.x - 5 * Math.cos(angle + Math.PI)),
              y: round(vertex.y - 5 * Math.sin(angle + Math.PI))
            };
            vertices.push(vertex);
          }
        }
      }
    }

    let curve = vertices;
    if (subtype.shortestPath >= iterations) {
      const key = point => `${point.x},${point.y}`;
      const adjacency = new Map();
      const edges = new Set();
      for (const point of vertices) if (!adjacency.has(key(point))) adjacency.set(key(point), []);
      for (let index = 0; index < vertices.length - 1; index++) {
        const a = key(vertices[index]), b = key(vertices[index + 1]);
        const edge = [a, b].sort().join('|');
        if (!edges.has(edge)) {
          edges.add(edge);
          adjacency.get(a).push(b);
          adjacency.get(b).push(a);
        }
      }
      const visited = new Set(), path = [];
      const shortestPath = (start, end) => {
        const queue = [start], previous = new Map([[start, null]]);
        for (let cursor = 0; cursor < queue.length; cursor++) {
          const current = queue[cursor];
          if (current === end) break;
          for (const neighbor of adjacency.get(current) || []) {
            if (!previous.has(neighbor)) {
              previous.set(neighbor, current);
              queue.push(neighbor);
            }
          }
        }
        const result = [];
        // `previous.has` als Abbruchbedingung: ist der Endknoten nicht
        // erreichbar, endet die Suche hier, statt in eine Endlosschleife
        // zu laufen.
        for (let current = end; current !== null && previous.has(current); current = previous.get(current)) {
          result.unshift(current);
        }
        return result;
      };
      for (let index = 0; index < vertices.length - 1; index++) {
        const a = key(vertices[index]), b = key(vertices[index + 1]);
        const edge = [a, b].sort().join('|');
        if (visited.has(edge)) {
          let found = -1;
          for (let next = index + 1; next < vertices.length - 1; next++) {
            if (!visited.has([key(vertices[next]), key(vertices[next + 1])].sort().join('|'))) {
              found = next + 1;
              break;
            }
          }
          if (found >= 0) {
            path.push(...shortestPath(a, key(vertices[found])).slice(1).map(node => {
              const [x, y] = node.split(',').map(Number);
              return { x, y };
            }));
            index = found - 1;
          }
        } else {
          path.push(vertices[index + 1]);
          visited.add(edge);
        }
      }
      curve = path;
    }

    if (curve.length < 2) return curve;
    const xs = curve.map(point => point.x), ys = curve.map(point => point.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const oldSize = Math.max(maxX - minX, maxY - minY);
    if (!oldSize) return curve;
    const size = maxRadius * 2 * (subtype.grow ? subtype.grow({ iterations }) : 1);
    const scale = size / oldSize;
    const deltaX = minX * scale / 2, deltaY = minY * scale / 2;
    const scaled = curve.map(point => ({ x: point.x * scale - deltaX, y: point.y * scale - deltaY }));
    const centerX = (Math.min(...scaled.map(point => point.x)) + Math.max(...scaled.map(point => point.x))) / 2;
    const centerY = (Math.min(...scaled.map(point => point.y)) + Math.max(...scaled.map(point => point.y))) / 2;
    return scaled.map(point => ({ x: point.x - centerX, y: point.y - centerY }));
  }
  export function normalizeFractalLineState(shape) {
    const subtype = fractalLineSubtypes[shape.subtype] ? shape.subtype : "McWorter's Pentadendrite";
    const config = fractalLineSubtypes[subtype];
    return {
      subtype,
      iterations: clamp(Math.round(Number(shape.iterations) || config.minIterations || 3),
        config.minIterations || 1, config.maxIterations || 7),
      angleOffset: clamp(Number(shape.angleOffset) || 0, -15, 15),
      branchProbability: clamp(Number(shape.branchProbability ?? 100), 0, 100),
      seed: clamp(Math.round(Number(shape.seed) || 1), 1, 999)
    };
  }
  export function makeFractalLineWriterVertices(shape) {
    const config = normalizeFractalLineState(shape);
    const subtype = fractalLineSubtypes[config.subtype];
    let instructions = subtype.axiom;
    for (let iteration = 0; iteration < config.iterations; iteration++) {
      let next = '';
      for (const symbol of instructions) next += subtype.rules[symbol] === undefined ? symbol : subtype.rules[symbol];
      instructions = next;
    }
    const angleStep = (subtype.angle === undefined ? Math.PI / 2 : subtype.angle) + config.angleOffset * Math.PI / 180;
    const round = value => Math.round(value * 100) / 100;
    let angle = typeof subtype.startingAngle === 'function'
      ? subtype.startingAngle(config.iterations)
      : subtype.startingAngle === undefined ? -Math.PI / 2 : subtype.startingAngle;
    let x = 0, y = 0;
    const vertices = [{ x, y }];
    const returnPaths = [];
    const random = makeSeededRandom(config.seed);
    const draws = subtype.draw.join('');
    for (let index = 0; index < instructions.length; index++) {
      const symbol = instructions[index];
      if (symbol === '+') {
        angle += angleStep;
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('-');
      } else if (symbol === '-') {
        angle -= angleStep;
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('+');
      } else if (draws.includes(symbol)) {
        x = round(x - 5 * Math.cos(angle));
        y = round(y - 5 * Math.sin(angle));
        vertices.push({ x, y });
        if (returnPaths.length) returnPaths[returnPaths.length - 1].push('B');
      } else if (symbol === '[') {
        if (config.branchProbability < 100 && random() > config.branchProbability / 100) {
          let depth = 1;
          while (++index < instructions.length && depth > 0) {
            if (instructions[index] === '[') depth++;
            else if (instructions[index] === ']') depth--;
          }
        } else returnPaths.push([]);
      } else if (symbol === ']') {
        const returnPath = returnPaths.pop();
        if (!returnPath) continue;
        returnPath.reverse();
        returnPath.forEach(reverse => {
          if (reverse === '+') angle += angleStep;
          else if (reverse === '-') angle -= angleStep;
          else if (reverse === 'B') {
            x = round(x - 5 * Math.cos(angle + Math.PI));
            y = round(y - 5 * Math.sin(angle + Math.PI));
            vertices.push({ x, y });
          }
        });
      }
    }
    return subtype.shortestPath >= config.iterations
      ? optimizeFractalLinePath(vertices)
      : vertices;
  }
  export function hasFractalBranches(subtypeName) {
    const subtype = fractalLineSubtypes[subtypeName];
    return !!subtype && `${subtype.axiom}${Object.values(subtype.rules).join('')}`.includes('[');
  }
  function optimizeFractalLinePath(vertices) {
    const pointKey = point => `${point.x},${point.y}`;
    const adjacency = new Map(), edges = new Set();
    vertices.forEach(point => {
      const key = pointKey(point);
      if (!adjacency.has(key)) adjacency.set(key, []);
    });
    for (let index = 0; index < vertices.length - 1; index++) {
      const a = pointKey(vertices[index]), b = pointKey(vertices[index + 1]);
      const edge = [a, b].sort().join('|');
      if (!edges.has(edge)) {
        edges.add(edge);
        adjacency.get(a).push(b);
        adjacency.get(b).push(a);
      }
    }
    const visited = new Set(), path = [];
    const shortestPath = (start, end) => {
      const queue = [start], previous = new Map([[start, null]]);
      for (let cursor = 0; cursor < queue.length; cursor++) {
        const current = queue[cursor];
        if (current === end) break;
        for (const neighbor of adjacency.get(current) || []) {
          if (!previous.has(neighbor)) {
            previous.set(neighbor, current);
            queue.push(neighbor);
          }
        }
      }
      const result = [];
      for (let current = end; current !== null && previous.has(current); current = previous.get(current)) result.unshift(current);
      return result;
    };
    for (let index = 0; index < vertices.length - 1; index++) {
      const a = pointKey(vertices[index]), b = pointKey(vertices[index + 1]);
      const edge = [a, b].sort().join('|');
      if (visited.has(edge)) {
        let nextIndex = index + 1;
        while (nextIndex < vertices.length - 1 &&
          visited.has([pointKey(vertices[nextIndex]), pointKey(vertices[nextIndex + 1])].sort().join('|'))) nextIndex++;
        if (nextIndex < vertices.length - 1) {
          path.push(...shortestPath(a, pointKey(vertices[nextIndex + 1])).slice(1).map(key => {
            const [x, y] = key.split(',').map(Number);
            return { x, y };
          }));
          index = nextIndex;
        }
      } else {
        path.push(vertices[index + 1]);
        visited.add(edge);
      }
    }
    return path;
  }
  export function makeCirclePackerVertices(shape, maxRadius) {
    const random = makeSeededRandom(shape.seed);
    const graph = new Map();
    const circles = [];
    const points = [];
    const boundary = { x: 0, y: 0, r: maxRadius };
    const createCircle = (x, y, radius) => ({
      id: circles.length, x, y, r: radius, growing: true, perimeter: false,
      drawn: false, connected: false, walked: false
    });
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const outOfBounds = (circle, radius = (shape.inBounds ? circle.r : 0)) =>
      maxRadius <= distance(circle, boundary) + radius;
    const addCircle = circle => {
      circles.push(circle);
      graph.set(circle, []);
    };
    const addEdge = (a, b) => {
      if (!graph.get(a).includes(b)) {
        graph.get(a).push(b);
        graph.get(b).push(a);
      }
    };
    const newCircle = () => {
      const theta = random() * 2 * Math.PI;
      const radialDistance = random() * maxRadius;
      const circle = createCircle(radialDistance * Math.cos(theta), radialDistance * Math.sin(theta), shape.startingRadius);
      if (outOfBounds(circle)) return null;
      for (const other of circles) {
        if (distance(circle, other) < circle.r + other.r) return null;
      }
      return circle;
    };
    const grow = () => {
      if (circles.length <= 1) return;
      while (circles.some(circle => circle.growing)) {
        for (const circle of circles) {
          if (!circle.growing) continue;
          if (outOfBounds(circle)) {
            circle.growing = false;
          } else {
            for (const other of circles) {
              if (circle !== other && distance(circle, other) < circle.r + other.r) {
                circle.growing = false;
                addEdge(circle, other);
              }
            }
          }
          if (circle.growing) {
            circle.r++;
            circle.perimeter = outOfBounds(circle, circle.r);
          }
        }
      }
    };
    const attempts = Math.max(1, shape.attempts);
    const roundCount = Math.floor(100 * (100 / attempts));
    for (let round = 0; round < roundCount; round++) {
      for (let index = 0; index < attempts + 5; index++) {
        const circle = newCircle();
        if (circle) addCircle(circle);
      }
      grow();
    }
    const perimeterCircles = circles.filter(circle => circle.perimeter);
    const markConnected = circle => {
      circle.connected = true;
      for (const neighbor of graph.get(circle)) if (!neighbor.connected) markConnected(neighbor);
    };
    perimeterCircles.forEach(markConnected);
    let orphans = circles.filter(circle => !circle.connected);
    let connected = circles.filter(circle => circle.connected);
    while (orphans.length) {
      const orphan = orphans.reduce((farthest, circle) =>
        distance(circle, boundary) > distance(farthest, boundary) ? circle : farthest, orphans[0]);
      const connector = connected.reduce((closest, circle) =>
        distance(circle, orphan) < distance(closest, orphan) ? circle : closest, connected[0]);
      addEdge(orphan, connector);
      markConnected(orphan);
      orphans = circles.filter(circle => !circle.connected);
      connected = circles.filter(circle => circle.connected);
    }
    const intersections = (circle, other) => {
      const dx = other.x - circle.x, dy = other.y - circle.y;
      const centerDistance = Math.hypot(dx, dy);
      if (!centerDistance) return [];
      const along = (circle.r * circle.r - other.r * other.r + centerDistance * centerDistance) / (2 * centerDistance);
      const heightSquared = circle.r * circle.r - along * along;
      if (heightSquared < -1e-8) return [];
      const height = Math.sqrt(Math.max(0, heightSquared));
      const baseX = circle.x + along * dx / centerDistance;
      const baseY = circle.y + along * dy / centerDistance;
      const offsetX = -dy * height / centerDistance;
      const offsetY = dx * height / centerDistance;
      return [
        { x: baseX - offsetX, y: baseY - offsetY },
        { x: baseX + offsetX, y: baseY + offsetY }
      ];
    };
    const boundaryIntersection = circle => intersections(circle, boundary)[0] || { x: circle.x, y: circle.y };
    const circleIntersectionsWithCenterLine = (circle, from, to) => {
      const dx = to.x - from.x, dy = to.y - from.y;
      const lineLength = Math.hypot(dx, dy);
      if (!lineLength) return [];
      const projection = ((circle.x - from.x) * dx + (circle.y - from.y) * dy) / lineLength;
      const perpendicularSquared = (circle.x - from.x) ** 2 + (circle.y - from.y) ** 2 - projection ** 2;
      const offset = Math.sqrt(Math.max(0, circle.r ** 2 - perpendicularSquared));
      return [
        { x: from.x + dx / lineLength * (projection + offset), y: from.y + dy / lineLength * (projection + offset) },
        { x: from.x + dx / lineLength * (projection - offset), y: from.y + dy / lineLength * (projection - offset) }
      ];
    };
    const closest = (items, point) => items.reduce((best, item) =>
      distance(item, point) < distance(best, point) ? item : best, items[0]);
    const drawCircle = (circle, angle) => {
      if (!circle.drawn) {
        for (let step = 0; step <= 128; step++) {
          const theta = 2 * Math.PI / 128 * step + angle;
          points.push({ x: circle.x + Math.cos(theta) * circle.r, y: circle.y + Math.sin(theta) * circle.r });
        }
        circle.drawn = true;
      }
    };
    const drawConnectingArc = (from, to, startAngle) => {
      const point1 = closest(circleIntersectionsWithCenterLine(from, from, to), to);
      const point2 = closest(circleIntersectionsWithCenterLine(to, from, to), from);
      const endAngle = Math.atan2(point1.y - from.y, point1.x - from.x);
      for (const point of circlePackerArc(from.r, startAngle, endAngle, from.x, from.y)) points.push(point);
      return Math.atan2(point2.y - to.y, point2.x - to.x);
    };
    const walkBack = stack => {
      const circle = stack.shift();
      if (!stack.length) return undefined;
      const parent = stack[0];
      const first = closest(circleIntersectionsWithCenterLine(circle, circle, parent), circle);
      const angle1 = Math.atan2(first.y - parent.y, first.x - parent.x);
      if (stack.length > 1) {
        const grandparent = stack[1];
        const second = closest(circleIntersectionsWithCenterLine(parent, parent, grandparent), grandparent);
        const angle2 = Math.atan2(second.y - parent.y, second.x - parent.x);
        points.push(...circlePackerArc(parent.r, angle1, angle2, parent.x, parent.y));
        return angle2;
      }
      return angle1;
    };
    const walk = (circle, startAngle, stack) => {
      let angle = startAngle;
      circle.walked = true;
      stack.unshift(circle);
      for (const neighbor of graph.get(circle)) {
        if (!neighbor.walked) {
          const nextAngle = drawConnectingArc(circle, neighbor, angle);
          angle = walk(neighbor, nextAngle, stack);
        }
      }
      points.push(...circlePackerArc(circle.r, angle, angle, circle.x, circle.y));
      for (let step = 0; step <= 128; step++) {
        const theta = angle + 2 * Math.PI / 128 * step;
        points.push({ x: circle.x + Math.cos(theta) * circle.r, y: circle.y + Math.sin(theta) * circle.r });
      }
      return walkBack(stack) || angle;
    };
    let current = perimeterCircles[0];
    if (!current) return [];
    let previous = current;
    let intersection = boundaryIntersection(current);
    let angle = Math.atan2(intersection.y - current.y, intersection.x - current.x);
    const stack = [];
    while (current) {
      drawCircle(current, angle);
      angle = walk(current, angle, stack);
      previous = current;
      current = perimeterCircles.find(circle => !circle.walked);
      if (current) {
        const start = boundaryIntersection(previous), end = boundaryIntersection(current);
        const startAngle = Math.atan2(start.y - previous.y, start.x - previous.x);
        points.push(...circlePackerArc(previous.r, angle, startAngle, previous.x, previous.y));
        const startPerimeterAngle = Math.atan2(start.y, start.x), endPerimeterAngle = Math.atan2(end.y, end.x);
        points.push(...circlePackerArc(maxRadius, startPerimeterAngle, endPerimeterAngle));
        points.push(end);
        angle = Math.atan2(end.y - current.y, end.x - current.x);
      }
    }
    intersection = boundaryIntersection(previous);
    const finalAngle = Math.atan2(intersection.y - previous.y, intersection.x - previous.x);
    points.push(...circlePackerArc(previous.r, angle, finalAngle, previous.x, previous.y));
    return points;
  }
  export function makeWiperVertices(shape, maxRadius) {
    if (shape.wiperType === 'Spiral') {
      const points = [];
      let radius = 0.1, angle = 0;
      const radiusPerAngle = shape.wiperSize / (2 * Math.PI);
      for (let count = 0; radius <= maxRadius && count < 1e9; count++) {
        points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
        const deltaAngle = Math.min(1 / radius * 2 * Math.PI, 0.1);
        angle += deltaAngle;
        radius += deltaAngle * radiusPerAngle;
      }
      return points;
    }

    const outOfBounds = point => Math.abs(point.x) > maxRadius || Math.abs(point.y) > maxRadius;
    const boundPoint = (good, bad) => {
      let fixed = { ...bad };
      if (bad.x < -maxRadius || bad.x > maxRadius) {
        fixed.x = bad.x < -maxRadius ? -maxRadius : maxRadius;
        const distance = (fixed.x - good.x) / (good.x - bad.x);
        fixed.y = good.y + distance * (good.y - bad.y);
        if (fixed.y < -maxRadius || fixed.y > maxRadius) return boundPoint(good, fixed);
        return fixed;
      }
      if (bad.y < -maxRadius || bad.y > maxRadius) {
        fixed.y = bad.y < -maxRadius ? -maxRadius : maxRadius;
        const distance = (fixed.y - good.y) / (good.y - bad.y);
        fixed.x = good.x + distance * (good.x - bad.x);
      }
      return fixed;
    };
    const nearEnough = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;
    // Der Winkel wird wie in Sandify auf [0, 180) normalisiert: JavaScript
    // liefert bei `%` negative Reste, die sonst den Wischwinkel spiegeln
    // wuerden.
    let angleDeg = (180 - (shape.wiperAngleDeg % 360)) % 180;
    if (angleDeg < 0) angleDeg += 180;
    let angle = angleDeg * Math.PI / 180;
    let cosine = Math.cos(angle), sine = Math.sin(angle);
    if (Math.abs(cosine) < 1e-10) cosine = 1e-10;
    if (Math.abs(sine) < 1e-10) sine = 1e-10;
    let deltaW = { x: shape.wiperSize / cosine, y: 0 };
    let deltaH = { x: 0, y: -shape.wiperSize / sine };
    if (angle > Math.PI / 4 && angle < 0.75 * Math.PI) [deltaW, deltaH] = [deltaH, deltaW];
    let start = { x: -maxRadius, y: maxRadius };
    if (angle > Math.PI / 2) {
      start = { x: -maxRadius, y: -maxRadius };
      deltaW = { x: -deltaW.x, y: -deltaW.y };
      deltaH = { x: -deltaH.x, y: -deltaH.y };
    }
    const originalW = deltaW, originalH = deltaH;
    const end = { x: -start.x, y: -start.y };
    const points = [start];
    let nextW = start, nextH = start;
    const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
    for (let iteration = 0; iteration < 1000; iteration++) {
      nextW = add(nextW, deltaW);
      if (outOfBounds(nextW)) {
        const corner = boundPoint({ x: nextW.x - deltaW.x, y: nextW.y - deltaW.y }, nextW);
        points.push(corner);
        if (nearEnough(end, corner)) break;
        nextW = boundPoint(nextH, nextW);
        deltaW = originalH;
      }
      points.push(nextW);
      if (nearEnough(end, nextW)) break;
      nextH = add(nextH, deltaH);
      if (outOfBounds(nextH)) {
        nextH = boundPoint(nextW, nextH);
        deltaH = originalW;
      }
      points.push(nextH);
      if (nearEnough(end, nextH)) break;
      nextH = add(nextH, deltaH);
      points.push(nextH);
      if (nearEnough(end, nextH)) break;
      if (outOfBounds(nextH)) {
        const corner = boundPoint({ x: nextH.x - deltaH.x, y: nextH.y - deltaH.y }, nextH);
        points.push(corner);
        if (nearEnough(end, corner)) break;
        nextH = boundPoint(nextW, nextH);
        deltaH = originalW;
      }
      points.push(nextH);
      if (nearEnough(end, nextH)) break;
      nextW = add(nextW, deltaW);
      points.push(nextW);
      if (nearEnough(end, nextW)) break;
      if (outOfBounds(nextW)) {
        nextW = boundPoint(nextH, nextW);
        deltaW = originalH;
      }
    }
    return points;
  }

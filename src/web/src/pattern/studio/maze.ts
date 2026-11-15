// Labyrinth-Generator des Sandtable Studio.
//
// Quelle: original-source/myversion_generation/sandtable-studio/src/shapes/maze.js
//         (Port des Studios; dessen Algorithmen und Gitter stammen wiederum
//          aus Sandify, siehe die naechsten Zeilen)
//         original-source/sandify/src/features/shapes/maze/Maze.js
//         original-source/sandify/src/features/shapes/maze/algorithms/*.js
//         original-source/sandify/src/features/shapes/maze/grids/*.js
// Uebernommen: Rechteck-/Hex-/Dreieck-/Kreisgitter, die Algorithmen
// Backtracker, Division, Eller, Kruskal, Prim, Sidewinder und Wilson,
// Ein-/Ausgaenge, Loesungspfad und die Ueberfuehrung der Wandsegmente in
// einen durchgehenden Werkzeugweg (Euler-Pfad).
//
// Angepasst fuer die Web-App:
//  - Classic-Script-IIFE und `window`-Globals entfernt; ES-Modul-Exporte.
//  - Der Seed-Zufall kommt aus `./generators` statt aus `window`. Dort wird
//    inzwischen `seedrandom` verwendet, also dieselbe Bibliothek wie in
//    Sandify: der Seed liefert dieselbe Zufallsfolge.
//  - 1:1-Port mit `@ts-nocheck` (dynamische Formzustaende); die Typen
//    werden an der Modulgrenze (`registry.ts`) und in den Tests geprueft.

// @ts-nocheck

import { makeSeededRandom } from './generators';

  export const mazeAlgorithmChoices = {
    Rectangle: ['Backtracker', 'Division', 'Eller', 'Kruskal', 'Prim', 'Sidewinder', 'Wilson'],
    Circle: ['Backtracker', 'Kruskal', 'Prim', 'Wilson'],
    Hexagon: ['Backtracker', 'Kruskal', 'Prim', 'Wilson'],
    Triangle: ['Backtracker', 'Kruskal', 'Prim', 'Wilson']
  };
  const directions = {
    Rectangle: [
      { dx: 0, dy: -1 }, { dx: 1, dy: 0 }, { dx: 0, dy: 1 }, { dx: -1, dy: 0 }
    ]
  };
  const keyOf = point => `${round(point.x)},${round(point.y)}`;
  const round = value => Math.round(value * 1000000) / 1000000;
  const vertex = (x, y) => ({ x: round(x), y: round(y) });

  function makeGrid(shape, rng) {
    const cells = [], byId = new Map(), neighbors = new Map(), sides = new Map();
    const addCell = data => {
      const cell = { id: `${cells.length}`, links: new Set(), ...data };
      cells.push(cell);
      byId.set(cell.id, cell);
      return cell;
    };
    const link = (a, b) => {
      if (!a || !b) return;
      a.links.add(b.id);
      b.links.add(a.id);
    };
    const rectWidth = Math.max(2, shape.mazeWidth);
    const rectHeight = Math.max(2, shape.mazeHeight);
    if (shape.mazeShape === 'Rectangle') {
      for (let y = 0; y < rectHeight; y++) for (let x = 0; x < rectWidth; x++) addCell({ x, y, center: vertex(x+0.5,y+0.5) });
      for (const cell of cells) {
        const { x, y } = cell;
        const ns = [
          y > 0 ? byId.get(`${y * rectWidth + x - rectWidth}`) : null,
          x < rectWidth - 1 ? byId.get(`${y * rectWidth + x + 1}`) : null,
          y < rectHeight - 1 ? byId.get(`${(y + 1) * rectWidth + x}`) : null,
          x > 0 ? byId.get(`${y * rectWidth + x - 1}`) : null
        ];
        neighbors.set(cell.id, ns.filter(Boolean));
        const x1 = x, x2 = x + 1, y1 = y, y2 = y + 1;
        sides.set(cell.id, [
          { neighbor: ns[0], points: [vertex(x1,y1),vertex(x2,y1)], normal: {x:0,y:-1} },
          { neighbor: ns[1], points: [vertex(x2,y1),vertex(x2,y2)], normal: {x:1,y:0} },
          { neighbor: ns[2], points: [vertex(x2,y2),vertex(x1,y2)], normal: {x:0,y:1} },
          { neighbor: ns[3], points: [vertex(x1,y2),vertex(x1,y1)], normal: {x:-1,y:0} }
        ]);
      }
    } else if (shape.mazeShape === 'Hexagon') {
      const width = rectWidth, height = rectHeight, xoff = Math.sin(Math.PI / 3), y1 = 0.5, y2 = 1.5;
      for (let r = 0; r < height; r++) for (let q = 0; q < width; q++) addCell({ q, r, center: vertex(Math.abs(r%2)*xoff+(2*q+1)*xoff,r*y2+1) });
      const get = (q,r) => q < 0 || q >= width || r < 0 || r >= height ? null : byId.get(`${r * width + q}`);
      for (const cell of cells) {
        const { q, r } = cell, offset = (r + 1) % 2;
        const ns = [
          get(q - 1, r), get(q - offset, r + 1), get(q + 1 - offset, r + 1),
          get(q + 1, r), get(q + 1 - offset, r - 1), get(q - offset, r - 1)
        ];
        neighbors.set(cell.id, ns.filter(Boolean));
        const ox = Math.abs(r % 2) * xoff, px = ox + q * 2 * xoff;
        const corners = [
          vertex(px, y1 + r * y2), vertex(px, (r + 1) * y2),
          vertex(ox + (2*q + 1)*xoff, r*y2+2), vertex(px + 2*xoff, (r+1)*y2),
          vertex(px + 2*xoff, y1 + r*y2), vertex(ox + (2*q+1)*xoff, r*y2)
        ];
        sides.set(cell.id, corners.map((point,index) => ({
          neighbor: ns[index],
          points: [point,corners[(index+1)%6]],
          normal: null
        })));
      }
    } else if (shape.mazeShape === 'Triangle') {
      const width = rectWidth, height = rectHeight, h = Math.sqrt(3) / 2;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) addCell({ x, y, center: vertex(x*0.5+0.5,(y+0.5)*h), upward: (x+y)%2===1 });
      const get = (x,y) => x < 0 || x >= width || y < 0 || y >= height ? null : byId.get(`${y*width+x}`);
      for (const cell of cells) {
        const { x,y,upward } = cell;
        const ns = upward ? [get(x-1,y),get(x,y+1),get(x+1,y)] : [get(x,y-1),get(x+1,y),get(x-1,y)];
        neighbors.set(cell.id,ns.filter(Boolean));
        const baseX=x*0.5;
        const c = upward
          ? [vertex(baseX+0.5,y*h),vertex(baseX,(y+1)*h),vertex(baseX+1,(y+1)*h)]
          : [vertex(baseX,y*h),vertex(baseX+1,y*h),vertex(baseX+0.5,(y+1)*h)];
        sides.set(cell.id,c.map((point,index)=>({neighbor:ns[index],points:[point,c[(index+1)%3]],normal:null})));
      }
    } else {
      const rings = Math.max(2, Math.round(shape.mazeRingCount));
      const base = Math.max(4, Math.round(shape.mazeWedgeCount));
      const doubling = Math.max(Math.ceil((rings-1)/5), Math.round(shape.mazeWedgeDoubling));
      const ringCells = [[addCell({ ring:0, wedge:0, center:vertex(0,0) })]];
      for (let r=1;r<=rings;r++) {
        const count=base*Math.pow(2,Math.floor((r-1)/doubling));
        ringCells[r]=[];
        for(let w=0;w<count;w++) ringCells[r].push(addCell({ring:r,wedge:w,center:vertex((r+0.5)*Math.cos((w+0.5)*2*Math.PI/count),(r+0.5)*Math.sin((w+0.5)*2*Math.PI/count))}));
      }
      const get=(r,w)=>!ringCells[r]||w<0||w>=ringCells[r].length?null:ringCells[r][w];
      for(const cell of cells) {
        const {ring:r,wedge:w}=cell, count=ringCells[r].length, ns=[];
        if(r===0) ns.push(...ringCells[1]);
        else {
          ns.push(get(r,(w+1)%count),get(r,(w-1+count)%count));
          const inner=ringCells[r-1].length;
          ns.push(r===1?ringCells[0][0]:get(r-1,Math.floor(w/(count/inner))));
          if(r<rings) {
            const ratio=ringCells[r+1].length/count;
            for(let i=0;i<ratio;i++) ns.push(get(r+1,w*ratio+i));
          }
        }
        neighbors.set(cell.id,[...new Set(ns.filter(Boolean))]);
      }
      const edges=[];
      for(let r=1;r<=rings;r++) {
        const count=ringCells[r].length;
        for(let w=0;w<count;w++) {
          const cell=get(r,w), cw=get(r,(w+1)%count), ccw=get(r,(w-1+count)%count);
          const angle1=w*2*Math.PI/count, angle2=(w+1)*2*Math.PI/count;
          if(!cell.links.has(cw.id)) edges.push({cell,neighbor:cw,points:[vertex(r*Math.cos(angle2),r*Math.sin(angle2)),vertex((r+1)*Math.cos(angle2),(r+1)*Math.sin(angle2))]});
          if(!cell.links.has(ccw.id)) {
            const ekey=[cell.id,ccw.id].sort().join('|');
            if(!edges.some(edge=>edge.kind==='radial'&&edge.key===ekey))
              edges.push({cell,neighbor:ccw,kind:'radial',key:ekey,points:[vertex(r*Math.cos(angle1),r*Math.sin(angle1)),vertex((r+1)*Math.cos(angle1),(r+1)*Math.sin(angle1))]});
          }
          const inward=r===1?ringCells[0][0]:get(r-1,Math.floor(w/(count/ringCells[r-1].length)));
          if(!cell.links.has(inward.id)) edges.push({cell,neighbor:inward,kind:'inner',points:arcPoints(r,angle1,angle2,shape.mazeWallType==='Arc')});
        }
      }
      const outerCount=ringCells[rings].length;
      for(let w=0;w<outerCount;w++) {
        const a=w*2*Math.PI/outerCount,b=(w+1)*2*Math.PI/outerCount;
        edges.push({cell:ringCells[rings][w],kind:'outer',points:arcPoints(rings+1,a,b,shape.mazeWallType==='Arc')});
      }
      sides.set('__polarWalls',edges);
      sides.set('__polarRings',ringCells);
      return { cells, byId, neighbors, sides, link, polar: true, ringCells, rings };
    }
    return { cells, byId, neighbors, sides, link, polar:false };
  }
  function arcPoints(radius,start,end,useArcs) {
    const steps=useArcs?Math.max(1,Math.ceil((end-start)/(Math.PI*2/128))):1;
    const points=[];
    for(let i=0;i<=steps;i++) {
      const angle=start+(end-start)*i/steps;
      points.push(vertex(radius*Math.cos(angle),radius*Math.sin(angle)));
    }
    return points;
  }
  function generateMaze(grid, shape, algorithm, rng) {
    const {cells,neighbors,link}=grid;
    const adj=cell=>neighbors.get(cell.id)||[];
    const visited=new Set();
    const randCell=()=>cells[Math.floor(rng()*cells.length)];
    if(algorithm==='Division') {
      cells.forEach(cell=>{visited.add(cell.id);adj(cell).forEach(n=>link(cell,n));});
      const divide=(region)=>{
        if(region.length<2)return;
        const xs=region.map(c=>c.x),ys=region.map(c=>c.y);
        const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
        const w=maxX-minX+1,h=maxY-minY+1;if(w<2&&h<2)return;
        const horizontal=h>w||(h===w&&rng()<0.1+shape.mazeHorizontalBias*0.08);
        if(horizontal&&h>=2) {
          const y=minY+Math.floor(rng()*(h-1)),pass=minX+Math.floor(rng()*w);
          region.filter(c=>c.y===y&&c.x!==pass).forEach(c=>{const n=region.find(o=>o.x===c.x&&o.y===y+1);if(n){c.links.delete(n.id);n.links.delete(c.id);}});
          divide(region.filter(c=>c.y<=y));divide(region.filter(c=>c.y>y));
        } else if(w>=2) {
          const x=minX+Math.floor(rng()*(w-1)),pass=minY+Math.floor(rng()*h);
          region.filter(c=>c.x===x&&c.y!==pass).forEach(c=>{const n=region.find(o=>o.x===x+1&&o.y===c.y);if(n){c.links.delete(n.id);n.links.delete(c.id);}});
          divide(region.filter(c=>c.x<=x));divide(region.filter(c=>c.x>x));
        }
      };
      divide(cells);return;
    }
    if(algorithm==='Sidewinder') {
      cells.forEach(c=>visited.add(c.id));const width=Math.max(2,shape.mazeWidth),height=Math.max(2,shape.mazeHeight);
      const get=(x,y)=>cells[y*width+x],close=0.5-shape.mazeStraightness*0.04;
      for(let y=0;y<height;y++){let run=[];for(let x=0;x<width;x++){const c=get(x,y);run.push(c);const shut=x===width-1||(y>0&&rng()<close);
        if(shut){if(y>0){const chosen=run[Math.floor(rng()*run.length)],north=get(chosen.x,chosen.y-1);link(chosen,north);}run=[];}
        else link(c,get(x+1,y));
      }}return;
    }
    if(algorithm==='Eller') {
      cells.forEach(c=>visited.add(c.id));const width=Math.max(2,shape.mazeWidth),height=Math.max(2,shape.mazeHeight);
      let nextId=0;const idMap=new Map();
      const setOf=c=>{if(!idMap.has(c.id))idMap.set(c.id,nextId++);return idMap.get(c.id);};
      const merge=(a,b)=>{const from=setOf(b),to=setOf(a);if(from!==to)for(const c of cells)if(idMap.get(c.id)===from)idMap.set(c.id,to);};
      const mergeProb=0.1+shape.mazeHorizontalBias*0.08,downProb=0.9-shape.mazeHorizontalBias*0.08;
      for(let y=0;y<height;y++){const row=Array.from({length:width},(_,x)=>cells[y*width+x]);row.forEach(setOf);
        for(let x=0;x<width-1;x++)if(y===height-1?setOf(row[x])!==setOf(row[x+1]):setOf(row[x])!==setOf(row[x+1])&&rng()<mergeProb){link(row[x],row[x+1]);merge(row[x],row[x+1]);}
        if(y<height-1){const groups=new Map();row.forEach(c=>{const k=setOf(c);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c);});
          for(const [set,group]of groups){for(let i=group.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[group[i],group[j]]=[group[j],group[i]];}
            group.forEach((c,i)=>{if(i&&rng()>=downProb)return;const below=cells[(y+1)*width+c.x];link(c,below);idMap.set(below.id,set);});}
          row.forEach(c=>idMap.delete(c.id));
        }
      }return;
    }
    if(algorithm==='Kruskal') {
      const parent=new Map(cells.map(c=>[c.id,c.id])),rank=new Map(cells.map(c=>[c.id,0]));
      const find=id=>{if(parent.get(id)!==id)parent.set(id,find(parent.get(id)));return parent.get(id);};
      const edges=[];cells.forEach(c=>adj(c).forEach(n=>{if(c.id<n.id)edges.push([c,n]);}));
      for(let i=edges.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[edges[i],edges[j]]=[edges[j],edges[i]];}
      edges.forEach(([a,b])=>{let x=find(a.id),y=find(b.id);if(x===y)return;if(rank.get(x)<rank.get(y))[x,y]=[y,x];parent.set(y,x);if(rank.get(x)===rank.get(y))rank.set(x,rank.get(x)+1);link(a,b);});
      return;
    }
    if(algorithm==='Prim') {
      const start=randCell(),frontier=[],inFrontier=new Set();visited.add(start.id);
      const add=c=>adj(c).forEach(n=>{if(!visited.has(n.id)&&!inFrontier.has(n.id)){frontier.push({cell:n,parent:c});inFrontier.add(n.id);}});
      add(start);while(frontier.length){const t=shape.mazeBranchLevel/10,power=2-1.5*t,i=Math.floor(Math.pow(rng(),power)*frontier.length),{cell,parent}=frontier.splice(i,1)[0];inFrontier.delete(cell.id);if(visited.has(cell.id))continue;link(cell,parent);visited.add(cell.id);add(cell);}return;
    }
    if(algorithm==='Wilson') {
      const seed=randCell();visited.add(seed.id);
      while(visited.size<cells.length){let start;do{start=randCell();}while(visited.has(start.id));const path=[start];let current=start;
        while(!visited.has(current.id)){const ns=adj(current),next=ns[Math.floor(rng()*ns.length)],at=path.findIndex(c=>c.id===next.id);if(at>=0){path.splice(at+1);current=path[path.length-1];}else{path.push(next);current=next;}}
        for(let i=0;i<path.length-1;i++){link(path[i],path[i+1]);visited.add(path[i].id);}
      }return;
    }
    const stack=[{cell:randCell(),previous:null}];
    visited.add(stack[0].cell.id);
    while(stack.length){const top=stack[stack.length-1],options=adj(top.cell).filter(c=>!visited.has(c.id));
      if(!options.length){stack.pop();continue;}
      let next=null;
      if(top.previous&&shape.mazeStraightness>0&&options.length>1&&rng()<shape.mazeStraightness*0.09){const prev=top.previous.id;next=options.find(c=>!adj(c).some(n=>n.id===prev));}
      next=next||options[Math.floor(rng()*options.length)];link(top.cell,next);visited.add(next.id);stack.push({cell:next,previous:top.cell});
    }
  }
  function chooseExits(grid) {
    const candidates=[];
    if(grid.polar) {
      const outer=grid.ringCells[grid.rings];
      outer.forEach(cell=>{const count=outer.length,a=cell.wedge*2*Math.PI/count,b=(cell.wedge+1)*2*Math.PI/count;
        candidates.push({cell,points:arcPoints(grid.rings+1,a,b,true),mid:vertex((grid.rings+1)*Math.cos((a+b)/2),(grid.rings+1)*Math.sin((a+b)/2))});});
    } else {
      for(const cell of grid.cells)(grid.sides.get(cell.id)||[]).forEach((side,index)=>{if(!side.neighbor)candidates.push({cell,index,side,mid:vertex((side.points[0].x+side.points[1].x)/2,(side.points[0].y+side.points[1].y)/2)});});
    }
    if(candidates.length<2)return null;
    let best=null;
    candidates.forEach((start,i)=>{const queue=[start.cell],parents=new Map([[start.cell.id,null]]);
      for(let p=0;p<queue.length;p++){const cell=queue[p];for(const n of grid.neighbors.get(cell.id)||[])if(cell.links.has(n.id)&&!parents.has(n.id)){parents.set(n.id,cell);queue.push(n);}}
      for(let j=i+1;j<candidates.length;j++){const end=candidates[j];if(start.cell===end.cell)continue;let distance=0;for(let c=end.cell;c&&c!==start.cell;c=parents.get(c.id))distance++;if(!parents.has(end.cell.id))continue;
        if(!best||distance>best.distance)best={start,end,distance,parents};
      }
    });
    if(!best)return null;
    const path=[];for(let cell=best.end.cell;cell;cell=best.parents.get(cell.id)){path.unshift(cell);if(cell===best.start.cell)break;}
    return {start:best.start,end:best.end,path};
  }
  function makeWallPaths(grid, exits, shape) {
    const paths=[],exitKeys=new Set();
    if(exits&&!grid.polar){exitKeys.add(`${exits.start.cell.id}:${exits.start.index}`);exitKeys.add(`${exits.end.cell.id}:${exits.end.index}`);}
    if(grid.polar) {
      for(const edge of grid.sides.get('__polarWalls')) {
        if(exits&&edge.kind==='outer'&&(edge.cell===exits.start.cell||edge.cell===exits.end.cell)) {
          const count=grid.ringCells[grid.rings].length,w=edge.cell.wedge;
          const a=w*2*Math.PI/count,b=(w+1)*2*Math.PI/count,m=(a+b)/2,r=grid.rings+1;
          [arcPoints(r,a,m,shape.mazeWallType==='Arc'),arcPoints(r,m,b,shape.mazeWallType==='Arc')].forEach(part=>{
            for(let i=0;i<part.length-1;i++)paths.push([part[i],part[i+1]]);
          });
          continue;
        }
        for(let i=0;i<edge.points.length-1;i++)paths.push([edge.points[i],edge.points[i+1]]);
      }
    } else {
      for(const cell of grid.cells)for(let i=0;i<(grid.sides.get(cell.id)||[]).length;i++){
        const side=grid.sides.get(cell.id)[i];
        if(side.neighbor&&cell.links.has(side.neighbor.id))continue;
        if(exitKeys.has(`${cell.id}:${i}`)) {
          const mid=exits.start.cell===cell&&exits.start.index===i?exits.start.mid:exits.end.mid;
          paths.push([side.points[0],mid],[mid,side.points[1]]);
          continue;
        }
        paths.push(side.points);
      }
    }
    if(exits) {
      const startArrow=makeExitArrow(grid,exits.start,true);
      const endArrow=makeExitArrow(grid,exits.end,false);
      paths.push(...startArrow.paths,...endArrow.paths);
      exits.start.tip=startArrow.tip;
      exits.end.tip=endArrow.tip;
    }
    if(exits&&shape.mazeShowSolution) {
      const points=[exits.start.tip];
      for(let i=0;i<exits.path.length-1;i++){
        const a=exits.path[i],b=exits.path[i+1];
        points.push(sharedMidpoint(grid,a,b));
      }
      points.push(exits.end.tip);
      paths.push(points);
    }
    return paths;
  }
  function makeExitArrow(grid,exit,entrance) {
    const midpoint=exit.mid;
    const sidePoints=exit.points||(exit.side&&exit.side.points);
    const length=Math.hypot(sidePoints[1].x-sidePoints[0].x,sidePoints[1].y-sidePoints[0].y);
    const tangent={x:(sidePoints[1].x-sidePoints[0].x)/length,y:(sidePoints[1].y-sidePoints[0].y)/length};
    const center=exit.cell.center;
    const dx=center.x-midpoint.x,dy=center.y-midpoint.y,d=Math.hypot(dx,dy)||1;
    const inward={x:dx/d,y:dy/d},headWidth=length*0.625,headHeight=headWidth*0.8;
    const baseCenter=entrance?midpoint:vertex(midpoint.x+inward.x*headHeight,midpoint.y+inward.y*headHeight);
    const tip=entrance?vertex(midpoint.x+inward.x*headHeight,midpoint.y+inward.y*headHeight):midpoint;
    const left=vertex(baseCenter.x-tangent.x*headWidth/2,baseCenter.y-tangent.y*headWidth/2);
    const right=vertex(baseCenter.x+tangent.x*headWidth/2,baseCenter.y+tangent.y*headWidth/2);
    return {tip,paths:[[tip,left],[left,baseCenter],[baseCenter,right],[right,tip]]};
  }
  function sharedMidpoint(grid,a,b) {
    if(grid.polar) {
      if(a.ring===0||b.ring===0){const cell=a.ring===0?b:a,count=grid.ringCells[1].length,angle=(cell.wedge+0.5)*2*Math.PI/count;return vertex(Math.cos(angle),Math.sin(angle));}
      const outer=a.ring>b.ring?a:b,inner=outer===a?b:a;
      if(a.ring===b.ring){const count=grid.ringCells[a.ring].length,angle=Math.abs(a.wedge-b.wedge)>1?0:Math.max(a.wedge,b.wedge)*2*Math.PI/count,r=a.ring+0.5;return vertex(r*Math.cos(angle),r*Math.sin(angle));}
      const count=grid.ringCells[outer.ring].length,angle=(outer.wedge+0.5)*2*Math.PI/count,r=outer.ring;return vertex(r*Math.cos(angle),r*Math.sin(angle));
    }
    const sa=grid.sides.get(a.id).find(side=>side.neighbor===b);
    if(sa)return vertex((sa.points[0].x+sa.points[1].x)/2,(sa.points[0].y+sa.points[1].y)/2);
    return vertex((a.x+b.x)/2,(a.y+b.y)/2);
  }
  function makeContinuousPath(paths) {
    const nodes=new Map(),edges=[],edgeSet=new Set();
    const addPoint=p=>{const key=keyOf(p);if(!nodes.has(key))nodes.set(key,{key,point:vertex(p.x,p.y),edges:[]});return key;};
    const addEdge=(a,b,weight)=>{
      const start=addPoint(a),end=addPoint(b);if(start===end)return;
      const k=[start,end].sort().join('|');if(edgeSet.has(k))return;edgeSet.add(k);
      const edge={id:edges.length,start,end,vertices:[nodes.get(start).point,nodes.get(end).point],weight:weight??Math.hypot(a.x-b.x,a.y-b.y)};
      edges.push(edge);nodes.get(start).edges.push(edge);nodes.get(end).edges.push(edge);
    };
    paths.forEach(path=>{for(let i=0;i<path.length-1;i++)addEdge(path[i],path[i+1]);});
    const components=()=>{const found=new Set(),out=[];for(const key of nodes.keys()){if(found.has(key))continue;const component=[],q=[key];found.add(key);while(q.length){const k=q.pop();component.push(k);nodes.get(k).edges.forEach(e=>{const next=e.start===k?e.end:e.start;if(!found.has(next)){found.add(next);q.push(next);}});}out.push(component);}return out;};
    let comps=components();while(comps.length>1){let best=null;for(let i=0;i<comps.length;i++)for(let j=i+1;j<comps.length;j++)for(const a of comps[i])for(const b of comps[j]){const pa=nodes.get(a).point,pb=nodes.get(b).point,d=Math.hypot(pa.x-pb.x,pa.y-pb.y);if(!best||d<best.d)best={a,b,pa,pb,d};}addEdge(best.pa,best.pb);comps=components();}
    const shortest=(source)=>{
      const dist=new Map([[source,0]]),prev=new Map(),heap=[];
      const push=item=>{heap.push(item);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p][0]<=item[0])break;heap[i]=heap[p];i=p;}heap[i]=item;};
      const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){let c=i*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=last[0])break;heap[i]=heap[c];i=c;}heap[i]=last;}return first;};
      push([0,source]);
      while(heap.length){const [distance,current]=pop();if(distance!==(dist.get(current)??Infinity))continue;
        for(const edge of nodes.get(current).edges){const next=edge.start===current?edge.end:edge.start,candidate=distance+edge.weight;
          if(candidate<(dist.get(next)??Infinity)){dist.set(next,candidate);prev.set(next,{key:current,edge});push([candidate,next]);}
        }
      }
      return {dist,prev};
    };
    let odd=[...nodes.values()].filter(n=>n.edges.length%2).map(n=>n.key);
    const remaining=new Set(odd);
    while(remaining.size){const a=remaining.values().next().value;remaining.delete(a);const {dist,prev}=shortest(a);let b=null,best=Infinity;for(const candidate of remaining){if((dist.get(candidate)??Infinity)<best){best=dist.get(candidate);b=candidate;}}if(!b)break;remaining.delete(b);let cur=b;const route=[];while(cur!==a&&prev.has(cur)){const step=prev.get(cur);route.unshift(step.edge);cur=step.key;}route.forEach(edge=>{const copy={...edge,id:edges.length};edges.push(copy);nodes.get(copy.start).edges.push(copy);nodes.get(copy.end).edges.push(copy);});}
    const used=new Set(),stack=[{key:edges[0]?.start,from:null,edge:null}],trail=[];
    while(stack.length){const cur=stack[stack.length-1],edge=nodes.get(cur.key)?.edges.find(e=>!used.has(e.id));if(edge){used.add(edge.id);stack.push({key:edge.start===cur.key?edge.end:edge.start,from:cur.key,edge});}else{const step=stack.pop();if(step.edge)trail.push({...step.edge,from:step.from});}}
    trail.reverse();const result=[];trail.forEach((edge,i)=>{const segment=edge.from===edge.start?edge.vertices:edge.vertices.slice().reverse();if(!i)result.push(segment[0]);result.push(segment[1]);});return result;
  }
  export function generateMazeVertices(shape) {
    const rng = makeSeededRandom(shape.seed), grid = makeGrid(shape, rng);
    generateMaze(grid, shape, shape.algorithm, rng);
    const exits = shape.mazeShowExits ? chooseExits(grid) : null;
    return makeContinuousPath(makeWallPaths(grid, exits, shape));
  }

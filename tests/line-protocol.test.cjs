const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');
const browser = vm.createContext({ crypto: webcrypto, structuredClone });
for (const script of ['src/core/vg-reader.js', 'src/renderer/geometry.js', 'src/core/project-protocol.js']) {
  vm.runInContext(readFileSync(path.join(root, script), 'utf8'), browser, { filename: script });
}
const { newGraph, newNode, newEdge, setLineStyleType } = browser.VG['vg-reader'];
const { layout, edgePoints, addBend, removeBend, mirrorLine } = browser.VG.geometry;
const { readProject, writeProject } = browser.VG['project-protocol'];
const json = value => JSON.parse(JSON.stringify(value));

function fixture() {
  const graph = newGraph();
  const start = newNode({ x: 0, y: 0 });
  const end = newNode({ x: 100, y: 80 });
  const anchor = { side: 'top', offset: 0 };
  const line = newEdge({ nodeId: start.id, portId: null, anchor }, { nodeId: end.id, portId: null, anchor }, 'dashed');
  graph.nodes.push(start, end);
  graph.edges.push(line);
  return { graph, line, start, end };
}

test('line style changes do not change straight or orthogonal geometry', () => {
  const { graph, line } = fixture();
  for(const type of ['arrow','solid','dashed']){
    setLineStyleType(line.style,type);
    const saved=writeProject(graph).lines[0];
    assert.equal(saved.type,'straight');
    assert.equal(saved.style.type,type);
    assert.equal(saved.subEdges,undefined);
  }
  addBend(line,layout(graph));
  const subEdges=json(line.subEdges);
  for(const type of ['arrow','solid','dashed']){
    setLineStyleType(line.style,type);
    const saved=writeProject(graph).lines[0];
    assert.equal(saved.type,'orthogonal');
    assert.equal(saved.style.type,type);
    assert.deepEqual(json(saved.subEdges),subEdges);
  }
});

test('initial HV, route intersections, adding, dragging one segment, and removing', () => {
  const { graph, line, end } = fixture();
  addBend(line, layout(graph));
  assert.deepEqual(json(edgePoints(layout(graph), line)), [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }]);
  addBend(line, layout(graph));
  assert.equal(line.subEdges[1].position, 50);
  line.subEdges[1].position = 40;
  end.position.y = 105;
  assert.deepEqual(json(edgePoints(layout(graph), line)), [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 105 }, { x: 100, y: 105 }]);
  removeBend(line);
  assert.deepEqual(json(line.subEdges), [{ route: 'H', position: null }, { route: 'V', position: null }]);
  removeBend(line);
  assert.equal(line.subEdges, undefined);
});

test('mirror preserves relative position and is reversible even for aligned anchors', () => {
  const { graph, line, end } = fixture();
  addBend(line, layout(graph));
  addBend(line, layout(graph));
  line.subEdges[1].position = 40;
  mirrorLine(line, layout(graph));
  assert.deepEqual(json(line.subEdges[1]), { route: 'H', position: 32 });
  mirrorLine(line, layout(graph));
  assert.deepEqual(json(line.subEdges[1]), { route: 'V', position: 40 });
  end.position.y = 0;
  mirrorLine(line, layout(graph));
  mirrorLine(line, layout(graph));
  assert.equal(line.subEdges[1].position, 40);
});

test('protocol round trip preserves nested Blocks and bidirectional Anchor references', () => {
  const { graph, line, start, end } = fixture();
  end.parentId = start.id;
  addBend(line, layout(graph));
  const saved = json(writeProject(graph));
  assert.equal(saved.nodes, undefined);
  assert.equal(saved.blocks[0].content[0].id, end.id);
  assert.equal(saved.lines[0].style.type, 'dashed');
  assert.equal(saved.blocks[0].outputs[0].id, saved.lines[0].start.anchorId);
  assert.equal(saved.blocks[0].content[0].inputs[0].lineId, line.id);
  assert.deepEqual(json(writeProject(readProject(saved))), saved);

  const broken = structuredClone(saved);
  broken.lines[0].subEdges[1].route = 'H';
  assert.throws(() => readProject(broken), /alternate/);
  saved.blocks[0].outputs[0].lineId = 'wrong';
  assert.throws(() => readProject(saved), /anchor reference/);
});

test('migrates the bundled legacy example and writes orthogonal Line records', () => {
  const legacy = readFileSync(path.join(root, 'examples/example.vg'), 'utf8');
  const graph = readProject(legacy);
  const saved = json(writeProject(graph));
  assert(saved.lines.some(line => line.type === 'orthogonal'));
  assert.deepEqual(json(writeProject(readProject(saved))), saved);
});

test('keeps the order of nested Blocks and unrecognized content records', () => {
  const { graph, start, end } = fixture();
  end.parentId = start.id;
  const saved = json(writeProject(graph));
  const attachment = { format: '0.1', type: 'attachment', url: 'example.bin' };
  saved.blocks[0].content.push(attachment);
  const restored = writeProject(readProject(saved));
  assert.equal(restored.blocks[0].content[0].id, end.id);
  assert.deepEqual(json(restored.blocks[0].content[1]), attachment);
});

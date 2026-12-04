import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, it} from 'node:test';
import {resolveApiBaseUrl} from '../src/utils/api.js';
import {
  buildDuplicateTitle,
  createBoardDocument,
  normalizeBoardTitle,
  sanitizeBoardDocument,
  sanitizeElement,
} from '../src/utils/boardStorage.js';
import {eraseElementsAlongPath} from '../src/utils/eraserUtils.js';
import {generateSVGContent} from '../src/utils/exportSVG.js';
import {
  buildExportFilename,
  computeExportBoundingBox,
  sanitizeExportBaseName,
  validateCanvasPixelBudget,
} from '../src/utils/exportUtils.js';
import {
  MAX_HISTORY_STATES,
  canRedoHistory,
  canUndoHistory,
  createHistoryState,
  getPresentSnapshot,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
} from '../src/utils/historyUtils.js';
import {
  bringForward,
  bringToFront,
  expandSelectionWithGroups,
  groupElements,
  lockElements,
  sendBackward,
  sendToBack,
  ungroupElements,
  unlockElements,
} from '../src/utils/layerUtils.js';
import {
  applyPropertyToElements,
  getSharedSelectionProperties,
  normalizeHexColor,
  updateFillColorOnElement,
  updateOpacityOnElement,
  updateStrokeColorOnElement,
} from '../src/utils/propertyUtils.js';
import {
  cloneElementsWithNewIds,
  hitTestElement,
  moveElementsByIds,
  resizeElementsByHandle,
} from '../src/utils/selectionUtils.js';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  clampZoom,
  computeFitToScreenViewport,
  panViewport,
  screenToWorld,
  worldToScreen,
  zoomAtPoint,
} from '../src/utils/viewportUtils.js';

describe('History Engine (Undo / Redo)', () => {
  it('maintains immutable snapshots, truncates future on branch, and caps history stack', () => {
    let history = createHistoryState([]);
    assert.equal(canUndoHistory(history), false);
    assert.equal(canRedoHistory(history), false);

    const el1 = [{id: 'r1', type: 'rectangle', x: 0, y: 0, width: 20, height: 20}];
    const el2 = [...el1, {id: 'r2', type: 'rectangle', x: 30, y: 0, width: 20, height: 20}];

    history = pushHistorySnapshot(history, el1, 'Draw Rect 1');
    history = pushHistorySnapshot(history, el2, 'Draw Rect 2');
    assert.equal(canUndoHistory(history), true);
    assert.equal(getPresentSnapshot(history).length, 2);

    history = undoHistory(history);
    assert.equal(getPresentSnapshot(history).length, 1);
    assert.equal(canRedoHistory(history), true);

    // Branching clears old redo entry
    const branchEl = [...el1, {id: 'e3', type: 'ellipse', x: 10, y: 10, width: 20, height: 20}];
    history = pushHistorySnapshot(history, branchEl, 'Draw Ellipse');
    assert.equal(canRedoHistory(history), false);
    assert.equal(getPresentSnapshot(history)[1].id, 'e3');

    // Redo returns to branch if undone
    history = undoHistory(history);
    history = redoHistory(history);
    assert.equal(getPresentSnapshot(history)[1].id, 'e3');

    // Enforce MAX_HISTORY_STATES cap
    for (let i = 0; i < MAX_HISTORY_STATES + 15; i += 1) {
      history = pushHistorySnapshot(history, [{id: `s_${i}`, type: 'rectangle', x: i, y: 0, width: 5, height: 5}]);
    }
    assert.equal(history.entries.length, MAX_HISTORY_STATES);
  });
});

describe('Viewport Zoom & Pan Math', () => {
  it('clamps zoom bounds, anchors world point under cursor on zoom, and fits content cleanly', () => {
    assert.equal(clampZoom(0.01), MIN_ZOOM);
    assert.equal(clampZoom(12), MAX_ZOOM);

    const anchor = {x: 400, y: 300};
    const before = {zoom: 1, offsetX: 50, offsetY: -20};
    const worldBefore = screenToWorld(anchor, before);
    const after = zoomAtPoint(before, 2.5, anchor);
    const screenAfter = worldToScreen(worldBefore, after);

    assert.ok(Math.abs(screenAfter.x - anchor.x) < 1e-6);
    assert.ok(Math.abs(screenAfter.y - anchor.y) < 1e-6);

    const panned = panViewport(after, -30, 45);
    assert.equal(panned.offsetX, after.offsetX - 30);
    assert.equal(panned.offsetY, after.offsetY + 45);

    const fitted = computeFitToScreenViewport(
      [{id: 'r1', type: 'rectangle', x: 100, y: 100, width: 200, height: 100}],
      1000,
      800
    );
    assert.ok(fitted.zoom >= MIN_ZOOM && fitted.zoom <= MAX_ZOOM);
    const centerScreen = worldToScreen({x: 200, y: 150}, fitted);
    assert.ok(Math.abs(centerScreen.x - 500) < 1e-6);
    assert.ok(Math.abs(centerScreen.y - 400) < 1e-6);
  });
});

describe('Selection, Move, Resize & Elongated Ellipse Hit-Testing', () => {
  it('accurately hit-tests elongated ellipses without false distant hits', () => {
    // Wide, flat ellipse: cx=200, cy=100, rx=200, ry=10
    const wideEllipse = {
      id: 'el_wide',
      type: 'ellipse',
      x: 0,
      y: 90,
      width: 400,
      height: 20,
      strokeWidth: 2,
      fill: 'transparent',
    };

    // 20px outside the right tip (cx=200, right edge=400, point=420) must NOT match tolerance=8
    assert.equal(hitTestElement(wideEllipse, {x: 420, y: 100}, null, 8), false);
    // 4px outside the right tip (point=404) MUST match tolerance=8
    assert.equal(hitTestElement(wideEllipse, {x: 404, y: 100}, null, 8), true);
    // Hollow center (200, 100) is 10px from top/bottom perimeter; with tol = 8 + 1 = 9px, must NOT match
    assert.equal(hitTestElement(wideEllipse, {x: 200, y: 100}, null, 8), false);
  });

  it('respects locked elements on move/resize and clones groups cleanly', () => {
    const items = [
      {id: 'a', type: 'rectangle', x: 10, y: 10, width: 40, height: 40, locked: false, groupId: 'g1'},
      {id: 'b', type: 'rectangle', x: 60, y: 10, width: 40, height: 40, locked: true, groupId: 'g1'},
    ];

    const moved = moveElementsByIds(items, ['a', 'b'], 15, -5);
    assert.equal(moved[0].x, 25);
    assert.equal(moved[0].y, 5);
    // Locked element remains unmoved
    assert.equal(moved[1].x, 60);
    assert.equal(moved[1].y, 10);

    const resizedLocked = resizeElementsByHandle(
      items,
      ['b'],
      {minX: 60, minY: 10, maxX: 100, maxY: 50, width: 40, height: 40},
      'se',
      {x: 100, y: 50},
      {x: 130, y: 80}
    );
    assert.equal(resizedLocked, items);

    const {clones, newIds} = cloneElementsWithNewIds(items, {x: 20, y: 20});
    assert.equal(clones.length, 2);
    assert.notEqual(newIds[0], 'a');
    assert.equal(clones[1].locked, false);
    assert.equal(clones[0].groupId, clones[1].groupId);
    assert.notEqual(clones[0].groupId, 'g1');
  });
});

describe('Eraser Path Splitting & Accuracy', () => {
  it('splits pencil strokes cleanly, ignores locked objects, and avoids distant ellipse erasing', () => {
    const pencil = {
      id: 'p1',
      type: 'pencil',
      points: [
        {x: 0, y: 0},
        {x: 50, y: 0},
        {x: 100, y: 0},
      ],
      width: 2,
      locked: false,
    };
    const wideEllipse = {
      id: 'e_wide',
      type: 'ellipse',
      x: 0,
      y: 200,
      width: 400,
      height: 20,
      strokeWidth: 2,
      fill: 'transparent',
      locked: false,
    };
    const lockedRect = {
      id: 'r_lock',
      type: 'rectangle',
      x: 40,
      y: -10,
      width: 20,
      height: 20,
      strokeWidth: 2,
      locked: true,
    };

    // Erase across x=50, y=0 (splits pencil, skips lockedRect)
    const step1 = eraseElementsAlongPath(
      [pencil, wideEllipse, lockedRect],
      {x: 50, y: -10},
      {x: 50, y: 10},
      12
    );
    assert.equal(step1.changed, true);
    const remainingPencils = step1.elements.filter((el) => el.type === 'pencil');
    assert.equal(remainingPencils.length, 2);
    assert.ok(step1.elements.some((el) => el.id === 'r_lock'));

    // Eraser 25px outside wideEllipse horizontal tip (425, 210) with size 16 (radius=9) must NOT erase it
    const step2 = eraseElementsAlongPath(
      [wideEllipse],
      {x: 425, y: 210},
      {x: 430, y: 210},
      16
    );
    assert.equal(step2.changed, false);
    assert.equal(step2.elements.length, 1);
  });
});

describe('Layer Management, Grouping & Shared Properties', () => {
  it('reorders layers, toggles groups/locks, and computes mixed/shared properties', () => {
    const els = [
      {id: '1', type: 'rectangle', stroke: '#ef4444', fill: 'transparent', strokeWidth: 2, opacity: 1},
      {id: '2', type: 'ellipse', stroke: '#3b82f6', fill: '#dbeafe', strokeWidth: 4, opacity: 0.5},
      {id: '3', type: 'diamond', stroke: '#3b82f6', fill: '#dbeafe', strokeWidth: 4, opacity: 0.5},
    ];

    assert.deepEqual(
      bringToFront(els, ['1']).map((e) => e.id),
      ['2', '3', '1']
    );
    assert.deepEqual(
      sendToBack(els, ['3']).map((e) => e.id),
      ['3', '1', '2']
    );
    assert.deepEqual(
      bringForward(els, ['1']).map((e) => e.id),
      ['2', '1', '3']
    );
    assert.deepEqual(
      sendBackward(els, ['3']).map((e) => e.id),
      ['1', '3', '2']
    );

    const grouped = groupElements(els, ['1', '2']);
    assert.ok(grouped[0].groupId);
    assert.equal(grouped[0].groupId, grouped[1].groupId);
    assert.deepEqual(expandSelectionWithGroups(grouped, ['1']), ['1', '2']);

    const ungrouped = ungroupElements(grouped, ['1']);
    assert.equal(ungrouped[0].groupId, null);
    assert.equal(ungrouped[1].groupId, null);

    const locked = lockElements(els, ['2']);
    assert.equal(locked[1].locked, true);
    assert.equal(unlockElements(locked, ['2'])[1].locked, false);

    assert.equal(normalizeHexColor('#abc'), '#aabbcc');
    assert.equal(normalizeHexColor('none'), 'transparent');
    assert.equal(normalizeHexColor('javascript:alert(1)'), null);

    const sharedSame = getSharedSelectionProperties([els[1], els[2]]);
    assert.equal(sharedSame.isMixedStrokeColor, false);
    assert.equal(sharedSame.strokeColor, '#3b82f6');

    const sharedMixed = getSharedSelectionProperties([els[0], els[1]]);
    assert.equal(sharedMixed.isMixedStrokeColor, true);
    assert.equal(sharedMixed.isMixedOpacity, true);

    const updated = applyPropertyToElements(els, ['1'], (el) =>
      updateOpacityOnElement(
        updateFillColorOnElement(updateStrokeColorOnElement(el, '#111111'), '#ffffff'),
        75
      )
    );
    assert.equal(updated[0].stroke, '#111111');
    assert.equal(updated[0].fill, '#ffffff');
    assert.equal(updated[0].opacity, 0.75);
  });
});

describe('SVG/PNG Export & Board Storage Sanitization', () => {
  it('escapes untrusted XML characters in SVG export and enforces export filename/pixel guards', () => {
    assert.equal(sanitizeExportBaseName('  my<board>:test.png  '), 'myboardtest');
    assert.equal(buildExportFilename('Roadmap 2026', 'svg'), 'Roadmap-2026.svg');
    assert.throws(() => validateCanvasPixelBudget(20000, 500, 1));

    const {svgString} = generateSVGContent({
      elements: [
        {
          id: 't1',
          type: 'text',
          x: 20,
          y: 30,
          text: '<script>alert("xss")</script> & More',
          fontSize: 20,
          color: '#1e1e1e',
        },
        {
          id: 'r1',
          type: 'rectangle',
          x: 0,
          y: 0,
          width: 120,
          height: 80,
          stroke: '#1e1e1e',
          fill: '#dbeafe',
          strokeWidth: 2,
        },
      ],
    });

    assert.ok(!svgString.includes('<script>'));
    assert.ok(svgString.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; More'));

    const bounds = computeExportBoundingBox(
      [{id: 'r1', type: 'rectangle', x: 10, y: 20, width: 100, height: 50, strokeWidth: 2}],
      20
    );
    assert.ok(bounds.minX < 10 && bounds.maxX > 110);
  });

  it('sanitizes board elements and generates non-colliding duplicate titles', () => {
    assert.equal(normalizeBoardTitle('   '), 'Untitled Board');
    assert.equal(sanitizeElement({id: 'bad', type: 'unknown'}), null);
    assert.equal(sanitizeElement({id: 'p_empty', type: 'pencil', points: []}), null);

    const cleanPencil = sanitizeElement({
      id: 'p1',
      type: 'pencil',
      isNew: true,
      points: [{x: 1, y: 2}, {x: 'bad', y: 3}],
    });
    assert.equal(cleanPencil.isNew, undefined);
    assert.deepEqual(cleanPencil.points, [{x: 1, y: 2}]);

    const doc = createBoardDocument({title: 'Sprint Plan', elements: [cleanPencil]});
    assert.equal(sanitizeBoardDocument(doc).elements.length, 1);

    const dupTitle = buildDuplicateTitle('Sprint Plan', [
      {title: 'Sprint Plan'},
      {title: 'Sprint Plan (Copy)'},
    ]);
    assert.equal(dupTitle, 'Sprint Plan (Copy 2)');
  });
});

describe('Production Deployment Config & API Base URL Resolution', () => {
  it('resolves VITE_API_BASE_URL cleanly across local dev, hosted previews, and Vercel production', () => {
    assert.equal(
      resolveApiBaseUrl('https://sidboard-api.onrender.com/', 'sidboard.vercel.app'),
      'https://sidboard-api.onrender.com'
    );
    assert.equal(
      resolveApiBaseUrl('http://localhost:5000/', 'localhost'),
      'http://localhost:5000'
    );
    assert.equal(
      resolveApiBaseUrl('http://localhost:5000', 'preview-123.run.app'),
      ''
    );
    assert.equal(resolveApiBaseUrl('', 'sidboard.vercel.app'), '');
  });

  it('includes valid Vercel SPA rewrite configuration and Render backend service config', () => {
    const vercelConfig = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')
    );
    assert.equal(vercelConfig.buildCommand, 'npm run build');
    assert.equal(vercelConfig.outputDirectory, 'dist');
    assert.ok(
      Array.isArray(vercelConfig.rewrites) &&
        vercelConfig.rewrites.some((r) => r.destination === '/index.html')
    );

    const renderYaml = fs.readFileSync(
      path.resolve(process.cwd(), 'render.yaml'),
      'utf8'
    );
    assert.ok(renderYaml.includes('rootDir: backend'));
    assert.ok(renderYaml.includes('startCommand: npm start'));
    assert.ok(renderYaml.includes('healthCheckPath: /api/health'));
  });
});

const inspectRoundedGeometry = page => page.evaluate(() => {
  const problems = [];
  const matrices = new WeakMap();
  const corners = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'];
  const size = (value, length) => value.endsWith('%') ? parseFloat(value) * length / 100 : parseFloat(value);
  const describe = element => element.id ? '#' + element.id
    : element.localName + [...element.classList].slice(0, 2).map(name => '.' + name).join('');

  function transform(style) {
    const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform);
    if (style.scale === 'none') return matrix;
    const [x, y = x] = style.scale.split(' ').map(value => size(value, 1));
    return new DOMMatrix().scale(x, y).multiply(matrix);
  }

  function cumulativeMatrix(element) {
    if (!element) return new DOMMatrix();
    if (!matrices.has(element)) {
      matrices.set(element, cumulativeMatrix(element.parentElement).multiply(transform(getComputedStyle(element))));
    }
    return matrices.get(element);
  }

  function stretched(matrix) {
    const x = Math.hypot(matrix.m11, matrix.m12, matrix.m13);
    const y = Math.hypot(matrix.m21, matrix.m22, matrix.m23);
    const dot = matrix.m11 * matrix.m21 + matrix.m12 * matrix.m22 + matrix.m13 * matrix.m23;
    return Math.min(x, y) > 0 && (Math.abs(x - y) / Math.max(x, y) > .02 || Math.abs(dot) / (x * y) > .02);
  }

  function inspect(element, style, width, height, matrix, suffix = '') {
    if (!(width > 0 && height > 0) || style.visibility !== 'visible' || Number(style.opacity) === 0) return;
    const radii = corners.map(corner => {
      const [x, y = x] = style['border' + corner + 'Radius'].split(' ');
      return [size(x, width), size(y, height)];
    });
    if (!radii.some(([x, y]) => x > 0 && y > 0)) return;
    const [tl, tr, br, bl] = radii;
    const factor = Math.min(1, width / (tl[0] + tr[0]), width / (bl[0] + br[0]),
      height / (tl[1] + bl[1]), height / (tr[1] + br[1]));
    const rect = element.getBoundingClientRect();
    const bounds = [rect.x, rect.y, rect.width, rect.height].map(value => value.toFixed(1)).join(', ');
    const name = describe(element) + suffix + ' [' + bounds + ']';
    // Lens placement targets intentionally trace an ellipse. They still cannot be scaled unevenly.
    const opticalEllipse = !suffix && element.dataset.roundedShape === 'optical-ellipse'
      && element.querySelector(':scope > svg ellipse');
    for (const [index, [x, y]] of radii.entries()) {
      if (!opticalEllipse && x > 0 && y > 0 && Math.abs(x - y) * factor > 1.5) {
        problems.push(name + ' ' + corners[index] + ' has unequal corner radii');
      }
    }
    if (stretched(matrix)) problems.push(name + ' has rounded corners under a non-uniform scale or skew');
    if (style.backgroundImage === 'none' && style.backgroundColor === 'rgba(0, 0, 0, 0)') return;
    const clips = style.backgroundClip.split(/,\s*/);
    if (!clips.some(clip => clip === 'padding-box' || clip === 'content-box')) return;
    const edges = ['Top', 'Right', 'Bottom', 'Left'].map(edge =>
      parseFloat(style['border' + edge + 'Width']) +
      (clips.includes('content-box') ? parseFloat(style['padding' + edge]) : 0));
    const [top, right, bottom, left] = edges;
    const insets = [[left, top], [right, top], [right, bottom], [left, bottom]];
    for (const [index, [x, y]] of radii.entries()) {
      const rx = Math.max(0, x * factor - insets[index][0]);
      const ry = Math.max(0, y * factor - insets[index][1]);
      if (Math.abs(x - y) < 1 && Math.abs(rx - ry) > 1.5) {
        problems.push(name + ' ' + corners[index] + ' background corner is distorted by clipping (' +
          rx.toFixed(1) + ' × ' + ry.toFixed(1) + ' px)');
      }
    }
  }

  for (const element of document.body.querySelectorAll('*')) {
    if (!(element instanceof HTMLElement) || !element.getClientRects().length) continue;
    const rect = element.getBoundingClientRect();
    if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= innerWidth || rect.top >= innerHeight) continue;
    const matrix = cumulativeMatrix(element);
    inspect(element, getComputedStyle(element), element.offsetWidth, element.offsetHeight, matrix);
    for (const suffix of ['::before', '::after']) {
      const style = getComputedStyle(element, suffix);
      if (style.content === 'none' || style.content === 'normal' || style.display === 'none') continue;
      const dimension = (axis, first, second) => parseFloat(style[axis]) + (style.boxSizing === 'border-box' ? 0 :
        parseFloat(style['padding' + first]) + parseFloat(style['padding' + second]) +
        parseFloat(style['border' + first + 'Width']) + parseFloat(style['border' + second + 'Width']));
      inspect(element, style, dimension('width', 'Left', 'Right'), dimension('height', 'Top', 'Bottom'),
        matrix.multiply(transform(style)), suffix);
    }
  }
  return { problems };
});

module.exports = { inspectRoundedGeometry };

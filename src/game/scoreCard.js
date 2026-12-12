/**
 * Score card image (1080 x 1350, the shape social apps like): the crash photo on top,
 * then the score and run details, drawn on a 2D canvas. No fonts or images to load.
 */
export function makeScoreCard(shot, result, name) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#1d2433');
  grad.addColorStop(1, '#3a1f3d');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // Photo, cropped to fill a 1080 x 640 frame
  const ph = 640;
  if (shot) {
    const scale = Math.max(W / shot.width, ph / shot.height);
    const sw = W / scale;
    const sh = ph / scale;
    g.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, 0, 0, W, ph);
  }
  const fade = g.createLinearGradient(0, ph - 200, 0, ph);
  fade.addColorStop(0, 'rgba(29, 36, 51, 0)');
  fade.addColorStop(1, 'rgba(29, 36, 51, 1)');
  g.fillStyle = fade;
  g.fillRect(0, ph - 200, W, 200);

  const font = (px, weight = 900) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.textAlign = 'center';
  // Title
  g.save();
  g.translate(W / 2, 120);
  g.rotate(-0.05);
  g.font = font(110);
  g.lineWidth = 14;
  g.strokeStyle = '#1d2433';
  g.strokeText('TUK-TUK RUSH', 0, 0);
  g.fillStyle = '#ffcf2e';
  g.fillText('TUK-TUK RUSH', 0, 0);
  g.font = font(44);
  g.lineWidth = 8;
  g.strokeText('B A N G K O K', 0, -92);
  g.fillStyle = '#fffdf5';
  g.fillText('B A N G K O K', 0, -92);
  g.restore();

  g.fillStyle = '#fffdf5';
  g.font = font(40, 800);
  g.fillText(result.title || (result.reason === 'crash' ? 'Crashed!' : 'Out of time!'), W / 2, 700);
  g.font = font(190);
  g.fillText(String(result.score), W / 2, 890);
  g.font = font(36, 800);
  g.fillStyle = '#ffcf2e';
  g.fillText(result.daily ? `Daily challenge ${result.daily}` : (result.isNewBest ? 'NEW PERSONAL BEST!' : 'SCORE'), W / 2, 950);

  const rows = [
    ['Distance', `${Math.floor(result.distance)} m`],
    ['District', result.district],
    ['Close calls', String(result.nearMisses)],
    ['Deliveries', String(result.deliveries)],
  ];
  g.font = font(38, 700);
  rows.forEach(([k, v], i) => {
    const y = 1030 + i * 58;
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255, 253, 245, 0.75)';
    g.fillText(k, 200, y);
    g.textAlign = 'right';
    g.fillStyle = '#fffdf5';
    g.fillText(v, W - 200, y);
  });
  g.textAlign = 'center';
  g.fillStyle = '#9fe8ff';
  g.font = font(40, 800);
  g.fillText(name ? `${name}: can you beat me?` : 'Can you beat me?', W / 2, 1290);
  g.fillStyle = 'rgba(255, 253, 245, 0.6)';
  g.font = font(30, 700);
  g.fillText('tuk-tuk-rush.pages.dev', W / 2, 1330);

  return new Promise((resolve) => c.toBlob((b) => resolve(b), 'image/png'));
}

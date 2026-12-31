// תחנות קרובות מאוד זו לזו: הסימונים שלהן נפלו אחד על השני במפה, ונראה כאילו יש רק תחנה אחת.
// מזיזים אותם קצת זה מזה על המסך (לא במפה עצמה). כשמתקרבים ויש מקום – כל סימון חוזר בדיוק לנקודה שלו.
export function spreadPins(map, markers, gap = 38) {
  const run = () => {
    const at = markers.map((m) => map.project(m.getLngLat()));
    if (at.some((p) => !Number.isFinite(p?.x))) return;
    const to = at.map((p) => ({ x: p.x, y: p.y }));
    for (let round = 0; round < 20; round++) {
      let moved = false;
      for (let i = 0; i < to.length; i++)
        for (let j = i + 1; j < to.length; j++) {
          const dx = to[j].x - to[i].x;
          const dy = to[j].y - to[i].y;
          const d = Math.hypot(dx, dy);
          if (d >= gap - 0.5) continue;
          // בדיוק באותה נקודה – זה לצד זה, הראשונה מימין
          const [ux, uy] = d < 1 ? [-1, 0] : [dx / d, dy / d];
          const push = (gap - d) / 2;
          to[i].x -= ux * push;
          to[i].y -= uy * push;
          to[j].x += ux * push;
          to[j].y += uy * push;
          moved = true;
        }
      if (!moved) break;
    }
    markers.forEach((m, i) => m.setOffset([to[i].x - at[i].x, to[i].y - at[i].y]));
  };
  run();
  map.on('zoom', run);
  map.on('resize', run);
  return () => {
    map.off('zoom', run);
    map.off('resize', run);
  };
}

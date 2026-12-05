'use client';

import { useEffect, useState } from 'react';

/**
 * The fixed photo backdrop (docs/THEME.md "Backdrop"): a lightly blurred photo under a dark shade.
 * Which photo shows is html[data-scene] ('beach' default, 'mountains'), set before paint by
 * SCENE_SCRIPT and changed by <SceneSwitch />. The choice is kept per browser in localStorage.
 */
export type Scene = 'beach' | 'mountains';
export const SCENE_KEY = 'hq-scene';

/** Runs in <head> before first paint so a saved Mountains choice never flashes the beach. */
export const SCENE_SCRIPT = `try{var s=localStorage.getItem('${SCENE_KEY}');if(s==='mountains')document.documentElement.setAttribute('data-scene','mountains')}catch(e){}`;

export function Backdrop() {
  return (
    <>
      <div className="hq-bg" aria-hidden />
      <div className="hq-shade" aria-hidden />
    </>
  );
}

function readScene(): Scene {
  return document.documentElement.getAttribute('data-scene') === 'mountains' ? 'mountains' : 'beach';
}

export function SceneSwitch() {
  const [scene, setScene] = useState<Scene>('beach');
  useEffect(() => setScene(readScene()), []);

  const pick = (s: Scene) => {
    setScene(s);
    if (s === 'mountains') document.documentElement.setAttribute('data-scene', 'mountains');
    else document.documentElement.removeAttribute('data-scene');
    try {
      localStorage.setItem(SCENE_KEY, s);
    } catch {
      // private window or blocked storage: the switch still works for this visit
    }
  };

  return (
    <div className="hq-scene" role="group" aria-label="Backdrop">
      {(['beach', 'mountains'] as const).map((s) => (
        <button key={s} type="button" aria-pressed={scene === s} className={scene === s ? 'on' : undefined} onClick={() => pick(s)}>
          {s === 'beach' ? 'Beach' : 'Mountains'}
        </button>
      ))}
    </div>
  );
}

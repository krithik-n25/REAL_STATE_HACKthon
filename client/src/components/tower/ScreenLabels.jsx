import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// Light-weight 3D labels: plain DOM elements laid over the canvas, moved every frame to the
// screen position of a 3D point. (Replaces drei <Html>, which creates one React root per label.)
//
//   const refs = useLabelRefs();
//   <div style={{position:'relative'}}>
//     <Canvas> ... <LabelProjector items={items} refs={refs} /> </Canvas>
//     <LabelLayer items={items} refs={refs} />
//   </div>
// items: [{ id, position: [x, y, z], content: ReactNode }]

const v = new THREE.Vector3();

export function useLabelRefs() {
  return useRef(new Map());
}

export function LabelProjector({ items, refs }) {
  useFrame(({ camera, size }) => {
    for (const it of items) {
      const el = refs.current.get(it.id);
      if (!el) continue;
      v.set(it.position[0], it.position[1], it.position[2]).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = visible ? '1' : '0';
    }
  });
  return null;
}

export function LabelLayer({ items, refs }) {
  return (
    <div className="label-layer" aria-hidden="true">
      {items.map((it) => (
        <div
          key={it.id}
          className="label-anchor"
          ref={(el) => {
            if (el) refs.current.set(it.id, el);
            else refs.current.delete(it.id);
          }}
        >
          {it.content}
        </div>
      ))}
    </div>
  );
}

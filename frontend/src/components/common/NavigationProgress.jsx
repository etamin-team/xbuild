import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

export function NavigationProgress() {
  const location   = useLocation();
  const [width, setWidth]   = useState(0);
  const [visible, setVisible] = useState(false);
  const rafRef  = useRef(null);
  const timerRef = useRef([]);

  const clear = () => {
    timerRef.current.forEach(clearTimeout);
    timerRef.current = [];
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  };

  useEffect(() => {
    clear();
    setVisible(true);
    setWidth(0);

    rafRef.current = requestAnimationFrame(() => {
      setWidth(30);
      timerRef.current.push(
        setTimeout(() => setWidth(60), 150),
        setTimeout(() => setWidth(80), 400),
        setTimeout(() => {
          setWidth(100);
          timerRef.current.push(
            setTimeout(() => {
              setVisible(false);
              setWidth(0);
            }, 300)
          );
        }, 700)
      );
    });

    return clear;
  }, [location.key]);

  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed left-0 right-0 top-0 z-[9999] h-[3px]">
      <div
        className="h-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.8)] transition-[width] ease-out"
        style={{
          width:              `${width}%`,
          transitionDuration: width === 0 ? '0ms' : width === 100 ? '200ms' : '600ms',
        }}
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';

export default function AnimatedCounter({ value = 0, decimals = 0, prefix = '', suffix = '', duration = 0.7 }) {
  const shouldReduceMotion = useReducedMotion();
  const target = Number(value || 0);
  const [display, setDisplay] = useState(shouldReduceMotion ? target : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      setDisplay(target);
      return undefined;
    }
    const controls = animate(display, target, {
      duration,
      ease: 'easeOut',
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, shouldReduceMotion]);

  const formatted = Number.isFinite(display)
    ? display.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })
    : '0';

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

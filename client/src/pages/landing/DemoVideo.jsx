import { useEffect, useRef, useState } from 'react';

// Parcours animé de l'application (vidéo muette en boucle, ~0,7 Mo). Respecte « réduire les animations » (image fixe),
// ne joue que lorsqu'elle est visible à l'écran, et reste accessible (aucun son, description textuelle).
export default function DemoVideo({ poster, src, alt, className = '' }) {
  const ref = useRef(null);
  const [still, setStill] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const v = ref.current;
    if (still || !v || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play?.().catch(() => {}); else v.pause?.(); }, { threshold: 0.25 });
    io.observe(v);
    return () => io.disconnect();
  }, [still]);

  if (still) return <img src={poster} alt={alt} width="1600" height="1000" fetchpriority="high" className={className} />;
  return (
    <video ref={ref} className={className} poster={poster} muted loop playsInline autoPlay preload="metadata" width="1280" height="800" aria-label={alt} onError={() => setStill(true)}>
      <source src={src} type="video/mp4" />
    </video>
  );
}

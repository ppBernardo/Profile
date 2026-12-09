import { useEffect, useState } from 'react';

/** Texto digitado caractere a caractere, como leitura de terminal. Recomeça quando o texto muda. */
export default function Typed({ text, speed = 22, caret = true }: { text: string; speed?: number; caret?: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const id = window.setInterval(() => {
      setN((v) => {
        if (v >= text.length) {
          window.clearInterval(id);
          return v;
        }
        return v + 1;
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [text, speed]);
  return (
    <span aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
      {caret && (
        <span aria-hidden className={`ml-0.5 inline-block w-[0.5em] text-sith-crimson ${n >= text.length ? 'blink-dot' : ''}`}>
          ▌
        </span>
      )}
    </span>
  );
}

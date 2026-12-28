import { useState } from 'react';
import { Sparkles } from 'lucide-react';

interface GameImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackGradient?: string;
}

export function GameImage({
  src,
  alt,
  className = '',
  fallbackTitle,
  fallbackGradient = 'from-blue-100 via-indigo-100 to-purple-100',
}: GameImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br ${fallbackGradient} p-4 text-center text-indigo-700 ${className}`}
      >
        <Sparkles className="h-8 w-8 opacity-80" aria-hidden="true" />
        <span className="font-display text-sm font-semibold">{fallbackTitle ?? alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

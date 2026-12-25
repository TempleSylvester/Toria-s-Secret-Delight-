import React, { useState } from 'react';
import { CakeSlice } from 'lucide-react';
import { sanitizeExternalUrl } from '../types/site';

interface SafeImageProps {
  src: string | undefined;
  alt: string;
  className?: string;
  containerClassName?: string;
  fallbackLabel?: string;
  loading?: 'lazy' | 'eager';
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = '',
  fallbackLabel,
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = src ? sanitizeExternalUrl(src) : '#';

  if (!src || safeSrc === '#' || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FDE6F0] to-[#F3C1D7] dark:from-[#3D041E] dark:to-[#220915] text-[#6E0B35] dark:text-[#F6CFE0] p-4 text-center ${containerClassName}`}
        role="img"
        aria-label={alt}
      >
        <CakeSlice className="w-8 h-8 opacity-65 mb-2" strokeWidth={1.6} />
        {fallbackLabel && (
          <span className="text-xs font-medium opacity-80 max-w-[160px] leading-snug">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

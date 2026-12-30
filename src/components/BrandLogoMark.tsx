import { useState } from 'react';
import { ASSETS } from '../data/developer';

interface BrandLogoMarkProps {
  className?: string;
}

export function BrandLogoMark({
  className = 'w-5 h-5 sm:w-7 sm:h-7',
}: BrandLogoMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span
        aria-hidden="true"
        className={`${className} inline-flex items-center justify-center bg-[#060A14] border border-[#00D4FF]/80 shadow-[0_0_8px_rgba(0,212,255,0.4)] shrink-0`}
      >
        <svg viewBox="0 0 36 24" className="w-[78%] h-[78%]" aria-hidden="true">
          <polyline
            points="4,5 11,19 18,7 25,19 32,5"
            fill="none"
            stroke="#00D4FF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={ASSETS.brandLogo}
      alt=""
      aria-hidden="true"
      loading="eager"
      decoding="sync"
      onError={() => setImgFailed(true)}
      className={`${className} object-cover border border-[#00D4FF]/65 shadow-[0_0_8px_rgba(0,212,255,0.4)] shrink-0`}
    />
  );
}

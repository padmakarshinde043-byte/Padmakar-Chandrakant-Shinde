import React from 'react';

export const MAHASANGH_PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=in.mahasangh.twa&pcampaignid=web_share';

export const AndroidIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
    className={className}
  >
    {/* Android Robot Head + Antennas in official Android Green (#3DDC84) */}
    <path
      d="M7.6 5.6L6.1 3.2a.55.55 0 0 1 .94-.57l1.55 2.52a7.5 7.5 0 0 1 6.82 0l1.55-2.52a.55.55 0 1 1 .94.57l-1.5 2.4A7.1 7.1 0 0 1 19.5 11H4.5a7.1 7.1 0 0 1 3.1-5.4Z"
      fill="#3DDC84"
    />
    <circle cx="9.2" cy="8.4" r="0.85" fill="#0b1e36" />
    <circle cx="14.8" cy="8.4" r="0.85" fill="#0b1e36" />
    {/* Compact Body & Arms */}
    <rect x="4.5" y="12" width="15" height="7.5" rx="2" fill="#3DDC84" />
    <rect x="1.8" y="12" width="1.9" height="6" rx="0.95" fill="#3DDC84" />
    <rect x="20.3" y="12" width="1.9" height="6" rx="0.95" fill="#3DDC84" />
    <rect x="7.8" y="19.2" width="2.2" height="3" rx="1" fill="#3DDC84" />
    <rect x="14" y="19.2" width="2.2" height="3" rx="1" fill="#3DDC84" />
  </svg>
);

export const PlayStoreTriangleIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
    <path d="M3.6 2.3a1.4 1.4 0 0 0-.6 1.15v17.1c0 .48.23.9.6 1.15l.1.06 9.57-9.57v-.22L3.7 2.24l-.1.06Z" fill="#00D2FF" />
    <path d="M16.46 15.17l-3.19-3.19v-.22l3.19-3.19.07.04 3.78 2.15c1.08.61 1.08 1.61 0 2.23l-3.78 2.15-.07.03Z" fill="#FFBE00" />
    <path d="M16.53 15.13L13.27 11.87 3.6 21.54c.36.38.95.43 1.62.05l11.31-6.46Z" fill="#FF3A44" />
    <path d="M16.53 8.61L5.22 2.15c-.67-.38-1.26-.33-1.62.05l9.67 9.67 3.26-3.26Z" fill="#00F076" />
  </svg>
);

interface AndroidAppLinkProps {
  variant?: 'home-cta' | 'footer';
}

export const AndroidAppLink: React.FC<AndroidAppLinkProps> = ({ variant = 'home-cta' }) => {
  if (variant === 'footer') {
    return (
      <a
        href={MAHASANGH_PLAY_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        title="Google Play Store वरून महासंघाचे अँड्रॉइड ॲप डाऊनलोड करा"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d2140] hover:bg-[#143361] border border-emerald-400/45 hover:border-emerald-300/80 text-emerald-200 hover:text-white font-bold text-[11px] transition-all shadow-xs shrink-0"
      >
        <AndroidIcon className="w-3.5 h-3.5 shrink-0" />
        <span>महासंघ अँड्रॉइड ॲप</span>
        <PlayStoreTriangleIcon className="w-3 h-3 shrink-0" />
      </a>
    );
  }

  return (
    <a
      href={MAHASANGH_PLAY_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      title="Google Play Store वरून महासंघाचे अँड्रॉइड ॲप डाऊनलोड करा"
      className="group inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#0e2d25] via-[#10382e] to-[#0d2b24] hover:from-[#133d32] hover:to-[#154538] border border-emerald-400/60 hover:border-emerald-300 text-white shadow-md transition-all active:scale-98"
    >
      <span className="w-7 h-7 rounded-lg bg-[#091c18] border border-emerald-400/35 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
        <AndroidIcon className="w-4 h-4" />
      </span>
      <span className="flex flex-col leading-tight text-left">
        <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-1">
          <PlayStoreTriangleIcon className="w-2.5 h-2.5 shrink-0" />
          <span>Google Play वर उपलब्ध</span>
        </span>
        <span className="text-xs sm:text-sm font-extrabold text-white">
          अँड्रॉइड ॲप डाऊनलोड करा
        </span>
      </span>
    </a>
  );
};

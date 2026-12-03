import { Link } from 'react-router-dom';

type Props = { showTagline?: boolean; className?: string };

export function BrandLogo({ showTagline = false, className = '' }: Props) {
  return <Link to="/" aria-label="Gather home — browse invitation templates" className={`inline-flex min-h-11 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#81906e] focus-visible:ring-offset-2 ${className}`}>
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-11 w-11 shrink-0">
      <path d="M19 2.5 22.5 14l11.5 3.5-11.5 3.5L19 32.5l-3.5-11.5L4 17.5 15.5 14 19 2.5Z" fill="#81906e" />
      <path d="m37 4 1.8 5.2L44 11l-5.2 1.8L37 18l-1.8-5.2L30 11l5.2-1.8L37 4Z" fill="#9eaa91" />
      <path d="m8 29 1.5 4.5L14 35l-4.5 1.5L8 41l-1.5-4.5L2 35l4.5-1.5L8 29Z" fill="#9eaa91" />
    </svg>
    <span className="flex flex-col items-start leading-none">
      <span className="whitespace-nowrap text-[30px] font-semibold tracking-[-1.7px] text-[#303b36]">gather<span className="ml-1 font-normal text-[#303b36]">.</span></span>
      {showTagline && <span className="mt-1.5 text-[11px] tracking-[.01em] text-[#858b84]">Made for moments.</span>}
    </span>
  </Link>;
}

"use client";

/**
 * Matching monoline puppy illustrations & mini icons for the Trip Workspace,
 * faithful to the user's signature line-art dog style & editorial color palette.
 */

/** Cute monoline puppy peeking over a tiny folded travel map (for Itinerary empty/loading state). */
export function PuppyMapIllustration({
  className = "w-28 h-24",
  wiggling = false,
}: {
  className?: string;
  wiggling?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 140 112"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Soft warm backdrop blob */}
      <ellipse cx="70" cy="72" rx="54" ry="30" fill="#E6F6EC" />
      <circle cx="114" cy="24" r="7" fill="#FFE3B8" />
      <circle cx="24" cy="30" r="4" fill="#F6C8DC" />

      {/* Puppy peeking behind the map */}
      <g className={wiggling ? "dog-tail-wag" : undefined}>
        <path
          d="M42 66 C41 48, 44 31, 51 19 C53 15, 56 16, 58 21 L64 35 L73 32 C73 22, 74 14, 77 11 C80 9, 83 14, 86 24 L91 44 C100 48, 104 54, 102 61 C101 65, 97 68, 92 69"
          fill="#FDFCF9"
          stroke="#181816"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <ellipse cx="83" cy="57" rx="4" ry="2.2" fill="#F6C8DC" />
        <circle cx="74" cy="45" r="2.2" fill="#181816" />
        <circle cx="83" cy="43" r="2.2" fill="#181816" />
        <circle cx="96" cy="56" r="3.8" fill="#181816" />
      </g>

      {/* Folded 3-panel travel map held in front */}
      <path
        d="M28 66 L54 58 L84 67 L110 59 L110 92 L84 100 L54 91 L28 99 Z"
        fill="#FDFCF9"
        stroke="#181816"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path d="M54 58 L54 91" stroke="#E6E1D6" strokeWidth="2" />
      <path d="M84 67 L84 100" stroke="#E6E1D6" strokeWidth="2" />

      {/* Dashed route line & pins on the map */}
      <path
        d="M38 84 Q 56 71, 70 81 T 98 74"
        stroke="#008F44"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />
      <circle cx="38" cy="84" r="3.6" fill="#E45232" />
      <circle cx="98" cy="74" r="3.8" fill="#F0A036" />

      {/* Cute little paws gripping the top edge of the map */}
      <path
        d="M44 63 C44 58, 51 58, 51 63"
        fill="#FDFCF9"
        stroke="#181816"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M88 65 C88 60, 95 60, 95 65"
        fill="#FDFCF9"
        stroke="#181816"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Cute monoline puppy catching a blush-pink postcard / Reel card (for Place Pool empty state). */
export function PuppyReelIllustration({
  className = "w-28 h-24",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 140 112"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <ellipse cx="70" cy="74" rx="52" ry="28" fill="#FFF0E8" />

      {/* Floating Reel / Postcard tile */}
      <g transform="rotate(-8 102 36)">
        <rect
          x="84"
          y="18"
          width="34"
          height="38"
          rx="8"
          fill="#F6C8DC"
          stroke="#181816"
          strokeWidth="2.6"
        />
        <polygon points="97,31 108,37 97,43" fill="#FDFCF9" />
      </g>

      {/* Tiny marigold sparkle */}
      <circle cx="28" cy="34" r="4.5" fill="#F0A036" />
      <circle cx="118" cy="74" r="3.5" fill="#008F44" />

      {/* Monoline puppy looking up happily at the Reel card */}
      <path
        d="M32 94 C31 72, 35 48, 43 32 C45 27, 49 28, 51 34 L57 49 L67 45 C67 34, 68 25, 71 22 C74 19, 77 25, 80 36 L85 57 C95 61, 100 68, 98 76 C97 82, 92 85, 86 87"
        fill="#FDFCF9"
        stroke="#181816"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="77" cy="71" rx="4.2" ry="2.4" fill="#F6C8DC" />
      <circle cx="67" cy="59" r="2.4" fill="#181816" />
      <circle cx="76" cy="56.5" r="2.4" fill="#181816" />
      <circle cx="91" cy="70" r="4" fill="#181816" />
    </svg>
  );
}

/** Tiny inline monoline puppy face badge for AI tips & playful highlights. */
export function PuppyMiniBadge({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="32" cy="32" r="30" fill="#FDFCF9" stroke="#B7E4C9" strokeWidth="2.5" />
      <path
        d="M15 51 C14 37, 17 24, 22 14 C23 11, 26 12, 27 16 L31 27 L38 25 C38 18, 39 12, 41 10 C43 8, 45 12, 47 20 L51 34 C57 37, 60 42, 58 47 C57 50, 54 52, 51 53"
        stroke="#181816"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="38" cy="35" r="1.9" fill="#181816" />
      <circle cx="44" cy="33" r="1.9" fill="#181816" />
      <circle cx="54" cy="44" r="3.2" fill="#00853E" />
    </svg>
  );
}

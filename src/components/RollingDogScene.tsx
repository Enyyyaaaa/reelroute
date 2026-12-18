"use client";

import { useState } from "react";

/** Tiny monoline dog head icon faithful to the user's uploaded line-art puppy, for the top-left navbar. */
export function LineDogMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
    >
      <rect width="100" height="100" rx="22" fill="#00853E" />
      <path
        d="M22 86 C20 62, 24 38, 32 21 C34 16, 38 17, 41 24 L48 43 L59 39 C59 27, 60 17, 63 14 C66 11, 69 17, 73 30 L79 53 C90 58, 95 66, 93 74 C92 79, 87 82, 82 84"
        stroke="#FFFFFF"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="59" cy="54" r="3" fill="#FFFFFF" />
      <circle cx="69" cy="51" r="3" fill="#FFFFFF" />
      <circle cx="87" cy="69" r="5.2" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Interactive monoline puppy rolling cheerfully on a Kelly-Green meadow hill.
 * Clicking/tapping gives the puppy an extra happy bounce & floating heart.
 */
export default function RollingDogScene() {
  const [burstCount, setBurstCount] = useState(0);

  return (
    <div className="relative flex flex-col items-center select-none">
      <button
        type="button"
        onClick={() => setBurstCount((c) => c + 1)}
        aria-label="點一下讓線條小狗開心翻滾"
        title="點一下陪小狗翻滾"
        className="group relative w-[320px] sm:w-[370px] h-[168px] sm:h-[184px] rounded-[28px] overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00853E] focus-visible:outline-offset-4 bg-[#FDFCF9]"
      >
        <svg
          viewBox="0 0 360 180"
          className="w-full h-full block"
          fill="none"
          role="img"
          aria-label="線條小狗在綠色草地上翻滾的動畫"
        >
          {/* Soft editorial warm-apricot sun disc in upper corner */}
          <circle cx="304" cy="36" r="18" fill="#FFE3B8" />
          <circle cx="304" cy="36" r="11" fill="#F0A036" />

          {/* Tiny floating blush & marigold breeze dots */}
          <circle cx="58" cy="34" r="3.5" fill="#F6C8DC" className="dog-breeze-1" />
          <circle cx="242" cy="26" r="2.8" fill="#E45232" className="dog-breeze-2" />
          <circle cx="152" cy="22" r="2.5" fill="#F0A036" className="dog-breeze-1" />

          {/* Back gentle sage meadow mound */}
          <path
            d="M-10 148 Q 95 108, 210 132 T 375 124 L 375 190 L -10 190 Z"
            fill="#C7EBD4"
          />

          {/* Main Kelly Green rolling meadow hill */}
          <path
            d="M-10 140 Q 175 104, 370 138 L 370 190 L -10 190 Z"
            fill="#008F44"
          />

          {/* Swaying white/mint grass tufts along the hill */}
          <g
            stroke="#E6F6EC"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="grass-sway-left"
          >
            <path d="M48 148 Q 45 138, 40 133" />
            <path d="M52 149 Q 53 137, 56 131" />
          </g>
          <g
            stroke="#E6F6EC"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="grass-sway-right"
          >
            <path d="M306 146 Q 303 136, 299 131" />
            <path d="M311 147 Q 313 137, 317 132" />
          </g>
          <g
            stroke="#B7E4C9"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="grass-sway-mid"
          >
            <path d="M180 154 Q 178 146, 174 142" />
            <path d="M185 155 Q 186 146, 189 141" />
          </g>

          {/* Editorial tiny wildflowers in Blush Pink, Marigold, and Vermilion */}
          <g>
            <circle cx="78" cy="156" r="4.2" fill="#F6C8DC" />
            <circle cx="78" cy="156" r="1.5" fill="#FDFCF9" />
            <circle cx="272" cy="154" r="4" fill="#F0A036" />
            <circle cx="272" cy="154" r="1.4" fill="#FDFCF9" />
            <circle cx="132" cy="160" r="3.4" fill="#E45232" />
            <circle cx="228" cy="161" r="3.6" fill="#F6C8DC" />
          </g>

          {/* Soft ground shadow tracking the puppy as it rolls across the grass */}
          <ellipse
            cx="110"
            cy="132"
            rx="34"
            ry="7"
            fill="#006830"
            fillOpacity="0.4"
            className="dog-shadow-track"
          />

          {/* Motion puffs kicked up during the tumble */}
          <g className="dog-puff-a" stroke="#FDFCF9" strokeWidth="2.4" strokeLinecap="round">
            <path d="M148 124 Q 142 118, 134 120" />
            <circle cx="128" cy="124" r="2.2" fill="#F6C8DC" stroke="none" />
          </g>
          <g className="dog-puff-b" stroke="#FDFCF9" strokeWidth="2.4" strokeLinecap="round">
            <path d="M212 122 Q 218 116, 226 118" />
            <circle cx="232" cy="122" r="2.2" fill="#FFE3B8" stroke="none" />
          </g>

          {/* Rolling Line-Art Puppy Group (translates across meadow + somersaults) */}
          <g className="dog-roll-travel">
            <g className="dog-roll-spin">
              {/* Cute curled wagging tail */}
              <path
                d="M-36 10 C-46 6, -48 -5, -40 -9"
                stroke="#181816"
                strokeWidth="3.4"
                strokeLinecap="round"
                className="dog-tail-wag"
              />

              {/* Stubby kicking hind & front paws (monoline rounded arcs) */}
              <path
                d="M-24 22 C-24 30, -17 31, -15 24"
                fill="#FDFCF9"
                stroke="#181816"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M12 22 C13 30, 20 30, 21 23"
                fill="#FDFCF9"
                stroke="#181816"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Continuous minimal body + iconic head silhouette from the user's reference drawing */}
              <path
                d="M-34 12
                   C-35 -2, -26 -10, -14 -10
                   C-14 -24, -10 -37, -4 -44
                   C-2 -47, 1 -46, 3 -40
                   L 9 -25
                   L 18 -28
                   C 18 -38, 19 -46, 22 -49
                   C 24 -51, 27 -46, 30 -35
                   L 35 -16
                   C 45 -12, 50 -5, 48 3
                   C 47 9, 41 13, 35 14
                   C 31 23, 18 25, 2 24
                   C -18 24, -33 22, -34 12 Z"
                fill="#FDFCF9"
                stroke="#181816"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Tiny blush cheek for subtle warmth */}
              <ellipse
                cx="26"
                cy="-2"
                rx="4.2"
                ry="2.5"
                fill="#F6C8DC"
                fillOpacity="0.85"
              />

              {/* Iconic slanted two-dot eyes */}
              <circle cx="18" cy="-14" r="2.4" fill="#181816" />
              <circle cx="27" cy="-16.5" r="2.4" fill="#181816" />

              {/* Iconic chunky round dot nose at snout tip */}
              <circle cx="42" cy="-2" r="4.3" fill="#181816" />
            </g>
          </g>

          {/* Interactive heart burst when user clicks the puppy */}
          {burstCount > 0 && (
            <g key={burstCount} className="dog-heart-burst">
              <path
                d="M180 62 C180 57, 173 54, 170 59 C167 54, 160 57, 160 62 C160 69, 170 75, 170 75 C170 75, 180 69, 180 62 Z"
                fill="#E45232"
              />
              <circle cx="194" cy="54" r="3.2" fill="#F6C8DC" />
              <circle cx="148" cy="56" r="2.6" fill="#F0A036" />
            </g>
          )}
        </svg>
      </button>
    </div>
  );
}

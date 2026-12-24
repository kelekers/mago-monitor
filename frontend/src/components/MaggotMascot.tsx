interface MaggotMascotProps {
  mood?: "happy" | "warm" | "sleepy";
  className?: string;
}

/**
 * Friendly illustrated Magobox mascot (cute maggot resting on fresh leaves).
 * Pure inline SVG for instant load on rural mobile connections and crisp scaling.
 */
export function MaggotMascot({
  mood = "happy",
  className = "w-28 h-20",
}: MaggotMascotProps) {
  return (
    <svg
      viewBox="0 0 160 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Decorative cheerful spark lines */}
      {mood === "happy" && (
        <g stroke="#5BA84B" strokeWidth="3.2" strokeLinecap="round">
          <path d="M22 46L10 38" />
          <path d="M29 33L22 21" />
        </g>
      )}
      {mood === "warm" && (
        <g>
          {/* Little blue sweat drop for warm/warning state */}
          <path
            d="M27 32C27 32 21 40 21 44.5C21 47.8 23.7 50.5 27 50.5C30.3 50.5 33 47.8 33 44.5C33 40 27 32 27 32Z"
            fill="#38BDF8"
            stroke="#0284C7"
            strokeWidth="2"
          />
        </g>
      )}
      {mood === "sleepy" && (
        <g
          fill="#64748B"
          fontFamily="system-ui, sans-serif"
          fontWeight="800"
        >
          <text x="14" y="34" fontSize="14">
            z
          </text>
          <text x="24" y="23" fontSize="11">
            z
          </text>
        </g>
      )}

      {/* Back dark leaf */}
      <path
        d="M95 58C106 32 132 16 150 18C149 42 138 66 112 78C98 84 88 73 95 58Z"
        fill="#66B04E"
      />
      <path
        d="M144 24C131 39 116 53 102 68"
        stroke="#4B8E38"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Front main fresh green leaf */}
      <path
        d="M36 96C48 63 82 47 124 46C138 46 150 51 155 59C143 85 114 103 73 104C56 104 44 101 36 96Z"
        fill="#7CC355"
      />
      {/* Leaf highlight vein */}
      <path
        d="M46 95C76 79 109 68 148 60"
        stroke="#579E3B"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M84 79L94 65"
        stroke="#579E3B"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M111 70L120 58"
        stroke="#579E3B"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Soft ground shadow under maggot */}
      <ellipse cx="90" cy="83" rx="41" ry="11" fill="#4B8E38" fillOpacity="0.32" />

      {/* Cute segmented maggot body (tail to head) */}
      {/* Tail segment */}
      <ellipse
        cx="124"
        cy="69"
        rx="12"
        ry="11"
        transform="rotate(14 124 69)"
        fill="#F4E7C8"
        stroke="#6B4C35"
        strokeWidth="2.6"
      />
      {/* Segment 4 */}
      <ellipse
        cx="113"
        cy="63"
        rx="15"
        ry="14.5"
        transform="rotate(18 113 63)"
        fill="#F8EED6"
        stroke="#6B4C35"
        strokeWidth="2.6"
      />
      {/* Segment 3 */}
      <ellipse
        cx="99"
        cy="55"
        rx="17"
        ry="16.5"
        transform="rotate(20 99 55)"
        fill="#FCF4E2"
        stroke="#6B4C35"
        strokeWidth="2.6"
      />
      {/* Segment 2 */}
      <ellipse
        cx="84"
        cy="47"
        rx="18"
        ry="17.5"
        transform="rotate(18 84 47)"
        fill="#FFF9EC"
        stroke="#6B4C35"
        strokeWidth="2.6"
      />

      {/* Head */}
      <ellipse
        cx="68"
        cy="40"
        rx="18.5"
        ry="17.5"
        transform="rotate(8 68 40)"
        fill="#FFFDF6"
        stroke="#6B4C35"
        strokeWidth="2.6"
      />

      {/* Subtle warm cream belly shading */}
      <path
        d="M66 56C81 66 104 75 123 76"
        stroke="#E6D2AC"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Soft rosy cheeks */}
      <ellipse cx="56" cy="45" rx="3.8" ry="2.3" fill="#FCA5A5" opacity="0.7" />
      <ellipse cx="74" cy="47" rx="3.8" ry="2.3" fill="#FCA5A5" opacity="0.7" />

      {/* Facial expression by mood */}
      {mood === "sleepy" ? (
        <g stroke="#4A3425" strokeWidth="2.4" strokeLinecap="round">
          <path d="M56 38C58 40 60 40 62 38" />
          <path d="M69 39C71 41 73 41 75 39" />
          <circle cx="65" cy="45" r="2.2" fill="#4A3425" stroke="none" />
        </g>
      ) : (
        <>
          {/* Cute round eyes with sparkle */}
          <circle cx="59" cy="38" r="2.9" fill="#4A3425" />
          <circle cx="58.1" cy="37" r="0.9" fill="#FFFFFF" />
          <circle cx="72" cy="39.5" r="2.9" fill="#4A3425" />
          <circle cx="71.1" cy="38.5" r="0.9" fill="#FFFFFF" />

          {mood === "warm" ? (
            /* Slightly worried/warm tiny mouth */
            <path
              d="M62 47.5C64 45.5 67 45.5 69 47.5"
              stroke="#4A3425"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
          ) : (
            /* Cheerful gentle smile */
            <path
              d="M61.5 45.2C63.8 48.2 67.4 48.2 69.5 45.5"
              stroke="#4A3425"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          )}
        </>
      )}
    </svg>
  );
}

/**
 * Clean Magobox sprout-in-box emblem for header & section identity.
 */
export function MagoboxEmblem({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Sprout leaves */}
      <path
        d="M16 15C16 9.5 11.5 6 6.5 6.5C6.8 11.5 10.5 15 16 15Z"
        fill="#B7F0B1"
      />
      <path
        d="M16 15C16 9.5 20.5 6 25.5 6.5C25.2 11.5 21.5 15 16 15Z"
        fill="#FFFFFF"
      />
      <path
        d="M16 14V25"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Subtle Magobox tray smile base */}
      <path
        d="M8 21.5C8 24.5 11.2 26.5 16 26.5C20.8 26.5 24 24.5 24 21.5"
        stroke="#B7F0B1"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface MaggotCircleIconProps {
  variant?:
    | "hatchery"
    | "feeding"
    | "needs_feed"
    | "harvest_ready"
    | "overdue"
    | "empty";
  className?: string;
}

/**
 * Cute circular maggot illustration for Boks cycle cards.
 */
export function MaggotCircleIcon({
  variant = "feeding",
  className = "w-14 h-14",
}: MaggotCircleIconProps) {
  const palette = {
    hatchery: {
      circleBg: "#DFF1FE",
      badgeBg: "#0284C7",
      bodyFill: "#FFFDF5",
      bodyMid: "#F7ECD2",
    },
    feeding: {
      circleBg: "#E3F5E9",
      badgeBg: "#186F3D",
      bodyFill: "#FFFDF5",
      bodyMid: "#F7ECD2",
    },
    needs_feed: {
      circleBg: "#FFE4DB",
      badgeBg: "#DC4C26",
      bodyFill: "#FFFDF6",
      bodyMid: "#F7E4D0",
    },
    harvest_ready: {
      circleBg: "#DBEAFE",
      badgeBg: "#2563EB",
      bodyFill: "#FFFDF4",
      bodyMid: "#F5E5B8",
    },
    overdue: {
      circleBg: "#FEE2E2",
      badgeBg: "#D92D20",
      bodyFill: "#FFF9F0",
      bodyMid: "#F5DEC8",
    },
    empty: {
      circleBg: "#EDF2EE",
      badgeBg: "#94A3B8",
      bodyFill: "#F8FAFC",
      bodyMid: "#E2E8F0",
    },
  }[variant];

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Pastel Circle Background */}
      <circle cx="32" cy="32" r="28" fill={palette.circleBg} />

      {variant === "empty" ? (
        /* Gentle empty box/plus mark */
        <g>
          <rect
            x="19"
            y="22"
            width="26"
            height="20"
            rx="7"
            fill="#FFFFFF"
            stroke="#8DA296"
            strokeWidth="2.2"
            strokeDasharray="4 3"
          />
          <path
            d="M32 27.5V36.5M27.5 32H36.5"
            stroke="#186F3D"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      ) : (
        /* Cute segmented maggot */
        <g>
          {/* Soft shadow */}
          <ellipse
            cx="32"
            cy="43"
            rx="17"
            ry="4.5"
            fill="#14291E"
            fillOpacity="0.09"
          />
          {/* Tail */}
          <ellipse
            cx="45.5"
            cy="37.5"
            rx="5.5"
            ry="5"
            transform="rotate(14 45.5 37.5)"
            fill={palette.bodyMid}
            stroke="#73533B"
            strokeWidth="2"
          />
          {/* Mid 2 */}
          <ellipse
            cx="38.5"
            cy="34.5"
            rx="7"
            ry="6.6"
            transform="rotate(16 38.5 34.5)"
            fill={palette.bodyMid}
            stroke="#73533B"
            strokeWidth="2"
          />
          {/* Mid 1 */}
          <ellipse
            cx="30.5"
            cy="31"
            rx="7.8"
            ry="7.4"
            transform="rotate(14 30.5 31)"
            fill={palette.bodyFill}
            stroke="#73533B"
            strokeWidth="2"
          />
          {/* Head */}
          <ellipse
            cx="22"
            cy="28"
            rx="8.2"
            ry="7.6"
            transform="rotate(8 22 28)"
            fill="#FFFFFF"
            stroke="#73533B"
            strokeWidth="2"
          />
          {/* Cute eyes & cheeks */}
          <circle cx="18.8" cy="27.2" r="1.4" fill="#4A3425" />
          <circle cx="24" cy="28" r="1.4" fill="#4A3425" />
          <ellipse cx="17" cy="30.2" rx="1.8" ry="1.1" fill="#FCA5A5" opacity="0.75" />
          <path
            d="M19.8 30.8C20.8 32 22.3 32 23.3 30.8"
            stroke="#4A3425"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Corner status badge */}
      {variant !== "empty" && (
        <g>
          <circle
            cx="50"
            cy="15"
            r="9"
            fill={palette.badgeBg}
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          {variant === "overdue" || variant === "needs_feed" ? (
            <path
              d="M50 11.2V15.5M50 18.6H50.01"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M46.4 15.2L48.9 17.7L53.8 12.6"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>
      )}
    </svg>
  );
}


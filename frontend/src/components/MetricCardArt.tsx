import { useId } from "react";

export type TempArtTone = "optimal" | "warm" | "hot" | "cold" | "neutral";
export type HumidityArtTone = "optimal" | "wet" | "dry" | "neutral";

interface TemperatureCardArtProps {
  tone: TempArtTone;
  className?: string;
}

const TEMP_PALETTES: Record<
  TempArtTone,
  {
    waveBack: string;
    waveFront: string;
    glassTop: string;
    glassBottom: string;
    glassStroke: string;
    track: string;
    mercuryTop: string;
    mercuryBottom: string;
    bulbGlow: string;
    tick: string;
    accent: string;
    mercuryY: number;
  }
> = {
  optimal: {
    waveBack: "#DFF2E5",
    waveFront: "#BCE3C9",
    glassTop: "#FFFFFF",
    glassBottom: "#E7F6EC",
    glassStroke: "#8EC8A3",
    track: "#D8EFE0",
    mercuryTop: "#34A863",
    mercuryBottom: "#176B39",
    bulbGlow: "#86D9A5",
    tick: "#73B48B",
    accent: "#40A96B",
    mercuryY: 56,
  },
  warm: {
    waveBack: "#FEF2D2",
    waveFront: "#FCE09B",
    glassTop: "#FFFFFF",
    glassBottom: "#FFF6E0",
    glassStroke: "#E5B45B",
    track: "#FDEAC0",
    mercuryTop: "#F59E0B",
    mercuryBottom: "#C25E03",
    bulbGlow: "#FCD34D",
    tick: "#D4953A",
    accent: "#E58A0A",
    mercuryY: 47,
  },
  hot: {
    waveBack: "#FDE4E1",
    waveFront: "#FAC3BC",
    glassTop: "#FFFFFF",
    glassBottom: "#FFF0EE",
    glassStroke: "#EB968C",
    track: "#FBD5D0",
    mercuryTop: "#F04438",
    mercuryBottom: "#B42318",
    bulbGlow: "#FCA5A5",
    tick: "#DA746A",
    accent: "#E53935",
    mercuryY: 39,
  },
  cold: {
    waveBack: "#E0F2FE",
    waveFront: "#BAE2FC",
    glassTop: "#FFFFFF",
    glassBottom: "#EEF8FF",
    glassStroke: "#7CC4F2",
    track: "#D3EDFD",
    mercuryTop: "#38BDF8",
    mercuryBottom: "#0369A1",
    bulbGlow: "#7DD3FC",
    tick: "#5CAEE3",
    accent: "#0EA5E9",
    mercuryY: 66,
  },
  neutral: {
    waveBack: "#E9F1EC",
    waveFront: "#D4E4DA",
    glassTop: "#FFFFFF",
    glassBottom: "#F2F7F4",
    glassStroke: "#9DB7A8",
    track: "#E2ECE6",
    mercuryTop: "#7A9A87",
    mercuryBottom: "#4E6E5B",
    bulbGlow: "#B6CFC0",
    tick: "#8BA696",
    accent: "#7A9A87",
    mercuryY: 60,
  },
};

/**
 * Stylized frosted-glass thermometer artwork nestled in the bottom-right corner.
 */
export function TemperatureCardArt({
  tone,
  className = "",
}: TemperatureCardArtProps) {
  const uid = useId().replace(/:/g, "");
  const p = TEMP_PALETTES[tone];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient
          id={`${uid}-wb`}
          x1="28"
          y1="44"
          x2="116"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.waveBack} stopOpacity="0.22" />
          <stop offset="100%" stopColor={p.waveBack} stopOpacity="0.82" />
        </linearGradient>
        <linearGradient
          id={`${uid}-wf`}
          x1="56"
          y1="66"
          x2="120"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.waveFront} stopOpacity="0.26" />
          <stop offset="100%" stopColor={p.waveFront} stopOpacity="0.72" />
        </linearGradient>
        <linearGradient
          id={`${uid}-glass`}
          x1="68"
          y1="26"
          x2="96"
          y2="108"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.glassTop} stopOpacity="0.96" />
          <stop offset="100%" stopColor={p.glassBottom} stopOpacity="0.88" />
        </linearGradient>
        <linearGradient
          id={`${uid}-merc`}
          x1="82"
          y1="38"
          x2="82"
          y2="106"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.mercuryTop} />
          <stop offset="100%" stopColor={p.mercuryBottom} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={p.bulbGlow} stopOpacity="0.48" />
          <stop offset="100%" stopColor={p.bulbGlow} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft layered organic corner waves */}
      <path
        d="M22 120C38 82 74 52 120 32V120H22Z"
        fill={`url(#${uid}-wb)`}
      />
      <path
        d="M52 120C68 92 92 74 120 62V120H52Z"
        fill={`url(#${uid}-wf)`}
      />

      {/* Atmospheric tone accent top-left of capsule */}
      {tone === "hot" || tone === "warm" ? (
        <g
          stroke={p.accent}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.62"
        >
          <path d="M51 54C49 49 52 45 50 40" />
          <path d="M59 47C57 43 60 39 58 35" />
        </g>
      ) : tone === "cold" ? (
        <g fill={p.accent} opacity="0.6">
          <path d="M55 39L56.7 43.3L61 45L56.7 46.7L55 51L53.3 46.7L49 45L53.3 43.3L55 39Z" />
          <circle cx="46" cy="57" r="2.2" />
        </g>
      ) : (
        <g fill={p.accent} opacity="0.48">
          <circle cx="53" cy="46" r="3" />
          <circle cx="46" cy="56" r="1.9" />
        </g>
      )}

      {/* Stylized gently-tilted glass thermometer */}
      <g transform="rotate(-10 82 82)">
        {/* Soft radiant halo behind bulb */}
        <circle cx="82" cy="92" r="24" fill={`url(#${uid}-glow)`} />

        {/* Frosted capsule outer silhouette */}
        <path
          d="M72 38A10 10 0 0 1 92 38V77A18 18 0 1 1 72 77Z"
          fill={`url(#${uid}-glass)`}
          stroke={p.glassStroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Inner thermometer channel */}
        <rect x="78.5" y="38" width="7" height="44" rx="3.5" fill={p.track} />

        {/* Dynamic mercury column & bulb */}
        <rect
          x="78.5"
          y={p.mercuryY}
          width="7"
          height={92 - p.mercuryY}
          rx="3.5"
          fill={`url(#${uid}-merc)`}
        />
        <circle cx="82" cy="92" r="11.5" fill={`url(#${uid}-merc)`} />

        {/* Crisp specular highlights */}
        <rect
          x="75"
          y="39"
          width="2.2"
          height="30"
          rx="1.1"
          fill="#FFFFFF"
          fillOpacity="0.82"
        />
        <path
          d="M75.5 89.5A7.4 7.4 0 0 1 80.5 84.8"
          stroke="#FFFFFF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeOpacity="0.84"
        />
        <circle cx="75.2" cy="94.5" r="1.4" fill="#FFFFFF" fillOpacity="0.65" />

        {/* Minimal scale tick marks */}
        <g
          stroke={p.tick}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.72"
        >
          <line x1="97" y1="43" x2="104" y2="43" />
          <line x1="97" y1="52" x2="102" y2="52" />
          <line x1="97" y1="61" x2="104" y2="61" />
          <line x1="97" y1="70" x2="102" y2="70" />
        </g>
      </g>
    </svg>
  );
}

interface HumidityCardArtProps {
  tone: HumidityArtTone;
  className?: string;
}

const HUMIDITY_PALETTES: Record<
  HumidityArtTone,
  {
    waveBack: string;
    waveFront: string;
    dropLight: string;
    dropMid: string;
    dropDeep: string;
    dropStroke: string;
    miniLight: string;
    miniDeep: string;
    ripple: string;
  }
> = {
  optimal: {
    waveBack: "#DCF2F4",
    waveFront: "#B7E3E7",
    dropLight: "#7AD7DF",
    dropMid: "#2CA8B6",
    dropDeep: "#0E7490",
    dropStroke: "#52BECA",
    miniLight: "#A6E5EA",
    miniDeep: "#259AA8",
    ripple: "#45B5C2",
  },
  wet: {
    waveBack: "#DCF0FE",
    waveFront: "#B5DDFB",
    dropLight: "#72C8FA",
    dropMid: "#1E97E6",
    dropDeep: "#0369A1",
    dropStroke: "#4EB5F5",
    miniLight: "#A2DBFD",
    miniDeep: "#1B88D4",
    ripple: "#38A3EC",
  },
  dry: {
    waveBack: "#FEF1D4",
    waveFront: "#FADE9D",
    dropLight: "#FBD37A",
    dropMid: "#E59819",
    dropDeep: "#B45309",
    dropStroke: "#EDB242",
    miniLight: "#FDE2A4",
    miniDeep: "#D9820B",
    ripple: "#E09A24",
  },
  neutral: {
    waveBack: "#E8F1F2",
    waveFront: "#CFE1E4",
    dropLight: "#A8C6CB",
    dropMid: "#6F99A0",
    dropDeep: "#4B7279",
    dropStroke: "#8CB2B8",
    miniLight: "#C3D9DC",
    miniDeep: "#6D949B",
    ripple: "#7FA4AA",
  },
};

/**
 * Stylized sculptural dual water-droplet artwork nestled in the bottom-right corner.
 */
export function HumidityCardArt({
  tone,
  className = "",
}: HumidityCardArtProps) {
  const uid = useId().replace(/:/g, "");
  const p = HUMIDITY_PALETTES[tone];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient
          id={`${uid}-wb`}
          x1="24"
          y1="44"
          x2="116"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.waveBack} stopOpacity="0.22" />
          <stop offset="100%" stopColor={p.waveBack} stopOpacity="0.86" />
        </linearGradient>
        <linearGradient
          id={`${uid}-wf`}
          x1="54"
          y1="66"
          x2="120"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.waveFront} stopOpacity="0.28" />
          <stop offset="100%" stopColor={p.waveFront} stopOpacity="0.74" />
        </linearGradient>
        <linearGradient
          id={`${uid}-main`}
          x1="64"
          y1="38"
          x2="100"
          y2="104"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.dropLight} stopOpacity="0.92" />
          <stop offset="52%" stopColor={p.dropMid} stopOpacity="0.88" />
          <stop offset="100%" stopColor={p.dropDeep} stopOpacity="0.94" />
        </linearGradient>
        <linearGradient
          id={`${uid}-mini`}
          x1="46"
          y1="44"
          x2="62"
          y2="71"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={p.miniLight} stopOpacity="0.92" />
          <stop offset="100%" stopColor={p.miniDeep} stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {/* Soft layered aqua mist corner waves */}
      <path
        d="M20 120C38 82 74 52 120 32V120H20Z"
        fill={`url(#${uid}-wb)`}
      />
      <path
        d="M52 120C68 92 92 74 120 62V120H52Z"
        fill={`url(#${uid}-wf)`}
      />

      {/* Subtle water surface ripple arcs */}
      <ellipse
        cx="84"
        cy="106"
        rx="24"
        ry="5.5"
        fill={p.ripple}
        fillOpacity="0.16"
      />
      <path
        d="M58 106C64 111.5 74 113.5 85 113.5C95.5 113.5 104 111.5 109.5 107.5"
        stroke={p.ripple}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />

      {/* Companion smaller floating droplet (upper-left) */}
      <path
        d="M54 44C54 44 45 55 45 61.2C45 66.2 49 70.2 54 70.2C59 70.2 63 66.2 63 61.2C63 55 54 44 54 44Z"
        fill={`url(#${uid}-mini)`}
        stroke="#FFFFFF"
        strokeWidth="1.4"
        strokeOpacity="0.72"
      />
      <path
        d="M49.2 61C49.2 63.8 51.1 66 53.7 66.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.82"
      />

      {/* Tiny glistening dew accent */}
      {tone !== "dry" && (
        <circle
          cx="105"
          cy="49"
          r="3.2"
          fill={p.dropLight}
          fillOpacity="0.72"
        />
      )}

      {/* Main sculptural water droplet */}
      <path
        d="M84 37C84 37 61 64 61 79.8C61 92.6 71.3 103 84 103C96.7 103 107 92.6 107 79.8C107 64 84 37 84 37Z"
        fill={`url(#${uid}-main)`}
        stroke={p.dropStroke}
        strokeWidth="1.5"
        strokeOpacity="0.55"
      />

      {/* Luminous inner caustic rim at lower-right */}
      <path
        d="M86 98.2C94.5 97.4 101.2 90.8 102.2 82.5"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeOpacity="0.34"
      />

      {/* Crisp glossy specular highlight on left curve */}
      <path
        d="M70 79.5C70 86.8 75.2 92.6 82 93.8"
        stroke="#FFFFFF"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeOpacity="0.86"
      />
      <circle cx="71.6" cy="71.5" r="2.2" fill="#FFFFFF" fillOpacity="0.82" />
    </svg>
  );
}

/**
 * Stylized botanical BSF maggot resting on a fresh leaf for the Maggot harvest card.
 */
export function MaggotCardArt({ className = "" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient
          id={`${uid}-wb`}
          x1="22"
          y1="42"
          x2="118"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#DCF1E3" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#C4E7D0" stopOpacity="0.84" />
        </linearGradient>
        <linearGradient
          id={`${uid}-wf`}
          x1="54"
          y1="66"
          x2="120"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#B8E1C6" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#9BD4AF" stopOpacity="0.68" />
        </linearGradient>
        <linearGradient
          id={`${uid}-leaf`}
          x1="36"
          y1="102"
          x2="112"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#6EC17E" />
          <stop offset="55%" stopColor="#43A35F" />
          <stop offset="100%" stopColor="#267D44" />
        </linearGradient>
        <linearGradient
          id={`${uid}-body-back`}
          x1="82"
          y1="62"
          x2="104"
          y2="88"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFF7E2" />
          <stop offset="100%" stopColor="#EBD6A7" />
        </linearGradient>
        <linearGradient
          id={`${uid}-body-front`}
          x1="50"
          y1="52"
          x2="78"
          y2="84"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="100%" stopColor="#F5E5BE" />
        </linearGradient>
      </defs>

      {/* Soft layered emerald corner waves */}
      <path
        d="M18 120C36 82 72 52 120 32V120H18Z"
        fill={`url(#${uid}-wb)`}
      />
      <path
        d="M50 120C66 92 92 74 120 62V120H50Z"
        fill={`url(#${uid}-wf)`}
      />

      {/* Subtle botanical sparkle accents */}
      <circle cx="96" cy="40" r="2.6" fill="#4AA96B" fillOpacity="0.5" />
      <circle cx="105" cy="46" r="1.7" fill="#6EC17E" fillOpacity="0.58" />

      {/* Lush stylized cradling leaf */}
      <path
        d="M36 104C46 76 74 58 113 54C106 84 84 106 49 110C42 110.5 37.5 108 36 104Z"
        fill={`url(#${uid}-leaf)`}
        fillOpacity="0.88"
      />
      {/* Leaf central midrib & subtle side veins */}
      <path
        d="M44 103C66 86 87 72 108 59"
        stroke="#DDF5E4"
        strokeWidth="2"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />
      <path
        d="M74 83L81 71"
        stroke="#DDF5E4"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />

      {/* Soft ground shadow on leaf beneath maggot */}
      <ellipse
        cx="78"
        cy="86"
        rx="25"
        ry="7.5"
        transform="rotate(-10 78 86)"
        fill="#134E29"
        fillOpacity="0.2"
      />

      {/* Stylized plump segmented BSF maggot */}
      <g stroke="#7A6248" strokeWidth="1.75" strokeLinejoin="round">
        {/* Tail segment */}
        <ellipse
          cx="98"
          cy="79"
          rx="8.5"
          ry="7.6"
          transform="rotate(14 98 79)"
          fill={`url(#${uid}-body-back)`}
        />
        {/* Segment 4 */}
        <ellipse
          cx="90"
          cy="75"
          rx="10.8"
          ry="9.8"
          transform="rotate(16 90 75)"
          fill={`url(#${uid}-body-back)`}
        />
        {/* Segment 3 */}
        <ellipse
          cx="80"
          cy="70"
          rx="12.2"
          ry="11.2"
          transform="rotate(15 80 70)"
          fill={`url(#${uid}-body-front)`}
        />
        {/* Segment 2 */}
        <ellipse
          cx="68"
          cy="66"
          rx="12.8"
          ry="11.8"
          transform="rotate(11 68 66)"
          fill={`url(#${uid}-body-front)`}
        />
        {/* Head */}
        <ellipse
          cx="56"
          cy="64"
          rx="12.2"
          ry="11.4"
          transform="rotate(5 56 64)"
          fill="#FFFDF8"
        />
      </g>

      {/* Soft glossy top specular ridge across segments */}
      <path
        d="M54 57C64 56 76 59 88 66"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.82"
      />

      {/* Minimal friendly maggot face */}
      <ellipse
        cx="49.5"
        cy="67.5"
        rx="2.3"
        ry="1.4"
        fill="#FCA5A5"
        fillOpacity="0.72"
      />
      <ellipse
        cx="60.5"
        cy="68.5"
        rx="2.3"
        ry="1.4"
        fill="#FCA5A5"
        fillOpacity="0.72"
      />
      <circle cx="51.2" cy="63.5" r="1.8" fill="#4A3425" />
      <circle cx="50.6" cy="62.9" r="0.6" fill="#FFFFFF" />
      <circle cx="58.8" cy="64.2" r="1.8" fill="#4A3425" />
      <circle cx="58.2" cy="63.6" r="0.6" fill="#FFFFFF" />
      <path
        d="M52.8 67.8C54.3 69.6 56.5 69.6 57.8 68"
        stroke="#4A3425"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Stylized organic kasgot compost mound & botanical sprout for the Kasgot harvest card.
 */
export function KasgotCardArt({ className = "" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient
          id={`${uid}-wb`}
          x1="20"
          y1="42"
          x2="118"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FDF1D9" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#F6DCAC" stopOpacity="0.86" />
        </linearGradient>
        <linearGradient
          id={`${uid}-wf`}
          x1="54"
          y1="66"
          x2="120"
          y2="120"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#F2CE91" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#E4B56C" stopOpacity="0.68" />
        </linearGradient>
        <linearGradient
          id={`${uid}-mound`}
          x1="78"
          y1="80"
          x2="82"
          y2="118"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#C88746" />
          <stop offset="55%" stopColor="#A6652A" />
          <stop offset="100%" stopColor="#7C4417" />
        </linearGradient>
        <linearGradient
          id={`${uid}-leaf-l`}
          x1="48"
          y1="46"
          x2="79"
          y2="68"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8ED06C" />
          <stop offset="100%" stopColor="#3B8E4D" />
        </linearGradient>
        <linearGradient
          id={`${uid}-leaf-r`}
          x1="108"
          y1="38"
          x2="78"
          y2="62"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A6DE76" />
          <stop offset="100%" stopColor="#4A9E56" />
        </linearGradient>
      </defs>

      {/* Soft layered warm amber-earth corner waves */}
      <path
        d="M18 120C36 82 72 52 120 32V120H18Z"
        fill={`url(#${uid}-wb)`}
      />
      <path
        d="M50 120C66 92 92 74 120 62V120H50Z"
        fill={`url(#${uid}-wf)`}
      />

      {/* Subtle warm sunlight accents */}
      <circle cx="64" cy="36" r="2.2" fill="#D98A2B" fillOpacity="0.45" />
      <circle cx="98" cy="29" r="2.6" fill="#77BE5C" fillOpacity="0.5" />

      {/* Rising organic twin-leaf sprout */}
      <path
        d="M80 86C80 74 80 64 81 53"
        stroke="#438F4D"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Left leaf */}
      <path
        d="M80 66C77 50 64 41 49 45C52 60 65 68 80 66Z"
        fill={`url(#${uid}-leaf-l)`}
      />
      <path
        d="M76 63C68 58 60 53 54 48"
        stroke="#E4F7D8"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.7"
      />
      {/* Right leaf */}
      <path
        d="M81 59C83 43 96 34 111 38C108 53 95 61 81 59Z"
        fill={`url(#${uid}-leaf-r)`}
      />
      <path
        d="M85 56C93 51 100 46 106 41"
        stroke="#ECFAD9"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.72"
      />

      {/* Back earthy ridge for depth */}
      <path
        d="M52 114C62 90 77 79 96 81C107 82 115 89 120 100V118H52V114Z"
        fill="#D69C5D"
        fillOpacity="0.62"
      />

      {/* Main stylized kasgot compost mound */}
      <path
        d="M36 116C46 93 62 82 81 82C99 82 113 92 120 112V120H36V116Z"
        fill={`url(#${uid}-mound)`}
      />

      {/* Soft sunlit crest highlight on mound */}
      <path
        d="M55 94C63 87.5 72 85.2 82 85.5"
        stroke="#F5CEA0"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.58"
      />

      {/* Granular kasgot frass pellets / organic soil texture */}
      <g>
        <ellipse cx="64" cy="102" rx="4.2" ry="2.8" fill="#6F3B12" fillOpacity="0.45" />
        <ellipse cx="83" cy="96" rx="3.4" ry="2.2" fill="#E9BC85" fillOpacity="0.55" />
        <ellipse cx="97" cy="105" rx="4.6" ry="3" fill="#6F3B12" fillOpacity="0.4" />
        <circle cx="74" cy="109" r="2.6" fill="#E5B47A" fillOpacity="0.5" />
        <circle cx="53" cy="109" r="2.3" fill="#7D4518" fillOpacity="0.45" />
        <circle cx="107" cy="98" r="2.2" fill="#EFC895" fillOpacity="0.52" />
        {/* Loose organic kasgot crumbs beside mound */}
        <circle cx="42" cy="104" r="2.4" fill="#B77738" fillOpacity="0.65" />
        <circle cx="34" cy="111" r="1.8" fill="#C98D4F" fillOpacity="0.58" />
      </g>
    </svg>
  );
}

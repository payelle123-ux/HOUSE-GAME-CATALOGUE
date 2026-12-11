import React, { useId } from "react";

interface HouseGameLogoProps {
  className?: string;
  size?: number | string;
  showSlogan?: boolean;
  santaHat?: boolean;
}

export const HOUSE_GAME_LOGO_SRC = "/assets/aistudio/hg_logo__1__a3208585.png";

export const HouseGameLogo: React.FC<HouseGameLogoProps> = ({
  className = "",
  size = 64,
  santaHat = true,
}) => {
  const uid = useId().replace(/:/g, "");
  const redGradId = `hgSantaRed_${uid}`;
  const furGradId = `hgSantaFur_${uid}`;
  const heightStyle = typeof size === "number" ? `${size}px` : size;
  const widthStyle =
    typeof size === "number" ? `${Math.round(size * (1890 / 1417))}px` : "auto";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{
        height: heightStyle,
        width: widthStyle,
      }}
    >
      <img
        src={HOUSE_GAME_LOGO_SRC}
        alt="Logo HOUSE GAME"
        draggable={false}
        className="h-full w-full object-contain select-none"
      />
      {santaHat && (
        <svg
          viewBox="0 0 100 85"
          aria-hidden="true"
          className="pointer-events-none absolute -top-[22%] -left-[15%] h-[64%] w-[58%] drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)]"
        >
          <defs>
            <linearGradient id={redGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
            <linearGradient id={furGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
          </defs>
          {/* Main crimson Santa hat cone */}
          <path
            d="M24 59 C28 33, 40 16, 55 15 C71 15, 81 30, 84 48 L24 59 Z"
            fill={`url(#${redGradId})`}
          />
          {/* Drooping curved tip to the left */}
          <path
            d="M55 15 C37 11, 19 20, 12 39 C19 37, 27 37, 33 42 C36 29, 44 20, 55 15 Z"
            fill="#b91c1c"
          />
          {/* Subtle fabric highlight */}
          <path
            d="M42 46 C46 31, 52 22, 62 20 C56 26, 51 35, 49 46 Z"
            fill="#f87171"
            opacity="0.45"
          />
          {/* Fluffy white fur brim */}
          <path
            d="M15 62 C12 57, 16 52, 22 53 C26 48, 34 48, 38 50 C44 45, 53 45, 58 47 C64 42, 73 42, 78 44 C85 42, 91 47, 89 53 C90 58, 85 61, 79 59 C73 63, 64 63, 59 61 C53 66, 44 66, 39 64 C33 69, 24 69, 20 66 C16 67, 13 65, 15 62 Z"
            fill={`url(#${furGradId})`}
            stroke="#cbd5e1"
            strokeWidth="1.2"
          />
          {/* Fluffy pom-pom at drooping tip */}
          <circle
            cx="11"
            cy="41"
            r="8.5"
            fill={`url(#${furGradId})`}
            stroke="#cbd5e1"
            strokeWidth="1.2"
          />
          <circle cx="8.8" cy="38.8" r="2.6" fill="#ffffff" opacity="0.85" />
        </svg>
      )}
    </div>
  );
};

export function TutorialFigure({ step }: { step: number }) {
  return (
    <svg className="tt-figure" viewBox="0 0 260 148" aria-hidden="true">
      <rect x="1" y="1" width="258" height="146" rx="12" fill="#efca88" />
      <path
        d="M34 26h192M34 74h192M34 122h192M34 26v96M82 26v96M130 26v96M178 26v96M226 26v96"
        stroke="#61472e"
        fill="none"
        strokeWidth="1.6"
      />
      {step === 2 ? (
        <>
          {/* The solid chains bound the outside columns. The shared
              points between them belong to neither player. */}
          {[26, 74, 122].map((y) => (
            <g key={y}>
              <circle cx="82" cy={y} r="20" fill="#242529" />
              <rect x="28" y={y - 6} width="12" height="12" fill="#242529" />
              <circle cx="178" cy={y} r="20" fill="#fff" />
              <rect x="220" y={y - 6} width="12" height="12" fill="#fff" />
            </g>
          ))}
        </>
      ) : (
        <>
          <circle cx="130" cy="74" r="20" fill={step === 0 ? '#141417' : '#fff'} />
          {step === 0 ? (
            <circle
              cx="130"
              cy="74"
              r="27"
              fill="none"
              stroke="#174683"
              strokeWidth="3"
              strokeDasharray="6 4"
            />
          ) : (
            <>
              <circle cx="130" cy="74" r="12" fill="none" stroke="#c84b37" strokeWidth="3" />
              <circle cx="82" cy="74" r="20" fill="#242529" />
              <circle cx="130" cy="26" r="20" fill="#242529" />
              <circle cx="130" cy="122" r="20" fill="#242529" />
              <circle
                cx="178"
                cy="74"
                r="20"
                fill="#242529"
                opacity=".55"
                stroke="#16385b"
                strokeWidth="3"
                strokeDasharray="4 3"
              />
            </>
          )}
        </>
      )}
    </svg>
  );
}

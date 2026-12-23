import { Braces, Database, Webhook } from "lucide-react";
import { Mark } from "./ui";

const diamond =
  "M-108 -6 L-12 -60 Q0 -67 12 -60 L108 -6 Q119 0 108 6 L12 60 Q0 67 -12 60 L-108 6 Q-119 0 -108 -6Z";

function Plate({
  x,
  y,
  size = 1,
  fill = "url(#paper)",
  side = "url(#edge)",
  stroke = "#a39f96",
}: {
  x: number;
  y: number;
  size?: number;
  fill?: string;
  side?: string;
  stroke?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} stroke={stroke} strokeWidth={1.05 / size}>
      <path
        d="M-113.5 0v17Q-113 21 -108 24L-12 78Q0 85 12 78L108 24Q113 21 113.5 17V0Z"
        fill={side}
      />
      <path d={diamond} fill={fill} />
    </g>
  );
}

export function Diagram() {
  const routes = [
    "M-20 318L156 216L279 287L332 256",
    "M-20 335L158 232L264 294L332 255",
    "M-20 352L161 247L259 304L332 262",
    "M330 256L506 154L692 262",
    "M330 270L506 168L694 277",
    "M330 242L506 140L700 252",
    "M330 243L535 361L710 260",
    "M330 257L534 375L704 277",
    "M330 270L533 387L700 290",
    "M18 84L123 145L220 89L336 156L459 85L394 47",
    "M20 68L123 128L220 72L339 141",
    "M110 431L222 366L330 429L425 374L520 429",
    "M88 426L222 349L331 413L425 359L550 431",
    "M151 452L218 413L264 440",
    "M450 16L568 84L670 25",
    "M547 413L688 331",
  ];
  return (
    <svg
      className="diagram"
      viewBox="0 0 660 470"
      role="img"
      aria-label="An API event travels into Relay, is persisted in storage and delivered to a webhook endpoint"
    >
      <defs>
        <pattern id="grid" width="52" height="30" patternUnits="userSpaceOnUse">
          <path d="M0 0L52 30 M52 0L0 30" fill="none" stroke="#d5d3ca" strokeWidth=".65" />
          <circle cx="26" cy="15" r="1.2" fill="#bdbbb4" />
        </pattern>
        <linearGradient id="edge">
          <stop stopColor="#e6e5df" />
          <stop offset=".49" stopColor="#d3d1c9" />
          <stop offset=".51" stopColor="#b4b1a9" />
          <stop offset="1" stopColor="#dbd9d0" />
        </linearGradient>
        <linearGradient id="paper" x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#eeeee9" />
        </linearGradient>
        <linearGradient id="ink" x2=".8" y2="1">
          <stop stopColor="#454644" />
          <stop offset="1" stopColor="#161715" />
        </linearGradient>
        <linearGradient id="dark">
          <stop stopColor="#30312d" />
          <stop offset=".5" stopColor="#22231f" />
          <stop offset=".51" stopColor="#111210" />
          <stop offset="1" stopColor="#343431" />
        </linearGradient>
        <radialGradient id="fade">
          <stop offset=".46" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id="soft">
          <ellipse cx="335" cy="236" rx="362" ry="235" fill="url(#fade)" />
        </mask>
        <filter id="shadow" x="-45%" y="-80%" width="200%" height="270%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
      </defs>
      <g mask="url(#soft)">
        <rect width="660" height="470" fill="url(#grid)" />
        {routes.map((d, i) => (
          <path
            key={i}
            d={d}
            stroke={i < 9 ? "#9f9c92" : "#b6b4ac"}
            fill="none"
            strokeWidth="1.15"
          />
        ))}
      </g>
      <g fill="none" stroke="#f2551b" strokeWidth="2.4" strokeLinejoin="round">
        <path id="flow1" d="M14 298L156 216L282 289L333 259" />
        <path id="flow2" d="M335 253L507 154L628 224" />
        <path id="flow3" d="M330 243L535 361L637 302" />
      </g>
      {[1, 2, 3].map((i) => (
        <circle className="pulse" key={i} r="5" stroke="white" strokeWidth="2" fill="#ff5821">
          <animateMotion
            dur={i === 1 ? "4s" : "4.6s"}
            begin={i === 1 ? "0s" : "-2.2s"}
            repeatCount="indefinite"
          >
            <mpath href={"#flow" + i} />
          </animateMotion>
        </circle>
      ))}
      {[
        [76, 262],
        [209, 247],
        [459, 182],
        [585, 199],
        [473, 325],
        [596, 326],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-8 -2v6L0 9 8 4v-6Z" fill="#c9400a" />
          <path d="M-8 -2L0 -7 8 -2 0 3Z" fill="#ff7239" />
        </g>
      ))}
      {(
        [
          [138, 223, Braces],
          [529, 151, Webhook],
          [538, 371, Database],
        ] as const
      ).map(([x, y, Icon]) => (
        <g key={x}>
          <path
            d={diamond}
            transform={`translate(${x} ${y}) scale(.56)`}
            fill="#423725"
            opacity=".27"
            filter="url(#shadow)"
          />
          <Plate x={x} y={y - 12} size={0.56} />
          <Plate x={x} y={y - 27} size={0.56} />
          <g transform={`translate(${x} ${y - 27}) scale(1 .68) rotate(-30)`}>
            <Icon x={-22} y={-22} width={44} height={44} strokeWidth={2.2} />
          </g>
        </g>
      ))}
      <path
        d={diamond}
        transform="translate(331 287) scale(1.13)"
        fill="#44311e"
        opacity=".25"
        filter="url(#shadow)"
      />
      <Plate x={331} y={267} size={1.07} />
      <Plate x={331} y={247} size={1.07} />
      <Plate x={331} y={223} fill="#ff7845" side="#fa511a" stroke="#c83c0a" />
      <Plate x={331} y={206} fill="url(#dark)" side="url(#dark)" stroke="#121210" />
      <Plate x={331} y={189} fill="url(#ink)" side="url(#dark)" stroke="#121210" />
      <path
        d={diamond}
        transform="translate(331 189) scale(.95)"
        fill="none"
        stroke="#ffffff"
        strokeOpacity=".22"
      />
      <g
        color="white"
        transform="translate(331 187) scale(2.55 1.56) rotate(-30) translate(-17 -15)"
      >
        <Mark />
      </g>
      {Array.from({ length: 10 }, (_, i) => (
        <path key={i} d={`M${236 + i * 6} ${213 + i * 3.4}v11`} stroke="#888" strokeWidth="1.5" />
      ))}
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={396 + i * 9}
          cy={234 - i * 5}
          r="2.25"
          fill={i === 2 ? "#ff6227" : "#686961"}
        />
      ))}
      <g className="diagram-label" textAnchor="middle">
        <text x="126" y="128">
          Event
        </text>
        <text x="531" y="60">
          Endpoint
        </text>
        <text x="538" y="435">
          Storage
        </text>
      </g>
      <path d="M126 137v15M531 69v15M538 400v16" stroke="#93948d" strokeDasharray="2 3" />
    </svg>
  );
}

import React from 'react';
import { Database, Globe2, TerminalSquare, ShieldCheck } from 'lucide-react';

function Node({ x, y, Icon, name, color }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <path d="M-55 0 0-29 55 0 55 12 0 42-55 12Z" fill="#93c2ff" />
      <path d="M0 30 55 0V12L0 42Z" fill="#5986e8" />
      <path d="M-55 0 0-29 55 0 0 30Z" fill="#effaff" stroke="white" strokeWidth="2" />
      <rect x="-33" y="-62" width="66" height="66" rx="18" fill={color} stroke="white" strokeWidth="3" />
      <Icon x="-17" y="-47" width="34" height="34" color="white" />
      <text x="0" y="68" textAnchor="middle" fontSize="17" fontWeight="650" fill="#143b75">
        {name}
      </text>
    </g>
  );
}
export default function NetworkArt() {
  return (
    <svg className="network-art" aria-hidden="true" viewBox="0 0 560 320">
      <defs>
        <linearGradient id="core" x2="1" y2="1">
          <stop stopColor="#236aff" />
          <stop offset="1" stopColor="#1032a9" />
        </linearGradient>
        <pattern id="mesh" width="84" height="44" patternUnits="userSpaceOnUse">
          <path d="M0 22 42 0 84 22 42 44Z" stroke="#92bff0" strokeWidth="1" opacity=".48" fill="none" />
        </pattern>
      </defs>
      <rect width="560" height="320" fill="url(#mesh)" />
      <g fill="none" strokeWidth="4">
        <path d="M82 176 82 144 280 43 478 144 478 176M280 122V244" stroke="#fff" strokeWidth="10" />
        <path
          className="circuit"
          d="M82 176 82 144 280 43 478 144 478 176M280 122V244"
          stroke="#3472ef"
          strokeDasharray="7 7"
        />
      </g>
      <g transform="translate(280 80)">
        {[28, 14, 0].map((dy, i) => (
          <g key={dy} transform={'translate(0 ' + dy + ')'}>
            <path d="M-90 0 0-45 90 0V11L0 58-90 11Z" fill={i === 2 ? '#417ffc' : '#6a98ea'} />
            <path
              d="M-90 0 0-45 90 0 0 47Z"
              fill={i === 2 ? 'url(#core)' : '#daefff'}
              stroke="#fff"
              strokeWidth="2"
            />
            <path d="M0 47 90 0V11L0 58Z" fill="#294cbb" />
            <circle cx="61" cy="21" r="2.5" fill="#62ffcf" />
            <circle cx="70" cy="16" r="2.5" fill="#62ffcf" />
          </g>
        ))}
        <ShieldCheck x="-44" y="-70" width="88" height="88" fill="#1153d7" color="#fff" strokeWidth="1.7" />
      </g>
      <Node x={82} y={174} Icon={TerminalSquare} name="SSH" color="#007c92" />
      <Node x={280} y={243} Icon={Globe2} name="Web" color="#6246ce" />
      <Node x={478} y={174} Icon={Database} name="MySQL" color="#c0530c" />
    </svg>
  );
}

import { memo } from 'react'
import { Fish } from './Fish'
import type { Round } from './game'

const Sparkle = ({ x, y }: { x: number; y: number }) => (
  <path fill="#fffcdc" transform={`translate(${x} ${y})`} d="M-1-4H1V-1H3V1H1V4H-1V1H-3V-1H-1Z" />
)

function Cloud({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#f5ffff" d="M0 11h5V8h5V6h6V3h3V1h10v2h4v5h9v3h6v2H0z" />
      <path fill="#c5efff" d="M0 13h48v-2h-8V9h-8v2h-6v-1h-5V7h-2v4h-9v2z" />
    </g>
  )
}

const Coast = memo(function Coast() {
  return (
    <>
      <path fill="#5ac8fa" d="M0 0h224v21H0z" />
      <path fill="#83dffd" d="M0 15h224v28H0z" />
      <path fill="#b3f5fa" d="M0 24h224v17H0z" />
      <path fill="#e2ffff" d="M0 33h224v9H0z" />
      <g fill="#fff9cc">
        <path d="M169 5h10v2h3v3h2v10h-2v3h-3v2h-10v-2h-3v-3h-2V10h2V7h3z" />
        <path d="M172 1h3v2h-3zm-13 13h3v2h-3zm26 0h3v2h-3zm-24-9h2v2h-2zm22 1h2v2h-2z" />
      </g>
      <path fill="#ffdb72" d="M170 7h8v2h3v2h1v8h-2v2h-2v1h-8v-1h-2v-2h-2v-8h2V9h2z" />
      <g className="bw-fishing-clouds">
        <Cloud x={-9} y={5} />
        <Cloud x={44} y={17} />
        <Cloud x={120} y={5} />
        <Cloud x={192} y={14} />
      </g>
      <path fill="#7ed4de" d="M0 27h6v-3h14v2h6v5h9v4h11v4h26v-4h8v-3h7v2h9v4h45v-5h7v-4h9v3h10v3h7v6H0z" />
      <g fill="#519dba">
        <path d="M0 28h8v2h7v5h6v2h6v3h25v2H0zM135 40v-3h11v-2h5v-3h6v4h9v4z" />
      </g>
      <g className="bw-fishing-gulls" fill="#2b6091">
        <path d="M110 14h3v1h2v1h1v-1h2v-1h3v1h-3v1h-1v2h-3v-2h-1v-1h-3zM102 20h3v1h2v-1h3v1h-2v2h-3v-2h-3z" />
      </g>
      <path fill="#0e95c9" d="M0 40h224v60H0z" />
      <path fill="#3cd1eb" d="M0 42h224v13h-27v-1h-37v2H90v-3H44v4H0z" />
      <path
        fill="#18bce1"
        d="M0 54h29v-1h25v3h29v-2h20v2h35v-2h25v2h34v-2h27v17h-39v-3h-37v3h-36v-2H80v3H51v-2H0z"
      />
      <path fill="#127dc1" d="M0 80h29v3h50v2h26v-2h36v-2h24v4h39v-5h20v20H0z" />
      <path fill="#145b9e" d="M0 96h63v-2h29v4h65v-3h12v-2h26v-4h18v-4h11v15H0z" />
      <path
        fill="#0a6ba7"
        d="M87 91h8v-2h7v1h6v3h14v2H93v-1h-6zM141 93h4v-2h9v3h6v2h-19zM26 89h5v-3h5v2h5v3H26z"
      />
      <g className="bw-fishing-school" fill="#084b91" opacity=".6">
        <path d="M90 88h2v-1h5v1h2v-1h2v5h-2v-1h-2v1h-5v-1h-2zM104 81h4v1h2v-1h2v4h-2v-1h-2v1h-4v-1h-2v-2h2zM111 91h5v1h2v-1h2v4h-2v-1h-2v1h-5v-1h-2v-2h2z" />
      </g>
      <g fill="#c1fdfa" opacity=".7">
        <path d="M172 42h7v1h-7zm-5 4h6v1h-6zm-12 2h9v1h-9zm15 2h4v1h-4zm8 2h7v1h-7zm-12 2h4v1h-4zm-4 3h9v1h-9zm7 3h4v1h-4zm6 0h3v1h-3zm-9 4h6v1h-6zm13 2h4v1h-4zm-5 3h4v1h-4zm-12 2h8v1h-8zm4 5h3v1h-3z" />
      </g>
      <g className="bw-fishing-waves">
        <path
          fill="#c3ffff"
          d="M13 46h11v1H13zm28-3h25v1H41zm34 3h6v1h-6zm14-2h10v1H89zm23 3h11v1h-11zm29-3h13v1h-13zm21 4h20v1h-20zm-67 5h13v1H95zm-46 1h8v1h-8zm35 6h9v1h-9zm51-2h5v1h-5zm39 8h14v1h-14zm23-10h14v1h-14z"
        />
        <path
          fill="#41ccdf"
          d="M71 74h20v2H71zm23-4h13v1H94zm12 11h22v1h-22zm26-3h16v2h-16zm22-12h5v2h-5zm10 10h18v1h-18zm27-6h20v2h-20zm-113 18h21v1H78zm53 2h12v1h-12zm31-6h7v1h-7z"
        />
        <path
          fill="#1676b0"
          d="M0 78h62v2H0zm75-15h13v1H75zm12 5h8v1h-8zm34 5h16v1h-16zm-3 14h13v1h-13zm-52 8h13v2H66zm87-4h12v1h-12zm13-19h8v1h-8zm24 4h19v2h-19z"
        />
      </g>
      <g className="bw-fishing-glints">
        <Sparkle x={88} y={53} />
        <Sparkle x={167} y={58} />
        <Sparkle x={154} y={81} />
        <Sparkle x={72} y={83} />
        <Sparkle x={203} y={64} />
      </g>
      <g>
        <path fill="#316793" d="M163 43h7v-3h9v-3h11v-2h34v11h-61z" />
        <path fill="#8a9ca6" d="M169 43h5v-3h24v3h13v-4h13v5h-55z" />
        <path fill="#387a64" d="M174 42v-4h7v-3h16v-3h7v-4h6v-3h7v3h7v12h-23v2z" />
        <path fill="#63bd61" d="M175 39v-2h6v-3h15v-1h7v-4h4v-3h3v-2h8v3h6v6h-5v-2h-4v5h-8v2h-12v2z" />
        <path fill="#dbed6c" d="M181 35h7v2h-7zm24-6h3v-3h4v-2h6v2h-5v2h-4v3h-4z" />
        <path
          fill="#223c65"
          d="M190 13h1v3h2v2h2v2h-1v4h1v2h-1v5h1v5h1v2h-12v-2h1v-5h1v-5h-1v-2h1v-4h-1v-2h2v-2h3z"
        />
        <path fill="#fff6db" d="M187 25h6v6h1v5h-8v-5h1z" />
        <path fill="#ff6750" d="M188 17h4v1h2v1h-8v-1h2zm-1 11h6v4h-6z" />
        <path fill="#ffc441" d="M187 20h6v4h-6z" />
        <path fill="#193561" d="M189 20h1v4h-1zm0 13h2v4h-2z" />
        <path fill="#e0fdff" d="M166 45h13v1h-13zm20 2h19v1h-19zm30-2h8v2h-8z" />
      </g>
      <g>
        <path fill="#092e61" d="M180 100v-5h4v-5h7v3h6v-7h7v-3h7v2h8v-5h5v20z" />
        <path fill="#226393" d="M184 91h6v2h-3v1h-3zm16-5h4v-2h6v2h-4v4h-6zm15 1h6v3h-6z" />
        <path
          fill="#116370"
          d="M203 100v-8h2v-8h-4v-8h3v5h4v5h2v-9h3v-4h3v8h-2v9h3v-6h4v-3h3v8h-4v5h-5v6zM167 100v-4h-4v-5h2v2h3v-8h2v-3h3v6h-2v7h3v-5h3v-3h2v6h-2v4h-4v3z"
        />
        <path
          fill="#2dc495"
          d="M201 76h2v5h-2zm9 2h2v-4h3v5h-2v6h-3zm11 3h3v3h-3zm-53 4h3v-3h2v4h-3v6h-2zm8 4h2v3h-2z"
        />
        <path fill="#cb3a61" d="M190 100v-4h-5v-4h-4v-8h3v5h3v-8h3v10h3v-5h3v-4h3v7h-3v6h-3v5z" />
        <path fill="#ff8c63" d="M181 84h3v4h-3zm6-3h3v7h-3zm7 5h2v-4h3v4h-3v3h-2z" />
      </g>
      <path fill="#0f5790" d="M0 78h61v4h5v2h-9v4H40v4H0z" />
      <g stroke="#172944" strokeWidth="1.5" strokeLinejoin="round" fill="#b06943">
        <path d="M9 72h8v24H9zM47 72h8v19h-8z" />
        <path fill="#ef9a52" d="M0 69h57v2h3v4H0" />
        <path d="M0 75h61v5H0" />
        <path fill="#fab55e" d="M4 63h8v12H4zm0 0v-2h8v2z" />
      </g>
      <path fill="#ffdc95" d="M0 70h3v2H0zm13 0h43v1H13zm-8-8h6v1H5zm5 19h2v11h-2zm38 0h2v6h-2z" />
      <path
        fill="#6e3d40"
        d="M13 69h1v5h-1zm13 0h1v5h-1zm13 0h1v5h-1zm14 0h1v5h-1zM2 77h9v1H2zm13-1h5v2h-5zm14 0h8v1h-8zm17 1h11v1H46z"
      />
      <path fill="#60dbe7" d="M6 94h15v2H6zm38-4h15v1H44zm-4-3h5v1h-5z" />
    </>
  )
})

function Angler() {
  return (
    <g>
      <g className="bw-fishing-rod">
        <path d="M51 64L72 28L81 22L92 20L98 23" fill="none" stroke="#19243e" strokeWidth="3" />
        <path d="M53 60L72 28L81 22L92 20L98 23" fill="none" stroke="#fcba59" strokeWidth="1.6" />
        <path fill="#172944" d="M50 61h9v6h-9zm10-14h3v3h-3zm8-14h3v3h-3zm12-13h3v4h-3zm16 1h4v4h-4z" />
        <path fill="#66cdfb" d="M52 62h5v3h-5z" />
      </g>
      <path fill="#172944" d="M28 47h18v7h4v3h4v5h-3v2h-3v1h4v8H38v-4H26V56h2z" />
      <path fill="#fcfbeb" d="M34 55h9v7h-9zm11 2h3v2h4v2h-7zm-7 7h8v2h-8z" />
      <path fill="#177ad3" d="M28 55h5v11h-5zm12 12h10v4H40z" />
      <path fill="#78e6f6" d="M40 67h6v1h-6zm-12-11h3v5h-3z" />
      <path fill="#172944" d="M21 55h10v12H21z" />
      <path fill="#d9723a" d="M23 57h6v8h-6z" />
      <path fill="#ffbf53" d="M23 58h6v2h-6z" />
      <g className="bw-fishing-head">
        <path
          fill="#172944"
          d="M34 19h6v2h2v6h-2v1h-2v4h6v2h4v2h3v5h2v9h-2v3h-4v2H28v-2h-4v-3h-4V39h4v-3h2v-2h5v-2h5v-4h-2v-1h-2v-6h2z"
        />
        <path fill="#ffb82c" d="M35 21h4v1h1v3h-1v1h-4v-1h-1v-3h1z" />
        <path fill="#fffadd" d="M35 22h2v2h-2z" />
        <path fill="#b9d9fa" d="M31 34h12v2h4v2h2v3h2v8h-2v2h-4v2H30v-2h-4v-2h-3v-8h3v-3h3v-2h2z" />
        <path fill="#fffbed" d="M32 34h11v2h4v2h2v3h2v7h-2v2H33v-2h-3v-2h-2v-7h2v-3h2z" />
        <path fill="#172944" d="M35 39h14v2h2v7h-2v2H34v-2h-2v-7h3zM23 39h6v2h2v8h-2v1h-6z" />
        <path fill="#1579da" d="M22 41h6v1h1v5h-1v2h-6zm11-7h9v2h-9z" />
        <path fill="#53eafd" d="M23 42h3v4h-3zm11-8h4v1h-4z" />
        <path className="bw-fishing-eyes" fill="#66faff" d="M37 42h3v5h-3zm9 0h3v5h-3z" />
      </g>
    </g>
  )
}

export const Harbor = memo(function Harbor({ phase, fish, hits }: Pick<Round, 'phase' | 'fish' | 'hits'>) {
  const lineOut = phase === 'cast' || phase === 'bite' || phase === 'reel'
  const bobX = phase === 'reel' ? (hits ? 93 : 110) : 129
  return (
    <svg className="bw-fishing-scene" viewBox="0 0 224 100" shapeRendering="crispEdges" aria-hidden="true">
      <Coast />
      <Angler />
      {lineOut ? (
        <>
          <path
            className="bw-fishing-line"
            stroke="#fffdf5"
            strokeWidth="1.25"
            fill="none"
            d={`M98 23Q98 34 ${bobX} 61`}
          />
          <g transform={`translate(${bobX} 66)`}>
            <g className="bw-fishing-shadow" fill="#145582">
              <path d="M-14 10h4V8H1v2h5v2h4v-2h5v10h-5v-2H6v-2H1v2h-11v-2h-4z" />
              <path fill="#9df6ff" d="M-18 7h2v2h-2zm-4 5h2v2h-2z" />
            </g>
            <path className="bw-fishing-ripple" fill="#a4fffd" d="M-13 0h7v1h-7zm20 0h7v1H7zm-16 2H9v1H-9z" />
            <g className="bw-fishing-float">
              <path fill="#162745" d="M-2-13h4v4h2v2h2v7H4v2h-8V0h-2v-7h2v-2h2z" />
              <path fill="#fffdf3" d="M-4-4h8v4h-8z" />
              <path fill="#ff4836" d="M-2-8h4v2h2v3h-8v-3h2zM-1-12h2v3h-2z" />
            </g>
            {phase === 'bite' && (
              <g className="bw-fishing-bite">
                <path fill="#162745" d="M-5-36h10v13H3v2h2v8H-5v-8h2v-2h-2z" />
                <path fill="#ffdf32" d="M-3-34h6v9H1v2h-2v-2h-2zm0 15h6v4h-6z" />
                <path fill="#fffdf3" d="M-19-12h4v4h3v3h-4v-3h-3zm35-1h4v4h-3v3h-4v-3h3z" />
              </g>
            )}
          </g>
        </>
      ) : phase === 'landed' ? (
        <g className="bw-fishing-trophy">
          <path
            fill="#fff1a5"
            d="M127 14h7v9l12-6-1 10 15-3-8 11 12 4-11 5 9 8-13 1 3 10-10-5-1 10-10-7-6 7-2-10-14 4 3-10-13-3 10-7-10-8 12-1-6-10 15 4-2-10 9 5z"
          />
          <svg x="106" y="25" width="50" height="34">
            <Fish index={fish} />
          </svg>
          <Sparkle x={103} y={20} />
          <Sparkle x={164} y={28} />
          <Sparkle x={111} y={61} />
        </g>
      ) : (
        <path d="M98 23v25h4v-4" stroke="#172944" fill="none" />
      )}
    </svg>
  )
})

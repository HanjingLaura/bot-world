import { memo } from 'react'

// Each sprite uses a local four-colour ramp plus ink and white.
const designs = [
  {
    ramp: ['#c94424', '#ff772f', '#ffbd3d', '#ffd886'],
    art: [
      '       nnnn',
      '      n3332nnn',
      '    nn22221111nn    nn',
      '   n33wwn22nwww2nn n3n',
      '  n33wwwn222nww222n32n',
      ' n333wwn2222nwwn22221n',
      ' n3wnnwn22222nwn22111n',
      ' n32nnwn22222nwn2n221n',
      ' n222wwn11n2nwwn1n221n',
      '  n122wwn21nww1nn n21n',
      '   nn11wwn1ww1n    n1n',
      '     nnnn111nn      nn',
      '         nnn',
    ],
  },
  {
    ramp: ['#243cc2', '#2785ee', '#41daff', '#ffca32'],
    art: [
      '      nnnnnnnnn',
      '    nn111111111nn',
      '   n2333333333221n   nn',
      '  n2333nnnnnnn222nn n4n',
      ' n2222nnnnn22nnn21nn44n',
      ' n2wn22nnnn22nnnn1n44n',
      ' n2nn2222nnnnnn11n44n',
      ' n22222222nn1111n1n44n',
      '  n3222442n2111nn nn44n',
      '   nw3224n111nn    nnnn',
      '    nnw32221nn',
      '      nnnnnnn',
    ],
  },
  {
    ramp: ['#ea7431', '#ffc120', '#ffeb5b', '#ffe6bc'],
    art: [
      '       n   n',
      '      n3nnn3n  n',
      '    nn3333333nn2n',
      '   n333332333332n',
      ' nnn333333332322n  nn',
      ' n23wnn3333222222nn3n',
      '  n3nnn2222211122n32n',
      ' nn32222222133222122n',
      'n11nwwwww2221121nn21n',
      ' nnwwwwwww442211n nn',
      '  nwwwwwwww44444n',
      ' n24wwwwww4444n2n',
      ' nnnn4444444n1nnn',
      '     nn4nnn4nn',
      '       n   n',
    ],
  },
  {
    ramp: ['#972054', '#e5365e', '#ff7961', '#ffbf8a'],
    art: [
      '        n  n  n',
      '    n  n3nn3nn3nnn',
      '   n3nn33n23n2332n  n',
      '   n332223222222n  n3n',
      '  n34423w2ww2ww2nnn3wn',
      ' n333223w22w22w223wwn',
      ' n3wnn223w22w22w2222n',
      ' n2nnn223w22w22w2n11n',
      ' n23222n22222111nn32wn',
      '  n1444n3322211n nww2n',
      '   nnn113w23221n  nn1n',
      '    n2nn23w2n11n    n',
      '    nn n12w21nnn',
      '       nn2nn1n',
      '         n  nn',
    ],
  },
  {
    ramp: ['#ce323d', '#ff6547', '#ffbb45', '#b5dded'],
    art: [
      '          nnnn     nnn',
      '       nnnw4n     nww1n',
      '     nnw2444nn  nnww21n',
      '   nnwww22www4nn4ww21n',
      '  nw233www222ww4w21nn',
      ' nww222ww22122ww41n',
      ' nwwnn1w22211ww4nwn',
      ' nwwnnwwwwwww44n nw4n',
      '  n4www4ww2244n  nw24n',
      '  nnn44444nnnn    n421n',
      ' n4nnnw22n         n44n',
      ' n   nww1n          nn',
      '     n44n',
      '      nn',
    ],
  },
  {
    ramp: ['#48449f', '#8563dc', '#c8a1ff', '#6cf8fe'],
    art: [
      '            nnnnn',
      '          nn3444n',
      '        nn33321n',
      '    nnnn332321n',
      '   n3333332221n',
      '  n33w33324222n     nn',
      ' n3wnn343222221nn  n41n',
      'n33nnn33221221111nnn1n',
      'n2233221113221nnnnnnn',
      ' n4w111133221n',
      '  n4444432121n',
      '   nnnnn332221n',
      '        nn32221n',
      '          nn3111n',
      '            nnnnn',
    ],
  },
  {
    ramp: ['#403888', '#3752c5', '#588df1', '#64fffa'],
    art: [
      '    n  n  n',
      '     4 n 4',
      '      444         nn nn',
      '   nnnnnnnnn     n43n3n',
      '  n433333333nn   n3221n',
      ' n333333433322nn  n21n',
      ' n33222222222221nnn21n',
      'n3222222242222211111n',
      'n22wn12222221221111n',
      'n22nn122n3221w111nn',
      'n1111111n321ww4nn',
      ' n4wwwwwwn2n44n',
      '  n44wwww4nnnn',
      '   nnnnnnnn',
    ],
  },
  {
    ramp: ['#cb451a', '#f58c1c', '#ffcb28', '#fff388'],
    art: [
      '       n  n  n  n',
      '      n3nn3nn3nn3n  nn',
      '    nn32232232231n n4n',
      ' nnn3333333333221nn43n',
      ' n334443w44344332n332n',
      ' n4wnn43332233222n321n',
      ' n3nnn33244322432321n',
      ' n223322222222222n321n',
      'n133322n33112211nnn321n',
      'n n11111n3211nnn   n21n',
      'n  nnnnnn121nn      nn',
      ' n    n  n11n',
      '  n  n    nn',
      '   nn',
    ],
  },
]

// Collapse contiguous colour runs into one path per swatch.
const sprites = designs.map(({ art, ramp }) => {
  const ink: Record<string, string> = { n: '#142544', w: '#fffdf2' }
  ramp.forEach((shade, i) => (ink[String(i + 1)] = shade))
  const paths: Record<string, string> = {}
  const top = Math.floor((16 - art.length) / 2)
  art.forEach((row, y) => {
    for (const run of row.matchAll(/(\S)\1*/g)) {
      const key = run[1],
        width = run[0].length
      paths[key] = (paths[key] ?? '') + `M${run.index} ${y + top}h${width}v1h-${width}Z`
    }
  })
  return Object.entries(paths).map(([key, d]) => <path key={key} d={d} fill={ink[key]} />)
})

export const Fish = memo(function Fish({ index }: { index: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 16" shapeRendering="crispEdges">
      {sprites[index]}
    </svg>
  )
})

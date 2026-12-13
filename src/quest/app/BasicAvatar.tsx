// One pixel per cell. The hair silhouettes sit behind a shared face and outfit.
const palette: Record<string, string> = {
  "#": "#281b25",
  a: "#35232b",
  b: "#472c2e",
  c: "#623f39",
  d: "#805247",
  e: "#af735d",
  s: "#ce8066",
  t: "#f8b891",
  u: "#ffe0bf",
  v: "#ffebd5",
  w: "#ffffff",
  g: "#e5ecfa",
  h: "#aab8d4",
  i: "#7487aa",
  m: "#9e4740",
  x: "#4a2526",
  y: "#834332",
  z: "#ba7550",
};

const common = [
  "............tuu####uvvvvvvu####uut............",
  "............tu#####uvvvvvvu#####ut............",
  "............tu#wwxxuvvvvvvuxxww#ut............",
  "............uu#wxxxuvvvvvvuxxxw#uu............",
  "............tu#xxxyuvvvvvvuyxxx#ut............",
  "............uu#yyyzuvvttvvuzyyy#uu............",
  "............tuuuuuuuvvvvvvuuuuuuut............",
  "............#tuuuuuuvmvvmvuuuuuut#............",
  ".............#tuuuuuuummuuuuuuut#.............",
  "..............##tuuuuuuuuuuuut##..............",
  "................##tttttttttt##................",
  ".................############.................",
  "...............##gw#ttuutt#wg##...............",
  "..............#ut#w#tuvvut#w#tu#..............",
  ".............#tuv#ww#tuut#ww#vut#.............",
  ".............#uuv#wwg####gww#vuu#.............",
  ".............#vut#ggwwwwwwgg#tuv#.............",
  "............#tuvs#gwwwwwwwwg#svut#............",
  "............#vuts#gwwwwwwwwg#stuv#............",
  "...........#tvu##ggwwwwwwwwgg##uvt#...........",
  "...........#vuu#.#gggggggggg#.#uuv#...........",
  "...........#tuu##hiiiiiiiiiih##uut#...........",
  "............#tt##gwgwwwwwwgwg##tt#............",
  ".............##.#gwwgwggwgwwg#.##.............",
  "................#gwwwghhgwwwg#................",
  "................#gwwgh##hgwwg#................",
  "................#gwwgh##hgwwg#................",
  "................#gwwgh##hgwwg#................",
  "................#hgggh##hgggh#................",
  "...............##iiii#..#iiii##...............",
  "..............#wwwwgh#..#hgwwww#..............",
  "..............#hggggh#..#hggggh#..............",
  "...............#######..#######...............",
];

const crop = [
  "..............##..##########..................",
  "..............#baaabbbbcbb#####...............",
  ".............##cbbbbcccccb#bbbb##.............",
  "..........###bbcccccccccccbccacbb###..........",
  ".........#bbbbccccccccbbcbcbcccbbbbb#.........",
  "..........#bcbbbccccbcbcbccbbcbcccb#..........",
  ".........#bbbbbccddbbccbcccddccbbbbb#.........",
  "........#bbbccccddbccdccbdcbddccccbbb#........",
  ".......#bcccccdddbccdddcdcdcbdddcccccb#.......",
  "......#bccdeddeebcddeeddddddcbeeddedccb#......",
  ".......#bcdccddbccdecddddccdccccdbcccb#.......",
  ".......#bcccbbcbcbccbcccccbbcccbbbcccb#.......",
  "......#bbbcbccbcb#bcccccbb#bbcbcbbbbbbb#......",
  ".....#aabbbcbcbbb#t#bcccb#uu##bcbbcbbbaa#.....",
  "......#aabbcbb#cccuv#bcb#uvvuccc#bcbbaa#......",
  ".......#abbb##uuuuuuu#b#uvuuuuuu##bbba#.......",
  ".......#abb#......................#bba#.......",
  "......#aabb#......................#bbaa#......",
  ".......##tb#......................#bt##.......",
  "........#ut#......................#tu#........",
  "........#tss......................sst#........",
  ".........#tu......................ut#.........",
  "..........##......................##..........",
];

const bob = [
  "..................##########..................",
  "...............###bbbbbbbbbb###...............",
  ".............##bbbbcccbbbbcbbbb##.............",
  "...........##bbbccccccbcbcccccbbb##...........",
  "..........#bcbcccccccccbccbcccccbcb#..........",
  ".........#bcccccdbcccdcbccbcbdcccccb#.........",
  "........#bccccddbccddcbccbcccbddccccb#........",
  "........#bccddddccddecbdccdccbddddccb#........",
  ".......#bcddeedbcddeedbcddddccbdeeddcb#.......",
  ".......#bcdeedccdeeddbbcddedccccdeedcb#.......",
  "......#bbccdbccccddccbbccbccbbcccbdccbb#......",
  "......#bbcccbbcccbcbcb#bacccccccbbbbcbb#......",
  "......#bcccbbcccbbccb#bbccccccccccbbccb#......",
  "......#bccbbccbcb##b##uut#bbbccbbcbbccb#......",
  "......#bbbcbbb#bc##tuvvvvuu#bbcc#ccbbcb#......",
  "......#bbcbbb#uuuuuuvvvvvvuuuuu#b#bcbbb#......",
  "......#bcbbb......................bcbab#......",
  "......#bab#s......................s#bab#......",
  "......#bab#s......................s#bab#......",
  "......#bab#s......................s#bab#......",
  "......#bab#s......................s#bab#......",
  "......#bab#u......................u#bab#......",
  "......#bab##......................##bab#......",
  "......#babba......................abbab#......",
  "......#cbbbaa....................aabbbc#......",
  "......#bcbbbaa..................aabbbcb#......",
  "......#bcbbbbaaa..............aaabbbbcb#......",
  "......#bcbbbbaaaa............aaaabbbbcb#......",
  ".......#bcbbaba................ababbcb#.......",
  ".......#bbcba#..................#abcbb#.......",
  "........#bbcb....................bcbb#........",
  ".........#abb....................bba#.........",
  "..........###....................###..........",
];

// Combine contiguous pixels into a single SVG path per shade, once per style.
function draw(rows: string[], yOffset = 0) {
  const paths = new Map<string, string>();
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const fill = palette[run[0][0]!]!;
      const pixels = run[0].length;
      const segment = `M${run.index} ${y + yOffset}h${pixels}v1h-${pixels}Z`;
      paths.set(fill, (paths.get(fill) ?? "") + segment);
    }
  });
  return Array.from(paths, ([fill, d]) => <path key={fill} fill={fill} d={d} />);
}

const body = draw(common, 16);
const short = draw(crop);
const shoulder = draw(bob);

export function BasicAvatar({ shortHair }: { shortHair: boolean }) {
  return (
    <svg viewBox="0 0 46 49" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {shortHair ? short : shoulder}
      {body}
    </svg>
  );
}

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import {
  LudoGameState,
  PLAYER_COLOR_PALETTE,
  getAbsoluteTrackIndex,
} from '@glassboard/game-engine';

interface LudoBoardProps {
  state: LudoGameState;
  size: number;
  onTokenPress: (tokenIndex: number) => void;
  interactive: boolean;
}

// Exact 52-square clockwise perimeter coordinates on a 15x15 classic Ludo grid (row, col)
const STANDARD_RING: Array<[number, number]> = [
  // Red start side (top-left -> top arm -> top-right)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const STANDARD_HOME_LANES: Record<number, Array<[number, number]>> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // Left -> Right (start 0)
  13: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // Top -> Down (start 13)
  26: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // Right -> Left (start 26)
  39: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // Bottom -> Up (start 39)
};

const STANDARD_BASE_SLOTS: Record<number, Array<[number, number]>> = {
  0: [[1.6, 1.6], [1.6, 3.6], [3.6, 1.6], [3.6, 3.6]],
  13: [[1.6, 10.6], [1.6, 12.6], [3.6, 10.6], [3.6, 12.6]],
  26: [[10.6, 10.6], [10.6, 12.6], [12.6, 10.6], [12.6, 12.6]],
  39: [[10.6, 1.6], [10.6, 3.6], [12.6, 1.6], [12.6, 3.6]],
};

const StandardLudoBoard: React.FC<LudoBoardProps> = ({ state, size, onTokenPress, interactive }) => {
  const cell = size / 15;
  const cx = (col: number) => (col + 0.5) * cell;
  const cy = (row: number) => (row + 0.5) * cell;

  const findColorForStart = (startIdx: number) => {
    const p = state.players.find((pl) => pl.startTrackIndex === startIdx);
    return p ? PLAYER_COLOR_PALETTE[p.color] : { primary: '#94A3B8', light: '#F1F5F9', dark: '#64748B' };
  };

  const tokenPlacements: Array<{
    key: string;
    x: number;
    y: number;
    color: string;
    dark: string;
    seatIndex: number;
    tokenIndex: number;
    selectable: boolean;
  }> = [];

  const occupantBuckets = new Map<string, number>();

  for (const player of state.players) {
    const pal = PLAYER_COLOR_PALETTE[player.color];
    for (const token of player.tokens) {
      if (token.isFinished) continue;
      let tx = 0;
      let ty = 0;

      if (token.progress === -1) {
        const base = STANDARD_BASE_SLOTS[player.startTrackIndex]?.[token.tokenIndex] ?? [2, 2];
        tx = cx(base[1]);
        ty = cy(base[0]);
      } else if (token.progress < state.mainTrackSteps) {
        const abs = getAbsoluteTrackIndex(state, player, token.progress)!;
        const [r, c] = STANDARD_RING[abs];
        const bKey = `ring_${abs}`;
        const count = occupantBuckets.get(bKey) ?? 0;
        occupantBuckets.set(bKey, count + 1);
        const offset = count * 4;
        tx = cx(c) + (count % 2 === 0 ? -offset * 0.5 : offset * 0.5);
        ty = cy(r) + (count >= 2 ? -offset * 0.4 : 0);
      } else {
        const laneStep = token.progress - state.mainTrackSteps;
        const coord = STANDARD_HOME_LANES[player.startTrackIndex]?.[laneStep] ?? [7, 7];
        tx = cx(coord[1]);
        ty = cy(coord[0]);
      }

      const selectable =
        interactive &&
        state.phase === 'MOVE' &&
        state.currentSeatIndex === player.seatIndex &&
        state.validTokenIndices.includes(token.tokenIndex);

      tokenPlacements.push({
        key: `${player.seatIndex}-${token.tokenIndex}`,
        x: tx,
        y: ty,
        color: pal.primary,
        dark: pal.dark,
        seatIndex: player.seatIndex,
        tokenIndex: token.tokenIndex,
        selectable,
      });
    }
  }

  return (
    <View style={[styles.boardCard, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} rx={18} fill="#FFFFFF" />

        {/* 4 Colored Base Yards */}
        {[
          { start: 0, x: 0, y: 0 },
          { start: 13, x: 9 * cell, y: 0 },
          { start: 26, x: 9 * cell, y: 9 * cell },
          { start: 39, x: 0, y: 9 * cell },
        ].map((q) => {
          const pal = findColorForStart(q.start);
          return (
            <G key={q.start}>
              <Rect x={q.x} y={q.y} width={6 * cell} height={6 * cell} fill={pal.primary} opacity={0.88} />
              <Rect
                x={q.x + cell * 0.85}
                y={q.y + cell * 0.85}
                width={4.3 * cell}
                height={4.3 * cell}
                rx={cell * 0.55}
                fill="#FFFFFF"
                opacity={0.96}
              />
              {STANDARD_BASE_SLOTS[q.start].map(([r, c], idx) => (
                <Circle
                  key={idx}
                  cx={cx(c)}
                  cy={cy(r)}
                  r={cell * 0.52}
                  fill={pal.light}
                  stroke={pal.primary}
                  strokeWidth={1.5}
                />
              ))}
            </G>
          );
        })}

        {/* Main 52-square ring */}
        {STANDARD_RING.map(([r, c], idx) => {
          const isStart = [0, 13, 26, 39].includes(idx);
          const isSafe = state.safeTrackIndices.includes(idx);
          const fill = isStart ? findColorForStart(idx).primary : isSafe ? '#FEF9C3' : '#FFFFFF';
          return (
            <G key={idx}>
              <Rect
                x={c * cell}
                y={r * cell}
                width={cell}
                height={cell}
                fill={fill}
                stroke="#CBD5E1"
                strokeWidth={0.9}
              />
              {isSafe && (
                <SvgText
                  x={cx(c)}
                  y={cy(r) + cell * 0.16}
                  fontSize={cell * 0.48}
                  textAnchor="middle"
                  fill={isStart ? '#FFFFFF' : '#D97706'}
                >
                  ★
                </SvgText>
              )}
            </G>
          );
        })}

        {/* Colored Home Lanes */}
        {[0, 13, 26, 39].map((startIdx) => {
          const pal = findColorForStart(startIdx);
          return STANDARD_HOME_LANES[startIdx].map(([r, c], step) => (
            <Rect
              key={`${startIdx}-${step}`}
              x={c * cell}
              y={r * cell}
              width={cell}
              height={cell}
              fill={pal.primary}
              opacity={0.82}
              stroke="#FFFFFF"
              strokeWidth={1}
            />
          ));
        })}

        {/* Center Home Triangles */}
        <G>
          <Polygon
            points={`${6 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell} ${6 * cell},${9 * cell}`}
            fill={findColorForStart(0).primary}
          />
          <Polygon
            points={`${6 * cell},${6 * cell} ${9 * cell},${6 * cell} ${7.5 * cell},${7.5 * cell}`}
            fill={findColorForStart(13).primary}
          />
          <Polygon
            points={`${9 * cell},${6 * cell} ${9 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`}
            fill={findColorForStart(26).primary}
          />
          <Polygon
            points={`${6 * cell},${9 * cell} ${9 * cell},${9 * cell} ${7.5 * cell},${7.5 * cell}`}
            fill={findColorForStart(39).primary}
          />
          <Circle cx={7.5 * cell} cy={7.5 * cell} r={cell * 0.45} fill="#FFFFFF" opacity={0.9} />
          <SvgText x={7.5 * cell} y={7.5 * cell + cell * 0.18} fontSize={cell * 0.55} textAnchor="middle">
            👑
          </SvgText>
        </G>

        {/* Render Tokens */}
        {tokenPlacements.map((t) => (
          <G
            key={t.key}
            onPress={() => {
              if (t.selectable) onTokenPress(t.tokenIndex);
            }}
          >
            {t.selectable && (
              <Circle
                cx={t.x}
                cy={t.y}
                r={cell * 0.52}
                fill="none"
                stroke="#0F172A"
                strokeWidth={2.5}
                strokeDasharray="3,2"
              />
            )}
            <Circle
              cx={t.x}
              cy={t.y}
              r={cell * 0.36}
              fill={t.color}
              stroke="#FFFFFF"
              strokeWidth={2.2}
            />
            <Circle cx={t.x - cell * 0.08} cy={t.y - cell * 0.09} r={cell * 0.1} fill="#FFFFFF" opacity={0.65} />
          </G>
        ))}
      </Svg>
    </View>
  );
};

/**
 * Extended 5-6 Player Hexagonal Ring Board Variant (72 main track tiles + 6 home lanes)
 */
const ExtendedSixLudoBoard: React.FC<LudoBoardProps> = ({ state, size, onTokenPress, interactive }) => {
  const center = size / 2;
  const outerRadius = size * 0.42;
  const homeLaneStart = outerRadius * 0.84;
  const homeLaneEnd = outerRadius * 0.24;

  const ringPoint = (trackIdx: number): [number, number] => {
    const angle = (trackIdx / 72) * Math.PI * 2 - Math.PI / 2;
    return [center + Math.cos(angle) * outerRadius, center + Math.sin(angle) * outerRadius];
  };

  const lanePoint = (startIdx: number, step: number): [number, number] => {
    const angle = (startIdx / 72) * Math.PI * 2 - Math.PI / 2;
    const t = (step + 1) / 6;
    const r = homeLaneStart + (homeLaneEnd - homeLaneStart) * t;
    return [center + Math.cos(angle) * r, center + Math.sin(angle) * r];
  };

  const basePoint = (startIdx: number, tokenIdx: number): [number, number] => {
    const angle = (startIdx / 72) * Math.PI * 2 - Math.PI / 2;
    const dist = size * 0.46;
    const spread = (tokenIdx - 1.5) * 0.055;
    return [
      center + Math.cos(angle + spread) * dist,
      center + Math.sin(angle + spread) * dist,
    ];
  };

  return (
    <View style={[styles.boardCard, { width: size, height: size, borderRadius: size / 2 }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={center} cy={center} r={size / 2 - 2} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={2} />

        {/* Hexagonal connecting ring */}
        <Circle cx={center} cy={center} r={outerRadius} fill="none" stroke="#E2E8F0" strokeWidth={12} />

        {/* 6 Colored Home Lanes */}
        {state.players.map((p) => {
          const pal = PLAYER_COLOR_PALETTE[p.color];
          const [sx, sy] = ringPoint(p.startTrackIndex);
          return (
            <G key={`lane-${p.seatIndex}`}>
              <Line
                x1={sx}
                y1={sy}
                x2={center}
                y2={center}
                stroke={pal.light}
                strokeWidth={14}
              />
              {[0, 1, 2, 3, 4].map((step) => {
                const [lx, ly] = lanePoint(p.startTrackIndex, step);
                return (
                  <Circle
                    key={step}
                    cx={lx}
                    cy={ly}
                    r={6.5}
                    fill={pal.primary}
                    stroke="#FFFFFF"
                    strokeWidth={1.2}
                  />
                );
              })}
            </G>
          );
        })}

        {/* 72 Main Ring Nodes */}
        {Array.from({ length: 72 }, (_, idx) => {
          const [x, y] = ringPoint(idx);
          const owner = state.players.find((p) => p.startTrackIndex === idx);
          const isSafe = state.safeTrackIndices.includes(idx);
          return (
            <Circle
              key={idx}
              cx={x}
              cy={y}
              r={owner ? 6.5 : isSafe ? 5.5 : 4}
              fill={owner ? PLAYER_COLOR_PALETTE[owner.color].primary : isSafe ? '#FDE047' : '#FFFFFF'}
              stroke="#94A3B8"
              strokeWidth={1}
            />
          );
        })}

        {/* Center Home Hub */}
        <Circle cx={center} cy={center} r={size * 0.085} fill="#0F172A" />
        <SvgText x={center} y={center + 6} fontSize={18} textAnchor="middle">
          👑
        </SvgText>

        {/* Render Tokens */}
        {state.players.map((p) => {
          const pal = PLAYER_COLOR_PALETTE[p.color];
          return p.tokens.map((token) => {
            if (token.isFinished) return null;
            let [tx, ty] = [0, 0];
            if (token.progress === -1) {
              [tx, ty] = basePoint(p.startTrackIndex, token.tokenIndex);
            } else if (token.progress < state.mainTrackSteps) {
              const abs = getAbsoluteTrackIndex(state, p, token.progress)!;
              [tx, ty] = ringPoint(abs);
            } else {
              [tx, ty] = lanePoint(p.startTrackIndex, token.progress - state.mainTrackSteps);
            }
            const selectable =
              interactive &&
              state.phase === 'MOVE' &&
              state.currentSeatIndex === p.seatIndex &&
              state.validTokenIndices.includes(token.tokenIndex);

            return (
              <G
                key={`${p.seatIndex}-${token.tokenIndex}`}
                onPress={() => {
                  if (selectable) onTokenPress(token.tokenIndex);
                }}
              >
                {selectable && (
                  <Circle cx={tx} cy={ty} r={11} fill="none" stroke="#0F172A" strokeWidth={2.5} strokeDasharray="3,2" />
                )}
                <Circle cx={tx} cy={ty} r={7.5} fill={pal.primary} stroke="#FFFFFF" strokeWidth={1.8} />
              </G>
            );
          });
        })}
      </Svg>
    </View>
  );
};

export const LudoBoard: React.FC<LudoBoardProps> = (props) => {
  if (props.state.rules.variant === 'EXTENDED_6') {
    return <ExtendedSixLudoBoard {...props} />;
  }
  return <StandardLudoBoard {...props} />;
};

const styles = StyleSheet.create({
  boardCard: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 10,
  },
});

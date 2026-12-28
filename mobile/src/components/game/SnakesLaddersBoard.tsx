import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import {
  PLAYER_COLOR_PALETTE,
  SnakesGameState,
  squareToGridCoords,
} from '@glassboard/game-engine';

interface SnakesLaddersBoardProps {
  state: SnakesGameState;
  size: number;
}

const TILE_PALETTE = ['#F8FAFC', '#E0F2FE', '#EDE9FE', '#DCFCE7', '#FEF3C7'];

export const SnakesLaddersBoard: React.FC<SnakesLaddersBoardProps> = ({ state, size }) => {
  const cell = size / 10;
  const centerOf = (sq: number) => {
    const { row, col } = squareToGridCoords(sq, 10);
    return { x: (col + 0.5) * cell, y: (row + 0.5) * cell };
  };

  // Track players sharing the same square for clean offset stacking
  const bucketCount = new Map<number, number>();

  return (
    <View style={[styles.boardWrap, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} rx={18} fill="#FFFFFF" />

        {/* 10x10 Boustrophedon Numbered Tiles */}
        {Array.from({ length: 100 }, (_, i) => {
          const sq = i + 1;
          const { row, col } = squareToGridCoords(sq, 10);
          const color =
            sq === 100
              ? '#FDE047'
              : sq === 1
                ? '#BBF7D0'
                : TILE_PALETTE[(row * 3 + col) % TILE_PALETTE.length];
          return (
            <G key={sq}>
              <Rect
                x={col * cell}
                y={row * cell}
                width={cell}
                height={cell}
                fill={color}
                stroke="#FFFFFF"
                strokeWidth={1.1}
              />
              <SvgText
                x={col * cell + cell * 0.14}
                y={row * cell + cell * 0.34}
                fontSize={Math.max(8, cell * 0.28)}
                fontWeight="700"
                fill={sq === 100 ? '#854D0E' : '#475569'}
              >
                {sq === 100 ? '100 👑' : `${sq}`}
              </SvgText>
            </G>
          );
        })}

        {/* Ladders (warm wooden rails + rungs) */}
        {state.ladders.map((ladder, idx) => {
          const start = centerOf(ladder.from);
          const end = centerOf(ladder.to);
          const dx = end.x - start.x;
          const dy = end.y - start.y;
          const len = Math.hypot(dx, dy);
          const nx = (-dy / len) * (cell * 0.16);
          const ny = (dx / len) * (cell * 0.16);
          const rungs = Math.max(4, Math.floor(len / (cell * 0.55)));

          return (
            <G key={`ladder-${idx}`} opacity={0.94}>
              {/* Shadow */}
              <Line
                x1={start.x + nx + 2}
                y1={start.y + ny + 2}
                x2={end.x + nx + 2}
                y2={end.y + ny + 2}
                stroke="rgba(0,0,0,0.16)"
                strokeWidth={4}
              />
              {/* Left & Right Rails */}
              <Line x1={start.x + nx} y1={start.y + ny} x2={end.x + nx} y2={end.y + ny} stroke="#D97706" strokeWidth={3.5} strokeLinecap="round" />
              <Line x1={start.x - nx} y1={start.y - ny} x2={end.x - nx} y2={end.y - ny} stroke="#B45309" strokeWidth={3.5} strokeLinecap="round" />
              {/* Rungs */}
              {Array.from({ length: rungs }, (_, r) => {
                const t = (r + 0.5) / rungs;
                const rx = start.x + dx * t;
                const ry = start.y + dy * t;
                return (
                  <Line
                    key={r}
                    x1={rx + nx}
                    y1={ry + ny}
                    x2={rx - nx}
                    y2={ry - ny}
                    stroke="#F59E0B"
                    strokeWidth={2.5}
                  />
                );
              })}
            </G>
          );
        })}

        {/* Snakes (curved emerald/coral serpents with head & eyes) */}
        {state.snakes.map((snake, idx) => {
          const head = centerOf(snake.from);
          const tail = centerOf(snake.to);
          const mx = (head.x + tail.x) / 2;
          const my = (head.y + tail.y) / 2;
          const sway = idx % 2 === 0 ? cell * 0.9 : -cell * 0.9;
          const c1x = mx + sway;
          const c1y = head.y + (tail.y - head.y) * 0.25;
          const c2x = mx - sway;
          const c2y = head.y + (tail.y - head.y) * 0.75;
          const bodyColor = idx % 2 === 0 ? '#059669' : '#E11D48';
          const stripeColor = idx % 2 === 0 ? '#6EE7B7' : '#FDA4AF';
          const d = `M ${head.x} ${head.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${tail.x} ${tail.y}`;

          return (
            <G key={`snake-${idx}`} opacity={0.93}>
              <Path d={d} stroke="rgba(0,0,0,0.16)" strokeWidth={9} fill="none" strokeLinecap="round" />
              <Path d={d} stroke={bodyColor} strokeWidth={7} fill="none" strokeLinecap="round" />
              <Path d={d} stroke={stripeColor} strokeWidth={2.2} strokeDasharray="6,6" fill="none" strokeLinecap="round" />
              {/* Snake Head */}
              <Circle cx={head.x} cy={head.y} r={cell * 0.24} fill={bodyColor} stroke="#FFFFFF" strokeWidth={1.3} />
              <Circle cx={head.x - 2.5} cy={head.y - 2} r={1.8} fill="#FFFFFF" />
              <Circle cx={head.x + 2.5} cy={head.y - 2} r={1.8} fill="#FFFFFF" />
              <Circle cx={head.x - 2.5} cy={head.y - 2} r={0.9} fill="#0F172A" />
              <Circle cx={head.x + 2.5} cy={head.y - 2} r={0.9} fill="#0F172A" />
            </G>
          );
        })}

        {/* Player Tokens */}
        {state.players.map((p) => {
          if (p.position === 0) return null;
          const pal = PLAYER_COLOR_PALETTE[p.color];
          const pos = centerOf(p.position);
          const count = bucketCount.get(p.position) ?? 0;
          bucketCount.set(p.position, count + 1);
          const ox = ((count % 3) - 1) * 5;
          const oy = Math.floor(count / 3) * 5;
          const isTurn = state.currentSeatIndex === p.seatIndex && state.phase !== 'FINISHED';

          return (
            <G key={p.seatIndex}>
              {isTurn && (
                <Circle
                  cx={pos.x + ox}
                  cy={pos.y + oy}
                  r={cell * 0.36}
                  fill="none"
                  stroke="#0F172A"
                  strokeWidth={2}
                />
              )}
              <Circle
                cx={pos.x + ox}
                cy={pos.y + oy}
                r={cell * 0.25}
                fill={pal.primary}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  boardWrap: {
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

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ACHIEVEMENTS = [
  {
    code: 'FIRST_WIN',
    title: 'First Victory',
    description: 'Win your very first match in Ludo or Snakes & Ladders.',
    icon: '🏆',
    category: 'MILESTONE',
    targetValue: 1,
    xpReward: 150,
    coinReward: 100,
  },
  {
    code: 'LUDO_MASTER_5',
    title: 'Ludo Tactician',
    description: 'Win 5 Ludo matches.',
    icon: '🎲',
    category: 'LUDO',
    targetValue: 5,
    xpReward: 300,
    coinReward: 200,
  },
  {
    code: 'SNAKE_CHARMER_5',
    title: 'Ladder Legend',
    description: 'Win 5 Snakes & Ladders matches.',
    icon: '🪜',
    category: 'SNAKES',
    targetValue: 5,
    xpReward: 300,
    coinReward: 200,
  },
  {
    code: 'STREAK_3',
    title: 'On Fire',
    description: 'Reach a 3-game winning streak.',
    icon: '🔥',
    category: 'STREAK',
    targetValue: 3,
    xpReward: 250,
    coinReward: 150,
  },
  {
    code: 'SOCIAL_CIRCLE',
    title: 'Squad Up',
    description: 'Add 5 friends to your friends list.',
    icon: '🤝',
    category: 'SOCIAL',
    targetValue: 5,
    xpReward: 200,
    coinReward: 120,
  },
  {
    code: 'VETERAN_25',
    title: 'GlassBoard Veteran',
    description: 'Complete 25 total matches.',
    icon: '💎',
    category: 'MILESTONE',
    targetValue: 25,
    xpReward: 500,
    coinReward: 350,
  },
  {
    code: 'SIX_PLAYER_CHAMPS',
    title: 'Hexagon Hero',
    description: 'Play a 5 or 6-player match.',
    icon: '⬡',
    category: 'VARIANT',
    targetValue: 1,
    xpReward: 200,
    coinReward: 150,
  },
  {
    code: 'DAILY_7',
    title: 'Dedicated Roller',
    description: 'Claim daily login rewards 7 days in a row.',
    icon: '✨',
    category: 'DAILY',
    targetValue: 7,
    xpReward: 400,
    coinReward: 300,
  },
];

async function main() {
  console.log('Seeding GlassBoard achievements...');
  for (const ach of ACHIEVEMENTS) {
    await prisma.achievements.upsert({
      where: { code: ach.code },
      update: ach,
      create: ach,
    });
  }
  console.log(`Seeded ${ACHIEVEMENTS.length} achievements.`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

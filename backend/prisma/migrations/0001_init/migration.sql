-- GlassBoard Initial PostgreSQL Migration
-- Generated to match prisma/schema.prisma exactly

CREATE TYPE "AuthProvider" AS ENUM ('EMAIL', 'GOOGLE', 'APPLE', 'GUEST');
CREATE TYPE "GameType" AS ENUM ('LUDO', 'SNAKES_LADDERS');
CREATE TYPE "GameMode" AS ENUM ('LOCAL', 'AI', 'PRIVATE_ROOM', 'QUICK_MATCH', 'FRIENDS');
CREATE TYPE "RoomStatus" AS ENUM ('WAITING', 'PLAYING', 'FINISHED', 'CANCELLED');
CREATE TYPE "GameStatus" AS ENUM ('IN_PROGRESS', 'FINISHED', 'ABANDONED');
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');
CREATE TYPE "NotificationType" AS ENUM ('FRIEND_REQUEST', 'FRIEND_ACCEPTED', 'GAME_INVITE', 'ROOM_INVITE', 'YOUR_TURN', 'FRIEND_ONLINE', 'GAME_RESULT', 'DAILY_REWARD', 'ACHIEVEMENT');
CREATE TYPE "PlayerSlotType" AS ENUM ('HUMAN', 'AI');
CREATE TYPE "AIDifficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');
CREATE TYPE "RewardType" AS ENUM ('DAILY_LOGIN', 'MATCH_REWARD', 'ACHIEVEMENT_REWARD', 'COSMETIC_DICE', 'COSMETIC_THEME', 'COSMETIC_AVATAR_FRAME');
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'RESOLVED', 'DISMISSED');

CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "player_id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT,
    "provider" "AuthProvider" NOT NULL DEFAULT 'EMAIL',
    "provider_sub" TEXT,
    "is_guest" BOOLEAN NOT NULL DEFAULT false,
    "is_banned" BOOLEAN NOT NULL DEFAULT false,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_player_id_key" ON "users"("player_id");
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_provider_provider_sub_key" ON "users"("provider", "provider_sub");
CREATE INDEX "users_username_idx" ON "users"("username");
CREATE INDEX "users_player_id_idx" ON "users"("player_id");

CREATE TABLE "user_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_id" TEXT NOT NULL DEFAULT 'aurora',
    "bio" VARCHAR(160),
    "level" INTEGER NOT NULL DEFAULT 1,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "coins" INTEGER NOT NULL DEFAULT 500,
    "skill_rating" INTEGER NOT NULL DEFAULT 1000,
    "games_played" INTEGER NOT NULL DEFAULT 0,
    "games_won" INTEGER NOT NULL DEFAULT 0,
    "ludo_played" INTEGER NOT NULL DEFAULT 0,
    "ludo_won" INTEGER NOT NULL DEFAULT 0,
    "snakes_played" INTEGER NOT NULL DEFAULT 0,
    "snakes_won" INTEGER NOT NULL DEFAULT 0,
    "current_streak" INTEGER NOT NULL DEFAULT 0,
    "best_streak" INTEGER NOT NULL DEFAULT 0,
    "login_streak" INTEGER NOT NULL DEFAULT 0,
    "last_daily_claim_at" TIMESTAMP(3),
    "favourite_game" "GameType",
    "equipped_dice_skin" TEXT NOT NULL DEFAULT 'liquid_pearl',
    "equipped_frame" TEXT NOT NULL DEFAULT 'glass_ring',
    "notify_preferences" JSONB NOT NULL DEFAULT '{"friendRequests":true,"gameInvites":true,"yourTurn":true,"friendOnline":false,"gameResults":true,"dailyRewards":true}',
    "privacy_settings" JSONB NOT NULL DEFAULT '{"allowFriendRequests":true,"showOnlineStatus":true,"allowInvitesFrom":"EVERYONE"}',
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");
CREATE INDEX "user_profiles_xp_idx" ON "user_profiles"("xp" DESC);
CREATE INDEX "user_profiles_skill_rating_idx" ON "user_profiles"("skill_rating" DESC);
CREATE INDEX "user_profiles_games_won_idx" ON "user_profiles"("games_won" DESC);

CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

CREATE TABLE "push_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expo_token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'unknown',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "push_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "push_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "push_tokens_expo_token_key" ON "push_tokens"("expo_token");
CREATE INDEX "push_tokens_user_id_idx" ON "push_tokens"("user_id");

CREATE TABLE "friends" (
    "id" TEXT NOT NULL,
    "user_a_id" TEXT NOT NULL,
    "user_b_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "friends_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "friends_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "friends_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "friends_user_a_id_user_b_id_key" ON "friends"("user_a_id", "user_b_id");
CREATE INDEX "friends_user_a_id_idx" ON "friends"("user_a_id");
CREATE INDEX "friends_user_b_id_idx" ON "friends"("user_b_id");

CREATE TABLE "friend_requests" (
    "id" TEXT NOT NULL,
    "sender_id" TEXT NOT NULL,
    "receiver_id" TEXT NOT NULL,
    "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "friend_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "friend_requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "friend_requests_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "friend_requests_sender_id_receiver_id_key" ON "friend_requests"("sender_id", "receiver_id");
CREATE INDEX "friend_requests_receiver_id_status_idx" ON "friend_requests"("receiver_id", "status");
CREATE INDEX "friend_requests_sender_id_status_idx" ON "friend_requests"("sender_id", "status");

CREATE TABLE "blocked_users" (
    "id" TEXT NOT NULL,
    "blocker_id" TEXT NOT NULL,
    "blocked_id" TEXT NOT NULL,
    "reason" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "blocked_users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "blocked_users_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "blocked_users_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "blocked_users_blocker_id_blocked_id_key" ON "blocked_users"("blocker_id", "blocked_id");
CREATE INDEX "blocked_users_blocker_id_idx" ON "blocked_users"("blocker_id");
CREATE INDEX "blocked_users_blocked_id_idx" ON "blocked_users"("blocked_id");

CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "reported_id" TEXT NOT NULL,
    "reason" VARCHAR(200) NOT NULL,
    "details" VARCHAR(500),
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "reports_reported_id_fkey" FOREIGN KEY ("reported_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "reports_status_idx" ON "reports"("status");
CREATE INDEX "reports_reported_id_idx" ON "reports"("reported_id");

CREATE TABLE "game_rooms" (
    "id" TEXT NOT NULL,
    "room_code" TEXT NOT NULL,
    "invite_token" TEXT NOT NULL,
    "host_id" TEXT NOT NULL,
    "game_type" "GameType" NOT NULL,
    "mode" "GameMode" NOT NULL DEFAULT 'PRIVATE_ROOM',
    "status" "RoomStatus" NOT NULL DEFAULT 'WAITING',
    "max_players" INTEGER NOT NULL DEFAULT 4,
    "rules" JSONB NOT NULL,
    "is_private" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),
    CONSTRAINT "game_rooms_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "game_rooms_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "game_rooms_room_code_key" ON "game_rooms"("room_code");
CREATE UNIQUE INDEX "game_rooms_invite_token_key" ON "game_rooms"("invite_token");
CREATE INDEX "game_rooms_room_code_idx" ON "game_rooms"("room_code");
CREATE INDEX "game_rooms_status_game_type_idx" ON "game_rooms"("status", "game_type");
CREATE INDEX "game_rooms_host_id_idx" ON "game_rooms"("host_id");

CREATE TABLE "game_players" (
    "id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "user_id" TEXT,
    "seat_index" INTEGER NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_id" TEXT NOT NULL DEFAULT 'aurora',
    "color" TEXT NOT NULL,
    "slot_type" "PlayerSlotType" NOT NULL DEFAULT 'HUMAN',
    "ai_difficulty" "AIDifficulty",
    "is_ready" BOOLEAN NOT NULL DEFAULT false,
    "is_connected" BOOLEAN NOT NULL DEFAULT true,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    CONSTRAINT "game_players_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "game_players_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "game_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "game_players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "game_players_room_id_seat_index_key" ON "game_players"("room_id", "seat_index");
CREATE INDEX "game_players_user_id_idx" ON "game_players"("user_id");

CREATE TABLE "games" (
    "id" TEXT NOT NULL,
    "room_id" TEXT NOT NULL,
    "game_type" "GameType" NOT NULL,
    "mode" "GameMode" NOT NULL,
    "status" "GameStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "state_json" JSONB NOT NULL,
    "seq" INTEGER NOT NULL DEFAULT 0,
    "winner_user_id" TEXT,
    "winner_seat_index" INTEGER,
    "duration_seconds" INTEGER,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "games_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "games_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "game_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "games_room_id_status_idx" ON "games"("room_id", "status");
CREATE INDEX "games_status_updated_at_idx" ON "games"("status", "updated_at");

CREATE TABLE "game_moves" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "action_id" TEXT NOT NULL,
    "seat_index" INTEGER NOT NULL,
    "user_id" TEXT,
    "move_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "game_moves_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "game_moves_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "game_moves_action_id_key" ON "game_moves"("action_id");
CREATE UNIQUE INDEX "game_moves_game_id_seq_key" ON "game_moves"("game_id", "seq");
CREATE INDEX "game_moves_game_id_idx" ON "game_moves"("game_id");

CREATE TABLE "game_history" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "game_type" "GameType" NOT NULL,
    "mode" "GameMode" NOT NULL,
    "rank" INTEGER NOT NULL,
    "player_count" INTEGER NOT NULL,
    "is_winner" BOOLEAN NOT NULL,
    "xp_earned" INTEGER NOT NULL DEFAULT 0,
    "coins_earned" INTEGER NOT NULL DEFAULT 0,
    "rating_delta" INTEGER NOT NULL DEFAULT 0,
    "stats_json" JSONB NOT NULL,
    "duration_seconds" INTEGER NOT NULL DEFAULT 0,
    "played_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "game_history_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "game_history_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "game_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "game_history_game_id_user_id_key" ON "game_history"("game_id", "user_id");
CREATE INDEX "game_history_user_id_played_at_idx" ON "game_history"("user_id", "played_at" DESC);

CREATE TABLE "achievements" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "target_value" INTEGER NOT NULL DEFAULT 1,
    "xp_reward" INTEGER NOT NULL DEFAULT 100,
    "coin_reward" INTEGER NOT NULL DEFAULT 50,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "achievements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "achievements_code_key" ON "achievements"("code");

CREATE TABLE "user_achievements" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "achievement_id" TEXT NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "unlocked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_achievements_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_achievements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_achievements_achievement_id_fkey" FOREIGN KEY ("achievement_id") REFERENCES "achievements"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_achievements_user_id_achievement_id_key" ON "user_achievements"("user_id", "achievement_id");
CREATE INDEX "user_achievements_user_id_idx" ON "user_achievements"("user_id");

CREATE TABLE "leaderboards" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "games_played" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "leaderboards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "leaderboards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "leaderboards_user_id_scope_period_key" ON "leaderboards"("user_id", "scope", "period");
CREATE INDEX "leaderboards_scope_period_score_idx" ON "leaderboards"("scope", "period", "score" DESC);

CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at" DESC);

CREATE TABLE "player_rewards" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reward_type" "RewardType" NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "coins_delta" INTEGER NOT NULL DEFAULT 0,
    "xp_delta" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "claimed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "player_rewards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "player_rewards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "player_rewards_user_id_claimed_at_idx" ON "player_rewards"("user_id", "claimed_at" DESC);

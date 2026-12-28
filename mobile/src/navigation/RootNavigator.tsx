import React from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme/ThemeContext';
import { AuthScreen, GuestLoginScreen, OnboardingScreen, SplashScreen } from '../screens/AuthScreens';
import {
  GameSelectionScreen,
  HomeScreen,
  PlayerConfigScreen,
  PlayerCountScreen,
} from '../screens/HomeAndSetupScreens';
import {
  GameResultsScreen,
  LudoBoardScreen,
  SnakesLaddersBoardScreen,
} from '../screens/GameBoardScreens';
import {
  CreateRoomScreen,
  JoinRoomScreen,
  MultiplayerLobbyScreen,
} from '../screens/LobbyScreens';
import {
  FriendRequestsScreen,
  FriendSearchScreen,
  FriendsListScreen,
} from '../screens/SocialScreens';
import {
  AchievementsScreen,
  GameHistoryScreen,
  LeaderboardScreen,
  NotificationsScreen,
  PlayerProfileScreen,
  SettingsScreen,
} from '../screens/ProfileAndMetaScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const MainTabs = () => {
  const { theme } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          position: 'absolute',
          bottom: 14,
          left: 14,
          right: 14,
          height: 64,
          borderRadius: 24,
          borderTopWidth: 1,
          borderWidth: 1,
          borderColor: theme.glassBorder,
          backgroundColor: Platform.OS === 'web' ? theme.navFill : 'transparent',
          overflow: 'hidden',
          paddingBottom: 6,
          paddingTop: 6,
          elevation: 8,
        },
        tabBarBackground: () =>
          Platform.OS !== 'web' ? (
            <BlurView intensity={48} tint={theme.blurTint} style={StyleSheet.absoluteFill} />
          ) : null,
        tabBarIcon: ({ focused }) => {
          const map: Record<string, string> = {
            Home: '🏠',
            Friends: '🤝',
            Games: '🎲',
            Leaderboard: '🏆',
            Profile: '👤',
          };
          return <Text style={{ fontSize: focused ? 21 : 18, opacity: focused ? 1 : 0.72 }}>{map[route.name] ?? '•'}</Text>;
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Friends" component={FriendsListScreen} />
      <Tab.Screen name="Games" component={GameSelectionScreen} />
      <Tab.Screen name="Leaderboard" component={LeaderboardScreen} />
      <Tab.Screen name="Profile" component={PlayerProfileScreen} />
    </Tab.Navigator>
  );
};

export const RootNavigator: React.FC = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Splash" screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="Auth" component={AuthScreen} />
        <Stack.Screen name="GuestLogin" component={GuestLoginScreen} />
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="GameSelection" component={GameSelectionScreen} />
        <Stack.Screen name="PlayerCount" component={PlayerCountScreen} />
        <Stack.Screen name="PlayerConfig" component={PlayerConfigScreen} />
        <Stack.Screen name="LudoBoard" component={LudoBoardScreen} />
        <Stack.Screen name="SnakesLaddersBoard" component={SnakesLaddersBoardScreen} />
        <Stack.Screen name="CreateRoom" component={CreateRoomScreen} />
        <Stack.Screen name="JoinRoom" component={JoinRoomScreen} />
        <Stack.Screen name="MultiplayerLobby" component={MultiplayerLobbyScreen} />
        <Stack.Screen name="FriendSearch" component={FriendSearchScreen} />
        <Stack.Screen name="FriendRequests" component={FriendRequestsScreen} />
        <Stack.Screen name="GameHistory" component={GameHistoryScreen} />
        <Stack.Screen name="Achievements" component={AchievementsScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="GameResults" component={GameResultsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

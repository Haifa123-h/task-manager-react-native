import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, View } from 'react-native';
import { THEME } from '../constants/theme';
import AdministratorDashboardScreen from '../screens/AdministratorDashboardScreen';
import AdministratorManageUsersScreen from '../screens/AdministratorManageUsersScreen';
import AdministratorUserDetailsScreen from '../screens/AdministratorUserDetailsScreen';
import AdministratorAnalyticsScreen from '../screens/AdministratorAnalyticsScreen';
import AdministratorActivityLogScreen from '../screens/AdministratorActivityLogScreen';
import AdministratorTaskMonitoringScreen from '../screens/AdministratorTaskMonitoringScreen';
import AdministratorNotificationsScreen from '../screens/AdministratorNotificationsScreen';
import AdministratorProfileScreen from '../screens/AdministratorProfileScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function AdminTabNavigator() {
  return (
    <Tab.Navigator
      initialRouteName="Dashboard"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: THEME.colors.surface,
          borderTopColor: THEME.colors.border,
          borderTopWidth: 1,
          height: 62,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: THEME.colors.primary,
        tabBarInactiveTintColor: THEME.colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        tabBarIcon: ({ focused }) => {
          let icon = '📊';
          if (route.name === 'Dashboard') icon = '🏠';
          else if (route.name === 'Users') icon = '👥';
          else if (route.name === 'Analytics') icon = '📈';
          else if (route.name === 'Activity') icon = '📝';
          else if (route.name === 'Tasks') icon = '📋';
          else if (route.name === 'Notifications') icon = '🔔';
          else if (route.name === 'Profile') icon = '🛡️';

          return (
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.65 }}>{icon}</Text>
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={AdministratorDashboardScreen} />
      <Tab.Screen name="Users" component={AdministratorManageUsersScreen} />
      <Tab.Screen name="Analytics" component={AdministratorAnalyticsScreen} />
      <Tab.Screen name="Activity" component={AdministratorActivityLogScreen} />
      <Tab.Screen name="Tasks" component={AdministratorTaskMonitoringScreen} />
      <Tab.Screen name="Notifications" component={AdministratorNotificationsScreen} />
      <Tab.Screen name="Profile" component={AdministratorProfileScreen} />
    </Tab.Navigator>
  );
}

export default function AdministratorNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminTabs" component={AdminTabNavigator} />
      <Stack.Screen name="AdminUserDetails" component={AdministratorUserDetailsScreen} />
    </Stack.Navigator>
  );
}

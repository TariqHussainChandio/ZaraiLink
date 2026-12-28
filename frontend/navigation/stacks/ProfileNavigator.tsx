// The Account tab stack: profile, edit profile, settings and related screens.
import type { NativeStackNavigationOptions, NativeStackScreenProps } from '@react-navigation/native-stack';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { type ParamListBase, useNavigation } from '@react-navigation/native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { BackIcon, IconButton } from '../../common/components';
import { ProfilePhoto } from '../../common/profile';
import { type Theme, useTheme } from '../../theme';
import { PROFILE_ROUTES } from '../../common/constants/routes';
import { useCommonText } from '../../config/commonText';
import { MyDocumentsScreen } from '../../common/auth/screens/MyDocumentsScreen';
import { BusinessDetailsScreen } from '../../dealer/screens/BusinessDetailsScreen';
import { ChangePasswordScreen } from '../../common/profile/screens/ChangePasswordScreen';
import { DeleteAccountScreen } from '../../common/profile/screens/DeleteAccountScreen';
import { EditProfileScreen } from '../../common/profile/screens/EditProfileScreen';
import { MfaEnrollmentScreen } from '../../common/profile/screens/MfaEnrollmentScreen';
import { SettingsScreen } from '../../common/profile/screens/SettingsScreen';
import { ViewProfileScreen } from '../../common/profile/screens/ViewProfileScreen';
import { stackOptionsWithActions } from '../stackHeader';

export type ProfileStackParamList = {
  [PROFILE_ROUTES.ViewProfile]: undefined;
  [PROFILE_ROUTES.EditProfile]: undefined;
  [PROFILE_ROUTES.Settings]: undefined;
  [PROFILE_ROUTES.ChangePassword]: undefined;
  [PROFILE_ROUTES.MfaEnrollment]: undefined;
  [PROFILE_ROUTES.BusinessDetails]: undefined;
  [PROFILE_ROUTES.MyDocuments]: undefined;
  [PROFILE_ROUTES.DeleteAccount]: undefined;
};

export type ProfileScreenProps<RouteName extends keyof ProfileStackParamList> =
  NativeStackScreenProps<ProfileStackParamList, RouteName>;

const Stack = createNativeStackNavigator<ProfileStackParamList>();

/** The Account's leading corner (D20): the person's photo (tap to view it or Edit photo), beside their name as the bar's
 * title. The admin, who has no bottom bar, gets Back to the Overview in front of it. */
function ProfileHeaderLeading({ back }: { back: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const tabs = useNavigation().getParent<BottomTabNavigationProp<ParamListBase>>();
  const t = useCommonText();
  return (
    <View style={styles.leading}>
      {back ? <IconButton icon={BackIcon} label={t('nav.backToOverview')} onPress={() => tabs?.navigate('Home')} /> : null}
      <ProfilePhoto compact />
    </View>
  );
}
// Render functions for the Account app bar's leading corner (with or without Back).
const profileLeading = () => <ProfileHeaderLeading back={false} />;
const adminProfileLeading = () => <ProfileHeaderLeading back />;

/** The Account's app bar (D20): photo and name, no "Account" title, no bell, no menu and no buttons, for every role. */
export function profileStackOptions(adminBack = false): NativeStackNavigationOptions {
  return stackOptionsWithActions({}, 'marketplace', {
    [PROFILE_ROUTES.ViewProfile]: adminBack ? adminProfileLeading : profileLeading,
  });
}
const PROFILE_STACK_OPTIONS = profileStackOptions();

/** `screenOptions`: a shell's own app bar for the account screens (the admin's, with Back to the Overview, D20). */
export function ProfileNavigator({ screenOptions = PROFILE_STACK_OPTIONS }: { screenOptions?: NativeStackNavigationOptions }) {
  const t = useCommonText();
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name={PROFILE_ROUTES.ViewProfile}
        component={ViewProfileScreen}
        // The bar's title becomes the person's name (useNameTitle), beside their photo.
        options={{ title: t('nav.account'), headerLargeTitle: false }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.EditProfile}
        component={EditProfileScreen}
        options={{ title: t('nav.editProfile') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.Settings}
        component={SettingsScreen}
        options={{ title: t('nav.settings') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.ChangePassword}
        component={ChangePasswordScreen}
        options={{ title: t('nav.changePassword') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.MfaEnrollment}
        component={MfaEnrollmentScreen}
        options={{ title: t('nav.twoStepVerification') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.BusinessDetails}
        component={BusinessDetailsScreen}
        options={{ title: t('nav.businessDetails') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.MyDocuments}
        component={MyDocumentsScreen}
        options={{ title: t('nav.myDocuments') }}
      />
      <Stack.Screen
        name={PROFILE_ROUTES.DeleteAccount}
        component={DeleteAccountScreen}
        options={{ title: t('nav.deleteAccount') }}
      />
    </Stack.Navigator>
  );
}

// Theme-based styles for the Account header.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    leading: { flexDirection: 'row', alignItems: 'center', gap: space[1], paddingLeft: space[2] },
  });
}

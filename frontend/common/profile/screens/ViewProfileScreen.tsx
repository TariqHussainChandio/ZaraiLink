// Account tab: the user's profile details plus the account settings.
import { Building2, FileText, Home, Mail, MapPin, Phone, UserX } from 'lucide-react-native';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, EmptyState, ListGroup, ListRow, ScreenScaffold } from '../../components';
import { PROFILE_ROUTES } from '../../constants/routes';
import { placeLabel } from '../../constants/locations';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import { AccountSections } from '../components/AccountSections';
import { ltrText } from '../../../utils/bidi';
import { useNameTitle } from '../../../hooks/useNameTitle';
import { useProfileText } from '../i18n/translations';

/** The Account tab (D3): who you are, what is on your profile, how the app looks and how you sign in, in one scrolling
 * list. A value that is missing is an invitation ("Add phone number") that opens the form, not a dash. */
export function ViewProfileScreen({ navigation }: ProfileScreenProps<'ViewProfile'>) {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const profile = useAuthStore(state => state.profile);
  const email = useAuthStore(state => state.user?.email);
  const refreshProfile = useAuthStore(state => state.refreshProfile);
  const [retrying, setRetrying] = useState(false);
  // D20: the app bar's title is the person's name, beside their photo.
  useNameTitle();

  // The profile is loaded with the session; if it is missing the Account tab says so and offers to load it again, instead
  // of showing an empty screen with no way to sign out.
  if (!profile) {
    return (
      <ScreenScaffold>
        <EmptyState
          icon={UserX}
          title={t('viewProfile.loadFailed')}
          description={t('viewProfile.loadFailedHint')}
          actionLabel={retrying ? t('viewProfile.retrying') : t('viewProfile.retry')}
          onAction={() => {
            if (retrying) return;
            setRetrying(true);
            refreshProfile()
              .catch(() => undefined)
              .finally(() => setRetrying(false));
          }}
        />
        <AccountSections navigate={route => navigation.navigate(route)} />
      </ScreenScaffold>
    );
  }

  // The structured place from sign-up and Edit profile (A3b); the old free-text field only when none is set. The province
  // and country read in the language shown, the typed village and city as typed (D21).
  const place = placeLabel(profile) || profile.location;
  // Stored as +923001234567, read as 0300 1234567: the way the person writes it.
  const phone = profile.phone ? (parsePhoneNumberFromString(profile.phone)?.formatNational() ?? profile.phone) : null;
  // Opens the edit profile form.
  const edit = () => navigation.navigate(PROFILE_ROUTES.EditProfile);
  // Draws a row icon in the theme's colour and size.
  const icon = (Icon: typeof Mail) => <Icon color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />;

  // D19: the admin's details are set by the system, so their Account shows who they are, read-only, and the password;
  // since D20 the admin changes their photo too.
  if (profile.role === 'admin') {
    return (
      <ScreenScaffold>
        <ListGroup>
          <ListRow title={t('viewProfile.email')} meta={email ?? t('viewProfile.notAvailable')} leading={icon(Mail)} />
        </ListGroup>
        <AccountSections navigate={route => navigation.navigate(route)} />
      </ScreenScaffold>
    );
  }

  return (
    <ScreenScaffold>
      {/* D20: the photo, the name and the role are in the app bar; Edit profile opens the body. */}
      <View style={styles.header}>
        <Button label={t('viewProfile.edit')} variant="quiet" size="sm" fullWidth={false} onPress={edit} />
      </View>

      <ListGroup>
        <ListRow title={t('viewProfile.email')} meta={email ?? t('viewProfile.notAvailable')} leading={icon(Mail)} />
        <ListRow title={t('viewProfile.phone')} meta={phone ? ltrText(phone) : t('viewProfile.addPhone')} leading={icon(Phone)} onPress={edit} />
        <ListRow title={t('viewProfile.place')} meta={place || t('viewProfile.addPlace')} leading={icon(MapPin)} onPress={edit} />
        <ListRow title={t('viewProfile.address')} meta={profile.street ?? t('viewProfile.addAddress')} leading={icon(Home)} onPress={edit} />
        {profile.role === 'dealer' ? (
          <ListRow
            title={t('viewProfile.businessDetails')}
            leading={icon(Building2)}
            onPress={() => navigation.navigate(PROFILE_ROUTES.BusinessDetails)}
          />
        ) : null}
        {profile.role === 'dealer' || profile.role === 'expert' ? (
          <ListRow
            title={t('viewProfile.myDocuments')}
            leading={icon(FileText)}
            onPress={() => navigation.navigate(PROFILE_ROUTES.MyDocuments)}
          />
        ) : null}
      </ListGroup>

      <AccountSections navigate={route => navigation.navigate(route)} />
    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    header: { flexDirection: 'row', justifyContent: 'flex-end' },
  });
}

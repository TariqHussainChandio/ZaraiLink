// Dealer: screen where an approved dealer views and edits their business details.
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { DealerBusinessStep } from '../../common/auth';
import { ScreenScaffold, useToast } from '../../common/components';
import { useDealerText } from '../i18n/translations';

/** An approved dealer's business details (SRDS §7), the same form as the application's business step. */
export function BusinessDetailsScreen() {
  const t = useDealerText();
  const navigation = useNavigation();
  // The toast, not the snackbar: it is announced to TalkBack even as the screen closes behind it (A8).
  const toast = useToast();
  return (
    <ScreenScaffold>
      <DealerBusinessStep
        submitLabel={t('businessDetails.submit')}
        onDone={() => {
          toast.success(t('businessDetails.saved'));
          navigation.goBack();
        }}
      />
    </ScreenScaffold>
  );
}

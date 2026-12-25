import React from 'react';
import { AuthApiError } from '@supabase/supabase-js';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { FormErrorSummary } from '../components/FormErrorSummary';
import { useLoginNotice } from '../state/loginNotice';
import { CreateAccountScreen } from './CreateAccountScreen';
import { LoginScreen } from './LoginScreen';
import { mapPasswordFlowErrorMessage } from './mapAuthError';
import type { AuthScreenProps } from '../../../navigation/stacks/AuthNavigator';

jest.mock('../services/authService', () => ({ signIn: jest.fn(), resendSignupOtp: jest.fn() }));

const navigation = { navigate: jest.fn(), goBack: jest.fn() } as unknown as AuthScreenProps<'Login'>['navigation'];

// D21: the auth screens in Urdu. Each test switches the language, and English comes back after it for the other suites.
describe('auth screens in Urdu (D21)', () => {
  beforeEach(async () => {
    useLoginNotice.setState({ notice: null });
    await i18n.changeLanguage('ur');
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('shows the sign-in form in Urdu, with the brand name left as it is', async () => {
    await renderWithQuery(<LoginScreen navigation={navigation} route={{} as never} />);
    expect(screen.getByRole('header', { name: 'لاگ اِن' })).toBeTruthy();
    expect(screen.getByLabelText('ای میل')).toBeTruthy();
    expect(screen.getByLabelText('پاس ورڈ')).toBeTruthy();
    expect(screen.getByText('پاس ورڈ بھول گئے؟')).toBeTruthy();
    expect(screen.getByLabelText('واپس')).toBeTruthy();
    expect(screen.getByText('ZaraiLink')).toBeTruthy();
  });

  it('builds the form rule messages in the language shown, not the one at import', async () => {
    await renderWithQuery(<LoginScreen navigation={navigation} route={{} as never} />);
    await fireEvent.press(screen.getByRole('button', { name: 'لاگ اِن' }));
    expect(await screen.findByText('اپنا پاس ورڈ درج کریں')).toBeTruthy();
  });

  it('names each role to sign up as in Urdu', async () => {
    await renderWithQuery(<CreateAccountScreen navigation={navigation as never} route={{} as never} />);
    expect(screen.getByText('اپنا اکاؤنٹ بنائیں')).toBeTruthy();
    for (const role of ['کسان', 'خریدار', 'ڈیلر', 'زرعی ماہر']) expect(screen.getByText(role)).toBeTruthy();
  });

  it('maps a Supabase error code to Urdu when it is mapped', () => {
    const wrongPassword = new AuthApiError('raw sdk text', 400, 'invalid_credentials');
    expect(mapPasswordFlowErrorMessage(wrongPassword, 'x')).toBe('ای میل یا پاس ورڈ غلط ہے۔');
  });

  it('counts the problems with the Urdu plural', async () => {
    await render(<FormErrorSummary errors={{ a: { type: 'x', message: 'one' }, b: { type: 'x', message: 'two' } }} submitted />);
    expect(screen.getByText('آگے بڑھنے کے لیے یہ 2 چیزیں درست کریں')).toBeTruthy();
  });
});

// The short success, info and error messages: the same bar as the snackbar, asked for by what happened.
import React, { useMemo } from 'react';
import { SnackbarProvider, useSnackbar, type SnackbarTone } from './Snackbar';

export interface ToastApi {
  /** Something the person did worked: "Product saved". */
  success: (message: string) => void;
  /** Neutral news that needs no action: "Stock synced from the marketplace". */
  info: (message: string) => void;
  /** An action failed and nothing changed; pass a plain message (see `errorMessage` in frontend/utils). */
  error: (message: string) => void;
}

/**
 * The short, self-dismissing confirmation that replaces a success `Alert` (maintainer decision 2026-10-11). D29: there is
 * one feedback bar in the app, drawn by SnackbarProvider; this is its shorthand for a message with no follow-up.
 *
 * @example
 * const toast = useToast();
 * const onSave = async () => {
 *   try {
 *     await save.mutateAsync(input);
 *     toast.success('Product saved');
 *     navigation.goBack();
 *   } catch (error) {
 *     toast.error(errorMessage(error));
 *   }
 * };
 *
 * A failure that the person must read before going on (a form that did not save) still belongs on the screen, in a
 * Banner or the field's error; a toast is for news that can safely disappear.
 */
export function useToast(): ToastApi {
  const { show } = useSnackbar();
  return useMemo(() => {
    const say = (tone: SnackbarTone) => (message: string) => show(message, undefined, tone);
    return { success: say('success'), info: say('info'), error: say('error') };
  }, [show]);
}

/** For a tree that only needs messages (a test of one screen). The app mounts SnackbarProvider. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  return <SnackbarProvider>{children}</SnackbarProvider>;
}

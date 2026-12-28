// React Query hooks for saved delivery addresses (U4).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createAddress, deleteAddress, fetchAddresses, updateAddress } from '../services/addressService';
import type { SavedAddress, SavedAddressInput } from '../types/address';
import { queryKeys } from '../../../hooks/keys';

export function useAddresses(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.profile.addresses(), queryFn: fetchAddresses, enabled });
}

export function useSaveAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SavedAddressInput) => createAddress(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.profile.addresses() }),
  });
}

export function useMakeDefaultAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, label, address, city, phone }: SavedAddress) =>
      updateAddress(id, { label, address, city, phone, is_default: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.profile.addresses() }),
  });
}

export function useDeleteAddress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAddress(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.profile.addresses() }),
  });
}

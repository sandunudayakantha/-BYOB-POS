import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  deletePrepDefinitionMutation,
  type DeletePrepDefinitionMutationInput,
} from "@/app/data/http/inventory/delete-prep-definition.mutation";

export interface UseDeletePrepDefinitionParams {
  branchId?: number;
}

export function useDeletePrepDefinitionUseCase(params?: UseDeletePrepDefinitionParams) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (input: DeletePrepDefinitionMutationInput) => deletePrepDefinitionMutation(input),
    onSuccess: () => {
      if (params?.branchId) {
        queryClient.invalidateQueries({ queryKey: ["inventory", "preps", "definitions", params.branchId] });
        queryClient.invalidateQueries({ queryKey: ["inventory", "items", params.branchId] });
      }
      queryClient.invalidateQueries({ queryKey: ["inventory", "preps", "definitions"] });
      queryClient.invalidateQueries({ queryKey: ["inventory", "items"] });
    },
  });

  return {
    deletePrepDefinition: mutation.mutateAsync,
    isDeleting: mutation.isPending,
  };
}
